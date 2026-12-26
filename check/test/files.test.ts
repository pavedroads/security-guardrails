import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { parse } from 'yaml'
import { problems } from '../files.ts'

const root = join(import.meta.dirname, '../..')
const ours = () => new Map(['build-versions.yaml', 'blocked.yaml', ...['rules', 'tests', 'partners', 'exceptions'].flatMap(f => readdirSync(join(root, f)).map(n => `${f}/${n}`))].map(p => [p, readFileSync(join(root, p), 'utf8')]))
const now = new Date('2026-12-25T10:00:00Z')
const E12 = `apiVersion: pavedroads.dev/v1
kind: Exception
name: sec-04-payouts
owner: security
rule: SEC-04
app: payouts
reason: The new version of the bank's library breaks our file
protects: Only payout-file runs this code, and nobody can call a job
ends: 2027-01-20
record: E-12
`
const changed = (path: string, from: string | RegExp, to: string) => { const files = ours(); const text = files.get(path)!; const next = text.replace(from, to); assert.notEqual(next, text, 'the test changes nothing'); return files.set(path, next) }
const has = (files: Map<string, string>, words: RegExp) => assert.ok(problems(files, now).some(p => words.test(p)), problems(files, now).join('\n') || 'nothing was said')

test('our own files are right', () => assert.deepEqual(problems(ours(), now), []))
test('A rule that got lost', () => { const files = ours(); files.delete('rules/sec-07.yaml'); has(files, /sec-07.yaml is missing/) })
test('One person is enough', () => has(changed('rules/sec-03.yaml', 'people: 2', 'people: 1'), /2 at least/))
test('Sometimes', () => has(changed('rules/sec-04.yaml', 'staging, release, every-day', 'sometimes'), /sometimes does not exist/))
test('A rule in a hurry', () => has(changed('rules/sec-09.yaml', /test:.*\n/, ''), /test is missing/))
test('a rule whose test refuses nothing', () => has(changed('tests/sec-05.yaml', /answer: refused/g, 'answer: passes'), /is refused/))
test('A version nobody has added: a branch is no version', () => has(changed('build-versions.yaml', /^app: .*$/m, 'app: [main]'), /main is no version/))
for (const [what, line] of [['no digest', '- refunds:v1.0.0 # R-1'], ['the number of its flaw', `- sha256:${'a'.repeat(64)} # CVE-2026-1234`], ['no run record', `- sha256:${'a'.repeat(64)}`]])
  test(`a blocked image with ${what} is refused`, () => { const files = ours(); files.set('blocked.yaml', `${files.get('blocked.yaml')}${line}\n`); has(files, /blocked.yaml:\d+: write/) })
test('a blocked image as it should be', () => { const files = ours(); files.set('blocked.yaml', `${files.get('blocked.yaml')}- sha256:${'a'.repeat(64)} # R-1093\n`); assert.deepEqual(problems(files, now), []) })
test('A word from elsewhere', () => has(changed('partners/bank.yaml', 'staging:', 'test:'), /test is not an environment/))
for (const name of ['10.0.0.7', 'refunds.production.pavedroads.localhost', '"*.bank.example"']) test(`A partner in our own house: ${name}`, () => has(changed('partners/bank.yaml', 'api.bank.example', name), /no full host name/))
// Whom the partner may call grows with each app that asks. This test once wanted exactly one name there, and was red on the next app's request.
test('a partner that may call an app without a yes', () => has(changed('partners/card-processor.yaml', /^calls: .*$/m, 'calls: [ledger]'), /ledger is not under openTo/))
test('an exception as it should be', () => assert.deepEqual(problems(ours().set('exceptions/sec-04-payouts.yaml', E12), now), []))
test('Too long', () => has(ours().set('exceptions/sec-04-payouts.yaml', E12.replace('2027-01-20', '2027-06-01')), /30 days at most/))
test('The second person', () => has(ours().set('exceptions/sec-03-payouts.yaml', E12.replaceAll('sec-04', 'sec-03').replace('SEC-04', 'SEC-03')), /There is no exception for SEC-03/))
test('A rule that is not there', () => has(ours().set('exceptions/sec-04-payouts.yaml', E12.replace('SEC-04', 'SEC-44')), /There is no rule SEC-44/))
test('Too much in the reason', () => has(ours().set('exceptions/sec-04-payouts.yaml', E12.replace('The new version', 'CVE-2027-1234, the new version')), /belongs to the finding/))

type Thing = { inside: string, words: string, image: boolean, x: number, y: number, w: number, h: number }
/** What lies where on the drawing at the top of the README. What stands in a frame counts from the corner of that frame, so we add the two. */
const drawn = (): Thing[] => {
  const all = new Map<string, Thing>(), of = (text: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(text)?.[1] ?? ''
  for (const [, around = '', cell = '', place = ''] of readFileSync(join(root, 'docs/drawings/ten-rules.drawio'), 'utf8').matchAll(/(?:<(?:UserObject|object) ([^>]*)>\s*)?<mxCell ([^>]*)>\s*<mxGeometry ([^>]*)>/g)) {
    const words = (of(around, 'label') || of(cell, 'value')).replace(/&lt;.*?&gt;|&amp;nbsp;/g, ' ').replace(/\s+/g, ' ').trim(), number = (name: string) => Number(of(place, name))
    all.set(of(around || cell, 'id'), { inside: of(cell, 'parent'), words, image: of(cell, 'style').includes('image=data:'), x: number('x'), y: number('y'), w: number('width'), h: number('height') })
  }
  const from = (id: string): [number, number] => { const frame = all.get(id); if (!frame) return [0, 0]; const [x, y] = from(frame.inside); return [x + frame.x, y + frame.y] }
  return [...all].map(([id, thing]) => { const [x, y] = from(id); return { ...thing, x, y } })
}
const COLUMNS = { 'pull-request': 'your pull request', staging: 'in staging', release: 'before a release', start: 'each start', 'while-it-runs': 'while it runs', 'every-day': 'every day' }

test('The drawing of the README says of each rule what its card says', () => {
  const things = drawn(), signs = things.filter(thing => thing.image).map(({ x, y, w, h }) => ({ x: x + w / 2, y: y + h / 2 }))
  for (const file of readdirSync(join(root, 'rules'))) {
    const { name, says, checked } = parse(readFileSync(join(root, 'rules', file), 'utf8')) as { name: string, says: string, checked: string[] }, rule = name.toUpperCase()
    const row = things.find(thing => thing.words === `${rule} ${says}`)
    assert.ok(row, `docs/drawings/ten-rules.drawio does not say: ${rule} ${says}`)
    const here = signs.filter(sign => sign.y > row.y && sign.y < row.y + row.h), below = ({ x, w }: Thing) => here.some(sign => sign.x > x && sign.x < x + w)
    const places = Object.entries(COLUMNS).filter(([, words]) => below(things.find(thing => thing.words === words)!)).map(([place]) => place)
    assert.deepEqual(places.sort(), [...checked].sort(), `docs/drawings/ten-rules.drawio shows other places for ${rule} than its card`)
    // A lock in the row says that nobody gets an exception.
    const asked = ours().set(`exceptions/${name}-payouts.yaml`, E12.replaceAll('sec-04', name).replaceAll('SEC-04', rule))
    assert.equal(below(row), problems(asked, now).some(problem => problem.includes('There is no exception for')), `docs/drawings/ten-rules.drawio is wrong about exceptions from ${rule}`)
  }
})
