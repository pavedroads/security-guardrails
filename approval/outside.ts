// The check from outside, once a minute. It is no part of Pave and no part of the clusters: when they are silent, that is an alarm too.
// It opens our pages, reads which alarms ring, asks whether figures and Pave's heartbeat still arrive, and how each timed run ended. It also says who is on call when somebody looks into production.
// Each thing that is not well is one issue. It closes by itself when it is over, and opens again when the trouble comes back.
//   node outside.ts          looks, and opens or ends alarms
//   node outside.ts dry      looks, and only prints what it would do
// It runs as a user of its own, without a password: what it may do at GitHub it asks for at a counter (counter.ts).
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { isRobot } from '@pavedroads/company-specs/words'
import { parse } from 'yaml'
import { type Company, isInvented, onGitHub, readCompany } from './company.ts'
import { ask, type OpenLook } from './counter.ts'
import { flat, quiet } from './desk.ts'
import { byHand } from './from-outside.ts'
import { GitHub, type Rights } from './github.ts'
import { clock } from './page.ts'
import { full, inPublic, list } from './words.ts'

export type Trouble = {
  key: string                                 // what is not well: one component of an app, one part of ours. One issue for each, whatever rings about it
  word: string                                // its page: <the handbook>/alarms/<word>/
  says: string
  since: string
  app?: string                                // then the issue says what went out last
  cluster?: string                            // whose figures say so. While they are missing, nobody knows whether it is over
  repository: string
  tier: 'critical' | 'standard' | 'low'       // critical day and night, standard in working hours, low in the morning
  security?: true                             // then the public text says only where to look
  record?: string                             // a look into production: nothing is broken, and whoever is on call hears of it. Pave makes an incident of each `alarm`, so this one is called `look`
}
export type Timed = { repository: string, file: string, hours: number }
export type Look = { site: string, approve: string, mine: string, store: string, clusters: string[], timed: Timed[], at: (name: string) => string }
type Row = { key: string, repository: string, number: number, words: string, cluster: string | null, since: string, last: string, ended: string | null, back: number }

const RIGHTS: Rights = { issues: 'write' }, LOOKS = 2, MINUTE = 60_000, SILENT = 5 * MINUTE, OVER = 5 * MINUTE, HOUR = 60 * MINUTE, DAY = 24 * HOUR
/** The programs behind our pages, as the figures call them. So a page that does not open and its program without a copy are one trouble. */
const PART = { portal: 'openriti-control-plane/backstage', signIn: 'sign-in/keycloak', pave: 'pave/pave-api' }
const part = (cluster: string, name: string): string => `${cluster} ${name}`, component = (environment: string, name: string): string => `${environment} ${name}`

/** `fine` may also give the reason: the page opens, and says itself what is wrong. */
type Page = [name: string, address: string, fine: (status: number, text: string) => boolean | string, repository: string, tier: 'critical' | 'standard', key: string, app?: string]
const open = (status: number): boolean => status < 400
const saysItIsWell = (status: number, text: string): boolean | string => {
  try { const { ok, why } = JSON.parse(text); return (status === 200 && ok === true) || (typeof why === 'string' && why) } catch { return false }
}

type Options = { github: GitHub, look: Look, past?: () => Promise<{ repository: string, commit: string, moved?: string }[]>, believed?: () => Promise<{ commit?: string }>, looks?: () => Promise<OpenLook[]>, now?: () => Date, dry?: boolean, log?: (line: string) => void }
export class Outside {
  readonly db: DatabaseSync
  readonly #o: Options & { now: () => Date, log: (line: string) => void }
  constructor(file: string, options: Options) {
    this.db = new DatabaseSync(file)
    this.db.exec(`CREATE TABLE IF NOT EXISTS troubles (key TEXT PRIMARY KEY, repository TEXT NOT NULL, number INTEGER NOT NULL, words TEXT NOT NULL, cluster TEXT, since TEXT NOT NULL, last TEXT NOT NULL, ended TEXT, back INTEGER NOT NULL DEFAULT 0) STRICT;
      CREATE TABLE IF NOT EXISTS notes (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;`)
    this.#o = { now: () => new Date(), log: console.log, ...options }
  }
  #note(name: string): string | undefined { return (this.db.prepare('SELECT value FROM notes WHERE name = ?').get(name) as any)?.value }
  #setNote(name: string, value: string) { this.db.prepare('INSERT OR REPLACE INTO notes VALUES (?, ?)').run(name, value) }

  /** One bad look proves nothing. From the second one in a row on it is a trouble, and it began with the first. */
  #since(name: string, bad: boolean): string | undefined {
    const [times = '0', first = this.#o.now().toISOString()] = (this.#note(name) || '0').split(' ')
    this.#setNote(name, bad ? `${Number(times) + 1} ${first}` : '')
    return bad && Number(times) + 1 >= LOOKS ? first : undefined
  }

  async run(): Promise<Trouble[]> {
    const company = await this.company(), all: Trouble[] = [], { log, github } = this.#o
    if (company) github.names = repository => onGitHub(company, repository)
    const unseen = new Set<string>()
    this.#blind = new Set()
    const parts: { what: string, word: string, look: () => Promise<Trouble[]> }[] = [
      { what: 'our own pages', word: 'page-does-not-open', look: () => this.#own() }, { what: 'the pages of the apps', word: 'page-does-not-open', look: () => this.#apps(company) }, { what: 'the alarms that ring', word: 'no-figures', look: () => this.#alerts(company) },
      { what: "Pave's heartbeat", word: 'pave-is-silent', look: () => this.#heartbeat() }, { what: 'the timed runs', word: 'timed-run-missing', look: () => this.#timed() }, { what: 'what came past us', word: 'commit-came-past-us', look: () => this.#past() },
      { what: 'the looks into production', word: 'look-inside', look: () => this.#looks(company) },
      { what: 'the emergency key', word: 'strong-account-used', look: () => byHand(this.#o.look.at('by-hand.production'), this.#o.now()) },
    ]
    for (const { what, word, look } of parts) {
      let bad = false
      try { all.push(...await look()) } catch (error) { bad = true; unseen.add(word); log(`one part of the look did not end, ${what}: ${(error as Error).message}`) }
      // A look that sees nothing is a trouble of its own, or nobody would miss it.
      const since = this.#since(`look ${what}`, bad)
      if (since) all.push({ key: `look at ${what}`, word, says: `Nobody can see ${what} from outside. The journal of pave-outside on the approval machine says why.`, since, repository: 'security-guardrails', tier: 'standard' })
    }
    for (const key of new Set(all.map(t => t.key))) try { await this.#open(all.filter(t => t.key === key), company) } catch (error) { log(`${key}: ${(error as Error).message}`) }
    try { await this.#over(all, unseen) } catch (error) { log(`${(error as Error).message}`) }
    try { await this.#sign() } catch (error) { this.#setNote('sign', ''); log(`the sign of life: ${(error as Error).message}`) }
    return all
  }

  /** Whoever looks can't tell that nobody looks. So a closed issue gets the time of the last look every ten minutes, and nobody-looks.ts reads it on GitHub. An issue, because this program may write nothing else. */
  async #sign(): Promise<void> {
    const { github, now, dry } = this.#o, last = this.#note('signed at'), at = now()
    if (dry || (last && at.getTime() - Date.parse(last) < 10 * MINUTE)) return
    const about = { title: 'The last look from outside', body: `The approval machine looked at everything from outside at ${clock(at.toISOString())}. It writes this every ten minutes.\n\nIs it older than half an hour? Then nobody looks, and an alarm opens here: ${this.#o.look.site}/alarms/nobody-looks/\n\n${signOf(at)}` }
    let number = this.#note('sign') || (await lastSign(github))?.number
    number ||= (await github.send('POST', 'security-guardrails', 'issues', { ...about, labels: [SIGN] }, RIGHTS)).number
    await github.send('PATCH', 'security-guardrails', `issues/${number}`, { ...about, state: 'closed' }, RIGHTS)
    this.#setNote('sign', String(number)); this.#setNote('signed at', at.toISOString())
  }
  /** What this look could not see: clusters whose figures are missing, and apps whose file can't be read. */
  #blind = new Set<string>()

  /** Our lists as they stand in the last commit that counts. What came past us may name other people there, and those must not be the ones who hear of it. Before anything has counted, main has to do.
   *  Whom an alarm calls is settled once, when it opens. So when nobody can read these lists now, a new alarm for Security waits for the next look. After that main has to do as well, because an alarm counts more than whom it calls. */
  async company(): Promise<Company | undefined> {
    try {
      const company = await this.#lists((await this.#o.believed?.())?.commit ?? 'main')
      this.#since('whom to call', false); this.#waits = false
      return company
    } catch (error) {
      this.#waits = !this.#since('whom to call', true)
      this.#o.log(`the lists that say whom to call: ${(error as Error).message}`)
      return this.#lists('main').catch(() => undefined)
    }
  }
  /** Nobody can say yet whom to call. */
  #waits = false
  async #lists(commit: string): Promise<Company> {
    const { github } = this.#o, files = new Map<string, string>()
    const { json } = await github.get('company-org', `git/trees/${commit}?recursive=1`), teams: string[] = json.tree.map((f: any) => String(f.path)).filter((p: string) => /^teams\/[a-z0-9-]+\.yaml$/.test(p))
    for (const path of ['accounts.yaml', 'strong-accounts.yaml', 'repositories.yaml', 'rota.yaml', ...teams]) { const text = await github.file('company-org', path, commit); if (text !== undefined) files.set(path, text) }
    try { return readCompany(files, this.#o.now()) } catch {
      // One team's file with a mistake in it takes nobody else's name away. Then we don't know who of them is away.
      for (const path of teams) if (path !== 'teams/security.yaml' && path !== 'teams/platform.yaml') files.delete(path)
      return readCompany(files, this.#o.now())
    }
  }

  /** Does it answer? Undefined: yes. */
  async #answers(name: string, address: string, fine: Page[2]): Promise<string | undefined> {
    const shut = (why: string): string => `Seen from outside, ${name} does not open: ${why}.`
    try {
      const answer = await fetch(address, { redirect: 'manual', signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'pavedroads' } }), good = fine(answer.status, await answer.text())
      return good === true ? undefined : good ? `${name[0]!.toUpperCase()}${name.slice(1)} opens, and nothing goes on there: ${quiet(good.slice(0, 200))}.` : shut(answer.ok ? 'it answers, and does nothing' : `it answers ${answer.status}`)
    } catch (error) { return shut((error as Error).name === 'TimeoutError' ? 'it does not answer within 10 seconds' : 'nobody answers there') }
  }

  async #own(): Promise<Trouble[]> {
    const { look } = this.#o
    return this.#opens([
      ['the portal', look.at('portal'), open, 'platform-clusters', 'standard', part('platform', PART.portal)], ['the sign-in', `${look.at('login')}/realms/pavedroads/.well-known/openid-configuration`, open, 'platform-clusters', 'critical', part('platform', PART.signIn)],
      ['the approval page', `${look.mine}/health`, saysItIsWell, 'security-guardrails', 'critical', 'the approval page'],
      ['our store of images', `${look.store}/v2/`, s => s === 200 || s === 401, 'platform-clusters', 'critical', 'our store of images'],
      // The copies of every database lie there, those of the run records, and the files of the apps.
      ['the store of files', `${look.at('files')}/healthz`, open, 'platform-clusters', 'critical', 'the store of files'],
    ])
  }
  async #apps(company?: Company): Promise<Trouble[]> {
    const { look, github } = this.#o, pages: Page[] = [], out: Trouble[] = [], { json } = await github.get('platform-deployments', 'git/trees/main?recursive=1')
    for (const { path } of json.tree) {
      const app = /^apps\/([a-z0-9-]+)\/production\.yaml$/.exec(path)?.[1], text = app && await github.file('platform-deployments', path, 'main')
      if (!app) continue
      let cell: any
      // One file that can't be read hides one app, and no other.
      try { cell = parse(text || '{}') ?? {} } catch { this.#blind.add(app) }
      const since = this.#since(`file ${app}`, !cell)
      if (since) out.push({ key: `the file of ${app}`, word: 'page-does-not-open', says: `The file of ${app} in production can't be read. So nobody sees from outside whether its page opens.`, since, repository: 'platform-clusters', tier: 'standard' })
      const door = cell && !cell.paused && Object.entries<any>(cell.components ?? {}).find(([, c]) => /^(api|web)\b/.test(String(c.type)) && (Array.isArray(c.openTo) ? c.openTo : Object.keys(c.openTo ?? {})).includes('public'))?.[0]
      if (door) pages.push([`${app} in production`, `${look.at(`${app}.production`)}/health`, open, company?.apps.get(app)?.repository ?? 'platform-clusters', cell.tier === 'critical' ? 'critical' : 'standard', component('production', `${app}-${door}`), app])
    }
    return [...out, ...await this.#opens(pages)]
  }
  async #opens(pages: Page[]): Promise<Trouble[]> {
    const out: Trouble[] = []
    for (const [name, address, fine, repository, tier, key, app] of pages) {
      const says = await this.#answers(name, address, fine), since = this.#since(`page ${name}`, Boolean(says))
      if (!says && app) this.#setNote(`was open ${name}`, 'yes')
      // The file of a new app stands on main ten minutes before Pave opens its page. So one that was never open calls somebody only after half an hour.
      if (since && app && !this.#note(`was open ${name}`) && this.#o.now().getTime() - Date.parse(since) < 30 * MINUTE) continue
      if (since) out.push({ key, word: 'page-does-not-open', says: says!, since, repository, tier, ...(app ? { app } : {}) })
    }
    return out
  }

  async #alerts(company?: Company): Promise<Trouble[]> {
    const { look } = this.#o, none = (which: string, why: string, since: string): Trouble => ({ key: `no-figures ${which}`, word: 'no-figures', says: `No figures arrive from ${which}: ${why}. Until they do, the other alarms there are blind.`, since, repository: 'platform-clusters', tier: which === 'nonprod' ? 'standard' : 'critical' })
    let all: any[]
    try {
      const answer = await fetch(`${look.at('metrics')}/api/v1/alerts`, { signal: AbortSignal.timeout(10_000) })
      if (!answer.ok) throw new Error(`it answers ${answer.status}`)
      all = ((await answer.json()) as any).data.alerts.filter((a: any) => a.state === 'firing')
    } catch (error) {
      for (const cluster of look.clusters) this.#blind.add(cluster)
      const since = this.#since('alerts', true)
      return since ? [none('the monitoring', (error as Error).message === 'fetch failed' ? 'nobody answers there' : (error as Error).message, since)] : []
    }
    this.#since('alerts', false)
    const arrive = new Set(all.filter(a => a.labels.alertname === 'FiguresArrive').map(a => a.labels.cluster)), out: Trouble[] = []
    for (const cluster of look.clusters) if (!arrive.has(cluster)) this.#blind.add(cluster)
    for (const cluster of look.clusters) {
      const since = this.#since(`figures ${cluster}`, !arrive.has(cluster))
      // The sign goes out five minutes after the last figure.
      if (since) out.push(none(cluster, 'the sign that rings all the time is missing', new Date(Date.parse(since) - 5 * MINUTE).toISOString()))
    }
    for (const { labels, annotations, activeAt } of all) {
      if (labels.alertname === 'FiguresArrive' || !/^[a-z-]{3,60}$/.test(labels.alarm ?? '')) continue
      const { app, cluster = '' } = labels, what = labels.component ?? app ?? labels.part ?? cluster
      out.push({
        // What Security reads stays apart: the other issue tells everybody what is wrong.
        key: labels.to === 'security' ? `${labels.alarm} ${part(cluster, what)}` : app ? component(labels.environment ?? cluster, what) : part(cluster, what), word: labels.alarm, says: String(annotations?.says ?? `${what}: ${labels.alertname}`),
        since: Number.isNaN(Date.parse(activeAt)) ? this.#o.now().toISOString() : new Date(activeAt).toISOString(), cluster, ...(app ? { app: String(app) } : {}),
        repository: company?.apps.get(app)?.repository ?? 'platform-clusters', tier: ['critical', 'low'].includes(labels.tier) ? labels.tier : 'standard', ...(labels.to === 'security' ? { security: true as const } : {}),
      })
    }
    return out
  }

  /** Pave says when each of its loops did something last. */
  async #heartbeat(): Promise<Trouble[]> {
    const silent = (says: string): Trouble[] => {
      const since = this.#since('heartbeat', true)
      return since ? [{ key: part('platform', PART.pave), word: 'pave-is-silent', says, since, repository: 'platform-clusters', tier: 'critical' }] : []
    }
    let said: Record<string, string>
    try {
      const answer = await fetch(`${this.#o.look.at('api')}/v1/heartbeat`, { signal: AbortSignal.timeout(10_000) })
      if (!answer.ok) return silent(`Pave does not say that it is alive: it answers ${answer.status}.`)
      said = await answer.json() as Record<string, string>
    } catch { return silent('Pave does not answer.') }
    // "null" means not since the start. For a minute that is right, and after five it stands still too: Pave started, and this part of it never did its work.
    const late = Object.entries(said).filter(([name, at]) => this.#o.now().getTime() - Date.parse(this.#since(`heartbeat ${name}`, at === null) ?? at ?? this.#o.now().toISOString()) > SILENT).map(([name]) => name)
    if (late.length) return silent(`A part of Pave stands still: ${late.join(', ')}.`)
    this.#since('heartbeat', false)
    return []
  }

  /** Once an hour: how did each timed run end, and did it run at all? */
  async #timed(): Promise<Trouble[]> {
    const { github, look, now } = this.#o, had = this.#note('timed at')
    if (had && now().getTime() - Date.parse(had) < HOUR) return JSON.parse(this.#note('timed') ?? '[]')
    const out: Trouble[] = []
    for (const { repository, file, hours } of look.timed) {
      const { status, json } = await github.get(repository, `actions/workflows/${file}/runs?per_page=10`, { missing: true })
      const last = status === 200 ? json.workflow_runs.find((r: any) => ['schedule', 'repository_dispatch', 'push'].includes(r.event) && r.status === 'completed') : undefined
      const late = (at: string | undefined): boolean => !(now().getTime() - Date.parse(at ?? '') <= (hours * 2 + 1) * HOUR)
      const trouble = (says: string): void => { out.push({ key: `timed-run-missing ${repository} ${file}`, word: 'timed-run-missing', says, since: last?.updated_at ?? now().toISOString(), repository, tier: 'standard' }) }
      // A file that came a moment ago was not due yet.
      if (!last) { if (late((await github.get(repository, `actions/workflows/${file}`, { missing: true })).json?.created_at)) trouble(`The timed run ${file} has never ended.`) }
      else if (last.conclusion !== 'success') trouble(`The timed run ${file} ended as "${last.conclusion}" at ${clock(last.updated_at)}.`)
      else if (late(last.updated_at)) trouble(`The timed run ${file} ran last at ${clock(last.updated_at)}, and it is due every ${hours === 1 ? 'hour' : `${hours} hours`}.`)
    }
    this.#setNote('timed at', now().toISOString()); this.#setNote('timed', JSON.stringify(out))
    return out
  }

  /** What the approval page has seen in `company-org`, `security-guardrails` and `platform-deployments` that did not come through it. */
  async #past(): Promise<Trouble[]> {
    // A main that somebody has moved is one trouble until it is back, whatever comes on top of it.
    return (await this.#o.past?.() ?? []).map(({ repository, commit, moved }) => ({ key: `commit-came-past-us ${repository} ${moved ? `away from ${moved}` : commit}`, word: 'commit-came-past-us', says: '', since: this.#o.now().toISOString(), repository, tier: 'critical' as const, security: true as const }))
  }

  /** Whoever may look into an app in production now. This machine signed the permit, so Pave can hide none. */
  async #looks(company?: Company): Promise<Trouble[]> {
    return (await this.#o.looks?.() ?? []).filter(({ record, app }) => /^R-\d+$/.test(record) && /^[a-z0-9-]{1,63}$/.test(app)).map(({ record, app, since, until }) => ({
      key: `look ${record}`, word: 'look-inside', says: `Somebody may look into ${app} in production until ${clock(until)}.`, since, repository: company?.apps.get(app)?.repository ?? 'platform-clusters', tier: 'critical' as const, record,
    }))
  }

  /** Critical at once. The rest when somebody works: from Monday to Friday, 8 to 18 hours UTC. */
  #now(tier: Trouble['tier']): boolean {
    const d = this.#o.now(), day = d.getUTCDay(), hour = d.getUTCHours()
    return tier === 'critical' || (day > 0 && day < 6 && hour >= 8 && hour < 18)
  }

  /** Everything that rings about one thing at this moment. The first one opens its issue, a new one is a line below it. */
  async #open(troubles: Trouble[], company?: Company): Promise<void> {
    const { github, now, dry, log } = this.#o, at = now().toISOString(), [trouble] = troubles as [Trouble], words = [...new Set(troubles.map(t => t.word))]
    const last = this.db.prepare('SELECT * FROM troubles WHERE key = ?').get(trouble.key) as Row | undefined, had = last && (!last.ended || Date.parse(at) - Date.parse(last.ended) < DAY) ? last : undefined
    const say = (body: string): Promise<void> => github.send('POST', had!.repository, `issues/${had!.number}/comments`, { body }, RIGHTS), open = (): Promise<void> => github.send('PATCH', had!.repository, `issues/${had!.number}`, { state: 'open' }, RIGHTS)
    if (had && !had.ended) {
      if (dry) return
      if ((await github.get(had.repository, `issues/${had.number}`, { rights: RIGHTS })).json.state === 'closed') { await open(); await say(`It goes on at ${clock(at)}.`) }
      const more = troubles.filter(t => !had.words.split(' ').includes(t.word))
      if (more.length && !trouble.security) await say(`Now also: ${more.map(t => `${quiet(t.says)} What to do: ${this.#page(t)}`).join('\n')}`)
      this.db.prepare('UPDATE troubles SET last = ?, words = ? WHERE key = ?').run(at, [...new Set([...had.words.split(' '), ...words])].join(' '), trouble.key)
      return
    }
    if (!troubles.some(t => this.#now(t.tier))) return
    if (dry) return log(`would open in ${trouble.repository}: ${this.text(trouble, company).title}`)
    if (had) {
      // It comes and goes: always the same issue, and the more often it came back, the longer we wait before we believe that it is over.
      await open(); await say(`It is back since ${clock(trouble.since)}.${trouble.security ? '' : ` ${quiet(trouble.says)}`}`)
      this.db.prepare('UPDATE troubles SET words = ?, since = ?, last = ?, ended = NULL, back = back + 1 WHERE key = ?').run(words.join(' '), trouble.since, at, trouble.key)
      return log(`back: ${trouble.key}: ${had.repository}/${had.number}`)
    }
    if (this.#waits && (trouble.security || !company)) return log(`${trouble.key}: the alarm waits for the next look, because nobody can say yet whom to call`)
    const { title, body, assignees } = this.text(trouble, company, await this.#released(trouble.app))
    const number = await this.#find(trouble) ?? (await github.issue(trouble.repository, { title, body, labels: [labelOf(trouble)], assignees }, RIGHTS)).number
    this.db.prepare('INSERT OR REPLACE INTO troubles VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0)').run(trouble.key, trouble.repository, number, words.join(' '), trouble.cluster ?? null, trouble.since, at)
    log(`alarm ${trouble.key}: ${trouble.repository}/${number}`)
  }

  /** What went out last. Most troubles begin with it. A pause changes the same file, and it is no release: then both stand there, in the words of Pave. */
  async #released(app?: string): Promise<string> {
    if (!app) return ''
    try {
      const { json } = await this.#o.github.get('platform-deployments', `commits?path=apps/${app}/production.yaml&per_page=30`), all = (json as any[]).map(({ commit }) => ({ at: clock(commit.committer.date), title: String(commit.message).split('\n')[0]!.replace(/ \(#\d+\)$/, '') }))
      const versions = all.map(({ at, title }) => ({ at, title, version: /^(?:Release|Go back to) \S+ (v\S+)/.exec(title)?.[1] })), last = versions[0], out = versions.find(one => one.version)
      return [last && last !== out ? `Last change: ${quiet(last.title)}, at ${last.at}.\n` : '', out ? `Last release: ${quiet(out.version!)}, at ${out.at}.\n` : ''].join('')
    } catch { return '' }
  }

  /** An open alarm of our own that this machine has forgotten. An issue of anybody else is none, whatever it says. */
  async #find(trouble: Trouble): Promise<number | undefined> {
    const all = await this.#o.github.all(trouble.repository, `issues?state=open&labels=${labelOf(trouble)}`, { rights: RIGHTS })
    return all.find(i => isRobot(i.user, 'approval') && String(i.body).includes(mark(trouble)))?.number
  }

  #page(trouble: Trouble): string { return `${this.#o.look.site}/${trouble.word === 'look-inside' ? 'do/look-inside-production' : `alarms/${trouble.word}`}/` }

  text(trouble: Trouble, company?: Company, released = ''): { title: string, body: string, assignees: string[] } {
    const { look, now } = this.#o, today = now().toISOString().slice(0, 10), week = [...company?.rota ?? []].filter(([from]) => from <= today).sort(([a], [b]) => a < b ? 1 : -1)[0]?.[1]
    const security = (company?.teams.get('security')?.members ?? []).filter(m => m.role === 'security' && !m.away).map(m => m.name)
    // Nobody can call an invented Security. Then an owner is called too, who stands in for it as long as that lasts.
    const people = trouble.security ? [...security, ...security.some(p => company?.accounts.has(p)) ? [] : company?.owners ?? []] : [week?.first, week?.second].filter((n): n is string => Boolean(n) && ![...company?.teams.values() ?? []].some(t => t.members.some(m => m.name === n && m.away)))
    // A name with an at sign rings a bell at GitHub, and there an invented name can belong to a stranger.
    const real = people.filter(p => company?.accounts.has(p)), say = (p: string): string => real.includes(p) ? `@${p}` : quiet(full(p)), named = people.map(say), invented = people.filter(p => company && isInvented(company, p)).map(say)
    const who = !named.length ? `${week && !trouble.security ? 'Everybody who is on call this week is away.' : 'Nobody stands in the list of who is on call.'} Whoever reads this first, takes it.` : trouble.security ? `For Security: ${inPublic(named, invented, n => list(n, 'or'))}.` : `On call: ${inPublic(named, invented, n => n.join(', then '))}.${named[1] && !invented.includes(named[1]) ? ' No answer within ten minutes? Call the second one yourself.' : ''}`
    const says = trouble.security ? `Something for Security to look at. It is told behind our sign-in only: ${look.approve}` : quiet(trouble.says)
    if (trouble.record) return {
      title: flat(trouble.says).replace(/\.$/, ''), assignees: real,
      body: `${says} A second person agreed to it, and our tool changes nothing there.\n\nWho it is, and why: \`pave why ${trouble.record}\`\n${who.replace(/ No answer within.*$/, '')}\n\nYou know what it is for? Then there is nothing to do. Nobody can tell you? Then call that person. It was not them? Then put them out at once: ${look.approve}/hurry\n\nMore about looks: ${this.#page(trouble)}\n\nIt closes by itself some minutes after the look is over.\n\n${mark(trouble)}`,
    }
    return {
      title: trouble.security ? 'Alarm: something for Security' : `Alarm: ${flat(trouble.says).replace(/\.$/, '')}`.slice(0, 200), assignees: real,
      body: `${says}\n\nSince ${clock(trouble.since)}.\n${released}What to do: ${this.#page(trouble)}\n${who}\n\nIt closes by itself when it is over, and says how long it took. When you know what it was, write two sentences here.\n\n${mark(trouble)}`,
    }
  }

  /** `unseen`: the words of what could not be looked at this time. Nobody can say that one of those is over, and everything else can end. */
  async #over(all: Trouble[], unseen: Set<string>): Promise<void> {
    const { github, now, dry, log } = this.#o, at = now()
    for (const row of this.db.prepare('SELECT * FROM troubles WHERE ended IS NULL').all() as Row[]) {
      const wait = Math.min(OVER * 2 ** row.back, HOUR)
      if (row.words.split(' ').some(word => unseen.has(word)) || (unseen.has('no-figures') && row.cluster)) continue
      if (dry || all.some(t => t.key === row.key) || this.#blind.has(row.cluster ?? '') || [...this.#blind].some(app => row.key.startsWith(component('production', `${app}-`))) || at.getTime() - Date.parse(row.last) < wait) continue
      const minutes = Math.max(1, Math.round((Date.parse(row.last) - Date.parse(row.since)) / MINUTE))
      // One whose issue or repository is gone can't close, and it holds up no other.
      try {
        await github.send('POST', row.repository, `issues/${row.number}/comments`, { body: `It is over since ${clock(row.last)}. It took ${minutes === 1 ? 'a minute' : minutes < 120 ? `${minutes} minutes` : `${Math.round(minutes / 60)} hours`}.` }, RIGHTS)
        await github.send('PATCH', row.repository, `issues/${row.number}`, { state: 'closed', state_reason: 'completed' }, RIGHTS)
        this.db.prepare('UPDATE troubles SET ended = ? WHERE key = ?').run(at.toISOString(), row.key)
        log(`over: ${row.key}: ${row.repository}/${row.number}, ${minutes} min`)
      } catch (error) { log(`${row.key} stays open: ${(error as Error).message}`) }
    }
  }
}
const labelOf = (trouble: Trouble): string => trouble.record ? 'look' : 'alarm'
export const mark = (trouble: Trouble): string => `<!-- pave-outside ${trouble.security ? `security ${trouble.word} ${createHash('sha256').update(trouble.key).digest('hex').slice(0, 12)}` : trouble.key.replace(/[^\w ./-]/g, '')} -->`

const SIGN = 'sign-of-life', signOf = (at: Date): string => `<!-- looked ${at.toISOString()} -->`
/** The issue with the last sign, and its time. A stranger may write an issue here too, and it is none. */
export async function lastSign(github: GitHub): Promise<{ number: number, at: string | undefined } | undefined> {
  const issue = (await github.all('security-guardrails', `issues?state=all&labels=${SIGN}`, { rights: RIGHTS })).find(i => isRobot(i.user, 'approval'))
  return issue && { number: issue.number, at: /<!-- looked (\S+) -->/.exec(String(issue.body))?.[1] }
}

/** The runs that nobody starts by hand, and how often they are due. */
export const TIMED: Timed[] = [{ repository: 'company-org', file: 'people.yml', hours: 1 }, { repository: 'company-org', file: 'settings.yml', hours: 1 }, { repository: 'security-scanning', file: 'look.yml', hours: 24 }, { repository: 'security-guardrails', file: 'nobody-looks.yml', hours: 1 }]

if (import.meta.main) {
  const settings = JSON.parse(readFileSync(`${process.env.CREDENTIALS_DIRECTORY}/settings.json`, 'utf8')), domain = new URL(settings.address).host.replace(/^approve\./, ''), dry = process.argv[2] === 'dry'
  // Everything it reads is public, so one token reads it all. Only for an issue it asks for one of that repository.
  let read: ReturnType<typeof ask> | undefined
  const github = new GitHub({ organisation: settings.organisation, give: (repository, rights) => rights.issues ? ask(settings.counter, `token ${repository}`) : read ??= ask(settings.counter, 'token company-org') })
  const outside = new Outside(`${process.env.STATE_DIRECTORY}/outside.db`, {
    github, dry, past: () => ask(settings.counter, 'past'), believed: () => ask(settings.counter, 'believed'), looks: () => ask(settings.counter, 'looks'),
    look: { site: settings.site, approve: settings.address, mine: `http://127.0.0.1:${settings.listen.split(':')[1]}`, store: settings.store, clusters: ['platform', 'nonprod', 'production'], timed: TIMED, at: name => `http://${name}.${domain}` },
  })
  const all = await outside.run()
  if (all.length) console.log(`${all.length} ${all.length === 1 ? 'trouble' : 'troubles'}: ${all.map(t => `${t.word} ${t.key}`).join('; ')}`)
}
