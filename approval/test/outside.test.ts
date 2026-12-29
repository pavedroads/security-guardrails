import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { describe, test } from 'node:test'
import { robots } from '@pavedroads/company-specs/words'
import type { OpenLook } from '../counter.ts'
import { GitHub } from '../github.ts'
import { nobodyLooks } from '../nobody-looks.ts'
import { lastSign, Outside } from '../outside.ts'
import { PAVE, cell } from './begin.ts'
import { FakeGitHub } from './fake-github.ts'
import { OLDER, account, files, older, teamText, workFiles } from './people.ts'

const arrive = ['platform', 'nonprod', 'production'].map(cluster => ({ state: 'firing', labels: { alertname: 'FiguresArrive', alarm: 'figures-arrive', cluster }, annotations: { says: '' } }))
const FAIL = { state: 'firing', activeAt: '2026-12-28T09:58:00.477107104Z', labels: { alertname: 'CallsFail', alarm: 'calls-fail', app: 'refunds', component: 'refunds-api', tier: 'critical', environment: 'production', cluster: 'production' }, annotations: { says: 'refunds-api: calls fail 20 times faster than its goal allows.' } }

/** Everything stands and answers. A test then breaks one thing. */
async function begin(t: any, org: Record<string, string> = {}, app = 'product-api-refunds') {
  const github = await new FakeGitHub().start(t), said: string[] = [], down = new Set<string>()
  let now = new Date('2026-12-28T10:00:00Z')                                              // a Monday, with Yuki on call
  const it = { alerts: [...arrive] as any[], late: '', never: false, past: [] as { repository: string, commit: string, moved?: string }[], counts: undefined as string | undefined, looks: [] as OpenLook[], broken: false, mute: false, why: '' }
  for (const name of ['platform-clusters', 'security-guardrails', app, 'company-org', 'security-scanning']) github.repo(name)
  github.push('company-org', 'main', 'x', Object.fromEntries(files(org)))
  github.repo('platform-deployments', { 'apps/refunds/production.yaml': cell('production', { components: '{api: {type: api 3.1.0, openTo: {public: [read]}}}' }), 'apps/payouts/production.yaml': cell('production', { app: 'payouts' }) })
  const run = (repository: string, file: string, more = {}) => github.repos.get(repository)!.runs.unshift({ path: `.github/workflows/${file}`, event: 'repository_dispatch', status: 'completed', conclusion: 'success', updated_at: now.toISOString(), ...more })
  run('company-org', 'people.yml'); run('company-org', 'settings.yml'); run('security-scanning', 'look.yml')
  const server = createServer((q, a) => {
    const [, name = '', rest = ''] = /^\/([^/]+)(.*)$/.exec(q.url!) ?? []
    if (down.has(name)) return a.writeHead(502).end()
    if (rest === '/api/v1/alerts') return a.end(JSON.stringify({ status: 'success', data: { alerts: it.alerts } }))
    if (rest === '/v1/heartbeat') return a.end(JSON.stringify({ api: now.toISOString(), clock: it.late || now.toISOString(), outside: it.never ? null : now.toISOString() }))
    a.end(JSON.stringify({ ok: !it.why || name !== 'mine', ...(it.why ? { why: it.why } : {}) }))
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  t.after(() => { server.close(); server.closeAllConnections() })
  const at = (name: string): string => `http://127.0.0.1:${(server.address() as any).port}/${name}`
  const make = () => new Outside(':memory:', {
    github: new GitHub({ address: github.address, organisation: 'pavedroads', jwt: async () => 'test' }), now: () => now, past: async () => { if (it.broken) throw new Error('the counter does not answer'); return it.past }, believed: async () => { if (it.broken || it.mute) throw new Error('the counter does not answer'); return { ...(it.counts ? { commit: it.counts } : {}) } }, looks: async () => it.looks.filter(l => Date.parse(l.until) > now.getTime()), log: line => said.push(line),
    look: { site: 'https://pavedroads.dev', approve: 'http://approve', mine: at('mine'), store: at('store'), clusters: ['platform', 'nonprod', 'production'], at, timed: [{ repository: 'company-org', file: 'people.yml', hours: 1 }, { repository: 'company-org', file: 'settings.yml', hours: 1 }, { repository: 'security-scanning', file: 'look.yml', hours: 24 }] },
  })
  let outside = make()
  const minutes = async (n: number): Promise<string[]> => { let keys: string[] = []; for (let i = 0; i < n; i++) { now = new Date(now.getTime() + 60_000); keys = (await outside.run()).map(x => x.key) } return keys }
  return { github, it, down, said, minutes, run, issues: (name: string) => github.repos.get(name)!.issues, at: (time: string) => { now = new Date(time) }, forget: () => { outside = make() } }
}

describe('The check from outside', () => {
  test('all is well: no word, and only the pages of apps that are open to the public are asked', async t => {
    const s = await begin(t)
    assert.deepEqual(await s.minutes(3), [])
    assert.deepEqual([...s.github.repos.values()].flatMap(r => r.issues).map(i => [i.title, i.state]), [['The last look from outside', 'closed']], 'only the sign of life')
    assert.deepEqual(s.said, [])
  })
  test('an alarm of an app is one issue in its repository, with a page and a person', async t => {
    const s = await begin(t)
    s.it.alerts.push(FAIL)
    await s.minutes(3)
    const [issue, ...more] = s.issues('product-api-refunds')
    assert.equal(more.length, 0)
    assert.equal(issue.title, 'Alarm: refunds-api: calls fail 20 times faster than its goal allows')
    assert.deepEqual(issue.labels, [{ name: 'alarm' }])
    assert.match(issue.body, /\nOn call: Yuki Tanaka, then Mateo Ruiz \(both invented, the owner reads this\)\.\n/)
    assert.match(issue.body, /https:\/\/pavedroads\.dev\/alarms\/calls-fail\//)
    assert.doesNotMatch(issue.body, /@/, 'an invented person gets no at sign')
    assert.deepEqual(issue.assignees, [])
  })
  test('it says who is invented, and tells nobody to call such a person', async t => {
    const line = async (org = {}): Promise<string> => { const s = await begin(t, org); s.it.alerts.push(FAIL); await s.minutes(1); return /\n(On call: .*)\n/.exec(s.issues('product-api-refunds')[0].body)![1]! }, team = files().get('teams/checkout.yaml')!
    assert.equal(await line(), 'On call: Yuki Tanaka, then Mateo Ruiz (both invented, the owner reads this).')
    assert.equal(await line({ 'teams/checkout.yaml': team.replace('yuki-tanaka: approver', 'yuki-tanaka: {role: approver, playedBy: an-owner}') }), 'On call: Yuki Tanaka, then Mateo Ruiz (both invented, the owner reads this).', 'whoever is played is invented too')
    assert.equal(await line({ 'rota.yaml': '2026-12-28: {first: yuki-tanaka}\n' }), 'On call: Yuki Tanaka (invented, the owner reads this).')
    assert.equal(await line({ 'rota.yaml': '2026-12-28: {first: an-owner, second: elin-berg}\n' }), 'On call: @an-owner, then Elin Berg (invented).')
    assert.equal(await line({ 'rota.yaml': '2026-12-28: {first: an-owner}\n', 'teams/checkout.yaml': teamText('checkout', m => `${m}, an-owner: engineer`) }), 'On call: @an-owner.', 'a real one in an invented team')
    assert.equal(await line({ 'rota.yaml': '2026-12-28: {first: elin-berg, second: an-owner}\n' }), 'On call: Elin Berg (invented), then @an-owner. No answer within ten minutes? Call the second one yourself.')
  })
  test('whoever is away is not called, and with two names it says what to do when the first does not answer', async t => {
    const s = await begin(t, workFiles())
    s.it.alerts.push(FAIL); await s.minutes(1)
    assert.match(s.issues('product-api-refunds')[0].body, /On call: @yuki-tanaka, then @mateo-ruiz\. No answer within ten minutes\? Call the second one yourself\.\n/)
    const team = files().get('teams/checkout.yaml')!, away = await begin(t, { 'teams/checkout.yaml': team.replace('yuki-tanaka: approver', 'yuki-tanaka: {role: approver, away: true}') })
    away.it.alerts.push(FAIL); await away.minutes(1)
    assert.match(away.issues('product-api-refunds')[0].body, /On call: Mateo Ruiz \(invented, the owner reads this\)\.\n/)
    const nobody = await begin(t, { 'teams/checkout.yaml': team.replace('yuki-tanaka: approver', 'yuki-tanaka: {role: approver, away: true}'), 'rota.yaml': '2026-12-28: {first: yuki-tanaka}\n' })
    nobody.it.alerts.push(FAIL); await nobody.minutes(1)
    const mistake = await begin(t, { 'teams/checkout.yaml': 'name: [checkout\n' })
    mistake.it.alerts.push(FAIL); await mistake.minutes(1)
    assert.match(mistake.issues('product-api-refunds')[0].body, /On call: Yuki Tanaka, then Mateo Ruiz \(invented\)\./, 'a mistake in one file takes no name away')
    const owners = await begin(t, { 'strong-accounts.yaml': 'github: {platform: [\n' })
    owners.it.alerts.push(FAIL); owners.it.past = [{ repository: 'company-org', commit: 'abcdef0123' }]; await owners.minutes(1)
    assert.match(owners.issues('product-api-refunds')[0].body, /On call: Yuki Tanaka, then Mateo Ruiz \(both invented, the owner reads this\)\./, 'nor does one in the list of owners')
    assert.match(owners.issues('company-org')[0].body, /For Security: Amara Mensah or Daniel Cho \(both invented, the owner reads this\)\./)
    assert.match(nobody.issues('product-api-refunds')[0].body, /Everybody who is on call this week is away\. Whoever reads this first, takes it\./)
  })
  test('a real account on call gets the at sign and the issue', async t => {
    const s = await begin(t, { 'rota.yaml': '2026-12-28: {first: an-owner, second: elin-berg}\n' })
    s.it.alerts.push(FAIL)
    await s.minutes(1)
    assert.match(s.issues('product-api-refunds')[0].body, /On call: @an-owner, then Elin Berg \(invented\)\.\n/)
    assert.deepEqual(s.issues('product-api-refunds')[0].assignees, ['an-owner'])
  })
  test('whoever is on call has another name on GitHub now: it gives them no issue, and the alarm opens all the same', async t => {
    const s = await begin(t, { 'rota.yaml': '2026-12-28: {first: an-owner}\n' })
    s.github.unknown.add('an-owner')
    s.it.alerts.push(FAIL)
    await s.minutes(3)
    assert.deepEqual(s.issues('product-api-refunds').map(i => [i.title, i.assignees]), [['Alarm: refunds-api: calls fail 20 times faster than its goal allows', []]])
    assert.match(s.issues('product-api-refunds')[0].body, /On call: an-owner\./, 'an at sign would call whoever has that name now')
  })
  test('two are on call, and GitHub knows only the second one under that name: the second one gets the issue', async t => {
    const s = await begin(t, { 'rota.yaml': '2026-12-28: {first: an-owner, second: another-owner}\n' })
    s.github.unknown.add('an-owner')
    s.it.alerts.push(FAIL)
    await s.minutes(1)
    assert.deepEqual(s.issues('product-api-refunds')[0].assignees, ['another-owner'])
    assert.match(s.issues('product-api-refunds')[0].body, /On call: an-owner, then @another-owner\./)
  })
  test('the issue says since when, and what went out last. A pause is no release', async t => {
    const change = (s: Awaited<ReturnType<typeof begin>>, title: string, time: string) => s.github.push('platform-deployments', 'main', PAVE, { 'apps/refunds/production.yaml': `${cell('production', { app: 'refunds' })}# ${title}\n` }, new Date(`2026-12-28T${time}:00Z`), `${title} (#98)\n\nRun record: R-1200`)
    const lines = async (...changes: [string, string][]): Promise<string> => {
      const s = await begin(t)
      for (const [title, time] of changes) change(s, title, time)
      s.it.alerts.push(FAIL); await s.minutes(3)
      return /(Since .*?)What to do/s.exec(s.issues('product-api-refunds')[0].body)![1]!
    }
    assert.equal(await lines(['Release refunds v1.0.0 to production', '08:00'], ['Release refunds v1.1.0 to production', '09:50']), 'Since 09:58 UTC on 28 December.\nLast release: v1.1.0, at 09:50 UTC on 28 December.\n')
    assert.equal(await lines(['Release refunds v1.1.0 to production', '08:00'], ['Pause refunds/sender in production', '09:50']), 'Since 09:58 UTC on 28 December.\nLast change: Pause refunds/sender in production, at 09:50 UTC on 28 December.\nLast release: v1.1.0, at 08:00 UTC on 28 December.\n')
    assert.equal(await lines(['Release refunds v1.2.0 to production', '08:00'], ['Go back to refunds v1.1.0 in production', '09:50']), 'Since 09:58 UTC on 28 December.\nLast release: v1.1.0, at 09:50 UTC on 28 December.\n')
  })
  test('one that a person closed opens again while the trouble goes on', async t => {
    const s = await begin(t)
    s.it.alerts.push(FAIL)
    await s.minutes(2)
    s.issues('product-api-refunds')[0].state = 'closed'
    await s.minutes(1)
    assert.equal(s.issues('product-api-refunds')[0].state, 'open')
    assert.deepEqual(s.issues('product-api-refunds')[0].said, ['It goes on at 10:03 UTC on 28 December.'])
  })
  test('it closes by itself when it is over, and says how long it took', async t => {
    const s = await begin(t)
    s.it.alerts.push(FAIL)
    await s.minutes(10)
    s.it.alerts.pop()
    await s.minutes(4)
    assert.equal(s.issues('product-api-refunds')[0].state, 'open', 'five quiet minutes, not one')
    await s.minutes(4)
    assert.equal(s.issues('product-api-refunds')[0].state, 'closed')
    assert.deepEqual(s.issues('product-api-refunds')[0].said, ['It is over since 10:10 UTC on 28 December. It took 12 minutes.'])
  })
  test('one whose repository is gone holds up no other', async t => {
    const s = await begin(t), other = { state: 'firing', activeAt: '2026-12-28T09:58:00Z', labels: { alertname: 'BlockedImages', alarm: 'many-blocked-calls', tier: 'critical', cluster: 'production' }, annotations: { says: 'Many calls were blocked' } }
    s.it.alerts.push(FAIL); await s.minutes(1); s.it.alerts.push(other); await s.minutes(1)
    const [mine] = s.issues('platform-clusters')
    assert.deepEqual([s.issues('product-api-refunds').length, mine.state], [1, 'open'])
    s.github.repos.delete('product-api-refunds'); s.it.alerts.length = arrive.length; s.said.length = 0
    await s.minutes(8)
    assert.equal(mine.state, 'closed')
    assert.match(s.said.join('\n'), /^production refunds-api stays open: /m)
  })
  test('one that comes and goes stays one issue, and takes longer each time before we believe it', async t => {
    const s = await begin(t), quiet: number[] = []
    for (let i = 0; i < 6; i++) {
      s.it.alerts.push(FAIL)
      await s.minutes(2)
      s.it.alerts.pop()
      let n = 0
      do { await s.minutes(1); n++ } while (s.issues('product-api-refunds')[0].state === 'open' && n < 90)
      quiet.push(n)
    }
    assert.equal(s.issues('product-api-refunds').length, 1)
    assert.deepEqual(quiet, [5, 10, 20, 40, 60, 60])
    assert.equal(s.issues('product-api-refunds')[0].said.filter((x: string) => /^It is back since /.test(x)).length, 5)
    // Shorter than the wait: nobody hears of it at all.
    const before = s.issues('product-api-refunds')[0].said.length
    s.it.alerts.push(FAIL); await s.minutes(1)
    for (let i = 0; i < 10; i++) { s.it.alerts.pop(); await s.minutes(3); s.it.alerts.push(FAIL); await s.minutes(1) }
    assert.equal(s.issues('product-api-refunds')[0].said.length, before + 1)
  })
  test('one that comes back after more than a day is a new issue', async t => {
    const s = await begin(t)
    s.it.alerts.push(FAIL); await s.minutes(1); s.it.alerts.pop(); await s.minutes(6)
    s.at('2026-12-29T12:00:00Z')
    s.it.alerts.push(FAIL); await s.minutes(1)
    assert.deepEqual(s.issues('product-api-refunds').map((i: any) => i.state), ['closed', 'open'])
  })
  test('everything that rings about one component is one issue, and each new alarm a line below it', async t => {
    const s = await begin(t), none = { ...FAIL, labels: { ...FAIL.labels, alertname: 'NoCopyReady', alarm: 'no-copy-ready' }, annotations: { says: 'refunds-api: no copy is ready.' } }
    s.it.alerts.push(FAIL)
    await s.minutes(2)
    s.it.alerts.push(none); s.down.add('refunds.production')
    await s.minutes(4)
    assert.equal(s.issues('product-api-refunds').length, 1)
    assert.equal(s.issues('product-api-refunds')[0].said.length, 2)
    assert.match(s.issues('product-api-refunds')[0].said[0], /^Now also: refunds-api: no copy is ready\. What to do: https:\/\/pavedroads\.dev\/alarms\/no-copy-ready\/$/)
    assert.match(s.issues('product-api-refunds')[0].said[1], /does not open: it answers 502\. What to do: .*page-does-not-open/)
    s.it.alerts.splice(3); s.down.clear()
    await s.minutes(6)
    assert.equal(s.issues('product-api-refunds')[0].state, 'closed')
  })
  test('the repository of the app gets another name while an alarm rings: it is the same alarm, and it closes there', async t => {
    const NEW = 'product-api-refunds', [, OLD] = older(NEW), s = await begin(t, { 'repositories.yaml': OLDER }, OLD), lines = (line: string): void => { s.github.push('company-org', 'main', 'x', { 'repositories.yaml': OLDER.replace(`${OLD}: checkout`, line) }) }
    s.it.alerts.push(FAIL); await s.minutes(2)
    lines(`${NEW}: {team: checkout, was: ${OLD}}`); await s.minutes(2)
    assert.deepEqual([s.issues(OLD).length, s.said.some(x => /422|404/.test(x))], [1, false], 'company-org says it, and GitHub does not have it yet')
    s.github.rename(OLD, NEW); await s.minutes(3)
    assert.deepEqual([s.issues(NEW).length, s.issues(NEW)[0].state, s.issues(NEW)[0].said ?? []], [1, 'open', []], 'nobody is called a second time')
    s.it.alerts.pop(); await s.minutes(7)
    assert.deepEqual([s.issues(NEW)[0].state, s.issues(NEW)[0].said.length], ['closed', 1])
    s.it.alerts.push(FAIL); await s.minutes(2)
    assert.deepEqual([s.issues(NEW).length, s.issues(NEW)[0].state], [1, 'open'], 'when it comes back it is the same issue')
  })
  test('an alarm in the minute between the line in company-org and the new name on GitHub opens where the app lives', async t => {
    const [, OLD] = older('product-api-refunds'), s = await begin(t, { 'repositories.yaml': OLDER.replace(`${OLD}: checkout`, `product-api-refunds: {team: checkout, was: ${OLD}}`) }, OLD)
    s.it.alerts.push(FAIL); s.it.looks = [{ record: 'R-1094', app: 'refunds', since: '2026-12-28T10:00:00Z', until: '2026-12-28T11:00:00Z' }]; s.down.add('refunds.production')
    await s.minutes(3)
    assert.deepEqual(s.issues(OLD).map((i: any) => i.title).sort(), ['Alarm: refunds-api: calls fail 20 times faster than its goal allows', 'Somebody may look into refunds in production until 11:00 UTC on 28 December'])
    s.github.rename(OLD, 'product-api-refunds'); s.forget(); await s.minutes(2)
    assert.equal(s.issues('product-api-refunds').length, 2, 'a machine that has forgotten them finds them under the new name')
  })
  test('a cluster without figures ends no alarm, and a part that can not look keeps only its own alarms', async t => {
    const s = await begin(t)
    s.it.alerts.push(FAIL)
    await s.minutes(2)
    s.it.alerts = arrive.slice(0, 2)                       // production is silent, so nobody knows how refunds does
    await s.minutes(15)
    assert.equal(s.issues('product-api-refunds')[0].state, 'open')
    assert.equal(s.issues('platform-clusters').length, 1)
    s.down.add('metrics')
    await s.minutes(15)
    assert.equal(s.issues('product-api-refunds')[0].state, 'open')
    s.it.past = [{ repository: 'product-api-refunds', commit: 'a'.repeat(40) }]
    await s.minutes(2)
    const past = s.issues('company-org').concat(s.issues('product-api-refunds'), s.issues('security-guardrails')).find((i: any) => i.title === 'Alarm: something for Security')
    s.down.clear(); s.it.alerts = [...arrive]
    s.it.broken = true
    await s.minutes(15)
    assert.deepEqual([s.issues('product-api-refunds')[0].state, ...s.issues('platform-clusters').map((i: any) => i.state)], ['closed', 'closed', 'closed'], 'the figures say that it is over')
    assert.equal(past.state, 'open', 'nobody can see now what came past us, so nobody says that it is over')
    s.it.broken = false; s.it.past = []
    await s.minutes(6)
    assert.equal(past.state, 'closed')
  })
  test('A look inside at night', async t => {
    const s = await begin(t)
    s.at('2026-12-29T02:14:00Z'); s.down.add('api')                                          // Pave is silent, or lies
    s.it.looks = [{ record: 'R-1094', app: 'refunds', since: '2026-12-29T02:14:10Z', until: '2026-12-29T03:14:10Z' }, { record: 'R-1 @all', app: 'refunds', since: '2026-12-29T02:14:10Z', until: '2026-12-29T03:14:10Z' }]
    await s.minutes(2)
    const [issue, ...more] = s.issues('product-api-refunds')
    assert.equal(more.length, 0, 'one for each look, and none for what is no number of ours')
    assert.equal(issue.title, 'Somebody may look into refunds in production until 03:14 UTC on 29 December')
    assert.deepEqual(issue.labels, [{ name: 'look' }], 'Pave makes an incident of each alarm, and this is none')
    assert.match(issue.body, /Who it is, and why: `pave why R-1094`\nOn call: Yuki Tanaka, then Mateo Ruiz \(both invented, the owner reads this\)\.\n\n/)
    assert.match(issue.body, /put them out at once: http:\/\/approve\/hurry\n/)
    assert.match(issue.body, /https:\/\/pavedroads\.dev\/do\/look-inside-production\//)
    s.forget(); await s.minutes(3)
    assert.equal(s.issues('product-api-refunds').length, 1, 'a machine that has forgotten it finds it again')
    await s.minutes(50)
    assert.equal(issue.state, 'open')
    await s.minutes(12)
    assert.equal(issue.state, 'closed')
    assert.deepEqual(issue.said, ['It is over since 03:14 UTC on 29 December. It took 60 minutes.'])
  })
  test('a part of the look that sees nothing is a trouble of its own the second time', async t => {
    const s = await begin(t)
    s.it.broken = true
    assert.deepEqual(await s.minutes(1), [])
    assert.deepEqual(await s.minutes(1), ['look at what came past us'])
    const alarm = s.issues('security-guardrails').find(i => i.labels[0].name === 'alarm')
    assert.equal(alarm.title, 'Alarm: Nobody can see what came past us from outside. The journal of pave-outside on the approval machine says why')
    s.it.broken = false
    await s.minutes(6)
    assert.equal(alarm.state, 'closed')
  })
  const BROKEN = { 'apps/payouts/production.yaml': 'a: 1\na: 2\n' }
  test('one file that can\'t be read hides one app, and no other page', async t => {
    const s = await begin(t)
    await s.minutes(1)
    s.github.push('platform-deployments', 'main', 'x', BROKEN)
    for (const name of ['portal', 'login', 'mine', 'refunds.production']) s.down.add(name)
    assert.deepEqual((await s.minutes(2)).sort(), ['platform openriti-control-plane/backstage', 'platform sign-in/keycloak', 'production refunds-api', 'the approval page', 'the file of payouts'])
  })
  test('the store of files is silent: somebody hears it, because no copy of a database leaves any more', async t => {
    const s = await begin(t)
    s.down.add('files')
    assert.deepEqual(await s.minutes(1), [], 'one bad minute calls nobody')
    assert.deepEqual(await s.minutes(1), ['the store of files'])
    const alarm = s.issues('platform-clusters').find(i => i.labels[0].name === 'alarm')
    assert.equal(alarm.title, 'Alarm: Seen from outside, the store of files does not open: it answers 502')
    assert.match(alarm.body, /https:\/\/pavedroads\.dev\/alarms\/page-does-not-open\//)
    s.down.clear()
    assert.deepEqual(await s.minutes(6), [])
    assert.equal(alarm.state, 'closed')
  })
  test('while GitHub does not name the apps, our own pages are looked at all the same', async t => {
    const s = await begin(t)
    s.down.add('login'); s.github.repos.delete('platform-deployments')
    assert.deepEqual((await s.minutes(2)).sort(), ['look at the pages of the apps', 'platform sign-in/keycloak'])
  })
  test('the alarm of an app stays open while its file can\'t be read', async t => {
    const s = await begin(t), whole = cell('production', { components: '{api: {type: api 3.1.0, openTo: {public: [read]}}}' })
    await s.minutes(1)
    s.down.add('refunds.production')
    await s.minutes(2)
    s.down.clear(); s.github.push('platform-deployments', 'main', 'x', { 'apps/refunds/production.yaml': 'a: 1\na: 2\n' })
    await s.minutes(20)
    assert.equal(s.issues('product-api-refunds')[0].state, 'open')
    s.github.push('platform-deployments', 'main', 'x', { 'apps/refunds/production.yaml': whole })
    await s.minutes(2)
    assert.equal(s.issues('product-api-refunds')[0].state, 'closed')
  })
  test('after this machine forgot everything there is still one issue, and one of somebody else is none', async t => {
    const s = await begin(t)
    s.it.alerts.push(FAIL)
    await s.minutes(1)
    s.forget()
    await s.minutes(1)
    assert.equal(s.issues('product-api-refunds').length, 1)
    s.issues('product-api-refunds')[0].user.login = 'a-new-name[bot]'
    s.forget()
    await s.minutes(1)
    assert.equal(s.issues('product-api-refunds').length, 1, 'our App with another name is still our App')
    s.issues('product-api-refunds')[0].user = { ...account('pavedroads-approval[bot]'), id: 4711 }
    s.forget()
    await s.minutes(1)
    assert.equal(s.issues('product-api-refunds').length, 2, 'and somebody else with its name is not')
  })
  test('figures that stop, a monitoring that is silent, and a Pave that stands still', async t => {
    const s = await begin(t)
    s.it.alerts = arrive.slice(0, 2)
    s.it.late = '2026-12-28T09:50:00Z'
    assert.deepEqual(await s.minutes(2), ['no-figures production', 'platform pave/pave-api'])
    assert.match(s.issues('platform-clusters').find(i => /from production/.test(i.title)).body, /Since 09:56 UTC/, 'the sign went out at 10:01, five minutes after the last figure')
    s.down.add('metrics'); s.down.add('api')
    assert.deepEqual((await s.minutes(2)).sort(), ['no-figures the monitoring', 'platform pave/pave-api'])
    assert.match(s.issues('platform-clusters').find(i => /Pave/.test(i.title)).body, /alarms\/pave-is-silent/)
    assert.equal(s.issues('platform-clusters').length, 3)
    // Its program has no copy, and the page for the sign-in does not open: the first is the same trouble, the second is another one.
    s.down.delete('metrics'); s.down.add('login')
    s.it.alerts.push({ state: 'firing', activeAt: '', labels: { alertname: 'PartNotReady', alarm: 'no-copy-ready', cluster: 'platform', part: 'pave/pave-api', tier: 'standard' }, annotations: { says: 'pave/pave-api: no copy is ready.' } })
    await s.minutes(2)
    assert.equal(s.issues('platform-clusters').length, 4)
  })
  test('a part of Pave that never did its work since the start is silent too, after five minutes', async t => {
    const s = await begin(t)
    s.it.never = true
    assert.deepEqual(await s.minutes(5), [], 'Pave has only just started')
    assert.deepEqual(await s.minutes(4), ['platform pave/pave-api'])
    assert.equal(s.issues('platform-clusters')[0].title, 'Alarm: A part of Pave stands still: outside')
    s.it.never = false
    assert.deepEqual(await s.minutes(6), [])
    assert.equal(s.issues('platform-clusters')[0].state, 'closed')
  })
  test('the approval page opens, and nothing goes on there: the alarm says what the page says about itself', async t => {
    const s = await begin(t)
    s.it.why = "our clock is 10 minutes behind GitHub's, so nothing is signed until somebody has set it"
    assert.deepEqual(await s.minutes(2), ['the approval page'], 'an app that says such a thing about itself is no trouble, as long as it answers')
    assert.equal(s.issues('security-guardrails').find(i => i.labels[0].name === 'alarm').title, `Alarm: The approval page opens, and nothing goes on there: ${s.it.why}`)
  })
  test('the page of a new app is not there yet: ten minutes call nobody, half an hour does', async t => {
    const s = await begin(t)
    s.down.add('refunds.production')
    assert.deepEqual(await s.minutes(11), [], 'its file is on main, and Pave still puts it into the clusters')
    assert.deepEqual(await s.minutes(21), ['production refunds-api'])
    s.down.clear(); await s.minutes(6)
    s.down.add('refunds.production')
    assert.deepEqual(await s.minutes(2), ['production refunds-api'], 'it was open once, so now nobody waits')
  })
  test('a page that does not open is an alarm the second time', async t => {
    const s = await begin(t)
    await s.minutes(1)
    s.down.add('refunds.production')
    assert.deepEqual(await s.minutes(1), [])
    assert.deepEqual(await s.minutes(1), ['production refunds-api'])
    assert.equal(s.issues('product-api-refunds')[0].title, 'Alarm: Seen from outside, refunds in production does not open: it answers 502')
  })
  test('a timed run that failed, one that never came, and one that is too old', async t => {
    const s = await begin(t)
    s.run('company-org', 'people.yml', { conclusion: 'failure' })
    s.github.repos.get('security-scanning')!.runs.length = 0
    s.run('company-org', 'settings.yml', { updated_at: '2026-12-28T06:00:00Z' }); s.github.repos.get('company-org')!.runs.splice(2)
    assert.deepEqual(await s.minutes(1), ['timed-run-missing company-org people.yml', 'timed-run-missing company-org settings.yml', 'timed-run-missing security-scanning look.yml'])
  })
  test('a timed run that is new was not due yet. After three hours it is missing', async t => {
    const s = await begin(t), org = s.github.repos.get('company-org')!
    org.runs = org.runs.filter(r => !r.path.endsWith('people.yml')); org.born = { 'people.yml': '2026-12-28T09:40:00.000+01:00' }
    assert.deepEqual(await s.minutes(1), [])
    s.at('2026-12-28T11:41:00Z'); s.run('company-org', 'settings.yml')
    assert.deepEqual(await s.minutes(1), ['timed-run-missing company-org people.yml'])
  })
  test('at night only a critical alarm opens an issue. The others wait for the morning', async t => {
    const s = await begin(t)
    s.at('2026-12-29T02:00:00Z')
    s.it.alerts.push(FAIL, { ...FAIL, labels: { ...FAIL.labels, app: undefined, component: undefined, part: 'pave/pave-api', alarm: 'no-copy-ready', tier: 'standard' } })
    await s.minutes(1)
    assert.deepEqual([s.issues('product-api-refunds').length, s.issues('platform-clusters').length], [1, 0])
    s.at('2026-12-29T08:00:00Z')
    await s.minutes(1)
    assert.equal(s.issues('platform-clusters').length, 1)
    s.it.alerts.splice(3); await s.minutes(6)
    s.at('2026-12-30T02:00:00Z')
    s.it.alerts.push({ ...FAIL, labels: { ...FAIL.labels, app: undefined, component: undefined, part: 'pave/pave-api', alarm: 'no-copy-ready', tier: 'standard' } })
    await s.minutes(2)
    assert.equal(s.issues('platform-clusters')[0].state, 'closed', 'one that comes back waits for the morning too')
  })
  test('an alarm for Security says in public only where to look, and calls an owner while Security is invented', async t => {
    const s = await begin(t)
    s.it.past = [{ repository: 'company-org', commit: 'abcdef0123' }]
    await s.minutes(1)
    const [issue] = s.issues('company-org')
    assert.equal(issue.title, 'Alarm: something for Security')
    assert.doesNotMatch(JSON.stringify(issue), /abcdef|came past/)
    assert.match(issue.body, /For Security: Amara Mensah \(invented\), Daniel Cho \(invented\) or @an-owner\./)
    assert.deepEqual(issue.assignees, ['an-owner'])
  })
  test('somebody real is in Security: an alarm for Security calls them, and no owner beside them', async t => {
    const s = await begin(t, workFiles({ 'strong-accounts.yaml': 'github: {platform: tom-okafor, security: elin-berg}\n' }))
    s.it.past = [{ repository: 'company-org', commit: 'abcdef0123' }]
    await s.minutes(1)
    const [issue] = s.issues('company-org')
    assert.match(issue.body, /For Security: @amara-mensah or @daniel-cho\./)
    assert.deepEqual(issue.assignees, ['amara-mensah', 'daniel-cho'])
  })
  test('A commit that names another owner: the alarm about it calls the owner from before it, and never the new one', async t => {
    const evil = { 'accounts.yaml': 'an-owner: 11\nevil: 66\n', 'strong-accounts.yaml': 'github: {platform: evil, security: evil}\n' }
    for (const [change, counts, called] of [[evil, 'the one before it', ['an-owner']], [{ 'accounts.yaml': undefined }, 'the one before it', ['an-owner']], [{ 'strong-accounts.yaml': 'github: [' }, 'the one before it', ['an-owner']], [evil, undefined, ['evil']], [{ 'README.md': 'two\n' }, 'f'.repeat(40), ['an-owner']]] as const) {
      const s = await begin(t); s.it.counts = counts === 'the one before it' ? s.github.repos.get('company-org')!.branches.main! : counts
      s.it.past = [{ repository: 'company-org', commit: s.github.push('company-org', 'main', 'an-owner', change) }]
      await s.minutes(2)
      const [issue, ...more] = s.issues('company-org')
      assert.deepEqual([issue?.assignees, more.length], [called, 0], `${Object.keys(change)}, ${counts}`)
    }
  })
  test('One answer about whom to call is missing in the minute in which an alarm for Security opens: it waits for the next look, and calls the right ones', async t => {
    const evil = { 'accounts.yaml': 'an-owner: 11\nevil: 66\n', 'strong-accounts.yaml': 'github: {platform: evil, security: evil}\n' }
    for (const dropped of ['contents/accounts.yaml\\?ref=', 'contents/rota.yaml\\?ref=', 'git/trees/', 'the commit that counts, by the counter: ']) {
      const s = await begin(t), counts = s.it.counts = s.github.repos.get('company-org')!.branches.main!, called = (): unknown[] => s.issues('company-org').map(i => i.assignees)
      s.it.past = [{ repository: 'company-org', commit: s.github.push('company-org', 'main', 'an-owner', evil) }]; s.it.alerts.push(FAIL)
      s.github.broken = new RegExp(`company-org/${dropped}${counts}`); s.it.mute = dropped.startsWith('the'); await s.minutes(1)
      assert.deepEqual([called(), s.issues('product-api-refunds').length], [[], 1], `${dropped}: only the one for Security waits`)
      assert.ok(s.said.some(line => /^the lists that say whom to call: (GitHub answers 502|the counter does not answer)/.test(line)) && s.said.some(line => /the alarm waits for the next look/.test(line)), 'and the journal says why')
      s.github.broken = undefined; s.it.mute = false; await s.minutes(2)
      assert.deepEqual(called(), [['an-owner']], dropped)
      s.it.past.push({ repository: 'platform-deployments', commit: 'abcdef0123' }); s.github.broken = new RegExp(`company-org/${dropped}${counts}`); s.it.mute = dropped.startsWith('the'); await s.minutes(1)
      assert.equal(s.issues('platform-deployments').length, 0, 'after a good look it waits once more')
    }
  })
  test('GitHub gives no answer about our lists at all: after two looks each alarm opens, because it counts more than whom it calls', async t => {
    const s = await begin(t), opened = (): unknown[] => ['company-org', 'platform-clusters'].map(name => s.issues(name).map(i => i.body.split('\n').find((line: string) => /list of who is on call/.test(line))))
    s.it.counts = s.github.repos.get('company-org')!.branches.main!; s.it.past = [{ repository: 'company-org', commit: 'abcdef0123' }]; s.it.alerts.push(FAIL)
    s.github.broken = /company-org\/(git|contents)\//; await s.minutes(1)
    assert.deepEqual(opened(), [[], []])
    await s.minutes(1); const nobody = 'Nobody stands in the list of who is on call. Whoever reads this first, takes it.'
    assert.deepEqual(opened(), [[nobody], [nobody]], 'without our lists nobody knows the repository of an app, so its alarm opens beside the clusters')
  })
  test('somebody moved main, and work goes on there: it stays one alarm, whatever comes on top of it', async t => {
    const s = await begin(t), alarms = (): unknown[] => s.issues('company-org').map(i => [i.state, i.said ?? []])
    for (const commit of ['a', 'b', 'c']) { s.it.past = [{ repository: 'company-org', commit: commit.repeat(40), moved: 'd'.repeat(40) }]; await s.minutes(10) }
    assert.deepEqual(alarms(), [['open', []]])
    s.it.past = [{ repository: 'company-org', commit: 'c'.repeat(40) }]; await s.minutes(1)
    assert.equal(s.issues('company-org').length, 2, 'a commit that came past us is a trouble of its own')
    s.it.past = []; await s.minutes(10)
    assert.deepEqual(s.issues('company-org').map(i => i.state), ['closed', 'closed'])
    s.it.past = [{ repository: 'company-org', commit: 'e'.repeat(40), moved: 'c'.repeat(40) }]; await s.minutes(1)
    assert.deepEqual(s.issues('company-org').map(i => i.state).sort(), ['closed', 'closed', 'open'], 'moved away from a commit whose own alarm is over: that is a new trouble')
  })
  test('it leaves a sign of life every ten minutes, always in the same closed issue', async t => {
    const s = await begin(t), signs = () => s.issues('security-guardrails').map(i => [i.state, /<!-- looked (\S+) -->/.exec(i.body)?.[1]])
    await s.minutes(1)
    assert.deepEqual(signs(), [['closed', '2026-12-28T10:01:00.000Z']])
    await s.minutes(9)
    assert.deepEqual(signs(), [['closed', '2026-12-28T10:01:00.000Z']], 'not each minute: GitHub counts our questions')
    await s.minutes(1)
    assert.deepEqual(signs(), [['closed', '2026-12-28T10:11:00.000Z']])
    s.forget()                                   // the machine was made anew
    await s.minutes(1)
    assert.deepEqual(signs(), [['closed', '2026-12-28T10:12:00.000Z']])
  })
  test('nobody looks: GitHub opens one alarm after half an hour, and closes it when somebody looks again', async t => {
    const s = await begin(t), look = { site: 'https://pavedroads.dev', approve: '', mine: '', store: '', clusters: [], timed: [], at: () => '' }, github = new GitHub({ address: s.github.address, organisation: 'pavedroads', give: async () => ({ token: 'test', expires_at: '2099-01-01T00:00:00Z' }) })
    const ask = async (time: string): Promise<string> => { const said: string[] = []; await nobodyLooks(github, look, () => new Date(time), line => said.push(line)); return said.join() }, alarms = () => s.issues('security-guardrails').filter(i => i.labels[0].name === 'alarm')
    await s.minutes(1)                           // the last look, at 10:01
    assert.equal(await ask('2026-12-28T10:30:00Z'), 'the last look was at 10:01 UTC on 28 December')
    assert.deepEqual(alarms(), [])
    assert.match(await ask('2026-12-28T10:32:00Z'), /^nobody has looked since 2026-12-28T10:01:00.000Z: security-guardrails\/2$/)
    alarms()[0].user = { login: 'a-new-name[bot]', id: robots['github-actions'] }      // at GitHub its own robot opens this one
    assert.match(await ask('2026-12-28T10:47:00Z'), /still nobody looks, security-guardrails\/2 is open/)
    assert.equal(alarms().length, 1)
    assert.match(alarms()[0].body, /Since 10:01 UTC on 28 December\.\nWhat to do: https:\/\/pavedroads\.dev\/alarms\/nobody-looks\/\nOn call: Yuki Tanaka, then Mateo Ruiz \(both invented, the owner reads this\)\./)
    s.at('2026-12-28T10:59:00Z')
    await s.minutes(1)                           // the machine is back at 11:00
    await ask('2026-12-28T11:02:00Z')
    assert.deepEqual([alarms()[0].state, alarms()[0].said], ['closed', ['Somebody looks again, at 11:00 UTC on 28 December for the last time. It took 59 minutes.']])
  })
  test('nobody looks, and a stranger has opened an issue like our alarm: ours comes all the same', async t => {
    const s = await begin(t), github = new GitHub({ address: s.github.address, organisation: 'pavedroads', give: async () => ({ token: 'test', expires_at: '2099-01-01T00:00:00Z' }) }), said: string[] = []
    for (const user of [{ login: 'github-actions[bot]', id: 4711 }, { login: 'pavedroads-approval[bot]', id: 4711 }]) s.issues('security-guardrails').push({ number: s.issues('security-guardrails').length + 1, state: 'open', user, labels: [{ name: 'alarm' }], body: '<!-- pave-outside nobody looks -->' })
    await nobodyLooks(github, { site: 'https://pavedroads.dev', approve: '', mine: '', store: '', clusters: [], timed: [], at: () => '' }, () => new Date('2026-12-28T10:32:00Z'), line => said.push(line))
    assert.deepEqual(said, ['nobody has looked since ever: security-guardrails/3'])
  })
  test('nobody looks, and whoever is on call has another name on GitHub now: the alarm opens all the same', async t => {
    const s = await begin(t, { 'rota.yaml': '2026-12-28: {first: an-owner}\n' }), github = new GitHub({ address: s.github.address, organisation: 'pavedroads', give: async () => ({ token: 'test', expires_at: '2099-01-01T00:00:00Z' }) })
    s.github.unknown.add('an-owner')
    await nobodyLooks(github, { site: 'https://pavedroads.dev', approve: '', mine: '', store: '', clusters: [], timed: [], at: () => '' }, () => new Date('2026-12-28T10:32:00Z'), () => {})
    assert.deepEqual(s.issues('security-guardrails').map(i => [i.title.slice(0, 32), i.assignees]), [['Alarm: Nobody looks from outside', []]])
  })
  test('a sign that a stranger wrote is none', async t => {
    const s = await begin(t), github = new GitHub({ address: s.github.address, organisation: 'pavedroads', give: async () => ({ token: 'test', expires_at: '2099-01-01T00:00:00Z' }) })
    s.issues('security-guardrails').push(...[{ login: 'a-stranger', id: 4711 }, { login: 'pavedroads-approval[bot]', id: 4711 }, { login: 'pavedroads-approval[bot]' }, null].map((user, n) => ({ number: n + 1, state: 'open', user, labels: [{ name: 'sign-of-life' }], body: '<!-- looked 2026-12-28T10:29:00.000Z -->' })))
    assert.equal(await lastSign(github), undefined)
  })
})
