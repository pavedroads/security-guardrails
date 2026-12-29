import assert from 'node:assert/strict'
import { generateKeyPairSync, sign as ecdsa } from 'node:crypto'
import { describe, test } from 'node:test'
import type { Pave } from '../calls.ts'
import { judge } from '../judge.ts'
import { production } from '../production.ts'
import { BUILD_RECORD, type Checker, NoProof, PARTS_LIST, workflow } from '../proofs.ts'
import { attach } from '../statement.ts'
import { ADDRESS, begin, played, withKeys } from './begin.ts'
import { BUILD } from './fake-github.ts'
import { fakeRegistry } from './fake-registry.ts'
import { code, company, workFiles } from './people.ts'

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const key = { sign: async (bytes: Buffer) => ecdsa('sha256', bytes, privateKey), publicKey: async () => publicKey.export({ type: 'spki', format: 'pem' }) as string }
const TOOL = workflow('platform-workflows', 'tool.yml', BUILD), FILE = `sha256:${'6b0c5f1f'.padEnd(64, '0')}`
// Plays `gh attestation verify`: a statement here says itself who signed it.
const check: Checker = async (image, bundles, wanted) => {
  const good = (bundles as any[]).find(b => b.type === wanted.type && wanted.signers.includes(b.signer) && b.repository === wanted.repository && wanted.branch === 'main' && b.image === image.digest)
  if (!good) throw new NoProof(`There is no ${wanted.type === BUILD_RECORD ? 'build record' : 'parts list'} that counts for this image`)
  return { predicate: {}, signer: good.signer, repository: good.repository, commit: good.commit, branch: 'main', run: '', trigger: 'push', at: '' }
}

/** What our check says on a change that the only real person wrote alone. */
const letIn = (repository: string): string => judge(code({ repository, writers: ['an-owner'] }), company(), { yeses: [], real: ['an-owner'], alone: true, withoutKey: true }).title
/** Mateo asks for v1.0.1 of a tool. v1.0.0 is out, and two changes came after it. */
async function asked(t: any, org: Record<string, string>, more: { app?: string, read?: number, only?: true, bare?: number, change?: (ask: any, branch: () => string) => any, images?: Record<string, { signer?: string, commit?: string, noParts?: true, away?: true }>, blocked?: string } = {}) {
  const app = more.app ?? 'platform-workflows', store = await fakeRegistry(true), answers: any[] = [], list: any[] = []
  t.after(() => store.close())
  const fake: Pave = {
    async call(method, path, body) {
      if (path === '/v1/approval/asks') return Response.json(list)
      if (path.startsWith('/v1/approval/records')) return Response.json([])
      if (method === 'POST' && path === '/v1/approval/answers') { answers.push(body); return Response.json({}) }
      return new Response('', { status: 404 })
    },
    order: async () => 'a paper', hurry: async () => 'a paper',
  }
  const s = await begin(t, org, { pave: fake, production: (github, a) => production({ github, numberOf: app => a.desk.numberOf(app), keep: a.keep, address: ADDRESS, store: store.registry, key, check, organisation: 'pavedroads', app: 6385411 }) })
  s.github.repo(app, { 'README.md': 'one\n' })
  const repo = s.github.repos.get(app)!
  repo.branches['tags%2Fv1.0.0'] = repo.branches.main!
  const merge = (text: string, read: boolean, bare: boolean): string => {
    const branch = `change-${text}`, head = s.github.push(app, branch, 'elin-berg', { 'README.md': `${text}\n` }), number = s.github.pull(app, branch, 'elin-berg')
    if (read) repo.checks.push({ id: repo.checks.length + 1, name: 'approval', head_sha: head, app: { id: 6385411 }, status: 'completed', conclusion: 'success', output: { title: bare ? letIn(app) : 'Elin wrote it, Tom read it' } })
    return s.github.merge(app, number, 'an-owner')
  }
  if (!more.only) merge('two', (more.read ?? 2) > 0, (more.bare ?? 0) > 1)
  const commit = merge('three', (more.read ?? 2) > 1, (more.bare ?? 0) > 0), images = []
  for (const [name, { signer = TOOL, commit: from = commit, noParts, away }] of Object.entries(more.images ?? {})) {
    const digest = store.image(`pavedroads/${name}`, { layers: [name] })
    if (!away) for (const type of [BUILD_RECORD, PARTS_LIST]) if (!(type === PARTS_LIST && noParts)) await attach(store.registry, `pavedroads/${name}`, digest, type, Buffer.from(JSON.stringify({ type, signer, repository: app, commit: from, image: digest })))
    images.push({ name, digest: away ? `sha256:${'9'.repeat(64)}` : digest })
  }
  const ask = { record: 'R-1130', kind: 'version', app, team: 'platform', person: 'mateo-ruiz', text: `Mateo Ruiz asks to bring out ${app} v1.0.1`, version: 'v1.0.1', since: 'v1.0.0', commit, changes: ['Give Maven the patience that its store asks for (#11; written by elin-berg)'], images, files: images.length ? [] : [{ name: `${app}.tgz`, digest: FILE }], uses: ['Apps and tools may build with v1.0.1 once Security adds it to the list'] }
  list.push(more.change?.(ask, () => s.github.push(app, 'mine', 'elin-berg', { 'README.md': 'mine\n' })) ?? ask)
  if (more.blocked) { const { digest } = images.find(one => one.name === more.blocked)!; s.github.push('security-guardrails', 'main', 'an-owner', { 'blocked.yaml': `- "${digest}"\n` }); s.approval.around.forget() }
  await s.approval.round()
  const seen = () => s.approval.desk.open.get('R-1130')
  return { ...s, answers, list, commit, repo, seen, title: () => seen()?.title, looks: () => seen()!.proofs.map(p => `${p.holds ? 'waits' : p.missing ? 'missing' : 'fine'}: ${p.says}`) }
}
const text = async (visit: Awaited<ReturnType<Awaited<ReturnType<typeof begin>>['visitor']>>, record = 'R-1130') => (await visit.page(record)).text.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&#34;/g, '"').replace(/\s+/g, ' ')

describe('A new version of one of our own tools', () => {
  test('one approver of the team that owns it agrees, with their own key, and reads exactly what comes out', async t => {
    const s = await asked(t, workFiles())
    await withKeys(s, 'elin-berg', 'mateo-ruiz', 'daniel-cho')
    await s.approval.round()
    assert.equal(s.title(), 'Mateo asked for it. Elin can say yes.')
    const elin = await s.visitor('elin-berg'), page = await text(elin)
    for (const line of ['Bring out platform-workflows v1.0.1', 'Tool platform-workflows, team platform', 'Who asks Mateo Ruiz', 'Version v1.0.1, after v1.0.0', 'What will use it Apps and tools may build with v1.0.1 once Security adds it to the list', 'What changes Give Maven the patience that its store asks for (#11; written by elin-berg)', `Commit ${s.commit}`, `File platform-workflows.tgz, ${FILE}`, `${s.commit.slice(0, 7)} stands on main`, '2 since v1.0.0, each let in here', 'Only Pave has compared the file platform-workflows.tgz with its signature'])
      assert.ok(page.includes(line), `${line}\n${page}`)
    for (const [who, why] of [['daniel-cho', /^Error: No\./], ['mateo-ruiz', /^Error: No\. You asked for it\. Elin can say yes\./]] as const) await assert.rejects(async () => (await s.visitor(who)).yes('R-1130', s.key(who)), why, who)
    assert.deepEqual(s.answers, [])
    await elin.yes('R-1130', s.key('elin-berg'))
    await s.approval.round()
    assert.deepEqual(s.answers, [{ record: 'R-1130', answer: 'yes', by: ['elin-berg'], commit: s.commit }])
  })

  test('with one single change in it, it says so in words that fit one', async t => {
    const s = await asked(t, workFiles(), { only: true })
    assert.deepEqual(s.looks().filter(line => /since/.test(line)), ['fine: one since v1.0.0, let in here'])
  })

  test('changes that went in without a key are named on the page, because this yes is the only one that they get', async t => {
    for (const [bare, only, says] of [[2, false, 'All 2 changes since v1.0.0 went in without a key, because one person built this alone. Your yes counts for them too'], [1, false, '1 of the 2 changes since v1.0.0 went in without a key, because one person built this alone. Your yes counts for it too'], [1, true, 'The change since v1.0.0 went in without a key, because one person built this alone. Your yes counts for it too']] as const) {
      const s = await asked(t, played(), { bare, ...(only ? { only } : {}) })
      assert.deepEqual(s.looks().filter(line => /change/.test(line)), [`missing: ${says}`])
      assert.match(s.title()!, /can say yes/)
      // A second real person holds nothing up by coming. What went in before is named, and the two read the version.
      if (!only) assert.deepEqual((await asked(t, workFiles(), { bare })).looks().filter(line => /change/.test(line)), [`missing: ${says}`])
    }
  })

  test('one change went in without a key and another one came past us: the page names both, and says that nobody else has read either', async t => {
    const about = (s: Awaited<ReturnType<typeof asked>>): string[] => s.looks().filter(line => /change/.test(line)), bare = 'missing: 1 of the 2 changes since v1.0.0 went in without a key, because one person built this alone. Your yes counts for it too', read = 'Nobody else has read any of the 2 changes in it.'
    const alone = await asked(t, played(), { bare: 2, read: 1 })
    assert.deepEqual(about(alone), [bare, `missing: ${read} You are the only real person here, so your yes counts for that too. The first one: ${ADDRESS}/requests/platform-workflows/${alone.commit}`])
    assert.match(alone.title()!, /can say yes/)
    const two = await asked(t, workFiles(), { bare: 2, read: 1 })
    assert.deepEqual([about(two), two.seen()?.state], [[bare, `waits: ${read} The first one can still be read at ${ADDRESS}/requests/platform-workflows/${two.commit}`], 'waits'])
  })

  test('Two stand-in keys get out: nothing of ours gets a version with them', async t => {
    const s = await asked(t, played())
    for (const name of ['tom-okafor', 'elin-berg']) await assert.rejects(async () => (await s.visitor(name)).yes('R-1130', s.key(name)), /No\. A stand-in key counts for the apps of invented teams only/, name)
    await s.approval.round()
    assert.deepEqual([s.answers, s.seen()?.state], [[], 'waits'])
  })

  test('A change that nobody else has read holds it up, and Alone it is said on the page', async t => {
    const s = await asked(t, workFiles(), { read: 1 })
    await withKeys(s, 'elin-berg', 'tom-okafor')
    await s.approval.desk.asks([{ ...s.list[0], uses: ['asked anew'] }])
    assert.match(s.looks().join('\n'), new RegExp(`waits: Nobody else has read 1 of the 2 changes in it\\. The first one can still be read at ${ADDRESS}/requests/platform-workflows/${s.commit}`))
    await (await s.visitor('elin-berg')).yes('R-1130', s.key('elin-berg')).catch(() => {})
    assert.deepEqual([s.answers, s.seen()?.state], [[], 'waits'])

    const alone = await asked(t, played(), { read: 0 })
    assert.match(alone.looks().join('\n'), /missing: Nobody else has read any of the 2 changes in it\. You are the only real person here, so your yes counts for that too/)
    assert.match(alone.title()!, /can say yes/)
  })

  test('each image is looked at here too: our own build, this commit, its parts list, and not blocked', async t => {
    const s = await asked(t, played(), { app: 'platform-clusters', images: { letterbox: {}, 'not-ours': { signer: workflow('platform-workflows', 'app.yml', BUILD) }, older: { commit: 'a'.repeat(40) }, 'without-parts': { noParts: true }, blocked: {}, away: { away: true } }, blocked: 'blocked' })
    const short = s.commit.slice(0, 7)
    assert.deepEqual(s.looks().filter(line => /image|built/.test(line)), [
      `fine: letterbox was built from ${short} on main, by our own shared build`, 'waits: The image not-ours does not count. There is no build record that counts for this image', `waits: The image older does not count. It was built from another commit than ${short}`,
      'waits: The image without-parts does not count. There is no parts list that counts for this image', 'waits: Security has blocked the image blocked', 'missing: Our own store does not have the image away yet, so only Pave has compared it',
    ])
    assert.equal(s.seen()!.state, 'waits')
  })

  const WRONG: [string, (ask: any, branch: () => string) => any, RegExp][] = [
    ['a commit that is not on main', (ask, branch) => ({ ...ask, commit: branch() }), /is not on main/],
    ['a version that is not newer', ask => ({ ...ask, version: 'v1.0.0' }), /v1\.0\.0 is not newer than v1\.0\.0/],
    ['no digest', ask => ({ ...ask, files: [{ name: 'platform-workflows.tgz', digest: 'the newest' }] }), /does not say exactly what comes out/],
    ['nothing at all', ask => ({ ...ask, files: [] }), /does not say exactly what comes out/],
    ['an app', ask => ({ ...ask, app: 'refunds' }), /refunds is none of our tools/],
  ]
  for (const [what, change, why] of WRONG) test(`nobody can say yes to ${what}`, async t => {
    const s = await asked(t, workFiles(), { change })
    await withKeys(s, 'elin-berg', 'tom-okafor')
    await s.approval.round()
    assert.match(`${s.seen()?.verdict.problems.join('. ')}`, why)
    await (await s.visitor('elin-berg')).yes('R-1130', s.key('elin-berg')).catch(() => {})
    await s.approval.round()
    assert.deepEqual(s.answers, [])
  })
})
