import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { describe, test } from 'node:test'
import { keyNews } from '../from-outside.ts'
import { GitHub } from '../github.ts'
import { Outside } from '../outside.ts'
import { begin, played } from './begin.ts'
import { FakeGitHub } from './fake-github.ts'
import { files } from './people.ts'

const USE = { app: 'refunds', do: 'back to v1.0.0', who: 'amara-mensah', at: '2026-12-25T03:12:00.000Z', state: 'back at the version before' }
/** by-hand in production, and everything else that the look asks for, all well. */
async function outside(t: any) {
  const github = await new FakeGitHub().start(t), it = { uses: [] as object[], refused: [] as object[], alarms: [] as object[], down: false }, log: string[] = []
  let now = new Date('2026-12-25T03:13:00Z')
  github.repo('platform-clusters'); github.repo('security-guardrails'); github.repo('platform-deployments', {}); github.repo('company-org'); github.push('company-org', 'main', 'x', Object.fromEntries(files({ 'accounts.yaml': 'an-owner: 11\n' })))
  const server = createServer((q, a) => {
    if (q.url!.endsWith('/v1/uses')) return it.down ? a.writeHead(503).end() : a.end(JSON.stringify({ uses: it.uses, refused: it.refused }))
    if (q.url!.endsWith('/api/v1/alerts') && it.down) return a.writeHead(502).end()
    a.end(q.url!.endsWith('/api/v1/alerts') ? JSON.stringify({ data: { alerts: [...it.alarms, { state: 'firing', labels: { alertname: 'FiguresArrive', cluster: 'production' } }] } }) : '{"ok":true}')
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  t.after(() => { server.close(); server.closeAllConnections() })
  const at = (name: string): string => `http://127.0.0.1:${(server.address() as any).port}/${name}`
  const look = new Outside(':memory:', { github: new GitHub({ address: github.address, organisation: 'pavedroads', jwt: async () => 'test' }), now: () => now, log: line => log.push(line), look: { site: 'https://pavedroads.dev', approve: 'http://approve', mine: at('mine'), store: at('store'), clusters: ['production'], timed: [], at } })
  const minutes = async (n: number): Promise<void> => { for (let i = 0; i < n; i++) { now = new Date(now.getTime() + 60_000); await look.run() } }
  return { it, log, minutes, address: at('by-hand.production'), metrics: at('metrics'), issues: (): any[] => github.repos.get('platform-clusters')!.issues, whole: (): any[] => github.repos.get('security-guardrails')!.issues, later: (hours: number) => { now = new Date(now.getTime() + hours * 3_600_000) } }
}

describe('Each use of the emergency key calls Security', () => {
  test('one use is one issue at the next look, and in public it says nobody and nothing', async t => {
    const s = await outside(t)
    await s.minutes(2)
    assert.deepEqual(s.issues(), [])
    s.it.uses = [USE]
    await s.minutes(3)
    const [issue, ...more] = s.issues()
    assert.deepEqual([more.length, issue.title], [0, 'Alarm: something for Security'])
    assert.match(issue.body, /For Security: Amara Mensah \(invented\), Daniel Cho \(invented\) or @an-owner\./)
    assert.deepEqual(issue.assignees, ['an-owner'])
    assert.match(issue.body, /https:\/\/pavedroads\.dev\/alarms\/strong-account-used\//)
    assert.doesNotMatch(issue.body, /refunds|v1\.0\.0|used the emergency/)
  })
  test('the next use, also of the same app, is another issue, and it is Saturday night all the same', async t => {
    const s = await outside(t)
    s.it.uses = [USE]; await s.minutes(1)
    s.it.uses = [{ ...USE, at: '2026-12-25T03:15:00.000Z' }]; await s.minutes(2)
    assert.equal(s.issues().length, 2)
    s.later(48); s.it.uses = [{ ...USE, app: 'payments', at: '2026-12-27T03:14:00.000Z' }]; await s.minutes(1)
    assert.equal(s.issues().length, 3)
  })
  test('a key that is refused calls too, once for all tries', async t => {
    const s = await outside(t)
    s.it.refused = [{ at: '2026-12-25T03:13:10.000Z', why: 'This key stands in no list' }]; await s.minutes(1)
    s.it.refused.push({ at: '2026-12-25T03:14:10.000Z', why: 'This key stands in no list' }); await s.minutes(2)
    assert.equal(s.issues().length, 1)
  })
  test('while by-hand is silent nobody says that all is well: a use stays open, and the silence is told', async t => {
    const s = await outside(t)
    s.it.uses = [USE]; await s.minutes(1)
    s.it.down = true; await s.minutes(30)
    assert.equal(s.issues()[0].state, 'open')
    assert.ok(s.log.some(line => /the emergency key: by-hand answers 503/.test(line)))
  })
  test('Security reads on the page who it was, and nobody else does', async t => {
    const s = await outside(t)
    s.it.uses = [{ ...USE, at: new Date().toISOString() }]
    const p = await begin(t, played()), home = async (name: string): Promise<string> => (await (await p.visitor(name)).ask('GET', '/')).text
    p.approval.settings.byHand = s.address
    assert.match(await home('amara-mensah'), /amara-mensah used the emergency key on refunds: back to v1\.0\.0\. That was at \d\d:\d\d UTC on [^.]+\. Call them: was it really them\?/)
    assert.doesNotMatch(await home('leila-haddad'), /emergency key/)
    s.it.down = true
    assert.deepEqual(await keyNews(s.address), [{ says: 'Nobody can see now whether the emergency key was used: by-hand does not answer.' }])
  })
  test('an alarm for Security names nobody in public, and on the page it says which program, where, since when and what to do', async t => {
    const s = await outside(t), alarm = (to: string, says: string) => ({ state: 'firing', activeAt: '2026-12-25T03:10:00Z', labels: { alertname: 'BlockedImageRuns', alarm: 'blocked-image-runs', tier: 'critical', cluster: 'production', component: 'payouts-api', ...(to ? { to } : {}) }, annotations: { says } })
    s.it.alarms = [alarm('security', 'payouts-api still runs an image that Security blocked: sha256:aaaa.'), { ...alarm('security', 'not yet'), state: 'pending' }, alarm('', 'calls fail')]
    await s.minutes(3)
    const issue = s.issues().find(i => i.title === 'Alarm: something for Security')
    assert.doesNotMatch(issue.body, /payouts|sha256/)
    const p = await begin(t, played()), home = async (name: string): Promise<string> => (await (await p.visitor(name)).ask('GET', '/')).text
    p.approval.settings.metrics = s.metrics; p.approval.settings.site = 'https://handbook'
    const page = await home('amara-mensah')
    assert.match(page, /<p class="state no">payouts-api still runs an image that Security blocked: sha256:aaaa\. Cluster: production\. Since 03:10 UTC on 25 December\. <a href="https:\/\/handbook\/alarms\/blocked-image-runs\/">What to do now<\/a><\/p>/)
    assert.doesNotMatch(page, /not yet|calls fail/)
    assert.doesNotMatch(await home('leila-haddad'), /payouts-api/)
    s.it.down = true
    assert.match(await home('amara-mensah'), /Nobody can see now which alarms ring for Security: the figures do not answer\./)
  })
})
