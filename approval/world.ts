// What the approval service knows about people and rules: the files on main of `company-org` and `security-guardrails`, up to the last commit that came through here.
import { parse } from 'yaml'
import { type Company, onGitHub, readable, readCompany, realPeople } from './company.ts'
import type { GitHub } from './github.ts'
import { type Keep, kept } from './keep.ts'
import type { Lists } from './requests.ts'

/** `listed`: the images whose line stands on main. `lists.blocked` also has what was blocked here a moment ago.
 *  `strangers`: what came past us. `moved`: main no longer follows this commit, the last one that came through here. */
export type World = { company: Company, lists: Lists, listed: string[], real: string[], alone: boolean, strangers: { repository: string, commit: string, moved?: string }[], unreadable: { repository: string, path: string }[], at: number }
type Options = { github: GitHub, keep: Keep, hasKey: (account: string) => boolean, app: number, now?: () => Date, decide?: (company: Company, lists: Lists) => void }

export class Around {
  readonly #o: Options
  #files = new Map<string, { files: Map<string, string>, broken: string[] }>()
  #had?: World
  #companyOrg = new Map<string, string>()
  /** Since when GitHub names an older commit of `main` than the one that we have seen, for each repository. */
  #older = new Map<string, number>()
  #apps: Company['apps'] = new Map()
  constructor(options: Options) { this.#o = options; options.github.names = repository => onGitHub({ apps: this.#apps }, repository) }

  /** At most half a minute old. While GitHub does not answer, the last one counts. */
  async now(): Promise<World> {
    if (this.#had && Date.now() - this.#had.at < 30_000) return this.#had
    try { this.#had = await this.#look() } catch (error) {
      if (!this.#had || Date.now() - this.#had.at > 3_600_000) throw error
      this.#had = { ...this.#had, ...this.#people(this.#had.company) }
    }
    return this.#had!
  }
  /** Whose passkey counts stands in our own memory and not at GitHub, so it is counted anew also while GitHub is silent. Once a second person counts, nobody is alone any more, for good: also when this service begins again with nothing in its hands. */
  #people(company: Company): Pick<World, 'real' | 'alone'> {
    const { keep, hasKey } = this.#o, real = realPeople(company, person => [...company.accounts].some(([account, who]) => who === person && hasKey(account)))
    if (!keep.fact('begun')) { keep.setFact('begun', new Date().toISOString()); if (realPeople(company, () => true).length > 1) keep.setFact('second person', 'the files named two when this service began') }
    if (real.length > 1) keep.setFact('second person', real.join(', '))
    return { real, alone: !keep.fact('second person') && real.length < 2 }
  }
  forget() { this.#had = undefined }
  /** `company-org` may say something new. While GitHub does not answer, the last one counts. */
  again() { if (this.#had) this.#had = { ...this.#had, at: Math.min(this.#had.at, Date.now() - 30_000) } }
  /** Something was decided in a hurry. It counts at once, also while GitHub is silent and the files of a moment ago have to do. */
  decided() { if (this.#had) this.#o.decide?.(this.#had.company, this.#had.lists); this.again() }

  /** How many real people would count after these files are in? */
  realAfter(world: World, files: { path: string, before?: string, after?: string }[]): number {
    const after = new Map(this.#companyOrg)
    for (const f of files) if (f.after !== undefined) after.set(f.path, f.after); else after.delete(f.path)
    try { const next = readCompany(after, (this.#o.now ?? (() => new Date()))()); return realPeople(next, person => world.real.includes(person)).length } catch { return 0 }
  }

  async #look(): Promise<World> {
    const { github, keep, now = () => new Date() } = this.#o, strangers: World['strangers'] = []
    const companyOrg = await this.#believed('company-org', strangers), securityGuardrails = await this.#believed('security-guardrails', strangers)
    // What stands in platform-deployments runs, whoever put it there: the clusters follow it, and not us. So this only tells Security, and nothing here waits for the answer.
    // While GitHub says nothing about it, what we knew still holds. Nobody can say then that it is over.
    await this.#believed('platform-deployments', strangers).catch(() => { strangers.push(...(this.#had?.strangers ?? JSON.parse(keep.fact('came past us') ?? '[]') as World['strangers']).filter(s => s.repository === 'platform-deployments' && (s.moved || !keep.fact(`agreed ${kept(s.repository)} ${s.commit}`)))) })
    const { files, broken } = await this.#read('company-org', companyOrg, path => /^([a-z-]+|teams\/[a-z0-9-]+)\.yaml$/.test(path))
    const { files: lists, broken: more } = await this.#read('security-guardrails', securityGuardrails, path => /^(build-versions|blocked|rules\/sec-03)\.yaml$/.test(path))
    const company = readCompany(files, now())
    this.#companyOrg = files; this.#apps = company.apps
    const sec03 = parse(lists.get('rules/sec-03.yaml') ?? '{}')?.limits ?? {}
    const listed: string[] = (parse(lists.get('blocked.yaml') ?? '[]') ?? []).map(String)
    const decided = { versions: parse(lists.get('build-versions.yaml') ?? '{}') ?? {}, blocked: [...listed], people: Number(sec03.people ?? 2), touches: Number(sec03.touches ?? 1) }
    this.#o.decide?.(company, decided)                            // whom Security has put out, and what it has blocked, a minute ago (hurry.ts)
    return {
      company, ...this.#people(company), strangers, at: Date.now(),
      unreadable: [...broken.map(path => ({ repository: 'company-org', path })), ...more.map(path => ({ repository: 'security-guardrails', path }))],
      lists: decided, listed,
    }
  }

  /** The newest commit on main, as long as each one since the last look came through here. Before the first real passkey there is nobody to ask, so main counts as it stands. */
  async #believed(repository: string, strangers: World['strangers']): Promise<string> {
    const { github, keep } = this.#o, name = `believed ${repository}`, head = String((await github.get(repository, 'commits/main')).json.sha)
    const had = keep.fact(name)
    if (!had || !keep.fact('first key')) { keep.setFact(name, head); return head }
    if (had === head) { this.#older.delete(repository); return head }
    // In pages GitHub gives the oldest commits first. So none is passed over, and what does not fit here comes with the next look.
    const { status, json } = await github.get(repository, `compare/${had}...${head}?per_page=100`, { missing: true })
    // An older main than the one we know is an answer that comes late, or somebody else looked at the same time and was faster. One that GitHub can't compare may be too new for it. After a minute it is neither: then somebody has moved main.
    if (status !== 200 || json.status === 'behind') { const since = this.#older.get(repository) ?? Date.now(); this.#older.set(repository, since); if (Date.now() - since < 60_000) return had } else this.#older.delete(repository)
    // Its newest commit does not show what else is new on that line, and what is gone. So nobody is asked for a yes, and it is over when main is back there.
    if (json.status !== 'ahead') { strangers.push({ repository, commit: head, moved: had }); return had }
    let last = had
    for (const commit of json.commits) {
      if (!await cameThrough(github, keep, this.#o.app, repository, commit.sha)) { strangers.push({ repository, commit: commit.sha }); break }
      last = commit.sha
    }
    keep.setFact(name, last)
    return last
  }

  async #read(repository: string, commit: string, wanted: (path: string) => boolean): Promise<{ files: Map<string, string>, broken: string[] }> {
    const key = `${repository} ${commit}`, had = this.#files.get(key)
    if (had) return had
    const { json } = await this.#o.github.get(repository, `git/trees/${commit}?recursive=1`), files = new Map<string, string>()
    if (json.truncated) throw new Error(`${repository} has too many files to look at`)
    for (const { path, type } of json.tree) if (type === 'blob' && wanted(path)) files.set(path, (await this.#o.github.file(repository, path, commit))!)
    const out = { files, broken: await this.#mend(repository, commit, files) }
    for (const old of this.#files.keys()) if (old.startsWith(`${repository} `)) this.#files.delete(old)
    this.#files.set(key, out)
    return out
  }

  /** One list that can't be read stops only itself: the last one that could be counts, until somebody mends it. */
  async #mend(repository: string, commit: string, files: Map<string, string>): Promise<string[]> {
    const { github } = this.#o, broken = [...files].filter(([path, text]) => !readable(path, text)).map(([path]) => path)
    for (const path of broken) {
      files.delete(path)
      for (const { sha } of (await github.get(repository, `commits?path=${path}&sha=${commit}&per_page=30`)).json) {
        const text = await github.file(repository, path, sha)
        if (text !== undefined && readable(path, text)) { files.set(path, text); break }
      }
      // Without its people a team has no rights. Without the list of blocked images everything would pass.
      if (repository === 'security-guardrails' && !files.has(path)) throw new Error(`${path} in ${repository} can't be read, and never could`)
    }
    return broken
  }
}

/** Until Security has looked at a change that came past us, we read company-org as it was before. So the new name of a repository may stand there, and we don't know it. */
export const companyOrgWaits = ({ strangers }: Pick<World, 'strangers'>): string | undefined => strangers.some(s => s.repository === 'company-org') ? 'A change in company-org came past us, and Security has to look at it first' : undefined

/** Did this commit come into main through a pull request that our check let in? GitHub keeps our check, and only our App can set it. */
export async function cameThrough(github: GitHub, keep: Pick<Keep, 'fact' | 'wasLetIn'>, app: number, repository: string, commit: string): Promise<string | undefined> {
  const agreed = keep.fact(`agreed ${kept(repository)} ${commit}`)   // or did somebody read it afterwards, on our page?
  if (agreed) return agreed
  for (const pull of await github.mergedAs(repository, commit)) {
    const { json } = await github.get(repository, `commits/${pull.head.sha}/check-runs?check_name=approval&app_id=${app}&filter=latest`)
    const check = json.check_runs.find((c: any) => c.app?.id === app && c.status === 'completed' && ['success', 'neutral'].includes(c.conclusion))
    if (check) return String(check.output?.title ?? 'It was let in here')
    const had = keep.wasLetIn(repository, pull.number, pull.head.sha)      // GitHub shows the newest check only. We remember what we let in
    if (had) return had.title
  }
  return undefined
}
