// An app has one name, and its repository another one. Both lead to the same page, and what we have written down stands under the name of the app.
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, test } from 'node:test'
import { appNamed, oursAmong } from '../company.ts'
import { Keep, kept } from '../keep.ts'
import { Visit } from '../rehearse.ts'
import { cameThrough } from '../world.ts'
import { ADDRESS, PAVE, begin, played } from './begin.ts'
import { REPOSITORIES, company } from './people.ts'

const HOME = 'product-api-refunds'
type S = Awaited<ReturnType<typeof begin>>
const inOrg = (s: S, lines: string): void => { s.github.push('company-org', 'main', 'an-owner', { 'repositories.yaml': lines }); s.approval.around.forget() }
/** Time goes on: what we have asked GitHub a minute ago is asked again. */
const later = (t: any, seconds: number): void => { const now = Date.now.bind(Date), more = seconds * 1000; t.mock.method(Date, 'now', () => now() + more) }
/** What the check says at GitHub. */
const check = (s: S, repository: string, head: string): string => { const c = s.github.check(repository, head); return `${c.conclusion ?? c.status}: ${c.output.title}` }
const yes = async (s: S, who: string, request: string): Promise<string> => (await s.visitor(who)).yes(request, s.key(who))
const READ = 'neutral: Rehearsal: Leila wrote it, Sofia read it.', WAITS = /^in_progress: Leila wrote it\. Sofia, Yuki, Owen, Marta, Ravi or Chloe can read it\.$/

describe('An address with the name of an app leads on to its repository', () => {
  test('a pull request and a commit do, and nothing else', async t => {
    const s = await begin(t, played()); s.change('an-owner'); await s.approval.round()
    const sofia = await s.visitor('sofia-marques'), to = async (path: string): Promise<[number, string | undefined]> => { const { status, headers } = await sofia.ask('GET', path); return [status, headers.location] }, commit = s.github.repos.get(HOME)!.branches.main!
    for (const rest of ['1', '999', commit]) assert.deepEqual(await to(`/requests/refunds/${rest}`), [303, `/requests/${HOME}/${rest}`])
    assert.deepEqual([(await to(`/requests/${HOME}/1`))[0], (await to(`/requests/${HOME}/999`))[0], (await to('/requests/platform-deployments/999'))[0]], [200, 404, 404])
    for (const path of ['refunds', 'refunds/1/yes', 'refunds/1%0d%0aset-cookie:x', '/evil.example/1', 'no-name-of-ours/1', 'product-web-refunds/1', 'app-api-refunds/1']) assert.notEqual((await to(`/requests/${path}`))[0], 303, path)
    assert.match((await sofia.page('refunds/1')).text, new RegExp(`Read a change in ${HOME}`))
  })
  test('somebody who is not signed in signs in first', async t => {
    const s = await begin(t, played()), { status, headers } = await new Visit(ADDRESS, s.at).ask('GET', '/requests/refunds/1')
    assert.deepEqual([status, headers.location], [303, '/sign-in?to=%2Frequests%2Frefunds%2F1'])
  })
})

describe('A new app: its line comes into company-org, and its repository about a minute later', () => {
  const NEW = 'product-api-loyalty', LINES = `${REPOSITORIES}${NEW}: checkout\n`
  test('in between, the page of a change there looks again by itself, and nobody waits for something that will never come', async t => {
    const s = await begin(t, played()), sofia = await s.visitor('sofia-marques'), at = `/requests/${NEW}/1`
    await s.approval.round()
    assert.match((await sofia.ask('GET', at)).text, /No open request has this name/, 'no line, no app')
    inOrg(s, LINES)
    const { status, text } = await sofia.ask('GET', at)
    assert.deepEqual([status, /<h1>(.*?)<\/h1>\n<p>(.*?)<\/p>/.exec(text)!.slice(1)], [404, ['Not here yet', `We can&#39;t find the repository ${NEW} right now. That of a new app is there after about a minute. This page looks again by itself.`]])
    for (const name of [`${HOME}/999`, 'product-web-loyalty/1', 'product-web-refunds/1', 'app-api-refunds/1']) assert.match((await sofia.ask('GET', `/requests/${name}`)).text, /<p>No open request has this name/, name)
    s.github.repo(NEW); s.change('an-owner', 'one', undefined, NEW); later(t, 61)
    assert.equal((await sofia.ask('GET', /content="5;url=([^"]+)"/.exec(text)![1]!)).status, 200)
  })
  test('its repository makes us read company-org anew at once', async t => {
    const s = await begin(t, played()); await s.approval.round()
    later(t, 55); await s.approval.around.now()                                              // company-org is read here, and once more after half a minute
    s.github.push('company-org', 'main', 'an-owner', { 'repositories.yaml': LINES }); s.github.repo(NEW)
    const { head } = s.change('an-owner', 'one', undefined, NEW)
    later(t, 6); await s.approval.round()                                                    // GitHub is asked for its names again, and company-org would be 6 seconds old
    assert.match(check(s, NEW, head), WAITS)
  })
})

test('A team gets another name, and its wiki with it: in the minute before we hear that, the page of a change there looks again by itself', async t => {
  const s = await begin(t, played()), [OLD, NEW] = ['team-checkout', 'team-tills'] as const
  s.github.repo(OLD); s.github.green(OLD, s.github.push(OLD, 'pave/R-7', PAVE, { 'Home.md': 'two\n' }), 'repository'); s.github.pull(OLD, 'pave/R-7', PAVE)
  const sofia = await s.visitor('sofia-marques'), at = `/requests/${OLD}/1`
  await s.approval.desk.repositories(); s.github.rename(OLD, NEW)                            // GitHub has just told us its names, and we have no token for this one yet
  const { status, text } = await sofia.ask('GET', at)
  assert.deepEqual([status, /<h1>(.*?)<\/h1>\n<p>(.*?)<\/p>/.exec(text)!.slice(1), /content="5;url=([^"]+)"/.exec(text)?.[1]], [404, ['Not here yet', 'GitHub does not know one of our repositories by its name right now. That happens for about a minute while it gets another name. This page looks again by itself.'], `${at}?looked=1`])
  later(t, 61)
  assert.match((await sofia.ask('GET', at)).text, /<p>No open request has this name/)
  assert.equal((await sofia.ask('GET', `/requests/${NEW}/1`)).status, 200)
})

describe('A repository that only has the name of an app is none of ours', () => {
  test('what GitHub lists, and what we make of it', () => {
    const lists = company(), ours = ['company-org', HOME, 'team-checkout', 'product-api-loyalty', 'no-name-of-ours']
    assert.deepEqual(oursAmong(lists, ours), ours, 'also one that company-org does not say yet')
    assert.deepEqual(oursAmong(lists, [HOME, 'refunds', 'product-web-refunds', 'payments', 'product-web-payments', 'company-org']), [HOME, 'company-org'], 'called like the app, another type, and both while its real one is not there')
    assert.deepEqual(oursAmong(lists, ['product-web-loyalty', 'company-org', 'loyalty', 'no-name-of-ours']), ['company-org', 'no-name-of-ours'], 'two strange ones that would stand in our memory under one name')
    for (const name of ['refunds', HOME]) assert.deepEqual(appNamed(lists, name), { app: 'refunds', repository: HOME, team: 'checkout' }, name)
    for (const name of ['product-web-refunds', 'app-api-refunds', 'product-api-loyalty', 'loyalty', 'company-org']) assert.equal(appNamed(lists, name), undefined, name)
  })
  test('it gets no check of ours, and no yes that somebody gave to the real one', async t => {
    const s = await begin(t, played()), one = s.change('an-owner', 'one')
    await s.approval.round(); await yes(s, 'sofia-marques', `${HOME}/1`)
    for (const name of ['refunds', 'product-web-refunds']) {
      s.github.repo(name)
      const evil = s.change('an-owner', 'one', { 'src/server.ts': 'evil\n' }, name)
      later(t, 61); await s.approval.round(); await s.approval.round(true)
      assert.equal(s.github.check(name, evil.head), undefined, name)
      assert.deepEqual([...s.approval.desk.open.values()].map(o => [o.request.id, o.request.head]), [[`${HOME}/1`, one.head]], name)
      assert.equal((await (await s.visitor('yuki-tanaka')).page(`${name}/1`)).id, name === 'refunds' ? `${HOME}/1` : '', name)
    }
  })
})

test('Two lines for one app: the last list without a mistake counts, and whoever takes one line out again gets through', async t => {
  // Two changes of company-org, each of them right alone, and merged in the same moment.
  const s = await begin(t, played()), [one, two] = ['product-api-loyalty: merchants\n', 'product-web-loyalty: checkout\n'], work = s.change('an-owner')
  inOrg(s, REPOSITORIES + one); await s.approval.round()
  inOrg(s, REPOSITORIES + one + two); await s.approval.round()
  const { company, unreadable } = await s.approval.around.now()
  assert.deepEqual([unreadable, company.apps.get('loyalty')?.repository, company.apps.get('refunds')?.repository], [[{ repository: 'company-org', path: 'repositories.yaml' }], 'product-api-loyalty', HOME])
  await yes(s, 'sofia-marques', `${HOME}/${work.number}`); assert.equal(check(s, HOME, work.head), READ, 'everything else goes on')
  s.approval.keep.setFact('first key', 'today')
  const said = async (branch: string, lines: string): Promise<string> => {
    const head = s.github.push('company-org', branch, 'an-owner', { 'repositories.yaml': lines }); s.github.green('company-org', head, 'repository'); s.github.pull('company-org', branch, 'an-owner'); await s.approval.round()
    return check(s, 'company-org', head)
  }
  for (const [branch, line] of [['mend', one], ['mend-the-other-way', two]] as const) assert.equal(await said(branch, REPOSITORIES + line), 'in_progress: an-owner wrote it. an-owner can say yes.')
  for (const [branch, line] of [['evil', 'product-job-loyalty: merchants\n'], ['gone', '']] as const) assert.match(await said(branch, REPOSITORIES + line), /^in_progress: The line of product-api-loyalty has to stay, also when the app has ended\. /)
})

describe('What stands in the memory of this machine', () => {
  test('an app stands there under its one name, and everything else as it is', () => {
    for (const [name, wanted] of [[HOME, 'refunds'], ['refunds', 'refunds'], [`${HOME}/12`, 'refunds/12'], [`product-web-merchant-app/${'a'.repeat(40)}`, `merchant-app/${'a'.repeat(40)}`], ...['company-org/3', 'platform-deployments/12', 'team-checkout/1', 'R-1077', 'app-api-refunds/1'].map(same => [same, same] as const)] as const) { assert.equal(kept(name), wanted); assert.equal(kept(kept(name)), wanted, 'twice is the same as once') }
  })
  test('what stands there under the name of an app counts for its repository, and beginning again changes no line', async t => {
    const folder = await mkdtemp(join(tmpdir(), 'names-')), file = join(folder, 'approval.db'); t.after(() => rm(folder, { recursive: true }))
    new Keep(file).db.close()
    const db = new DatabaseSync(file), at = '2026-12-25T09:00:00.000Z'
    db.prepare('INSERT INTO answers VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)').run('refunds/12', 'd1', 'h1', 'sofia-marques', 1, 'yes', '', 'Read a change in refunds', '{}', at)
    db.prepare('INSERT INTO let_in VALUES (?, ?, ?, ?, ?)').run('refunds', 12, 'h1', 'Leila wrote it, Sofia read it.', at)
    db.prepare('INSERT INTO checks VALUES (?, ?, ?, ?)').run('refunds', 'h1', 5, '{"conclusion":"success"}')
    db.prepare('INSERT INTO facts VALUES (?, ?, ?)').run('agreed refunds c1', 'Sofia read it.', at)
    const all = (): unknown[] => ['answers', 'let_in', 'checks', 'facts'].map(table => db.prepare(`SELECT * FROM ${table}`).all()), before = all()
    for (let begun = 0; begun < 3; begun++) {
      const keep = new Keep(file)
      for (const name of ['refunds', HOME]) {
        assert.deepEqual(keep.answers(`${name}/12`, 'd1').map(a => [a.account, a.answer, a.standIn]), [['sofia-marques', 'yes', true]], name)
        assert.deepEqual([keep.answers(`${name}/12`, 'd2').length, keep.earlier(`${name}/12`, 'd2').length, keep.earlier(`${name}/12`, 'd1').length], [0, 1, 0], name)
        assert.deepEqual([keep.wasLetIn(name, 12, 'h1')?.title, keep.check(name, 'h1')?.id, keep.wasLetIn(name, 13, 'h1')], ['Leila wrote it, Sofia read it.', 5, undefined], name)
      }
      assert.equal(keep.takeBack('sofia-marques', 'a try'), 0, 'a yes that let something in is not asked again')
      assert.deepEqual(all(), before, 'nothing is written anew')
      keep.db.close()
    }
    const keep = new Keep(file); keep.stop(HOME, 12, 'h1'); assert.equal(keep.wasLetIn('refunds', 12, 'h1'), undefined); keep.db.close(); db.close()
  })
  test('what was let in and what somebody read afterwards count on, also when GitHub shows our check no more', async t => {
    const s = await begin(t, played()), { keep } = s.approval, came = (commit: string) => cameThrough(s.approval.github, keep, 6385411, HOME, commit)
    s.change('an-owner', 'one'); await s.approval.round(); await yes(s, 'sofia-marques', `${HOME}/1`)
    const merged = s.github.merge(HOME, 1), past = s.github.push(HOME, 'main', 'an-owner', { 'src/server.ts': 'nobody read this\n' })
    await yes(s, 'sofia-marques', `${HOME}/${past}`)
    assert.deepEqual([keep.db.prepare('SELECT request FROM answers').all().map(a => a.request), keep.db.prepare('SELECT repository FROM let_in').all().map(l => l.repository)], [['refunds/1', `refunds/${past}`], ['refunds']])
    s.github.repos.get(HOME)!.checks.length = 0
    assert.equal(await came(merged), 'Rehearsal: Leila wrote it, Sofia read it.')
    assert.match((await came(past))!, /Sofia read it/)
    assert.equal(await came(s.github.push(HOME, 'main', 'an-owner', { 'src/server.ts': 'and nobody read this\n' })), undefined)
  })
  test('a text counts for its own commit and its own number only', async t => {
    const s = await begin(t, played()), one = s.change('an-owner', 'one'), two = s.change('an-owner', 'two', { 'src/server.ts': 'three\n' }), sofia = await s.visitor('sofia-marques')
    await s.approval.round()
    const open = await sofia.page(`${HOME}/${one.number}`)
    s.github.green(HOME, s.github.push(HOME, 'one', 'an-owner', { 'src/server.ts': 'something else\n' }), 'app')
    await s.approval.round()
    for (const id of [open.id, `${HOME}/${two.number}`]) assert.deepEqual(JSON.parse((await sofia.ask('POST', `/requests/${id}/ask`, { digest: open.digest })).text), { say: 'This has changed since you opened it. Look again.' }, id)
  })
})
