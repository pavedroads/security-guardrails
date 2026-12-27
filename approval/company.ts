// Who is who, from the files on main of `company-org`. No network in here.
import { appOf, namesOf, sharedFileOf } from '@pavedroads/company-specs/words'
import { parse } from 'yaml'
import { full } from './words.ts'

export type Member = { name: string, role: string, away: boolean, until?: string, playedBy?: string }
export type Team = { name: string, lead?: string, buddy?: string, invented: boolean, members: Member[] }
/** An app has one name for good, and lives in a repository that has another one. */
export type App = { app: string, repository: string, team: string }
export type Company = {
  teams: Map<string, Team>
  accounts: Map<string, string>            // a real account, and the person behind it
  numbers: Map<string, number>             // GitHub's number of each real account that has one here. GitHub may call it something else by now
  owners: string[]                         // the people behind the owners in strong-accounts.yaml
  repositories: Map<string, string>        // a repository, and its team
  apps: Map<string, App>                   // each app by its own name. Nothing else here says which repository belongs to which app
  rota: Map<string, { first: string, second: string }>
}

const small = (value: unknown): string => String(value ?? '').toLowerCase()
/** The names in a list or in a team, in small letters. The same name twice is no list that anybody can follow. */
const once = (list: unknown): [string, any][] => {
  const all = Object.entries<any>((list ?? {}) as object).map(([name, line]) => [small(name), line] as [string, any])
  if (new Set(all.map(([name]) => name)).size < all.length) throw new Error('One name stands there twice')
  return all
}
/** The lines of one list. One that can't be read has none: it gives nobody a right, and stops only itself. */
const lines = (text: string | undefined): [string, any][] => { try { return once(text ? parse(text) : {}) } catch { return [] } }

/** One of our own: did it have this name before? Its own word from the time when nothing stood in front, or another word behind the same front that nothing of ours has now. */
function wasOurs(name: string, was: string): boolean {
  const front = /^(company|platform|security)-/.exec(name)?.[0]
  if (!front || was === name || sharedFileOf(name) === 'app.yml') return false
  return front + was === name || (was.startsWith(front) && sharedFileOf(was) === 'app.yml')
}

/** What nobody can follow in the list of repositories: one app in two places, or a name before that belongs to something else. With such a line somebody could take the images of another app. */
export function wrongApps(text: string | undefined): string[] {
  const out: string[] = [], places = new Map<string, string>()
  for (const [name, line] of once(text ? parse(text) : {})) {
    const app = appOf(name), had = places.get(app ?? ''), was = typeof line?.was === 'string' ? small(line.was) : undefined, all = namesOf(name)
    const fits = was !== undefined && (app ? all.indexOf(was) > all.indexOf(name) : wasOurs(name, was))
    if (line?.was !== undefined && !fits) out.push(`${name} can't say that it was ${plainly(line.was)} before. Only an older name of the same repository may stand there`)
    if (had) out.push(`The app ${app} would live in two repositories, ${had} and ${name}`)
    if (app) places.set(app, name)
  }
  return out
}
const plainly = (value: unknown): string => String(JSON.stringify(value) ?? '').replace(/[^\w ./-]/g, '').slice(0, 60)
/** Our repositories, one by one. A list that nobody can follow has none, as with any other list. */
const repositoriesIn = (text: string | undefined): { name: string, team: string }[] => {
  try { if (wrongApps(text).length) return [] } catch { return [] }
  return lines(text).map(([name, line]) => ({ name, team: small(line?.team ?? line) }))
}

/** Can everybody read this file of `company-org` or `security-guardrails`, and does it name everybody once? */
export function readable(path: string, text: string): boolean {
  try {
    const file = parse(text)
    if (/^teams\//.test(path)) return readTeam(text) !== undefined
    if (path === 'repositories.yaml' && wrongApps(text).length) return false
    return file === null || (typeof file === 'object' && Array.isArray(file) === (path === 'blocked.yaml') && once(file) !== undefined)
  } catch { return false }
}
/** Names that stand twice in a list or a team file of `company-org`. */
export function twiceIn(path: string, text: string | undefined): string[] {
  let file: any
  try { file = parse(text ?? '') } catch { return [] }                      // that is a trouble of its own
  const names = Object.keys((/^teams\//.test(path) ? file?.members : file) ?? {}).map(small)
  return Array.isArray(file) ? [] : [...new Set(names.filter((name, n) => names.indexOf(name) !== n))]
}

export function readTeam(text: string | undefined, today = new Date().toISOString().slice(0, 10)): Team | undefined {
  const file = text ? parse(text) : undefined
  if (!file?.name || typeof file.members !== 'object' || !file.members) return undefined
  return {
    name: small(file.name), ...(file.lead ? { lead: small(file.lead) } : {}), buddy: file.buddy && small(file.buddy), invented: file.invented === true,
    members: once(file.members).map(([name, line]) => {
      const { role, away, playedBy } = typeof line === 'object' && line ? line : { role: line } as any
      const until = away === undefined ? undefined : String(away).slice(0, 10)
      return { name: small(name), role: small(role), away: until !== undefined && until > today, ...(until ? { until } : {}), ...(playedBy ? { playedBy: small(playedBy) } : {}) }
    }),
  }
}

/** What accounts.yaml says about each name: the person behind it, and the number that GitHub gave the account for good. */
export function accountsIn(text: string | undefined): Pick<Company, 'accounts' | 'numbers'> {
  const all = lines(text)
  return { accounts: new Map(all.map(([name, line]) => [name, small(line?.person ?? name)])), numbers: new Map(all.map(([name, line]) => [name, Number(line?.number ?? line)] as const).filter(([, number]) => Number.isSafeInteger(number) && number > 0)) }
}

export function readCompany(files: Map<string, string>, now = new Date()): Company {
  const today = now.toISOString().slice(0, 10)
  const { accounts, numbers } = accountsIn(files.get('accounts.yaml'))
  const teams = new Map<string, Team>()
  for (const [path, text] of files) {
    if (!/^teams\/[a-z0-9-]+\.yaml$/.test(path)) continue
    try {
      const team = readTeam(text, today)
      if (team && `teams/${team.name}.yaml` === path) teams.set(team.name, team)
    } catch { /* the same for a team file */ }
  }
  const repositories = repositoriesIn(files.get('repositories.yaml'))
  const owners = Object.values<any>(new Map(lines(files.get('strong-accounts.yaml'))).get('github') ?? {}).map(small).filter(name => accounts.has(name)).map(name => accounts.get(name)!)
  return {
    accounts, numbers, teams, owners: [...new Set(owners)],
    // Who owns these two can't depend on a file that somebody wants to change.
    repositories: new Map([...repositories.map(({ name, team }) => [name, team] as const), ['company-org', 'security'], ['security-guardrails', 'security']]),
    apps: new Map(repositories.flatMap(({ name, team }) => { const app = appOf(name); return app ? [[app, { app, repository: name, team }] as const] : [] })),
    rota: new Map(lines(files.get('rota.yaml')).map(([from, week]) => [String(from).slice(0, 10), { first: small(week?.first ?? week), second: small(week?.second) }])),
  }
}

type Apps = Pick<Company, 'apps'>
/** The app that somebody means, by its name, by the repository it lives in, or by an older name of that one. */
export const appNamed = ({ apps }: Apps, name: string): App | undefined => apps.get(name) ?? [...apps.values()].find(a => namesOf(a.repository).includes(name))
/** What a repository can be called on GitHub right now, the likeliest name first. Its new name stands in our list about a minute before GitHub has it. */
export const onGitHub = (c: Apps, repository: string): string[] => { const app = appNamed(c, repository); return app ? namesOf(app.repository) : [repository] }
/** What GitHub lists, by the names in our list. A repository that is called like an app, and is not where that app lives, belongs to nobody we know. It is left out, so nothing gets our check there.
 *  The same for two that are called like one app which our list does not have: we write both down under one name, so a yes for one could count for the other. */
export const asWeCallThem = ({ apps }: Apps, there: string[]): string[] => there.flatMap(name => {
  const app = appOf(name), a = apps.get(app ?? '')
  if (a) return namesOf(a.repository).find(one => there.includes(one)) === name ? [a.repository] : []
  return app && there.some(other => other !== name && appOf(other) === app) ? [] : [name]
})

/** Which accounts in our list is this one of GitHub? Its number says it. The name can go to somebody else, and then GitHub shows a stranger under the name of one of us.
 *  When one number stands beside two names, it is both, so neither of them reads for the other. */
export const oursAt = (c: Company, id: number | undefined): string[] => typeof id === 'number' ? [...c.accounts.keys()].filter(name => c.numbers.get(name) === id) : []

export const personOf = (c: Company, account: string): string => c.accounts.get(account) ?? account

const plays = (c: Company, account: string, name: string): boolean =>
  c.accounts.has(account) && [...c.teams.values()].some(t => t.members.some(m => m.name === name && m.playedBy !== undefined && personOf(c, m.playedBy) === personOf(c, account)))

/** People are counted, never accounts: two accounts of one person, and an invented person and whoever plays them, are one. */
export const same = (c: Company, a: string, b: string): boolean => personOf(c, a) === personOf(c, b) || plays(c, a, b) || plays(c, b, a)

/** Does a yes of this account count as one of this person? A stand-in key speaks for its own name only. */
export const speaksFor = (c: Company, account: string, standIn: boolean, name: string): boolean =>
  standIn ? account === name && !c.accounts.has(account) : c.accounts.has(account) && (personOf(c, account) === name || plays(c, account, name))

/** Whoever stands in a team file goes by their first name, as on the slides. Any other account keeps its name as GitHub writes it. */
export const shortName = (c: Company, name: string): string => [...c.teams.values()].some(t => t.members.some(m => m.name === name)) ? full(name).split(' ')[0]! : name

/** Nobody has an account with this name, and their team says that it is invented. */
export const isInvented = (c: Company, name: string): boolean => !c.accounts.has(name) && [...c.teams.values()].some(t => t.invented && t.members.some(m => m.name === name))

export const known = (c: Company, account: string): boolean => c.accounts.has(account) || [...c.teams.values()].some(t => t.members.some(m => m.name === account))

/** One of Security who is a real person, or an invented one for what belongs to invented people. */
export const isSecurity = (c: Company, me: string, standIn: boolean): boolean =>
  [...c.teams.get('security')?.members ?? []].some(m => m.role === 'security' && !m.away && m.name === me) || (c.accounts.has(me) && !standIn && c.teams.get('security')?.invented === true && c.owners.includes(c.accounts.get(me)!))

/** Real people: the owners, and everybody in a team that is not invented. Whoever never made a key here counts as nobody. */
export function realPeople(c: Company, hasKey: (person: string) => boolean): string[] {
  const names = [...c.teams.values()].filter(t => !t.invented).flatMap(t => t.members.map(m => personOf(c, m.name)))
  return [...new Set([...c.owners, ...names])].filter(hasKey).sort()
}

/** The same company with real people only. While Platform and Security are invented, the owners stand in both. */
export function realCompany(c: Company, real: string[]): Company {
  const teams = [...c.teams.values()].map(t => ({
    ...t, invented: false,
    members: !t.invented ? t.members.filter(m => real.includes(personOf(c, m.name))).map(m => ({ ...m, name: personOf(c, m.name) }))
      : ['platform', 'security'].includes(t.name) ? c.owners.filter(o => real.includes(o)).map(name => ({ name, role: t.name, away: false })) : [],
  }))
  return { ...c, teams: new Map(teams.map(t => [t.name, t])) }
}
