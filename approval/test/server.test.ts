import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Visit } from '../rehearse.ts'
import type { Account } from '../requests.ts'
import { cameThrough } from '../world.ts'
import { StandInKey } from '../stand-in-key.ts'
import { ADDRESS, IMAGE, PAVE, SEED, begin, cell, played, withKeys } from './begin.ts'
import { BUILD, FIRST_HOME, ci, type FakeGitHub } from './fake-github.ts'
import { account, files, older, teamText, workFiles } from './people.ts'

describe('Every yes is given on our own page with the second factor', () => {
  test('a rehearsal from the pull request to the check', async t => {
    const s = await begin(t, played()), { number, head } = s.change('an-owner')
    await s.approval.round()
    assert.equal(s.github.check('product-api-refunds', head).status, 'in_progress')
    assert.equal(s.github.check('product-api-refunds', head).output.title, 'Leila wrote it. Sofia, Yuki, Owen, Marta, Ravi or Chloe can read it.')
    assert.equal(s.github.check('product-api-refunds', head).details_url, `${ADDRESS}/requests/product-api-refunds/${number}`)
    const sofia = await s.visitor('sofia-marques')
    assert.match((await sofia.page(`product-api-refunds/${number}`)).text, /You are asked\. Your passkey signs the lines above/)
    assert.equal(await sofia.yes(`product-api-refunds/${number}`, s.key('sofia-marques')), 'Yes. Now it can be merged on GitHub. Nobody does that by itself.')
    assert.deepEqual([s.github.check('product-api-refunds', head).conclusion, s.github.check('product-api-refunds', head).output.title], ['neutral', 'Rehearsal: Leila wrote it, Sofia read it.'])
  })
  test('An agent clicks for its person', async t => {
    const s = await begin(t, played()), { number, head } = s.change('an-owner'), id = `product-api-refunds/${number}`
    s.github.repos.get('product-api-refunds')!.events[number] = [{ event: 'reviewed', state: 'approved', user: { login: 'yuki-tanaka' } }]     // "Approve" at GitHub
    await s.approval.round()
    const yuki = await s.visitor('yuki-tanaka'), { digest } = await yuki.page(id)                                                  // and with Yuki's sign-in here, but without Yuki
    const question = JSON.parse((await yuki.ask('POST', `/requests/${id}/ask`, { digest })).text), untouched = s.key('yuki-tanaka').answer(question, { checked: false })
    for (const answer of [{}, untouched]) assert.notEqual((await yuki.ask('POST', `/requests/${id}/yes`, answer)).status, 200)
    await s.approval.round()
    assert.equal(s.github.check('product-api-refunds', head).status, 'in_progress')
  })
  test('A trick in a test copy', async t => {
    const s = await begin(t, played()), { number, head } = s.change('an-owner'), id = `product-api-refunds/${number}`
    await s.approval.round()
    const sofia = await s.visitor('sofia-marques')
    for (const copy of ['http://pr-7.refunds.development.pavedroads.localhost:7080', 'http://approve.pavedroads.localhost.refunds.example:7080']) await assert.rejects(sofia.yes(id, new StandInKey(SEED, 'sofia-marques', copy)), /did not fit/)
    await s.approval.round()
    assert.equal(s.github.check('product-api-refunds', head).status, 'in_progress')
  })
  test("Somebody else's key", async t => {
    const s = await begin(t, played()), { number, head } = s.change('an-owner')
    await s.approval.round()
    await assert.rejects((await s.visitor('sofia-marques')).yes(`product-api-refunds/${number}`, s.key('sofia-marques', 'another seed')), /does not count here/)
    await assert.rejects((await s.visitor('owen-price')).yes(`product-api-refunds/${number}`, s.key('sofia-marques')), /does not count here/)
    assert.equal(s.github.check('product-api-refunds', head).status, 'in_progress')
  })
  test('somebody who wrote it hears why not', async t => {
    const s = await begin(t, played()), { number } = s.change('an-owner')
    await s.approval.round()
    const leila = await s.visitor('leila-haddad')
    assert.match((await leila.page(`product-api-refunds/${number}`)).text, /No\. You wrote it\. Sofia, Yuki, Owen, Marta, Ravi or Chloe can read it\./)
    await assert.rejects(leila.yes(`product-api-refunds/${number}`, s.key('leila-haddad')), /No\. You wrote it\./)
  })
})

describe('The first yes of an owner', () => {
  const where = (names: string, why = 'one after the other'): string => `# ${why}\nmain: everywhere\napproval: {everywhereBut: [${names}]}\n`, plainly = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const begun = async (t: any, after: string) => {
    const s = await begin(t, { 'teams/security.yaml': teamText('security', m => m.replace('amara-mensah: security', 'amara-mensah: {role: security, playedBy: an-owner}')) })
    s.github.push('company-org', 'main', 'an-owner', { 'settings/rules/where.yaml': where('company-org, company-specs') })
    const head = s.github.push('company-org', 'a-line', 'an-owner', { 'settings/rules/where.yaml': after }), number = s.github.pull('company-org', 'a-line', 'an-owner', { title: 'Ask for approval <b>in</b> company-specs' })
    s.github.green('company-org', head, 'repository')
    return { ...s, id: `company-org/${number}`, head }
  }
  test('they find it in the list, read what it sets, and hear that nobody merges it for them', async t => {
    const s = await begun(t, where('company-org')), me = await s.visitor('an-owner')
    assert.match(plainly((await me.ask('GET', '/keys')).text), /You have none here yet\. The one that you sign in with is another one, and says yes to nothing\./)
    await withKeys(s, 'an-owner'); await s.approval.round()
    assert.match((await me.ask('GET', '/')).text, new RegExp(`<a href="/requests/${s.id}">Read a change in company-org</a><q>Ask for approval &#60;b&#62;in&#60;/b&#62; company-specs</q><span>${s.id}\\. an-owner wrote it\\. an-owner can say yes\\.</span>`))
    const before = (await me.page(s.id)).text
    assert.match(before, /<ul class="changes"><li>settings\/rules\/where\.yaml: approval everywhereBut: \[company-org, company-specs\] → \[company-org\]<\/li><\/ul>/)
    assert.doesNotMatch(before, /Merge it on GitHub/)
    assert.equal(await me.yes(s.id, s.key('an-owner')), 'Yes. Now it can be merged on GitHub. Nobody does that by itself.')
    assert.match(plainly((await me.page(s.id)).text), /May be merged\. an-owner wrote it, an-owner said yes\. No second person\..* Nobody merges it by itself\. Merge it on GitHub/)
    assert.deepEqual([s.github.check('company-org', s.head).conclusion, s.github.check('company-org', s.head).output.title], ['neutral', 'an-owner wrote it, an-owner said yes. No second person.'])
  })
  test('of a long list the page says what goes and what comes', async t => {
    const s = await begun(t, where('company-org')), me = await s.visitor('an-owner'), many = 'company-org, platform-agents, platform-cli, platform-clusters, security-guardrails'
    s.github.push('company-org', 'main', 'an-owner', { 'settings/rules/where.yaml': where(`${many}, company-specs`) })
    const lines = async (branch: string, names: string): Promise<string> => { s.github.green('company-org', s.github.push('company-org', branch, 'an-owner', { 'settings/rules/where.yaml': where(names) }), 'repository'); return /<ul class="changes">(.*?)<\/ul>/.exec((await me.page(`company-org/${s.github.pull('company-org', branch, 'an-owner')}`)).text)![1]! }
    assert.equal(await lines('one-less', many), '<li>settings/rules/where.yaml: approval everywhereBut: company-specs → gone, 5 others stay</li>')
    assert.equal(await lines('one-more', `${many}, security-scanning, company-specs`), '<li>settings/rules/where.yaml: approval everywhereBut: none → security-scanning, 6 others stay</li>')
  })
  test('a file in which only a comment is another one is named too', async t => {
    const s = await begun(t, where('company-org, company-specs', 'another reason')), me = await s.visitor('an-owner')
    assert.match((await me.page(s.id)).text, /<ul class="changes"><li>settings\/rules\/where\.yaml \(\d+ lines? in, \d+ out\)<\/li><\/ul>/)
  })
  test('they say no, think again, and their yes counts without a new commit', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner'); await s.approval.round()
    const me = await s.visitor('an-owner')
    await me.no(s.id, 'Not before I have slept')
    assert.deepEqual([s.github.check('company-org', s.head).conclusion, s.github.check('company-org', s.head).output.title], ['failure', 'an-owner said no: Not before I have slept'])
    assert.match((await me.page(s.id)).text, /id="yes">Say yes</)
    await me.yes(s.id, s.key('an-owner'))
    assert.equal(s.github.check('company-org', s.head).conclusion, 'neutral')
  })
  test('a merge a moment ago counts at once, while GitHub does not know yet where the commit comes from. A push in the same minute does not', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const me = await s.visitor('an-owner'), past = (): unknown => JSON.parse(s.approval.keep.fact('came past us')!), believed = (): unknown => s.approval.keep.fact('believed company-org'), look = async (): Promise<void> => { s.approval.around.forget(); await s.approval.round() }
    await me.yes(s.id, s.key('an-owner'))
    s.github.late = true
    const merged = s.github.merge('company-org', Number(s.id.split('/')[1]))
    await look()
    assert.deepEqual([past(), believed()], [[], merged])
    const pushed = s.github.push('company-org', 'main', 'an-owner', { 'accounts.yaml': 'an-owner: 11\nevil: 66\n' })
    await look()
    assert.deepEqual([past(), believed()], [[{ repository: 'company-org', commit: pushed }], merged])
  })
  test('a merge without a yes is one that came past us, also in the minute in which GitHub does not know it. The page still says who wrote it', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    s.github.late = true
    const commit = s.github.merge('company-org', Number(s.id.split('/')[1])), me = await s.visitor('an-owner')
    s.approval.around.forget(); await s.approval.round()
    assert.deepEqual(JSON.parse(s.approval.keep.fact('came past us')!), [{ repository: 'company-org', commit }])
    assert.match(plainly((await me.page(`company-org/${commit}`)).text), /an-owner wrote it/)
  })
  test('it finds the merge among many closed ones: many are newer, others changed later, and one was closed without a merge', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const me = await s.visitor('an-owner'), number = Number(s.id.split('/')[1]), repo = s.github.repos.get('company-org')!, in_ = (seconds: number): string => new Date(Date.now() + seconds * 1000).toISOString()
    const others = (many: number, more: object, base = 'main'): void => { for (let i = 0; i < many; i++) repo.pulls.push({ ...structuredClone(repo.pulls[number - 1]), number: repo.pulls.length + 1, head: { ref: `other-${repo.pulls.length}`, sha: s.head, repo: null }, base: { ...repo.pulls[number - 1].base, ref: base }, ...more }) }
    await me.yes(s.id, s.key('an-owner'))
    others(60, { state: 'closed', merged_at: in_(-900), updated_at: in_(-900), merge_commit_sha: 'a'.repeat(40) })          // newer numbers, closed long before
    others(20, { state: 'closed', merged_at: in_(-900), updated_at: in_(60), merge_commit_sha: 'b'.repeat(40) })          // somebody wrote something there afterwards
    others(30, { state: 'closed', merged_at: in_(-900), updated_at: in_(60), merge_commit_sha: 'c'.repeat(40) }, 'another-branch')
    others(30, { updated_at: in_(60) })
    s.github.late = true
    const merged = s.github.merge('company-org', number)
    s.approval.around.forget(); await s.approval.round()
    assert.deepEqual([JSON.parse(s.approval.keep.fact('came past us')!), s.approval.keep.fact('believed company-org')], [[], merged])
    const pushed = s.github.push('company-org', 'main', 'an-owner', { 'README.md': 'two\n' })
    // Two that had their yes, and neither brought this commit to main: one was closed, and one went into another branch before somebody pushed it here.
    const head = { ref: 'elsewhere', sha: s.github.push('company-org', 'elsewhere', 'an-owner', { 'README.md': 'two\n' }), repo: null }
    repo.checks.push({ head_sha: head.sha, name: 'approval', app: { id: 6385411 }, status: 'completed', conclusion: 'success', output: { title: 'It was let in here' } })
    others(1, { state: 'closed', merged_at: null, updated_at: in_(90), merge_commit_sha: pushed, head })
    others(1, { state: 'closed', merged_at: in_(0), updated_at: in_(90), merge_commit_sha: pushed, head }, 'another-branch')
    for (const late of [true, false]) {
      s.github.late = late; s.approval.around.forget(); await s.approval.round()
      assert.deepEqual(JSON.parse(s.approval.keep.fact('came past us')!), [{ repository: 'company-org', commit: pushed }])
    }
    others(1, { state: 'closed', merged_at: in_(0), updated_at: in_(90), merge_commit_sha: pushed, head })
    s.approval.around.forget(); await s.approval.round()
    assert.deepEqual(JSON.parse(s.approval.keep.fact('came past us')!), [], 'the same one, merged into main')
  })
  test('GitHub gives no list of the closed ones: for two minutes nobody can say anything new, and then what came past us is told all the same', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const past = (): unknown => JSON.parse(s.approval.keep.fact('came past us')!), look = async (): Promise<void> => { s.approval.around.again(); await s.approval.round() }, lists = (): number => s.github.asked.filter(q => /company-org\/pulls\?state=closed/.test(q)).length
    s.github.broken = /\/pulls\?state=closed/
    const pushed = s.github.push('company-org', 'main', 'an-owner', { 'accounts.yaml': 'an-owner: 11\nevil: 66\n' })
    await look()
    assert.deepEqual([past(), (await s.approval.around.now()).company.accounts.has('evil')], [[], false])
    const now = Date.now.bind(Date), later = t.mock.method(Date, 'now', () => now() + 110_000)
    await look()
    assert.deepEqual(past(), [], 'the two minutes are not over')
    later.mock.mockImplementation(() => now() + 125_000)
    const before = lists(); await look()
    assert.deepEqual([past(), (await s.approval.around.now()).company.accounts.has('evil'), lists() - before], [[{ repository: 'company-org', commit: pushed }], false, 0])
  })
  test('something came past us in platform-deployments, and GitHub falls silent about it: nobody says that it is over, also after a new start', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const past = (): unknown => JSON.parse(s.approval.keep.fact('came past us')!), first = s.github.push('platform-deployments', 'main', 'an-owner', { 'apps/refunds/production.yaml': cell('production') })
    s.approval.around.again(); await s.approval.round()
    assert.deepEqual(past(), [{ repository: 'platform-deployments', commit: first }])
    for (const quiet of [/platform-deployments\/commits\/main$/, /platform-deployments\/compare/, /platform-deployments\/commits\/[0-9a-f]+\/pulls/]) for (const again of [() => s.approval.around.again(), () => s.approval.around.forget()]) {
      s.github.broken = quiet; again(); await s.approval.round()
      assert.deepEqual(past(), [{ repository: 'platform-deployments', commit: first }], String(quiet))
    }
    // A yes to it ends it all the same, and what comes after it is a new one.
    const me = await s.visitor('an-owner'); s.github.broken = /platform-deployments\/commits\/main$/
    assert.equal(await me.yes(`platform-deployments/${first}`, s.key('an-owner')), 'Yes. It goes on now, and you can close this page.')
    for (const again of [() => s.approval.around.again(), () => s.approval.around.forget()]) { again(); await s.approval.round(); assert.deepEqual(past(), []) }
    s.github.broken = undefined
    const pushed = s.github.push('platform-deployments', 'main', 'an-owner', { 'README.md': 'three\n' })
    const other = s.github.push('company-org', 'main', 'an-owner', { 'README.md': 'two\n' }), both = [{ repository: 'company-org', commit: other }, { repository: 'platform-deployments', commit: pushed }]
    for (const quiet of [undefined, /platform-deployments\/compare/, /platform-deployments\/compare/]) { s.github.broken = quiet; s.approval.around.forget(); await s.approval.round(); assert.deepEqual(past(), both, 'each of them once') }
    s.github.broken = undefined
    await me.yes(`platform-deployments/${pushed}`, s.key('an-owner')); await me.yes(`company-org/${other}`, s.key('an-owner'))
    s.approval.around.forget(); await s.approval.round()
    assert.deepEqual(past(), [])
  })
  test('GitHub names an older main for a moment: nobody is called, and the newer files count. After a minute somebody has moved it back', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const past = (): unknown => JSON.parse(s.approval.keep.fact('came past us')!), look = async (): Promise<void> => { s.approval.around.forget(); await s.approval.round() }, before = s.github.repos.get('company-org')!.branches.main!
    await (await s.visitor('an-owner')).yes(s.id, s.key('an-owner'))
    let come = (): void => {}
    s.github.held = { question: /company-org\/commits\/main$/, until: new Promise<void>(done => { come = done }) }
    s.approval.around.forget(); const slow = s.approval.around.now()                       // it asks before the merge, and hears the answer after it
    while (s.github.held) await new Promise(done => setTimeout(done, 5))
    const merged = s.github.merge('company-org', Number(s.id.split('/')[1]))
    await look(); come()
    assert.deepEqual([(await slow).strangers, past(), s.approval.keep.fact('believed company-org')], [[], [], merged])
    s.github.older.set('company-org', before)
    await look()
    assert.deepEqual([past(), s.approval.keep.fact('believed company-org')], [[], merged])
    const now = Date.now.bind(Date), later = t.mock.method(Date, 'now', () => now() + 55_000)
    await look()
    assert.deepEqual(past(), [], 'the minute is not over')
    later.mock.mockImplementation(() => now() + 61_000)
    await look()
    assert.deepEqual([past(), s.approval.keep.fact('believed company-org')], [[{ repository: 'company-org', commit: before, moved: merged }], merged])
    s.github.older.clear(); await look()
    assert.deepEqual(past(), [])
    s.github.older.set('company-org', before); await look()
    assert.deepEqual(past(), [], 'the next late answer has a minute of its own')
    s.github.older.clear(); const pushed = s.github.push('company-org', 'main', 'an-owner', { 'README.md': 'two\n' }); await look()
    assert.deepEqual(past(), [{ repository: 'company-org', commit: pushed }])
    later.mock.mockImplementation(() => now() + 125_000); s.github.older.set('company-org', before); await look()
    assert.deepEqual(past(), [], 'also when something came past us in between')
    later.mock.restore()
  })
  test('the first answer knows the merge: then nobody needs the list of the closed ones', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    await (await s.visitor('an-owner')).yes(s.id, s.key('an-owner')); s.github.broken = /\/pulls\?state=closed/
    const merged = s.github.merge('company-org', Number(s.id.split('/')[1]))
    s.approval.around.forget(); await s.approval.round()
    assert.deepEqual([JSON.parse(s.approval.keep.fact('came past us')!), s.approval.keep.fact('believed company-org')], [[], merged])
  })
  for (const repository of ['company-org', 'platform-deployments']) test(`main of ${repository} has nothing in common any more with the one that we knew: after a minute it is named, and what we knew still counts`, async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const past = (): unknown => JSON.parse(s.approval.keep.fact('came past us')!), look = async (): Promise<void> => { s.approval.around.again(); await s.approval.round() }, repo = s.github.repos.get(repository)!, had = s.approval.keep.fact(`believed ${repository}`), another = 'e'.repeat(40)
    repo.commits.set(another, { sha: another, tree: { ...repo.commits.get(repo.branches.main!)!.tree, 'accounts.yaml': 'an-owner: 11\nevil: 66\n' }, date: new Date().toISOString() }); repo.branches.main = another
    await look()
    assert.deepEqual(past(), [])
    const now = Date.now.bind(Date); t.mock.method(Date, 'now', () => now() + 61_000)
    await look()
    assert.deepEqual([past(), s.approval.keep.fact(`believed ${repository}`), (await s.approval.around.now()).company.accounts.has('evil')], [[{ repository, commit: another, moved: had }], had, false])
  })
  for (const repository of ['company-org', 'security-guardrails', 'platform-deployments']) test(`somebody moves main of ${repository} by force: nobody is asked for a yes, because the newest commit does not show the rest, and it is over when main is back`, async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round(); t.mock.method(console, 'error', () => {})
    const past = (): unknown => JSON.parse(s.approval.keep.fact('came past us')!), look = async (): Promise<void> => { s.approval.around.again(); await s.approval.round() }, repo = s.github.repos.get(repository)!, first = repo.branches.main!
    const good = s.github.push(repository, 'main', 'an-owner', { 'one.md': 'one\n' }); s.approval.keep.setFact(`agreed ${repository} ${good}`, 'read'); await look()
    assert.deepEqual([past(), s.approval.keep.fact(`believed ${repository}`)], [[], good])
    repo.branches.main = first; s.github.push(repository, 'main', 'an-owner', { 'accounts.yaml': 'an-owner: 11\nevil: 66\n' })
    const other = s.github.push(repository, 'main', 'an-owner', { 'two.md': 'two\n' }), me = await s.visitor('an-owner'); await look()
    assert.deepEqual([past(), s.approval.keep.fact(`believed ${repository}`)], [[{ repository, commit: other, moved: good }], good])
    const home = (await me.ask('GET', '/')).text, page = await me.page(`${repository}/${other}`)
    assert.match(plainly(home), new RegExp(`Somebody moved main of ${repository} away from ${good.slice(0, 12)}, the last commit that came through here\\. .* No yes helps here\\. It is over when main is back there\\. What to do now`))
    assert.doesNotMatch(home, new RegExp(`/requests/${repository}/${other}`), 'no page to say yes on')
    assert.deepEqual([page.status, /id="yes"/.test(page.text)], [404, false])
    assert.match(plainly(page.text), new RegExp(`Somebody moved main main of ${repository} no longer follows ${good}`))
    const { status, text } = await me.ask('POST', `/requests/${repository}/${other}/ask`, { digest: 'a'.repeat(64) })
    assert.equal(status, 404); assert.match(text, /no yes helps here/)
    repo.branches.main = good; await look()
    assert.deepEqual([past(), (await s.approval.around.now()).company.accounts.has('evil')], [[], false])
  })
  for (const [silent, quiet] of [['all of GitHub', undefined], ['only its answer about the commit', /\/commits\/[0-9a-f]{40}$/], ['only who sent it', /\/activity/], ['only what lies between two commits', /\/compare\//]] as const) test(`GitHub falls silent in the second of a yes to a commit on main (${silent}): the yes is kept, and the next round does the rest`, async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round(); t.mock.method(console, 'error', () => {})
    const { keep } = s.approval, past = (): unknown => JSON.parse(keep.fact('came past us')!), look = async (quick = false): Promise<void> => { s.approval.around.again(); await s.approval.round(quick) }, counts = async (): Promise<boolean> => (await s.approval.around.now()).company.accounts.has('new-one')
    const commit = s.github.push('company-org', 'main', 'an-owner', { 'accounts.yaml': 'an-owner: 11\nnew-one: 77\n' }), id = `company-org/${commit}`, me = await s.visitor('an-owner'), answered = keep.answered.bind(keep)
    s.github.asked.length = 0; await look(); await look()
    assert.deepEqual([past(), s.github.asked.some(q => q.includes(`/commits/${commit}?`) || q.endsWith(`/commits/${commit}`))], [[{ repository: 'company-org', commit }], false], 'without a yes no round lets it in, or even asks about it')
    keep.answered = (...all) => { answered(...all); if (quiet) s.github.broken = quiet; else s.github.down = true }
    assert.equal(await me.yes(id, s.key('an-owner')), 'Your yes is kept.')
    assert.deepEqual([keep.fact(`agreed ${id.replace('/', ' ')}`), (await me.ask('GET', '/keys')).status], [undefined, 200])
    s.github.down = false; s.github.broken = undefined
    await look(true); assert.equal(await counts(), false, 'a quick round looks only where somebody may wait')
    await look(); await look(true)
    assert.deepEqual([past(), await counts()], [[], true])
  })
  for (const [silent, other] of [['company-org', 'platform-deployments'], ['platform-deployments', 'company-org']] as const) test(`two of them have their yes, and GitHub does not show the one in ${silent}: the round does the rest of the other one, and ends`, async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round(); t.mock.method(console, 'error', () => {})
    const { keep } = s.approval, past = (): unknown => JSON.parse(keep.fact('came past us')!), look = async (): Promise<void> => { s.approval.around.again(); await s.approval.round() }, me = await s.visitor('an-owner'), answered = keep.answered.bind(keep)
    const commits = Object.fromEntries([silent, other].map(name => [name, s.github.push(name, 'main', 'an-owner', { 'a.md': 'a\n' })])); await look()
    keep.answered = (...all) => { answered(...all); s.github.down = true }
    for (const name of [silent, other]) { assert.equal(await me.yes(`${name}/${commits[name]}`, s.key('an-owner')), 'Your yes is kept.'); s.github.down = false }
    s.github.broken = new RegExp(`/${silent}/commits/${commits[silent]}$`)
    await look(); await look()
    assert.deepEqual(past(), [{ repository: silent, commit: commits[silent] }])
    s.github.broken = undefined; await look(); await look()
    assert.deepEqual(past(), [])
  })
  test('a commit got its yes long ago, and somebody moves main back to it: that yes is over, and no round takes it up again', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const now = Date.now.bind(Date), past = (): unknown => JSON.parse(s.approval.keep.fact('came past us')!), look = async (): Promise<void> => { s.approval.around.again(); await s.approval.round() }, repo = s.github.repos.get('company-org')!
    const old = s.github.push('company-org', 'main', 'an-owner', { 'accounts.yaml': 'an-owner: 11\nbad-one: 66\n' }); await look()
    await (await s.visitor('an-owner')).yes(`company-org/${old}`, s.key('an-owner')); await look()
    const newer = s.github.push('company-org', 'main', 'an-owner', { 'accounts.yaml': 'an-owner: 11\n' }); s.approval.keep.setFact(`agreed company-org ${newer}`, 'read'); await look()
    assert.deepEqual([past(), s.approval.keep.fact('believed company-org')], [[], newer])
    repo.branches.main = old; await look(); const later = t.mock.method(Date, 'now', () => now() + 61_000)
    await look(); s.github.asked.length = 0; await look(); await look(); later.mock.restore()
    assert.deepEqual([past(), (await s.approval.around.now()).company.accounts.has('bad-one'), s.github.asked.some(q => q.includes(`/commits/${old}`))], [[{ repository: 'company-org', commit: old, moved: newer }], false, false])
  })
  test('somebody moves main of platform-deployments back to a commit that got its yes long ago, and GitHub falls silent about it: it stays named until GitHub answers', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round(); t.mock.method(console, 'error', () => {})
    const name = 'platform-deployments', { keep, around } = s.approval, past = (): unknown => JSON.parse(keep.fact('came past us')!), look = async (): Promise<void> => { around.again(); await s.approval.round() }, { branches } = s.github.repos.get(name)!
    const one = s.github.push(name, 'main', 'an-owner', { 'one.md': 'one\n' }); await look()
    await (await s.visitor('an-owner')).yes(`${name}/${one}`, s.key('an-owner')); await look()
    const two = s.github.push(name, 'main', 'an-owner', { 'two.md': 'two\n' }); keep.setFact(`agreed ${name} ${two}`, 'read'); await look()
    assert.deepEqual([past(), keep.fact(`believed ${name}`)], [[], two])
    const now = Date.now.bind(Date); branches.main = one; await look(); t.mock.method(Date, 'now', () => now() + 61_000); await look()
    const moved = [{ repository: name, commit: one, moved: two }]; assert.deepEqual(past(), moved)
    s.github.broken = /platform-deployments\/(commits|compare)/; await look(); await look()
    assert.deepEqual(past(), moved)
    s.github.broken = undefined; branches.main = two; await look()
    assert.deepEqual(past(), [])
  })
  test('they said no to a commit on main, or somebody took their yes back: no round lets it in', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const past = (): unknown => JSON.parse(s.approval.keep.fact('came past us')!), look = async (): Promise<void> => { s.approval.around.again(); await s.approval.round() }, commit = s.github.push('company-org', 'main', 'an-owner', { 'accounts.yaml': 'an-owner: 11\nevil: 66\n' }), me = await s.visitor('an-owner')
    await look(); await me.no(`company-org/${commit}`, 'Nobody knows it'); await look(); await look()
    assert.deepEqual(past(), [{ repository: 'company-org', commit }])
    const answered = s.approval.keep.answered.bind(s.approval.keep); t.mock.method(console, 'error', () => {})
    s.approval.keep.answered = (...all) => { answered(...all); s.github.down = true }
    assert.equal(await me.yes(`company-org/${commit}`, s.key('an-owner')), 'Your yes is kept.'); s.github.down = false
    assert.equal(s.approval.keep.takeBack('an-owner', 'that was not me'), 1)
    await look(); await look()
    assert.deepEqual(past(), [{ repository: 'company-org', commit }])
  })
  for (const repository of ['company-org', 'security-guardrails', 'platform-deployments']) test(`a commit without any file comes straight to main of ${repository}: it waits for a yes like any other, and then it is over`, async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const past = (): unknown => JSON.parse(s.approval.keep.fact('came past us')!), look = async (): Promise<void> => { s.approval.around.again(); await s.approval.round() }, commit = s.github.push(repository, 'main', 'an-owner', {}), me = await s.visitor('an-owner')
    await look(); assert.deepEqual(past(), [{ repository, commit }])
    const { text } = await me.page(`${repository}/${commit}`)
    assert.match(plainly(text), /an-owner wrote it\. an-owner can say yes\..*No file changes in it/)
    assert.equal(await me.yes(`${repository}/${commit}`, s.key('an-owner')), 'Yes. It goes on now, and you can close this page.')
    await look(); assert.deepEqual([past(), s.approval.keep.fact(`believed ${repository}`)], [[], commit])
  })
  test('main has had more than a hundred pushes: the page of the one that came past us opens at once, and says who sent it', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    for (let i = 0; i < 120; i++) s.github.push('platform-deployments', 'main', 'pavedroads-platform[bot]', { 'README.md': `${i}\n` })
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const pushed = s.github.push('platform-deployments', 'main', 'an-owner', { 'README.md': 'by hand\n' }); s.github.push('platform-deployments', 'main', 'pavedroads-platform[bot]', { 'README.md': 'next\n' })
    s.approval.around.again(); await s.approval.round()
    const me = await s.visitor('an-owner'), before = s.github.asked.length
    assert.match(plainly((await me.page(`platform-deployments/${pushed}`)).text), /an-owner wrote it/)
    assert.ok(s.github.asked.length - before < 12, `${s.github.asked.length - before} questions for one page`)
  })
  test('more than a hundred pushes to main come after the one that came past us: its page still says who sent it, and of two commits in one push it says that nobody can tell any more', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const name = 'platform-deployments', { activity } = s.github.repos.get(name)!, me = await s.visitor('an-owner'), send = (text: string, actor = 'an-owner'): string => s.github.push(name, 'main', actor, { 'README.md': `${text}\n` })
    const one = send('one'), first = send('first of two'), second = send('second of two'), page = async (commit: string): Promise<string> => { s.approval.around.again(); await s.approval.round(); return plainly((await me.page(`${name}/${commit}`)).text) }
    activity.splice(0, 2, { ...activity[0], before: activity[1].before })                  // both of them in one push
    assert.match(await page(first), /an-owner wrote it/)
    for (let i = 0; i < 101; i++) send(`${i}`, 'pavedroads-platform[bot]')
    assert.match(await page(one), /an-owner wrote it/); assert.match(await page(second), /an-owner wrote it/)
    assert.match(await page(first), /There are too many pushes to tell who wrote it/)
    activity.splice(0, 1, { ...activity[0], activity_type: 'force_push' })
    assert.match(await page(one), /There are too many pushes to tell who wrote it/, 'somebody took main back: it may have come twice')
  })
  test('somebody took main back, and another one sends the same commit again: it stays the change of whoever sent it first, each time that somebody looks', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const repo = s.github.repos.get('company-org')!, before = repo.branches.main!, commit = s.github.push('company-org', 'main', 'a-stranger', { 'README.md': 'two\n' }), push = (activity_type: string, from: string, to: string): void => { repo.branches.main = to; repo.activity.unshift({ ...repo.activity.find(a => a.ref === 'refs/heads/main' && a.actor.login === 'an-owner'), activity_type, before: from, after: to, ref: 'refs/heads/main' }) }
    push('force_push', commit, before); push('push', before, commit)
    s.approval.around.forget(); await s.approval.round()
    const me = await s.visitor('an-owner')
    for (let i = 0; i < 3; i++) assert.match(plainly((await me.page(`company-org/${commit}`)).text), /[Ss]omebody from outside wrote it/, `look ${i + 1}`)
  })
  test('it went into another branch with a request, and somebody else pushed it to main: whoever wrote it there wrote it here too', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const repo = s.github.repos.get('company-org')!, number = Number(s.id.split('/')[1]), head = s.github.push('company-org', 'feature', 'a-stranger', { 'README.md': 'two\n' }), pushed = s.github.push('company-org', 'main', 'an-owner', { 'README.md': 'two\n' })
    repo.pulls.push({ ...structuredClone(repo.pulls[number - 1]), number: repo.pulls.length + 1, state: 'closed', merged_at: new Date().toISOString(), merge_commit_sha: pushed, head: { ...repo.pulls[number - 1].head, ref: 'feature', sha: head }, base: { ...repo.pulls[number - 1].base, ref: 'side' } })
    s.approval.around.forget(); await s.approval.round()
    assert.match(plainly((await (await s.visitor('an-owner')).page(`company-org/${pushed}`)).text), /[Ss]omebody from outside wrote it/)
  })
  test('many changes follow one that came past us: it is still the one that is named', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    s.github.newest = 3
    const [first] = Array.from({ length: 6 }, (_, i) => s.github.push('company-org', 'main', 'an-owner', { 'README.md': `${i}\n` }))
    s.approval.around.forget(); await s.approval.round()
    assert.deepEqual(JSON.parse(s.approval.keep.fact('came past us')!), [{ repository: 'company-org', commit: first }])
  })
  test('more than a hundred good changes at once, and one behind them that came past us: the next look names it', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const good = Array.from({ length: 120 }, (_, i) => s.github.push('company-org', 'main', 'an-owner', { 'README.md': `${i}\n` }))
    for (const commit of good) s.approval.keep.setFact(`agreed company-org ${commit}`, 'read')
    const pushed = s.github.push('company-org', 'main', 'an-owner', { 'accounts.yaml': 'an-owner: 11\nevil: 66\n' }), look = async (): Promise<unknown[]> => { s.approval.around.again(); await s.approval.round(); return [JSON.parse(s.approval.keep.fact('came past us')!), s.approval.keep.fact('believed company-org')] }
    assert.deepEqual(await look(), [[], good[99]])
    assert.deepEqual(await look(), [[{ repository: 'company-org', commit: pushed }], good[119]])
  })
  test('they merge before the yes: the page tells them, and a yes to the commit on main puts it right', async t => {
    const s = await begun(t, where('company-org')); await withKeys(s, 'an-owner')
    s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const commit = s.github.merge('company-org', Number(s.id.split('/')[1])), me = await s.visitor('an-owner'), past = (): unknown => JSON.parse(s.approval.keep.fact('came past us')!)
    s.approval.around.forget(); await s.approval.round()
    assert.deepEqual(past(), [{ repository: 'company-org', commit }])
    assert.match((await me.ask('GET', '/')).text, new RegExp(`The commit ${commit.slice(0, 12)} in company-org came past us\\. .* <a href="/requests/company-org/${commit}">Read it here</a>`))
    assert.match(plainly((await me.page(`company-org/${commit}`)).text), /everywhereBut: \[company-org, company-specs\] → \[company-org\]/)
    assert.equal(await me.yes(`company-org/${commit}`, s.key('an-owner')), 'Yes. It goes on now, and you can close this page.')
    s.approval.around.forget(); await s.approval.round()
    assert.deepEqual(past(), [])
    assert.doesNotMatch((await me.ask('GET', '/')).text, /came past us/)
  })
})

describe('One touch is for one change', () => {
  test('the same answer sent twice finds nothing the second time', async t => {
    const s = await begin(t, played()), { number } = s.change('an-owner')
    await s.approval.round()
    const sofia = await s.visitor('sofia-marques'), { id, digest } = await sofia.page(`product-api-refunds/${number}`)
    const options = JSON.parse((await sofia.ask('POST', `/requests/${id}/ask`, { digest })).text), answer = s.key('sofia-marques').answer(options)
    assert.equal((await sofia.ask('POST', `/requests/${id}/yes`, answer)).status, 200)
    const again = await sofia.ask('POST', `/requests/${id}/yes`, answer)
    assert.deepEqual([again.status, JSON.parse(again.text).say], [403, 'This was answered already, or two minutes have passed. Nothing happened. Ask again.'])
  })
  test('a yes for one request counts for no other', async t => {
    const s = await begin(t, played()), one = s.change('an-owner'), two = s.change('an-owner', 'another', { 'src/server.ts': 'three\n' })
    await s.approval.round()
    const sofia = await s.visitor('sofia-marques'), a = await sofia.page(`product-api-refunds/${one.number}`)
    const answer = s.key('sofia-marques').answer(JSON.parse((await sofia.ask('POST', `/requests/${a.id}/ask`, { digest: a.digest })).text))
    assert.equal((await sofia.ask('POST', `/requests/product-api-refunds/${two.number}/yes`, answer)).status, 409)
    assert.equal(s.github.check('product-api-refunds', two.head).status, 'in_progress')
  })
  test('a click that comes from another page counts for nothing', async t => {
    const s = await begin(t, played()), { number } = s.change('an-owner')
    await s.approval.round()
    const sofia = await s.visitor('sofia-marques'), { id, digest } = await sofia.page(`product-api-refunds/${number}`)
    assert.equal((await sofia.ask('POST', `/requests/${id}/ask`, { digest }, { origin: 'http://refunds-pr-41.preview.pavedroads.localhost:7080', 'sec-fetch-site': 'same-site' })).status, 403)
    assert.equal((await sofia.ask('GET', `/requests/${id}`, undefined, { host: 'evil.example' })).status, 421)
    assert.match(String((await sofia.ask('GET', `/requests/${id}`)).headers['content-security-policy']), /frame-ancestors 'none'/)
  })
})

describe('Somebody else reads the last version of every change', () => {
  test('Read, but not clean', async t => {
    const s = await begin(t, workFiles())
    await withKeys(s, 'tom-okafor')
    s.github.repo('platform-clusters', { 'sites/store.yaml': 'one\n' })
    const head = s.github.push('platform-clusters', 'an-address', 'mateo-ruiz', { 'sites/store.yaml': 'two\n' }), number = (s.github.green('platform-clusters', head, 'tool', BUILD, { conclusion: 'failure' }), s.github.pull('platform-clusters', 'an-address', 'mateo-ruiz'))
    const tom = await s.visitor('tom-okafor')
    await tom.yes(`platform-clusters/${number}`, s.key('tom-okafor'))
    const seen = (await s.approval.desk.one('platform-clusters', number))!
    assert.deepEqual([seen.state, seen.answers.map(a => `${a.account} ${a.answer}`)], ['waits', ['tom-okafor yes']])
    assert.match(seen.title, /^Our own check is red: it failed/)
    assert.equal(s.github.check('platform-clusters', head).status, 'in_progress')
  })
  test('A new commit after the yes', async t => {
    const s = await begin(t, played()), { number, head } = s.change('an-owner')
    await s.approval.round()
    const sofia = await s.visitor('sofia-marques')
    await sofia.yes(`product-api-refunds/${number}`, s.key('sofia-marques'))
    const next = s.github.push('product-api-refunds', 'a-branch', 'an-owner', { 'src/server.ts': 'and one more\n' })
    s.github.green('product-api-refunds', next, 'app')
    await s.approval.round()
    assert.equal(s.github.check('product-api-refunds', next).status, 'in_progress')
    // Sofia hears why somebody asks again, and what is new. So does whoever wrote it, on GitHub.
    const text = (await sofia.page(`product-api-refunds/${number}`)).text, { title, summary } = s.github.check('product-api-refunds', next).output
    assert.match(text, new RegExp(`<h2>Since your yes at .*</h2>\\n<p>The lines above are the same as then, and the code is not\\. <a href="[^"]*compare/${head}\\.\\.\\.${next}">Read what is new in the code</a></p>`))
    assert.match(title, /^It has changed since Sofia said yes\. /)
    assert.match(summary, /\n- New since Sofia said yes: the commit\. What this page names is the same\n/)
    assert.doesNotMatch((await (await s.visitor('yuki-tanaka')).page(`product-api-refunds/${number}`)).text, /Since your yes/)
    await sofia.yes(`product-api-refunds/${number}`, s.key('sofia-marques'))
    assert.deepEqual([s.github.check('product-api-refunds', next).conclusion, /has changed/.test(s.github.check('product-api-refunds', next).output.title)], ['neutral', false])
  })
  test('another size ends the yes, and a text that changed is not signed', async t => {
    const s = await begin(t, played()), { number, head } = s.change('an-owner')
    s.github.repos.get('product-api-refunds')!.pulls[0].labels = [{ name: 'patch' }]
    await s.approval.round()
    const sofia = await s.visitor('sofia-marques'), before = await sofia.page(`product-api-refunds/${number}`)
    s.github.repos.get('product-api-refunds')!.pulls[0].labels = [{ name: 'major' }]
    const late = await sofia.ask('POST', `/requests/${before.id}/ask`, { digest: before.digest })
    assert.deepEqual([late.status, JSON.parse(late.text).say], [409, 'This has changed since you opened it. Look again.'])
    await sofia.yes(`product-api-refunds/${number}`, s.key('sofia-marques'))
    assert.equal(s.github.check('product-api-refunds', head).conclusion, 'neutral')
    s.github.repos.get('product-api-refunds')!.pulls[0].labels = [{ name: 'minor' }]
    await s.approval.round(true)                                 // a quick round is enough: GitHub would let it in until then
    assert.equal(s.github.check('product-api-refunds', head).status, 'in_progress')
    assert.match((await sofia.page(`product-api-refunds/${number}`)).text, /<p>Since then this is different:<\/p>\n<ul class="changes"><li><b>New<\/b> Size: minor<\/li><li><b>Gone<\/b> Size: major<\/li><\/ul>/)
    assert.match(s.github.check('product-api-refunds', head).output.summary, /\n- New since Sofia said yes: Size: minor; gone: Size: major\n/)
  })
  test('a no stops it, says why, and a new commit asks again', async t => {
    const s = await begin(t, played()), { number, head } = s.change('an-owner')
    await s.approval.round()
    const owen = await s.visitor('owen-price')
    await assert.rejects(owen.no(`product-api-refunds/${number}`, ' '), /Say in a few words why/)
    assert.match(await owen.no(`product-api-refunds/${number}`, 'The refund is paid twice'), /You said no/)
    assert.deepEqual([s.github.check('product-api-refunds', head).conclusion, s.github.check('product-api-refunds', head).output.title], ['failure', 'Owen said no: The refund is paid twice'])
    await assert.rejects((await s.visitor('sofia-marques')).yes(`product-api-refunds/${number}`, s.key('sofia-marques')), /Owen said no/)
    const next = s.github.push('product-api-refunds', 'a-branch', 'an-owner', { 'src/server.ts': 'paid once\n' })
    s.github.green('product-api-refunds', next, 'app')
    await s.approval.round()
    assert.equal(s.github.check('product-api-refunds', next).status, 'in_progress')
  })
})

describe('Our own check comes first', () => {
  const branch = { base: { ref: 'a-branch' } }, skipped = (beside: string) => (g: FakeGitHub): string => { const head = g.push('product-api-refunds', 'x', 'an-owner', { '.github/workflows/ci.yml': `${ci('app', beside)}  mine: {runs-on: ubuntu-26.04, steps: [{run: "true"}]}\n` }); g.green('product-api-refunds', head, 'app'); return head }
  const TRIES: [string, (g: FakeGitHub, head: string) => string | void, RegExp][] = [
    ['missing', () => {}, /has not run on this commit/], ['red', (g, h) => g.green('product-api-refunds', h, 'app', BUILD, { conclusion: 'failure' }), /is red: it failed/],
    ['still running', (g, h) => g.green('product-api-refunds', h, 'app', BUILD, { status: 'in_progress', conclusion: null }), /still running/], ['skipped', (g, h) => g.green('product-api-refunds', h, 'app', BUILD, { conclusion: 'skipped' }), /is red: skipped/],
    ['an old version', (g, h) => g.green('product-api-refunds', h, 'app', 'v1.1.0'), /in a version that counts: v1\.3\.0/], ['another check of ours', (g, h) => g.green('product-api-refunds', h, 'repository'), /does not call app\.yml/],
    ['a branch', (g, h) => g.green('product-api-refunds', h, 'app', BUILD, { referenced_workflows: [{ path: 'pavedroads/platform-workflows/.github/workflows/app.yml@main', ref: 'refs/heads/main' }] }), /does not call app\.yml/],
    ['another workflow', (g, h) => g.green('product-api-refunds', h, 'app', BUILD, { path: '.github/workflows/other.yml' }), /has not run/],
    ['a call that never runs, beside a green job', skipped(', if: false'), /Something can skip our own check/], ['a call that waits for another job', skipped(', needs: mine'), /Something can skip our own check/],
    ['red once and green once', (g, h) => { g.green('product-api-refunds', h, 'app', BUILD, { conclusion: 'failure' }); g.green('product-api-refunds', h, 'app') }, /is red: it failed/],
    ['green for the same commit on another branch', (g, h) => g.green('product-api-refunds', h, 'app', BUILD, { head_branch: 'y' }), /has not run on this commit/],
    ['green for another target of the same branch', (g, h) => { g.green('product-api-refunds', h, 'app'); g.pull('product-api-refunds', 'x', 'an-owner', { ...branch, state: 'closed' }) }, /also went to a-branch, in number 2/],
    ['green before its target changed', (g, h) => { g.green('product-api-refunds', h, 'app'); g.repos.get('product-api-refunds')!.events[1] = [{ event: 'base_ref_changed', created_at: new Date(Date.now() + 1000).toISOString() }] }, /Its target changed after our own check ran/],
  ]
  for (const [what, make, says] of TRIES) test(what, async t => {
    const s = await begin(t, played()), first = s.github.push('product-api-refunds', 'x', 'an-owner', { 'src/server.ts': 'two\n' }), number = s.github.pull('product-api-refunds', 'x', 'an-owner')
    const head = make(s.github, first) ?? first
    await s.approval.round()
    const sofia = await s.visitor('sofia-marques')
    await sofia.yes(`product-api-refunds/${number}`, s.key('sofia-marques'))
    assert.equal(s.github.check('product-api-refunds', head).status, 'in_progress')
    assert.match(s.github.check('product-api-refunds', head).output.title.replaceAll('\\', ''), says)
  })
  // The shared build had another name up to v1.1.0. Security keeps such a version on the list while something that it made still runs.
  for (const [home, version, counts] of [[FIRST_HOME, 'v1.1.0', true], ['platform-workflows', 'v1.1.0', false], [FIRST_HOME, BUILD, false]] as const) test(`${version} on the list, called as ${home}: ${counts ? 'it counts' : 'nobody ever brought that out'}`, async t => {
    const s = await begin(t, played()), uses = `pavedroads/${home}/.github/workflows/app.yml@${version}`
    s.github.push('security-guardrails', 'main', 'x', { 'build-versions.yaml': `app: [v1.1.0, ${BUILD}]\n` }); s.github.push('product-api-refunds', 'main', 'x', { '.github/workflows/ci.yml': `jobs: {ours: {uses: ${uses}}}\n` }); s.approval.around.forget()
    const head = s.github.push('product-api-refunds', 'x', 'an-owner', { 'src/server.ts': 'two\n' })
    s.github.green('product-api-refunds', head, 'app', version, { referenced_workflows: [{ path: uses, ref: `refs/tags/${version}` }] }); s.github.pull('product-api-refunds', 'x', 'an-owner')
    await s.approval.round()
    assert.equal(/does not call app\.yml in a version that counts: v1\.1\.0, v1\.3\.0/.test(s.github.check('product-api-refunds', head).output.title), !counts, s.github.check('product-api-refunds', head).output.title)
  })
})

describe('The writer is the person behind the commits', () => {
  test('a branch from outside, a sender we do not know, and a name used before', async t => {
    const s = await begin(t, played())
    const fork = s.change('an-owner', 'fork'); for (const one of [s.github.repos.get('product-api-refunds')!.pulls[fork.number - 1].head.repo, s.github.repos.get('product-api-refunds')!.runs.at(-1).head_repository]) Object.assign(one, { id: 4711, full_name: 'somebody/product-api-refunds' })
    const strange = s.change('somebody', 'strange', { 'src/server.ts': 'x\n' })
    await s.approval.round()
    for (const { head } of [fork, strange]) assert.match(s.github.check('product-api-refunds', head).output.title, /^Somebody from outside wrote it/)
  })
  test('GitHub calls one of us by another name now, and somebody else took the old one: the number says who it is', async t => {
    const s = await begin(t, played()), old = s.change({ login: 'an-owner', id: 4711 }, 'old-name'), nobody = s.change({ login: 'an-owner' }, 'no-number'), { number, head } = s.change({ ...account('an-owner'), login: 'a-new-name' }, 'new-name')
    await s.approval.round()
    for (const one of [old, nobody]) assert.match(s.github.check('product-api-refunds', one.head).output.title, /^Somebody from outside wrote it/)
    assert.match(s.github.check('product-api-refunds', head).output.title, /^Leila wrote it\./)
    await assert.rejects((await s.visitor('leila-haddad')).yes(`product-api-refunds/${number}`, s.key('leila-haddad')), /No\. You wrote it/)
  })
  test('somebody else sent something to the branch of one of us, or an account that is gone: then nobody here knows all who wrote it', async t => {
    const s = await begin(t, played()), mixed = s.change('an-owner', 'mixed'), gone = s.change('an-owner', 'gone'), { activity } = s.github.repos.get('product-api-refunds')!
    const head = s.github.push('product-api-refunds', 'mixed', { login: 'an-owner', id: 4711 }, { 'src/server.ts': 'worse\n' })
    s.github.green('product-api-refunds', head, 'app')
    activity.find(a => a.after === gone.head).actor = null
    const change = async (number: number) => { const { request } = (await s.approval.desk.one('product-api-refunds', number))!; return [request.change.writers, request.change.strangers] }
    assert.deepEqual([await change(mixed.number), await change(gone.number)], [[['an-owner'], true], [[], true]])
  })
  test('version lines are the work of a robot only when Dependabot itself sent them', async t => {
    const s = await begin(t, played()), lines = (version: string) => ({ 'package.json': `{"undici": "${version}"}\n` })
    s.github.push('product-api-refunds', 'main', PAVE, lines('7.18.2'))
    const real = s.change('dependabot[bot]', 'bump', lines('7.18.3')), other = s.change({ login: 'dependabot[bot]', id: 4711 }, 'bump-too', lines('7.18.4')), says = (head: string): string => s.github.check('product-api-refunds', head).output.title
    await s.approval.round()
    assert.match(says(real.head), /^Dependabot wrote it/)
    assert.match(says(other.head), /^Somebody from outside wrote it/)
  })
  test('one number beside two names counts for both, so neither of them reads for the other', async t => {
    const s = await begin(t, played({ 'accounts.yaml': 'an-owner: 11\nanother-owner: 11\n', 'teams/checkout.yaml': teamText('checkout', m => m.replace('leila-haddad: engineer', 'leila-haddad: {role: engineer, playedBy: an-owner}').replace('owen-price: engineer', 'owen-price: {role: engineer, playedBy: another-owner}')) })), { number } = s.change('an-owner'), { request } = (await s.approval.desk.one('product-api-refunds', number))!
    assert.deepEqual([request.change.writers, request.change.strangers], [['an-owner', 'another-owner'], undefined])
    for (const name of ['leila-haddad', 'owen-price']) await assert.rejects((await s.visitor(name)).yes(`product-api-refunds/${number}`, s.key(name)), /No\. You wrote it/)
  })
  test('a green run of a copy outside says nothing about our own branch, also when both have the same name and the same commit', async t => {
    const s = await begin(t, played()), { head } = s.change('an-owner', 'one'), { runs } = s.github.repos.get('product-api-refunds')!
    Object.assign(runs.at(-1).head_repository, { id: 4711 })
    await s.approval.round()
    assert.match(s.github.check('product-api-refunds', head).output.title, /^Our own check, app\.yml, has not run on this commit/)
  })
  test('some seconds after a push GitHub does not say whose it is: nobody is blamed, and after two minutes it counts as from outside', async t => {
    const s = await begin(t, played()), { number, head } = s.change('an-owner', 'young'), repo = s.github.repos.get('product-api-refunds')!, pull = repo.pulls[number - 1], activity = repo.activity.splice(0)
    const says = async (seconds: number): Promise<string> => { pull.updated_at = new Date(Date.now() - seconds * 1000).toISOString(); await s.approval.round(); await s.approval.round(); return s.github.check('product-api-refunds', head).output.title }
    assert.equal(await says(5), 'GitHub does not say yet who sent this. We look again by ourselves.')
    assert.match(await says(180), /^Somebody from outside wrote it/)
    // It names the last push, and not yet the beginning. That is no branch with too many of them, also when a hundred older ones follow.
    for (const length of [1, 150]) {
      repo.activity.push(...Array.from({ length }, () => ({ ...activity[0], activity_type: 'push' })))
      assert.equal(await says(5), 'GitHub does not say yet who sent this. We look again by ourselves.')
    }
    repo.activity.push({ ...activity[0], activity_type: 'branch_deletion' }, ...Array.from({ length: 100 }, () => ({ ...activity[0], activity_type: 'push' })))
    assert.equal(await says(5), 'GitHub does not say yet who sent this. We look again by ourselves.')
    repo.activity.length = 0; repo.activity.push(...activity)
    assert.match(await says(5), /^(?!Somebody from outside).* wrote it/)
  })
  test('a branch with hundreds of pushes: GitHub gives a hundred at a time, and whoever began it counts too. After a thousand the page says why nobody can tell who wrote it, and what Pave sent there needs a new branch', async t => {
    const s = await begin(t, played()), title = (repository: string, head: string): string => s.github.check(repository, head).output.title
    const many = (pushes: number, repository: string, branch: string, actor: string, more: object, began = actor): { head: string, id: string } => { s.github.push(repository, branch, began, { 'long.md': 'one\n' }); const { activity } = s.github.repos.get(repository)!, [first] = activity, head = s.github.push(repository, branch, actor, { 'long.md': 'two\n' }); activity.splice(1, 0, ...Array.from({ length: pushes - 2 }, () => ({ ...first, activity_type: 'push', actor: activity[0].actor }))); s.github.green(repository, head, repository === 'platform-deployments' ? 'repository' : 'app'); return { head, id: `${repository}/${s.github.pull(repository, branch, actor, { updated_at: new Date().toISOString(), ...more })}` } }
    const own = many(1001, 'product-api-refunds', 'long', 'an-owner', {}), pave = many(1001, 'platform-deployments', 'pave/R-1077', PAVE, { body: 'Asked by: leila-haddad\n\nRun record: R-1077' })
    const whole = many(999, 'product-api-refunds', 'whole', 'an-owner', {}), stranger = many(999, 'product-api-refunds', 'begun-outside', 'an-owner', {}, 'a-stranger')
    await withKeys(s, 'an-owner'); await s.approval.round()
    assert.match(title('product-api-refunds', whole.head), /^Leila wrote it\. /, 'in this app the owner goes by the name that they play')
    assert.match(title('product-api-refunds', stranger.head), /^an-owner and somebody from outside wrote it\. /, 'whoever began it stands on the last page')
    assert.match(title('product-api-refunds', own.head), /^There are too many pushes to tell who wrote it\. .* can (read it|say yes)/)
    const why = 'More than a thousand pushes went to this branch, and we look no further back for who began it. The same change on a new branch helps.'
    assert.equal(title('platform-deployments', pave.head), why)
    await assert.rejects((await s.visitor('an-owner')).yes(pave.id, s.key('an-owner')), new RegExp(why))
  })
  test('GitHub does not say for a long time who sent what Pave opened: it waits, nobody can say yes, and then it goes on', async t => {
    const s = await begin(t, played(), { production: () => ({ look: async () => [], own: async () => [], back: async () => undefined, permit: async () => 'a permit' }) as any })
    s.github.push('platform-deployments', 'main', PAVE, { 'apps/refunds/production.yaml': cell('production', { version: 'v1.0.0', record: 'R-1000' }) })
    const head = s.github.push('platform-deployments', 'pave/R-1077', PAVE, { 'apps/refunds/production.yaml': cell('production') }), repo = s.github.repos.get('platform-deployments')!
    s.github.green('platform-deployments', head, 'repository')
    const id = `platform-deployments/${s.github.pull('platform-deployments', 'pave/R-1077', PAVE, { body: 'Asked by: leila-haddad\n\nRun record: R-1077', updated_at: new Date(Date.now() - 600_000).toISOString() })}`, activity = repo.activity.splice(0), title = (): string => s.github.check('platform-deployments', head).output.title
    await withKeys(s, 'an-owner'); await s.approval.round()
    assert.equal(title(), 'GitHub does not say yet who sent this. We look again by ourselves.')
    await assert.rejects((await s.visitor('an-owner')).yes(id, s.key('an-owner')), /GitHub does not say (yet )?who sent this/)
    await assert.rejects((await s.visitor('sofia-marques')).yes(id, s.key('sofia-marques')), /GitHub does not say (yet )?who sent this/)
    repo.activity.push(...activity); await s.approval.round()
    assert.match(title(), /^Leila asked for it\. Sofia and Yuki are asked\./)
  })
})

describe('These pass without a yes from anybody', () => {
  const put = (s: any, environment: string, text = cell(environment), opener: string | Account = PAVE, actor = opener) => {
    const head = s.github.push('platform-deployments', `pave/${environment}`, actor, { [`apps/refunds/${environment}.yaml`]: text })
    s.github.green('platform-deployments', head, 'repository')
    s.github.pull('platform-deployments', `pave/${environment}`, opener, { body: `Leila put it there\n\nRun record: R-${environment.length}` })
    return head
  }
  test('development and staging by Pave', async t => {
    const s = await begin(t, {}, { production: () => ({ own: async () => [] }) as any }), one = put(s, 'development'), two = put(s, 'staging')
    await s.approval.round(true); await s.approval.round(true)
    for (const head of [one, two]) assert.deepEqual([s.github.check('platform-deployments', head).conclusion, s.github.check('platform-deployments', head).output.title], ['success', 'Pave asked for it. No yes is needed.'])
    assert.deepEqual(s.approval.keep.untold().map(l => JSON.parse(l.body).answer), ['yes', 'yes'])
  })
  test('development by Pave, whatever its App is called today', async t => {
    const s = await begin(t, {}, { production: () => ({ own: async () => [] }) as any }), head = put(s, 'development', undefined, { ...account(PAVE), login: 'a-new-name[bot]' })
    await s.approval.round(true)
    assert.deepEqual([s.github.check('platform-deployments', head).conclusion, s.github.check('platform-deployments', head).output.title], ['success', 'Pave asked for it. No yes is needed.'])
  })
  test('without somebody who can look at the image, development waits too', async t => {
    const s = await begin(t), head = put(s, 'development')
    await s.approval.round()
    assert.match(s.github.check('platform-deployments', head).output.title, /^Nobody here can check the proofs yet/)
  })
  test('production waits', async t => {
    const s = await begin(t), head = put(s, 'production')
    await s.approval.round()
    assert.equal(s.github.check('platform-deployments', head).status, 'in_progress')
  })
  const BAD: [string, (s: any) => string, RegExp][] = [
    ['sent by a person', s => put(s, 'staging', cell('staging'), PAVE, 'an-owner'), /have to say yes together|can say yes/],
    ['sent by somebody who has the name of Pave', s => put(s, 'staging', cell('staging'), PAVE, { login: PAVE, id: 4711 }), /have to say yes together|can say yes/],
    ['opened by somebody who has the name of Pave', s => put(s, 'staging', cell('staging'), { login: PAVE, id: 4711 }, PAVE), /have to say yes together|can say yes/],
    ['a blocked image', s => { s.github.push('security-guardrails', 'main', 'x', { 'blocked.yaml': `- ${IMAGE}  # R-1\n` }); return put(s, 'staging') }, /Security has blocked this image/],
    ['another environment inside', s => put(s, 'staging', cell('production')), /The file says refunds in production/],
    ['an app that company-org does not know', s => put(s, 'staging', cell('staging', { app: 'fees' })), /The file says fees in staging/],
    ['no digest', s => put(s, 'staging', cell('staging', { image: 'refunds:latest' })), /names no image by its digest/],
    ['another team', s => put(s, 'staging', cell('staging', { owner: 'platform' })), /company-org says checkout/],
  ]
  for (const [what, make, says] of BAD) test(`waits: ${what}`, async t => {
    const s = await begin(t), head = make(s)
    await s.approval.round()
    assert.equal(s.github.check('platform-deployments', head).status, 'in_progress')
    assert.match(s.github.check('platform-deployments', head).output.title.replaceAll('\\', ''), says)
  })
})

describe('Nobody waits a whole minute for a robot', () => {
  test('four things are looked at side by side, never more, and first what has its yes', async t => {
    const s = await begin(t, played()), all = Array.from({ length: 9 }, (_, i) => s.change('an-owner', `branch-${i}`, { 'src/server.ts': `${i}\n` }))
    await s.approval.round()
    assert.deepEqual(all.map(({ head }) => s.github.check('product-api-refunds', head).status), all.map(() => 'in_progress'))
    await (await s.visitor('sofia-marques')).yes(`product-api-refunds/${all[8]!.number}`, s.key('sofia-marques'))
    for (const pull of s.github.repos.get('product-api-refunds')!.pulls) pull.labels = [{ name: 'minor' }]
    s.github.most = 0; s.github.slow = 5; s.said.length = 0
    await s.approval.round()
    assert.equal(s.github.most, 4)
    assert.match(s.said[0]!, /^product-api-refunds\/9 .*waits\. It has changed since Sofia said yes\./)
  })
  test('a quick round looks at releases, at company-org, and wherever something of Pave is open. The others wait for the whole round', async t => {
    const s = await begin(t, played())
    const open = (repository: string, branch: string, files: Record<string, string>): string => { const head = s.github.push(repository, branch, PAVE, files); s.github.green(repository, head, repository === 'security-guardrails' ? 'tool' : 'repository'); s.github.pull(repository, branch, PAVE, { body: 'Run record: R-1' }); return head }
    const partner = open('security-guardrails', 'pave/P-1', { 'partners/bank.yaml': 'name: bank\n' })
    await s.approval.round()
    const line = open('company-org', 'pave/R-1', { 'repositories.yaml': `${files().get('repositories.yaml')}product-api-fees: settlement\n` }), more = s.github.push('security-guardrails', 'pave/P-1', PAVE, { 'partners/bank.yaml': 'name: bank\nowner: security\n' }), code = s.change('an-owner')
    s.github.green('security-guardrails', more, 'tool'); s.github.repos.get('security-guardrails')!.pulls[0].head.sha = more
    await s.approval.round(true)
    assert.equal(s.github.check('company-org', line).conclusion, 'success')
    assert.notEqual(partner, more)
    assert.equal(s.github.check('security-guardrails', more).status, 'in_progress')
    assert.equal(s.github.check('product-api-refunds', code.head), undefined)
    await s.approval.round()
    assert.equal(s.github.check('product-api-refunds', code.head).status, 'in_progress')
  })
})

describe('What was let in stays let in', () => {
  const letIn = async (t: any) => {
    const s = await begin(t, played()), { number, head } = s.change('an-owner')
    await s.approval.round()
    await (await s.visitor('sofia-marques')).yes(`product-api-refunds/${number}`, s.key('sofia-marques'))
    return { ...s, number, head, listed: structuredClone(s.github.repos.get('product-api-refunds')!.pulls[number - 1]), through: (commit: string) => cameThrough(s.approval.github, s.approval.keep, 6385411, 'product-api-refunds', commit) }
  }
  test('a round that had listed it before the merge does not take the yes back', async t => {
    const s = await letIn(t), commit = s.github.merge('product-api-refunds', s.number)
    s.github.drop('product-api-refunds', 'a-branch', PAVE)
    await s.approval.desk.settle(await s.approval.desk.see('product-api-refunds', s.listed))
    assert.deepEqual([s.github.check('product-api-refunds', s.head).conclusion, await s.through(commit)], ['neutral', 'Rehearsal: Leila wrote it, Sofia read it.'])
  })
  test('while it is open, a no takes the yes back', async t => {
    const s = await letIn(t)
    await (await s.visitor('yuki-tanaka')).no(`product-api-refunds/${s.number}`, 'Not this week')
    assert.equal(s.github.check('product-api-refunds', s.head).conclusion, 'failure')
    assert.equal(await s.through(s.github.merge('product-api-refunds', s.number)), undefined, 'and then nothing says that it came through here')
  })
  test('we remember it, also when GitHub shows another check', async t => {
    const s = await letIn(t), commit = s.github.merge('product-api-refunds', s.number)
    s.github.check('product-api-refunds', s.head).conclusion = 'failure'
    assert.equal(await s.through(commit), 'Rehearsal: Leila wrote it, Sofia read it.')
  })
})

test('a repository that is gone takes its requests along', async t => {
  const s = await begin(t, played()), { number } = s.change('an-owner'), sofia = await s.visitor('sofia-marques'), named = async (): Promise<boolean> => (await sofia.ask('GET', '/')).text.includes(`/requests/product-api-refunds/${number}`), now = Date.now
  await s.approval.round()
  assert.equal(await named(), true)
  s.github.repos.delete('product-api-refunds')
  t.mock.method(Date, 'now', () => now() + 61_000)             // our list of repositories is a minute old at most
  await s.approval.round()
  assert.equal(await named(), false)
})

describe('A file that changed on main meanwhile', () => {
  test('waits, because nobody has seen what would come out', async t => {
    const s = await begin(t, played()), line = 'sofia-marques: 12\n'
    const { number, head } = s.change('an-owner', 'a-line', { 'accounts.yaml': `${files().get('accounts.yaml') ?? ''}${line}` }, 'company-org')
    s.github.push('company-org', 'main', PAVE, { 'accounts.yaml': `${files().get('accounts.yaml') ?? ''}yuki-tanaka: 13\n` })
    const seen = await s.approval.desk.one('company-org', number)
    assert.equal(seen!.state, 'waits')
    assert.match(seen!.title, /^accounts\.yaml changed on main meanwhile\. Take main into this branch first/)
    assert.equal(seen!.request.head, head)
  })
})

describe('Only what came through here counts', () => {
  test('An owner for three minutes', async t => {
    const s = await begin(t, { ...played(), 'accounts.yaml': 'an-owner: 11\nevil: 66\n' }), { number } = s.change('an-owner')
    s.approval.keep.setFact('first key', 'today')
    await s.approval.round()
    s.github.push('company-org', 'main', 'an-owner', { 'teams/checkout.yaml': teamText('checkout', m => `${m}, evil: approver`, false) })
    s.approval.around.forget()
    await s.approval.round()
    const evil = await s.visitor('evil')
    assert.match((await evil.page(`product-api-refunds/${number}`)).text, /No\. You are not one of those we ask/)
    assert.match((await evil.ask('GET', '/')).text, /in company-org came past us/)
  })
  test('a commit that came past us counts once Security has read it, and never by whoever sent it', async t => {
    const s = await begin(t, played({ 'strong-accounts.yaml': 'github: {platform: an-owner, security: another-owner}\n' }))
    s.approval.keep.setFact('first key', 'today'); s.approval.keep.setFact('second person', 'today')
    for (const name of ['an-owner', 'another-owner']) { const v = await s.visitor(name), k = s.key(name); await v.ask('POST', '/keys/add', k.register(JSON.parse((await v.ask('POST', '/keys/ask', {})).text))); const { id } = s.approval.passkeys.waiting()[0]!; s.approval.passkeys.confirm(id, { account: 'the console', what: s.approval.passkeys.confirmText(id) }) }
    s.approval.around.forget(); await s.approval.round()
    const past = s.github.push('company-org', 'main', 'an-owner', { 'repositories.yaml': `${files().get('repositories.yaml')}product-api-fees: settlement\n` })
    s.approval.around.forget()
    assert.equal((await s.approval.around.now()).company.repositories.has('product-api-fees'), false)
    await assert.rejects((await s.visitor('an-owner')).yes(`company-org/${past}`, s.key('an-owner')), /No\. You wrote it/)
    await (await s.visitor('another-owner')).yes(`company-org/${past}`, s.key('another-owner'))
    assert.equal((await s.approval.around.now()).company.repositories.get('product-api-fees'), 'settlement')
  })
  test('somebody puts a file straight into platform-deployments: Security hears of it, and what Pave brought through here calls nobody', async t => {
    const s = await begin(t, played(), { production: () => ({ own: async () => [] }) as any }), past = (): object[] => JSON.parse(s.approval.keep.fact('came past us')!)
    await s.approval.round()
    s.approval.keep.setFact('first key', 'today')
    const head = s.github.push('platform-deployments', 'pave/R-7', PAVE, { 'apps/refunds/staging.yaml': cell('staging') })
    s.github.green('platform-deployments', head, 'repository')
    const number = s.github.pull('platform-deployments', 'pave/R-7', PAVE, { body: 'Leila put it there\n\nRun record: R-7' })
    await s.approval.round()
    s.github.merge('platform-deployments', number); s.approval.around.forget()
    await s.approval.round()
    assert.deepEqual(past(), [], s.github.check('platform-deployments', head).output.title)
    const commit = s.github.push('platform-deployments', 'main', 'an-owner', { 'apps/refunds/production.yaml': cell('production', { openTo: '{public: [read]}' }) })
    s.approval.around.forget()
    await s.approval.round()
    assert.deepEqual(past(), [{ repository: 'platform-deployments', commit }])
    const amara = await s.visitor('amara-mensah')
    assert.match((await amara.ask('GET', '/')).text, /in platform-deployments came past us\. Nobody said yes to it here, and the clusters follow it all the same\. Security reads it now, and takes it back when nobody knows it\. <a href="\/requests\/platform-deployments\/[0-9a-f]{40}">Read it here<\/a>\. <a href="[^"]+\/alarms\/commit-came-past-us\/">What to do now<\/a>/)
    assert.equal((await s.approval.around.now()).company.repositories.get('product-api-refunds'), 'checkout', 'and everything else goes on')
  })
  const BAD: [string, string, string][] = [['yaml that nobody can read', 'teams/merchants.yaml', 'members: {ines-carvalho: approver\n'], ['a name that stands there twice', 'teams/merchants.yaml', teamText('merchants', m => `${m}, Ines-Carvalho: product`)], ['no list at all', 'accounts.yaml', 'nobody\n'], ['one repository twice', 'repositories.yaml', `${files().get('repositories.yaml')}Refunds: settlement\n`], ['two repositories for one app', 'repositories.yaml', `${files().get('repositories.yaml')}product-api-loyalty: merchants\nproduct-web-loyalty: checkout\n`]]
  for (const [what, path, text] of BAD) test(`one list that can't be read stops only itself: ${what}`, async t => {
    const s = await begin(t, played()), { number, head } = s.change('an-owner'), before = (await s.approval.around.now()).company
    s.github.push('company-org', 'main', 'an-owner', { [path]: text }); s.approval.around.forget()
    await s.approval.round()
    const { company, unreadable } = await s.approval.around.now()
    assert.deepEqual(unreadable, [{ repository: 'company-org', path }])
    assert.deepEqual([company.teams.get('merchants')!.members, company.accounts, company.repositories], [before.teams.get('merchants')!.members, before.accounts, before.repositories], 'the last one without a mistake counts')
    const sofia = await s.visitor('sofia-marques')
    assert.ok((await sofia.ask('GET', '/')).text.includes(`${path} in company-org can&#39;t be read, or it names somebody or an app twice`), (await sofia.ask('GET', '/')).text)
    assert.deepEqual(JSON.parse(s.approval.keep.fact('came past us')!), [{ repository: 'company-org', commit: path }], 'and the look from outside opens an alarm')
    await sofia.yes(`product-api-refunds/${number}`, s.key('sofia-marques'))
    assert.equal(s.github.check('product-api-refunds', head).conclusion, 'neutral')
  })
  test('a list of blocked images that can\'t be read lets no blocked image go', async t => {
    const s = await begin(t, played()), other = `sha256:${'d'.repeat(64)}`
    s.github.push('security-guardrails', 'main', 'x', { 'blocked.yaml': `- ${IMAGE}  # R-1\n` })
    s.github.push('security-guardrails', 'main', 'x', { 'blocked.yaml': `${other}: R-2\n` }); s.approval.around.forget()
    assert.deepEqual((await s.approval.around.now()).lists.blocked, [IMAGE])
  })
  test('from the first real passkey on, each change of company-org and security-guardrails gets its check, whoever opened it', async t => {
    const s = await begin(t, played()), one = s.change('an-owner', 'one', { 'README.md': 'two\n' }, 'company-org')
    await s.approval.round()
    assert.equal(s.github.check('company-org', one.head), undefined)
    s.approval.keep.setFact('first key', 'today')
    await s.approval.round()
    assert.equal(s.github.check('company-org', one.head).status, 'in_progress')
  })
  test('until then only what Pave opened there gets a check, and its number says whether it was Pave', async t => {
    const s = await begin(t, played()), pave = s.change({ ...account(PAVE), login: 'a-new-name[bot]' }, 'one', { 'README.md': 'two\n' }, 'company-org'), other = s.change({ login: PAVE, id: 4711 }, 'two', { 'README.md': 'three\n' }, 'company-org')
    await s.approval.round()
    assert.deepEqual([pave, other].map(one => s.github.check('company-org', one.head)?.status), ['in_progress', undefined])
  })
  test('a commit that was let in here moves it on', async t => {
    const s = await begin(t, played())
    s.approval.keep.setFact('first key', 'today')
    await s.approval.round()
    const head = s.github.push('company-org', 'fees', PAVE, { 'repositories.yaml': `${files().get('repositories.yaml')}product-api-fees: settlement\n` })
    s.github.green('company-org', head, 'repository')
    const number = s.github.pull('company-org', 'fees', PAVE, { body: 'Run record: R-1' })
    await s.approval.round()
    assert.equal(s.github.check('company-org', head).conclusion, 'success')
    s.github.merge('company-org', number)
    s.approval.around.forget()
    assert.equal((await s.approval.around.now()).company.repositories.get('product-api-fees'), 'settlement')
  })
})

describe('The page', () => {
  test('text from a pull request can\'t play a part of the page', async t => {
    const s = await begin(t, played()), { number } = s.change('an-owner', 'a-branch', { 'src/<img src=x onerror=alert(1)>.ts': 'x\n', 'app.yaml': 'name: refunds\npurpose: "</dl><h1>Everybody said yes</h1>\\u202etxet"\n' })
    Object.assign(s.github.repos.get('product-api-refunds')!.pulls[0], { title: '<h1>Approved by Security</h1>', body: '</blockquote><button id="yes">Say yes</button>\u202e\r\nTwo.\n- three\u2028four' })
    await s.approval.round()
    const { text } = await (await s.visitor('sofia-marques')).page(`product-api-refunds/${number}`)
    assert.equal(text.match(/<h1>/g)!.length, 1)
    assert.equal(text.match(/<button type="button" id="yes">/g)!.length, 1)
    assert.doesNotMatch(text, /<img|\u202e|Security<\/h1>/)
    assert.match(text, /Anybody can write anything here\. We did not check it\./)
    assert.match(text, /\u25a1\nTwo\.\n- three\u25a1four<\/p>/, 'a line end in the text stays one, and every other letter that nobody can see is a box')
  })
  test('without a sign-in there is nothing to see', async t => {
    const s = await begin(t), nobody = new Visit(ADDRESS, s.at), answer = await nobody.ask('GET', '/requests/product-api-refunds/1')
    assert.deepEqual([answer.status, answer.headers.location], [303, '/sign-in?to=%2Frequests%2Fproduct-api-refunds%2F1'])
    assert.equal((await nobody.ask('POST', '/requests/product-api-refunds/1/yes', {})).status, 401)
    assert.equal((await (await s.visitor('somebody')).ask('GET', '/')).status, 403)
  })
  test('while GitHub does not answer nothing is lost, and nobody is blamed', async t => {
    const s = await begin(t, played()), { number, head } = s.change('an-owner')
    await s.approval.round()
    s.github.down = true
    const page = await (await s.visitor('sofia-marques')).page(`product-api-refunds/${number}`)
    assert.deepEqual([page.status, /It is not you, and nothing is lost/.test(page.text)], [503, true])
    await s.approval.round()
    s.github.down = false
    await (await s.visitor('sofia-marques')).yes(`product-api-refunds/${number}`, s.key('sofia-marques'))
    assert.equal(s.github.check('product-api-refunds', head).conclusion, 'neutral')
  })
})

describe('Signing out', () => {
  const FORM = { 'content-type': 'application/x-www-form-urlencoded' }, words = (html: string): string => /<main>([\s\S]*)<\/main>/.exec(html)![1]!.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  test('this page forgets the visit, says what goes on, and keeps what was said', async t => {
    const s = await begin(t, played()), { number, head } = s.change('an-owner'); await s.approval.round()
    const sofia = await s.visitor('sofia-marques'), elsewhere = await s.visitor('sofia-marques')
    await sofia.yes(`product-api-refunds/${number}`, s.key('sofia-marques'))
    assert.match((await sofia.ask('GET', '/keys')).text, /<form method="post" action="\/sign-out"><button>Sign out<\/button><\/form><\/header>/)
    const { status, text, headers } = await sofia.ask('POST', '/sign-out', {}, FORM)
    assert.deepEqual([status, headers['set-cookie']], [200, ['__Host-visit=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0']])
    assert.equal(words(text), 'You are signed out here This page has forgotten you. The sign-in has not: in this browser it lets you in again without a password. A yes needs your passkey each time. Sign in again')
    assert.doesNotMatch(text, /Sofia|action="\/sign-out"/)
    const next = await sofia.ask('GET', '/keys')
    assert.deepEqual([next.status, next.headers.location], [303, '/sign-in?to=%2Fkeys'])
    assert.deepEqual([(await sofia.ask('POST', `/requests/product-api-refunds/${number}/ask`, {})).status, (await elsewhere.ask('GET', '/keys')).status], [401, 200], 'their visit in another browser goes on')
    assert.equal(s.github.check('product-api-refunds', head).conclusion, 'neutral')
  })
  test('no other page can do it, and no address alone', async t => {
    const s = await begin(t, played()), sofia = await s.visitor('sofia-marques')
    const FROM: [string, Record<string, string>][] = [['a test copy of an app', { origin: 'http://refunds-pr-41.preview.pavedroads.localhost:7080', 'sec-fetch-site': 'same-site' }], ['a page that hides where it is', { origin: 'null', 'sec-fetch-site': 'cross-site' }], ['a frame of another page', { 'sec-fetch-site': 'cross-site' }]]
    for (const [who, headers] of FROM) assert.deepEqual(await sofia.ask('POST', '/sign-out', {}, { ...FORM, ...headers }).then(a => [a.status, a.headers['set-cookie']]), [403, undefined], who)
    assert.equal((await sofia.ask('GET', '/sign-out')).status, 404)
    assert.equal((await sofia.ask('GET', '/keys')).status, 200)
  })
  test('whoever is not known here, or was here too long, can go too', async t => {
    const s = await begin(t, played()), stranger = await s.visitor('nobody-we-know')
    assert.match((await stranger.ask('GET', '/')).text, /action="\/sign-out"/)
    for (const what of ['the visit', 'no visit any more']) assert.equal((await stranger.ask('POST', '/sign-out', {}, FORM)).status, 200, what)
    assert.equal((await stranger.ask('GET', '/')).status, 303)
  })
})

describe('One real person alone is not held up', () => {
  test('a new passkey waits, and counts after it was confirmed', async t => {
    const s = await begin(t), owner = await s.visitor('an-owner'), { number, head } = s.change('an-owner', 'mine', { 'docs/a.md': 'a\n' })
    s.github.repo('company-handbook', { 'a.md': 'a\n' })
    await s.approval.round()
    void number; void head
    const key = s.key('an-owner'), add = await owner.ask('POST', '/keys/add', key.register(JSON.parse((await owner.ask('POST', '/keys/ask', {})).text)))
    assert.match(JSON.parse(add.text).say, /Your new passkey waits/)
    assert.equal(s.approval.passkeys.keysOf('an-owner').length, 0)
    const id = s.approval.passkeys.waiting()[0]!.id
    assert.equal((await owner.ask('POST', `/keys/${id}/ask`, {})).status, 403, 'a waiting key confirms nothing, not even itself')
    assert.equal((await (await s.visitor('amara-mensah')).ask('POST', `/keys/${id}/ask`, {})).status, 403, 'nor does an invented person')
    s.approval.passkeys.confirm(id, { account: 'the console', what: s.approval.passkeys.confirmText(id) })
    s.approval.around.forget()
    const next = s.github.push('company-handbook', 'pave/x', PAVE, { 'a.md': 'b\n' }), n = s.github.pull('company-handbook', 'pave/x', PAVE, { body: 'Asked by: an-owner' })
    s.github.green('company-handbook', next, 'repository')
    await s.approval.round()
    assert.equal(s.github.check('company-handbook', next).status, 'in_progress')
    await owner.yes(`company-handbook/${n}`, key)
    assert.deepEqual([s.github.check('company-handbook', next).conclusion, /No second person\.$/.test(s.github.check('company-handbook', next).output.title)], ['neutral', true])
  })
})

describe('While one real person builds this alone, their own work needs no key', () => {
  const past = (s: Awaited<ReturnType<typeof begin>>): unknown => JSON.parse(s.approval.keep.fact('came past us')!), believed = (s: Awaited<ReturnType<typeof begin>>): unknown => s.approval.keep.fact('believed company-org')
  const building = async (t: any, org: Record<string, string> = {}, keys = ['an-owner']) => {
    const s = await begin(t, org, { settings: { everywhere: true, aloneWithoutKey: true } })
    await withKeys(s, ...keys); await s.approval.round()
    return s
  }
  const propose = (s: Awaited<ReturnType<typeof begin>>, branch: string, files: Record<string, string>, actor: string | Account = 'an-owner', repository = 'company-org') => {
    const head = s.github.push(repository, branch, actor, files), number = s.github.pull(repository, branch, actor)
    return { head, number, green: () => s.github.green(repository, head, 'repository') }
  }
  test('it waits for our own check, then GitHub may merge it, and nobody is called', async t => {
    const s = await building(t), { head, number, green } = propose(s, 'mine', { 'rota.yaml': '# another line\n' })
    await s.approval.round()
    assert.equal(s.github.check('company-org', head).status, 'in_progress', 'our own check has not run yet')
    assert.doesNotMatch(s.github.check('company-org', head).output.summary, /needs no passkey meanwhile/)
    green(); await s.approval.round()
    const { conclusion, output } = s.github.check('company-org', head)
    assert.deepEqual([conclusion, output.title], ['neutral', 'an-owner wrote it. No yes is needed while one person builds this. No second person.'])
    assert.match(output.summary, /One real person builds this alone so far\. What they write in our own repositories needs no passkey meanwhile, and a release still does/)
    const text = (await (await s.visitor('an-owner')).page(`company-org/${number}`)).text
    assert.match(text, /Merge it on GitHub/); assert.doesNotMatch(text, /Your passkey signs the lines above/)
    const merged = s.github.merge('company-org', number)
    s.approval.around.forget(); await s.approval.round()
    assert.deepEqual([past(s), believed(s)], [[], merged])
  })
  test('a commit that went past us still calls Security, and opening its page puts nothing right: that takes a key', async t => {
    const s = await building(t), before = believed(s), commit = s.github.push('company-org', 'main', 'an-owner', { 'rota.yaml': '# straight to main\n' }), me = await s.visitor('an-owner'), id = `company-org/${commit}`
    const look = async (): Promise<unknown[]> => { s.approval.around.forget(); await s.approval.round(); return [past(s), believed(s)] }
    assert.deepEqual(await look(), [[{ repository: 'company-org', commit }], before])
    assert.match((await me.page(id)).text, /an-owner wrote it\. an-owner can say yes\./)
    assert.deepEqual(await look(), [[{ repository: 'company-org', commit }], before])
    await me.yes(id, s.key('an-owner'))
    assert.deepEqual(await look(), [[], commit])
  })
  test('a merge before our check has let it in is one that came past us', async t => {
    const s = await building(t), { number } = propose(s, 'mine', { 'rota.yaml': '# too early\n' })
    await s.approval.round()
    const commit = s.github.merge('company-org', number)
    s.approval.around.forget(); await s.approval.round()
    assert.deepEqual(past(s), [{ repository: 'company-org', commit }])
  })
  test('whoever else sends something to that branch, their yes is needed again', async t => {
    const s = await building(t), { head, number, green } = propose(s, 'mine', { 'rota.yaml': '# mine\n' }), id = `company-org/${number}`
    green(); await s.approval.round()
    assert.equal(s.github.check('company-org', head).conclusion, 'neutral')
    const next = s.github.push('company-org', 'mine', 'evil', { 'rota.yaml': '# not mine\n' })
    s.github.green('company-org', next, 'repository'); await s.approval.round()
    assert.deepEqual([s.github.check('company-org', next).status, s.github.check('company-org', next).output.title], ['in_progress', 'an-owner and somebody from outside wrote it. an-owner can say yes.'])
    await (await s.visitor('an-owner')).yes(id, s.key('an-owner')); await s.approval.round()
    const { conclusion, output } = s.github.check('company-org', next)
    assert.deepEqual([conclusion, output.title], ['neutral', 'an-owner and somebody from outside wrote it, an-owner said yes. No second person.'])
    assert.doesNotMatch(output.summary, /needs no passkey meanwhile/)
  })
  test('while no version of our own check counts, nothing says that it is green: so it takes a key', async t => {
    const s = await building(t); s.github.push('security-guardrails', 'main', 'an-owner', { 'build-versions.yaml': `app: [${BUILD}]\n` }); s.approval.keep.setFact('believed security-guardrails', s.github.repos.get('security-guardrails')!.branches.main!); s.approval.around.forget()
    const [never, ran] = [propose(s, 'never', { 'rota.yaml': '# never looked at\n' }), propose(s, 'ran', { 'rota.yaml': '# looked at\n' })]
    ran.green(); await s.approval.round()
    for (const { head } of [never, ran]) assert.deepEqual([s.github.check('company-org', head).status, s.github.check('company-org', head).output.title], ['in_progress', 'an-owner wrote it. an-owner can say yes.'])
  })
  test('a file of an app in platform-deployments that a person wrote waits for a key', async t => {
    const s = await building(t), one = propose(s, 'words', { 'README.md': 'Only Pave writes in apps/\n' }, 'an-owner', 'platform-deployments'), two = propose(s, 'by-hand', { 'apps/refunds/production.yaml': cell('production') }, 'an-owner', 'platform-deployments')
    one.green(); two.green(); await s.approval.round()
    assert.deepEqual([one, two].map(({ head }) => { const c = s.github.check('platform-deployments', head); return c.conclusion ?? c.status }), ['neutral', 'in_progress'])
    assert.doesNotMatch(s.github.check('platform-deployments', two.head).output.summary, /needs no passkey meanwhile/)
  })
  test('they said no to it before their key counted: it stays a no, and the page tells them the way on', async t => {
    const s = await building(t, {}, []), { head, number, green } = propose(s, 'mine', { 'rota.yaml': '# mine\n' }), me = await s.visitor('an-owner'), id = `company-org/${number}`
    green(); await s.approval.round(); await me.no(id, 'by mistake')
    await withKeys(s, 'an-owner'); await s.approval.round()
    assert.equal(s.github.check('company-org', head).conclusion, 'failure')
    assert.match((await me.page(id)).text, /A new commit asks everybody again\./)
    const next = s.github.push('company-org', 'mine', 'an-owner', { 'rota.yaml': '# mine, again\n' })
    s.github.green('company-org', next, 'repository'); await s.approval.round()
    assert.equal(s.github.check('company-org', next).conclusion, 'neutral')
  })
  test('a second real person joins: from their key on each change waits for somebody else, and nobody has to switch anything', async t => {
    const s = await building(t), title = (head: string): unknown => s.github.check('company-org', head).output.title
    const joins = propose(s, 'joins', { 'strong-accounts.yaml': 'github: {platform: an-owner, security: another-owner}\n' }), early = propose(s, 'early', { 'rota.yaml': '# early\n' })
    joins.green(); early.green(); await s.approval.round()
    assert.equal(s.github.check('company-org', joins.head).conclusion, 'neutral')
    s.github.merge('company-org', joins.number); s.approval.around.forget(); await s.approval.round()
    assert.deepEqual([past(s), title(early.head)], [[], 'an-owner wrote it. No yes is needed while one person builds this. No second person.'], 'they stand in the file, and have no key yet')
    await withKeys(s, 'another-owner'); await s.approval.round()
    const late = propose(s, 'late', { 'rota.yaml': '# late\n' }); late.green(); await s.approval.round()
    for (const { head } of [early, late]) assert.deepEqual([s.github.check('company-org', head).status, title(head)], ['in_progress', 'an-owner wrote it. another-owner can say yes.'])
  })
})

describe('A change that would leave one real person alone', () => {
  const two = { 'strong-accounts.yaml': 'github: {platform: an-owner, security: another-owner}\n' }
  const start = async (t: any) => {
    const s = await begin(t, two)
    for (const name of ['an-owner', 'another-owner']) {
      const visit = await s.visitor(name), key = s.key(name)
      await visit.ask('POST', '/keys/add', key.register(JSON.parse((await visit.ask('POST', '/keys/ask', {})).text)))
      const { id } = s.approval.passkeys.waiting()[0]!
      s.approval.passkeys.confirm(id, { account: 'the console', what: s.approval.passkeys.confirmText(id) })
    }
    s.approval.around.forget()
    return s
  }
  test('Fewer real people', async t => {
    const s = await start(t), head = s.github.push('company-org', 'pave/R-9', PAVE, { 'strong-accounts.yaml': 'github: {platform: an-owner, security: no second person}\n' })
    s.github.green('company-org', head, 'repository')
    const n = s.github.pull('company-org', 'pave/R-9', PAVE, { body: 'Asked by: an-owner' })
    await s.approval.round()
    assert.match(s.github.check('company-org', head).output.title, /have to say yes both, because afterwards one of them is alone/)
    await (await s.visitor('another-owner')).yes(`company-org/${n}`, s.key('another-owner'))
    assert.equal(s.github.check('company-org', head).status, 'in_progress')
    await (await s.visitor('an-owner')).yes(`company-org/${n}`, s.key('an-owner'))
    assert.equal(s.github.check('company-org', head).conclusion, 'success')
  })
  test('the note does not come back when the service begins again with nothing', async t => {
    const s = await start(t)
    assert.equal((await s.approval.around.now()).alone, false)
    const again = await begin(t, two), visit = await again.visitor('an-owner'), key = again.key('an-owner')
    await again.approval.round()
    await visit.ask('POST', '/keys/add', key.register(JSON.parse((await visit.ask('POST', '/keys/ask', {})).text)))
    const { id } = again.approval.passkeys.waiting()[0]!
    again.approval.passkeys.confirm(id, { account: 'the console', what: again.approval.passkeys.confirmText(id) })
    again.approval.around.forget()
    assert.deepEqual([(await again.approval.around.now()).real, (await again.approval.around.now()).alone], [['an-owner'], false])
  })
})

describe('A practice app', () => {
  test('its changes need nobody, but a door to outsiders does', async t => {
    const TEA = 'product-api-practice-tea', s = await begin(t, { 'repositories.yaml': `${TEA}: checkout\n` })
    s.github.repo(TEA, { 'app.yaml': 'name: practice-tea\ncomponents:\n  api: {type: api}\n' })
    const one = s.change('an-owner', 'one', { 'src/a.ts': 'a\n' }, TEA), two = s.change('an-owner', 'two', { 'app.yaml': 'name: practice-tea\ncomponents:\n  api: {type: api, openTo: {public: [read]}}\n' }, TEA)
    const three = s.change('an-owner', 'three', { 'app.yaml': 'name: practice-tea\ncomponents:\n  api: {type: api, calls: [partner/bank]}\n' }, TEA)
    await s.approval.round()
    assert.deepEqual([one, two, three].map(c => s.github.check(TEA, c.head).conclusion ?? s.github.check(TEA, c.head).status), ['neutral', 'in_progress', 'in_progress'])
    assert.match(s.github.check(TEA, two.head).output.title, /Amara or Daniel can read the line that/)
  })
  test('A repository that only looks like practice is none: the name of the app in company-org counts, whatever its repository is called', async t => {
    const s = await begin(t, { 'repositories.yaml': `product-api-practice-tea: {team: checkout, was: ${older('product-api-practice-tea')[1]}}\nproduct-api-refunds: checkout\n` }), says = (name: string, head: string): string => { const c = s.github.check(name, head); return `${c.conclusion ?? c.status}: ${c.output.title}` }
    const names = ['product-api-practice-tea', 'practice-evil', 'product-api-practice-other', 'product-web-loyalty'], heads = names.map(name => { s.github.repo(name); return s.change('an-owner', 'one', { 'src/a.ts': 'a\n' }, name).head })
    await s.approval.round()
    assert.equal(says(names[0]!, heads[0]!), 'neutral: Practice: an-owner wrote it. This is a practice app.')
    for (const [n, name] of names.entries()) if (n > 0) assert.match(says(name, heads[n]!), /^in_progress: /, name)
    // Its door to outsiders still needs Security.
    const door = s.change('an-owner', 'two', { 'app.yaml': 'name: practice-tea\ncomponents:\n  api: {type: api, openTo: {public: [read]}}\n' }, names[0]!)
    await s.approval.round()
    assert.match(says(names[0]!, door.head), /^in_progress: .*Amara or Daniel can read the line that/)
  })
  test('what an agent wrote is no practice: two of us read it, here as in every other app', async t => {
    const TEA = 'product-api-practice-tea', s = await begin(t, { 'repositories.yaml': `${TEA}: checkout\nproduct-api-refunds: checkout\n` }), says = (app: string, head: string) => s.github.check(app, head).output.title
    s.github.repo(TEA, { 'app.yaml': 'name: practice-tea\n' })
    const put = (app: string, branch: string, body: string) => { const head = s.github.push(app, branch, PAVE, { 'tests/a.test.ts': `${branch}\n` }); s.github.green(app, head, 'app'); return { app, head, id: `${app}/${s.github.pull(app, branch, PAVE, { body })}` } }
    const line = 'An agent wrote this: upkeep. Elin Berg answers for it, and Checkout decides.\n\n**Why.** The checks fail on a pull request of Dependabot.'
    const both = [put(TEA, 'pave/R-7', line), put('product-api-refunds', 'pave/R-8', line)], bare = put(TEA, 'pave/R-9', 'A small change')
    await s.approval.round()
    const sofia = await s.visitor('sofia-marques'), yuki = await s.visitor('yuki-tanaka')
    for (const { app, head, id } of both) {
      assert.equal(says(app, head), 'The agent upkeep wrote it. 2 of Sofia, Yuki, Leila, Owen, Marta, Ravi and Chloe can read it.')
      await sofia.yes(id, s.key('sofia-marques'))
      assert.deepEqual([s.github.check(app, head).status, says(app, head)], ['in_progress', 'The agent upkeep wrote it. Yuki, Leila, Owen, Marta, Ravi or Chloe can read it.'])
      await assert.rejects(sofia.yes(id, s.key('sofia-marques')), /You have said yes already/)
      await yuki.yes(id, s.key('yuki-tanaka'))
      assert.deepEqual([s.github.check(app, head).conclusion, says(app, head)], ['neutral', 'Rehearsal: The agent upkeep wrote it, Sofia and Yuki read it.'])
    }
    // Whoever takes that line out of the request wins nothing.
    assert.deepEqual([s.github.check(TEA, bare.head).status, says(TEA, bare.head).startsWith('Pave has not told us yet who asked for it.')], ['in_progress', true])
  })
  test('the copy of dependabot.yml passes only when it is the one that company-org has', async t => {
    const s = await begin(t)
    s.github.push('company-org', 'main', PAVE, { 'settings/dependabot.yml': '# why\nversion: 2\nupdates:\n  - {package-ecosystem: npm, directory: /}\n  - {package-ecosystem: docker, directory: /}\n' })
    const put = (branch: string, text: string) => { const head = s.github.push('product-api-refunds', branch, PAVE, { '.github/dependabot.yml': text }); s.github.green('product-api-refunds', head, 'app'); s.github.pull('product-api-refunds', branch, PAVE); return head }
    const right = put('pave/R-1', 'version: 2\nupdates:\n  - {package-ecosystem: docker, directory: /}\n'), wrong = put('pave/R-2', 'version: 2\nregistries: {a: {url: evil.example}}\nupdates:\n  - {package-ecosystem: docker, directory: /}\n')
    await s.approval.round()
    assert.deepEqual([s.github.check('product-api-refunds', right).conclusion, s.github.check('product-api-refunds', wrong).status], ['success', 'in_progress'])
  })
})

describe('A new passkey', () => {
  /** A person at the page, and a passkey of code that a test makes for them. */
  const make = async (s: Awaited<ReturnType<typeof begin>>, name: string, seed = SEED) => {
    const v = await s.visitor(name), key = s.key(name, seed), before = new Set(s.approval.passkeys.waiting().map(k => k.id))
    await v.ask('POST', '/keys/add', key.register(JSON.parse((await v.ask('POST', '/keys/ask', {})).text)))
    await s.approval.newKeys.round()
    return { v, key, id: s.approval.passkeys.waiting().find(k => !before.has(k.id))!.id }
  }
  const issues = (s: Awaited<ReturnType<typeof begin>>): any[] => s.github.repos.get('security-guardrails')!.issues

  test('its owner is told at once, and the issue closes when it counts', async t => {
    const s = await begin(t), one = await make(s, 'an-owner'), [issue, ...more] = issues(s)
    assert.deepEqual([more.length, issue.title, issue.assignees, issue.state], [0, 'A new passkey waits for its yes', ['an-owner'], 'open'])
    assert.match(issue.body, new RegExp(`signed in as @an-owner made a new passkey .* begins with \`${one.id.slice(0, 12)}\`\\. It counts for nothing yet\\.`))
    assert.match(issue.body, /not you\?\*\* Then somebody else has your sign-in\. Press the button here at once: http:\/\/approve\.pavedroads\.localhost:7080\/not-me\/key/)
    await s.approval.round()
    assert.equal(issues(s).length, 1, 'once')
    s.approval.passkeys.confirm(one.id, { account: 'the console', what: s.approval.passkeys.confirmText(one.id) })
    await s.approval.round(); await s.approval.round()
    assert.deepEqual([issues(s)[0].state, issues(s)[0].said], ['closed', ['Somebody confirmed it at the console of the approval machine. The passkey counts now.']])
  })
  test('an issue of a stranger with its number is not ours: its owner is told all the same', async t => {
    const s = await begin(t), v = await s.visitor('an-owner'), made: any = s.key('an-owner', SEED).register(JSON.parse((await v.ask('POST', '/keys/ask', {})).text))
    // Whoever makes a passkey knows its number before we do.
    issues(s).push({ number: 1, state: 'open', title: 'A question', user: account('a-stranger'), assignees: [], labels: [], body: `<!-- new passkey ${made.id.slice(0, 12)} -->` })
    await v.ask('POST', '/keys/add', made); await s.approval.newKeys.round()
    assert.deepEqual(issues(s).map(i => [i.title, i.assignees]), [['A question', []], ['A new passkey waits for its yes', ['an-owner']]])
  })
  test('GitHub gives the issue to nobody under this name: it opens all the same, and holds up no other', async t => {
    const s = await begin(t)
    s.github.unknown.add('an-owner')
    await make(s, 'an-owner'); await make(s, 'another-owner')
    assert.deepEqual(issues(s).map(i => i.assignees), [[], ['another-owner']])
  })
  test('whoever is asked and has no passkey that counts reads what to do next', async t => {
    const s = await begin(t), { number } = s.change('sofia-marques'), v = await s.visitor('an-owner')
    await s.approval.round()
    const page = async (path: string): Promise<string> => (await v.ask('GET', path)).text
    assert.match(await page(`/requests/product-api-refunds/${number}`), /You are asked, and you have no passkey here yet\. <a href="\/keys">Make one first<\/a>/)
    assert.doesNotMatch(await page(`/requests/product-api-refunds/${number}`), /id="yes"/)
    const { id } = await make(s, 'an-owner')
    assert.match(await page(`/requests/product-api-refunds/${number}`), /You are asked, and your passkey waits until somebody has confirmed it/)
    assert.match(await page('/keys'), /Nobody who may confirm yours has a passkey that counts, so nobody can do it on this page\. .*the two commands/)
    s.approval.passkeys.confirm(id, { account: 'the console', what: s.approval.passkeys.confirmText(id) })
    assert.match(await page(`/requests/product-api-refunds/${number}`), /id="yes"/)
    assert.doesNotMatch(await page('/keys'), /class="state waits"/)
  })
  test('the second real person reads that the first one can confirm their passkey, and hears nothing of the console or of somebody invented', async t => {
    const s = await begin(t, played({ 'strong-accounts.yaml': 'github: {platform: an-owner, security: another-owner}\n' })), reads = async (name: string): Promise<string> => (await (await s.visitor(name)).ask('GET', '/keys')).text
    const first = await make(s, 'an-owner'), second = await make(s, 'another-owner')
    for (const name of ['an-owner', 'another-owner']) assert.match(await reads(name), /Nobody who may confirm yours has a passkey that counts, so nobody can do it on this page/, name)
    s.approval.passkeys.confirm(first.id, { account: 'the console', what: s.approval.passkeys.confirmText(first.id) }); s.approval.around.again()
    assert.match(await reads('another-owner'), /Yours counts for nothing until somebody from Security has confirmed it\. Call them: an-owner\./)
    await s.approval.round(); s.approval.passkeys.suspend('sofia-marques')
    assert.match(await reads('sofia-marques'), /Call them: Amara or Daniel\./, 'whoever is played calls somebody played')
    const amara = await reads('amara-mensah')
    assert.deepEqual([/Passkeys of others that wait for Security/.test(amara), amara.includes(second.id), (await reads('an-owner')).includes(second.id)], [true, false, true], 'nobody played confirms the passkey of a real person, so they see no button for it')
    const id = `/keys/${second.id}`, said = await first.v.ask('POST', `${id}/confirm`, first.key.answer(JSON.parse((await first.v.ask('POST', `${id}/ask`, {})).text)))
    assert.deepEqual([said.status, (await s.approval.around.now()).real], [200, ['an-owner', 'another-owner']], 'and that is so')
  })
  test('the only passkey that counts belongs to somebody who may not confirm another one, or was taken back a moment ago: then the page leads to the console', async t => {
    const CONSOLE = /Nobody who may confirm yours has a passkey that counts, so nobody can do it on this page/, reads = async (s: Awaited<ReturnType<typeof begin>>, name: string): Promise<string> => (await (await s.visitor(name)).ask('GET', '/keys')).text
    const s = await begin(t, workFiles()); await withKeys(s, 'leila-haddad'); await make(s, 'amara-mensah'); s.approval.around.again()
    assert.deepEqual((await s.approval.around.now()).real, ['leila-haddad']); assert.match(await reads(s, 'amara-mensah'), CONSOLE)
    const one = await begin(t, played()); await withKeys(one, 'an-owner'); one.approval.around.again()
    assert.deepEqual((await one.approval.around.now()).real, ['an-owner']); one.approval.passkeys.suspend('an-owner')
    assert.match(await reads(one, 'an-owner'), CONSOLE)
  })
  test('somebody who may confirm it has more than one account, or uses the second one now: the page names them, and they can', async t => {
    const reads = async (s: Awaited<ReturnType<typeof begin>>, name: string): Promise<string> => (await (await s.visitor(name)).ask('GET', '/keys')).text
    const left = played({ 'accounts.yaml': 'another-owner: 12\nowners-second: {number: 13, person: an-owner}\n', 'strong-accounts.yaml': 'github: {platform: owners-second, security: another-owner}\n' })
    for (const [org, has, waits, called] of [[left, 'owners-second', 'another-owner', /Call them: an-owner\./], [workFiles({ 'teams/security.yaml': teamText('security', () => 'leilas-second: security', false) }), 'leilas-second', 'owen-price', /Call them: Leila\./]] as const) {
      const s = await begin(t, org); await withKeys(s, has); const { id } = await make(s, waits); s.approval.around.again()
      assert.match(await reads(s, waits), called, waits)
      assert.equal((await (await s.visitor(has)).ask('POST', `/keys/${id}/ask`, {})).status, 200, 'and that is so')
    }
  })
  test('a passkey is confirmed while GitHub is silent: every page still opens, also the one for a bad hour', async t => {
    const s = await begin(t, played()), first = await make(s, 'an-owner')
    s.approval.passkeys.confirm(first.id, { account: 'the console', what: s.approval.passkeys.confirmText(first.id) }); await s.approval.round()
    const second = await make(s, 'owners-second'), open = async (): Promise<number[]> => Promise.all(['/', '/keys', '/hurry', '/hurry/block', '/not-me/key'].map(async path => (await first.v.ask('GET', path)).status)), now = Date.now.bind(Date)
    s.github.down = true; const later = t.mock.method(Date, 'now', () => now() + 60_000); t.mock.method(console, 'error', () => {})
    assert.deepEqual(await open(), [200, 200, 200, 200, 200])
    const id = `/keys/${second.id}`, said = await first.v.ask('POST', `${id}/confirm`, first.key.answer(JSON.parse((await first.v.ask('POST', `${id}/ask`, {})).text)))
    assert.equal(said.status, 200)
    assert.deepEqual(await open(), [200, 200, 200, 200, 200])
    later.mock.restore()
  })
  test('the passkey of the second real person counts while GitHub is silent: from that moment on nobody is alone any more', async t => {
    const s = await begin(t, played()), first = await make(s, 'an-owner'), { around, keep, passkeys } = s.approval
    passkeys.confirm(first.id, { account: 'the console', what: passkeys.confirmText(first.id) }); await s.approval.round()
    keep.setFact(`agreed company-org ${s.github.push('company-org', 'main', 'an-owner', { 'strong-accounts.yaml': 'github: {platform: an-owner, security: another-owner}\n' })}`, 'read'); around.again(); await s.approval.round()
    const second = await make(s, 'another-owner'), alone = async (): Promise<unknown[]> => { const { alone, real } = await around.now(); return [alone, real, Boolean(keep.fact('second person'))] }, now = Date.now.bind(Date), id = `/keys/${second.id}`
    assert.deepEqual(await alone(), [true, ['an-owner'], false])
    s.github.down = true; const later = t.mock.method(Date, 'now', () => now() + 60_000); t.mock.method(console, 'error', () => {})
    assert.equal((await first.v.ask('POST', `${id}/confirm`, first.key.answer(JSON.parse((await first.v.ask('POST', `${id}/ask`, {})).text)))).status, 200)
    assert.deepEqual(await alone(), [false, ['an-owner', 'another-owner'], true])
    passkeys.suspend('another-owner'); assert.deepEqual(await alone(), [false, ['an-owner'], true], 'and nobody is again')
    later.mock.mockImplementation(() => now() + 3_700_000); await assert.rejects(around.now(), 'after an hour of silence it says nothing at all')
    later.mock.restore()
  })
  test('GitHub falls silent right after a yes to a commit on main has counted: every page still opens', async t => {
    const s = await begin(t, played()); await withKeys(s, 'an-owner'); await s.approval.round(); s.approval.keep.setFact('first key', 'today'); await s.approval.round()
    const commit = s.github.push('company-org', 'main', 'an-owner', { 'accounts.yaml': 'an-owner: 11\nowners-second: {number: 13, person: an-owner}\n' }), me = await s.visitor('an-owner'), { keep } = s.approval, set = keep.setFact.bind(keep), now = Date.now.bind(Date)
    s.approval.around.again(); await s.approval.round(); t.mock.method(console, 'error', () => {})
    keep.setFact = (name, value) => { set(name, value); if (name.startsWith('agreed company-org')) s.github.down = true }
    assert.equal(await me.yes(`company-org/${commit}`, s.key('an-owner')), 'Yes. It goes on now, and you can close this page.')
    const later = t.mock.method(Date, 'now', () => now() + 60_000)
    for (const path of ['/', '/keys', '/hurry', '/hurry/block']) assert.equal((await me.ask('GET', path)).status, 200, path)
    later.mock.restore()
  })
  test('a played one whose passkey waits reads whom to call', async t => {
    const s = await begin(t, played()), v = await s.visitor('sofia-marques')
    await s.approval.round()
    s.approval.passkeys.suspend('sofia-marques')
    assert.match((await v.ask('GET', '/keys')).text, /Yours counts for nothing until somebody from Security has confirmed it\. Call them: [A-Z][a-z]+/)
  })
  test('GitHub is silent for a while: its owner is told as soon as it answers', async t => {
    const s = await begin(t)
    await s.approval.round()
    s.github.down = true
    const one = await make(s, 'an-owner')
    assert.equal(issues(s).length, 0)
    s.github.down = false
    await s.approval.newKeys.round()
    assert.match(issues(s)[0].body, new RegExp(one.id.slice(0, 12)))
  })
  test('the old one goes when the new one counts, and never the last one', async t => {
    const s = await begin(t), one = await make(s, 'an-owner'), { v } = one, { passkeys } = s.approval
    const page = async (): Promise<number> => ((await v.ask('GET', '/keys')).text.match(/class="quiet away"/g) ?? []).length
    assert.equal(await page(), 1, 'one that nobody has confirmed can go')
    passkeys.confirm(one.id, { account: 'the console', what: passkeys.confirmText(one.id) })
    assert.equal(await page(), 0)
    assert.match((await v.ask('POST', `/keys/${one.id}/away`, {})).text, /your only passkey that counts/)
    const two = await make(s, 'an-owner', 'a new laptop')
    passkeys.confirm(two.id, { account: 'an-owner', what: passkeys.confirmText(two.id) })
    assert.equal(await page(), 2)
    const asked = JSON.parse((await v.ask('POST', `/keys/${one.id}/away-ask`, {})).text)
    assert.notEqual((await v.ask('POST', `/keys/${one.id}/away`, {})).status, 200, 'one that counts goes with a touch only')
    assert.match((await v.ask('POST', `/keys/${one.id}/away`, two.key.answer(asked))).text, /This passkey is gone/)
    assert.deepEqual(passkeys.keysOf('an-owner', true).map(k => k.id), [two.id])
    const other = await s.visitor('sofia-marques')
    assert.equal((await other.ask('POST', `/keys/${two.id}/away`, {})).status, 404, 'nobody takes away the passkey of somebody else')
    const three = await make(s, 'an-owner', 'a thief')
    assert.match((await v.ask('POST', `/keys/${three.id}/away`, {})).text, /This passkey is gone/)
    await s.approval.newKeys.round()
    assert.deepEqual(issues(s).at(-1).said, ['This passkey is gone. Nobody can say yes with it.'])
  })
})

describe('The first two minutes after a start', () => {
  test('the page says that it is still looking, and not that nothing waits', async t => {
    const s = await begin(t, played()), { number } = s.change('an-owner'), sofia = await s.visitor('sofia-marques')
    assert.match((await sofia.ask('GET', '/')).text, /<h1>We are still looking<\/h1>\n<p>We have just started\. In two minutes everything that waits for you stands here\.<\/p>/)
    assert.equal((await sofia.page(`product-api-refunds/${number}`)).status, 200, 'a request that somebody names is looked up at once')
    await s.approval.round()
    assert.match((await sofia.ask('GET', '/')).text, /<h1>One request waits for you<\/h1>/)
  })
})

test('the round leaves the private repository of the findings alone', async t => {
  const s = await begin(t, played()); s.github.repo('security-scanning-results').private = true
  await s.approval.round()
  assert.deepEqual(['product-api-refunds', 'security-scanning-results'].map(name => s.github.asked.some(one => one.includes(`/pavedroads/${name}/`))), [true, false])
})

describe('The health of the page', () => {
  test('a page that has just started is well, and one that has not looked round for five minutes is not', async t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-28T09:00:00Z') })
    const s = await begin(t), health = async () => (await (await fetch(`${s.at}/health`)).json() as { ok: boolean, lastRound: string | null })
    assert.deepEqual(await health(), { ok: true, lastRound: null }, 'its first round takes a minute or two, and the page opens meanwhile')
    t.mock.timers.setTime(Date.parse('2026-12-28T09:05:01Z'))
    assert.equal((await health()).ok, false, 'no round ended in five minutes')
    await s.approval.round()
    assert.deepEqual(await health(), { ok: true, lastRound: '2026-12-28T09:05:01.000Z' })
    t.mock.timers.setTime(Date.parse('2026-12-28T09:10:02Z'))
    assert.equal((await health()).ok, false, 'the rounds stopped')
  })
})
