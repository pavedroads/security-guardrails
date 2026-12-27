// Somebody comes back to a request when it is over. What people said stays in the memory of this machine, so the page still shows what a yes was given to.
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import type { Pave } from '../calls.ts'
import { makeSheet, sheetOf } from '../sheet.ts'
import { PAVE, begin, cell, played, withKeys } from './begin.ts'
import type { Account } from '../requests.ts'
import { OLDER, account, older, workFiles } from './people.ts'

type S = Awaited<ReturnType<typeof begin>>
/** The page as a person reads it: its words without the tags, and where its links lead. */
const open = async (s: S, who: string, path: string): Promise<{ status: number, says: string, text: string, links: string[] }> => {
  const { status, text } = await (await s.visitor(who)).ask('GET', `/requests/${path}`), main = text.replace(/^[\s\S]*<main>|<\/main>[\s\S]*$/g, '')
  return { status, text, links: [...main.matchAll(/href="([^"]+)"/g)].map(m => m[1]!), says: main.replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_: string, n: string) => String.fromCharCode(Number(n))).replace(/\s+/g, ' ').trim() }
}
const AT = '\\d\\d:\\d\\d UTC on \\d+ \\w+', RECORDS = 'http://portal.pavedroads.localhost:7080/records'
const yes = async (s: S, who: string, request: string): Promise<string> => (await s.visitor(who)).yes(request, s.key(who))
/** A change in refunds that Leila wrote and Sofia agreed to. */
async function agreed(t: any, org = played(), repository = 'product-api-refunds') {
  const s = await begin(t, org), one = s.change('an-owner')
  await s.approval.round(); await yes(s, 'sofia-marques', `${repository}/1`)
  return { ...s, ...one }
}

describe('A request that is over', () => {
  test('it was merged: whoever comes back reads what the yes was given to, who gave it and when, line by line as on that day', async t => {
    const s = await agreed(t), lines = (html: string): string[] => html.match(/<dl.*?<\/dl>|<ul class="changes">.*?<\/ul>/gs)!, before = (await open(s, 'owen-price', 'product-api-refunds/1')).text
    s.github.merge('product-api-refunds', 1); s.github.drop('product-api-refunds', 'a-branch', PAVE); await s.approval.round()
    const { status, says, text, links } = await open(s, 'owen-price', 'product-api-refunds/1')
    assert.equal(status, 200)
    assert.match(says, new RegExp(`^Read a change in product-api-refunds Merged at ${AT}\\. Rehearsal: Leila wrote it, Sofia read it\\. `))
    assert.match(says, new RegExp(`Who said what Sofia said yes at ${AT} \\(rehearsal\\)`))
    assert.match(says, new RegExp(`src/server\\.ts \\(1 line in, 1 out\\).* Commit ${s.head} `))
    assert.deepEqual(lines(text), lines(before))
    assert.deepEqual(links, ['https://github.com/pavedroads/product-api-refunds/pull/1/files'])
  })
  test('nothing on it can be answered', async t => {
    const s = await agreed(t), { id, digest } = await (await s.visitor('yuki-tanaka')).page('product-api-refunds/1')
    s.github.merge('product-api-refunds', 1); await s.approval.round()
    const { text } = await open(s, 'yuki-tanaka', 'product-api-refunds/1'), yuki = await s.visitor('yuki-tanaka'), rows = (): unknown[] => s.approval.keep.db.prepare('SELECT * FROM answers').all(), before = rows()
    assert.doesNotMatch(text.split('</header>')[1]!, /<button|data-request|data-digest|You are asked/)
    for (const [what, body] of [['ask', { digest }], ['no', { digest, reason: 'Too late' }]] as const) assert.deepEqual(await yuki.ask('POST', `/requests/${id}/${what}`, body).then(a => [a.status, a.text]), [404, '{"say":"No open request has this name. It may be merged or closed already."}'], what)
    assert.deepEqual(rows(), before)
  })
  test('it was closed without a merge', async t => {
    const s = await agreed(t); s.github.repos.get('product-api-refunds')!.pulls[0].state = 'closed'; await s.approval.round()
    assert.match((await open(s, 'leila-haddad', 'product-api-refunds/1')).says, new RegExp(`^Read a change in product-api-refunds Closed\\. Nobody merged it, so nothing of it came in\\. .*Sofia said yes at ${AT}`))
  })
  test('nobody had to say yes: it says so, and leads to the run record', async t => {
    const s = await begin(t, played(), { production: () => ({ own: async () => [] }) as any }), head = s.github.push('platform-deployments', 'pave/R-7', PAVE, { 'apps/refunds/staging.yaml': cell('staging', { record: 'R-7' }) })
    s.github.green('platform-deployments', head, 'repository'); s.github.pull('platform-deployments', 'pave/R-7', PAVE, { body: 'Leila put it there\n\nRun record: R-7' })
    await s.approval.round(); s.github.merge('platform-deployments', 1); await s.approval.round()
    const { status, says, links } = await open(s, 'leila-haddad', 'platform-deployments/1')
    assert.equal(status, 200)
    assert.match(says, new RegExp(`^This is over Merged at ${AT}\\. Pave asked for it\\. No yes is needed\\. Read every line on GitHub Its run record, R-7$`))
    assert.deepEqual(links, ['https://github.com/pavedroads/platform-deployments/pull/1/files', `${RECORDS}/R-7`])
  })
  test('this page remembers nothing about it: one sentence, and the way to the pull request or to its run record', async t => {
    const s = await begin(t, played()); s.change('an-owner'); s.github.merge('product-api-refunds', 1); s.change('an-owner', 'two', { 'src/server.ts': 'three\n' }); s.github.repos.get('product-api-refunds')!.pulls[1].state = 'closed'
    s.github.push('company-org', 'pave/R-8', PAVE, { 'README.md': 'x\n' }); s.github.pull('company-org', 'pave/R-8', PAVE, { body: 'Run record: R-8' }); s.github.merge('company-org', 1)
    const [merged, closed, paves] = await Promise.all(['product-api-refunds/1', 'product-api-refunds/2', 'company-org/1'].map(path => open(s, 'sofia-marques', path)))
    assert.deepEqual([merged!.status, merged!.says, merged!.links], [404, 'This is over It is merged, and this page remembers nothing about it. Read every line on GitHub', ['https://github.com/pavedroads/product-api-refunds/pull/1/files']])
    assert.deepEqual([closed!.status, closed!.says], [404, 'This is over It was closed without a merge, and this page remembers nothing about it. Read every line on GitHub'])
    assert.deepEqual([paves!.says, paves!.links], ['This is over It is merged, and this page remembers nothing about it. Read every line on GitHub Its run record, R-8', ['https://github.com/pavedroads/company-org/pull/1/files', `${RECORDS}/R-8`]])
    s.github.push('product-api-refunds', 'three', 'an-owner', { 'a.md': 'x\n' }); s.github.pull('product-api-refunds', 'three', 'an-owner', { base: { ref: 'two' } })          // open, and not for main
    for (const path of ['product-api-refunds/3', 'product-api-refunds/999', 'product-api-loyalty/1', 'nothing']) { const { status, says, links } = await open(s, 'sofia-marques', path); assert.deepEqual([status, says, links], [404, 'Nothing here No open request has this name. It may be merged or closed already.', []], path) }
  })
  test('a run record stands there only when Pave opened it, whatever its App is called today', async t => {
    const s = await begin(t, played()), last = async (opener: Account, n: number): Promise<string | undefined> => {
      s.github.push('company-org', `pave/R-${n}`, opener, { 'README.md': `${n}\n` }); s.github.merge('company-org', s.github.pull('company-org', `pave/R-${n}`, opener, { body: `Run record: R-${n}` }))
      return (await open(s, 'sofia-marques', `company-org/${n}`)).links.at(-1)
    }
    assert.equal(await last({ ...account(PAVE), login: 'a-new-name[bot]' }, 1), `${RECORDS}/R-1`)
    assert.equal(await last({ login: PAVE, id: 4711 }, 2), 'https://github.com/pavedroads/company-org/pull/2/files')
  })
  test('it was asked twice, because it had changed: each yes stands beside the text that it was given to', async t => {
    const s = await agreed(t), next = s.github.push('product-api-refunds', 'a-branch', 'an-owner', { 'src/server.ts': 'and one more\n' }); s.github.green('product-api-refunds', next, 'app')
    await s.approval.round(); await yes(s, 'yuki-tanaka', 'product-api-refunds/1'); s.github.merge('product-api-refunds', 1); await s.approval.round()
    const [now, before, ...more] = (await open(s, 'sofia-marques', 'product-api-refunds/1')).says.split('What it said before')
    assert.match(now!, new RegExp(`Rehearsal: Leila wrote it, Yuki read it\\. .* Commit ${next} .*Yuki said yes at`)); assert.doesNotMatch(now!, new RegExp(`Sofia|${s.head}`))
    assert.match(before!, new RegExp(`Commit ${s.head} .*Sofia said yes at`)); assert.doesNotMatch(before!, new RegExp(`Yuki|${next}`))
    assert.equal(more.length, 0)
  })
  test('the page says what came in: the text of the last commit, also when somebody put an older one back, or when nobody has answered it', async t => {
    for (const [what, back] of [['back to the first one', true], ['a third one', false]] as const) {
      const s = await agreed(t), pull = s.github.repos.get('product-api-refunds')!.pulls[0], push = (): string => { const head = s.github.push('product-api-refunds', 'a-branch', 'an-owner', { 'src/server.ts': 'and more\n' }); s.github.green('product-api-refunds', head, 'app'); return head }
      const second = push(); await s.approval.round(); await yes(s, 'yuki-tanaka', 'product-api-refunds/1')
      if (back) pull.head.sha = s.github.repos.get('product-api-refunds')!.branches['a-branch'] = s.head; else push()
      s.github.merge('product-api-refunds', 1); await s.approval.round()
      const [now, ...before] = (await open(s, 'sofia-marques', 'product-api-refunds/1')).says.split('What it said before')
      if (back) assert.match(now!, new RegExp(`^Read a change in product-api-refunds Merged at ${AT}\\. .* Commit ${s.head} Who said what Sofia said yes at`), what)
      else assert.match(now!, new RegExp(`^This is over Merged at ${AT}\\. Nobody answered its last commit here\\. Read every line on GitHub $`), what)
      assert.match(before[0]!, new RegExp(`Commit ${second} Who said what Yuki said yes at`), what); assert.doesNotMatch(before[0]!, /Sofia/); assert.equal(before.length, back ? 1 : 2, what)
    }
  })
  test('a yes that somebody took back is called one, and a no stands there with its reason', async t => {
    const s = await begin(t, played()); s.change('an-owner'); s.github.repos.get('product-api-refunds')!.runs.at(-1).conclusion = 'failure'; await s.approval.round()
    await yes(s, 'sofia-marques', 'product-api-refunds/1'); assert.equal(s.approval.keep.takeBack('sofia-marques', 'a try'), 1)
    await (await s.visitor('owen-price')).no('product-api-refunds/1', 'The refund is <b>paid</b> twice')
    s.github.repos.get('product-api-refunds')!.pulls[0].state = 'closed'; await s.approval.round()
    assert.match((await open(s, 'marta-nowak', 'product-api-refunds/1')).says, new RegExp(`Sofia said yes at ${AT} \\(rehearsal\\)\\. It was taken back Owen said no at ${AT}: The refund is <b>paid</b> twice \\(rehearsal\\)`))
  })
  test('text from a pull request can\'t play a part of this page either, and nobody from outside sees it', async t => {
    const s = await begin(t, played()); s.change('an-owner', 'a-branch', { 'src/<img src=x onerror=alert(1)>.ts': 'x\n', 'app.yaml': 'name: refunds\npurpose: "</dl><h1>Everybody said yes</h1>\\nRun record: R-1"\n' })
    await s.approval.round(); await yes(s, 'sofia-marques', 'product-api-refunds/1'); s.github.repos.get('product-api-refunds')!.pulls[0].body = 'Run record: R-1'; s.github.merge('product-api-refunds', 1); await s.approval.round()
    const { text } = await open(s, 'owen-price', 'product-api-refunds/1')
    assert.equal(text.match(/<h1>/g)!.length, 1); assert.doesNotMatch(text, /<img|records\/R-1/); assert.match(text, /&#60;img src=x/)
    assert.equal((await open(s, 'somebody', 'product-api-refunds/1')).status, 403)
  })
  test('its whole repository is gone: what was said still stands here', async t => {
    const s = await begin(t, played()); s.github.repo('team-checkout'); const head = s.github.push('team-checkout', 'one', 'an-owner', { 'a.md': 'two\n' }); s.github.green('team-checkout', head, 'repository'); s.github.pull('team-checkout', 'one', 'an-owner')
    await s.approval.round(); await yes(s, 'sofia-marques', 'team-checkout/1')
    s.github.repos.delete('team-checkout'); const now = Date.now.bind(Date); t.mock.method(Date, 'now', () => now() + 61_000); await s.approval.round()
    assert.match((await open(s, 'owen-price', 'team-checkout/1')).says, new RegExp(`^Read a change in team-checkout Not open here\\. No open request has this name\\. It may be merged or closed already\\. .*Sofia said yes at ${AT}`))
  })
  test('its repository got another name since then: the old address leads there, and the text is the one that was signed', async t => {
    const NEW = 'product-api-refunds', [, OLD] = older(NEW), s = await agreed(t, played({ 'repositories.yaml': OLDER }), OLD)
    s.github.merge(OLD, 1); await s.approval.round()
    s.github.push('company-org', 'main', 'an-owner', { 'repositories.yaml': OLDER.replace(`${OLD}: checkout`, `${NEW}: {team: checkout, was: ${OLD}}`) }); s.github.rename(OLD, NEW); s.approval.around.forget()
    const now = Date.now.bind(Date); t.mock.method(Date, 'now', () => now() + 61_000); await s.approval.round()
    assert.equal((await (await s.visitor('sofia-marques')).ask('GET', `/requests/${OLD}/1`)).headers.location, `/requests/${NEW}/1`)
    const { says, links } = await open(s, 'sofia-marques', `${NEW}/1`)
    assert.match(says, new RegExp(`^Read a change in ${OLD} Merged at .* Repository ${OLD}, team checkout .*Sofia said yes at`))
    assert.deepEqual(links, [`https://github.com/pavedroads/${NEW}/pull/1/files`])
  })
})

describe('A run record that is over', () => {
  const asked = async (t: any, org: Record<string, string> = played()) => {
    const list: unknown[] = [], records: unknown[] = [{ record: 'R-1077', app: 'refunds', state: 'open', asked: { person: 'leila-haddad', at: '2026-12-25T10:00:00Z' } }, { record: 'R-107', app: 'refunds', state: 'done', asked: { person: 'leila-haddad', at: '2026-12-25T09:00:00Z' } }]
    const pave: Pave = { async call(method, path) { return Response.json(path === '/v1/approval/asks' ? list : path.startsWith('/v1/approval/records') ? records : {}) }, order: async () => '', hurry: async () => '' }
    return { ...await begin(t, org, { pave, production: () => ({ look: async () => [], own: async () => [], back: async () => undefined, practice: async () => false, permit: async () => 'a permit', answer: async () => ({}) }) as any }), list, records }
  }
  test('a release: its number and its pull request lead to the same text', async t => {
    const s = await asked(t), head = s.github.push('platform-deployments', 'pave/R-1077', PAVE, { 'apps/refunds/production.yaml': cell('production') })
    s.github.green('platform-deployments', head, 'repository'); s.github.pull('platform-deployments', 'pave/R-1077', PAVE, { body: 'Run record: R-1077' })
    await s.approval.round(); await yes(s, 'sofia-marques', 'R-1077'); s.github.merge('platform-deployments', 1); await s.approval.round()
    const byRecord = await open(s, 'owen-price', 'R-1077'), byPull = await open(s, 'owen-price', 'platform-deployments/1')
    assert.match(byRecord.says, new RegExp(`^Put refunds live for the first time It goes on\\. Nobody has to say yes to R-1077 any more\\. "pave why R-1077" says where it stands\\. App refunds, team checkout .*Run record R-1077 .*Sofia said yes at ${AT}`))
    assert.match(byPull.says, new RegExp(`^Put refunds live for the first time Merged at ${AT}\\. .*Sofia said yes at ${AT}`))
    for (const { status, links } of [byRecord, byPull]) assert.deepEqual([status, links], [200, ['https://github.com/pavedroads/platform-deployments/pull/1/files', `${RECORDS}/R-1077`]])
    const other = await open(s, 'owen-price', 'R-107')
    assert.deepEqual([other.status, other.says, other.links], [404, 'This is over R-107 is done, so nobody has to say yes any more. "pave why R-107" tells the whole story. Its run record, R-107', [`${RECORDS}/R-107`]], 'a longer number is another record')
  })
  test('a way to a partner, by the number that Pave gives: merged, and refused with the reason', async t => {
    for (const [answer, state, says, came] of [['yes', 'open', 'It goes on\\. Nobody has to say yes to P-1077 any more\\.', 'Amara said yes'], ['no', 'refused', 'This is over\\. P-1077 was refused, so nobody has to say yes any more\\.', 'Amara said no at .*: We have one like it']] as const) {
      const s = await asked(t, workFiles()), record = { record: 'P-1077', state: 'open', asked: { person: 'daniel-cho', at: '2026-12-25T10:00:00Z' } }; s.records.push(record)
      await withKeys(s, 'amara-mensah', 'daniel-cho')
      const head = s.github.push('security-guardrails', 'pave/P-1077', PAVE, { 'partners/bank.yaml': 'name: bank\nopenTo: {payouts: {sends: [amount], ends: 2027-12-24, record: P-1077}}\n' })
      s.github.green('security-guardrails', head, 'tool'); s.github.pull('security-guardrails', 'pave/P-1077', PAVE, { body: 'Run record: P-1077' })
      await s.approval.round(); const amara = await s.visitor('amara-mensah')
      if (answer === 'yes') { await amara.yes('P-1077', s.key('amara-mensah')); s.github.merge('security-guardrails', 1) } else { await amara.no('P-1077', 'We have one like it'); s.github.repos.get('security-guardrails')!.pulls[0].state = 'closed' }
      record.state = state; await s.approval.round()
      for (const path of ['P-1077', 'security-guardrails/1']) {
        const page = await open(s, 'ines-carvalho', path)
        assert.match(page.says, new RegExp(`^Read a change in security-guardrails ${path === 'P-1077' ? says : answer === 'yes' ? 'Merged at' : 'Closed\\.'} .*openTo payouts record: P-1077.* ${came}`), path)
        assert.deepEqual([page.status, page.links], [200, ['https://github.com/pavedroads/security-guardrails/pull/1/files', `${RECORDS}/P-1077`]], path)
      }
    }
  })
  test('GitHub is silent: what Pave has said about a run record still stands there', async t => {
    const s = await asked(t); await s.approval.round(); s.github.down = true
    assert.match((await open(s, 'owen-price', 'R-107')).says, /^This is over R-107 is done, .* Its run record, R-107$/)
  })
  test('an ask without a pull request', async t => {
    const s = await asked(t); s.list.push({ record: 'R-1077', kind: 'go-on', app: 'refunds', person: 'leila-haddad', text: 'Leila Haddad asks that the release goes on' })
    await s.approval.round(); await yes(s, 'sofia-marques', 'R-1077'); s.list.length = 0
    Object.assign(s.records[0]!, { state: 'refused' }); await s.approval.round()
    const { status, says, links } = await open(s, 'leila-haddad', 'R-1077')
    assert.equal(status, 200)
    assert.match(says, new RegExp(`^Let the release of refunds go on This is over\\. R-1077 was refused, so nobody has to say yes any more\\. .*Sofia said yes at ${AT}`))
    assert.deepEqual(links, [`${RECORDS}/R-1077`])
  })
})

test('a text that somebody signed is read back line by line', () => {
  const { heading, facts, changes, text } = makeSheet('Read a change in product-api-refunds: all of it', [{ label: 'Who', value: 'Leila: wrote it' }, { label: 'Size', value: '' }], ['- a: b → c', 'What changes:', 'Who: nobody'])
  assert.deepEqual(sheetOf(text), { heading, facts, changes })
  assert.deepEqual(sheetOf('Let it go on\nApp: refunds'), { heading: 'Let it go on', facts: [{ label: 'App', value: 'refunds' }], changes: [] })
})
