// What we say to others has the form that `company-specs` describes.
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign as ed, sign as ecdsa } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { alarmWords, githubApps, pageOf, plain, sharedFileOf, tools, wrongWith } from '@pavedroads/company-specs'
import { callFor, wrongWithAsk } from '@pavedroads/company-specs/api'
import { standIn } from '@pavedroads/company-specs/stand-in'
import { openPave } from '../calls.ts'
import { TIMED } from '../outside.ts'
import { permitImage, permitLook, permitSecret } from '../permit.ts'
import { checkOf, GUARDED, PLAIN, TABLE, TOOLS } from '../table.ts'
import { begin, played } from './begin.ts'
import { fakeRegistry } from './fake-registry.ts'
import { REPOSITORIES } from './people.ts'

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const key = { sign: async (b: Buffer) => ecdsa('sha256', b, privateKey), publicKey: async () => publicKey.export({ type: 'spki', format: 'pem' }) as string }
const now = new Date('2026-12-25T10:00:00Z'), settings = JSON.parse(readFileSync(new URL('../settings.json', import.meta.url), 'utf8'))
const inside = (bundle: any): any => JSON.parse(Buffer.from(bundle.dsseEnvelope.payload, 'base64').toString())

test('which shared check a repository needs is the same everywhere', () => {
  assert.deepEqual([[...TOOLS].sort(), [...PLAIN].sort()], [[...tools].sort(), [...plain].sort()])
  for (const line of REPOSITORIES.split('\n').filter(Boolean)) { const name = line.split(':')[0]!; assert.equal(`${checkOf(name)}.yml`, sharedFileOf(name), name) }
  assert.equal(settings.app, githubApps.approval)
})
test('each row of the table that is about one repository names one of ours: a row that fits none is silent, and one reader would be enough for its files', () => {
  const ours = [...TOOLS, ...PLAIN]
  for (const { what, repository } of TABLE) if (repository.source !== '.') assert.equal(ours.filter(name => repository.test(name)).length, 1, `${what}: ${repository}`)
  for (const name of [...GUARDED, ...TIMED.map(one => one.repository)]) assert.ok(ours.includes(name), name)
})
test('each change in each repository gets our check, because a rule at GitHub that asks for one that never comes shuts the repository', () => {
  assert.equal(settings.everywhere, true)
})
test("whether the only real person's own work needs a key is said with true or false. Any other word would count as false, and nobody would notice", () => {
  assert.equal(typeof settings.aloneWithoutKey, 'boolean')
})
test('every alarm has a page', () => {
  const words = [...readFileSync(new URL('../outside.ts', import.meta.url), 'utf8').matchAll(/word: '([a-z-]+)'/g)].map(m => m[1]!).filter(word => word !== 'look-inside')      // a look is no alarm: its issue names the page of a look
  assert.ok(words.length > 4)
  for (const word of words) { assert.ok((alarmWords as readonly string[]).includes(word), word); assert.equal(pageOf.alarm(word), `${settings.site}/alarms/${word}/`) }
})
describe('A permit has the form that the clusters and the letterbox expect', () => {
  const last = async (store: any, repo: string, proof: string): Promise<any> => inside(JSON.parse((await store.registry.blob(repo, (await store.registry.document(repo, proof)).json.layers[0].digest)).toString()))
  test('for an app, for a look and for a secret', async t => {
    const store = await fakeRegistry(true); t.after(() => store.close())
    const image = store.image('pavedroads/refunds', { layers: ['a'] }), tool = store.image('pavedroads/look', { layers: ['b'] }), sealed = `sha256:${'8'.repeat(64)}`
    const app = await last(store, 'pavedroads/refunds', await permitImage(store.registry, key, { app: 'refunds', environment: 'production', image, record: 'R-1077', approvedBy: 'sofia-marques', cell: { path: 'apps/refunds/production.yaml', sha256: 'a'.repeat(64) }, rehearsal: true }, now))
    assert.deepEqual(wrongWith(app, { statement: 'permit', digest: image, same: { app: 'refunds', environment: 'production' }, now } as any), [])
    assert.notDeepEqual(wrongWith(app, { statement: 'permit', digest: image, same: { app: 'payouts', environment: 'production' }, now } as any), [])
    const look = await last(store, 'pavedroads/look', await permitLook(store.registry, key, tool, { app: 'refunds', environment: 'production', person: 'yuki-tanaka', approvedBy: 'sofia-marques', record: 'R-1094', minutes: 60 }, now))
    assert.deepEqual(wrongWith(look, { statement: 'permit', digest: tool, same: { app: 'refunds' }, now } as any), [])
    const secret = inside(await permitSecret(key, { app: 'refunds', environment: 'production', secret: 'sender/CARD_PROCESSOR_KEY', sealed, record: 'R-1107', approvedBy: 'owen-price' }, now))
    assert.deepEqual(wrongWith(secret, { statement: 'permit', digest: sealed, same: { app: 'refunds', secret: 'sender/CARD_PROCESSOR_KEY' }, now } as any), [])
    assert.notDeepEqual(wrongWith(secret, { statement: 'permit', digest: sealed, now: new Date(now.getTime() + 11 * 60_000) } as any), [], 'it ends after ten minutes')
  })
})
test('we speak with Pave as its description says', async t => {
  const pave = await standIn(); t.after(() => pave.close())
  const own = generateKeyPairSync('ed25519').privateKey
  const s = await begin(t, played(), { pave: openPave(pave.address, async bytes => ed(null, bytes, own)) })
  await s.approval.round()
  const open = [...s.approval.desk.open.values()].map(x => x.request.id)
  assert.ok(open.length >= 1, 'the asks of the examples are open here')
  const ask = [...s.approval.desk.open.values()].find(x => x.request.ask!.kind === 'run')!, who = ask.verdict.needs[0]!.from.find(n => n !== ask.request.ask!.person)!
  await (await s.visitor(who)).yes(ask.request.id, s.key(who))
  await (await s.visitor(who)).no([...s.approval.desk.open.values()].find(x => x.request.ask!.kind === 'secret')!.request.id, 'These are not the letters I see').catch(() => {})
  for (const { body } of s.approval.keep.untold()) assert.deepEqual(wrongWithAsk(callFor('POST', '/v1/approval/answers')!.call, JSON.parse(body)), [], body)
  assert.equal(s.approval.keep.record('R-1077').asked.person, 'leila-haddad')
  // The examples know one record only. The answer to it is taken, and the others wait here.
  s.approval.keep.tell('R-1077', { record: 'R-1077', answer: 'yes', by: ['sofia-marques'], note: 'rehearsal' })
  await s.approval.letters()
  assert.ok(!s.approval.keep.untold().some(l => l.record === 'R-1077'))
  assert.deepEqual([...new Set(pave.asked.map((a: any) => `${a.method} ${a.path.split('?')[0]} ${a.who}`))].sort(), ['GET /v1/approval/asks approval', 'GET /v1/approval/records approval', 'POST /v1/approval/answers approval', 'POST /v1/approval/orders approval'])
})
