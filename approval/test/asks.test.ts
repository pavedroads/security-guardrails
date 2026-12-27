import assert from 'node:assert/strict'
import { generateKeyPairSync, sign as ecdsa, verify } from 'node:crypto'
import { describe, test } from 'node:test'
import { askRequest } from '../asks.ts'
import type { Pave } from '../calls.ts'
import { openLooks } from '../counter.ts'
import { production, readPermits } from '../production.ts'
import { pae } from '../statement.ts'
import { ADDRESS, PAVE, begin, cell, played, withKeys } from './begin.ts'
import { fakeRegistry } from './fake-registry.ts'
import { OLDER, REPOSITORIES, company, older, workFiles } from './people.ts'

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), pem = publicKey.export({ type: 'spki', format: 'pem' }) as string
const key = { sign: async (bytes: Buffer) => ecdsa('sha256', bytes, privateKey), publicKey: async () => pem }
const SEALED = `sha256:${'8c1f03a97be24d56'.padEnd(64, '0')}`
const asks = {
  secret: { record: 'R-1107', kind: 'secret', app: 'refunds', team: 'checkout', person: 'leila-haddad', text: 'Leila Haddad sets CARD_PROCESSOR_KEY of refunds/sender in production', environment: 'production', secret: 'sender/CARD_PROCESSOR_KEY', sealed: SEALED },
  run: { record: 'R-1103', kind: 'run', app: 'refunds', person: 'owen-price', text: 'Owen Price asks for one more run of refunds/night: The bank asked for it again', environment: 'production' },
  goOn: { record: 'R-1077', kind: 'go-on', app: 'refunds', person: 'leila-haddad', text: 'Leila Haddad asks that the release goes on' },
  retire: { record: 'R-1110', kind: 'retire', app: 'refunds', person: 'leila-haddad', text: 'Leila Haddad asks to end refunds' },
  look: { record: 'R-1094', kind: 'look', app: 'refunds', person: 'owen-price', text: 'Owen Price asks to look into refunds', environment: 'production', minutes: 60 },
}
async function pave(t: any, list: unknown[], org = played()) {
  const store = await fakeRegistry(true), answers: any[] = []
  t.after(() => store.close())
  const it = { list, silent: false, answers, records: [{ record: 'R-1077', asked: { person: 'leila-haddad', at: '2026-12-25T10:00:00Z' } }] as unknown[] }
  const fake: Pave = {
    async call(method, path, body) {
      if (it.silent) throw new Error('nobody there')
      if (path === '/v1/approval/asks') return Response.json(it.list)
      if (path.startsWith('/v1/approval/records')) return Response.json(it.records)
      if (method === 'POST' && path === '/v1/approval/answers') { answers.push(body); return Response.json({}) }
      return new Response('', { status: 404 })
    },
    order: async () => 'a paper', hurry: async () => 'a paper',
  }
  const tool = store.image('pavedroads/look', { layers: ['look'] })
  const s = await begin(t, org, { pave: fake, production: (github, a) => production({ github, numbers: app => a.desk.numbers(app), keep: a.keep, address: ADDRESS, store: store.registry, key, check: async () => { throw new Error('nothing to check') }, organisation: 'pavedroads', app: 6385411, lookTool: tool }) })
  await s.approval.round()
  return { ...s, it, store, tool, state: (record: string) => s.approval.desk.open.get(record)?.title }
}

/** What Pave opens when an app has ended: its files go, and its line in company-org says since when. */
async function ending(t: any, app: string, more: { agreed?: boolean, files?: Record<string, string | undefined>, line?: string, record?: string, before?: string } = {}) {
  const s = await pave(t, [asks.retire]), record = more.record ?? 'R-1110', home = `product-api-${app}`, line = more.before ?? `${home}: checkout\n`, list = more.before ? OLDER.replace(`${older(home)[1]}: checkout\n`, line) : REPOSITORIES.includes(line) ? REPOSITORIES : REPOSITORIES + line
  s.github.push('company-org', 'main', PAVE, { 'repositories.yaml': list })
  s.github.push('platform-deployments', 'main', PAVE, Object.fromEntries(['development', 'staging', 'production'].map(e => [`apps/${app}/${e}.yaml`, cell(e, { app })])))
  s.approval.around.forget()
  if (more.agreed !== false) await (await s.visitor('sofia-marques')).yes('R-1110', s.key('sofia-marques'))
  s.it.list = []
  const open = (repository: string, files: Record<string, string | undefined>): string => { const head = s.github.push(repository, `pave/${record}`, PAVE, files); s.github.green(repository, head, 'repository'); s.github.pull(repository, `pave/${record}`, PAVE, { body: `The app is over.\n\nRun record: ${record}` }); return head }
  const files = open('platform-deployments', more.files ?? { [`apps/${app}/development.yaml`]: undefined, [`apps/${app}/staging.yaml`]: undefined, [`apps/${app}/production.yaml`]: undefined })
  const lines = open('company-org', { 'repositories.yaml': list.replace(line, more.line ?? `${home}: {team: checkout, retired: 2027-03-01}\n`) })
  await s.approval.round()
  const says = (repository: string, head: string): string => { const c = s.github.check(repository, head); return `${c.conclusion ?? 'waits'}: ${c.output.title}` }
  return { ...s, files: says('platform-deployments', files), line: says('company-org', lines) }
}

describe('Somebody opens the page of a run record that no round has met yet', () => {
  /** What stands there, without its tags. `next`: where it goes by itself. */
  const open = async (v: any, record: string, looked = ''): Promise<{ status: number, says: string, next?: string }> => {
    const { status, text } = await v.ask('GET', `/requests/${record}${looked}`), [, next] = /<meta http-equiv="refresh" content="5;url=([^"]+)">/.exec(text) ?? []
    return { status, says: text.replace(/^[\s\S]*<main>|<\/main>[\s\S]*$|<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_: string, n: string) => String.fromCharCode(Number(n))).replace(/\s+/g, ' ').trim(), ...(next ? { next } : {}) }
  }
  const about = (record: string, state: string, more = {}) => ({ record, state, asked: { person: 'leila-haddad', at: '2026-12-25T10:00:00Z' }, ...more })

  test('Pave asked a second ago: the page shows it at once, and it takes the yes', async t => {
    const s = await pave(t, []), sofia = await s.visitor('sofia-marques')
    s.it.list = [asks.goOn]
    assert.match((await sofia.page('R-1077')).text, /Let the release of refunds go on/)
    assert.equal(await sofia.yes('R-1077', s.key('sofia-marques')), 'Yes. It goes on now, and you can close this page.')
    assert.equal(s.it.answers[0].answer, 'yes')
  })
  test('its pull request came a second ago: the page shows it at once', async t => {
    const s = await pave(t, []), sofia = await s.visitor('sofia-marques')
    s.it.records.push(about('R-1060', 'open', { app: 'refunds' }))
    const head = s.github.push('platform-deployments', 'pave/R-1060', PAVE, { 'apps/refunds/staging.yaml': cell('staging', { record: 'R-1060' }) })
    s.github.pull('platform-deployments', 'pave/R-1060', PAVE, { body: 'Run record: R-1060' })
    assert.match((await sofia.page('R-1060')).text, /Our own check/)
    s.github.green('platform-deployments', head, 'repository'); s.github.merge('platform-deployments', 1); s.github.drop('platform-deployments', 'pave/R-1060', PAVE)
    assert.deepEqual(await open(sofia, 'R-1060'), { status: 404, says: 'It goes on Nobody has to say yes to R-1060 any more. "pave why R-1060" says where it stands. Read every line on GitHub Its run record, R-1060' })
  })
  test('nobody has heard of it: the page looks again by itself, for two minutes', async t => {
    const s = await pave(t, []), sofia = await s.visitor('sofia-marques')
    assert.deepEqual(await open(sofia, 'R-1999'), { status: 404, says: 'Not here yet We have not heard of R-1999 yet. This page looks again by itself.', next: '/requests/R-1999?looked=1' })
    assert.equal((await open(sofia, 'R-1999', '?looked=23')).next, '/requests/R-1999?looked=24')
    assert.deepEqual(await open(sofia, 'R-1999', '?looked=24'), { status: 404, says: 'Not here yet Nobody here knows R-1999, and Pave does not either. Look at the number once more.' })
    s.it.records.push(about('R-1998', 'open'))
    assert.match((await open(sofia, 'R-1998')).says, /We have not heard of R-1998 yet/, 'whoever waits shares one question for three seconds')
  })
  test('it is over, or Pave still works on it, or Pave is silent: each has its own words', async t => {
    const s = await pave(t, []), sofia = await s.visitor('sofia-marques')
    s.it.records.push(about('R-1201', 'done'), about('R-1202', 'refused'), about('R-1203', 'taken-back'), about('R-1204', 'failed'), about('R-1205', 'open'))
    const says = async (record: string): Promise<string> => (await open(sofia, record)).says
    assert.equal(await says('R-1201'), 'This is over R-1201 is done, so nobody has to say yes any more. "pave why R-1201" tells the whole story. Its run record, R-1201')
    assert.match(`${await says('R-1202')} ${await says('R-1203')} ${await says('R-1204')}`, /R-1202 was refused, .* R-1203 was taken back, .* R-1204 ended without a result, /)
    assert.equal(await says('R-1205'), 'Not here yet Pave is working on R-1205, and nobody has to say yes to it yet. This page looks again by itself.')
    s.it.silent = true; t.mock.method(Date, 'now', ((now: () => number) => () => now() + 4_000)(Date.now.bind(Date)))
    assert.equal(await says('R-1999'), "Not here yet Pave does not answer right now, so we can't look R-1999 up. This page looks again by itself.")
    assert.match(await says('R-1201'), /^This is over R-1201 is done/, 'what we have heard once we still know')
  })
})

describe('An ask names the app, whatever its repository is called', () => {
  const [, OLD] = older('product-api-refunds'), BEFORE = `${OLD}: checkout`, org = (line: string) => played({ 'repositories.yaml': OLDER.replace(BEFORE, line) }), RENAMED = `product-api-refunds: {team: checkout, was: ${OLD}}`
  test('the app, its repository and the name from before mean the same, and the sheet is the same to the letter', () => {
    const old = askRequest(asks.look, company(org(BEFORE)))!
    for (const app of ['refunds', 'product-api-refunds']) for (const kind of ['look', 'secret', 'run', 'goOn', 'retire'] as const) {
      const was = askRequest(asks[kind], company(org(BEFORE)))!, now = askRequest({ ...asks[kind], app }, company(org(RENAMED)))!
      assert.deepEqual([now.sheet.digest, now.ask!.app, now.repository, now.change.repository, now.change.problems], [was.sheet.digest, 'refunds', 'product-api-refunds', 'product-api-refunds', []], `${kind} of ${app}`)
    }
    assert.match(old.sheet.text, /^App: refunds, team checkout$/m)
    for (const app of ['product-web-refunds', 'loyalty', 'product-api-loyalty']) assert.match(askRequest({ ...asks.look, app }, company(org(RENAMED)))!.change.problems!.join(), new RegExp(`${app} does not stand in the list of repositories`))
  })
  test('a yes to an ask counts on when the repository gets its new name, and who may give it stays the same', async t => {
    const s = await pave(t, [asks.goOn, asks.secret], org(BEFORE))
    await (await s.visitor('sofia-marques')).yes('R-1077', s.key('sofia-marques'))
    s.github.push('company-org', 'main', 'an-owner', { 'repositories.yaml': OLDER.replace(BEFORE, RENAMED) }); s.github.rename(OLD, 'product-api-refunds'); s.approval.around.forget()
    await s.approval.round()
    assert.deepEqual(s.it.answers.map(a => [a.record, a.answer, a.by]), [['R-1077', 'yes', ['sofia-marques']]])
    await assert.rejects((await s.visitor('leila-haddad')).yes('R-1107', s.key('leila-haddad')), /No\. You asked for it\. Sofia, Yuki, Owen, Marta, Ravi or Chloe can say yes\./)
    await (await s.visitor('owen-price')).yes('R-1107', s.key('owen-price')); await s.approval.round()
    assert.deepEqual(s.it.answers.map(a => a.record), ['R-1077', 'R-1107'])
  })
})

describe('The end of an app is asked once', () => {
  test('after that yes, its files go and its line changes without another', async t => {
    const s = await ending(t, 'refunds')
    assert.deepEqual([s.files, s.line], Array(2).fill('success: Pave asked for it. Its end was agreed to already. No yes is needed.'))
  })
  test('its repository has another name than the app, and the yes was given before or after that', async t => {
    const line = (app: string, more = ''): string => `product-api-${app}: {team: checkout, was: ${older(`product-api-${app}`)[1]}${more}}\n`, end = (app: string) => ending(t, app, { before: line(app), line: line(app, ', retired: 2027-03-01') })
    const s = await end('refunds')
    assert.deepEqual([s.files, s.line], Array(2).fill('success: Pave asked for it. Its end was agreed to already. No yes is needed.'))
    const strange = await end('payments')
    assert.match(`${strange.files} ${strange.line}`, /^waits: .* waits: /, 'the yes was for refunds')
  })
  test('an app for practice ends when Pave says so', async t => {
    const s = await ending(t, 'practice-tea', { agreed: false, record: 'R-1200' })
    assert.deepEqual([s.files, s.line].map(x => x.split(':')[0]), ['neutral', 'neutral'])
  })
  const OTHER: [string, Parameters<typeof ending>[1], Parameters<typeof ending>[2]][] = [
    ['nobody has agreed yet', 'refunds', { agreed: false }], ['the yes was for another record', 'refunds', { record: 'R-1111' }], ['the yes was for another app', 'payments', {}],
  ]
  for (const [what, app, more] of OTHER) test(`it is asked: ${what}`, async t => {
    const s = await ending(t, app, more)
    assert.match(`${s.files} ${s.line}`, /^waits: .* waits: /)
  })
  test('nothing else comes in with it', async t => {
    const some = await ending(t, 'refunds', { files: { 'apps/refunds/staging.yaml': undefined }, line: 'product-api-refunds: {team: settlement, retired: 2027-03-01}\n' })
    assert.match(some.line, /^waits: /, 'another team is another question')
    assert.equal(some.files, 'success: Pave asked for it. No yes is needed.', 'two of its files stay, so staging stops, and the app has not ended')
    const beside = await ending(t, 'refunds', { files: { 'apps/refunds/staging.yaml': undefined, 'apps/refunds/production.yaml': undefined, 'apps/payments/production.yaml': cell('production', { app: 'payments' }) }, line: '' })
    assert.match(beside.files, /^waits: It changes 3 files at once\./)
    assert.match(beside.line, /^waits: /, 'a line that goes away is no end')
  })
})

describe('A partner and an exception, from the pull request to the answer', () => {
  const FILES = {
    'P-1001': ['partners/identity-check.yaml', 'apiVersion: pavedroads.dev/v1\nkind: Partner\nname: identity-check\nowner: security\naddresses: {production: [api.identity.example]}\nopenTo: {merchant-app: {sends: [name], ends: 2027-12-24, record: P-1001}}\n'],
    'E-1002': ['exceptions/refunds-img-02.yaml', 'apiVersion: pavedroads.dev/v1\nkind: Exception\nname: refunds-img-02\nrule: img-02\napp: refunds\nreason: The new base comes on Monday\nends: 2027-01-04\nrecord: E-1002\n'],
  } as const
  for (const [record, [path, text]] of Object.entries(FILES)) {
    const asked = async (t: any, records: unknown[] = [{ record, asked: { person: 'daniel-cho', at: '2026-12-25T10:00:00Z' } }]) => {
      const s = await pave(t, [], workFiles() as any)
      await withKeys(s, 'amara-mensah', 'daniel-cho', 'elin-berg', 'sofia-marques')
      s.it.records = records
      const head = s.github.push('security-guardrails', `pave/${record}`, PAVE, { [path]: text })
      s.github.green('security-guardrails', head, 'tool')
      s.github.pull('security-guardrails', `pave/${record}`, PAVE, { body: `Run record: R-1\nThis line is a reason that somebody wrote.\n\nRun record: ${record}` })
      await s.approval.letters(); await s.approval.round()
      return { ...s, head }
    }
    test(`${record}: the page has this address, whoever asked can't agree, and Pave hears the yes`, async t => {
      const s = await asked(t), amara = await s.visitor('amara-mensah')
      assert.equal((await amara.ask('GET', `/requests/${record}`)).status, 200)
      await assert.rejects((await s.visitor('daniel-cho')).yes(record, s.key('daniel-cho')), /^Error: No\. You wrote it\. Amara can read it\./)
      await amara.yes(record, s.key('amara-mensah'))
      assert.equal(s.github.check('security-guardrails', s.head).conclusion, 'success')
      await s.approval.letters()
      assert.deepEqual(s.it.answers.map(a => [a.record, a.answer, a.by[0]]), [[record, 'yes', 'amara-mensah']])
    })
    test(`${record}: Pave hears the no, and why`, async t => {
      const s = await asked(t)
      await (await s.visitor('amara-mensah')).no(record, 'We have one like it')
      await s.approval.letters()
      assert.deepEqual(s.it.answers.map(a => [a.record, a.answer, a.reason]), [[record, 'no', 'We have one like it']])
    })
    test(`${record}: as long as nobody knows who asked, nobody agrees`, async t => {
      const s = await asked(t, [])
      assert.match(s.github.check('security-guardrails', s.head).output.title, /^Pave has not told us yet who asked for it/)
      assert.equal(s.github.check('security-guardrails', s.head).status, 'in_progress')
    })
  }
})

describe('Asks that are no pull request', () => {
  test('a production secret: another one compares the letters, and the permit goes to Pave', async t => {
    const s = await pave(t, [asks.secret])
    assert.equal(s.state('R-1107'), 'Leila asked for it. Sofia, Yuki, Owen, Marta, Ravi or Chloe can say yes.')
    await assert.rejects((await s.visitor('leila-haddad')).yes('R-1107', s.key('leila-haddad')), /No\. You asked for it\. Sofia, Yuki, Owen, Marta, Ravi or Chloe can say yes\./)
    const owen = await s.visitor('owen-price'), page = await owen.page('R-1107')
    assert.match(page.text, /<h1>Set a secret of refunds in production<\/h1>/)
    assert.match(page.text, /First 16 letters<\/dt><dd>8c1f03a97be24d56</)
    await owen.yes('R-1107', s.key('owen-price'))
    await s.approval.letters()
    const [answer] = s.it.answers, { dsseEnvelope: e } = answer.permit, payload = Buffer.from(e.payload, 'base64'), said = JSON.parse(payload.toString())
    assert.deepEqual([answer.record, answer.answer, answer.by, answer.note], ['R-1107', 'yes', ['owen-price'], 'rehearsal'])
    assert.ok(verify('sha256', pae(e.payloadType, payload), pem, Buffer.from(e.signatures[0].sig, 'base64')))
    assert.deepEqual([said.subject[0].digest.sha256, said.predicate.secret, said.predicate.approvedBy, Date.parse(said.predicate.end) - Date.parse(said.predicate.timestamp)], [SEALED.slice(7), 'sender/CARD_PROCESSOR_KEY', 'owen-price', 600_000])
  })
  test('another sealed value after the yes is asked again', async t => {
    const s = await pave(t, [asks.run])
    const leila = await s.visitor('leila-haddad'), before = await leila.page('R-1103')
    s.it.list = [{ ...asks.run, text: 'Owen Price asks for ten more runs' }]
    await s.approval.round()
    assert.equal((await leila.ask('POST', '/requests/R-1103/ask', { digest: before.digest })).status, 409)
  })
  test('an extra run, a "go on" and the end of an app', async t => {
    const s = await pave(t, [asks.run, asks.goOn, asks.retire])
    assert.equal(s.state('R-1077'), 'Leila asked for it. Sofia or Yuki can say yes.')
    await assert.rejects((await s.visitor('leila-haddad')).yes('R-1077', s.key('leila-haddad')), /No\. You asked for it\. Sofia or Yuki can say yes\./)
    await assert.rejects((await s.visitor('owen-price')).yes('R-1110', s.key('owen-price')), /^Error: No\./)
    for (const [record, who] of [['R-1103', 'chloe-dubois'], ['R-1077', 'yuki-tanaka'], ['R-1110', 'sofia-marques']] as const) await (await s.visitor(who)).yes(record, s.key(who))
    await s.approval.letters()
    assert.deepEqual(s.it.answers.map(a => [a.record, a.answer, a.by[0]]), [['R-1103', 'yes', 'chloe-dubois'], ['R-1077', 'yes', 'yuki-tanaka'], ['R-1110', 'yes', 'sofia-marques']])
  })
  test('a release goes on with too few calls only when two people want it, also when an approver asks', async t => {
    const s = await pave(t, [{ ...asks.goOn, person: 'sofia-marques', text: 'Sofia Marques asks that the release goes on' }])
    await assert.rejects((await s.visitor('sofia-marques')).yes('R-1077', s.key('sofia-marques')), /^Error: No\. You asked for it\./)
    await (await s.visitor('owen-price')).yes('R-1077', s.key('owen-price'))              // one of the two is an approver already
    await s.approval.letters()
    assert.deepEqual(s.it.answers.map(a => [a.record, a.answer, a.by]), [['R-1077', 'yes', ['owen-price']]])
  })
  test('Yuki looks for stuck refunds: the permit lies beside the tool, for its minutes, and Pave gets a copy', async t => {
    const s = await pave(t, [asks.look]), page = await (await s.visitor('sofia-marques')).page('R-1094')
    assert.match(page.text, /How long<\/dt><dd>60 minutes from the yes on/); assert.match(page.text, /No shell, and no way into the database, so its password stays as it is/)
    await assert.rejects((await s.visitor('owen-price')).yes('R-1094', s.key('owen-price')), /No\. You asked for it/)
    assert.equal((await readPermits(s.store.registry, key, 'pavedroads/look', s.tool)).length, 0)
    await (await s.visitor('sofia-marques')).yes('R-1094', s.key('sofia-marques'))
    const [permit] = await readPermits(s.store.registry, key, 'pavedroads/look', s.tool)
    assert.deepEqual([permit.app, permit.environment, permit.person, permit.approvedBy, Date.parse(permit.end) - Date.parse(permit.timestamp)], ['refunds', 'production', 'owen-price', 'sofia-marques', 3_600_000])
    assert.deepEqual(openLooks(s.approval.keep.facts('look '), new Date(permit.timestamp)), [{ record: 'R-1094', app: 'refunds', since: permit.timestamp, until: permit.end }], 'whoever is on call hears of it, without a name and past Pave')
    await s.approval.letters()
    const [answer] = s.it.answers, { dsseEnvelope: e } = answer.permit, payload = Buffer.from(e.payload, 'base64')
    assert.deepEqual([answer.record, answer.answer, answer.by], ['R-1094', 'yes', ['sofia-marques']])
    assert.ok(verify('sha256', pae(e.payloadType, payload), pem, Buffer.from(e.signatures[0].sig, 'base64')))
    assert.deepEqual(JSON.parse(payload.toString()).predicate, permit)
  })
  test('in staging a look needs nobody else, and its permit opens staging only', async t => {
    const s = await pave(t, [{ ...asks.look, environment: 'staging' }])
    await s.approval.letters()
    const [permit] = await readPermits(s.store.registry, key, 'pavedroads/look', s.tool)
    assert.deepEqual([permit.environment, permit.person, permit.approvedBy], ['staging', 'owen-price', 'owen-price'])
    assert.deepEqual(s.approval.keep.facts('look '), [], 'nobody is called for staging')
    assert.deepEqual([s.it.answers.length, s.it.answers[0].answer, s.it.answers[0].by, typeof s.it.answers[0].permit], [1, 'yes', [], 'object'])
    await s.approval.round(); await s.approval.letters()
    assert.equal((await readPermits(s.store.registry, key, 'pavedroads/look', s.tool)).length, 1, 'one ask, one permit')
  })
  test('a no goes to Pave with its reason, and what Pave invents opens nothing', async t => {
    const s = await pave(t, [asks.retire, { ...asks.look, minutes: 600 }, { record: 'R-9', kind: 'everything', app: 'refunds', person: 'owen-price', text: '' }, { ...asks.secret, record: 'R-1108', sealed: 'sha256:short' }])
    await (await s.visitor('sofia-marques')).no('R-1110', 'We still need it')
    await s.approval.letters()
    assert.deepEqual(s.it.answers, [{ record: 'R-1110', answer: 'no', by: ['sofia-marques'], note: 'rehearsal', reason: 'We still need it' }])
    assert.equal(s.approval.desk.open.has('R-9'), false)
    assert.match(s.state('R-1094')!, /^A look ends after 60 minutes at most/)
    assert.match(s.state('R-1108')!, /not what was sealed/)
  })
  test('while Pave is silent the answer waits, and goes out once', async t => {
    const s = await pave(t, [asks.run])
    s.it.silent = true
    await (await s.visitor('chloe-dubois')).yes('R-1103', s.key('chloe-dubois'))
    await s.approval.round()
    assert.equal(s.it.answers.length, 0)
    s.it.silent = false
    await s.approval.round(); await s.approval.round()
    assert.equal(s.it.answers.length, 1)
  })
})
