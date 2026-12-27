// The judge against the trial program of the planning: 96,200 situations, and 28 risky and 12 ordinary lines.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Company, Member } from '../company.ts'
import { type Need, approvers, needsOf, readers } from '../judge.ts'
import { code } from './people.ts'

const wanted = JSON.parse(readFileSync(new URL('./situations.json', import.meta.url), 'utf8'))

function* choose<T>(from: T[], n: number, again: boolean, start = 0): Generator<T[]> {
  if (!n) { yield []; return }
  for (let i = start; i < from.length; i++) for (const rest of choose(from, n - 1, again, again ? i : i + 1)) yield [from[i]!, ...rest]
}
// Every different team once: who is in it by role, and how many of each role are away.
function* teams(name: string, sizes: number[]): Generator<Member[]> {
  for (const size of sizes) for (const others of choose(['approver', 'engineer', 'product'], size - 1, true)) {
    const roles = ['approver', ...others]
    for (let k = 0; k <= Math.min(2, size); k++) {
      const gone = new Map([...choose(roles, k, false)].map(g => [...g].sort()).map(g => [g.join(), g]))
      for (const key of [...gone.keys()].sort()) {
        const left = [...gone.get(key)!]
        yield roles.map((role, i) => { const at = left.indexOf(role); if (at >= 0) left.splice(at, 1); return { name: `${name}${i}`, role, away: at >= 0 } })
      }
    }
  }
}
const company = (own: Member[], buddy: Member[], guards: string[] = []): Company => ({
  accounts: new Map(), numbers: new Map(), owners: [], rota: new Map(), repositories: new Map([['product-api-refunds', 'own'], ['security-guardrails', 'security']]), apps: new Map([['refunds', { app: 'refunds', repository: 'product-api-refunds', team: 'own' }]]),
  teams: new Map([
    ['own', { name: 'own', buddy: 'buddy', invented: false, members: own }], ['buddy', { name: 'buddy', invented: false, members: buddy }],
    ['security', { name: 'security', buddy: 'platform', invented: false, members: ['s1', 's2'].map(name => ({ name, role: 'security', away: !guards.includes(name) })) }],
    ['platform', { name: 'platform', buddy: 'security', invented: false, members: ['p1', 'p2', 'p3'].map(name => ({ name, role: 'platform', away: !guards.includes(name) })) }],
  ]),
})
// The fewest people behind a change and its release, the writer among them. 0: it waits.
const known = new Map<string, number>()
function fewest(writers: string[], needs: Need[]): number {
  const key = `${writers}|${needs.map(n => `${n.count}:${n.from}:${n.not}`).join('|')}`, had = known.get(key)
  if (had !== undefined) return had
  const sets = needs.map(n => [...choose(n.from.filter(p => !n.not.includes(p)), n.count, false)])
  let best = 0
  const go = (i: number, have: Set<string>) => { if (best && have.size >= best) return; if (i === sets.length) { best = have.size; return } for (const some of sets[i]!) go(i + 1, new Set([...have, ...some])) }
  go(0, new Set(writers))
  known.set(key, best)
  return best
}
const live = (c: Company) => needsOf({ repository: 'platform-deployments', byPave: true, writers: ['somebody'], files: [{ path: 'apps/refunds/production.yaml' }] }, c)
const door = { path: 'app.yaml', before: 'components: {api: {type: api}}', after: 'components: {api: {type: api, openTo: {public: [pay]}}}' }

test('the judge agrees with all 96,200 situations of the trial program', () => {
  const usual = createHash('sha256'), stranger = createHash('sha256'), line = createHash('sha256'), count = new Map<number, number>()
  let n = 0
  // Both of Security there, one, nobody but its buddy team, one of that, nobody. What they are asked does not depend on the team.
  const lines = [['s1', 's2'], ['s1'], ['p1', 'p2', 'p3'], ['p1'], []].map(some => needsOf(code({ writers: ['own0'], files: [door] }), company([{ name: 'own0', role: 'approver', away: false }], [], some)))
  for (const own of teams('own', [1, 2, 3, 4, 5, 6])) for (const buddy of teams('buddy', [1, 2, 3, 4, 5])) {
    const c = company(own, buddy), release = live(c), say = approvers(c, 'own').sort().join()
    for (const role of ['approver', 'engineer']) {
      const writer = own.find(m => m.role === role && !m.away)?.name
      if (!writer) continue
      const needs = needsOf(code({ writers: [writer] }), c), few = fewest([writer], [...needs, ...release])
      const can = needs[0]!.from.filter(p => !needs[0]!.not.includes(p)).sort().join()
      usual.update(`${role}|${writer}|${can}|${say}|${few}\n`)
      count.set(few, (count.get(few) ?? 0) + 1); n++
      for (const some of lines) line.update(`${fewest([writer], [...some, ...release])}|${fewest([writer], [...needs, ...some, ...release])}\n`)
    }
    const two = needsOf(code({ writers: [], strangers: true }), c)
    stranger.update(`${readers(c, 'own').sort().join()}|${fewest([], [...two, ...release])}\n`)
  }
  assert.deepEqual({ situations: n, twoPeople: count.get(2), waits: count.get(0) }, { situations: wanted.situations, twoPeople: wanted.twoPeople, waits: wanted.waits })
  assert.equal(usual.digest('hex'), wanted.usual, 'a usual change')
  assert.equal(stranger.digest('hex'), wanted.stranger, 'a change of a stranger')
  assert.equal(line.digest('hex'), wanted.door, 'a line for Security')
})
