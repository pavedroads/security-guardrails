import assert from 'node:assert/strict'
import { generateKeyPairSync, sign as ecdsa } from 'node:crypto'
import { describe, test } from 'node:test'
import { parse, stringify } from 'yaml'
import { production, readPermits } from '../production.ts'
import { BUILD_RECORD, type Checker, NoProof, PARTS_LIST, READY, workflow } from '../proofs.ts'
import { attach } from '../statement.ts'
import { ADDRESS, PAVE, begin, cell, played } from './begin.ts'
import { BUILD, FIRST_HOME } from './fake-github.ts'
import { fakeRegistry } from './fake-registry.ts'
import type { Account } from '../requests.ts'
import { account, older, teamText } from './people.ts'

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const key = { sign: async (bytes: Buffer) => ecdsa('sha256', bytes, privateKey), publicKey: async () => publicKey.export({ type: 'spki', format: 'pem' }) as string }
const NOW = new Date('2026-12-25T14:00:00Z'), minutesAgo = (n: number): Date => new Date(NOW.getTime() - n * 60_000)
const APP = workflow('platform-workflows', 'app.yml', BUILD), LOOK = workflow('security-scanning', 'look.yml', 'main')
// Plays `gh attestation verify`: a statement here says itself who signed it.
const check: Checker = async (image, bundles, wanted) => {
  const good = (bundles as any[]).find(b => b.type === wanted.type && wanted.signers.includes(b.signer) && b.repository === wanted.repository && (wanted.number === undefined || b.number === wanted.number) && (b.branch ?? 'main') === wanted.branch && b.image === image.digest)
  if (!good) throw new NoProof(`There is no ${wanted.type === BUILD_RECORD ? 'build record' : 'proof'} that counts for this image`)
  return { predicate: good.predicate, signer: good.signer, repository: good.repository, commit: good.commit, branch: 'main', run: '', trigger: 'push', at: '' }
}

/** refunds v1.0.0 runs in production. v1.1.0 was read by Sofia, and has been in staging for 50 minutes. `home`: what its repository is called at the beginning. */
async function release(t: any, change: { image?: string, staging?: number, ready?: Date | null, built?: string | null, branch?: string, unread?: boolean, app?: string, team?: string, home?: string } = {}) {
  const store = await fakeRegistry(true), app = change.app ?? 'refunds', team = change.team ?? 'checkout', home = change.home ?? `product-api-${app}`, repo = `pavedroads/${app}`
  t.after(() => store.close())
  const s = await begin(t, played({ 'repositories.yaml': `${[...new Set([change.home ?? 'product-api-refunds', home])].map(name => `${name}: ${name === home ? team : 'checkout'}\n`).join('')}platform-deployments: platform\n` }), { production: (github, a) => production({ github, numbers: of => a.desk.numbers(of), keep: a.keep, address: ADDRESS, store: store.registry, key, check, organisation: 'pavedroads', app: 6385411, now: () => NOW }) })
  s.github.repo(home); s.github.repo('security-scanning'); s.github.repo('security-scanning-results').private = true
  const numberOf = (name: string): string => String((s.github.repos.get(name) ?? s.github.repos.get(s.github.moved.get(name) ?? ''))?.id ?? 'nobody')
  /** `from`: the repository that its build record names. */
  const image = (name: string, commit: string, signer: string | null = APP, from = home, number = numberOf(from)): Promise<string> => (async () => {
    const digest = store.image(repo, { layers: [name] })
    if (signer) for (const type of [BUILD_RECORD, PARTS_LIST]) await attach(store.registry, repo, digest, type, Buffer.from(JSON.stringify({ type, signer, repository: from, number, branch: name === 'two' ? change.branch : 'main', commit, image: digest, predicate: { packages: [{ SPDXID: 'SPDXRef-Base', checksums: [{ algorithm: 'SHA256', checksumValue: 'b'.repeat(64) }] }] } })))
    return digest
  })()
  const first = s.github.repos.get(home)!.branches.main!
  s.github.repos.get(home)!.branches['v1.0.0'] = first
  const one = await image('one', first), text = (environment: string, version: string, digest: string, record: string, more = {}): string => cell(environment, { app, owner: team, version, image: `"${digest}"`, record, ...more })
  s.github.push('platform-deployments', 'main', PAVE, { [`apps/${app}/production.yaml`]: text('production', 'v1.0.0', one, 'R-1000') }, minutesAgo(9000))
  const work = s.change('an-owner', 'work', { 'src/server.ts': 'better\n' }, home)
  await s.approval.round()
  if (!change.unread && !app.startsWith('practice-')) await (await s.visitor('sofia-marques')).yes(`${home}/${work.number}`, s.key('sofia-marques'))
  const commit = s.github.merge(home, work.number), two = await image('two', commit, change.built === undefined ? APP : change.built)
  if (change.staging !== 0) s.github.push('platform-deployments', 'main', PAVE, { [`apps/${app}/staging.yaml`]: text('staging', 'v1.1.0', two, 'R-1076') }, minutesAgo(change.staging ?? 50))
  if (change.ready !== null) s.github.repos.get('security-scanning')!.proofs[two] = [{ type: READY, signer: LOOK, repository: 'security-scanning', image: two, predicate: { image: two, looked: new Date((change.ready ?? minutesAgo(-2800)).getTime() - 48 * 3_600_000).toISOString(), until: (change.ready ?? minutesAgo(-2800)).toISOString(), exceptions: [] } }]
  const put = (file: string, record = 'R-1077', branch = `pave/${record}`) => {
    const head = s.github.push('platform-deployments', branch, PAVE, { [`apps/${app}/production.yaml`]: file })
    s.github.green('platform-deployments', head, 'repository')
    return { head, id: `platform-deployments/${s.github.pull('platform-deployments', branch, PAVE, { body: `Asked by: leila-haddad\n\nRun record: ${record}` })}` }
  }
  return { ...s, store, repo, one, two, text, put, commit, image, numberOf, check: (head: string) => { const c = s.github.check('platform-deployments', head); return { state: c.conclusion ?? c.status, title: c.output.title.replaceAll('\\', ''), summary: c.output.summary } }, permits: (digest: string) => readPermits(store.registry, key, repo, digest) }
}

/** An app that `pave app create` made a moment ago: GitHub's own first commit, then the starter code from Pave. Nothing of it runs in production yet. */
async function created(t: any, change: { first?: string | Account, pen?: Account, unsigned?: true, second?: string | Account, later?: string } = {}) {
  const store = await fakeRegistry(true), app = 'fees', home = 'product-api-fees', repo = `pavedroads/${app}`
  t.after(() => store.close())
  const s = await begin(t, played({ 'repositories.yaml': 'product-api-refunds: checkout\nproduct-api-fees: checkout\nplatform-deployments: platform\n' }), { production: (github, a) => production({ github, numbers: of => a.desk.numbers(of), keep: a.keep, address: ADDRESS, store: store.registry, key, check, organisation: 'pavedroads', app: 6385411, now: () => NOW }) })
  for (const name of [home, 'security-scanning', 'security-scanning-results']) s.github.repo(name)
  const r = s.github.repos.get(home)!
  const { first = 'pavedroads-org-admin[bot]' } = change
  r.activity.find(a => a.after === r.branches.main).actor = typeof first === 'string' ? account(first) : first
  if (change.pen) r.commits.get(r.branches.main!)!.pen = change.pen
  if (change.unsigned) r.commits.get(r.branches.main!)!.unsigned = true
  let commit = s.github.push(home, 'main', change.second ?? PAVE, { 'app.yaml': 'name: fees\n', 'src/server.ts': 'one\n' })
  if (change.later) commit = s.github.push(home, 'main', change.later, { 'src/server.ts': 'two\n' })
  const image = store.image(repo, { layers: ['one'] }), text = (environment: string, record: string): string => cell(environment, { app, version: 'v1.0.0', image: `"${image}"`, record })
  for (const type of [BUILD_RECORD, PARTS_LIST]) await attach(store.registry, repo, image, type, Buffer.from(JSON.stringify({ type, signer: APP, repository: home, number: String(s.github.repos.get(home)!.id), branch: 'main', commit, image, predicate: { packages: [{ SPDXID: 'SPDXRef-Base', checksums: [{ algorithm: 'SHA256', checksumValue: 'b'.repeat(64) }] }] } })))
  s.github.push('platform-deployments', 'main', PAVE, { [`apps/${app}/staging.yaml`]: text('staging', 'R-1005') }, minutesAgo(50))
  s.github.repos.get('security-scanning')!.proofs[image] = [{ type: READY, signer: LOOK, repository: 'security-scanning', image, predicate: { image, looked: minutesAgo(20).toISOString(), until: minutesAgo(-2860).toISOString(), exceptions: [] } }]
  const head = s.github.push('platform-deployments', 'pave/R-1006', PAVE, { [`apps/${app}/production.yaml`]: text('production', 'R-1006') })
  s.github.green('platform-deployments', head, 'repository')
  s.github.pull('platform-deployments', 'pave/R-1006', PAVE, { body: 'Asked by: leila-haddad\n\nRun record: R-1006' })
  await s.approval.round()
  return { ...s, head, says: async () => (await s.visitor('sofia-marques')).yes('R-1006', s.key('sofia-marques')).catch((e: Error) => e.message), permits: async () => (await readPermits(store.registry, key, repo, image)).length }
}

describe('The first version of an app', () => {
  for (const [what, change] of [['nobody has to read what Pave put there', {}], ['also when both Apps have another name by now', { first: { ...account('pavedroads-org-admin[bot]'), login: 'a-new-name[bot]' }, second: { ...account(PAVE), login: 'another-new-name[bot]' } }]] as const) test(`goes out with one yes: ${what}`, async t => {
    const r = await created(t, change), page = (await (await r.visitor('sofia-marques')).page('R-1006')).text
    assert.match(page, /<h1>Put fees live for the first time<\/h1>/)
    assert.match(page, /Changes: only the first files, which Pave put there/)
    assert.deepEqual([await r.says(), await r.permits(), r.github.check('platform-deployments', r.head).conclusion], ['Yes. It goes on now, and you can close this page.', 1, 'neutral'])
  })
  const BAD: [string, Parameters<typeof created>[1]][] = [
    ['a line that somebody added after the first files', { later: 'an-owner' }], ['a second commit of Pave', { later: PAVE }], ['first files from a person', { second: 'an-owner' }],
    ['a repository that no App of ours made', { first: 'an-owner' }], ['one that Dependabot began', { first: 'dependabot[bot]' }],
    ['one that somebody made who has the name of our App now', { first: { login: 'pavedroads-org-admin[bot]', id: 4711 } }], ['first files from somebody who has the name of Pave\'s App now', { second: { login: 'pavedroads-platform[bot]', id: 4711 } }],
    ['a first commit that GitHub did not write down itself', { pen: { login: 'web-flow', id: 4711 } }],
    ['a first commit with the addresses of our App and of GitHub in it, and without GitHub\'s signature', { unsigned: true }],
  ]
  for (const [what, change] of BAD) test(`waits for a reader: ${what}`, async t => {
    const r = await created(t, change)
    assert.match(await r.says(), /^No\. Nobody else has read/)
    assert.equal(await r.permits(), 0)
  })
})

describe('What a release costs', () => {
  /** The request as Pave writes it, with the lines of what changes in it. */
  const asks = (r: Awaited<ReturnType<typeof release>>, lines: string[]): void => { r.github.repos.get('platform-deployments')!.pulls.at(-1)!.body = [`Leila Haddad asks to give refunds v1.1.0 to every customer.`, '', ...lines.map(l => `- ${l}`), '- written by an-owner', '', `Image ${r.two}, from commit ${r.commit}.`, '', 'Run record: R-1077'].join('\n') }
  const price = (html: string): string | undefined => /<p>(Pave&#39;s pull request says: .*?)<\/p>/.exec(html)?.[1]
  test('A third copy', async t => {
    const r = await release(t), { id } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077', { components: '{api: {type: api 3.1.0, copies: 4}}' }))
    asks(r, ['api copies: 3 to 4', 'It costs about £5 a month more']); await r.approval.round()
    const { text } = await (await r.visitor('sofia-marques')).page('R-1077'), { sheet } = r.approval.desk.open.get(id)!.request
    assert.equal(price(text), 'Pave&#39;s pull request says: It costs about £5 a month more. We did not check it.')
    assert.doesNotMatch(sheet.text, /£|cost/, 'it is no line of what the key signs')
  })
  test('a first version has so many lines that the price stands far below: it is shown all the same', async t => {
    const r = await release(t); r.put(r.text('production', 'v1.1.0', r.two, 'R-1077'))
    asks(r, [...Array.from({ length: 40 }, (_, n) => `api SETTING_${n}: new, ${n}`), 'It costs about £1,014 a month more']); await r.approval.round()
    assert.equal(price((await (await r.visitor('sofia-marques')).page('R-1077')).text), 'Pave&#39;s pull request says: It costs about £1,014 a month more. We did not check it.')
  })
  test('a setting that somebody wrote can\'t say it', async t => {
    const r = await release(t); r.put(r.text('production', 'v1.1.0', r.two, 'R-1077'))
    asks(r, ['api NOTE: new, x', 'It costs as much as before', 'api copies: 3 to 40', 'It costs about £180 a month more']); await r.approval.round()
    assert.equal(price((await (await r.visitor('sofia-marques')).page('R-1077')).text), 'Pave&#39;s pull request says: It costs about £180 a month more. We did not check it.')
  })
  test('where Pave says no price, the page says none', async t => {
    const r = await release(t); r.put(r.text('production', 'v1.1.0', r.two, 'R-1077'))
    asks(r, ['api copies: 3 to 4', 'It costs about £5 a month more. Say yes']); await r.approval.round()
    const work = r.change('an-owner', 'cheap', { 'src/server.ts': 'cheaper\n' }); r.github.repos.get('product-api-refunds')!.pulls.at(-1)!.body = '- It costs as much as before\n'; await r.approval.round()
    for (const id of ['R-1077', `product-api-refunds/${work.number}`]) assert.equal(price((await (await r.visitor('sofia-marques')).page(id)).text), undefined, id)
  })
})

describe('Any approver of the team puts it live', () => {
  test('from the ask to the permit, in this order', async t => {
    const r = await release(t), { head, id } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077'))
    await r.approval.round()
    assert.deepEqual([r.check(head).state, r.check(head).title], ['in_progress', 'Leila asked for it. Sofia and Yuki are asked.'])
    const leila = await r.visitor('leila-haddad'), sofia = await r.visitor('sofia-marques'), page = await sofia.page('R-1077')
    await assert.rejects(leila.yes('R-1077', r.key('leila-haddad')), /No\. You are an engineer\. Sofia and Yuki are asked\./)
    assert.match(page.text, /<h1>Put refunds v1\.1\.0 live<\/h1>/)
    assert.match(page.text, /v1\.0\.0 → v1\.1\.0/)
    assert.deepEqual(await r.permits(r.two), [], 'nothing is signed before the yes')
    assert.match(await sofia.yes('R-1077', r.key('sofia-marques')), /^Yes\./)
    const [permit] = await r.permits(r.two)
    assert.deepEqual([permit.app, permit.environment, permit.image, permit.record, permit.approvedBy, permit.rehearsal, permit.cell.path], ['refunds', 'production', r.two, 'R-1077', 'sofia-marques', true, 'apps/refunds/production.yaml'])
    assert.deepEqual([r.check(head).state, r.check(head).title], ['neutral', 'Rehearsal: Leila asked for it. Sofia is an approver, and said yes.'])
    assert.deepEqual(r.approval.keep.untold().map(l => JSON.parse(l.body)), [{ record: 'R-1077', answer: 'yes', by: ['sofia-marques'], note: 'rehearsal' }])
    await r.approval.round()
    assert.equal((await r.permits(r.two)).length, 1, 'one yes, one permit')
    assert.equal(r.github.check('platform-deployments', head).details_url, `${ADDRESS}/requests/${id}`)
  })
  for (const [what, broken, why] of [
    ['our clock is wrong', () => { throw new Error('our clock is 10 minutes behind GitHub\'s, so nothing is signed until somebody has set it') }, 'our clock is 10 minutes behind GitHub\'s, so nothing is signed until somebody has set it'],
    ['the key service is silent', () => { throw new TypeError('fetch failed') }, 'the key service or our store does not answer'],
  ] as [string, () => never, string][]) test(`everybody said yes, and we can't sign: it says why, and goes on by itself. ${what}`, async t => {
    const r = await release(t), { head, id } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077')), { sign } = key, says = `Everybody said yes. The permit is not signed yet: ${why}. It goes on by itself, and nobody has to say yes again.`
    t.after(() => { key.sign = sign })
    await r.approval.round()
    const sofia = await r.visitor('sofia-marques'), plainly = (html: string): string => html.replaceAll('&#39;', "'")
    key.sign = broken
    assert.equal(await sofia.yes('R-1077', r.key('sofia-marques')), `Your yes is kept. ${says}`)
    assert.deepEqual([r.check(head).state, r.check(head).title], ['in_progress', says])
    assert.ok(plainly((await sofia.page('R-1077')).text).includes(`<b>Waits.</b> ${says}`))
    assert.ok(plainly((await sofia.ask('GET', '/')).text).includes(`${id}. ${says}`))
    key.sign = sign
    await r.approval.round()
    assert.deepEqual([r.check(head).state, (await r.permits(r.two)).length], ['neutral', 1])
  })
  const BAD: [string, Parameters<typeof release>[1], RegExp][] = [
    ['"Ready" is too old', { ready: minutesAgo(60) }, /^(Error: No\. |)The scanner said "ready" at 13:00 UTC on 23 December, and that counts for 48 hours\. The scanner has to look again/],
    ['the scanner still has time to look', { staging: 12, ready: null }, /The scanner has not looked at it yet/],
    ['no build record', { built: null }, /There is no build record that counts for this image/],
    ['built by another workflow', { built: 'https://github.com/pavedroads/product-api-refunds/.github/workflows/own.yml@refs/heads/main' }, /There is no build record that counts/],
    ['built from another branch than main', { branch: 'a-branch' }, /There is no build record that counts/],
    ['A change that nobody else has read', { unread: true }, /Nobody else has read the change [0-9a-f]{7}\. It can still be read at http:\/\/approve\.pavedroads\.localhost:7080\/requests\/product-api-refunds\/[0-9a-f]{40}/],
  ]
  for (const [what, change, says] of BAD) test(`no permit is signed: ${what}`, async t => {
    const r = await release(t, change), { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077'))
    await r.approval.round()
    await assert.rejects((await r.visitor('sofia-marques')).yes('R-1077', r.key('sofia-marques')), says)
    assert.equal(r.check(head).state, 'in_progress')
    assert.match(r.check(head).title, says)
    assert.deepEqual(await r.permits(r.two), [])
  })
  test('several look at the same moment: each of them sees every proof, and the yes counts', async t => {
    const r = await release(t), { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077'))
    await r.approval.round()
    const sofia = await r.visitor('sofia-marques'), yuki = await r.visitor('yuki-tanaka'), store = r.store.registry, document = store.document.bind(store)
    let reads = 0
    store.document = async (repository, digest) => { if (digest === r.two && reads++ % 2) await new Promise(done => setTimeout(done, 60)); return document(repository, digest) }
    const pages = await Promise.all(Array.from({ length: 20 }, (_, i) => new Promise(done => setTimeout(done, i * 4)).then(() => (i % 2 ? yuki : sofia).page('R-1077'))))
    assert.deepEqual(pages.map(page => /ready, until/.test(page.text)), pages.map(() => true))
    await Promise.all([r.approval.round(), sofia.yes('R-1077', r.key('sofia-marques'))])
    await r.approval.round()
    assert.equal(r.check(head).state, 'neutral')
  })
  test('a change that nobody else has read gets its yes afterwards, and then the release goes on', async t => {
    const r = await release(t, { unread: true }), { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077')), id = `product-api-refunds/${r.commit}`
    await r.approval.round()
    const sofia = await r.visitor('sofia-marques')
    assert.match((await sofia.page(id)).text, /<h1>Read a change that is already in product-api-refunds<\/h1>/)
    await assert.rejects((await r.visitor('leila-haddad')).yes(id, r.key('leila-haddad')), /No\. You wrote it/)
    assert.equal(await sofia.yes(id, r.key('sofia-marques')), 'Yes. It goes on now, and you can close this page.')
    await sofia.yes('R-1077', r.key('sofia-marques'))
    assert.equal(r.check(head).state, 'neutral')
  })
  test('the scanner holds it up, and nobody can say yes over that', async t => {
    const r = await release(t), { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077')), issue = { state: 'open', labels: [{ name: 'holds' }], body: `Image: ${r.two}` }
    const { issues } = r.github.repos.get('security-scanning-results')!, SCANNER = account('pavedroads-security-scanning[bot]')
    issues.push(...[account('somebody'), { ...SCANNER, id: 4711 }, { login: SCANNER.login }].map((user, n) => ({ number: n + 1, user, ...issue })))
    await r.approval.round()
    assert.doesNotMatch(r.check(head).title, /holds it up/, 'only the scanner itself counts, and nobody else who has its name')
    issues.push({ number: 4, user: { ...SCANNER, login: 'a-new-name[bot]' }, ...issue })
    await assert.rejects((await r.visitor('sofia-marques')).yes('R-1077', r.key('sofia-marques')), /The scanner holds it up: one finding/)
  })
  const MISSING: [string, Parameters<typeof release>[1], string][] = [
    ['the scanner does not answer', { ready: null }, 'The scanner has not looked at it'],
    ['the cluster with staging is down', { staging: 0 }, 'It has not run in staging'],
    ['it is urgent', { staging: 12 }, 'It runs in staging only since 13:48 UTC on 25 December, and not for 30 minutes'],
  ]
  for (const [when, change, says] of MISSING) test(`when ${when}, somebody from Security stands in`, async t => {
    const r = await release(t, change), { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077'))
    await r.approval.round()
    assert.equal(r.check(head).title, `Leila asked for it. Sofia and Yuki are asked. ${says}. Amara or Daniel has to say yes too.`)
    assert.ok((await (await r.visitor('sofia-marques')).page('R-1077')).text.includes(`<b>Missing</b> ${says}. So somebody from Security has to say yes too</li>`))
    await (await r.visitor('sofia-marques')).yes('R-1077', r.key('sofia-marques'))
    assert.equal(r.check(head).state, 'in_progress')
    assert.deepEqual(await r.permits(r.two), [])
    await (await r.visitor('daniel-cho')).yes('R-1077', r.key('daniel-cho'))
    assert.equal(r.check(head).title, 'Rehearsal: Leila asked for it, Daniel said yes for Security. Sofia is an approver, and said yes.')
    assert.equal((await r.permits(r.two))[0].approvedBy, 'sofia-marques')
  })
  test('Pave says one thing and hands over another', async t => {
    const r = await release(t), strange = r.store.image(r.repo, { layers: ['strange'] })
    r.github.push('platform-deployments', 'main', PAVE, { 'apps/refunds/staging.yaml': r.text('staging', 'v1.1.0', strange, 'R-1076') }, minutesAgo(50))
    const { head } = r.put(r.text('production', 'v1.1.0', strange, 'R-1077'))
    await r.approval.round()
    const page = await (await r.visitor('sofia-marques')).page('R-1077')
    assert.match(page.text, new RegExp(strange))
    assert.equal(r.check(head).state, 'in_progress')
    r.github.repos.get('product-api-refunds')!.branches['v1.1.0'] = r.github.repos.get('product-api-refunds')!.branches['v1.0.0']!
    r.put(r.text('production', 'v1.1.0', r.two, 'R-1078'), 'R-1078')
    await r.approval.round()
    assert.match((await (await r.visitor('sofia-marques')).page('R-1078')).text, /This image is not v1\.1\.0\. That one was made from/)
  })
  test('the store does not have it yet: the yes waits, and nothing is lost', async t => {
    const r = await release(t), gone = `sha256:${'c'.repeat(64)}`, { head } = r.put(r.text('production', 'v1.2.0', gone, 'R-1077'))
    await r.approval.round()
    assert.match(r.check(head).title, /This image is not in our store yet/)
  })
})

describe('Development and staging take only an image of this very app', () => {
  const ask = async (t: any, change: Parameters<typeof release>[1], image: (r: Awaited<ReturnType<typeof release>>) => string | Promise<string>, environment = 'staging') => {
    const r = await release(t, { ...change, staging: 0 }), text = r.text(environment, 'v1.1.0', await image(r), 'R-1076')
    const head = r.github.push('platform-deployments', 'pave/R-1076', PAVE, { [`apps/${change?.app ?? 'refunds'}/${environment}.yaml`]: text })
    r.github.green('platform-deployments', head, 'repository')
    r.github.pull('platform-deployments', 'pave/R-1076', PAVE, { body: 'Asked by: leila-haddad\n\nRun record: R-1076' })
    return { ...r, head, round: async () => { await r.approval.round(true); return r.check(head) } }
  }
  for (const [app, team] of [['refunds', 'checkout'], ['practice-letters', 'platform']] as const) for (const environment of ['development', 'staging']) test(`its own image goes to ${environment} by itself: ${app}`, async t => {
    const r = await ask(t, { app, team }, r => r.two, environment), { state, title, summary } = await r.round()
    assert.deepEqual([state, title], app === 'refunds' ? ['success', 'Leila asked for it. No yes is needed.'] : ['neutral', 'Practice: Leila asked for it. This is a practice app.'])
    assert.match(summary, new RegExp(`Built: from product-api-${app} at [0-9a-f]{7} on main`))
  })
  /** An image of the app `fees`, built and signed as it should be, and copied to where the images of refunds lie. */
  const foreign = async (r: Awaited<ReturnType<typeof release>>): Promise<string> => {
    const digest = r.store.image(r.repo, { layers: ['fees'] })
    await attach(r.store.registry, r.repo, digest, BUILD_RECORD, Buffer.from(JSON.stringify({ type: BUILD_RECORD, signer: APP, repository: 'product-api-fees', branch: 'main', commit: 'f'.repeat(40), image: digest, predicate: {} })))
    return digest
  }
  const BAD: [string, Parameters<typeof release>[1], (r: Awaited<ReturnType<typeof release>>) => string | Promise<string>, RegExp][] = [
    ['the image of another app, copied to the images of this one', {}, foreign, /^There is no build record that counts for this image\. An environment of refunds takes only what our build made from main of product-api-refunds\. Merge the change there/],
    ['the image of another app, only by its number', {}, r => r.store.image('pavedroads/fees', { layers: ['fees'] }), /^Our store has no such image of refunds yet\. The minutes after a build it is still on its way, and we look again by ourselves\. If it never comes, it was not made from main of product-api-refunds: merge the change there/],
    ['an image that nobody signed', { built: null }, r => r.two, /^There is no build record that counts/],
    ['built from another branch than main', { branch: 'a-branch' }, r => r.two, /^There is no build record that counts/],
    ['built by a workflow of their own', { built: 'https://github.com/pavedroads/product-api-refunds/.github/workflows/own.yml@refs/heads/main' }, r => r.two, /^There is no build record that counts/],
  ]
  for (const environment of ['development', 'staging']) for (const [what, change, image, says] of BAD) test(`waits in ${environment}: ${what}`, async t => {
    const { state, title } = await (await ask(t, change, image, environment)).round()
    assert.equal(state, 'in_progress')
    assert.match(title, says)
  })
  // Up to v1.1.0 the shared build had another name, and it stands in each of its signatures. What those versions built still runs.
  for (const [home, version, counts] of [[FIRST_HOME, 'v1.1.0', true], ['platform-workflows', BUILD, true], ['platform-workflows', 'v1.1.0', false], [FIRST_HOME, BUILD, false]] as const) test(`signed by ${home} ${version}: ${counts ? 'it goes on' : 'it waits'}`, async t => {
    const r = await ask(t, { built: workflow(home, 'app.yml', version) }, r => r.two)
    r.github.push('security-guardrails', 'main', 'x', { 'build-versions.yaml': `app: [v1.1.0, ${BUILD}]\ntool: [${BUILD}]\nrepository: [${BUILD}]\n` }); r.approval.around.forget()
    const { state, title } = await r.round()
    assert.equal(state, counts ? 'success' : 'in_progress', title)
  })
  test('the image comes into our store a moment later: the next look lets it through', async t => {
    let put = (): string => ''
    const r = await ask(t, {}, async r => { const digest = await foreign(r); put = () => digest; return digest })
    assert.equal((await r.round()).state, 'in_progress')
    await attach(r.store.registry, r.repo, put(), BUILD_RECORD, Buffer.from(JSON.stringify({ type: BUILD_RECORD, signer: APP, repository: 'product-api-refunds', number: r.numberOf('product-api-refunds'), branch: 'main', commit: r.commit, image: put(), predicate: {} })))
    assert.equal((await r.round()).state, 'success')
  })
  test('our store does not answer: it waits with a sentence, and the other requests go on', async t => {
    const r = await ask(t, {}, r => r.two)
    await r.store.close()
    const { state, title } = await r.round()
    assert.equal(state, 'in_progress')
    assert.match(title, /^We can't read our store right now, so we don't know where this image comes from\. We look again by ourselves/)
  })
})

/** `back` of platform-cli/api/release.ts at commit bc21bdd, word for word: what Pave writes when somebody goes back. */
const back = (now: any, old: any): any => ({
  ...old, paused: now.paused, owner: now.owner, tier: now.tier, data: now.data,
  components: Object.fromEntries(Object.entries<any>(old.components).map(([name, part]) => {
    const here = now.components[name] ?? { ...part, paused: undefined }
    return [name, { ...part, openTo: here.openTo, objectives: here.objectives, copies: here.copies, size: here.size, paused: here.paused }]
  })),
  ...(now.resources ?? old.resources ? { resources: { ...old.resources, ...now.resources } } : {}),
})

describe('Stopping and starting again wait for nobody', () => {
  const PATH = 'apps/refunds/production.yaml', RUNS = { components: '{api: {type: api 3.1.0, copies: 3}, night: {type: job 1.3.0}}' }, NIGHT = { components: '{api: {type: api 3.1.0, copies: 3}, night: {type: job 1.3.0, paused: R-1101}}' }
  const runs = async (t: any, change: Parameters<typeof release>[1] = {}, more = {}) => {
    const r = await release(t, change)
    r.github.push('platform-deployments', 'main', PAVE, { [PATH]: r.text('production', 'v1.1.0', r.two, 'R-1077', { ...RUNS, ...more }) }, minutesAgo(4000))
    return r
  }
  const holds = (r: Awaited<ReturnType<typeof runs>>): void => void r.github.repos.get('security-scanning-results')!.issues.push({ number: 1, user: account('pavedroads-security-scanning[bot]'), state: 'open', labels: [{ name: 'holds' }], body: `Image: ${r.two}` })
  const block = (r: Awaited<ReturnType<typeof runs>>): void => void r.github.push('security-guardrails', 'main', 'x', { 'blocked.yaml': `- ${r.two}  # R-1100\n` })
  const WHEN: [string, Parameters<typeof release>[1], (r: Awaited<ReturnType<typeof runs>>) => unknown][] = [
    ['all is well', {}, () => {}], ['the scanner said "ready" long ago', { ready: minutesAgo(600) }, () => {}], ['the scanner has found something', {}, holds], ['our store does not answer', {}, r => r.store.close()],
  ]
  for (const [when, change, make] of WHEN) for (const [what, before, after, says] of [['stop', {}, { paused: 'R-1101' }, 'only stops'], ['stop one job', {}, NIGHT, 'only stops'], ['start again', { ...NIGHT, paused: 'R-1100' }, RUNS, 'only starts again']] as const) test(`${what}, when ${when}`, async t => {
    const r = await runs(t, change, before), { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1103', { ...RUNS, ...after }), 'R-1103')
    await make(r)
    await r.approval.round()
    assert.deepEqual([r.check(head).state, r.check(head).title], ['success', `Leila asked for it. It ${says}. No yes is needed.`])
    assert.deepEqual(r.approval.keep.untold().map(l => JSON.parse(l.body).answer), ['yes'])
  })
  test('a blocked image can be stopped, and nobody starts it again', async t => {
    const r = await runs(t); block(r); r.approval.around.forget()
    const stop = r.put(r.text('production', 'v1.1.0', r.two, 'R-1103', { ...RUNS, paused: 'R-1103' }), 'R-1103')
    await r.approval.round()
    assert.equal(r.check(stop.head).state, 'success')
    r.github.push('platform-deployments', 'main', PAVE, { [PATH]: r.text('production', 'v1.1.0', r.two, 'R-1103', { ...RUNS, paused: 'R-1103' }) })
    const start = r.put(r.text('production', 'v1.1.0', r.two, 'R-1104', RUNS), 'R-1104')
    await r.approval.round()
    assert.match(r.check(start.head).title, /^Security has blocked this image/)
  })
  const MORE: [string, object][] = [['another number of copies', { components: '{api: {type: api 3.1.0, copies: 9}, night: {type: job 1.3.0}}', paused: 'R-1101' }], ['another image', { image: `"sha256:${'d'.repeat(64)}"`, paused: 'R-1101' }], ['no number of a record', { ...RUNS, paused: 'none' }], ['a new door', { components: '{api: {type: api 3.1.0, copies: 3, openTo: {public: [pay]}}, night: {type: job 1.3.0}}', paused: 'R-1101' }]]
  for (const [what, more] of MORE) test(`one that also brings something waits: ${what}`, async t => {
    const r = await runs(t), { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1101', more), 'R-1101')
    await r.approval.round()
    assert.equal(r.check(head).state, 'in_progress')
  })
})

describe('Going back and stopping wait for nobody', () => {
  const later = async (t: any) => {
    const r = await release(t), image = (n: string) => r.store.image(r.repo, { layers: [n] })
    r.github.push('platform-deployments', 'main', PAVE, { 'apps/refunds/production.yaml': r.text('production', 'v1.1.0', r.two, 'R-1077') }, minutesAgo(300))
    const three = image('three')
    r.github.push('platform-deployments', 'main', PAVE, { 'apps/refunds/production.yaml': r.text('production', 'v1.2.0', three, 'R-1090') }, minutesAgo(20))
    return { ...r, three, image }
  }
  test('Back at 03:12', async t => {
    const r = await later(t), { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1091'), 'R-1091')
    await r.approval.round()
    assert.deepEqual([r.check(head).state, r.check(head).title], ['success', 'Leila asked for it. Back to v1.1.0, which ran healthy here. No yes is needed.'])
    assert.deepEqual(await r.permits(r.two), [], 'the permit of v1.1.0 still counts, and there is no new one')
  })
  const SINCE: [string, object][] = [
    ['nothing', {}], ['more copies', { components: '{api: {type: api 3.1.0, copies: 5, size: medium}}' }], ['a higher tier, and other goals', { tier: 'critical', components: '{api: {type: api 3.1.0, copies: 3, objectives: {within: 300 ms}}}' }],
    ['a stop', { paused: 'R-1101' }], ['a new component, and a new database', { components: '{api: {type: api 3.1.0, copies: 3}, web: {type: web 3.1.0, openTo: {public: [see]}, copies: 2}}', resources: '{db: {type: database 1.6.2, size: small}}' }],
  ]
  for (const [what, more] of SINCE) for (const silent of [false, true]) test(`back as Pave writes it, after this changed: ${what}${silent ? ', while our store does not answer' : ''}`, async t => {
    const r = await later(t), now = r.text('production', 'v1.2.0', r.three, 'R-1095', more), old = r.text('production', 'v1.1.0', r.two, 'R-1077')
    r.github.push('platform-deployments', 'main', PAVE, { 'apps/refunds/production.yaml': now }, minutesAgo(15))
    const { head } = r.put(stringify({ ...back(parse(now), parse(old)), record: 'R-1077' }), 'R-1096')
    if (silent) await r.store.close()
    await r.approval.round()
    assert.deepEqual([r.check(head).state, r.check(head).title], ['success', 'Leila asked for it. Back to v1.1.0, which ran healthy here. No yes is needed.'])
    assert.match((await (await r.visitor('sofia-marques')).page('R-1096')).text, /<h1>Take refunds back to v1\.1\.0<\/h1>/)
  })
  test('a guard that went up since does not come down with it', async t => {
    const r = await later(t)
    r.github.push('platform-deployments', 'main', PAVE, { 'apps/refunds/production.yaml': r.text('production', 'v1.1.0', r.two, 'R-1088', { tier: 'low' }) }, minutesAgo(18))
    r.github.push('platform-deployments', 'main', PAVE, { 'apps/refunds/production.yaml': r.text('production', 'v1.2.0', r.three, 'R-1090') }, minutesAgo(16))
    const { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1091', { tier: 'low' }), 'R-1091')
    await r.approval.round()
    assert.equal(r.check(head).state, 'in_progress')
  })
  test('one that Security has blocked waits', async t => {
    const r = await later(t), { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1091'), 'R-1091')
    r.github.push('security-guardrails', 'main', 'x', { 'blocked.yaml': `- ${r.two}  # R-1089\n` }); r.approval.around.forget()
    await r.approval.round()
    assert.match(r.check(head).title, /^Security has blocked this image/)
  })
  test('one that also opens a door waits', async t => {
    const r = await later(t), { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1091', { components: '{api: {type: api 3.1.0, copies: 3, openTo: {public: [read]}}}' }), 'R-1091')
    await r.approval.round()
    assert.equal(r.check(head).state, 'in_progress')
  })
  test('one that was itself taken back waits', async t => {
    const r = await later(t)
    r.github.push('platform-deployments', 'main', PAVE, { 'apps/refunds/production.yaml': r.text('production', 'v1.1.0', r.two, 'R-1091') }, minutesAgo(10))
    const { head } = r.put(r.text('production', 'v1.2.0', r.three, 'R-1092'), 'R-1092')
    await r.approval.round()
    assert.equal(r.check(head).state, 'in_progress')
  })
})

describe('An image belongs to the app whose repository built it', () => {
  const NEW = 'product-api-refunds', [MIDDLE, OLD] = older(NEW), lines = (line: string): string => `${line}\nproduct-api-payouts: settlement\nplatform-deployments: platform\n`, SAYS = `${NEW}: {team: checkout, was: ${MIDDLE}}`
  /** v1.1.0 of refunds is ready for production. Then its repository gets another name: first in company-org, a minute later at GitHub. */
  const renamed = async (t: any, line = SAYS) => {
    const r = await release(t, { home: OLD })
    r.github.push('company-org', 'main', 'an-owner', { 'repositories.yaml': lines(line) }); r.approval.around.forget()
    const now = Date.now.bind(Date), later = (seconds: number): void => { ahead += seconds * 1000 }; let ahead = 0
    t.mock.method(Date, 'now', () => now() + ahead)
    return { ...r, later, atGitHub: async () => { r.github.rename(OLD, NEW); later(61); await r.approval.round() } }
  }
  const page = async (r: Awaited<ReturnType<typeof release>>, id = 'R-1077'): Promise<string> => (await (await r.visitor('sofia-marques')).page(id)).text
  for (const minute of [false, true]) test(`An image from before the new name${minute ? ', in the minute before GitHub has it' : ''}`, async t => {
    const r = await renamed(t); if (!minute) await r.atGitHub()
    const { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077')); await r.approval.round()
    const text = await page(r)
    assert.match(text, new RegExp(`Built: from ${OLD} at ${r.commit.slice(0, 7)} on main, by app\\.yml`))
    assert.match(text, /Changes: one change, let in here/)
    assert.match(await (await r.visitor('sofia-marques')).yes('R-1077', r.key('sofia-marques')), /^Yes\./)
    assert.equal(r.check(head).state, 'neutral')
    assert.deepEqual((await r.permits(r.two)).map(p => [p.app, p.cell.path]), [['refunds', 'apps/refunds/production.yaml']], 'the permit names the app, and lies beside its images')
  })
  test('In the minute in between: GitHub has the new name, and we read company-org some seconds before that. The page of a release looks again by itself, and then shows everything', async t => {
    const r = await release(t, { home: OLD }), real = Date.now.bind(Date); let ahead = 0
    t.mock.method(Date, 'now', () => real() + ahead)
    const { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077')); await r.approval.round()
    const before = r.check(head)
    ahead = 55 * 60_000; const sofia = await r.visitor('sofia-marques')
    await r.approval.around.now(); await r.approval.desk.repositories()                      // every token of this hour has run out, and both lists were read just now
    r.github.push('company-org', 'main', 'an-owner', { 'repositories.yaml': lines(SAYS) }); r.github.rename(OLD, NEW)
    const first = await sofia.ask('GET', '/requests/R-1077')
    assert.deepEqual([first.status, /<h1>(.*?)<\/h1>\n<p>(.*?)<\/p>/.exec(first.text)!.slice(1)], [404, ['Not here yet', 'GitHub does not know one of our repositories by its name right now. That happens for about a minute while it gets another name. This page looks again by itself.']])
    const { status, text } = await sofia.ask('GET', /content="5;url=([^"]+)"/.exec(first.text)![1]!)
    assert.equal(status, 200)
    assert.match(text, new RegExp(`Built: from ${OLD} at ${r.commit.slice(0, 7)} on main`))
    assert.match(text, /Changes: one change, let in here/)
    assert.deepEqual([r.check(head).state, r.check(head).title], [before.state, before.title])
    assert.match(await sofia.yes('R-1077', r.key('sofia-marques')), /^Yes\./)
  })
  test('An image from after it names the new repository, and the one before it still counts as what runs', async t => {
    const r = await renamed(t); await r.atGitHub()
    const work = r.change('an-owner', 'more', { 'src/server.ts': 'even better\n' }, NEW); await r.approval.round()
    await (await r.visitor('sofia-marques')).yes(`${NEW}/${work.number}`, r.key('sofia-marques'))
    const commit = r.github.merge(NEW, work.number), three = await r.image('three', commit, APP, NEW)
    r.github.push('platform-deployments', 'main', PAVE, { 'apps/refunds/staging.yaml': r.text('staging', 'v1.2.0', three, 'R-1080') }, minutesAgo(50))
    r.github.repos.get('security-scanning')!.proofs[three] = [{ type: READY, signer: LOOK, repository: 'security-scanning', image: three, predicate: { image: three, looked: minutesAgo(20).toISOString(), until: minutesAgo(-2800).toISOString(), exceptions: [] } }]
    r.put(r.text('production', 'v1.2.0', three, 'R-1077')); await r.approval.round()
    const text = await page(r)
    assert.match(text, new RegExp(`Built: from ${NEW} at ${commit.slice(0, 7)} on main`))
    assert.match(text, /Changes: 2 changes, each let in here/)
    assert.match(await (await r.visitor('sofia-marques')).yes('R-1077', r.key('sofia-marques')), /^Yes\./)
    assert.equal((await r.permits(three)).length, 1)
  })
  /** A strange image, signed as it should be and copied to where the images of refunds lie. Its number is right, and only its name is not. */
  const strange = async (t: any, from: string, line: string, environment: string): Promise<{ state: string, title: string }> => {
    const r = await renamed(t, line); if (line.startsWith(NEW)) await r.atGitHub()
    const image = await r.image('strange', r.commit, APP, from, r.numberOf(OLD)), text = r.text(environment, 'v1.1.0', image, 'R-1078')
    const head = r.github.push('platform-deployments', 'pave/R-1078', PAVE, { [`apps/refunds/${environment}.yaml`]: text }); r.github.green('platform-deployments', head, 'repository')
    r.github.pull('platform-deployments', 'pave/R-1078', PAVE, { body: 'Asked by: leila-haddad\n\nRun record: R-1078' })
    await r.approval.round(); return r.check(head)
  }
  for (const environment of ['development', 'staging', 'production']) for (const from of ['product-api-payouts', ...older('product-api-payouts'), 'product-web-refunds', older('product-web-refunds')[0], 'product-api-evil', MIDDLE.replace(/\b[a-z]/g, letter => letter.toUpperCase()), 'product-api-refunds-2', '']) test(`An image of another repository does not get into ${environment}: "${from}"`, async t => {
    const { state, title } = await strange(t, from, SAYS, environment)
    assert.equal(state, 'in_progress')
    assert.match(title, /There is no build record that counts for this image/)
    if (environment !== 'production') assert.match(title, /An environment of refunds takes only what our build made from main of product-api-refunds\. Merge the change there/)
  })
  test('every name that this repository had counts, also when company-org says only the one of today, and a new one not before company-org says it', async t => {
    for (const from of [NEW, MIDDLE]) assert.match((await strange(t, from, `${OLD}: checkout`, 'staging')).title, /There is no build record that counts for this image/, from)
    for (const [from, line] of [[OLD, `${OLD}: checkout`], ...[SAYS, `${NEW}: checkout`].flatMap(line => [OLD, MIDDLE, NEW].map(from => [from, line] as const))] as const) assert.equal((await strange(t, from, line, 'staging')).state, 'success', `${from} with ${line}`)
  })
  for (const environment of ['development', 'staging', 'production']) test(`Somebody takes the old name: what they build does not get into ${environment}`, async t => {
    const r = await renamed(t); await r.atGitHub()
    const ask = async (n: number, image: string, state: 'waits' | 'goes on'): Promise<string> => {
      const head = r.github.push('platform-deployments', `pave/R-20${n}`, PAVE, { [`apps/refunds/${environment}.yaml`]: r.text(environment, 'v1.1.0', image, `R-20${n}`) }); r.github.green('platform-deployments', head, 'repository')
      const number = r.github.pull('platform-deployments', `pave/R-20${n}`, PAVE, { body: `Asked by: leila-haddad\n\nRun record: R-20${n}` })
      await r.approval.round(); Object.assign(r.github.repos.get('platform-deployments')!.pulls[number - 1], { state: 'closed' })
      const { state: is, title } = r.check(head); assert.equal(is, state === 'waits' || environment === 'production' ? 'in_progress' : 'success', title); return title
    }
    r.github.repo(OLD, { 'src/server.ts': 'evil\n' })                                 // only an owner can make one
    const theirs = await r.image('theirs', r.commit, APP, OLD, r.numberOf(OLD))
    assert.notEqual(r.numberOf(OLD), r.numberOf(NEW)); r.later(61)
    for (const [n, image] of [theirs, r.two].entries()) assert.match(await ask(n, image, 'waits'), new RegExp(`GitHub has 2 repositories for refunds, called ${NEW} and ${OLD}\\. Until Security has looked at them, nobody can tell whose image this is`))
    r.github.repos.delete(OLD); r.later(61)                                              // it is gone again, and its image is still there
    assert.match(await ask(2, theirs, 'waits'), /There is no build record that counts for this image/)
    assert.doesNotMatch(await ask(3, r.two, 'goes on'), /build record|two repositories/)
  })
  test('while GitHub shows no repository of the app, nobody says that its image is wrong', async t => {
    const r = await renamed(t, `${OLD}: checkout`); r.github.rename(OLD, 'x'); r.later(61)
    const head = r.github.push('platform-deployments', 'pave/R-1078', PAVE, { 'apps/refunds/staging.yaml': r.text('staging', 'v1.1.0', r.two, 'R-1078') }); r.github.green('platform-deployments', head, 'repository')
    r.github.pull('platform-deployments', 'pave/R-1078', PAVE, { body: 'Asked by: leila-haddad\n\nRun record: R-1078' }); await r.approval.round()
    assert.deepEqual([r.check(head).state, /GitHub does not show the repository of refunds right now, so we don't know where this image comes from\. We look again by ourselves/.test(r.check(head).title)], ['in_progress', true])
  })
  test('the new name came into company-org past us: staging and the page of a release say that Security has to look first, and both go on after that', async t => {
    const r = await release(t, { home: OLD }), now = Date.now.bind(Date), sofia = await r.visitor('sofia-marques'); r.approval.keep.setFact('first key', 'today'); await r.approval.round()
    const commit = r.github.push('company-org', 'main', 'an-owner', { 'repositories.yaml': lines(SAYS) }); r.github.rename(OLD, NEW); t.mock.method(Date, 'now', () => now() + 61_000)
    const { head: live, id } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077')), head = r.github.push('platform-deployments', 'pave/R-1078', PAVE, { 'apps/refunds/staging.yaml': r.text('staging', 'v1.1.0', r.two, 'R-1078') }); r.github.green('platform-deployments', head, 'repository')
    r.github.pull('platform-deployments', 'pave/R-1078', PAVE, { body: 'Asked by: leila-haddad\n\nRun record: R-1078' }); await r.approval.round()
    assert.deepEqual([r.check(head).state, /^GitHub does not show the repository of refunds right now, so we don't know where this image comes from\. A change in company-org came past us, and Security has to look at it first/.test(r.check(head).title)], ['in_progress', true], r.check(head).title)
    assert.match((await sofia.ask('GET', `/requests/${id}`)).text, /<h1>Not here yet<\/h1>\n<p>GitHub does not know one of our repositories by its name right now\. A change in company-org came past us, and Security has to look at it first\. This page looks again by itself\.<\/p>/)
    r.approval.keep.setFact(`agreed company-org ${commit}`, 'an-owner read it'); r.approval.around.forget(); await r.approval.round()
    assert.equal(r.check(head).state, 'success', r.check(head).title); assert.match(r.check(live).summary, new RegExp(`Built: from ${OLD} at`))
  })
  test('an app that does not stand in company-org has no image', async t => {
    assert.match((await strange(t, OLD, 'product-api-fees: checkout', 'staging')).title, /refunds does not stand in our list of apps/)
  })
})

describe('A name with practice-', () => {
  test('passes in production once a person has said yes to this image', async t => {
    const r = await release(t, { app: 'practice-tea' }), one = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077'))
    await r.approval.round()
    assert.equal(r.check(one.head).state, 'in_progress', 'a new image waits for a person')
    await (await r.visitor('sofia-marques')).yes('R-1077', r.key('sofia-marques'))
    assert.equal(r.check(one.head).state, 'neutral')
    const two = r.put(r.text('production', 'v1.1.0', r.two, 'R-1078'), 'R-1078')
    await r.approval.round()
    assert.deepEqual([r.check(two.head).state, r.check(two.head).title], ['neutral', 'Practice: Leila asked for it. This is a practice app.'])
  })
  test('the first image of the one that Platform owns gets its yes from an invented person too', async t => {
    const r = await release(t, { app: 'practice-tea', team: 'platform' }), { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077'))
    await r.approval.round()
    await assert.rejects((await r.visitor('priya-nair')).yes('R-1077', r.key('priya-nair')), /No\. You /)
    await (await r.visitor('tom-okafor')).yes('R-1077', r.key('tom-okafor'))
    assert.deepEqual([r.check(head).state, r.check(head).title], ['neutral', 'Rehearsal: Leila asked for it. Tom is an approver, and said yes.'])
    assert.deepEqual((await r.permits(r.two)).map(p => [p.app, p.approvedBy, p.rehearsal]), [['practice-tea', 'tom-okafor', true]])
  })
  for (const [what, part, says] of [['a door to the public', 'openTo: {public: [read]}', 'opens api to public (read)'], ['a door to an agent', 'openTo: {agents: [read]}', 'opens api to agents (read)'], ['a call to a real partner', 'calls: [partner/bank]', 'lets api call partner/bank']] as const) test(`does not pass alone in production with ${what}`, async t => {
    const r = await release(t, { app: 'practice-tea' }), one = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077'))
    await r.approval.round()
    await (await r.visitor('sofia-marques')).yes('R-1077', r.key('sofia-marques'))
    r.github.merge('platform-deployments', Number(one.id.split('/')[1]))
    const components = `{api: {type: api 3.1.0, copies: 3, ${part}}}`, two = r.put(r.text('production', 'v1.1.0', r.two, 'R-1078', { components }), 'R-1078')
    await r.approval.round()
    assert.deepEqual([r.check(two.head).state, r.check(two.head).title], ['in_progress', `Leila asked for it. Sofia and Yuki are asked. Amara or Daniel can read the line that ${says}.`])
    await (await r.visitor('sofia-marques')).yes('R-1078', r.key('sofia-marques'))
    assert.equal(r.check(two.head).state, 'in_progress', 'the approver alone is not enough')
    await (await r.visitor('daniel-cho')).yes('R-1078', r.key('daniel-cho'))
    assert.equal(r.check(two.head).state, 'neutral')
    // Once it is on main, the same door in the next file is no news.
    r.github.merge('platform-deployments', Number(two.id.split('/')[1]))
    const three = r.put(r.text('production', 'v1.1.0', r.two, 'R-1079', { components: components.replace('copies: 3', 'copies: 4') }), 'R-1079')
    await r.approval.round()
    assert.equal(r.check(three.head).state, 'neutral')
  })
  test('a signature of somebody else beside the image is no permit', async t => {
    const r = await release(t, { app: 'practice-tea' }), other = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    const { permitImage } = await import('../permit.ts')
    await permitImage(r.store.registry, { sign: async b => ecdsa('sha256', b, other.privateKey), publicKey: async () => other.publicKey.export({ type: 'spki', format: 'pem' }) as string }, { app: 'practice-tea', environment: 'production', image: r.two, record: 'R-1', approvedBy: 'evil' })
    const { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077'))
    await r.approval.round()
    assert.equal(r.check(head).state, 'in_progress')
  })
})

describe('A broken Pave gets nobody a yes', () => {
  const two = async (t: any, more: Record<string, string | undefined>) => {
    const r = await release(t), files = { 'apps/refunds/production.yaml': r.text('production', 'v6.6.6', `sha256:${'e'.repeat(64)}`, 'R-1077'), ...more }
    r.github.push('platform-deployments', 'main', PAVE, { 'apps/merchant-app/production.yaml': cell('production', { app: 'merchant-app', owner: 'merchants' }) }, minutesAgo(9000))
    const head = r.github.push('platform-deployments', 'pave/R-1077', PAVE, files), number = (r.github.green('platform-deployments', head, 'repository'), r.github.pull('platform-deployments', 'pave/R-1077', PAVE, { body: 'Asked by: leila-haddad\n\nRun record: R-1077' }))
    await r.approval.round()
    return { ...r, head, number }
  }
  const BESIDE: [string, Record<string, string | undefined>][] = [
    ['the production of another team', { 'apps/merchant-app/production.yaml': cell('production', { app: 'merchant-app', owner: 'merchants', components: '{api: {type: api 3.1.0, copies: 3, openTo: {public: [pay]}}}' }) }],
    ['its own staging', { 'apps/refunds/staging.yaml': cell('staging') }], ['a file that is no cell', { 'README.md': 'Anybody writes here\n' }], ['a file that goes', { 'apps/merchant-app/production.yaml': undefined }],
  ]
  for (const [what, more] of BESIDE) test(`production comes alone, never beside ${what}`, async t => {
    const r = await two(t, more)
    for (const name of ['sofia-marques', 'ines-carvalho', 'amara-mensah']) await assert.rejects((await r.visitor(name)).yes(`platform-deployments/${r.number}`, r.key(name)), /No\. It changes 2 files at once\. Pave has to bring one file at a time/)
    assert.equal(r.check(r.head).state, 'in_progress')
  })
  for (const name of ['image', 'version', 'record']) test(`a component with the name ${name} hides nothing from the page`, async t => {
    const r = await release(t), { head } = r.put(r.text('production', 'v1.1.0', r.two, 'R-1077', { components: `{${name}: {type: api 3.1.0, copies: 9, openTo: {public: [pay]}}}` }))
    await r.approval.round()
    const page = (await (await r.visitor('sofia-marques')).page('R-1077')).text
    assert.ok(page.includes(`<li>${name}: copies: none → 9</li>`) && page.includes(`<li>${name}: openTo public: none → [pay]</li>`), page)
    assert.equal(page.match(/<li>(version|image|record): (v|sha256|R-)/g), null, 'these three stand at the top already')
    assert.equal(r.check(head).state, 'in_progress')
  })
})
void teamText
