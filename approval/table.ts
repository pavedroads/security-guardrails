// Who agrees to what, as data. The first row that fits a file counts for it. Each row has a test.
// The words under `who` are explained in judge.ts. `reader` is the usual rule: somebody else reads the last version.
import { appOf } from '@pavedroads/company-specs/words'
import { appChange, readFile, toOutside } from './app-file.ts'
import { type Company, readTeam, twiceIn, wrongApps } from './company.ts'

/** A file in a change. The text is there for the files that a row reads: lists, cards, app.yaml. */
export type File = { path: string, before?: string, after?: string }
export type Change = {
  repository: string
  writers: string[]            // the accounts behind the commits. For what Pave or an agent wrote: the person who asked for it
  strangers?: boolean          // somebody outside wrote in it, or a sender that can't be found out
  unknown?: boolean            // GitHub does not say yet who sent it, some seconds after a push
  many?: boolean               // there were more pushes than we look at, so nobody can tell who began it, and that stays so
  agent?: string               // the name of our agent that wrote it, when nobody of us had asked. Two of us read it
  robot?: string               // the name, when every commit comes from Dependabot or upkeep and only version lines changed
  level3?: boolean             // and the team lets such small steps in without a person
  byPave?: boolean             // the App `platform` opened it, from a branch of this repository
  files: File[]
  problems?: string[]          // what holds it up whatever anybody says: a red check, a proof that is missing
  without?: string[]           // production: what is missing that somebody from Security can stand in for
  goesBack?: string            // production: the older healthy version that this brings back
  asks?: string[]              // an ask that is no pull request: who has to agree, in the words of judge.ts
  practice?: boolean           // an app with practice- in front of its name, and nothing in it that such an app may not do
  pause?: 'stops' | 'starts'   // one cell file, and nothing in it changes but the lines `paused`
  ends?: boolean               // the end of an app that two people have agreed to already
  unasked?: boolean            // Pave opened it, and has not told us yet who asked for it
  leavesOneAlone?: boolean     // after it only one real person would count, or fewer, where two do now
  copied?: boolean             // the one file is the copy of dependabot.yml that company-org has for this repository
}
export type Row = { what: string, repository: RegExp, path: RegExp, who: string[] | ((file: File, change: Change, company: Company) => string[]) }

export const TOOLS = ['platform-agents', 'platform-archetypes', 'platform-cli', 'platform-clusters', 'platform-workflows', 'security-guardrails', 'security-scanning']
export const PLAIN = ['.github', 'company-handbook', 'company-org', 'company-specs', 'platform-deployments', 'platform-images', 'security-scanning-results']
/** Which of our own checks a repository has to run follows from its name, never from the change. */
export const checkOf = (repository: string): 'app' | 'tool' | 'repository' => TOOLS.includes(repository) ? 'tool' : PLAIN.includes(repository) || repository.startsWith('team-') ? 'repository' : 'app'
/** A robot's version line needs two readers here, because what they hold guards everybody. */
export const GUARDED = ['company-org', 'platform-agents', 'platform-clusters', 'platform-workflows', 'security-guardrails']

export const TABLE: Row[] = [
  { what: 'the copy of dependabot.yml', repository: /./, path: /^\.github\/dependabot\.yml$/, who: (_, c) => c.byPave && c.copied && c.files.length === 1 ? ['nobody'] : c.repository === 'company-org' ? ['security'] : ['reader'] },
  { what: 'development and staging', repository: /^platform-deployments$/, path: /^apps\/[a-z0-9-]+\/(development|staging)\.yaml$/, who: (_, c) => !c.byPave ? ['owners'] : c.ends || c.files.length === 1 ? ['nobody'] : ['live'] },
  { what: 'production', repository: /^platform-deployments$/, path: /^apps\/[a-z0-9-]+\/production\.yaml$/, who: (f, c) => !c.byPave ? ['owners'] : c.ends || (c.files.length === 1 && (c.goesBack || c.pause || c.practice)) ? ['nobody'] : ['live', ...practiceDoors(f)] },
  { what: 'an old folder under platform-deployments', repository: /^platform-deployments$/, path: /^apps\//, who: (_, c) => c.byPave ? ['live'] : ['owners'] },
  { what: 'the list of repositories', repository: /^company-org$/, path: /^repositories\.yaml$/, who: repositories },
  { what: 'a team file', repository: /^company-org$/, path: /^teams\/[a-z0-9-]+\.yaml$/, who: teamFile },
  { what: 'a number of a real account', repository: /^company-org$/, path: /^accounts\.yaml$/, who: accounts },
  { what: 'who is on call', repository: /^company-org$/, path: /^rota\.yaml$/, who: rota },
  { what: 'a guest', repository: /^company-org$/, path: /^guests\.yaml$/, who: ['two'] },
  { what: 'the programs of company-org', repository: /^company-org$/, path: /^(programs\/|\.github\/|package(-lock)?\.json$)/, who: ['guard'] },
  { what: 'the rest of company-org', repository: /^company-org$/, path: /./, who: ['security'] },
  { what: 'blocked images', repository: /^security-guardrails$/, path: /^blocked\.yaml$/, who: file => onlyNewLines(file) ? ['block'] : ['lift'] },
  { what: 'partner, exception, rule, accepted build version', repository: /^security-guardrails$/, path: /^(partners|exceptions|rules|tests)\/|^build-versions\.yaml$/, who: ['security'] },
  { what: 'the approval service and what it runs', repository: /^security-guardrails$/, path: /^(approval|check|\.github)\/|^package(-lock)?\.json$|^Dockerfile$/, who: ['guard'] },
  { what: 'the shared build', repository: /^platform-workflows$/, path: /^(?!docs\/|openspec\/|[^/]+\.md$)/, who: ['guard'] },
  { what: 'the workflow that signs our copies', repository: /^platform-images$/, path: /^(\.github|copy)\/|^package(-lock)?\.json$/, who: ['guard'] },
  { what: 'an image file', repository: /^platform-images$/, path: /^[a-z0-9-]+\.yaml$/, who: file => sameMaker(file) ? ['platform'] : ['security'] },
  { what: 'a path', repository: /^platform-archetypes$/, path: /^paths\//, who: ['platform'] },
  { what: 'trust for an agent', repository: /^platform-agents$/, path: /^[a-z0-9-]+\/agent\.yaml$/, who: agent },
  { what: 'app.yaml', repository: /./, path: /^app\.yaml$/, who: appFile },
  { what: 'everything else', repository: /./, path: /./, who: ['reader'] },
]

/** A package of rules and cluster parts is no file in a repository, so its row stands here. `only`: all that it changes, when that is one thing. */
export const forPackage = ({ record, only }: { record: string | null, only?: 'stops' | 'opens a partner' }): string[] =>
  only === 'stops' ? ['block'] : record === null ? ['two'] : only === 'opens a partner' ? ['nobody'] : ['package']

const read = (text: string | undefined): any => readFile(text) ?? {}
/** A list with its names in small letters, because GitHub takes `Refunds` and `refunds` for the same. */
const named = (text: string | undefined): Record<string, any> => Object.fromEntries(Object.entries<any>(read(text)).map(([name, line]) => [name.toLowerCase(), line]))
const teamIn = (text: string | undefined): ReturnType<typeof readTeam> => { try { return readTeam(text) } catch { return undefined } }
/** Security has read the doors of any other app in its app.yaml. An app for practice changes that file alone. */
const practiceDoors = (f: File): string[] => /^apps\/practice-/.test(f.path) ? toOutside(f.before, f.after).map(line => `line:${line}`) : []
const changed = (before: any, after: any): string[] => [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].filter(k => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k]))
const onlyNewLines = (f: File): boolean => { const now = (f.after ?? '').split('\n'); return (f.before ?? '').split('\n').every(line => now.includes(line)) }

function appFile(file: File): string[] {
  const change = appChange(file.before, file.after)
  return [...change.security.map(line => `line:${line}`), ...(change.lost.length ? [`lost:${change.lost.join(', ')}`] : []), ...(change.rest ? ['reader'] : [])]
}

/** `product-api-refunds: checkout` says the same as `product-api-refunds: {team: checkout}`. */
const whole = (line: any): Record<string, any> => typeof line === 'object' && line ? line : { team: line }
const teamOf = (line: any): string => String(whole(line).team).toLowerCase()
/** The line of an app, also under another name of its repository, and any other line by its own name. */
const lineOf = (list: Record<string, any>, name: string): [string, any] | undefined => Object.entries(list).find(([n]) => n === name) ?? Object.entries(list).find(([n]) => appOf(name) !== undefined && appOf(n) === appOf(name))

function repositories(file: File, change: Change, company: Company): string[] {
  if (change.ends) return ['nobody']
  const before = named(file.before), after = named(file.after), lines = changed(before, after), [name] = lines as [string]
  // A new app: one line more, with its team and nothing else. When another app has or had its name, `wrongNames` stops it.
  if (change.byPave && change.files.length === 1 && lines.length === 1 && appOf(name) && !(name in before) && Object.keys(whole(after[name])).join() === 'team' && company.teams.has(teamOf(after[name]))) return ['nobody']
  if (!lines.length) return ['security']                                  // a comment, or another order
  return lines.flatMap(n => {
    // An app that changes hands needs an approver of each team, also when its repository gets another name on the same day.
    const [, was] = lineOf(before, n) ?? [], is = after[n], hands = was !== undefined && is !== undefined && teamOf(was) !== teamOf(is) ? [`each:${teamOf(was)},${teamOf(is)}`] : []
    return hands.length && n in before && changed(whole(was), whole(is)).join() === 'team' ? hands : [...hands, 'security']
  })
}

function accounts(file: File, change: Change): string[] {
  const before = named(file.before), after = named(file.after), lines = changed(before, after)
  // Whoever leaves for good loses line and number with one request: the yes to the line is enough for both.
  return !lines.length || lines.some(n => n in after || !change.files.some(f => f.path.startsWith('teams/') && f.before?.toLowerCase().includes(n))) ? ['security'] : []
}

function rota(file: File, change: Change): string[] {
  const name = (given: unknown): string => String(given).toLowerCase()
  const places = (text?: string): Record<string, string> => Object.fromEntries(Object.entries<any>(read(text)).flatMap(([week, line]) => typeof line === 'object' && line ? [[`${week} first`, name(line.first)], [`${week} second`, name(line.second)]] : [[`${week} first`, name(line)]]))
  const before = places(file.before), after = places(file.after), moved = changed(before, after)
  const was = moved.map(p => before[p]).sort(), is = moved.map(p => after[p]).sort(), who = [...new Set(is)], [asker] = change.writers
  // Two people swap: the same two names, in each other's places, and one of them asks.
  const swap = who.length === 2 && JSON.stringify(was) === JSON.stringify(is) && who.includes(asker)
  return swap ? [`person:${who.find(n => n !== asker)}`] : ['security']
}

function teamFile(file: File, change: Change): string[] {
  const before = teamIn(file.before), after = teamIn(file.after)
  const name = /teams\/([a-z0-9-]+)\.yaml/.exec(file.path)![1]!
  if (!before) return ['security']                                       // a new team
  if (!after) return [`buddy:${name}`]                                   // the end of a team
  const old = read(file.before), now = read(file.after), who: string[] = []
  const line = (team: typeof before, person: string) => team.members.find(m => m.name === person)
  for (const person of changed(old.members, now.members).map(p => p.toLowerCase())) {
    const was = line(before, person), is = line(after, person)
    const from = is && !was && change.files.find(f => f.path !== file.path && teamIn(f.before)?.members.some(m => m.name === person) && !teamIn(f.after)?.members.some(m => m.name === person))
    const to = was && !is && change.files.some(f => f.path !== file.path && teamIn(f.after)?.members.some(m => m.name === person) && !teamIn(f.before)?.members.some(m => m.name === person))
    if (from) who.push(`each:${teamIn(from.before)!.name},${name}`)    // somebody changes team
    else if (to) continue                                                // the other file says who agrees
    else if (!was || !is) who.push(was ? `team:${name}` : 'security')    // somebody goes, or a new account
    else if (was.role !== is.role || was.playedBy !== is.playedBy) who.push('security')
    else who.push(change.byPave && change.files.length === 1 && change.writers.length === 1 && change.writers[0] === person ? 'nobody' : `team:${name}`)     // away
  }
  for (const key of changed(old, now)) {
    if (key === 'members') continue
    who.push(key === 'buddy' ? `each:${name},${after.buddy ?? 'platform'}` : key === 'invented' ? 'security' : `team:${name}`)
  }
  return who.length ? who : [`team:${name}`]                             // a comment, or another order
}

function sameMaker(file: File): boolean {
  const before = read(file.before), after = read(file.after)
  return file.before !== undefined && file.after !== undefined && ['signer', 'issuer', 'sameAs', 'use', 'comparedBy'].every(k => JSON.stringify(before[k]) === JSON.stringify(after[k])) && String(before.image).split(/[:@]/)[0] === String(after.image).split(/[:@]/)[0]
}

function agent(file: File): string[] {
  const before = read(file.before), after = read(file.after), levels = (card: any): [string, number][] => Object.entries<any>(card.levels ?? {}).flatMap(([kind, teams]) => Object.entries<any>(teams ?? {}).map(([team, level]) => [`${kind} ${team}`, Number(level)] as [string, number]))
  const old = new Map(levels(before)), now = new Map(levels(after))
  const onlyLevels = changed(before, after).every(k => k === 'levels'), up = [...now].some(([k, level]) => level > (old.get(k) ?? 0))
  if (!file.before || !file.after || !onlyLevels || up) return ['security']
  return [`uses:${[...old].filter(([k, level]) => (now.get(k) ?? 0) < level).map(([k]) => k.split(' ')[1]).join(',')}`]
}

/** Two lines for one name: programs would read one of them, and people the other. Nothing like that goes in. */
export const saidTwice = (change: Change): string[] => change.repository !== 'company-org' ? [] : change.files.flatMap(f => [...twiceIn(f.path, f.after).map(name => `${f.path} names ${name} twice`), ...(f.path === 'repositories.yaml' ? wrongNames(f) : [])])

/** What nobody can agree to in the list of repositories. The line of an app never goes, or somebody could take its name. Its repository gets another name only when the front changes, never the type or the app, and then the line says how it was called until that day. */
function wrongNames(file: File): string[] {
  try {
    const before = named(file.before), after = named(file.after)
    return [...wrongApps(file.after), ...Object.entries(before).filter(([name]) => appOf(name)).flatMap(([name]) => {
      const [now, is] = lineOf(after, name) ?? []
      if (now === undefined) return [`The line of ${name} has to stay, also when the app has ended. Its name is never given again`]
      // A line that stood there before is no new name. Two people who each bring one in the same minute leave two for one app, and whoever takes the wrong one out again has to get through.
      return now !== name && !(now in before) && whole(is).was !== name ? [`${now} has to say that it was ${name} before`] : []
    })]
  } catch { return [] }                                                   // a list that can't be read is a trouble of its own
}
