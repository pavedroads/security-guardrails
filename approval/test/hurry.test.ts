import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import type { Pave } from '../calls.ts'
import type { Seen } from '../desk.ts'
import { Hurry } from '../hurry.ts'
import type { Visit } from '../rehearse.ts'
import type { StandInKey } from '../stand-in-key.ts'
import { IMAGE, PAVE, begin, cell, played } from './begin.ts'
import { OLDER, files, older, teamText } from './people.ts'

const OTHER = `sha256:${'b'.repeat(64)}`
/** One approval service, a Pave that only listens, and an image that the clusters run. */
async function hour(t: any, org: Record<string, string> = {}) {
  const heard: any[] = [], permits: string[] = [], it = { silent: false, old: false, unsigned: false, records: [] as any[], went: (paper: any): object => ({ state: 'done', at: new Date().toISOString() }) }
  let papers = 0
  const mine = () => heard.filter(h => h.to === 'pave')
  const pave: Pave = {
    async call(_, path, body) {
      if (it.silent) throw new Error('nobody there')
      if (path === '/v1/approval/orders') { const paper = JSON.parse((body as any).paper); heard.push(paper); return Response.json({ paper: 'x', ...(paper.to === 'pave' && !it.old ? { record: `R-${2000 + mine().length}`, ...(paper.order === 'not-me' ? { back: 'R-1099' } : {}) } : {}), ...(paper.to === 'people' ? it.went(paper) : {}) }, { status: 202 }) }
      if (path === '/v1/approval/asks') return Response.json([])
      if (path.startsWith('/v1/approval/records')) return Response.json([...mine().map((h, i) => ({ record: `R-${2001 + i}`, asked: { person: h.by, at: '2026-12-25T10:00:00Z' } })), { record: 'R-1500', asked: { person: 'another-owner', at: '2026-12-25T10:00:00Z' } }, ...it.records])
      return Response.json({})
    },
    order: async list => { if (it.unsigned) throw new Error('the key service answers 503'); return JSON.stringify({ to: 'people', ...list, paper: ++papers }) }, hurry: async order => JSON.stringify({ to: 'pave', ...order }),
  }
  const s = await begin(t, played(org), { pave, production: () => ({ look: async () => [], own: async () => [], back: async () => undefined, permit: async (seen: Seen) => { permits.push(seen.request.cell!.image); return 'a permit' }, answer: async () => ({}), practice: async () => false }) })
  s.github.repo(org['repositories.yaml'] === OLDER ? older('product-api-payments')[1] : 'product-api-payments')
  s.github.repo('platform-clusters')
  s.github.repo('platform-agents', { 'upkeep/agent.yaml': 'name: upkeep\nlevels: {versions: {checkout: 2}}\n' })
  s.github.push('platform-deployments', 'main', PAVE, { 'apps/payments/production.yaml': cell('production', { app: 'payments', version: 'v2.0.0', image: `"${OTHER}"` }), 'apps/payments/staging.yaml': cell('staging', { app: 'payments', version: 'v2.0.0', image: `"${OTHER}"` }) })
  /** Pave asks to put this image of refunds live. */
  const release = (record = 'R-1077', image = IMAGE): { id: string, number: number, head: string } => {
    const branch = `pave/${record}`, head = s.github.push('platform-deployments', branch, PAVE, { 'apps/refunds/production.yaml': cell('production', { record, image: `"${image}"` }) })
    s.github.green('platform-deployments', head, 'repository')
    const number = s.github.pull('platform-deployments', branch, PAVE, { body: `Run record: ${record}` })
    return { id: `platform-deployments/${number}`, number, head }
  }
  const touch = async (v: Visit, k: StandInKey, path: string, reason = 'The laptop was stolen'): Promise<{ status: number, say: string, to?: string }> => {
    const asked = await v.ask('POST', `${path}/ask`, { reason })
    if (asked.status !== 200) return { status: asked.status, ...JSON.parse(asked.text) }
    const done = await v.ask('POST', `${path}/do`, { reason, key: k.answer(JSON.parse(asked.text)) })
    return { status: done.status, ...JSON.parse(done.text) }
  }
  const as = async (name: string, seed?: string) => { const v = await s.visitor(name), k = s.key(name, seed); return { v, touch: (path: string, reason?: string) => touch(v, k, path, reason), yes: (id: string) => v.yes(id, k), page: async (path: string) => (await v.ask('GET', path)).text } }
  const issues = (repository: string): any[] => s.github.repos.get(repository)!.issues
  /** Five minutes later: whatever failed is tried again. */
  const later = async (): Promise<void> => { s.approval.keep.db.exec('UPDATE hurry_steps SET next = NULL'); await s.approval.round() }
  /** Each paper for the sign-in, once, however often Pave got it: who is out by it, and who has to be able to come in. */
  const back = (paper: any): string[] => paper.asks.filter((who: string) => !Object.hasOwn(paper.out, who))
  const lists = (): string[] => [...new Map(heard.filter(h => h.to === 'people').map(h => [h.paper, `out: ${Object.keys(h.out).join(', ') || 'nobody'}${back(h).length ? `, and ${back(h).join(', ')} can come in?` : ''}`])).values()]
  await s.approval.round()
  assert.deepEqual(lists(), ['out: nobody'], 'the sign-in hears the list when this service begins')
  heard.length = 0; papers = 0
  return { ...s, it, pave, later, heard, lists, back, permits, release, person: as, issues, papers: (to: string) => heard.filter(h => h.to === to).map(h => h.order), check: (id: string, head: string) => s.github.check(id.split('/')[0]!, head) }
}
/** Two owners with passkeys of their own, as real people. */
async function owners(s: Awaited<ReturnType<typeof hour>>, names = ['an-owner', 'another-owner'], seed?: string): Promise<void> {
  for (const name of names) { const v = await s.visitor(name), k = s.key(name, seed); await v.ask('POST', '/keys/add', k.register(JSON.parse((await v.ask('POST', '/keys/ask', {})).text))); const { id } = s.approval.passkeys.waiting().findLast(k => k.account === name)!; s.approval.passkeys.confirm(id, { account: 'the console', what: s.approval.passkeys.confirmText(id) }) }
  s.approval.around.forget()
}
const TWO = { 'strong-accounts.yaml': 'github: {platform: an-owner, security: another-owner}\n' }
/** The clock stands still, and goes on by so many seconds. */
const clock = (t: any): (seconds: number) => void => { t.mock.timers.enable({ apis: ['Date'], now: Date.now() }); return seconds => t.mock.timers.tick(seconds * 1000) }
/** Pave opens a pull request, and our other checks are green. */
const pull = (s: Awaited<ReturnType<typeof hour>>, repository: string, tree: Record<string, string>, record: string): { id: string, head: string } => {
  const head = s.github.push(repository, `pave/${record}`, PAVE, tree)
  s.github.green(repository, head, repository === 'company-org' ? 'repository' : 'tool')
  return { id: `${repository}/${s.github.pull(repository, `pave/${record}`, PAVE, { body: `Run record: ${record}` })}`, head }
}

describe('Going back and stopping wait for nobody', () => {
  test('That was not me', async t => {
    const s = await hour(t), sofia = await s.person('sofia-marques'), live = s.release(), waits = s.change('an-owner')
    s.github.repos.get('product-api-refunds')!.runs.length = 0                                        // our own check has not ended there, so this yes is not used yet
    await s.approval.round()
    await sofia.yes(live.id); await sofia.yes(`product-api-refunds/${waits.number}`)
    assert.equal(s.check(live.id, live.head).conclusion, 'neutral')
    const list = await sofia.page('/not-me'), number = /href="\/not-me\/(\d+)"><b>Put refunds live for the first time</.exec(list)?.[1]
    assert.ok(number, 'the yes stands in the list of Sofia')
    assert.match(await sofia.page(`/not-me/${number}`), /<button type="button" id="go" class="stop">That was not me<\/button>/)
    const said = JSON.parse((await sofia.v.ask('POST', `/not-me/${number}`, {})).text)
    assert.equal(said.say, 'It has stopped. Security is called.')
    await s.approval.round()
    // The release stops, and what was not used yet is asked again.
    assert.deepEqual([s.check(live.id, live.head).conclusion, s.check(live.id, live.head).output.title], ['failure', 'Sofia said no: The yes with this name was not theirs'])
    assert.deepEqual(s.approval.keep.answers(`product-api-refunds/${waits.number}`, (await sofia.v.page(`product-api-refunds/${waits.number}`)).digest), [])
    // Pave sends every call back, and every sign-in of theirs ends.
    assert.deepEqual(s.heard.filter(h => h.to === 'pave').map(h => [h.order, h.about, h.record]), [['not-me', 'sofia-marques', 'R-1077']])
    await s.later(); await s.later()
    assert.deepEqual(s.lists(), ['out: sofia-marques', 'out: nobody, and sofia-marques can come in?'], 'once, or they would be thrown out again and again')
    assert.match(await sofia.page(said.to), /every call goes back to the version before: R-1099/)
    // The image is blocked: another release with it gets no permit, whoever says yes.
    const again = s.release('R-1078'), yuki = await s.person('yuki-tanaka')
    await s.approval.round()
    await assert.rejects(yuki.yes(again.id), /Security has blocked this image/)
    assert.equal(s.permits.length, 1)
    // Security is called at once, and the public text names nobody.
    const [alarm] = s.issues('security-guardrails')
    assert.equal(alarm.title, 'Alarm: something for Security (rehearsal)')
    assert.match(alarm.body, /For: Amara Mensah and Daniel Cho \(both invented, the owner reads this\)\./)
    assert.doesNotMatch(alarm.body, /@/, 'a rehearsal calls no real person')
    assert.doesNotMatch(alarm.title + alarm.body, /sofia|refunds|R-1077/i)
    // Sofia's key counts again only when one person from Security has confirmed it, and not by themselves.
    await assert.rejects(sofia.yes(`product-api-refunds/${waits.number}`), /Your passkey waits until|You are not one of those we ask/)
    const [key] = s.approval.passkeys.waiting(), confirm = async (name: string): Promise<number> => { const v = await s.visitor(name), asked = await v.ask('POST', `/keys/${key!.id}/ask`, {}); return asked.status !== 200 ? asked.status : (await v.ask('POST', `/keys/${key!.id}/confirm`, s.key(name).answer(JSON.parse(asked.text)))).status }
    assert.deepEqual([await confirm('sofia-marques'), await confirm('yuki-tanaka'), await confirm('amara-mensah')], [403, 403, 200])
    await sofia.yes(`product-api-refunds/${waits.number}`)
    await s.approval.round()
    assert.match(await sofia.page(said.to), /The key of Sofia Marques counts again/)
    // One issue calls for both. It stays open until the image is settled too, and closes by itself.
    const block = s.approval.hurry.open('block')[0]!
    assert.equal(alarm.state, 'open')
    assert.match(alarm.said.at(-1), new RegExp(`^This is over since \\d\\d:\\d\\d UTC\\. Security has confirmed a passkey of theirs again\\. One thing is left: the image that came in with that yes stays blocked until two people take the block away\\. .*/hurry/${block.n}$`))
    assert.equal((await (await s.person('amara-mensah')).touch(`/hurry/${block.n}`)).status, 200)
    assert.match((await (await s.person('daniel-cho')).touch(`/hurry/${block.n}`)).say, /It is over/)
    await s.approval.round(); await s.approval.round()
    assert.deepEqual([alarm.state, alarm.said.length], ['closed', 2])
    assert.match(alarm.said.at(-1), /^The block of the image is over since .* UTC\. Two people agreed\.$/)
  })
  test('their yes to end something counts no more either, after that was not me and after they were put out', async t => {
    for (const away of ['that was not me', 'put out']) {
      const s = await hour(t), amara = await s.person('amara-mensah'), tom = await s.person('tom-okafor'), daniel = await s.person('daniel-cho')
      const { to } = await amara.touch(`/hurry/block/${OTHER.slice(7)}`)
      assert.match((await tom.touch(to!)).say, /One more has to say it/)
      if (away === 'put out') await amara.touch('/hurry/out/tom-okafor'); else await tom.v.ask('POST', '/not-me/key', {})
      assert.match((await daniel.touch(to!)).say, /One more has to say it/, away)
      assert.equal(s.approval.hurry.open('block').length, 1, away)
      assert.match((await amara.touch(to!)).say, /It is over/, away)
    }
  })
  for (const then of ['put out', 'not me for another yes', 'not me without a name']) test(`the no of that was not me stands, whatever comes after it: ${then}`, async t => {
    const s = await hour(t), sofia = await s.person('sofia-marques'), amara = await s.person('amara-mensah'), { number, head } = s.change('an-owner'), id = `product-api-refunds/${number}`, live = s.release()
    await s.approval.round()
    await sofia.yes(id); await sofia.yes(live.id)
    await sofia.v.ask('POST', `/not-me/${s.approval.hurry.mine('sofia-marques').find(m => m.request === `refunds/${number}`)!.id}`, {}) // our memory says the name of the app
    await s.approval.round()
    if (then === 'put out') await amara.touch('/hurry/out/sofia-marques'); else await sofia.v.ask('POST', then === 'not me without a name' ? '/not-me/key' : `/not-me/${s.approval.hurry.mine('sofia-marques').find(m => m.request === live.id)!.id}`, {})
    await s.approval.round()
    assert.deepEqual([s.check(id, head).conclusion, s.check(id, head).output.title], ['failure', 'Sofia said no: The yes with this name was not theirs'])
  })
  test('our half of it is whole before GitHub is asked anything, and nothing of it stands when it breaks in the middle', async t => {
    const s = await hour(t), sofia = await s.person('sofia-marques'), live = s.release(), { hurry, keep, passkeys } = s.approval
    await s.approval.round(); await sofia.yes(live.id)
    const { id } = hurry.mine('sofia-marques')[0]!, letIn = (): boolean => keep.wasLetIn('platform-deployments', live.number, live.head) !== undefined
    const { stop } = keep
    keep.stop = () => { throw new Error('the power went') }
    await assert.rejects(hurry.notMe('sofia-marques', id), /the power went/)
    assert.deepEqual([hurry.open().length, letIn(), passkeys.keysOf('sofia-marques').length], [0, true, 0], 'only their key is shut')
    keep.stop = stop
    // GitHub never answers. What this machine decides itself stands before the first question to it.
    s.approval.desk.one = () => new Promise(() => {})
    void hurry.notMe('sofia-marques', id)
    await new Promise(done => setImmediate(done))
    assert.deepEqual([hurry.open().map(e => e.what), letIn(), keep.answers(live.id, s.approval.desk.open.get(live.id)!.request.sheet.digest).map(a => a.answer)], [['not-me', 'block'], false, ['no']])
  })
  test('said to Pave while we can not do our half: it comes again until it is done', async t => {
    const s = await hour(t), sofia = await s.person('sofia-marques'), live = s.release(), { hurry, keep } = s.approval, { stop } = keep
    await s.approval.round(); await sofia.yes(live.id)
    s.it.records = [{ record: 'R-1077', ask: 'release', asked: { person: 'leila-haddad', at: '2026-12-25T10:00:00Z' }, notMe: [{ person: 'sofia-marques', at: '2026-12-25T10:05:00Z' }] }]
    keep.stop = () => { throw new Error('the power went') }
    await s.approval.round()
    assert.deepEqual([hurry.open().length, s.said.some(l => /R-1077: sofia-marques says it was not them, and our half is not done yet/.test(l))], [0, true])
    keep.stop = stop
    await s.approval.round()
    assert.deepEqual(hurry.open().map(e => e.what), ['not-me', 'block'])
  })
  test('the image that came in with it: its page names the app, says who carries the line, and nobody is asked twice when it ends', async t => {
    const s = await hour(t), sofia = await s.person('sofia-marques'), live = s.release()
    await s.approval.round(); await sofia.yes(live.id)
    s.it.silent = true
    await sofia.v.ask('POST', `/not-me/${s.approval.hurry.mine('sofia-marques')[0]!.id}`, {})
    const { n } = s.approval.hurry.open('block')[0]!, page = (): Promise<string> => sofia.page(`/hurry/${n}`)
    assert.match(await page(), /<h1>refunds v1\.1\.0 is blocked<\/h1>/)
    assert.doesNotMatch(await page(), /<b>Done<\/b> Pave/)
    s.it.silent = false
    await s.later(); await s.later()
    assert.match(await page(), /<b>Done<\/b> Pave: Pave brings the line together with R-1077/)
  })
  test('a yes that was used for a look or a secret stays "was used" in the list', async t => {
    const s = await hour(t), sofia = await s.person('sofia-marques'), { keep, hurry } = s.approval
    for (const n of [1080, 1081]) keep.answered({ request: `R-${n}`, digest: 'd', head: '', account: 'sofia-marques', standIn: true, answer: 'yes', reason: '' }, 'Let Owen Price look into refunds\nApp: refunds, team checkout', {})
    keep.setFact('answered R-1080', 'passes')
    await sofia.v.ask('POST', '/not-me/key', {})
    assert.deepEqual(hurry.mine('sofia-marques').map(m => [m.request, m.state]).sort(), [['R-1080', 'went on'], ['R-1081', 'asked again']])
  })
  test('that was not me, said to Pave: this machine does its half, and calls nobody a second time', async t => {
    const s = await hour(t), sofia = await s.person('sofia-marques'), live = s.release()
    await s.approval.round(); await sofia.yes(live.id)
    s.it.records = [{ record: 'R-1077', ask: 'release', asked: { person: 'leila-haddad', at: '2026-12-25T10:00:00Z' }, notMe: [{ person: 'sofia-marques', at: '2026-12-25T10:05:00Z' }] }]
    await s.approval.round(); await s.approval.round()
    assert.equal(s.check(live.id, live.head).conclusion, 'failure')
    assert.equal(s.approval.passkeys.keysOf('sofia-marques').length, 0)
    assert.deepEqual([s.papers('pave'), s.lists(), s.issues('security-guardrails').length], [[], ['out: sofia-marques', 'out: nobody, and sofia-marques can come in?'], 0])
    assert.equal(s.approval.hurry.open('not-me').length, 1, 'once, however often Pave says it')
  })
  test('that was not me, said to Pave about R-107, and their yes to R-1077 is newer: the one they mean is stopped', async t => {
    const s = await hour(t), sofia = await s.person('sofia-marques'), meant = s.release('R-107'), newer = s.release('R-1077')
    await s.approval.round(); await sofia.yes(meant.id); await sofia.yes(newer.id)
    s.it.records = [{ record: 'R-107', ask: 'release', asked: { person: 'leila-haddad', at: '2026-12-25T10:00:00Z' }, notMe: [{ person: 'sofia-marques', at: '2026-12-25T10:05:00Z' }] }]
    await s.approval.round()
    assert.deepEqual(s.approval.hurry.open('not-me').map(e => [e.more.record, e.more.request]), [['R-107', meant.id]])
  })
  test('a played person of Security confirms played keys, and never the key of a real account', async t => {
    const s = await hour(t, TWO), v = await s.visitor('an-owner'), k = s.key('an-owner')
    await v.ask('POST', '/keys/add', k.register(JSON.parse((await v.ask('POST', '/keys/ask', {})).text)))
    const { id } = s.approval.passkeys.waiting()[0]!, amara = await s.visitor('amara-mensah')
    assert.equal((await amara.ask('POST', `/keys/${id}/ask`, {})).status, 403)
    assert.equal(s.approval.passkeys.keysOf('an-owner').length, 0)
  })
  test('a real person says it, without a yes to name: the real people of Security are called, and the console can confirm the key', async t => {
    const s = await hour(t, TWO)
    await owners(s)
    const { status } = await (await s.visitor('an-owner')).ask('POST', '/not-me/key', {})
    await s.approval.round()
    const alarm = s.issues('security-guardrails').find(i => i.labels.some((l: any) => l.name === 'alarm'))
    assert.deepEqual([status, alarm.title, [...alarm.assignees].sort(), s.approval.passkeys.keysOf('an-owner').length], [200, 'Alarm: something for Security', ['an-owner', 'another-owner', 'owners-second'], 0], 'every account of theirs')
    assert.match(alarm.body, /@another-owner/)
    assert.deepEqual(s.lists(), ['out: 11, 13', 'out: nobody, and 11, 13 can come in?'], 'and it counts for every account of theirs')
  })
  test('an issue of somebody else with our mark in it is not ours: whoever has to look is called all the same', async t => {
    const s = await hour(t, TWO)
    await owners(s)
    const v = await s.visitor('an-owner')
    await s.approval.around.now(); s.github.down = true
    await v.ask('POST', '/not-me/key', {})
    const { n, at } = s.approval.hurry.all()[0]!
    s.issues('security-guardrails').push({ number: 99, state: 'open', title: 'A question', user: { login: 'pavedroads-approval[bot]', id: 4711 }, assignees: [], labels: [{ name: 'alarm' }], body: `<!-- in a hurry ${n} ${at} -->` })
    s.github.down = false
    await s.later()
    assert.deepEqual(s.issues('security-guardrails').filter(i => i.labels.some((l: any) => l.name === 'alarm')).map(i => i.title), ['A question', 'Alarm: something for Security'])
  })
  test('one of the people who are called has another name on GitHub now: the others get the issue all the same', async t => {
    const s = await hour(t, TWO)
    await owners(s)
    s.github.unknown.add('another-owner')
    await (await s.visitor('an-owner')).ask('POST', '/not-me/key', {})
    await s.approval.round()
    const alarm = s.issues('security-guardrails').find(i => i.labels.some((l: any) => l.name === 'alarm'))
    assert.deepEqual([...alarm.assignees].sort(), ['an-owner', 'owners-second'])
    assert.match(alarm.body, /@an-owner/)
    assert.doesNotMatch(alarm.body, /@another-owner/)
  })
  test('only your own yes can be the one that was not yours', async t => {
    const s = await hour(t), sofia = await s.person('sofia-marques'), live = s.release()
    await s.approval.round(); await sofia.yes(live.id)
    const yuki = await s.person('yuki-tanaka'), answer = await yuki.v.ask('POST', '/not-me/1', {})
    assert.equal(answer.status, 403)
    assert.doesNotMatch(await yuki.page('/not-me'), /refunds/)
    assert.equal(s.approval.passkeys.keysOf('yuki-tanaka').length, 1)
  })

  test('One person from Security puts somebody out, and two let them in again', async t => {
    const s = await hour(t), owen = await s.person('owen-price'), amara = await s.person('amara-mensah'), { number } = s.change('an-owner')
    s.github.repos.get('product-api-refunds')!.runs.length = 0
    await s.approval.round(); await owen.yes(`product-api-refunds/${number}`)
    const page = await amara.page('/hurry/out/owen-price')
    assert.match(page, /<h1>Put Owen Price out<\/h1>\n<p class="exactly">owen-price, engineer in Checkout<\/p>/)
    assert.match(page, /<button type="button" id="go" class="stop">Put Owen Price out<\/button>/)
    assert.equal((await amara.touch('/hurry/out/owen-price', ' ')).say, 'Say in a few words why. Others have to understand it later.')
    const { status, say, to } = await amara.touch('/hurry/out/owen-price')
    assert.deepEqual([status, say], [200, 'Owen Price is out here. The next page says when their sign-in has closed.'])
    // From the same second: no page, no key, no yes, and nobody waits for them.
    assert.deepEqual([(await owen.v.ask('GET', '/')).status, s.approval.passkeys.keysOf('owen-price', true).length], [403, 0])
    await s.approval.round()
    assert.equal(s.approval.passkeys.keysOf('owen-price', true).length, 0, 'and no round gives them a new key')
    assert.equal(s.approval.keep.db.prepare("SELECT count(*) AS n FROM answers WHERE account = 'owen-price' AND void IS NULL").get()!.n, 0)
    assert.match(s.approval.desk.open.get(`refunds/${number}`)!.title, /Leila wrote it\. Sofia, Yuki, Marta, Ravi or Chloe can read it/)
    assert.deepEqual(s.heard.map(h => [h.to, h.order, h.about ?? Object.keys(h.out), h.by, h.reason]), [['pave', 'out', 'owen-price', 'amara-mensah', 'The laptop was stolen'], ['people', 'out', ['owen-price'], undefined, undefined]])
    assert.match(s.heard[1].out['owen-price'], /^20\d\d-.*Z by amara-mensah$/)
    const [issue] = s.issues('company-org')
    assert.match(issue.body, /For: Sofia Marques \(invented, the owner reads this\)\./)    // the lead
    assert.doesNotMatch(issue.title + issue.body, /owen|laptop/i)
    assert.match(issue.body, /^Security put somebody of your team out, in a hurry\. Their sign-in closes, and .*\n\n\*\*What to do now:\*\* Talk to them, by voice\./, 'the sign-in was not asked yet, so nobody reads that it is closed')
    assert.match(await amara.page(to!), /Owen Price is out[\s\S]*Amara: The laptop was stolen \(rehearsal\)[\s\S]*Pave has written it down as R-2001/)
    // In again: Amara alone is not enough, and Owen's colleague Leila is none of the two.
    assert.match((await (await s.person('leila-haddad')).touch(to!)).say, /^No\. Two people end this: /)
    assert.equal((await amara.touch(to!)).say, 'Your yes is kept. One more has to say it.')
    assert.match((await amara.touch(to!)).say, /^Your yes is there\. /)
    assert.equal((await owen.v.ask('GET', '/')).status, 403)
    assert.equal((await (await s.person('daniel-cho')).touch(to!)).say, 'It is over. The rest goes its way.')
    await s.approval.round()
    assert.equal((await owen.v.ask('GET', '/')).status, 200)
    assert.deepEqual([s.heard.slice(2).map(h => [h.to, h.order]), s.lists().at(-1)], [[['pave', 'out again'], ['people', 'in']], 'out: nobody, and owen-price can come in?'])
    assert.equal(issue.state, 'closed')
    assert.match(issue.said.at(-1), /^This is over since \d\d:\d\d UTC\. Two people agreed\.$/)
  })
  test('nobody else puts somebody out, nobody puts themselves out, and a played key puts out no real account', async t => {
    const s = await hour(t), tries: [string, string, RegExp][] = [['sofia-marques', 'owen-price', /^No\. Only Security puts somebody out\. Ask Amara or Daniel\./], ['tom-okafor', 'owen-price', /Only Security/], ['amara-mensah', 'amara-mensah', /You can't put yourself out/], ['amara-mensah', 'an-owner', /You are played in a rehearsal/], ['amara-mensah', 'nobody-here', /Nobody and nothing here has this name/]]
    for (const [who, whom, why] of tries) assert.match((await (await s.person(who)).touch(`/hurry/out/${whom}`)).say, why)
    assert.deepEqual([s.heard.length, s.approval.hurry.open().length], [0, 0])
  })
  test('the form for a name takes it as GitHub writes it, with capital letters too', () => {
    const script = readFileSync(new URL('../hurry.js', import.meta.url), 'utf8').replace(/^import .*$/m, ''), said: string[] = []
    const typed = (what: string, value: string): string => {
      let submit: any; const form = { dataset: { what }, addEventListener: (_: string, on: any) => { submit = on } }, found: Record<string, object> = { '.other': form, '#other': { value } }
      new Function('document', 'location', 'tell', script)({ querySelector: (one: string) => found[one] }, { assign: (to: string) => said.push(to) }, (one: string) => said.push(one))
      submit({ preventDefault() {}, currentTarget: form }); return said.pop()!
    }
    assert.deepEqual([typed('out', ' A-Reader '), typed('agent', 'upkeep'), typed('block', `refunds@${IMAGE}`)], ['/hurry/out/a-reader', '/hurry/agent/upkeep', `/hurry/block/${IMAGE.slice(7)}`])
    assert.match(typed('out', 'two words'), /^Nobody and nothing is called like that\./)
  })
  test('Security blocks an image alone, and taking the block away takes two', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah'), path = `/hurry/block/${'b'.repeat(64)}`
    assert.match(await amara.page('/hurry/block'), /<b>payments v2\.0\.0<\/b><span>in production and staging, bbbbbbbbbbbb<\/span>/)
    assert.match((await (await s.person('tom-okafor')).touch(path)).say, /Only Security blocks an image/)
    const { to, say } = await amara.touch(path, 'It sends card numbers away')
    assert.equal(say, 'payments v2.0.0 is blocked.')
    const release = s.release('R-1080', OTHER)
    await s.approval.round()
    await assert.rejects((await s.person('sofia-marques')).yes(release.id), /Security has blocked this image/)
    assert.deepEqual([s.permits, s.heard.map(h => [h.order, h.about, h.app, h.rehearsal])], [[], [['block', OTHER, 'payments', true]]])
    assert.equal(s.issues('product-api-payments')[0].title, 'An image was blocked (rehearsal)')
    // Tom from Platform may be the first one, but then one from Security has to follow.
    const tom = await s.person('tom-okafor')
    assert.equal((await tom.touch(to!)).say, 'Your yes is kept. One more has to say it.')
    assert.match((await (await s.person('elin-berg')).touch(to!)).say, /One of the two has to be Amara or Daniel/)
    assert.equal((await (await s.person('daniel-cho')).touch(to!)).say, 'It is over. The rest goes its way.')
    await s.approval.round()
    await (await s.person('sofia-marques')).yes(release.id)
    assert.deepEqual(s.permits, [OTHER])
  })
  test('the repository of an app gets another name in between: its team is called where the app lives, and the issue from before closes too', async t => {
    const s = await hour(t, { 'repositories.yaml': OLDER }), [, OLD] = older('product-api-payments'), amara = await s.person('amara-mensah'), at = `/hurry/block/${'b'.repeat(64)}`
    await amara.touch(at); await s.later()
    assert.deepEqual(s.issues(OLD).map(i => [i.title, i.state]), [['An image was blocked (rehearsal)', 'open']])
    s.github.push('company-org', 'main', 'an-owner', { 'repositories.yaml': OLDER.replace(`${OLD}: checkout`, `product-api-payments: {team: checkout, was: ${OLD}}`) }); s.approval.around.forget(); await s.approval.round()
    s.github.rename(OLD, 'product-api-payments')
    assert.match(await amara.page('/hurry/1'), /Take the block from payments v2\.0\.0/)
    await amara.touch('/hurry/1'); await (await s.person('tom-okafor')).touch('/hurry/1'); await s.later()
    const [first] = s.issues('product-api-payments')
    assert.deepEqual([first.state, first.said.length], ['closed', 1])
    await amara.touch(at); await s.later()
    assert.deepEqual(s.issues('product-api-payments').map(i => i.state), ['closed', 'open'], 'the next one is opened where the app lives now')
    assert.match(s.issues('product-api-payments')[1].body, /Security blocked the image of payments v2\.0\.0, in a hurry/, 'and people read the name of the app')
  })
  test('that was not me, said after the repository got another name: the yes from before is stopped', async t => {
    const s = await hour(t, { 'repositories.yaml': OLDER }), [, OLD] = older('product-api-refunds'), sofia = await s.person('sofia-marques'), { number, head } = s.change('an-owner')
    await s.approval.round(); await sofia.yes(`${OLD}/${number}`)
    assert.equal(s.github.check(OLD, head).conclusion, 'neutral')
    s.github.push('company-org', 'main', 'an-owner', { 'repositories.yaml': OLDER.replace(`${OLD}: checkout`, `product-api-refunds: {team: checkout, was: ${OLD}}`) }); s.approval.around.forget(); await s.approval.round()
    s.github.rename(OLD, 'product-api-refunds')
    const id = /href="\/not-me\/(\d+)"/.exec(await sofia.page('/not-me'))![1]
    assert.equal(JSON.parse((await sofia.v.ask('POST', `/not-me/${id}`, {})).text).say, 'It has stopped. Security is called.')
    await s.approval.round()
    const { conclusion, output } = s.github.check('product-api-refunds', head)
    assert.deepEqual([conclusion, output.title], ['failure', 'Sofia said no: The yes with this name was not theirs'])
    assert.equal(s.approval.keep.wasLetIn('product-api-refunds', number, head), undefined)
    assert.equal(s.approval.keep.db.prepare("SELECT count(*) AS n FROM answers WHERE answer = 'no'").get()!.n, 1, 'one no is enough for both names')
  })
  test('whoever answers for an agent is called when it was paused, and Security beside them', async t => {
    const s = await hour(t), leila = await s.person('leila-haddad')
    s.github.push('platform-agents', 'main', 'x', { 'upkeep/agent.yaml': 'name: upkeep\nlead: elin-berg\nlevels: {versions: {checkout: 2}}\n' })
    assert.deepEqual(await s.approval.hurry.agents(), ['upkeep'], 'the page can name it')
    await leila.touch('/hurry/agent/upkeep', 'It changes the wrong lines')
    await s.approval.round()
    assert.match(s.issues('platform-agents')[0].body, /For: Elin Berg, Amara Mensah and Daniel Cho \(all invented, the owner reads this\)\./)
  })
  test('everybody of us pauses an agent alone, and starting it again takes two', async t => {
    const s = await hour(t), leila = await s.person('leila-haddad')
    const { say, to } = await leila.touch('/hurry/agent/upkeep', 'It changes the wrong lines')
    assert.equal(say, 'upkeep is paused.')
    await s.approval.round()
    assert.deepEqual(s.heard.map(h => [h.order, h.about, h.by, h.n, Number.isNaN(Date.parse(h.at))]), [['agent', 'upkeep', 'leila-haddad', 1, false]])
    assert.equal((await leila.touch(to!)).say, 'Your yes is kept. One more has to say it.')
    // Another reason stands beside the first one, and each has to be agreed away by itself.
    const second = await (await s.person('sofia-marques')).touch('/hurry/agent/upkeep', 'It works at night')
    assert.match((await (await s.person('marta-nowak')).touch(to!)).say, /It is over/)
    assert.deepEqual(s.approval.hurry.open('agent').map(e => e.reason), ['It works at night'])
    await s.approval.round()
    assert.deepEqual(s.heard.at(-1).people, ['leila-haddad', 'marta-nowak'], 'Pave hears who agreed')
    assert.notEqual(second.to, to)
    assert.equal((await leila.touch('/hurry/agent/all', 'Nobody knows which one it is')).say, 'All agents are paused.')
    assert.match((await leila.touch('/hurry/agent/nobody')).say, /Nobody and nothing here has this name/)
  })
})

describe('What works while Pave is down', () => {
  test('GitHub is silent, and an agent has to stop: by its name or all of them, and an image by its digest', async t => {
    const s = await hour(t), leila = await s.person('leila-haddad')
    s.github.down = true
    assert.match(await leila.page('/hurry/agent'), /GitHub is silent,<\/b> so the agents can't be listed now[\s\S]*href="\/hurry\/agent\/all"[\s\S]*data-what="agent"/)
    assert.match(await leila.page('/hurry/agent/upkeep'), /nobody can look now whether there is an agent called upkeep\. If there is one, it stops\./)
    assert.equal((await leila.touch('/hurry/agent/upkeep', 'It works at night')).say, 'upkeep is paused.')
    assert.equal((await leila.touch('/hurry/agent/all', 'Nobody knows which one it is')).say, 'All agents are paused.')
    assert.match(await (await s.person('amara-mensah')).page('/hurry/block'), /GitHub does not name our images now,<\/b> so there is no list\. Blocking works all the same/)
    await s.approval.hurry.round()
    assert.deepEqual(s.papers('pave'), ['agent', 'agent'], 'Pave hears it, whatever GitHub does')
  })
  test('all that this machine decides ends at once, and the rest goes out by itself when Pave is back', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah'), owen = await s.person('owen-price')
    s.it.silent = true
    s.approval.keep.setFact('records since', new Date(Date.now() - 600_000).toISOString())
    assert.match(await amara.page('/hurry'), /Pave is silent\.[\s\S]*by hand/)
    const { to } = await amara.touch('/hurry/out/owen-price')
    await s.approval.round()
    assert.equal((await owen.v.ask('GET', '/')).status, 403)
    assert.equal(s.issues('company-org').length, 1)
    assert.match(await amara.page(to!), /<li class="missing"><b>Waits<\/b> Pave: /)
    s.it.silent = false
    await s.later(); await s.approval.round()
    assert.deepEqual([s.papers('pave'), s.lists(), s.issues('company-org').length], [['out'], ['out: owen-price'], 1])
    assert.match(await amara.page(to!), /Sign-in: closed since \d\d:\d\d UTC\. A pass that they still hold ends by itself within five minutes/)
  })
  test('GitHub is silent too: with the teams of a moment ago, whoever is out is out, and the page goes on', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah'), owen = await s.person('owen-price')
    s.it.silent = true; s.github.down = true
    const { say, to } = await amara.touch('/hurry/out/owen-price')
    assert.equal(say, 'Owen Price is out here. The next page says when their sign-in has closed.')
    assert.deepEqual([(await owen.v.ask('GET', '/')).status, (await s.approval.around.now()).company.teams.get('checkout')!.members.find(m => m.name === 'owen-price')!.away], [403, true])
    assert.match(await amara.page(to!), /<b>Waits<\/b> Told: /)
    assert.equal((await amara.v.ask('GET', '/hurry/block')).status, 200)
  })
  test('let in again before Pave is back: nobody is put out late, and an order that may have arrived is followed by the one that opens', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah')
    s.it.silent = true
    const { to } = await amara.touch('/hurry/out/owen-price')
    await amara.touch(to!); await (await s.person('daniel-cho')).touch(to!); await s.approval.hurry.round()
    assert.match(await amara.page(to!), /Sign-in: It was over before the sign-in had done it/, 'at once, however long that step had to wait')
    s.it.silent = false
    await s.later(); await s.later()
    assert.deepEqual([s.papers('pave'), s.lists()], [[], ['out: nobody, and owen-price can come in?']])
  })
  test('GitHub is silent from the first touch until it is over: nobody is called late, and nothing is said that did not happen', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah')
    await s.person('daniel-cho')
    s.github.down = true
    const { to } = await amara.touch('/hurry/out/owen-price')
    await amara.touch(to!); await (await s.person('daniel-cho')).touch(to!); await s.approval.hurry.round()
    assert.match(await amara.page(to!), /Told again: The first call has not gone out yet/)
    s.github.down = false
    await s.later(); await s.later()
    assert.equal(s.issues('company-org').length, 0)
    assert.match(await amara.page(to!), /Told again: Nothing had gone out/)
  })
  test('a Pave that takes the paper and does nothing with it is not believed', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah')
    s.it.old = true
    const { to } = await amara.touch(`/hurry/block/${'b'.repeat(64)}`)
    await s.approval.round()
    assert.match(await amara.page(to!), /<b>Waits<\/b> Pave: Pave does not know this order yet/)
    s.it.old = false
    await s.later()
    assert.match(await amara.page(to!), /Pave has written it down as R-200\d/)
  })
})

describe('The page says how far the sign-in is, and never more than is true', () => {
  const plain = (html: string): string => html.slice(html.indexOf('<main>')).replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/\s+/g, ' ')
  const people = (s: Awaited<ReturnType<typeof hour>>): [string, number][] => s.heard.filter(h => h.to === 'people').map(h => [h.order, h.paper])
  /** Everybody waits since a minute and a half. */
  const older = (s: Awaited<ReturnType<typeof hour>>): void => { s.approval.keep.db.prepare("UPDATE hurry SET more = json_set(more, '$.since', ?)").run(new Date(Date.now() - 90_000).toISOString()) }
  test('on its way, too slow, and done: the same order until its time is over, and then a new one', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah'), wait = clock(t)
    s.it.went = () => ({ state: 'waits' })
    const { to } = await amara.touch('/hurry/out/owen-price')
    await s.later(); await s.later()
    assert.match(plain(await amara.page(to!)), /Owen Price is out here, and their sign-in is still open .*Waits Sign-in: still open\. The order is on its way since \d\d:\d\d UTC/)
    assert.doesNotMatch(plain(await amara.page(to!)), /Do this now/)
    assert.match(plain(await amara.page('/hurry')), /Stopped now Owen Price is out here, and their sign-in is still open/)
    assert.deepEqual([...new Set(people(s).map(String))], ['out,1'], 'the same paper each time')
    older(s); await s.later()
    assert.match(plain(await amara.page(to!)), /still open\. The order waits since \d\d:\d\d UTC, because the sign-in does not answer .*Do this now Whoever has their laptop can still sign in\. Do not wait: .*main\.ts out owen-price amara-mensah .*stays closed until somebody opens it by hand.*In a hurry/)
    s.it.silent = true; await s.later()
    assert.match(plain(await amara.page(to!)), /because Pave does not answer/)
    s.it.silent = false; wait(301); await s.later()
    assert.deepEqual([people(s).at(-1), new Set(s.heard.filter(h => h.to === 'people').map(h => h.serial)).size], [['out', 2], 1], 'its time was over, and they are not out yet. It is still the same list')
    s.it.went = () => ({ state: 'done', at: '2026-12-25T05:41:07.000Z' })
    await s.later()
    const said = plain(await amara.page(to!)), heard = s.heard.length
    assert.match(said, /^ ?Owen Price is out 0?\d.*Done Sign-in: closed since 05:41 UTC\. A pass that they still hold ends by itself within five minutes/)
    assert.doesNotMatch(said, /Waits|Do this now/)
    await s.later(); await s.later()
    assert.equal(s.heard.length, heard, 'what is done is not asked again')
    wait(3700); await s.later(); await s.later()
    assert.deepEqual([s.heard.length, people(s).at(-1)], [heard + 1, ['in', 3]], 'but the sign-in hears the list once each hour, and nobody is called at night for that')
  })
  test('each round looks after a door that is still open, however often it was in vain', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah')
    s.it.went = () => ({ state: 'waits' })
    await amara.touch('/hurry/out/owen-price')
    for (let n = 0; n < 6; n++) await s.later()
    const { next } = s.approval.keep.db.prepare("SELECT next FROM hurry_steps WHERE step = 'sign-in'").get() as { next: string }
    assert.ok(Date.parse(next) - Date.now() < 15_000)
  })
  test('the sign-in refuses a list: the page says so and what to do, and a minute later a new paper goes out', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah'), wait = clock(t)
    s.it.went = () => ({ state: 'refused' })
    const { to } = await amara.touch('/hurry/out/owen-price')
    await s.later(); await s.later()
    assert.deepEqual(people(s), [['out', 1]])
    assert.match(plain(await amara.page(to!)), /Waits Sign-in: still open\. The sign-in refused the list at \d\d:\d\d UTC, and its log says why\. A new one follows .*Do this now/)
    wait(61); await s.later()
    assert.deepEqual(people(s), [['out', 1], ['out', 2]])
  })
  test('the sign-in has the list and can not shut them: the page never says closed, and names the line by hand', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah')
    s.it.went = () => ({ state: 'nobody' })
    const { to } = await amara.touch('/hurry/out/owen-price'); await s.later()
    assert.match(plain(await amara.page(to!)), /their sign-in is still open .*Waits Sign-in: still open\. The sign-in has the list, and can't shut them yet\. Its log says why .*Do this now .*main\.ts out owen-price amara-mensah/)
    const { next } = s.approval.keep.db.prepare("SELECT next FROM hurry_steps WHERE step = 'sign-in'").get() as { next: string }
    assert.ok(Date.parse(next) - Date.now() < 15_000, 'and each round asks again')
    s.it.went = () => ({ state: 'done', at: '2026-12-25T05:41:07.000Z' }); await s.later()
    assert.match(plain(await amara.page(to!)), /Done Sign-in: closed since 05:41 UTC/)
  })
  for (const [why, begins] of Object.entries({ 'the sign-in refuses the list': it => { it.went = () => ({ state: 'refused' }) }, 'the sign-in can not shut them': it => { it.went = () => ({ state: 'nobody' }) }, 'Pave is silent': it => { it.silent = true }, 'nothing here signs a paper': it => { it.unsigned = true } } as Record<string, (it: Awaited<ReturnType<typeof hour>>['it']) => void>))
    test(`somebody who has to go is still in after a minute, and Pave calls nobody: this service calls Platform (${why})`, async t => {
      const s = await hour(t), amara = await s.person('amara-mensah'), wait = clock(t), calls = (): any[] => s.issues('platform-clusters')
      begins(s.it)
      const { to } = await amara.touch('/hurry/out/owen-price'); await s.later()
      assert.equal(calls().length, 0, 'a minute is not over')
      for (let n = 0; n < 3; n++) { wait(61); await s.later(); await s.later() }
      assert.deepEqual(calls().map(i => [i.title, i.state, i.assignees]), [['The sign-in does not do what Security asked for (rehearsal)', 'open', []]], 'once, and a rehearsal calls no real person')
      assert.match(calls()[0].body, /Do not wait\. Close their sign-in by hand, with the line on that page\.[\s\S]*For: Tom Okafor, Elin Berg and Mateo Ruiz \(all invented, the owner reads this\)\./)
      assert.doesNotMatch(calls()[0].title + calls()[0].body, /owen|laptop/i)
      assert.match(plain(await amara.page(to!)), /Done Platform: An issue calls Platform, because this takes too long/)
      Object.assign(s.it, { silent: false, unsigned: false, went: () => ({ state: 'done' }) }); wait(61); await s.later(); await s.later()
      assert.deepEqual([calls().map(i => i.state), calls()[0].said.at(-1).replace(/\d\d:\d\d/, '')], [['closed'], 'This is over since  UTC. The sign-in has done it, or nobody waits for it any more.'])
    })
  test('the order waits at the sign-in: Pave calls Platform for that itself, and this service calls nobody', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah'), wait = clock(t)
    s.it.went = () => ({ state: 'waits' }); await amara.touch('/hurry/out/owen-price'); wait(90); await s.later(); await s.later()
    assert.equal(s.issues('platform-clusters').length, 0)
  })
  for (const end of ['the sign-in has done it', 'they are in again']) test(`${end} before anybody was called: then nobody is`, async t => {
    const s = await hour(t), amara = await s.person('amara-mensah'), wait = clock(t); await s.person('daniel-cho')
    s.it.went = () => ({ state: 'refused' }); s.github.down = true
    const { to } = await amara.touch('/hurry/out/owen-price'); await s.approval.hurry.round(); wait(61); await s.approval.hurry.round()
    assert.match(plain(await amara.page(to!)), /Waits Platform: /)
    if (end === 'they are in again') { await amara.touch(to!); await (await s.person('daniel-cho')).touch(to!); await s.approval.hurry.round() }
    s.it.went = () => ({ state: 'done' }); wait(61); await s.approval.hurry.round(); s.github.down = false; wait(301); await s.later(); await s.later()
    assert.match(plain(await amara.page(to!)), /Done Platform: It was over before this went out .*Done Platform again: Nothing had gone out/)
    assert.equal(s.issues('platform-clusters').length, 0)
  })
  test('each change has a number of its own, and so has each start: a list names those before it, so the sign-in sees when this service has forgotten something', async t => {
    const s = await hour(t), wait = clock(t), amara = await s.person('amara-mensah'), { keep, passkeys, github, around, desk } = s.approval, papers = (): any[] => s.heard.filter(h => h.to === 'people')
    const again = async (): Promise<any> => { wait(5); const hurry = Object.assign(new Hurry({ keep, passkeys, github, address: 'http://approval.test', pave: s.pave, log: () => {} }), { around, desk }); await hurry.round(); return papers().at(-1) }
    await amara.touch('/hurry/out/owen-price'); await s.approval.round(); const [first] = papers(), copy = keep.fact('list')!
    wait(5); await amara.touch('/hurry/out/ben-whitfield'); await s.approval.round(); const second = papers().at(-1)
    assert.deepEqual([second.serial > first.serial, second.after], [true, [first.serial]])
    // Nobody hears the next two. Each of them can have arrived all the same.
    s.it.silent = true; wait(5); await amara.touch('/hurry/out/chloe-dubois'); await s.approval.round(); s.it.silent = false
    const third = await again()
    assert.deepEqual([third.after.length, third.after[0], third.after.at(-1) < third.serial], [2, second.serial, true])
    // It comes back from a copy of its memory. The clock goes on, and the lists of the lost time stand nowhere.
    keep.setFact('list', copy); const fourth = await again()
    assert.deepEqual([fourth.serial > third.serial, ...[first, second, third].map(list => fourth.after.includes(list.serial))], [true, true, false, false])
    keep.dropFact('list'); const fifth = await again()
    assert.deepEqual([fifth.serial > fourth.serial, ...[first, second, third, fourth].map(list => fifth.after.includes(list.serial))], [true, false, false, false, false])
    // For a month nobody heard anything, and a paper is no book. The last one that the sign-in had for sure stays in it.
    keep.setFact('list', JSON.stringify({ serial: 3000, after: Array.from({ length: 2000 }, (_, i) => i + 7), shut: {} })); const { after } = await again()
    assert.deepEqual([after.length, after[0], after.includes(3000)], [1000, 7, true])
  })
  test('the sign-in refuses a list because of its number: the next one has another', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah'), wait = clock(t); s.it.went = () => ({ state: 'refused' })
    await amara.touch('/hurry/out/owen-price'); await s.later(); wait(61); await s.later()
    const [one, two] = s.heard.filter(h => h.to === 'people'); assert.ok(two.serial > one.serial)
  })
  test('that was not me: they are asked for again when every sign-in of theirs has ended, and not before', async t => {
    const s = await hour(t), sofia = await s.person('sofia-marques')
    s.it.went = () => ({ state: 'waits' })
    const { to } = JSON.parse((await sofia.v.ask('POST', '/not-me/key', {})).text)
    await s.later()
    assert.deepEqual(s.lists(), ['out: sofia-marques'])
    assert.match(plain(await sofia.page(to)), /Waits Sign-in: still open\. The order is on its way since .*Waits Sign-in again: It follows when every sign-in of theirs has ended/)
    s.it.went = paper => ({ state: s.back(paper).length ? 'waits' : 'done', at: '2026-12-25T05:42:00.000Z' })
    await s.later()
    assert.match(plain(await sofia.page(to)), /Done Sign-in: every sign-in of theirs ended at 05:42 UTC Waits Sign-in again: still closed\. The order is on its way/)
    s.it.went = () => ({ state: 'done', at: '2026-12-25T05:43:00.000Z' })
    await s.later()
    assert.match(plain(await sofia.page(to)), /Done Sign-in again: they can sign in anew since 05:43 UTC/)
    assert.deepEqual(s.lists(), ['out: sofia-marques', 'out: nobody, and sofia-marques can come in?'])
  })
  test('let in again while the first list still waits: a new list comes after it, and they stay out when Security has put them out once more', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah'), daniel = await s.person('daniel-cho')
    s.it.went = () => ({ state: 'waits' })
    const { to } = await amara.touch('/hurry/out/owen-price')
    await amara.touch(to!); await daniel.touch(to!); await s.later()
    assert.ok(s.lists().includes('out: nobody, and owen-price can come in?'))
    assert.match(plain(await amara.page(to!)), /Owen Price may come in again, and is not in yet .*Waits Sign-in again: still closed\. The order is on its way since/)
    // The sign-in stays silent, and Security puts them out once more.
    const second = await amara.touch('/hurry/out/owen-price', 'It was them after all')
    s.it.went = () => ({ state: 'done' }); await s.later(); await s.later()
    assert.equal(s.lists().at(-1), 'out: owen-price', 'no newer list opens the door')
    assert.match(plain(await amara.page(to!)), /Owen Price is out once more .*it stays closed, because Security has put them out once more/)
    assert.match(plain(await amara.page(second.to!)), /Owen Price is out \d/)
  })
  test('a list without them went out, and nobody heard how that went: what was true before is not said any more', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah'), { to } = await amara.touch('/hurry/out/owen-price'); await s.later()
    assert.match(plain(await amara.page(to!)), /Done Sign-in: closed since/)
    s.it.went = () => ({ state: 'waits' }); await amara.touch(to!); await (await s.person('daniel-cho')).touch(to!); await s.later()
    const second = await amara.touch('/hurry/out/owen-price', 'It was them after all'); await s.later()
    assert.match(plain(await amara.page(second.to!)), /their sign-in is still open .*Waits Sign-in: still open/)
    s.it.went = () => ({ state: 'done' }); await s.later()
    assert.match(plain(await amara.page(second.to!)), /Done Sign-in: closed since/)
  })
  test('a real person is in again when their line stands in company-org again, and not before', async t => {
    const with_ = { ...TWO, 'accounts.yaml': 'an-owner: 11\nanother-owner: 12\na-reader: 14\n', 'teams/checkout.yaml': teamText('checkout', m => m.replace('leila-haddad: engineer', 'leila-haddad: {role: engineer, playedBy: a-reader}')) }
    const s = await hour(t, with_)
    await owners(s)
    s.it.went = () => ({ state: 'done', at: '2026-12-25T05:41:07.000Z' })
    const one = await s.person('an-owner'), two = await s.person('another-owner'), { to } = await one.touch('/hurry/out/a-reader'), merge = async (id: string): Promise<void> => { s.github.merge('company-org', Number(id.split('/')[1])); s.approval.around.forget(); await s.later() }
    await s.approval.round()
    const gone = pull(s, 'company-org', { 'accounts.yaml': 'an-owner: 11\nanother-owner: 12\n', 'teams/checkout.yaml': teamText('checkout') }, 'R-2001')
    await s.approval.round(); await merge(gone.id)
    await one.touch(to!)
    assert.equal((await two.touch(to!)).say, 'It is agreed. The next page says when they are in again.')
    await s.later(); await s.later()
    const record = s.approval.hurry.recordOf(1, 'pave again')!, [issue] = s.issues('company-org')
    assert.match(await one.page(to!), new RegExp(`<h1>a-reader may come in again, and is not in yet</h1>[\\s\\S]*<b>Waits</b> Sign-in again: Security keeps them out no more\\. It opens with their line in company-org[\\s\\S]*<b>Waits</b> Their line: it is not back in company-org yet, and without it they get in nowhere\\. Pave asks for it, and one from Security reads it: <a href="/requests/${record}">`))
    assert.match(plain(await one.page(to!)), /They need a new passkey, because theirs are gone\./)
    assert.equal(issue.state, 'open', 'whoever was called reads that it is over when it is')
    // Pave brings the lines back. Whoever let them in first counts as the one who asks, so the other one reads it.
    const back = pull(s, 'company-org', { 'accounts.yaml': with_['accounts.yaml'], 'teams/checkout.yaml': with_['teams/checkout.yaml'] }, record)
    await s.approval.round()
    assert.equal(s.github.check('company-org', back.head).status, 'in_progress')
    await assert.rejects(one.yes(back.id))
    await two.yes(back.id); await s.approval.round()
    assert.equal(s.github.check('company-org', back.head).conclusion, 'success')
    // The line stands there, and something else keeps the account shut. The sign-in says so, and nobody reads that it is open.
    s.it.went = paper => ({ state: s.back(paper).length ? 'nobody' : 'done', at: '2026-12-25T06:10:00.000Z' })
    await merge(back.id); await s.later()
    assert.match(plain(await one.page(to!)), /^ ?a-reader may come in again, and is not in yet .*Waits Sign-in again: not open yet, and nothing here keeps them out\. .*Done Their line: it stands in company-org again/)
    s.it.went = () => ({ state: 'done', at: '2026-12-25T06:12:00.000Z' }); await s.later()
    assert.match(plain(await one.page(to!)), /^ ?a-reader is in again .*Done Sign-in again: open since 06:12 UTC .*Done Their line: it stands in company-org again/)
    assert.deepEqual([issue.state, [...new Set(s.lists())]], ['closed', ['out: 14', 'out: nobody', 'out: nobody, and 14 can come in?']])
  })
})

describe('Whoever is out is out by the number of their account', () => {
  type Hour = Awaited<ReturnType<typeof hour>>
  const ACCOUNTS = 'an-owner: 11\nanother-owner: 12\n', org = (name: string, more = '') => ({ 'accounts.yaml': `${ACCOUNTS}${name}: 14\n${more}`, 'teams/checkout.yaml': teamText('checkout', m => m.replace('leila-haddad: engineer', `leila-haddad: {role: engineer, playedBy: ${name}}`)) })
  const files = (accounts: string) => ({ 'accounts.yaml': ACCOUNTS + accounts, 'teams/checkout.yaml': teamText('checkout') })
  /** A real Security of three, who all have a passkey. One of them has the number 14. */
  const three = (name: string, more = '', third = 'sec-two') => ({ 'accounts.yaml': `${ACCOUNTS}sec-one: 13\n${name}: 14\n${third}: 15\na-stranger: 66\n${more}`, 'teams/security.yaml': `apiVersion: pavedroads.dev/v1\nkind: Team\nname: security\npurpose: A team of the tests\nlead: sec-one\nbuddy: platform\nbudget: £400 a month\nmembers: {sec-one: security, ${name}: security, ${third}: security}\n` })
  const begun = async (t: any, tree: Record<string, string>, ...names: string[]): Promise<Hour> => { const s = await hour(t, { ...TWO, ...tree }); await owners(s, ['an-owner', 'another-owner', ...names]); return s }
  /** Somebody of Security takes a change into company-org, and it is merged. */
  const merge = async (s: Hour, tree: Record<string, string>, ...yes: string[]): Promise<void> => {
    const record = `R-${1600 + s.it.records.length}`; s.it.records.push({ record, asked: { person: 'another-owner', at: '2026-12-25T10:00:00Z' } })
    const line = pull(s, 'company-org', tree, record); await s.approval.round()
    for (const name of yes.length ? yes : ['an-owner']) await (await s.person(name)).yes(line.id).catch(() => {}); await s.approval.round()
    assert.equal(s.github.check('company-org', line.head).conclusion, 'success', s.github.check('company-org', line.head).output?.title)
    s.github.merge('company-org', Number(line.id.split('/')[1])); s.approval.around.forget(); await s.later()
  }
  const door = async (s: Hour, ...names: string[]): Promise<string> => { const all = []; for (const name of names) all.push(`${name} ${(await (await s.visitor(name)).ask('GET', '/')).status === 200 ? 'in' : 'out'}`); return all.join(', ') }
  const last = (s: Hour): string => s.lists().at(-1)!, plainly = async (s: Hour, path: string, name = 'an-owner'): Promise<string> => (await (await s.person(name)).page(path)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  /** What an older program kept, before we wrote numbers down: two hours ago somebody wrote company-org, and an hour ago Security put somebody out. */
  const older = async (s: Hour, more: string): Promise<void> => {
    const { keep, around } = s.approval
    for (const c of s.github.repos.get('company-org')!.commits.values() as Iterable<any>) c.date = new Date(Date.now() - 7_200_000).toISOString()
    keep.db.exec(`UPDATE hurry SET more = '${more}', at = '${new Date(Date.now() - 3_600_000).toISOString()}'`); keep.db.exec('DELETE FROM hurry_names; DELETE FROM hurry_words'); keep.dropFact('names read'); keep.dropFact('list')
    around.forget(); await s.later(); await s.later()
  }

  test('another name on GitHub lets nobody in again. Two people do, and then it is the new name that comes in', async t => {
    const s = await begun(t, org('a-reader')), one = await s.person('an-owner'), two = await s.person('another-owner'), { to } = await one.touch('/hurry/out/a-reader')
    await s.approval.round()
    // Somebody of Security takes the new name into our lists, and does not think of the order.
    await merge(s, org('a-new-name'))
    const { company } = await s.approval.around.now(), leila = company.teams.get('checkout')!.members.find(m => m.name === 'leila-haddad')!
    assert.deepEqual([company.numbers.get('a-new-name'), company.accounts.has('a-new-name'), leila.playedBy], [14, false, undefined])
    assert.match((await (await s.visitor('a-new-name')).ask('GET', '/')).text, /Security has put you out/)
    await one.touch(to!); await two.touch(to!)
    s.approval.around.forget(); await s.later(); await s.later()
    assert.deepEqual(s.lists(), ['out: 14', 'out: nobody, and 14 can come in?'], 'the number says who it is, whatever the name')
    assert.equal(await door(s, 'a-new-name'), 'a-new-name in')
    assert.equal(s.issues('company-org')[0].state, 'closed', 'their line stands there, under the new name')
  })
  test('they have a new name before the sign-in has heard of it: the list is as right as on the first day', async t => {
    const s = await begun(t, org('a-reader')), one = await s.person('an-owner')
    s.it.silent = true; await one.touch('/hurry/out/a-reader')
    s.it.silent = false; s.it.went = () => ({ state: 'waits' }); await merge(s, org('a-new-name'))
    s.it.went = () => ({ state: 'done' }); await s.later()
    assert.deepEqual([[...new Set(s.lists())], await door(s, 'a-new-name')], [['out: 14'], 'a-new-name out'])
  })
  test('that was not me, a new name, and Security puts the new name out while the sign-in is silent: no list opens it', async t => {
    const s = await begun(t, org('a-reader'))
    s.it.went = paper => ({ state: s.back(paper).length ? 'waits' : 'done' })
    await (await s.visitor('a-reader')).ask('POST', '/not-me/key', {}); await s.approval.round()
    s.it.went = () => ({ state: 'waits' }); await merge(s, org('a-new-name'))
    const { to } = await (await s.person('an-owner')).touch('/hurry/out/a-new-name'); await s.later()
    s.it.went = () => ({ state: 'done' }); await s.later(); await s.later()
    assert.deepEqual([last(s), await door(s, 'a-new-name')], ['out: 14', 'a-new-name out'])
    assert.match(await (await s.person('an-owner')).page('/hurry/1'), /it stays closed, because Security has put them out once more/)
    assert.match(await (await s.person('an-owner')).page(to!), /<b>Done<\/b> Sign-in: closed since/)
  })
  test('whoever gets the name of somebody who is out has nothing to do with it, and can be put out by their own number', async t => {
    const s = await begun(t, org('a-reader')), one = await s.person('an-owner'); await one.touch('/hurry/out/a-reader')
    await merge(s, files('a-reader: 15\n'))
    assert.deepEqual([last(s), await door(s, 'a-reader')], ['out: 14', 'a-reader in'])
    assert.match((await one.page('/hurry/out')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), /a-reader is out already, number 14 on GitHub/)
    const { status, to } = await one.touch('/hurry/out/a-reader'); await s.approval.round()
    assert.deepEqual([status, last(s), await door(s, 'a-reader')], [200, 'out: 14, 15', 'a-reader out'])
    assert.match(await one.page(to!), /a-reader, number 15 on GitHub/)
    assert.match((await one.touch('/hurry/out/a-reader')).say, /a-reader is out already/)
    await merge(s, files('fourteen: 14\nfifteen: 15\n')); await one.touch(to!); await (await s.person('another-owner')).touch(to!); await s.later()
    assert.deepEqual([last(s), await door(s, 'fourteen', 'fifteen')], ['out: 14, and 15 can come in?', 'fourteen out, fifteen in'])
  })
  test('every account of theirs is out: a second one that comes later, and a number that nobody knew on the day', async t => {
    const s = await begun(t, files('a-reader:\nsomebody-else: 77\n')), one = await s.person('an-owner'), { to } = await one.touch('/hurry/out/a-reader'); await s.approval.round()
    assert.equal(last(s), 'out: github.a-reader')
    assert.match(await one.page(to!), /a-reader, no number on GitHub yet/)
    await merge(s, files('a-reader: 14\nsomebody-else: 77\n')); assert.equal(last(s), 'out: 14')
    await merge(s, files('a-reader: 14\nreaders-second: {number: 15, person: a-reader}\nsomebody-else: 77\n')); assert.equal(last(s), 'out: 14, 15')
    await merge(s, files('readers-second: {number: 15, person: a-reader}\na-reader: 66\nsomebody-else: 77\n')); assert.deepEqual([last(s), await door(s, 'readers-second', 'a-reader')], ['out: 14, 15', 'readers-second out, a-reader in'], 'the word beside the second one is old, and says nothing about whoever has that name now')
    await merge(s, files('a-new-name: 15\nsomebody-else: 77\n')); assert.deepEqual([last(s), await door(s, 'a-new-name', 'somebody-else')], ['out: 14, 15', 'a-new-name out, somebody-else in'], 'a number stays on it until they are let in again')
    assert.match(await one.page(to!), /<b>Done<\/b> Sign-in: closed since/)
    await one.touch(to!); await (await s.person('another-owner')).touch(to!); await s.later()
    assert.deepEqual([last(s), await door(s, 'a-new-name')], ['out: nobody, and 15 can come in?', 'a-new-name in'])
  })
  test('the word beside a second account means whoever had that name when somebody wrote it there', async t => {
    const second = 'reading: {number: 15, person: a-reader}\n', s = await begun(t, files('a-reader: 15\n'))
    await merge(s, files(second)); await (await s.person('an-owner')).touch('/hurry/out/a-reader'); await s.approval.round(); assert.equal(last(s), 'out: 15')
    await merge(s, files(`${second}a-reader: 14\n`)); assert.equal(last(s), 'out: 14, 15', 'it says which account is their first one, also when the second one had this name before')
    await merge(s, files(`${second}a-reader: 66\n`)); assert.deepEqual([last(s), await door(s, 'a-reader')], ['out: 14, 15', 'a-reader in'], 'and nothing about whoever gets the name later')
  })
  test('put out by the name of their second account: the first one goes at the same moment, also when the two have changed names', async t => {
    const both = (first: number, second: number) => ({ ...three('sec-old'), 'accounts.yaml': `${ACCOUNTS}sec-one: 13\nsec-two: 15\nby-day: ${first}\nsec-old: {number: ${second}, person: by-day}\n` })
    const s = await begun(t, both(14, 16), 'sec-one', 'sec-two'); await merge(s, both(16, 14), 'sec-one', 'sec-two')
    await (await s.person('sec-one')).touch('/hurry/out/sec-old'); await s.approval.round()
    assert.deepEqual([last(s), await door(s, 'by-day', 'sec-old')], ['out: 14, 16', 'by-day out, sec-old out'])
  })
  test('one of a real team has no number yet: whoever is not invented gets it later, and an invented one never does', async t => {
    const s = await begun(t, { ...three('sec-old'), 'accounts.yaml': `${ACCOUNTS}sec-one: 13\nsec-two: 15\n` }, 'sec-one', 'sec-two'), one = await s.person('sec-one')
    await one.touch('/hurry/out/sec-old'); await one.touch('/hurry/out/owen-price'); await s.approval.round(); assert.equal(last(s), 'out: github.sec-old, owen-price')
    await merge(s, { 'accounts.yaml': `${ACCOUNTS}sec-one: 13\nsec-two: 15\nsec-old: 14\n` }, 'sec-one', 'sec-two')
    assert.deepEqual([last(s), await door(s, 'sec-old')], ['out: 14, owen-price', 'sec-old out'])
  })
  test('somebody without a number has the name of an account that left: whoever they are, the number that comes later is out', async t => {
    const s = await begun(t, three('sec-old'), 'sec-one', 'sec-two'), accounts = `${ACCOUNTS}sec-one: 13\nsec-two: 15\n`; await merge(s, { 'accounts.yaml': accounts }, 'sec-one', 'sec-two')
    await (await s.person('sec-one')).touch('/hurry/out/sec-old'); await s.approval.round(); assert.equal(last(s), 'out: 14, github.sec-old')
    await merge(s, { 'accounts.yaml': `${accounts}sec-old: 66\n` }, 'sec-one', 'sec-two')
    assert.deepEqual([last(s), await door(s, 'sec-old')], ['out: 14, 66', 'sec-old out'])
  })
  test('put out before we wrote numbers down: the history of accounts.yaml says who had the name on that day', async t => {
    const second = 'reading: {number: 15, person: a-reader}\n', s = await begun(t, org('a-reader', second)), early = [...s.github.repos.get('company-org')!.commits.keys()]
    await (await s.person('an-owner')).touch('/hurry/out/a-reader'); await merge(s, files(second)); await merge(s, files(`${second}a-reader: 77\n`))
    const commits = s.github.repos.get('company-org')!.commits, since = [...commits].filter(([sha]) => !early.includes(sha)).map(([, c]) => [c, (c as any).date] as const), read = older(s, '{"name":"a-reader","accounts":["a-reader"]}')
    for (const [c, date] of since) (c as any).date = date
    await read
    assert.deepEqual([s.approval.hurry.one(1)!.who, last(s), await door(s, 'reading', 'a-reader')], [['14', '15'], 'out: 14, 15', 'reading out, a-reader in'], 'and 77 has nothing to do with it')
    await older(s, '{"name":"a-reader","accounts":["a-reader"],"numbers":[66]}'); assert.deepEqual(s.approval.hurry.one(1)!.who, ['66'], 'a number that stood there on that day counts before every history')
  })
  test('a question that nobody asks any more holds back no list', async t => {
    const s = await begun(t, files('a-reader: 14\nreading: {number: 15, person: a-reader}\n')), wait = clock(t); s.it.went = paper => ({ state: s.back(paper).length ? 'waits' : 'done' })
    await (await s.visitor('a-reader')).ask('POST', '/not-me/key', {}); await s.approval.round(); assert.equal(last(s), 'out: nobody, and 14, 15 can come in?')
    s.it.went = () => ({ state: 'done' }); await merge(s, files('a-reader: 14\n')); assert.equal(last(s), 'out: nobody, and 14 can come in?', 'the line of the other one is gone')
    s.heard.length = 0; wait(3_700); await s.approval.round(); assert.deepEqual(s.lists(), ['out: nobody'], 'the sign-in hears it each hour')
  })
  test('two changes follow each other, and this service reads only the second one: the history says whom the word in it means', async t => {
    const s = await begun(t, files('a-reader: 14\n')), second = 'reading: {number: 15, person: a-reader}\n', one = await s.person('an-owner')
    s.it.went = () => ({ state: 'waits' }); await (await s.visitor('a-reader')).ask('POST', '/not-me/key', {}); await s.approval.round(); assert.equal(last(s), 'out: 14')
    for (const [i, accounts] of [`a-reader: 14\n${second}`, `a-new-name: 14\n${second}`].entries()) {
      s.it.records.push({ record: `R-170${i}`, asked: { person: 'another-owner', at: '2026-12-25T10:00:00Z' } })
      const line = pull(s, 'company-org', files(accounts), `R-170${i}`); await s.approval.round(); await one.yes(line.id); await s.approval.round(); s.github.merge('company-org', Number(line.id.split('/')[1]))
    }
    s.approval.around.forget(); await s.approval.around.now(); await s.approval.hurry.round(); assert.equal(last(s), 'out: 14, 15')
  })
  test('back from an older copy of its memory: the history says who had a name since then', async t => {
    const s = await begun(t, files('a-reader: 14\n')), { keep, passkeys, github, around, desk } = s.approval as any, copy = keep.db.prepare('SELECT * FROM hurry_names').all(), read = keep.fact('names read')
    await merge(s, files('a-reader: 15\n')); await merge(s, files('somebody-else: 77\n'))
    keep.setFact('names read', read); keep.db.exec('DELETE FROM hurry_names'); for (const { name, number, since } of copy) keep.db.prepare('INSERT INTO hurry_names VALUES (?, ?, ?)').run(name, number, since)
    const hurry = Object.assign(new Hurry({ keep, passkeys, github, address: 'http://approval.test', pave: s.pave, log: () => {} }), { around, desk }); await hurry.round()
    assert.deepEqual((await hurry.choice('out', 'a-reader', 'an-owner', false))!.more.who, ['15'], 'their line is gone, and the copy knows only who had the name before them')
  })
  test('the memory of the first version knows less about each account: the service starts on it, and the history says the rest', async t => {
    const s = await begun(t, files('a-reader: 14\nreading: 15\n')), { keep, passkeys, github, around, desk } = s.approval as any
    await merge(s, files('a-reader: 14\nreading: {number: 15, person: a-reader}\n'))
    keep.db.exec("DROP TABLE hurry_words; CREATE TABLE hurry_words (number INTEGER PRIMARY KEY, word TEXT NOT NULL, first TEXT NOT NULL) STRICT; INSERT INTO hurry_words VALUES (14, '', '14'), (15, 'a-reader', '14')")
    keep.setFact('names read', '2026-12-27T20:35:03.961Z'); keep.setFact('list', '{"serial":1,"out":{},"shut":[],"at":"2026-12-27T20:35:04.166Z"}')
    const hurry = Object.assign(new Hurry({ keep, passkeys, github, address: 'http://approval.test', pave: s.pave, log: () => {} }), { around, desk }); await hurry.round()
    assert.deepEqual(keep.db.prepare('SELECT number, word, first, alone FROM hurry_words WHERE number > 12 ORDER BY number').all().map((one: object) => Object.values(one)), [[14, '', '14', 1], [15, 'a-reader', '14', 1]], '15 stood in our list for itself before it got a word')
    around.forget(); await s.later(); assert.equal(await door(s, 'a-reader', 'reading'), 'a-reader in, reading in', 'and it goes on judging')
  })
  test('older rows have only names: a real account gets its number, or github.NAME while nobody knows it. An invented person keeps the name, also when their line has gone', async t => {
    const s = await begun(t, files('a-reader: 14\nbob: 15\nno-number: {person: no-number}\n')), { keep, hurry, around } = s.approval, one = await s.person('an-owner'); s.it.silent = true
    for (const name of ['a-reader', 'no-number', 'owen-price']) await one.touch(`/hurry/out/${name}`)
    await (await s.visitor('bob')).ask('POST', '/not-me/key', {})
    for (const who of [true, false]) {
      for (const [i, [name, accounts]] of [['a-reader', ['a-reader']], ['no-number', ['no-number']], ['invented-and-gone', []], ['bob', undefined]].entries()) keep.db.prepare('UPDATE hurry SET about = ?, more = ? WHERE n = ?').run(String(name), JSON.stringify({ name, accounts, ...(who ? { who: [name] } : {}) }), i + 1)
      keep.dropFact('names read'); around.forget(); await s.later()
      assert.deepEqual(Object.keys(hurry.list()), ['14', '15', 'github.no-number', 'invented-and-gone'])
    }
  })
  for (const [what, more] of [['the names only', '{"name":"a-reader","accounts":["a-reader"]}'], ['their numbers too', '{"name":"a-reader","accounts":["a-reader"],"numbers":[14]}']] as const) test(`an older row about somebody who is in again, with ${what}: its page goes on saying so`, async t => {
    const s = await begun(t, org('a-reader')), one = await s.person('an-owner'), { to } = await one.touch('/hurry/out/a-reader'); await s.approval.round()
    await one.touch(to!); await (await s.person('another-owner')).touch(to!); await s.later(); await s.later(); assert.match(await plainly(s, to!), /a-reader is in again/)
    await older(s, more)
    assert.match(await plainly(s, to!), /a-reader is in again a-reader, number 14 on GitHub .*Done Their line: it stands in company-org again/)
    await one.touch('/hurry/out/a-reader', 'It was them after all'); await s.later(); assert.match(await plainly(s, to!), /a-reader is out once more/)
  })
  test('a wrong word beside somebody puts them out with the other one. When it goes they are in again, and Security confirms the passkey that they had', async t => {
    const s = await begun(t, files('a-reader: 14\nreading: 15\n'), 'reading'), { passkeys } = s.approval, one = await s.person('an-owner'), { to } = await one.touch('/hurry/out/a-reader'); await s.approval.round()
    await merge(s, files('a-reader: 14\nreading: {number: 15, person: a-reader}\n')); assert.deepEqual([last(s), await door(s, 'reading')], ['out: 14, 15', 'reading out'])
    await merge(s, files('a-reader: 14\nreading: 15\n')); assert.deepEqual([last(s), await door(s, 'a-reader', 'reading')], ['out: 14', 'a-reader out, reading in'])
    assert.deepEqual([passkeys.keysOf('reading').length, passkeys.waiting().map(k => k.account)], [0, ['reading']])
    // The word stood there when Security put somebody out: then the page showed this number, and it stays.
    await one.touch(to!); await (await s.person('another-owner')).touch(to!); await merge(s, files('a-reader: 14\nreading: {number: 15, person: a-reader}\n')); await one.touch('/hurry/out/a-reader'); await merge(s, files('a-reader: 14\nreading: 15\n'))
    assert.deepEqual([last(s), await door(s, 'reading')], ['out: 14, 15', 'reading out'])
  })
  test('an account joins somebody who is out: its passkey and its yeses count no more, and the page does not say closed before the sign-in has heard of it', async t => {
    const s = await begun(t, files('a-reader: 14\nreading: 15\n'), 'reading'), { passkeys, keep } = s.approval, { to } = await (await s.person('an-owner')).touch('/hurry/out/a-reader'); await s.approval.round()
    assert.match(await plainly(s, to!), /Sign-in: closed since/)
    keep.answered({ request: 'product-api-payments/99', digest: 'd', head: 'h', account: 'reading', standIn: false, answer: 'yes', reason: '' }, 'a text', {})
    s.it.went = () => ({ state: 'waits' }); await merge(s, files('a-reader: 14\nreading: {number: 15, person: a-reader}\n'))
    assert.deepEqual([passkeys.keysOf('reading').length, keep.answers('product-api-payments/99', 'd').length], [0, 0])
    assert.match(await plainly(s, to!), /their sign-in is still open a-reader, number 14 and 15 on GitHub .*Waits Sign-in: still open/)
    s.it.went = () => ({ state: 'done' }); await s.later(); assert.match(await plainly(s, to!), /Sign-in: closed since/)
  })
  test('an account joins long after that day, and the sign-in does not shut it: the minute begins then, and Platform is called once more', async t => {
    const s = await begun(t, files('a-reader: 14\nreading: 15\n')), wait = clock(t), calls = (): string[] => s.issues('platform-clusters').map(i => i.state)
    s.it.went = () => ({ state: 'nobody' }); await (await s.person('an-owner')).touch('/hurry/out/a-reader'); wait(61); await s.later(); await s.later(); assert.deepEqual(calls(), ['open'])
    s.it.went = () => ({ state: 'done' }); await s.later(); await s.later(); assert.deepEqual(calls(), ['closed'])
    s.it.went = () => ({ state: 'nobody' }); wait(600); await merge(s, files('a-reader: 14\nreading: {number: 15, person: a-reader}\n')); await s.later(); assert.deepEqual(calls(), ['closed'])
    wait(61); await s.later(); await s.later(); assert.deepEqual(calls(), ['closed', 'open'])
  })
  test('that was not me while GitHub is silent and this service knows nobody: it counts for every account of theirs all the same', async t => {
    const s = await begun(t, files('a-reader: 14\nreading: {number: 15, person: a-reader}\n')); s.github.down = true; s.approval.around.forget()
    await s.approval.hurry.notMe('a-reader'); await s.approval.hurry.round(); assert.deepEqual(s.lists().slice(-2), ['out: 14, 15', 'out: nobody'])
  })
  test('that was not me, and somebody else has their older name by now: the passkey of that one stays, and ends nothing', async t => {
    const s = await begun(t, org('a-reader'), 'a-reader'), { hurry, passkeys } = s.approval, wait = clock(t)
    wait(60); await merge(s, org('a-new-name', 'a-reader: 15\n')); wait(60); await owners(s, ['a-reader'], 'the seed of 15'); assert.equal(passkeys.keysOf('a-reader').length, 2)
    await (await s.visitor('a-new-name')).ask('POST', '/not-me/key', {}); await s.approval.round(); assert.deepEqual([passkeys.keysOf('a-reader').length, hurry.one(1)!.ended], [1, undefined])
  })
  test('that was not me counts for every account of theirs, and for what stands under a name that they had before', async t => {
    const tree = (name: string) => three(name, `by-night: {number: 16, person: ${name}}\n`), s = await begun(t, tree('sec-old'), 'sec-one', 'sec-old', 'by-night', 'sec-two'), { hurry, passkeys } = s.approval
    const { to } = await (await s.person('sec-one')).touch('/hurry/out/a-stranger'); await s.approval.round()
    for (const [before, now, name] of [['sec-old', 'sec-new', 'sec-old'], ['sec-new', 'sec-newer', 'by-night']] as const) {
      assert.match((await (await s.person(name)).touch(to!)).say, /One more has to say it/)
      await merge(s, tree(now), 'sec-one', 'sec-two'); assert.deepEqual([before !== now, hurry.ends(1).length], [true, 1])
      await (await s.visitor(now)).ask('POST', '/not-me/key', {}); await s.approval.round()
      assert.deepEqual([hurry.ends(1), passkeys.keysOf('sec-old').length, passkeys.keysOf('by-night').length, s.lists().slice(-2)], [[], 0, 0, ['out: 14, 16, 66', 'out: 66, and 14, 16 can come in?']])
      await owners(s, [now]); await s.approval.round(); assert.ok(hurry.all()[0]!.ended, 'a passkey under the name of today ends it')
      if (now === 'sec-new') { const { id } = passkeys.waiting().find(k => k.account === 'by-night')!; passkeys.confirm(id, { account: 'the console', what: passkeys.confirmText(id) }) }
    }
  })
  test('that was not me, said to Pave: it means the account that had this name then, and a name that we read later joins it', async t => {
    const s = await begun(t, org('a-reader')), wait = clock(t), said = (person: string, at: string): void => { s.it.records.push({ record: `R-10${s.it.records.length}`, ask: 'release', asked: { person: 'leila-haddad', at: '2026-12-25T10:00:00Z' }, notMe: [{ person, at }] }) }
    wait(60); const then = new Date().toISOString(); wait(60); await merge(s, org('a-new-name', 'a-reader: 77\n')); said('a-reader', then); await s.later()
    assert.deepEqual(s.lists().slice(-2), ['out: 14', 'out: nobody, and 14 can come in?'], 'whoever has the name now said nothing')
    said('their-next-name', new Date().toISOString()); await s.later(); assert.equal(s.lists().at(-2), 'out: github.their-next-name')
    wait(60); await merge(s, org('their-next-name', 'a-reader: 77\n')); await s.later(); assert.deepEqual(s.lists().slice(-2), ['out: 14', 'out: nobody, and 14 can come in?'])
  })
  test('two people say yes to let somebody in, and the second one has the name that the first one had: both count', async t => {
    const s = await begun(t, three('sec-a', '', 'sec-b'), 'sec-one', 'sec-a', 'sec-b'), { to } = await (await s.person('sec-one')).touch('/hurry/out/a-stranger'); await (await s.person('sec-a')).touch(to!)
    await merge(s, three('sec-new', '', 'sec-a'), 'sec-one', 'an-owner'); await owners(s, ['sec-a'], 'the seed of 15')
    assert.match((await (await s.person('sec-a', 'the seed of 15')).touch(to!)).say, /It is agreed/)
    assert.deepEqual(s.approval.hurry.ends(1).map(y => y.account), ['sec-new', 'sec-a'])
  })
  test('whoever is put out has said yes under a name that is somebody else\'s by now: that yes goes, and the ones of the other one stay', async t => {
    const s = await begun(t, three('sec-old'), 'sec-one', 'sec-old', 'sec-two'), wait = clock(t), { hurry, keep } = s.approval, one = await s.person('sec-one'), { to } = await one.touch('/hurry/out/a-stranger')
    const yes = (digest: string): void => keep.answered({ request: 'product-api-payments/99', digest, head: 'h', account: 'sec-old', standIn: false, answer: 'yes', reason: '' }, 'a text', {})
    await (await s.person('sec-old')).touch(to!); keep.db.exec("UPDATE hurry_ends SET account = 'sec-old'"); yes('theirs'); wait(60)          // an older program kept the name of that day
    await merge(s, three('sec-new', 'sec-old: 77\n'), 'sec-one', 'sec-two'); wait(60); yes('of somebody else')
    await one.touch('/hurry/out/owen-price'); keep.db.prepare("INSERT INTO hurry_ends VALUES (2, 'sec-old', 0, '', '{}', ?)").run(new Date().toISOString())
    assert.deepEqual(hurry.ends(1).map(y => y.account), ['sec-new']); await one.touch('/hurry/out/sec-new')
    assert.deepEqual([hurry.ends(1), keep.answers('product-api-payments/99', 'theirs').length, keep.answers('product-api-payments/99', 'of somebody else').length, hurry.ends(2).length], [[], 0, 1, 1])
  })
  test('no account is called like the person, and a file of ours names the person: whoever is out plays nobody', async t => {
    const s = await begun(t, { ...org('a-reader'), 'accounts.yaml': `${ACCOUNTS}by-day: {number: 14, person: a-reader}\n` }), plays = async (): Promise<string | undefined> => (await s.approval.around.now()).company.teams.get('checkout')!.members.find(m => m.name === 'leila-haddad')!.playedBy
    assert.equal(await plays(), 'a-reader'); await (await s.person('an-owner')).touch('/hurry/out/by-day'); assert.equal(await plays(), undefined)
  })
  test('their number has come, or another account of theirs, and the entry has not heard of it yet: they are out, and nobody lets themselves in', async t => {
    const s = await begun(t, files('a-reader:\n')), { hurry, around } = s.approval; await (await s.person('an-owner')).touch('/hurry/out/a-reader')
    const world = await around.now(), { company } = world; company.accounts.set('a-reader', 'a-reader').set('reading', 'a-reader'); company.numbers.set('a-reader', 14)
    assert.deepEqual([hurry.isOut('a-reader', company), hurry.mayEnd(hurry.one(1)!, 'reading', false, world)], [true, 'No. Somebody else lets you in again.'])
  })
  test('an owner who is out is no owner', async t => {
    const s = await begun(t, three('sec-old'), 'sec-one'); await (await s.person('sec-one')).touch('/hurry/out/another-owner')
    assert.deepEqual((await s.approval.around.now()).company.owners, ['an-owner'])
  })
  test('the line for Platform has the number, and says in when it lets somebody in', async t => {
    const s = await begun(t, org('a-reader')), wait = clock(t), one = await s.person('an-owner'), two = await s.person('another-owner')
    s.it.silent = true; const { to } = await one.touch('/hurry/out/a-reader'); wait(61); await s.later(); assert.match(await plainly(s, to!), /main\.ts out 14 an-owner/)
    s.it.silent = false; wait(61); await s.later(); s.it.silent = true; await one.touch(to!); await two.touch(to!); wait(61); await s.later(); assert.match(await plainly(s, to!), /main\.ts in 14 an-owner/)
  })
  test('their line has left company-org already, and the sign-in can hold that change and leave them in: Security puts them out by their last name', async t => {
    const s = await begun(t, files('a-reader: 14\nreading: {number: 15, person: a-reader}\n')), one = await s.person('an-owner'); await merge(s, files(''))
    assert.match(await one.page('/hurry/out'), /<form class="other" data-what="out">/)
    assert.match(await plainly(s, '/hurry/out/a-reader'), /Put a-reader out a-reader, number 14 and 15 on GitHub.* Their line has left company-org already\./)
    assert.equal((await one.touch('/hurry/out/a-reader')).status, 200); await s.approval.round(); assert.equal(last(s), 'out: 14, 15')
    assert.match((await one.touch('/hurry/out/a-reader')).say, /a-reader is out already/)
    assert.equal((await one.v.ask('GET', '/hurry/out/nobody-here')).status, 404)
  })
  test('a yes to let somebody in counts for the person, whatever they are called, and goes with them when they are put out', async t => {
    for (const then of ['once', 'put out']) {
      const s = await begun(t, three('sec-old'), 'sec-one', 'sec-old', 'sec-two'), one = await s.person('sec-one'), { to } = await one.touch('/hurry/out/a-stranger')
      assert.match((await (await s.person('sec-old')).touch(to!)).say, /One more has to say it/)
      await merge(s, three('sec-new'), 'sec-one', 'sec-two')
      assert.deepEqual(s.approval.hurry.ends(1).map(y => y.account), ['sec-new'])
      if (then === 'once') { await owners(s, ['sec-new']); assert.match((await (await s.person('sec-new')).touch(to!)).say, /^Your yes is there\. /); assert.match((await (await s.person('sec-two')).touch(to!)).say, /It is agreed/); continue }
      await one.touch('/hurry/out/sec-new')
      assert.match((await (await s.person('sec-two')).touch(to!)).say, /One more has to say it/)
    }
  })
  test('the passkeys under every name of theirs go, and whoever has such a name now keeps their own', async t => {
    const s = await begun(t, org('a-reader'), 'a-reader'), { passkeys } = s.approval, wait = clock(t), keys = (name: string): string[] => passkeys.keysOf(name).map(k => k.id), [old] = keys('a-reader'), { db } = s.approval.keep
    db.exec("DELETE FROM hurry_names WHERE name = 'a-reader'"); db.prepare("INSERT INTO hurry_names VALUES ('a-reader', 14, ?)").run(new Date(Date.now() + 30_000).toISOString())          // our history begins later than this passkey
    wait(60); await merge(s, org('a-new-name', 'a-reader: 15\n')); wait(60)
    const v = await s.visitor('a-reader'), k = s.key('a-reader', 'the seed of somebody else'); await v.ask('POST', '/keys/add', k.register(JSON.parse((await v.ask('POST', '/keys/ask', {})).text))); const { id } = passkeys.waiting()[0]!; passkeys.confirm(id, { account: 'the console', what: passkeys.confirmText(id) })
    assert.deepEqual(keys('a-reader').toSorted(), [old, id].toSorted())
    await (await s.person('an-owner')).touch('/hurry/out/a-new-name')
    assert.deepEqual(keys('a-reader'), [id])
  })
  test('Pave takes the line with this name out, and the name is a stranger\'s by now: somebody is asked', async t => {
    const s = await begun(t, org('a-reader')); await (await s.person('an-owner')).touch('/hurry/out/a-reader'); await s.approval.round()
    await merge(s, org('a-new-name', 'a-reader: 15\n'))
    const theirs = pull(s, 'company-org', { 'accounts.yaml': `${ACCOUNTS}a-new-name: 14\n` }, 'R-2001'); await s.approval.round()
    assert.equal(s.github.check('company-org', theirs.head).status, 'in_progress')
    const right = pull(s, 'company-org', files('a-reader: 15\n'), 'R-2001'); await s.approval.round()
    assert.equal(s.github.check('company-org', right.head).conclusion, 'success', s.github.check('company-org', right.head).output.title)
  })
})

describe('Pave brings what Security has decided already', () => {
  const real = { ...TWO, 'accounts.yaml': 'an-owner: 11\nanother-owner: 12\na-reader: 14\n', 'teams/checkout.yaml': teamText('checkout', m => m.replace('leila-haddad: engineer', 'leila-haddad: {role: engineer, playedBy: a-reader}')) }
  test('a real person who is out leaves company-org with the one touch that put them out', async t => {
    const s = await hour(t, real)
    await owners(s)
    assert.equal((await (await s.person('an-owner')).touch('/hurry/out/a-reader')).say, 'a-reader is out here. The next page says when their sign-in has closed.')
    await s.approval.round()
    const line = { 'accounts.yaml': 'an-owner: 11\nanother-owner: 12\n', 'teams/checkout.yaml': teamText('checkout') }, other = pull(s, 'company-org', line, 'R-1500')
    await s.approval.round()
    assert.equal(s.github.check('company-org', other.head).status, 'in_progress', 'another run record is another ask')
    const gone = pull(s, 'company-org', line, 'R-2001')
    await s.approval.round()
    assert.equal(s.github.check('company-org', gone.head).conclusion, 'success', s.github.check('company-org', gone.head).output.title)
  })
  test('one line more in the same change, and somebody is asked', async t => {
    const s = await hour(t, real)
    await owners(s)
    await (await s.person('an-owner')).touch('/hurry/out/a-reader')
    const more = pull(s, 'company-org', { 'accounts.yaml': 'an-owner: 11\nanother-owner: 12\nevil: 66\n', 'teams/checkout.yaml': teamText('checkout') }, 'R-2001')
    await s.approval.round()
    assert.equal(s.github.check('company-org', more.head).status, 'in_progress')
  })
  test('one real person alone: the page says that one is enough, when the clusters follow, and what is left to do there', async t => {
    const s = await hour(t), about = `/hurry/block/${'b'.repeat(64)}`
    await owners(s, ['an-owner'])
    const me = await s.person('an-owner'), plainly = async (path: string): Promise<string> => (await me.page(path)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    assert.match(await plainly(about), /Ending it takes two people\. While there is no second real person, you are enough\./)
    await me.touch(about)
    s.it.silent = true; s.approval.keep.setFact('records since', new Date(Date.now() - 600_000).toISOString())
    assert.match(await plainly('/hurry/1'), /Waits Clusters: Pave is silent, so no line is on its way\. Don't wait for it\. Somebody from Platform blocks it at once on the machine of the clusters: \/srv\/clusters\/blocked\/add sha256:b{64}/)
    s.it.silent = false; s.approval.keep.setFact('records since', new Date().toISOString())
    assert.match(await plainly('/hurry/1'), /Waits Clusters: the line is on its way to the list that they follow/)
    s.github.push('security-guardrails', 'main', PAVE, { 'blocked.yaml': `# nothing yet\n- ${OTHER} # R-2001\n` }); s.approval.around.forget()
    assert.match(await plainly('/hurry/1'), /Done Clusters: the line stands on the list that they read every minute .*There is no second real person yet, so you are enough\./)
    assert.equal((await me.touch('/hurry/1')).say, 'It is over here. The clusters need one more step, by hand.')
    assert.match(await plainly('/hurry/1'), /Waits Clusters: the line still stands on the list that they follow/)
    s.github.push('security-guardrails', 'main', PAVE, { 'blocked.yaml': '# nothing yet\n' }); s.approval.around.forget()
    assert.match(await plainly('/hurry/1'), new RegExp(`Done Clusters: the line is off the list that they follow The clusters go on refusing it until somebody from Platform takes it back on their machine: blocked/lift ${OTHER}`))
    await s.approval.round()
    assert.match([...s.github.repos.values()].flatMap(r => r.issues as any[]).find(i => /^An image was blocked/.test(i.title)).said.at(-1), /UTC\. One person agreed, because there is no second real one yet\.$/)
  })
  test('the line of an image that came in with that was not me: the two who end the block are enough for it too', async t => {
    const line = `# nothing yet\n- ${OTHER} # R-2001\n`, s = await hour(t, TWO)
    await owners(s)
    await (await s.person('an-owner')).touch(`/hurry/block/${'b'.repeat(64)}`)
    s.approval.keep.db.exec(`UPDATE hurry SET more = '{"because":7}' WHERE n = 1`)
    s.github.push('security-guardrails', 'main', PAVE, { 'blocked.yaml': line }); s.approval.around.forget()
    for (const name of ['an-owner', 'another-owner']) await (await s.person(name)).touch('/hurry/1')
    await s.approval.round()
    const away = pull(s, 'security-guardrails', { 'blocked.yaml': '# nothing yet\n' }, /R-\d+/.exec(s.approval.hurry.steps(1).find(step => step.step === 'pave again')!.says!)![0])
    await s.approval.round()
    assert.equal(s.github.check('security-guardrails', away.head).conclusion, 'success', s.github.check('security-guardrails', away.head).output.title)
  })
  test('the line of a blocked image: the touch of a real person counts for it, a played one does not', async t => {
    const line = `# nothing yet\n- ${OTHER} # R-2001\n`
    const s = await hour(t, TWO)
    await owners(s)
    await (await s.person('an-owner')).touch(`/hurry/block/${'b'.repeat(64)}`)
    await s.approval.round()
    const one = pull(s, 'security-guardrails', { 'blocked.yaml': line }, 'R-2001')
    await s.approval.round()
    assert.equal(s.github.check('security-guardrails', one.head).conclusion, 'success', s.github.check('security-guardrails', one.head).output.title)
    // Two take it away again. While somebody has blocked the same image anew, the line stays.
    s.github.push('security-guardrails', 'main', PAVE, { 'blocked.yaml': line }); s.approval.around.forget()
    for (const name of ['an-owner', 'another-owner']) await (await s.person(name)).touch('/hurry/1')
    await s.approval.round()
    const record = /R-\d+/.exec(s.approval.hurry.steps(1).find(step => step.step === 'pave again')!.says!)![0]
    const away = pull(s, 'security-guardrails', { 'blocked.yaml': '# nothing yet\n' }, record)
    await s.approval.round()
    assert.equal(s.github.check('security-guardrails', away.head).conclusion, 'success', s.github.check('security-guardrails', away.head).output.title)
    s.approval.keep.db.exec(`INSERT INTO hurry (what, about, more, by, stand_in, reason, text, proof, at) VALUES ('block', '${OTHER}', '{}', 'an-owner', 0, 'again', '', '{}', '2026-12-25T10:00:00Z')`)
    const late = pull(s, 'security-guardrails', { 'blocked.yaml': '# nothing yet\n\n' }, record)
    await s.approval.round()
    assert.notEqual(s.github.check('security-guardrails', late.head).conclusion, 'success')
    const p = await hour(t, TWO)
    await (await p.person('amara-mensah')).touch(`/hurry/block/${'b'.repeat(64)}`)
    await p.approval.round()
    const two = pull(p, 'security-guardrails', { 'blocked.yaml': line }, 'R-2001')
    await p.approval.round()
    assert.equal(p.github.check('security-guardrails', two.head).status, 'in_progress')
  })
})
