// Who still has to say yes, and why. This part only thinks: in go the change, the people and the yeses, out comes the answer.
import { type Company, type Team, known, personOf, realCompany, same, shortName, speaksFor } from './company.ts'
import { type Change, GUARDED, PLAIN, TABLE, TOOLS, checkOf, saidTwice } from './table.ts'
import { full, list, team as teamName } from './words.ts'

export type Yes = { account: string, standIn: boolean }
/** `count` different people out of `from`, and none of `not`. One yes may answer several needs. */
export type Need = { id: string, count: number, from: string[], not: string[], can: string, did: string, word: 'and' | 'or', why?: string }
export type Verdict = {
  state: 'passes' | 'waits'
  note?: 'rehearsal' | 'no second person' | 'practice'
  title: string                          // one line, for GitHub and for the page
  needs: (Need & { by: string[] })[]     // by: who has answered it
  problems: string[]
}
export type Facts = {
  yeses: Yes[]
  real: string[]                         // real people who count: they have a key of their own here
  alone: boolean                         // there never was a second one
  withoutKey?: boolean                   // and what this one wrote in our own repositories needs no touch (`aloneWithoutKey` in settings.json)
  people?: number                        // sec-03: 2, or 3 where the rule says so
  touches?: number                       // sec-03: 2 asks the writer for a touch too
  read?: string[]                        // for a release: who wrote and who read its changes
}

const reads = (t: Team, role: string): boolean => role === 'engineer' || approves(t, role)
// The roles platform and security count in their own team and nowhere else.
const approves = (t: Team, role: string): boolean => role === 'approver' || (role === t.name && (role === 'platform' || role === 'security'))
const there = (t: Team | undefined, may: typeof reads): string[] => t ? t.members.filter(m => !m.away && may(t, m.role)).map(m => m.name) : []
// Platform stands in for a buddy team that does not exist yet.
const buddyOf = (c: Company, team: string): Team | undefined => c.teams.get(c.teams.get(team)?.buddy ?? '') ?? c.teams.get('platform')

/** Engineers and approvers of the team and of its buddy team, at any time. */
export const readers = (c: Company, team: string): string[] => [...new Set([...there(c.teams.get(team), reads), ...there(buddyOf(c, team), reads)])]
/** Approvers of the team. Only when nobody of it is there: approvers of its buddy team. */
export function approvers(c: Company, team: string, except: string[] = []): string[] {
  const free = (names: string[]): string[] => names.filter(n => !except.some(e => same(c, e, n)))
  const own = free(there(c.teams.get(team), approves))
  return own.length ? own : free(there(buddyOf(c, team), approves))
}

export function ownerOf(change: Change, c: Company): string {
  const app = change.repository === 'platform-deployments' ? /^apps\/([a-z0-9-]+)\//.exec(change.files[0]?.path ?? '')?.[1] : undefined
  return (app === undefined ? c.repositories.get(change.repository) : c.apps.get(app)?.team) ?? (/^team-(.+)$/.exec(change.repository)?.[1] ?? '')
}

/** The needs of a change. An empty list: nobody has to say anything. */
export function needsOf(change: Change, c: Company, facts: Pick<Facts, 'people' | 'read'> = {}): Need[] {
  const team = ownerOf(change, c), { writers } = change
  if (change.practice) return []
  if (change.robot && !GUARDED.includes(change.repository) && change.repository !== 'platform-deployments')
    return change.level3 ? [] : [agree('robot', approvers(c, team, writers), writers)]
  const words = change.asks ? [...change.asks] : change.files.flatMap(file => {
    const row = TABLE.find(r => r.repository.test(change.repository) && r.path.test(file.path))!
    return typeof row.who === 'function' ? row.who(file, change, c) : row.who
  })
  if (change.without?.length && words.includes('live')) words.push(`without:${change.without.map((says, n) => n ? `${says[0]!.toLowerCase()}${says.slice(1)}` : says).join(', and ')}`)
  if (change.robot) words.push('two readers')
  const needs = [...new Set(words)].filter(w => w !== 'nobody').flatMap(word => needFor(word, change, team, c, facts))
  // Two of ours read what a stranger wrote, or an agent that nobody had asked, whatever else has to be agreed.
  if ((change.strangers || change.agent) && needs.length) needs.push({ ...reading(c, team, [], 'strangers'), count: 2, not: writers })
  // When only lines for Security changed, "read it" is about the rest.
  const line = needs.some(n => n.id.startsWith('line'))
  return [...new Map(needs.map(n => [n.id, line && n.did === 'read it' ? { ...n, did: 'read the rest', can: 'can read the rest' } : n])).values()]
}

const reading = (c: Company, team: string, not: string[], id: string): Need => ({ id, count: 1, from: readers(c, team), not, can: 'can read it', did: 'read it', word: 'or' })
const agree = (id: string, from: string[], not: string[], why?: string): Need => ({ id, count: 1, from, not, can: 'can say yes', did: 'said yes', word: 'or', ...(why ? { why } : {}) })

function needFor(word: string, change: Change, team: string, c: Company, facts: Pick<Facts, 'people' | 'read'>): Need[] {
  const [kind = '', about = ''] = word.split(/:(.*)/s), { writers } = change, security = approvers(c, 'security', writers)
  switch (kind) {
    case 'reader':        // everybody who wrote in it has somebody else who read its last version
      return change.strangers || !writers.length ? [{ ...reading(c, team, writers, 'strangers'), count: 2 }] : writers.map(w => reading(c, team, [w], `reader ${w}`))
    case 'two readers':
      return [{ ...reading(c, team, writers, 'strangers'), count: 2 }]
    case 'other':         // another one who works on the code
      return [{ ...agree('other', readers(c, team), writers) }]
    case 'line':          // a line that opens, lowers or leaves: one from Security who did not write it
      return [{ id: `line ${about}`, count: 1, from: security, not: writers, can: `can read the line that ${about}`, did: `read the line that ${about}`, word: 'or' }]
    case 'lost': {        // two people, one of them an approver, after they have seen what would be lost
      const own = approvers(c, team)
      return writers.some(w => own.some(a => same(c, w, a))) ? [reading(c, team, writers.slice(0, 1), 'reader lost')] : [{ ...agree('lost', own, writers), can: `can agree that ${about} goes, with everything in it`, did: `agreed that ${about} goes` }]
    }
    case 'go on': {       // too few calls came, so nobody could see whether the version is good: two people, one of them an approver
      const own = approvers(c, team)
      return [agree('go on', writers.some(w => own.some(a => same(c, w, a))) ? readers(c, team) : own, writers)]
    }
    case 'security':
      return [agree('security', security, writers)]
    case 'guard':         // two who did not write it, one of them from Security
      return [{ ...reading(c, team, writers, 'guard'), count: 2, from: [...new Set([...readers(c, team), ...security])] }, { ...agree('security', security, writers), can: 'can read it for Security', did: 'read it for Security' }]
    case 'platform':
      return [agree('platform', approvers(c, 'platform', writers), writers)]
    case 'package':       // rules and cluster parts: an approver of Platform or Security
      return [agree('package', [...new Set([...approvers(c, 'platform'), ...approvers(c, 'security')])], [])]
    case 'team':          // an approver of the team or of its buddy team who did not ask
      return [agree(`team ${about}`, [...new Set([...there(c.teams.get(about), approves), ...there(buddyOf(c, about), approves)])], writers)]
    case 'each': {        // an approver of each team. One of the two may be the one who asks. Whoever is one in both asks Security
      const others = about.split(',').filter(t => !approvers(c, t).some(a => writers.some(w => same(c, a, w))))
      return !others.length ? [agree('security', security, writers)] : others.map(t => ({ ...agree(`each ${t}`, approvers(c, t), []), did: `said yes for ${teamName(t)}`, can: `can say yes for ${teamName(t)}` }))
    }
    case 'buddy':
      return [agree(`buddy ${about}`, there(buddyOf(c, about), approves), writers)]
    case 'uses':
      return [agree('uses', [...new Set([...about.split(',').flatMap(t => there(c.teams.get(t), reads)), ...security])], [])]
    case 'person':
      return [agree(`person ${about}`, [about], writers)]
    case 'two':           // two named people, one of them from Security
      return [{ ...agree('two', [...new Set([...approvers(c, 'security'), ...approvers(c, 'platform')])], []), count: 2 }, agree('security', approvers(c, 'security'), [])]
    case 'block':         // stopping needs one person, also the one who writes it
      return writers.some(w => approvers(c, 'security').some(s => same(c, s, w))) ? [agree('block', approvers(c, 'security'), [])] : [agree('block', security, writers)]
    case 'lift':
      return [{ ...agree('two', [...new Set([...approvers(c, 'security'), ...approvers(c, 'platform')])], []), count: 2 }, agree('security', approvers(c, 'security'), [])]
    case 'owners':        // while Pave is down both owners bring a file in together
      return [{ ...agree('owners', c.owners, []), count: 2, word: 'and', can: 'have to say yes together, because Pave did not open this', did: 'said yes together' }]
    case 'without':       // 30 minutes in staging or a look of the scanner are missing: a second named person, from Security, stands in for them
      return [{ id: 'without', count: team === 'security' ? 2 : 1, from: approvers(c, 'security'), not: [], can: 'has to say yes too', did: 'said yes for Security', word: 'or', why: about }]
    case 'live': {
      const people = approvers(c, team), own = there(c.teams.get(team), approves), away = (c.teams.get(team)?.members ?? []).filter(m => m.away && approves(c.teams.get(team)!, m.role)).map(m => m.name)
      const why = own.length ? undefined : away.length ? `${list(away.map(n => shortName(c, n)), 'and')} ${away.length > 1 ? 'are' : 'is'} away` : `nobody in ${teamName(team || 'this team')} can say yes`
      return [{ id: 'live', count: 1, from: people, not: (facts.people ?? 2) > 2 ? facts.read ?? [] : [], can: people.length > 1 ? 'are asked' : 'is asked', did: 'is an approver, and said yes', word: 'and', ...(why ? { why } : {}) }]
    }
  }
  throw new Error(`nobody has written down what "${word}" means`)
}

/** Different people, not accounts and not names. */
function different(c: Company, names: string[]): string[] {
  const out: string[] = []
  for (const n of names) if (!out.some(o => same(c, o, n))) out.push(n)
  return out
}

const answeredBy = (need: Need, c: Company, yeses: Yes[]): string[] =>
  different(c, yeses.filter(y => !need.not.some(n => same(c, n, y.account))).flatMap(y => need.from.filter(name => speaksFor(c, y.account, y.standIn, name)).slice(0, 1)))

/** Apps and wikis of invented teams, and what runs of them. Only there a played yes counts, and only for what one of us wrote. */
export function isRehearsal(change: Change, c: Company): boolean {
  const app = change.repository === 'platform-deployments' ? 'app' : checkOf(change.repository)
  return c.teams.get(ownerOf(change, c))?.invented === true && (app === 'app' || change.repository.startsWith('team-')) && !change.strangers && change.writers.every(w => known(c, w)) && (change.repository !== 'platform-deployments' || change.byPave === true)
}

/** The title of a check that let somebody's own work in without a key. A version of a tool looks for it, and says so on its page (tool.ts). */
export const NO_KEY = 'No yes is needed while one person builds this'
/** What a real person with a key wrote alone in one of our own repositories. What Pave brings is none of it, and neither is a file of an app: a release needs its yes. The wiki of a team belongs to that team. */
const ownWork = (change: Change, c: Company, real: string[]): boolean =>
  [...TOOLS, ...PLAIN].includes(change.repository) && !change.byPave && !change.asks && !change.robot && !change.agent && !change.strangers
  && !(change.repository === 'platform-deployments' && change.files.some(f => f.path.startsWith('apps/')))
  && change.writers.length > 0 && change.writers.every(w => real.some(r => same(c, r, w)))

const MANY = 'More than a thousand pushes went to this branch, and we look no further back for who began it'

export function judge(change: Change, company: Company, facts: Facts): Verdict {
  const problems = [...(change.unknown ? [change.many ? `${MANY}. The same change on a new branch helps` : 'GitHub does not say yet who sent this. We look again by ourselves'] : []), ...change.problems ?? [], ...saidTwice(change)], rehearsal = isRehearsal(change, company)
  const c = rehearsal ? company : realCompany(company, facts.real)
  let needs = [...needsOf(change, c, facts), ...(change.leavesOneAlone ? [{ id: 'fewer', count: 2, from: facts.real, not: [], can: 'have to say yes both, because afterwards one of them is alone', did: 'said yes both', word: 'and' as const }] : [])], note: Verdict['note'] = change.practice ? 'practice' : needs.length && rehearsal ? 'rehearsal' : undefined
  if (facts.touches === 2 && needs.length) needs.push(...change.writers.map(w => ({ id: `writer ${w}`, count: 1, from: [w], not: [], can: 'wrote it, and has to touch their key too', did: 'touched their key', word: 'and' as const })))
  if (needs.length && !rehearsal && facts.alone) {
    // One real person alone: one touch of theirs, also for their own change. While they build this alone, not even that for their own work.
    needs = facts.withoutKey && ownWork(change, c, facts.real) ? [] : [{ id: 'alone', count: 1, from: facts.real.length ? facts.real : company.owners, not: [], can: 'can say yes', did: 'said yes', word: 'or' }]
    note = 'no second person'
  }
  // Whoever asked for it is not the one who agrees. As long as nobody knows who that was, nobody can. For an agent it is known: nobody asked.
  if (change.unasked && !change.agent && needs.some(n => !['live', 'alone'].includes(n.id))) problems.push('Pave has not told us yet who asked for it')
  const yeses = rehearsal ? facts.yeses : facts.yeses.filter(y => !y.standIn)
  const seen = needs.map(need => ({ ...need, by: answeredBy(need, c, yeses) })), open = seen.filter(n => n.by.length < n.count)
  const state = open.length || problems.length ? 'waits' : 'passes'
  return { state, needs: seen, problems, title: title(change, company, seen, problems, state === 'passes' ? note : undefined), ...(note ? { note } : {}) }
}

export function wrote(change: Change, c: Company): string {
  // Only in the apps of invented teams somebody real goes by the name that they play. Where real people count, "Amara wrote it, u-ways said yes" would name one person as two.
  const played = isRehearsal(change, c), names = [...new Set(change.writers.map(w => shortName(c, played ? nameIn(c, ownerOf(change, c), w) : w)))]
  if (change.robot) return `${change.robot} wrote it`
  if (change.agent) return `The agent ${change.agent} wrote it`
  if (change.strangers) return names.length ? `${list(names, 'and')} and somebody from outside wrote it` : change.many ? 'There are too many pushes to tell who wrote it' : 'Somebody from outside wrote it'
  return `${list(names, 'and') || (change.byPave || change.asks ? 'Pave' : 'Nobody we know')} ${change.byPave || change.asks ? 'asked for it' : 'wrote it'}`
}

/** A real account that plays somebody in this team goes by the name of the invented person. */
export const nameIn = (c: Company, team: string, account: string): string => {
  const own = c.teams.get(team), near = [own, own?.buddy ? c.teams.get(own.buddy) : undefined]
  for (const t of near) for (const m of t?.members ?? []) if (t!.invented && m.playedBy && personOf(c, m.playedBy) === personOf(c, account) && c.accounts.has(account)) return m.name
  return account
}

function title(change: Change, c: Company, needs: Verdict['needs'], problems: string[], note?: Verdict['note']): string {
  if (change.unknown) return `${problems.join('. ')}.`
  const short = (names: string[]): string[] => names.map(n => shortName(c, n))
  const done = needs.filter(n => n.by.length >= n.count), open = needs.filter(n => n.by.length < n.count)
  const begin = note === 'rehearsal' ? 'Rehearsal: ' : note === 'practice' ? 'Practice: ' : ''
  const did = new Map<string, string[]>()
  for (const n of done) did.set(n.did, [...did.get(n.did) ?? [], ...short(n.by)])
  const said = [...did].map(([what, who]) => `${list(who, 'and')} ${what}`)
  const live = said.filter(s => s.includes('is an approver')), others = said.filter(s => !live.includes(s))
  const parts = [others.length === 1 && !open.length ? `${wrote(change, c)}, ${others[0]}` : [wrote(change, c), others.join(', ')].filter(Boolean).join('. '), ...live]
  for (const n of open) {
    const free = n.from.filter(p => !n.by.includes(p) && !n.not.some(w => same(c, w, p)))
    parts.push(free.length ? `${n.why ? `${n.why}. ` : ''}${n.count - n.by.length > 1 && n.word === 'or' ? `${n.count - n.by.length} of ${list(short(free), 'and')}` : list(short(free), n.word)} ${n.can}` : n.id === 'live' ? `Nobody is there who can put it live, in either team` : 'Nobody is there who can say yes')
  }
  if (change.robot && !open.length) parts.push('Only version lines')
  if (!needs.length) parts.push(change.practice ? 'This is a practice app' : note === 'no second person' ? NO_KEY : `${change.goesBack ? `Back to ${change.goesBack}, which ran healthy here. ` : change.pause === 'stops' ? 'It only stops. ' : change.pause === 'starts' ? 'It only starts again. ' : change.ends ? 'Its end was agreed to already. ' : ''}No yes is needed`)
  if (note === 'no second person') parts.push('No second person')
  return `${begin}${[...problems, ...parts].join('. ')}.`.replace(/\.\.+/g, '.')
}

/** What somebody hears who is not one of those we ask. Undefined: their yes counts. */
export function mayNot(change: Change, company: Company, facts: Facts, me: Yes): string | undefined {
  // A yes from before we know whose change it is would be asked again a minute later.
  if (change.unknown && change.many) return `No. ${MANY}. The same change on a new branch helps.`
  if (change.unknown) return 'Not yet. GitHub does not say who sent this, so we don\'t know whom to ask. Mostly that takes a minute, sometimes longer. Then open this page again.'
  const rehearsal = isRehearsal(change, company), c = rehearsal ? company : realCompany(company, facts.real), team = ownerOf(change, company)
  const verdict = judge(change, company, facts), open = verdict.needs.filter(n => n.by.length < n.count)
  if (!open.length) return verdict.needs.length ? 'Everybody who was asked has said yes already.' : 'No yes is needed here.'
  if (!rehearsal && me.standIn) return 'No. A stand-in key counts for the apps of invented teams only. A real person has to say yes here.'
  const mine = (n: Need): boolean => n.from.some(name => speaksFor(c, me.account, me.standIn, name))
  if (open.some(n => mine(n) && !n.not.some(w => same(c, w, me.account)) && !n.by.some(b => same(c, b, me.account)))) return undefined
  const short = (names: string[], word: 'and' | 'or'): string => list(names.map(n => shortName(company, n)), word)
  const free = [...new Set(open.flatMap(n => n.from.filter(p => !n.not.some(w => same(c, w, p)) && !n.by.some(b => same(c, b, p)))))]
  const others = free.length ? `${short(free, open.some(n => n.id === 'live') ? 'and' : 'or')} ${open[0]!.id === 'live' ? (free.length > 1 ? 'are asked' : 'is asked') : 'can read it'}.` : 'Nobody else is there who can.'
  if (open.some(n => n.by.some(b => same(c, b, me.account)))) return `You have said yes already. ${others}`
  const writer = change.writers.find(w => same(company, w, me.account))
  if (writer && change.asks && !open.some(n => n.id === 'live')) return `No. You asked for it. ${others}`.replace(/can read it\.$/, 'can say yes.')
  if (writer && !open.some(n => n.id === 'live')) return writer === me.account || !company.accounts.has(writer) || !company.accounts.has(me.account) ? `No. You wrote it. ${others}` : `No. Both accounts are ${full(personOf(company, writer))}. ${others}`
  const line = c.teams.get(team)?.members.find(m => speaksFor(c, me.account, me.standIn, m.name))
  if (open.some(n => n.id === 'live')) {
    if (line) return `No. You are ${line.role === 'engineer' ? 'an engineer' : line.away ? 'away' : `there as ${line.role}`}. ${others}`
    const app = change.repository === 'platform-deployments' ? /^apps\/([^/]+)/.exec(change.files[0]?.path ?? '')?.[1] ?? change.repository : change.repository
    return `No. ${app} belongs to ${teamName(team || 'nobody')}. ${short(free, 'and')} ${free.length > 1 ? 'are' : 'is'} there.`
  }
  return `No. ${line?.role === 'product' ? 'A product manager reads no code' : line?.away ? 'You are away' : 'You are not one of those we ask'}. ${others}`
}
