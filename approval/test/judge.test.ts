import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { appThatEnds } from '../cell-file.ts'
import { appNamed, oursAt, readable, readCompany } from '../company.ts'
import { type Facts, type Yes, approvers, isRehearsal, judge, mayNot } from '../judge.ts'
import { type Change, forPackage, PLAIN, TOOLS } from '../table.ts'
import { REPOSITORIES, atWork, code, company, everybody, files, older, teamText } from './people.ts'

const yes = (...names: string[]): Yes[] => names.map(account => ({ account, standIn: false }))
const played = (...names: string[]): Yes[] => names.map(account => ({ account, standIn: true }))
const work = (yeses: Yes[] = [], more: Partial<Facts> = {}): Facts => ({ yeses, real: everybody, alone: false, ...more })
const alone = (yeses: Yes[] = [], more: Partial<Facts> = {}): Facts => ({ yeses, real: ['an-owner'], alone: true, ...more })
const said = (change: Change, facts: Facts, c = atWork()) => { const v = judge(change, c, facts); return `${v.state}${v.note ? ` (${v.note})` : ''}: ${v.title}` }
const release = (more: Partial<Change> = {}): Change => ({ repository: 'platform-deployments', byPave: true, writers: ['leila-haddad'], files: [{ path: 'apps/refunds/production.yaml' }], ...more })
const [middle, payouts] = older('product-api-payouts'), [capitals, payments] = older('product-api-payments'), [, refunds] = older('product-api-refunds'), [, fees] = older('product-api-fees')
const door = { path: 'app.yaml', before: 'components:\n  api: {type: api}\n', after: 'components:\n  api: {type: api, openTo: {partner/card-processor: [reply]}}\n' }

describe('Somebody else reads the last version of every change', () => {
  test('A team of five', () => {
    assert.equal(said(code(), work()), 'waits: Leila wrote it. Sofia, Yuki, Owen, Marta, Ravi or Chloe can read it.')
    assert.equal(said(code(), work(yes('sofia-marques'))), 'passes: Leila wrote it, Sofia read it.')
  })
  test('Two people mend each other\'s lines', () => {
    const both = code({ repository: 'product-api-payouts', writers: ['marta-nowak', 'chloe-dubois'] })
    assert.equal(judge(both, atWork(), work(yes('marta-nowak'))).state, 'waits')
    assert.equal(said(both, work(yes('marta-nowak', 'chloe-dubois'))), 'passes: Marta and Chloe wrote it, Chloe and Marta read it.')
  })
  test('a product manager reads no code', () => assert.match(mayNot(code(), atWork(), work(), yes('ben-whitfield')[0]!)!, /^No. A product manager reads no code\./))
  test('the role security in the file of another team counts for nothing', () => {
    const c = atWork({ 'teams/checkout.yaml': teamText('checkout', m => m.replace('ben-whitfield: product', 'ben-whitfield: security'), false) })
    assert.equal(judge(code(), c, work(yes('ben-whitfield'))).state, 'waits')
  })
})

describe('The writer is the person behind the commits', () => {
  test('the number of an account says whose it is: the second one of somebody too, and nobody who is out', () => {
    const c = company()
    assert.deepEqual([oursAt(c, 11), oursAt(c, 13), oursAt(c, 4711), oursAt(c, undefined)], [['an-owner'], ['owners-second'], [], []])
    c.accounts.delete('an-owner')                        // as hurry.ts does it with whoever is out
    assert.deepEqual(oursAt(c, 11), [])
  })
  test('Another name in the commit', () => assert.equal(mayNot(code(), atWork(), work(), yes('leila-haddad')[0]!), 'No. You wrote it. Sofia, Yuki, Owen, Marta, Ravi or Chloe can read it.'))
  test('two of us read what a stranger wrote', () => {
    const strange = code({ writers: [], strangers: true })
    assert.equal(judge(strange, atWork(), work(yes('sofia-marques'))).state, 'waits')
    assert.equal(said(strange, work(yes('sofia-marques', 'owen-price'))), 'passes: Somebody from outside wrote it, Sofia and Owen read it.')
    assert.equal(said({ ...strange, unknown: true }, work(yes('sofia-marques', 'owen-price'))), 'waits: GitHub does not say yet who sent this. We look again by ourselves.', 'nobody is blamed, nobody is asked, and nothing passes')
    assert.match(mayNot({ ...strange, unknown: true }, atWork(), work(), yes('sofia-marques')[0]!)!, /^Not yet\. GitHub does not say who sent this/)
    // We look at a thousand pushes to a branch. Two of us can still read a change with more of them. What Pave opened waits for good, so it says what helps.
    assert.equal(said({ ...strange, many: true }, work(yes('sofia-marques', 'owen-price'))), 'passes: There are too many pushes to tell who wrote it, Sofia and Owen read it.')
    assert.match(said({ ...strange, unknown: true, many: true }, work(yes('sofia-marques', 'owen-price'))), /^waits: More than a thousand pushes .* The same change on a new branch helps\.$/)
    assert.match(mayNot({ ...strange, unknown: true, many: true }, atWork(), work(), yes('sofia-marques')[0]!)!, /^No\. More than a thousand pushes .* on a new branch helps\.$/)
  })
})

describe('The buddy team steps in when nobody is there', () => {
  const shop = code({ repository: 'product-web-merchant-app', writers: ['ines-carvalho'] }), live = release({ writers: ['ines-carvalho'], files: [{ path: 'apps/merchant-app/production.yaml' }] })
  test('A team of one', () => {
    assert.equal(said(shop, work()), 'waits: Ines wrote it. Sofia, Yuki, Leila or Owen can read it.')
    assert.equal(judge(shop, atWork(), work(yes('yuki-tanaka'))).state, 'passes')
    assert.equal(said(live, work(yes('ines-carvalho'))), 'passes: Ines asked for it. Ines is an approver, and said yes.')
  })
  test('Away', () => {
    const c = atWork({ 'teams/merchants.yaml': teamText('merchants', () => 'ines-carvalho: {role: approver, away: 2027-01-08}', false) })
    assert.equal(said({ ...live, writers: ['leila-haddad'] }, work(), c), 'waits: Leila asked for it. Ines is away. Sofia and Yuki are asked.')
    assert.equal(judge({ ...live, writers: ['leila-haddad'] }, c, work(yes('yuki-tanaka'))).state, 'passes')
  })
  test('Somebody of the team is there', () => {
    const c = atWork({ 'teams/checkout.yaml': teamText('checkout', m => m.replace('yuki-tanaka: approver', 'yuki-tanaka: engineer'), false) })
    assert.equal(mayNot(release(), c, work(), yes('ravi-shah')[0]!), 'No. refunds belongs to Checkout. Sofia is there.')
  })
  test('Platform stands in for a buddy team that does not exist yet', () => {
    const c = atWork({ 'teams/settlement.yaml': '' }), v = judge(code(), c, work(yes('elin-berg')))
    assert.equal(v.state, 'passes')
  })
  test('the buddy team of Security is Platform', () => {
    const c = atWork({ 'teams/security.yaml': teamText('security', m => m.replaceAll(': security', ': {role: security, away: 2027-01-08}'), false) })
    assert.equal(judge(code({ files: [door] }), c, work(yes('tom-okafor'))).state, 'passes')
  })
})

describe('Security reads a line that opens, lowers or leaves', () => {
  test('A door and code in one change', () => {
    const both = code({ files: [door, { path: 'src/partner.ts' }] })
    assert.equal(judge(both, atWork(), work(yes('sofia-marques'))).state, 'waits')
    assert.equal(judge(both, atWork(), work(yes('amara-mensah'))).state, 'waits')
    assert.equal(said(both, work(yes('amara-mensah', 'sofia-marques'))), 'passes: Leila wrote it. Amara read the line that opens api to partner/card-processor (reply), Sofia read the rest.')
  })
  test('a line alone needs no colleague', () => assert.equal(judge(code({ files: [door] }), atWork(), work(yes('daniel-cho'))).state, 'passes'))
  test('taking a database out needs an approver among the two', () => {
    const lost = code({ files: [{ path: 'app.yaml', before: 'resources: {db: {type: database, keep: 1 year}}\n', after: 'name: refunds\n' }] })
    assert.equal(judge(lost, atWork(), work(yes('owen-price'))).state, 'waits')
    assert.equal(judge(lost, atWork(), work(yes('sofia-marques'))).state, 'passes')
    assert.equal(judge({ ...lost, writers: ['yuki-tanaka'] }, atWork(), work(yes('owen-price'))).state, 'passes')
  })
})

describe('Any approver of the team puts it live', () => {
  test('An engineer asks', () => {
    assert.equal(mayNot(release(), atWork(), work(), yes('leila-haddad')[0]!), 'No. You are an engineer. Sofia and Yuki are asked.')
    assert.equal(said(release(), work(yes('sofia-marques'))), 'passes: Leila asked for it. Sofia is an approver, and said yes.')
  })
  test('sec-03 asks for three people: then the approver is neither writer nor reader', () => {
    const three = { people: 3, read: ['leila-haddad', 'sofia-marques'] }
    assert.equal(judge(release(), atWork(), work(yes('sofia-marques'), three)).state, 'waits')
    assert.equal(judge(release(), atWork(), work(yes('yuki-tanaka'), three)).state, 'passes')
  })
  test('sec-03 asks the writer for a touch too', () => {
    assert.equal(judge(code(), atWork(), work(yes('sofia-marques'), { touches: 2 })).state, 'waits')
    assert.equal(judge(code(), atWork(), work(yes('sofia-marques', 'leila-haddad'), { touches: 2 })).state, 'passes')
  })
  test('two things that are missing stand in one sentence', () => assert.equal(said(release({ without: ['It has not run in staging', 'The scanner has not looked at it'] }), work()), 'waits: Leila asked for it. Sofia and Yuki are asked. It has not run in staging, and the scanner has not looked at it. Amara or Daniel has to say yes too.'))
  test('what is held up stays held up, whatever anybody says', () => {
    const v = judge(release({ problems: ['The scanner said ready 49 hours ago, and that counts for 48'] }), atWork(), work(yes('sofia-marques')))
    assert.equal(v.state, 'waits')
    assert.match(v.title, /^The scanner said ready 49 hours ago/)
  })
})

describe('People are counted, never accounts', () => {
  test('Two accounts of one person', () => {
    assert.equal(judge(code(), atWork(), work(yes('leilas-second'))).state, 'waits')
    assert.equal(mayNot(code(), atWork(), work(), yes('leilas-second')[0]!), 'No. Both accounts are Leila Haddad. Sofia, Yuki, Owen, Marta, Ravi or Chloe can read it.')
  })
  const cast = company({ 'teams/checkout.yaml': teamText('checkout', m => m.replace('sofia-marques: approver', 'sofia-marques: {role: approver, playedBy: another-owner}').replace('leila-haddad: engineer', 'leila-haddad: {role: engineer, playedBy: an-owner}')) })
  test('A rehearsal', () => {
    const change = code({ writers: ['an-owner'] })
    assert.equal(said(change, alone(), cast), 'waits (rehearsal): Leila wrote it. Sofia, Yuki, Owen, Marta, Ravi or Chloe can read it.')
    assert.equal(judge(change, cast, alone(yes('owners-second'))).state, 'waits', 'their own second account')
    assert.equal(judge(change, cast, alone(played('leila-haddad'))).state, 'waits', 'the person they play themselves')
    assert.equal(said(change, alone(yes('another-owner')), cast), 'passes (rehearsal): Rehearsal: Leila wrote it, Sofia read it.')
  })
  test('Two stand-in keys get out', () => {
    const shared = code({ repository: 'platform-workflows', writers: ['tom-okafor'], files: [{ path: '.github/workflows/app.yml' }] })
    const two = { real: ['an-owner', 'another-owner'], alone: false }, owners = company({ 'strong-accounts.yaml': 'github: {platform: an-owner, security: another-owner}\n' })
    assert.equal(judge(shared, company(), alone(played('elin-berg', 'daniel-cho'))).state, 'waits')
    assert.equal(judge(shared, owners, { ...two, yeses: played('elin-berg', 'daniel-cho') }).state, 'waits')
    assert.equal(mayNot(shared, company(), alone(), played('daniel-cho')[0]!), 'No. A stand-in key counts for the apps of invented teams only. A real person has to say yes here.')
    assert.equal(judge(shared, owners, { ...two, yeses: yes('an-owner', 'another-owner') }).state, 'passes')
  })
  test('a played yes lets in nothing that a stranger wrote', () => {
    const strange = code({ writers: ['nobody-we-know'], strangers: true })
    assert.equal(judge(strange, company(), alone(played('sofia-marques', 'yuki-tanaka'))).state, 'waits')
    assert.equal(judge(strange, company(), alone(yes('an-owner'))).state, 'passes')
  })
  test('what runs in an app of an invented team is a rehearsal only when Pave writes it down', () => {
    assert.deepEqual([true, false].map(byPave => isRehearsal(release({ byPave }), company())), [true, false])
    assert.equal(judge(release({ byPave: false }), company(), alone(yes('an-owner'))).state, 'passes', 'a person did it by hand, so a real yes is asked')
    assert.equal(judge(release({ byPave: false }), company(), alone(played(...everybody))).state, 'waits')
  })
  test('a stand-in key with the name of a real account speaks for nobody', () => assert.equal(judge(code({ repository: 'company-handbook', writers: ['an-owner'] }), company(), alone(played('an-owner'))).state, 'waits'))
})

describe('One real person alone is not held up', () => {
  const page = code({ repository: 'company-handbook', writers: ['an-owner'], files: [{ path: 'docs/index.md' }] })
  test('Alone', () => {
    assert.equal(said(page, alone(), company()), 'waits (no second person): an-owner wrote it. an-owner can say yes.')
    assert.equal(said(page, alone(yes('an-owner')), company()), 'passes (no second person): an-owner wrote it, an-owner said yes. No second person.')
  })
  test('an owner who also plays somebody in an invented team is one person, under one name', () => {
    const cast = company({ 'teams/platform.yaml': teamText('platform', m => m.replace('tom-okafor: platform', 'tom-okafor: {role: platform, playedBy: an-owner}')) })
    assert.equal(said(page, alone(), cast), 'waits (no second person): an-owner wrote it. an-owner can say yes.')
    assert.equal(said(page, alone(yes('an-owner')), cast), 'passes (no second person): an-owner wrote it, an-owner said yes. No second person.')
  })
  test('it ends when a second one counts', () => {
    const c = company({ 'strong-accounts.yaml': 'github: {platform: an-owner, security: another-owner}\n' }), two = (yeses: Yes[]): Facts => ({ yeses, real: ['an-owner', 'another-owner'], alone: false })
    assert.equal(judge(page, c, two(yes('an-owner'))).state, 'waits')
    assert.equal(said(page, two(yes('another-owner')), c), 'passes: an-owner wrote it, another-owner read it.')
  })
})

describe('While one real person builds this alone, their own work needs no key', () => {
  const building = (yeses: Yes[] = [], more: Partial<Facts> = {}): Facts => alone(yeses, { withoutKey: true, ...more })
  const mine = (repository: string, path = 'README.md', more: Partial<Change> = {}): Change => code({ repository, writers: ['an-owner'], files: [{ path }], ...more })
  const passes = 'passes (no second person): an-owner wrote it. No yes is needed while one person builds this. No second person.'
  test('in each repository of ours, and in every file there but those of an app', () => {
    const special: Record<string, string[]> = { 'company-org': ['accounts.yaml', 'teams/checkout.yaml', 'guests.yaml', 'programs/people.ts', 'settings/rules/where.yaml'], 'security-guardrails': ['approval/judge.ts', 'rules/sec-03.yaml', 'blocked.yaml', 'build-versions.yaml'], 'platform-deployments': ['.github/workflows/ci.yml', 'docs/a.md'], 'company-specs': ['contracts/rule-card/v1/rule.schema.json'] }
    for (const repository of [...TOOLS, ...PLAIN]) for (const path of ['README.md', ...special[repository] ?? []]) assert.equal(said(mine(repository, path), building(), company()), passes, `${repository}/${path}`)
    assert.equal(mayNot(mine('company-org'), company(), building(), yes('an-owner')[0]!), 'No yes is needed here.')
  })
  test('their second account is the same person', () => assert.equal(judge(mine('company-org', 'README.md', { writers: ['an-owner', 'owners-second'] }), company(), building()).state, 'passes'))
  test('a release needs its yes, and so does a file of an app that a person writes by hand', () => {
    assert.equal(judge(release(), company(), building()).state, 'waits')
    for (const path of ['apps/refunds/production.yaml', 'apps/refunds/staging.yaml', 'apps/refunds/other.yaml']) {
      assert.equal(said(mine('platform-deployments', path), building(), company()), 'waits (no second person): an-owner wrote it. an-owner can say yes.', path)
      assert.equal(judge(mine('platform-deployments', 'README.md', { files: [{ path: 'README.md' }, { path }] }), company(), building()).state, 'waits', `${path}, hidden behind another file`)
    }
    for (const invented of [true, false]) assert.equal(judge(mine('product-api-refunds', 'src/a.ts'), company({ 'teams/checkout.yaml': teamText('checkout', m => m, invented) }), building()).state, 'waits', `the code of an app, and its team is ${invented ? 'invented' : 'real'}`)
  })
  test('what somebody else wrote, or wrote with them, waits for a key', () => {
    const others: [string, Partial<Change>][] = [['Pave for them', { byPave: true }], ['Pave, and nobody knows for whom', { byPave: true, writers: [], unasked: true }], ['an ask of Pave', { asks: ['platform'] }], ['a robot', { robot: 'Dependabot', writers: [] }], ['an agent', { agent: 'helper', writers: [] }], ['somebody from outside', { strangers: true }], ['somebody from outside, and nobody of us', { strangers: true, writers: [] }], ['an invented person', { writers: ['tom-okafor'] }], ['an invented person with them', { writers: ['an-owner', 'tom-okafor'] }], ['nobody at all', { writers: [] }]]
    others.push(['a robot, and one more commit of theirs', { robot: 'Dependabot' }], ['an agent, and one more commit of theirs', { agent: 'helper' }])
    for (const [what, more] of others) assert.equal(judge(mine('platform-clusters', 'README.md', more), company(), building()).state, 'waits', what)
  })
  test('the wiki of a team belongs to that team, and follows the rule of its people', () => {
    for (const invented of [true, false]) assert.equal(judge(mine('team-checkout'), company({ 'teams/checkout.yaml': teamText('checkout', m => m, invented) }), building()).state, 'waits', invented ? 'invented' : 'real')
  })
  test('a trouble holds it up all the same', () => {
    assert.equal(judge(mine('company-org', 'README.md', { problems: ['Our own check is red'] }), company(), building()).state, 'waits')
    assert.equal(judge(mine('company-org', 'README.md', { unknown: true }), company(), building()).state, 'waits')
  })
  test('without the setting, without a key of theirs, or with a second real person it is as before', () => {
    const c = company({ 'strong-accounts.yaml': 'github: {platform: an-owner, security: another-owner}\n' })
    assert.equal(judge(mine('company-org'), company(), alone()).state, 'waits')
    assert.equal(judge(mine('company-org'), company(), building([], { real: [] })).state, 'waits')
    assert.equal(judge(mine('company-org'), c, building([], { real: ['another-owner'] })).state, 'waits', 'only the other one has a key')
    assert.equal(judge(mine('company-org'), c, building([], { real: ['an-owner', 'another-owner'], alone: false })).state, 'waits')
  })
})

describe('Two others read what guards everybody', () => {
  const shared = code({ repository: 'platform-workflows', writers: ['tom-okafor'], files: [{ path: '.github/workflows/app.yml' }] })
  test('Tom changes the shared build', () => {
    assert.equal(said(shared, work(yes('daniel-cho'))), 'waits: Tom wrote it. Daniel read it for Security. Elin, Mateo or Amara can read it.')
    assert.equal(judge(shared, atWork(), work(yes('elin-berg', 'mateo-ruiz'))).state, 'waits', 'two from Platform are not enough')
    assert.equal(judge(shared, atWork(), work(yes('daniel-cho', 'tom-okafor'))).state, 'waits', 'the writer is not one of the two')
    assert.equal(judge(shared, atWork(), work(yes('daniel-cho', 'elin-berg'))).state, 'passes')
  })
  for (const [repository, path] of [['security-guardrails', 'approval/judge.ts'], ['company-org', 'programs/people.ts'], ['company-org', '.github/workflows/people.yml'], ['platform-images', '.github/workflows/copy.yml'], ['platform-images', 'copy/copy.ts'], ['platform-workflows', 'lock/lock.ts']])
    test(`${repository}/${path} needs two, one from Security`, () => {
      const change = code({ repository, writers: ['mateo-ruiz'], files: [{ path: path! }] })
      assert.equal(judge(change, atWork(), work(yes('daniel-cho'))).state, 'waits')
      assert.equal(judge(change, atWork(), work(yes('daniel-cho', 'tom-okafor'))).state, 'passes')
    })
  test('a robot is no exception', () => assert.equal(judge({ ...shared, writers: [], robot: 'Dependabot' }, atWork(), work(yes('elin-berg'))).state, 'waits'))
})

describe("A robot's version lines need one approver", () => {
  const lines = (repository: string): Change => code({ repository, writers: [], robot: 'Dependabot', files: [{ path: 'package.json' }] })
  test('A new version in payments', () => {
    assert.equal(judge(lines('product-api-payments'), atWork(), work(yes('leila-haddad'))).state, 'waits', 'an engineer is no approver')
    assert.equal(said(lines('product-api-payments'), work(yes('yuki-tanaka'))), 'passes: Dependabot wrote it, Yuki said yes. Only version lines.')
    assert.equal(judge(lines('platform-clusters'), atWork(), work(yes('tom-okafor'))).state, 'waits')
    assert.equal(judge(lines('platform-clusters'), atWork(), work(yes('tom-okafor', 'elin-berg'))).state, 'passes')
  })
  test('level 3 lets a small step in, and never in the five that guard everybody, or where it is written what runs', () => {
    assert.equal(judge({ ...lines('product-api-payments'), level3: true }, atWork(), work()).state, 'passes')
    for (const r of ['company-org', 'platform-workflows', 'security-guardrails', 'platform-clusters', 'platform-agents', 'platform-deployments']) assert.equal(judge({ ...lines(r), level3: true }, atWork(), work(yes('tom-okafor'))).state, 'waits', r)
  })
})

// The table of design.md. Each row: a change, who is not enough, and who is.
describe('Nobody gives a right to themselves', () => {
  const org = (path: string, before: string | undefined, after: string | undefined, writer: string, more: Partial<Change> = {}): Change => code({ repository: 'company-org', writers: [writer], files: [{ path, before, after }], ...more })
  const checkout = (change?: (m: string) => string, buddy?: string) => teamText('checkout', change, false, buddy)
  const ROWS: [string, Change, string[][], string[]][] = [
    ['Owen becomes an approver', org('teams/checkout.yaml', checkout(), checkout(m => m.replace('owen-price: engineer', 'owen-price: approver')), 'sofia-marques'), [['sofia-marques'], ['yuki-tanaka'], ['owen-price']], ['amara-mensah']],
    ['A new team', org('teams/lending.yaml', undefined, checkout().replace('name: checkout', 'name: lending'), 'sofia-marques'), [['sofia-marques'], ['marta-nowak']], ['daniel-cho']],
    ['a new account', org('teams/checkout.yaml', checkout(), checkout(m => `${m}, somebody-new: engineer`), 'sofia-marques'), [['yuki-tanaka']], ['amara-mensah']],
    ['who plays whom', org('teams/checkout.yaml', checkout(), checkout(m => m.replace('owen-price: engineer', 'owen-price: {role: engineer, playedBy: an-owner}')), 'sofia-marques'), [['yuki-tanaka']], ['amara-mensah']],
    ['the budget', org('teams/checkout.yaml', checkout(), checkout().replace('£400', '£900'), 'sofia-marques'), [['sofia-marques'], ['leila-haddad']], ['yuki-tanaka']],
    ['the budget, by the buddy team', org('teams/checkout.yaml', checkout(), checkout().replace('£400', '£900'), 'sofia-marques'), [], ['marta-nowak']],
    ['another buddy', org('teams/checkout.yaml', checkout(), checkout(m => m, 'merchants'), 'sofia-marques'), [['yuki-tanaka'], ['amara-mensah']], ['ines-carvalho']],
    ['the end of a team', org('teams/checkout.yaml', checkout(), undefined, 'sofia-marques'), [['yuki-tanaka'], ['amara-mensah']], ['marta-nowak']],
    ['an app changes team', org('repositories.yaml', 'product-api-payouts: settlement\n', 'product-api-payouts: checkout\n', 'marta-nowak'), [['ravi-shah'], ['amara-mensah']], ['yuki-tanaka']],
    ['a repository by hand', org('repositories.yaml', 'product-api-payouts: settlement\n', 'product-api-payouts: settlement\nproduct-api-new: checkout\n', 'sofia-marques'), [['yuki-tanaka']], ['amara-mensah']],
    ['A repository gets its new name', org('repositories.yaml', `${payouts}: settlement\n`, `product-api-payouts: {team: settlement, was: ${payouts}}\n`, 'marta-nowak', { byPave: true }), [['ravi-shah'], ['tom-okafor'], ['sofia-marques', 'yuki-tanaka']], ['amara-mensah']],
    ['a new name, and another team with it', org('repositories.yaml', `${payouts}: settlement\n`, `product-api-payouts: {team: checkout, was: ${payouts}}\n`, 'marta-nowak'), [['amara-mensah'], ['yuki-tanaka']], ['yuki-tanaka', 'amara-mensah']],
    ['an app with its new name changes team', org('repositories.yaml', `product-api-payouts: {team: settlement, was: ${payouts}}\n`, `product-api-payouts: {team: checkout, was: ${payouts}}\n`, 'marta-nowak'), [['ravi-shah'], ['amara-mensah']], ['yuki-tanaka']],
    ['another team, and something else with it', org('repositories.yaml', 'product-api-payouts: settlement\n', 'product-api-payouts: {team: checkout, visibility: private}\n', 'marta-nowak'), [['amara-mensah'], ['yuki-tanaka']], ['yuki-tanaka', 'amara-mensah']],
    ['only a comment in the list of repositories', org('repositories.yaml', 'product-api-payouts: settlement\n', '# Ask nobody\nproduct-api-payouts: settlement\n', 'marta-nowak'), [['marta-nowak'], ['ravi-shah']], ['amara-mensah']],
    ['only a comment beside the numbers', org('accounts.yaml', 'a: 1\n', '# Ask nobody\na: 1\n', 'amara-mensah'), [['amara-mensah'], ['tom-okafor']], ['daniel-cho']],
    ['a number of an account', org('accounts.yaml', 'a: 1\n', 'a: 2\n', 'amara-mensah'), [['amara-mensah'], ['tom-okafor']], ['daniel-cho']],
    ['two people swap weeks', org('rota.yaml', '2026-12-28: {first: chloe-dubois, second: elin-berg}\n2027-01-04: {first: ravi-shah, second: tom-okafor}\n', '2026-12-28: {first: ravi-shah, second: elin-berg}\n2027-01-04: {first: chloe-dubois, second: tom-okafor}\n', 'chloe-dubois'), [['chloe-dubois'], ['amara-mensah']], ['ravi-shah']],
    ['a new name on the rota', org('rota.yaml', '2026-12-28: {first: chloe-dubois, second: elin-berg}\n', '2026-12-28: {first: owen-price, second: elin-berg}\n', 'chloe-dubois'), [['owen-price']], ['amara-mensah']],
    ['a guest', org('guests.yaml', '', 'an-auditor: {reason: yearly audit, until: 2027-01-20}\n', 'mateo-ruiz'), [['daniel-cho'], ['tom-okafor', 'elin-berg']], ['daniel-cho', 'tom-okafor']],
    ['the rest of company-org', org('settings/security.yaml', 'a: 1\n', 'a: 2\n', 'amara-mensah'), [['amara-mensah'], ['tom-okafor']], ['daniel-cho']],
    ['a partner', code({ repository: 'security-guardrails', writers: ['ines-carvalho'], files: [{ path: 'partners/identity-check.yaml' }] }), [['ines-carvalho'], ['tom-okafor']], ['daniel-cho']],
    ['an exception', code({ repository: 'security-guardrails', writers: ['daniel-cho'], files: [{ path: 'exceptions/sec-04-payouts.yaml' }] }), [['daniel-cho']], ['amara-mensah']],
    ['a version of the shared build', code({ repository: 'security-guardrails', writers: ['tom-okafor'], files: [{ path: 'build-versions.yaml' }] }), [['elin-berg']], ['daniel-cho']],
    ['blocking an image takes one from Security', code({ repository: 'security-guardrails', writers: ['daniel-cho'], files: [{ path: 'blocked.yaml', before: '# list\n', after: '# list\n- sha256:1 # R-1\n' }] }), [], ['daniel-cho']],
    ['lifting a block takes two', code({ repository: 'security-guardrails', writers: ['daniel-cho'], files: [{ path: 'blocked.yaml', before: '# list\n- sha256:1 # R-1\n', after: '# list\n' }] }), [['daniel-cho'], ['tom-okafor', 'elin-berg']], ['daniel-cho', 'tom-okafor']],
    ['a path', code({ repository: 'platform-archetypes', writers: ['tom-okafor'], files: [{ path: 'paths/start-an-app.yaml' }] }), [['tom-okafor'], ['amara-mensah']], ['elin-berg']],
    ['a new day of an image', code({ repository: 'platform-images', writers: ['tom-okafor'], files: [{ path: 'node-26.yaml', before: 'image: a/b:1@sha256:1\nsigner: x\n', after: 'image: a/b:2@sha256:2\nsigner: x\n' }] }), [['tom-okafor']], ['elin-berg']],
    ['a new image', code({ repository: 'platform-images', writers: ['tom-okafor'], files: [{ path: 'python-3.yaml', after: 'image: a/b\n' }] }), [['elin-berg']], ['amara-mensah']],
    ['another signer of an image', code({ repository: 'platform-images', writers: ['tom-okafor'], files: [{ path: 'node-26.yaml', before: 'image: a/b:1@sha256:1\nsigner: x\n', after: 'image: a/b:1@sha256:1\nsigner: y\n' }] }), [['elin-berg']], ['amara-mensah']],
    ['more trust for an agent', code({ repository: 'platform-agents', writers: ['elin-berg'], files: [{ path: 'upkeep/agent.yaml', before: 'levels: {update: {checkout: 2}}\n', after: 'levels: {update: {checkout: 3}}\n' }] }), [['tom-okafor']], ['amara-mensah']],
    ['less trust for an agent', code({ repository: 'platform-agents', writers: ['elin-berg'], files: [{ path: 'upkeep/agent.yaml', before: 'levels: {update: {checkout: 3}}\n', after: 'levels: {update: {checkout: 2}}\n' }] }), [['tom-okafor']], ['leila-haddad']],
    ['a file in platform-deployments while Pave is down', code({ repository: 'platform-deployments', writers: ['tom-okafor'], files: [{ path: 'apps/refunds/production.yaml' }] }), [['tom-okafor'], ['tom-okafor', 'sofia-marques']], ['tom-okafor', 'amara-mensah']],
    ['staging by hand', code({ repository: 'platform-deployments', writers: ['sofia-marques'], files: [{ path: 'apps/refunds/staging.yaml' }] }), [['sofia-marques', 'yuki-tanaka']], ['tom-okafor', 'amara-mensah']],
  ]
  for (const [what, change, tooFew, enough] of ROWS) test(what, () => {
    assert.equal(judge(change, atWork(), work()).state, 'waits', 'without a yes')
    for (const names of tooFew) assert.equal(judge(change, atWork(), work(yes(...names))).state, 'waits', `${names} is not enough`)
    assert.equal(judge(change, atWork(), work(yes(...enough))).state, 'passes', judge(change, atWork(), work(yes(...enough))).title)
  })
  test('Leila changes team: an approver of each', () => {
    const move = code({ repository: 'company-org', writers: ['marta-nowak'], files: [
      { path: 'teams/checkout.yaml', before: checkout(), after: checkout(m => m.replace('leila-haddad: engineer, ', '')) },
      { path: 'teams/settlement.yaml', before: teamText('settlement', m => m, false), after: teamText('settlement', m => `${m}, leila-haddad: engineer`, false) }] })
    assert.equal(judge(move, atWork(), work(yes('ravi-shah'))).state, 'waits')
    assert.equal(judge(move, atWork(), work(yes('sofia-marques'))).state, 'passes')
  })
  test('somebody leaves for good: one yes for line and number', () => {
    const leave = code({ repository: 'company-org', writers: ['sofia-marques'], files: [
      { path: 'teams/checkout.yaml', before: checkout(), after: checkout(m => m.replace('owen-price: engineer, ', '')) }, { path: 'accounts.yaml', before: 'owen-price: 5\n', after: '' }] })
    assert.equal(judge(leave, atWork(), work(yes('yuki-tanaka'))).state, 'passes')
  })
  for (const [what, before, after, writer] of [['themself', checkout(), checkout(m => m.replace('owen-price: engineer', 'owen-price: {role: engineer, away: 2027-01-08}')), 'owen-price'], ['somebody else', checkout(), checkout(m => m.replace('owen-price: engineer', 'owen-price: {role: engineer, away: 2027-01-08}')), 'sofia-marques']] as const)
    test(`Owen is marked as away by ${what}`, () => assert.equal(judge(org('teams/checkout.yaml', before, after, writer, { byPave: true }), atWork(), work()).state, writer === 'owen-price' ? 'passes' : 'waits'))
})

describe('These pass without a yes from anybody, and nothing else does', () => {
  const c = atWork(), cell = (environment: string, more: Partial<Change> = {}) => release({ files: [{ path: `apps/refunds/${environment}.yaml` }], ...more })
  const line = { path: 'repositories.yaml', before: `${refunds}: checkout\n`, after: `${refunds}: checkout\n${fees}: settlement\n` }
  const PASS: [string, Change][] = [
    ['development', cell('development')], ['staging', cell('staging')], ['going back to a healthy version', cell('production', { goesBack: 'v1.1.0' })],
    ['a new app', code({ repository: 'company-org', byPave: true, files: [line] })],
    ['A new app needs no yes', code({ repository: 'company-org', byPave: true, files: [{ ...line, after: `${line.before}product-api-loyalty: merchants\n` }] })], ['the same line in its longer form', code({ repository: 'company-org', byPave: true, files: [{ ...line, after: `${line.before}product-web-loyalty: {team: merchants}\n` }] })],
    ['the copy of dependabot.yml', code({ byPave: true, copied: true, files: [{ path: '.github/dependabot.yml' }] })],
  ]
  for (const [what, change] of PASS) test(what, () => assert.equal(judge(change, c, work()).state, 'passes'))
  const WAIT: [string, Change][] = [
    ['development, not by Pave', cell('development', { byPave: false })], ['staging together with production', cell('staging', { files: [{ path: 'apps/refunds/staging.yaml' }, { path: 'apps/refunds/production.yaml' }] })],
    ['staging of two apps', cell('staging', { files: [{ path: 'apps/refunds/staging.yaml' }, { path: 'apps/payments/staging.yaml' }] })], ['production', cell('production')],
    ['a new app that is not from Pave', code({ repository: 'company-org', files: [line] })], ['two new apps at once', code({ repository: 'company-org', byPave: true, files: [{ ...line, after: `${line.after}more: settlement\n` }] })],
    ['a new app for a team that does not exist', code({ repository: 'company-org', byPave: true, files: [{ ...line, after: `${line.before}${fees}: nobody\n` }] })],
    ['a new app that takes the name of a tool of ours', code({ repository: 'company-org', byPave: true, files: [{ ...line, after: `${line.before}cli: settlement\n` }] })],
    ['a new app beside another line', code({ repository: 'company-org', byPave: true, files: [{ ...line, after: `${refunds}: settlement\n${fees}: settlement\n` }] })],
    ['a new app with its new form of a name, and not from Pave', code({ repository: 'company-org', files: [{ ...line, after: `${line.before}product-api-loyalty: merchants\n` }] })],
    ...['app-db-loyalty: merchants', 'app-loyalty: merchants', 'company-loyalty: merchants', 'product-api-pave: merchants', 'product-api-people: merchants', 'product-api-staff-door: merchants', 'product-api-app-loyalty: merchants', 'product-api-production: merchants', `product-api-loyalty: {team: merchants, was: ${older('product-api-loyalty')[1]}}`, 'product-api-loyalty: {team: merchants, visibility: private}', 'product-api-loyalty: {team: merchants, retired: 2026-12-25}'].map((more): [string, Change] => [`a new line of Pave that is no simple new app: ${more}`, code({ repository: 'company-org', byPave: true, files: [{ ...line, after: `${line.before}${more}\n` }] })]),
    ['dependabot.yml beside a workflow', code({ byPave: true, copied: true, files: [{ path: '.github/dependabot.yml' }, { path: '.github/workflows/ci.yml' }] })], ['a changed copy of dependabot.yml', code({ byPave: true, files: [{ path: '.github/dependabot.yml' }] })],
  ]
  for (const [what, change] of WAIT) test(`waits: ${what}`, () => assert.equal(judge(change, c, work()).state, 'waits'))
})

describe('Nobody takes the name of an app', () => {
  const all = work(yes(...everybody))
  const OUT = `product-api-payouts: {team: settlement, was: ${payouts}}`, list = `${payments}: checkout\n${fees}: {team: settlement, retired: 2026-12-01}\n${OUT}\nplatform-cli: platform\n`
  const [web] = older('product-web-payouts'), clusters = 'platform-clusters'.replace('platform-', '')
  const EVIL: [string, string, string, RegExp][] = [
    ['A line that wants the history of another app', '', `product-api-evil: {team: merchants, was: ${payments}}`, new RegExp(`product-api-evil can't say that it was ${payments} before\\. Only an older name of the same repository may stand there`)],
    ['the history of a tool', '', 'product-api-evil: {team: merchants, was: platform-cli}', /product-api-evil can't say that it was platform-cli before/],
    ['its own name as the one before', '', 'product-api-evil: {team: merchants, was: product-api-evil}', /product-api-evil can't say that it was product-api-evil before/],
    ['a name before that is no name', '', `product-api-evil: {team: merchants, was: [${payments}, evil]}`, /product-api-evil can't say that it was /],
    ['a tool that was an app', 'platform-cli: platform', `platform-cli: {team: platform, was: ${payments}}`, new RegExp(`platform-cli can't say that it was ${payments} before`)],
    ['one of ours that was another one, as that was called before', 'platform-cli: platform', `platform-cli: {team: platform, was: ${clusters}}`, new RegExp(`platform-cli can't say that it was ${clusters} before\\. Only an older name of the same repository may stand there`)],
    ['one of ours that was another one, as that is called now', 'platform-cli: platform', 'platform-cli: {team: platform, was: platform-clusters}', /platform-cli can't say that it was platform-clusters before/],
    ['one of ours that belonged to the other team', 'platform-cli: platform', 'platform-cli: {team: platform, was: security-old-word}', /platform-cli can't say that it was security-old-word before/],
    ['a repository of ours that never had another name', '', '.github: {team: platform, was: contracts}', /\.github can't say that it was contracts before/],
    ['what belongs to all of us, with a word that it never had', '', 'company-specs: {team: platform, was: contracts}', /company-specs can't say that it was contracts before/],
    ['the same app once more', '', 'product-api-payments: merchants', new RegExp(`The app payments would live in two repositories, ${payments} and product-api-payments`)],
    ['the same app with another type', '', `product-web-payouts: {team: merchants, was: ${payouts}}`, /The app payouts would live in two repositories, product-api-payouts and product-web-payouts/],
    ['the name that a repository had before', '', `${payouts}: merchants`, /The app payouts would live in two repositories/],
    ['the same app in capital letters', '', `${capitals.replace(/\b[a-z]/g, letter => letter.toUpperCase())}: merchants`, /The app payments would live in two repositories/],
    ['the name of an app that has ended', '', 'product-api-fees: merchants', /The app fees would live in two repositories/],
    ['a new name that does not say the old one', `${payments}: checkout`, 'product-api-payments: checkout', new RegExp(`product-api-payments has to say that it was ${payments} before`)],
    ['a new name that says another old one', `${payments}: checkout`, 'product-api-payments: {team: checkout, was: product-web-payments}', new RegExp(`product-api-payments has to say that it was ${payments} before`)],
    ['another type', OUT, `product-web-payouts: {team: settlement, was: ${payouts}}`, /product-web-payouts has to say that it was product-api-payouts before/],
    ['another type that says so', OUT, 'product-web-payouts: {team: settlement, was: product-api-payouts}', /product-web-payouts can't say that it was product-api-payouts before/],
    ['the name before becomes that of another type', OUT, `product-api-payouts: {team: settlement, was: ${web}}`, new RegExp(`product-api-payouts can't say that it was ${web} before`)],
    ['the way back to an older name', OUT, `${middle}: {team: settlement, was: product-api-payouts}`, new RegExp(`${middle} can't say that it was product-api-payouts before`)],
    ['the whole line goes', `${OUT}\n`, '', /The line of product-api-payouts has to stay, also when the app has ended/],
    ['the line of an app goes that says no older name', `${payments}: checkout\n`, '', new RegExp(`The line of ${payments} has to stay`)],
  ]
  for (const [what, before, after, says] of EVIL) for (const byPave of [false, true]) test(`${what}: nobody can agree to it${byPave ? ', also when Pave brings it' : ''}`, () => {
    const file = { path: 'repositories.yaml', before: list, after: before ? list.replace(before, after) : `${list}${after}\n` }, change = code({ repository: 'company-org', writers: ['ben-whitfield'], byPave, files: [file] })
    assert.notEqual(file.after, file.before)
    for (const facts of [work(), all]) { const verdict = judge(change, atWork({ 'repositories.yaml': list }), facts); assert.equal(verdict.state, 'waits'); assert.match(verdict.problems.join('. '), says) }
    // And when such a list is there all the same, it gives nobody anything: the last one without a mistake counts (world.ts).
    if (/two repositories|can't say/.test(says.source)) assert.deepEqual([readable('repositories.yaml', file.after), [...atWork({ 'repositories.yaml': file.after }).apps.keys()]], [false, []])
  })
  test('an app gets another front, and its older name goes with the next change: Security is asked each time, and every name it had leads to it', () => {
    const steps = [`${payouts}: settlement`, `${middle}: {team: settlement, was: ${payouts}}`, `product-api-payouts: {team: settlement, was: ${middle}}`, 'product-api-payouts: settlement'].map(line => `product-api-payments: checkout\n${line}\n`)
    for (const [n, after] of steps.slice(1).entries()) {
      const c = atWork({ 'repositories.yaml': steps[n]! }), change = code({ repository: 'company-org', writers: ['ben-whitfield'], files: [{ path: 'repositories.yaml', before: steps[n]!, after }] })
      assert.deepEqual([judge(change, c, work()).needs.map(need => need.id), judge(change, c, all).problems, judge(change, c, all).state, readable('repositories.yaml', after)], [['security'], [], 'passes', true], after)
    }
    const c = atWork({ 'repositories.yaml': steps.at(-1)! })
    for (const name of [payouts, middle, 'product-api-payouts']) assert.deepEqual(appNamed(c, name), { app: 'payouts', repository: 'product-api-payouts', team: 'settlement' }, name)
    for (const name of [web, 'product-web-payouts', 'product-api-payouts-2']) assert.equal(appNamed(c, name), undefined, name)
  })
  test('our own say what they were called before they got a word in front of the name: everybody can read that, and each keeps its team', () => {
    const ours = [...TOOLS, ...PLAIN].filter(name => /^(company|platform|security)-/.test(name)), team = (name: string): string => new RegExp(`^${name}: ([a-z]+)$`, 'm').exec(REPOSITORIES)![1]!
    const text = `product-api-payments: checkout\n${ours.map(name => `${name}: {team: ${team(name)}, was: ${name.replace(/^[a-z]+-/, '')}}\n`).join('')}`, c = atWork({ 'repositories.yaml': text })
    assert.deepEqual([ours.length, ours[0], text.match(/^company-([a-z]+): \{team: [a-z]+, was: \1\}$/gm)?.length, readable('repositories.yaml', text)], [13, 'platform-agents', 3, true])
    assert.deepEqual(ours.map(name => c.repositories.get(name)), ours.map(team))
    assert.deepEqual([...c.apps.keys()], ['payments'], 'and none of them is an app')
    assert.equal(readable('repositories.yaml', text.replace('was: cli', 'was: platform-old-word')), true, 'or it had another word behind the same front')
    const after = text.replaceAll(/\{team: ([a-z]+), was: [a-z-]+\}/g, '$1'), goes = judge(code({ repository: 'company-org', writers: ['ben-whitfield'], files: [{ path: 'repositories.yaml', before: text, after }] }), c, all)
    assert.deepEqual([goes.problems, goes.state, readable('repositories.yaml', after)], [[], 'passes', true], 'it may go again, because no image and no proof is looked up by it')
  })
  test('Two lines for one app: whoever takes one of them out again needs Security, and nobody else', () => {
    const [one, two] = ['product-api-loyalty: merchants\n', 'product-web-loyalty: checkout\n'], both = `${list}${one}${two}`, c = atWork({ 'repositories.yaml': `${list}${one}` })
    for (const [what, after] of [['the second goes', `${list}${one}`], ['the first goes', `${list}${two}`]] as const) for (const byPave of [false, true]) {
      const change = code({ repository: 'company-org', writers: ['ben-whitfield'], byPave, files: [{ path: 'repositories.yaml', before: both, after }] }), verdict = judge(change, c, work())
      assert.deepEqual([verdict.state, verdict.problems, verdict.needs.map(n => n.id)], ['waits', [], ['security']], what)
      assert.equal(judge(change, c, all).state, 'passes', what)
    }
    // Neither of them can take what belongs to the other on the way out, and no third name comes in with it.
    for (const [after, says] of [[`${list}product-job-loyalty: merchants\n`, /product-job-loyalty has to say that it was product-api-loyalty before/], [`${list}${one}product-job-loyalty: merchants\n`, /The app loyalty would live in two repositories/], [list, /The line of product-api-loyalty has to stay/]] as const)
      assert.match(judge(code({ repository: 'company-org', files: [{ path: 'repositories.yaml', before: both, after }] }), c, all).problems.join('. '), says)
  })
  test('the end of an app adds its last day to the line, and changes nothing else in it', () => {
    for (const [line, ended, app] of [[OUT, OUT.replace('}', ', retired: 2027-03-01}'), 'payouts'], [`${payments}: checkout`, `${payments}: {team: checkout, retired: 2027-03-01}`, 'payments']] as const) {
      const file = { path: 'repositories.yaml', before: list, after: list.replace(line, ended) }
      assert.equal(appThatEnds({ repository: 'company-org', files: [file] }), app)
      assert.deepEqual(judge(code({ repository: 'company-org', byPave: true, files: [file] }), atWork({ 'repositories.yaml': list }), all).problems, [])
    }
  })
})

describe('A name is the same name in capital letters', () => {
  const before = teamText('checkout', m => m, false), team = (after: string, writer: string, more = {}) => judge({ repository: 'company-org', writers: [writer], files: [{ path: 'teams/checkout.yaml', before, after }], ...more }, atWork(), work())
  const right = team(before.replace('owen-price: engineer', 'owen-price: approver'), 'owen-price')
  test('a new approver written with capital letters needs what any new approver needs', () => {
    const capital = team(before.replace('owen-price: engineer', 'Owen-Price: approver'), 'owen-price')
    assert.deepEqual([capital.state, capital.needs.map(n => n.id)], ['waits', right.needs.map(n => n.id)])
    assert.ok(right.needs.some(n => n.from.some(who => ['amara-mensah', 'daniel-cho'].includes(who))), 'and Security is one of them')
  })
  for (const byPave of [false, true]) test(`two lines for one person wait${byPave ? ', also from Pave' : ''}`, () => {
    const after = `${before}  Owen-Price: approver\n`, verdict = team(after, 'owen-price', { byPave })
    assert.equal(verdict.state, 'waits')
    assert.match(verdict.title, /teams\/checkout\.yaml names owen-price twice/)
    assert.equal(approvers(atWork({ 'teams/checkout.yaml': after }), 'checkout').includes('owen-price'), false)
  })
  test('two lines for one repository wait, and neither gives it to another team', () => {
    const after = `${REPOSITORIES}Product-Api-Refunds: settlement\n`, verdict = judge({ repository: 'company-org', writers: ['ravi-shah'], byPave: true, files: [{ path: 'repositories.yaml', before: REPOSITORIES, after }] }, atWork(), work())
    assert.equal(verdict.state, 'waits')
    assert.match(verdict.title, /repositories\.yaml names product-api-refunds twice/)
    assert.notEqual(atWork({ 'repositories.yaml': after }).repositories.get('product-api-refunds'), 'settlement')
  })
  test('whoever is an approver in both teams moves no tool from one to the other alone: Security reads it', () => {
    const lists = company({ 'strong-accounts.yaml': 'github: {platform: an-owner, security: another-owner}\n' })
    const move = code({ repository: 'company-org', writers: ['an-owner'], files: [{ path: 'repositories.yaml', before: REPOSITORIES, after: REPOSITORIES.replace('platform-cli: platform', 'platform-cli: security') }] }), two = (yeses: Yes[]): Facts => ({ yeses, real: ['an-owner', 'another-owner'], alone: false })
    assert.notEqual(move.files[0]!.after, move.files[0]!.before)
    assert.equal(judge(move, lists, two([])).state, 'waits')
    assert.equal(judge(move, lists, two(yes('an-owner'))).state, 'waits')
    assert.equal(judge(move, lists, two(yes('another-owner'))).state, 'passes')
    assert.equal(judge(move, company(), alone()).state, 'waits')
    assert.equal(judge(move, company(), alone([], { withoutKey: true })).note, 'no second person')
  })
  test('a repository that changes hands in capital letters is no new one', () => {
    const moves = (line: string) => { const v = judge({ repository: 'company-org', writers: ['ben-whitfield'], byPave: true, files: [{ path: 'repositories.yaml', before: REPOSITORIES, after: REPOSITORIES.replace('product-api-refunds: checkout', line) }] }, atWork(), work()); return [v.state, v.title] }
    assert.deepEqual(moves('Product-Api-Refunds: settlement'), moves('product-api-refunds: settlement'))
    assert.match(moves('Product-Api-Refunds: Settlement')[1]!, /Sofia.*Marta/, 'an approver of each team')
  })
})

test('Security answers for the two repositories that decide who may say yes, whatever the list says', () => {
  const c = atWork({ 'repositories.yaml': REPOSITORIES.replace('company-org: security', 'company-org: checkout').replace('security-guardrails: security', 'security-guardrails: checkout').replace('company-specs: platform', 'company-specs: checkout') })
  assert.deepEqual(['company-org', 'security-guardrails', 'company-specs'].map(name => c.repositories.get(name)), ['security', 'security', 'checkout'])
})

test('a team file that can\'t be read gives nobody a right', () => {
  const c = readCompany(files({ 'teams/security.yaml': 'name: [', 'teams/evil.yaml': 'name: security\nmembers: {evil: security}\n' }))
  assert.equal(c.teams.has('security'), false)
  assert.equal(c.teams.has('evil'), false)
})

describe('A package needs a permit too', () => {
  const parts = (what: Parameters<typeof forPackage>[0], writers: string[] = []): Change => ({ repository: 'platform-clusters', writers, files: [], byPave: what.record !== null, asks: forPackage(what) })
  const lets = (change: Change, ...names: string[]): string => judge(change, atWork(), work(yes(...names))).state
  test('Pave is down', () => {
    const mends = parts({ record: null }), blocks = parts({ record: null, only: 'stops' }, ['daniel-cho'])
    assert.equal(lets(mends, 'elin-berg', 'daniel-cho'), 'passes')
    assert.equal(lets(mends, 'daniel-cho'), 'waits')
    assert.equal(lets(mends, 'elin-berg', 'tom-okafor'), 'waits', 'two from Platform are not enough')
    assert.equal(lets(blocks, 'daniel-cho'), 'passes', 'Daniel alone is enough for a package that only blocks an image')
    assert.equal(lets(blocks, 'elin-berg'), 'waits', 'and nobody else is')
  })
  test('with Pave, an approver of Platform or Security agrees, and a new partner waits for nobody', () => {
    for (const [name, state] of [['elin-berg', 'passes'], ['amara-mensah', 'passes'], ['sofia-marques', 'waits'], ['priya-nair', 'waits']]) assert.equal(lets(parts({ record: 'R-1090' }), name!), state, name)
    assert.equal(lets(parts({ record: 'R-1090', only: 'opens a partner' })), 'passes')
    assert.equal(lets(parts({ record: 'R-1090', only: 'stops' }), 'amara-mensah'), 'passes')
  })
})
