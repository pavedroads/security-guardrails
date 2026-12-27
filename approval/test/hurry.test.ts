import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import type { Pave } from '../calls.ts'
import type { Seen } from '../desk.ts'
import type { Visit } from '../rehearse.ts'
import type { StandInKey } from '../stand-in-key.ts'
import { IMAGE, PAVE, begin, cell, played } from './begin.ts'
import { OLDER, files, older, teamText } from './people.ts'

const OTHER = `sha256:${'b'.repeat(64)}`
/** One approval service, a Pave that only listens, and an image that the clusters run. */
async function hour(t: any, org: Record<string, string> = {}) {
  const heard: any[] = [], permits: string[] = [], it = { silent: false, old: false, records: [] as any[], went: undefined as undefined | ((paper: any) => object) }
  let papers = 0
  const pave: Pave = {
    async call(_, path, body) {
      if (it.silent) throw new Error('nobody there')
      if (path === '/v1/approval/orders') { const paper = JSON.parse((body as any).paper); heard.push(paper); return Response.json({ paper: 'x', ...(paper.to === 'pave' && !it.old ? { record: `R-${2000 + heard.length}`, ...(paper.order === 'not-me' ? { back: 'R-1099' } : {}) } : {}), ...(paper.to === 'people' ? it.went?.(paper) : {}) }, { status: 202 }) }
      if (path === '/v1/approval/asks') return Response.json([])
      if (path.startsWith('/v1/approval/records')) return Response.json([...heard.map((h, i) => ({ record: `R-${2001 + i}`, asked: { person: h.by, at: '2026-12-25T10:00:00Z' } })), { record: 'R-1500', asked: { person: 'another-owner', at: '2026-12-25T10:00:00Z' } }, ...it.records])
      return Response.json({})
    },
    order: async (name, by, order = 'out') => JSON.stringify({ to: 'people', order, name, by, paper: ++papers }), hurry: async order => JSON.stringify({ to: 'pave', ...order }),
  }
  const s = await begin(t, played(org), { pave, production: () => ({ look: async () => [], own: async () => [], back: async () => undefined, permit: async (seen: Seen) => { permits.push(seen.request.cell!.image); return 'a permit' }, answer: async () => ({}), practice: async () => false }) })
  s.github.repo(org['repositories.yaml'] === OLDER ? older('product-api-payments')[1] : 'product-api-payments')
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
  const as = async (name: string) => { const v = await s.visitor(name), k = s.key(name); return { v, touch: (path: string, reason?: string) => touch(v, k, path, reason), yes: (id: string) => v.yes(id, k), page: async (path: string) => (await v.ask('GET', path)).text } }
  const issues = (repository: string): any[] => s.github.repos.get(repository)!.issues
  /** Five minutes later: whatever failed is tried again. */
  const later = async (): Promise<void> => { s.approval.keep.db.exec('UPDATE hurry_steps SET next = NULL'); await s.approval.round() }
  await s.approval.round()
  return { ...s, it, later, heard, permits, release, person: as, issues, papers: (to: string) => heard.filter(h => h.to === to).map(h => h.order), check: (id: string, head: string) => s.github.check(id.split('/')[0]!, head) }
}
/** Two owners with passkeys of their own, as real people. */
async function owners(s: Awaited<ReturnType<typeof hour>>, names = ['an-owner', 'another-owner']): Promise<void> {
  for (const name of names) { const v = await s.visitor(name), k = s.key(name); await v.ask('POST', '/keys/add', k.register(JSON.parse((await v.ask('POST', '/keys/ask', {})).text))); const { id } = s.approval.passkeys.waiting()[0]!; s.approval.passkeys.confirm(id, { account: 'the console', what: s.approval.passkeys.confirmText(id) }) }
  s.approval.around.forget()
}
const TWO = { 'strong-accounts.yaml': 'github: {platform: an-owner, security: another-owner}\n' }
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
    assert.deepEqual(s.papers('people'), ['out', 'in'], 'once, or they would be thrown out again and again')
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
    assert.deepEqual([s.papers('pave'), s.papers('people'), s.issues('security-guardrails').length], [[], ['out', 'in'], 0])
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
    assert.deepEqual(s.papers('people'), ['out', 'in'])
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
    assert.deepEqual(s.heard.map(h => [h.to, h.order, h.name ?? h.about, h.by, h.reason]), [['pave', 'out', 'owen-price', 'amara-mensah', 'The laptop was stolen'], ['people', 'out', 'owen-price', 'amara-mensah', undefined]])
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
    assert.deepEqual(s.heard.slice(2).map(h => [h.to, h.order]), [['pave', 'out again'], ['people', 'in']])
    assert.equal(issue.state, 'closed')
    assert.match(issue.said.at(-1), /^This is over since \d\d:\d\d UTC\. Two people agreed\.$/)
  })
  test('nobody else puts somebody out, nobody puts themselves out, and a played key puts out no real account', async t => {
    const s = await hour(t), tries: [string, string, RegExp][] = [['sofia-marques', 'owen-price', /^No\. Only Security puts somebody out\. Ask Amara or Daniel\./], ['tom-okafor', 'owen-price', /Only Security/], ['amara-mensah', 'amara-mensah', /You can't put yourself out/], ['amara-mensah', 'an-owner', /You are played in a rehearsal/], ['amara-mensah', 'nobody-here', /Nobody and nothing here has this name/]]
    for (const [who, whom, why] of tries) assert.match((await (await s.person(who)).touch(`/hurry/out/${whom}`)).say, why)
    assert.deepEqual([s.heard.length, s.approval.hurry.open().length], [0, 0])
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
    assert.deepEqual([s.papers('pave'), s.papers('people'), s.issues('company-org').length], [['out'], ['out'], 1])
    assert.match(await amara.page(to!), /Sign-in: Pave has the order that ends it/)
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
    await amara.touch(to!); await (await s.person('daniel-cho')).touch(to!)
    s.it.silent = false
    await s.later(); await s.later()
    assert.deepEqual(s.heard.map(h => [h.to, h.order, h.by]), [['people', 'in', 'amara-mensah and daniel-cho']])
    assert.match(await amara.page(to!), /Sign-in: It was over before the sign-in had done it/)
  })
  test('GitHub is silent from the first touch until it is over: nobody is called late, and nothing is said that did not happen', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah')
    await s.person('daniel-cho')
    s.github.down = true
    const { to } = await amara.touch('/hurry/out/owen-price')
    await amara.touch(to!); await (await s.person('daniel-cho')).touch(to!)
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
  const older = (s: Awaited<ReturnType<typeof hour>>, what: 'since' | 'ends'): void => { s.approval.keep.db.prepare(`UPDATE hurry_orders SET ${what} = ? WHERE went IS NULL OR went = 'refused'`).run(new Date(Date.now() - 90_000).toISOString()) }
  test('on its way, too slow, and done: the same order until its time is over, and then a new one', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah')
    s.it.went = () => ({ state: 'waits' })
    const { to } = await amara.touch('/hurry/out/owen-price')
    await s.later(); await s.later()
    assert.match(plain(await amara.page(to!)), /Owen Price is out here, and their sign-in is still open .*Waits Sign-in: still open\. The order is on its way since \d\d:\d\d UTC/)
    assert.doesNotMatch(plain(await amara.page(to!)), /Do this now/)
    assert.match(plain(await amara.page('/hurry')), /Stopped now Owen Price is out here, and their sign-in is still open/)
    assert.deepEqual([...new Set(people(s).map(String))], ['out,1'], 'the same paper each time')
    older(s, 'since')
    assert.match(plain(await amara.page(to!)), /still open\. The order waits since \d\d:\d\d UTC, because the sign-in does not answer .*Do this now Whoever has their laptop can still sign in\. Do not wait: .*main\.ts out owen-price amara-mensah .*In a hurry/)
    s.it.silent = true; await s.later()
    assert.match(plain(await amara.page(to!)), /because Pave does not answer/)
    s.it.silent = false; older(s, 'ends'); await s.later()
    assert.deepEqual(people(s).at(-1), ['out', 2], 'its time was over, and they are not out yet')
    s.it.went = () => ({ state: 'done', at: '2026-12-25T05:41:07.000Z' })
    await s.later()
    const said = plain(await amara.page(to!)), heard = s.heard.length
    assert.match(said, /^ ?Owen Price is out 0?\d.*Done Sign-in: closed since 05:41 UTC\. A pass that they still hold ends by itself within five minutes/)
    assert.doesNotMatch(said, /Waits|Do this now/)
    await s.later(); await s.later()
    assert.equal(s.heard.length, heard, 'what is done is not asked again')
  })
  test('each round looks after a door that is still open, however often it was in vain', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah')
    s.it.went = () => ({ state: 'waits' })
    await amara.touch('/hurry/out/owen-price')
    for (let n = 0; n < 6; n++) await s.later()
    const { next } = s.approval.keep.db.prepare("SELECT next FROM hurry_steps WHERE step = 'sign-in'").get() as { next: string }
    assert.ok(Date.parse(next) - Date.now() < 15_000)
  })
  test('the sign-in refuses an order: the page says so and what to do, and a minute later a new one goes out', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah')
    s.it.went = () => ({ state: 'refused' })
    const { to } = await amara.touch('/hurry/out/owen-price')
    await s.later(); await s.later()
    assert.deepEqual(people(s), [['out', 1]])
    assert.match(plain(await amara.page(to!)), /Waits Sign-in: still open\. The sign-in refused the order at \d\d:\d\d UTC\. A new one follows .*Do this now/)
    older(s, 'ends'); await s.later()
    assert.deepEqual(people(s), [['out', 1], ['out', 2]])
    s.it.went = () => ({ state: 'nobody' }); older(s, 'ends'); await s.later()
    assert.match(plain(await amara.page(to!)), /Owen Price is out .*Done Sign-in: they have no account there, so there is nothing to do/)
  })
  test('that was not me: the order that lets them come again is written when the other one is done', async t => {
    const s = await hour(t), sofia = await s.person('sofia-marques')
    s.it.went = paper => ({ state: paper.order === 'out' ? 'waits' : 'done', at: '2026-12-25T05:43:00.000Z' })
    const { to } = JSON.parse((await sofia.v.ask('POST', '/not-me/key', {})).text)
    await s.later()
    assert.deepEqual([...new Set(people(s).map(p => p[0]))], ['out'])
    s.it.went = paper => ({ state: paper.order === 'out' ? 'done' : 'waits', at: '2026-12-25T05:42:00.000Z' })
    await s.later()
    assert.match(plain(await sofia.page(to)), /Waits Sign-in: every one of theirs ended at 05:42 UTC\. They can't sign in anew yet\. The order is on its way/)
    s.it.went = () => ({ state: 'done', at: '2026-12-25T05:43:00.000Z' })
    await s.later()
    assert.match(plain(await sofia.page(to)), /Done Sign-in: every one of theirs ended at 05:42 UTC\. They can sign in anew/)
  })
  test('let in again while the first order still waits: the one that opens comes after it, and opens nothing when Security has put them out once more', async t => {
    const s = await hour(t), amara = await s.person('amara-mensah'), daniel = await s.person('daniel-cho')
    s.it.went = () => ({ state: 'waits' })
    const { to } = await amara.touch('/hurry/out/owen-price')
    await amara.touch(to!); await daniel.touch(to!); await s.later()
    assert.deepEqual(people(s).at(-1), ['in', 2])
    assert.match(plain(await amara.page(to!)), /Owen Price may come in again, and is not in yet .*Waits Sign-in again: still closed\. The order is on its way since/)
    // The sign-in stays silent, Security puts them out once more, and the time of the first "in" is over.
    const second = await amara.touch('/hurry/out/owen-price', 'It was them after all')
    older(s, 'ends'); s.it.went = () => ({ state: 'done' }); await s.later(); await s.later()
    assert.deepEqual(people(s).at(-1)![0], 'out', 'no new order opens the door')
    assert.match(plain(await amara.page(to!)), /Owen Price is out once more .*it stays closed, because Security has put them out once more/)
    assert.match(plain(await amara.page(second.to!)), /Owen Price is out \d/)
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
    assert.match(await one.page(to!), new RegExp(`<h1>a-reader may come in again, and is not in yet</h1>[\\s\\S]*<b>Done</b> Sign-in again: nothing keeps them out since 05:41 UTC\\. It opens with their line in company-org[\\s\\S]*<b>Waits</b> Their line: it is not back in company-org yet, and without it they get in nowhere\\. Pave asks for it, and one from Security reads it: <a href="/requests/${record}">`))
    assert.match(plain(await one.page(to!)), /They need a new passkey, because theirs are gone\./)
    assert.equal(issue.state, 'open', 'whoever was called reads that it is over when it is')
    // Pave brings the lines back. Whoever let them in first counts as the one who asks, so the other one reads it.
    const back = pull(s, 'company-org', { 'accounts.yaml': with_['accounts.yaml'], 'teams/checkout.yaml': with_['teams/checkout.yaml'] }, record)
    await s.approval.round()
    assert.equal(s.github.check('company-org', back.head).status, 'in_progress')
    await assert.rejects(one.yes(back.id))
    await two.yes(back.id); await s.approval.round()
    assert.equal(s.github.check('company-org', back.head).conclusion, 'success')
    await merge(back.id)
    // The line stands there, and the sign-in has not read it yet.
    assert.match(plain(await one.page(to!)), /^ ?a-reader may come in again, and is not in yet .*Done Sign-in again: nothing keeps them out since 05:41 UTC\. It opens with their line in company-org .*Waits Their line: it stands in company-org again\. The sign-in reads it within half a minute/)
    s.approval.keep.db.prepare("UPDATE hurry_steps SET done = ? WHERE step = 'issue again'").run(new Date(Date.now() - 41_000).toISOString())
    assert.match(plain(await one.page(to!)), /^ ?a-reader is in again .*Done Sign-in again: open, with their line in company-org .*Done Their line: it stands in company-org again (?!The sign-in)/)
    assert.equal(issue.state, 'closed')
  })
})

describe('Whoever is out is out by the number of their account', () => {
  const org = (name: string) => ({ 'accounts.yaml': `an-owner: 11\nanother-owner: 12\n${name}: 14\n`, 'teams/checkout.yaml': teamText('checkout', m => m.replace('leila-haddad: engineer', `leila-haddad: {role: engineer, playedBy: ${name}}`)) })
  test('another name on GitHub lets nobody in again. Two people do, and then it is the new name that comes in', async t => {
    const s = await hour(t, { ...TWO, ...org('a-reader') })
    await owners(s)
    s.it.went = () => ({ state: 'done', at: '2026-12-25T05:41:07.000Z' })
    const one = await s.person('an-owner'), two = await s.person('another-owner'), { to } = await one.touch('/hurry/out/a-reader')
    await s.approval.round()
    // Somebody of Security takes the new name into our lists, and does not think of the order.
    const line = pull(s, 'company-org', org('a-new-name'), 'R-1500')
    await s.approval.round(); await one.yes(line.id); await s.approval.round()
    s.github.merge('company-org', Number(line.id.split('/')[1])); s.approval.around.forget()
    const { company } = await s.approval.around.now(), leila = company.teams.get('checkout')!.members.find(m => m.name === 'leila-haddad')!
    assert.deepEqual([company.numbers.get('a-new-name'), company.accounts.has('a-new-name'), leila.playedBy], [14, false, undefined])
    const door = await (await s.visitor('a-new-name')).ask('GET', '/')
    assert.equal(door.status, 403)
    assert.match(door.text, /Security has put you out/)
    await one.touch(to!); await two.touch(to!)
    s.approval.around.forget(); await s.later(); await s.later()
    assert.deepEqual(s.heard.filter(h => h.to === 'people').map(h => `${h.order} ${h.name}`), ['out a-reader', 'in a-reader', 'in a-new-name'], 'the sign-in may know them by both names')
    assert.equal((await (await s.visitor('a-new-name')).ask('GET', '/')).status, 200)
    assert.equal(s.issues('company-org')[0].state, 'closed', 'their line stands there, under the new name')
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
