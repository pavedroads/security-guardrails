import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { answer, ask, openLooks, written } from '../counter.ts'
import { GitHub } from '../github.ts'
import { Keep } from '../keep.ts'
import { FakeGitHub } from './fake-github.ts'

/** The counter as systemd plays it: one connection, one question, one answer. */
async function counter(t: any) {
  const folder = await mkdtemp(join(tmpdir(), 'counter-')), address = join(folder, 'sock'), asked: unknown[] = []
  const parts = { token: async (repository: string, rights: object) => { asked.push([repository, rights]); if (repository === 'broken') throw new Error('the key service is silent'); return { token: `for ${repository}`, expires_at: '2026-12-28T11:00:00Z', more: 'kept' } }, past: () => [{ repository: 'company-org', commit: 'abc' }], believed: () => ({ commit: 'def' }), looks: () => openLooks([
    { name: 'look R-7', value: '{"app":"refunds","since":"2026-12-28T09:00:00Z","until":"2026-12-28T10:00:00Z"}' }, { name: 'look R-6', value: '{"app":"payouts","since":"2026-12-28T08:00:00Z","until":"2026-12-28T09:00:00Z"}' }], new Date('2026-12-28T09:30:00Z')) }
  const server = createServer({ allowHalfOpen: true }, line => { let text = ''; line.on('data', part => { text += part }); line.on('end', async () => line.end(text === 'silence' ? '' : JSON.stringify(await answer(text, parts).catch(error => ({ no: error.message }))))) })
  await new Promise<void>(done => server.listen(address, done))
  t.after(async () => { server.close(); await rm(folder, { recursive: true }) })
  return { ask: (question: string) => ask(address, question), asked }
}

describe('The counter for the check from outside', () => {
  test('it reads what the approval service has written down, and nothing before that', async () => {
    const { db } = new Keep(':memory:'), said = written(ask => ask(db)), put = (name: string, value: unknown): unknown => db.prepare('INSERT INTO facts VALUES (?, ?, ?)').run(name, typeof value === 'string' ? value : JSON.stringify(value), 'now')
    assert.deepEqual([await said.past(), await said.believed(), await said.looks()], [[], { commit: undefined }, []])
    const past = [{ repository: 'company-org', commit: 'abc', moved: 'def' }], look = { app: 'refunds', since: '2026-12-28T09:00:00Z', until: new Date(Date.now() + 60_000).toISOString() }
    put('came past us', past); put('believed company-org', 'def'); put('believed security-guardrails', 'ghi'); put('look R-7', look); put('look R-6', { ...look, until: '2026-12-28T09:30:00Z' }); put('looked', look)
    assert.deepEqual([await said.past(), await said.believed(), await said.looks()], [past, { commit: 'def' }, [{ record: 'R-7', ...look }]])
  })
  test('gives a token that reads files and writes issues in one repository, and nothing else with it', async t => {
    const c = await counter(t)
    assert.deepEqual(await c.ask('token product-api-refunds'), { token: 'for product-api-refunds', expires_at: '2026-12-28T11:00:00Z' })
    assert.deepEqual(c.asked, [['product-api-refunds', { contents: 'read', issues: 'write' }]])
    assert.deepEqual(await c.ask('past'), [{ repository: 'company-org', commit: 'abc' }])
    assert.deepEqual(await c.ask('believed'), { commit: 'def' })
    assert.deepEqual(await c.ask('looks'), [{ record: 'R-7', app: 'refunds', since: '2026-12-28T09:00:00Z', until: '2026-12-28T10:00:00Z' }], 'only what is still open')
  })
  test('gives nothing for what the scanner found, for a list, or for any other question', async t => {
    const c = await counter(t)
    for (const question of ['token security-scanning-results', 'token Security-Scanning-Results', 'token', 'token a b', 'token a","b', 'token ../company-org', 'sign this', '']) await assert.rejects(c.ask(question), /Nothing else/, question)
    assert.deepEqual(c.asked, [])
    await assert.rejects(c.ask('silence'), /no answer/)
  })
  test('says why there is no token', async t => {
    await assert.rejects((await counter(t)).ask('token broken'), /the key service is silent/)
  })
  test('a program without the pass of the App asks GitHub with what it was given', async t => {
    const github = await new FakeGitHub().start(t), given: string[] = []
    github.repo('company-org', { 'rota.yaml': 'x' })
    const mine = new GitHub({ address: github.address, organisation: 'pavedroads', give: async repository => { given.push(repository); return { token: 'given', expires_at: new Date(Date.now() + 3_600_000).toISOString() } } })
    assert.equal(await mine.file('company-org', 'rota.yaml', 'main'), 'x')
    await mine.file('company-org', 'rota.yaml', 'main')
    assert.deepEqual(given, ['company-org'], 'once for an hour')
    const now = Date.now.bind(Date); t.mock.method(Date, 'now', () => now() + 51 * 60_000)
    await mine.file('company-org', 'rota.yaml', 'main')
    assert.deepEqual(given, ['company-org', 'company-org'], 'and a new one ten minutes before its end')
    assert.ok(!github.asked.some(x => /installations/.test(x)))
    await assert.rejects(mine.make('company-org', { checks: 'write' }), /no pass of the App/)
  })
})
