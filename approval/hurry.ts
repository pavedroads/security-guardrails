// A bad hour: somebody said yes in my name, somebody has to go now, an image must start nowhere, an agent has to stop.
// One person stops it, alone and at once. What this machine decides itself counts from the same second on, also while Pave is silent.
// The rest is brought to Pave until Pave has taken it. Letting it go on again needs two.
// This service is the one that knows who is out. The sign-in gets the whole list each time, by the number of each account: a name on GitHub can go to somebody else.
import { isRobot } from '@pavedroads/company-specs/words'
import { parse } from 'yaml'
import { ORDER, type OutList, type Pave } from './calls.ts'
import { accountsIn, type Company, isInvented, isSecurity, known, personOf, realCompany, same, shortName } from './company.ts'
import { type Desk, quiet } from './desk.ts'
import type { GitHub, Rights } from './github.ts'
import { time } from './hurry-words.ts'
import { approvers, readers } from './judge.ts'
import type { Keep } from './keep.ts'
import { type Passkeys, Refused } from './passkeys.ts'
import { digestsOf, type Lists, type Request } from './requests.ts'
import { makeSheet, plain, type Sheet } from './sheet.ts'
import { full, inPublic, list } from './words.ts'
import type { Around, World } from './world.ts'

export type What = 'out' | 'block' | 'agent' | 'not-me'
/** Whatever we know about it beside its name. `who`: see `Event`. `accounts`: the names that these accounts had on that day, and an invented person has none. `since`: when the sign-in had to hear of them once more. `record`, `request`: the yes that was not theirs. `because`: the "not me" that blocked this image. */
export type More = { who?: string[], accounts?: string[], since?: string, team?: string, app?: string, version?: string, request?: string, record?: string, because?: number, image?: string, teams?: string[], leads?: string[], name?: string }
/** `about`: the name on that day. `who`: what they go by for good: the number of each of their accounts, or the name of an invented person. An account stays there until they are let in again. */
export type Event = { n: number, what: What, about: string, who: string[], more: More, by: string, standIn: boolean, reason: string, at: string, record?: string, ended?: string }
export type Step = { step: string, done?: string, says?: string }
export type EndYes = { account: string, standIn: boolean, at: string }
export type Mine = { id: number, heading: string, request: string, image: boolean, at: string, state: 'waits' | 'went on' | 'asked again' }
export type Place = { app: string, environment: string, version: string, image: string }
/** One thing that somebody can do here: what it says on the page and on the button, and what the passkey signs. */
export type Choice = { what: What, about: string, heading: string, button: string, why: string, now: string[], later: string[], more: More, refusal?: string }

const STEPS: Record<What, string[]> = { out: ['issue', 'pave', 'sign-in'], block: ['issue', 'pave'], agent: ['issue', 'pave'], 'not-me': ['issue', 'pave', 'sign-in', 'sign-in again'] }
const BACK: Record<What, string[]> = { out: ['pave again', 'sign-in again', 'issue again'], block: ['pave again', 'issue again'], agent: ['pave again', 'issue again'], 'not-me': ['issue again'] }
const OVER = 'It was over before this went out', LATE = 'It was over before the sign-in had done it', NO_LINE = 'It says so when their line stands in company-org again'
const ISSUES: Rights = { issues: 'write' }, DIGEST = /^sha256:[0-9a-f]{64}$/, NAME = /^[a-z0-9][a-z0-9-]{0,62}$/
const ELSE = 'not open yet, and nothing here keeps them out. Was their sign-in closed by hand? Are they away? Can a file of company-org not be read? Do too many changes wait for a yes? The log of the sign-in says which it is'
const now = (): string => new Date().toISOString(), HOUR = 3_600_000, isNumber = (who: string): boolean => /^\d+$/.test(who)
/** Nothing is wrong yet, and the next round looks again. */
class Waits extends Error {}
type Options = { keep: Keep, passkeys: Passkeys, github: GitHub, address: string, pave?: Pave, site?: string, log?: (line: string) => void }

export class Hurry {
  readonly #o: Options
  around!: Around                        // both are set once by the server, because they ask this one too
  desk!: Desk
  #busy: Promise<void> | undefined
  #papers = new Map<string, { text: string, ends: number, refused?: string }>()      // on their way to the sign-in, by whom they ask about
  #heard = { at: 0, tried: false }       // when the sign-in heard the list last since this service began, and did this round bring it?
  constructor(options: Options) {
    this.#o = options
    this.#db.exec(`
      CREATE TABLE IF NOT EXISTS hurry (n INTEGER PRIMARY KEY AUTOINCREMENT, what TEXT NOT NULL, about TEXT NOT NULL, more TEXT NOT NULL, by TEXT NOT NULL, stand_in INTEGER NOT NULL,
        reason TEXT NOT NULL, text TEXT NOT NULL, proof TEXT NOT NULL, at TEXT NOT NULL, record TEXT, ended TEXT) STRICT;
      CREATE TABLE IF NOT EXISTS hurry_steps (n INTEGER NOT NULL, step TEXT NOT NULL, done TEXT, says TEXT, tries INTEGER NOT NULL DEFAULT 0, next TEXT, PRIMARY KEY (n, step)) STRICT;
      CREATE TABLE IF NOT EXISTS hurry_ends (n INTEGER NOT NULL, account TEXT NOT NULL, stand_in INTEGER NOT NULL, text TEXT NOT NULL, proof TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (n, account)) STRICT;
      CREATE TABLE IF NOT EXISTS hurry_names (name TEXT NOT NULL, number INTEGER NOT NULL, since TEXT NOT NULL, PRIMARY KEY (name, since)) STRICT;
      CREATE TABLE IF NOT EXISTS hurry_words (number INTEGER PRIMARY KEY, word TEXT NOT NULL, first TEXT NOT NULL) STRICT;`)
  }
  get #db() { return this.#o.keep.db }

  // What stands here

  all(): Event[] { return (this.#db.prepare('SELECT * FROM hurry ORDER BY n DESC LIMIT 200').all() as any[]).map(event) }
  one(n: number): Event | undefined { const row = this.#db.prepare('SELECT * FROM hurry WHERE n = ?').get(n) as any; return row && event(row) }
  open(what?: What): Event[] { return (this.#db.prepare('SELECT * FROM hurry WHERE ended IS NULL ORDER BY n').all() as any[]).map(event).filter(e => !what || e.what === what) }
  steps(n: number): Step[] { return (this.#db.prepare('SELECT step, done, says FROM hurry_steps WHERE n = ? ORDER BY rowid').all(n) as any[]).map(s => ({ step: s.step, ...(s.done ? { done: s.done } : {}), ...(s.says ? { says: s.says } : {}) })) }
  /** Each by the name that the account has now, and once, whatever it was called when it said yes. */
  ends(n: number): EndYes[] {
    const all = (this.#db.prepare('SELECT account, stand_in, at FROM hurry_ends WHERE n = ? ORDER BY at').all(n) as any[]).map(y => ({ account: y.stand_in ? y.account : this.#nameNow(y.account, y.at), standIn: y.stand_in === 1, at: y.at }))
    return [...new Map(all.map(y => [y.account, y])).values()]
  }
  isOut = (account: string, company: Company): boolean => this.open('out').some(e => e.who.includes(this.#who(company, account)))
  /** It was over, and Security has put them out once more. */
  outAgain = (e: Event): boolean => this.open('out').some(o => o.n !== e.n && o.who.some(who => e.who.includes(who)))

  // Who is who, for good

  /** Which account had this name at that time? Undefined: none that we know, or it had taken another name by then. */
  #numberOf(name: string, at: string): number | undefined {
    return (this.#db.prepare(`SELECT number FROM hurry_names a WHERE name = ? AND since <= ? AND NOT EXISTS (SELECT 1 FROM hurry_names b WHERE b.since > a.since AND b.since <= ? AND (b.name = a.name) != (b.number = a.number)) ORDER BY since DESC LIMIT 1`).get(name, at, at) as any)?.number
  }
  #nameNow = (name: string, at: string): string => (this.#db.prepare('SELECT name FROM hurry_names WHERE number = ? ORDER BY since DESC LIMIT 1').get(this.#numberOf(name, at) ?? 0) as any)?.name ?? name
  /** Every name that they had, and from when until when it was theirs. */
  #names(who: string): { name: string, since: string, until: string }[] {
    return !isNumber(who) ? [{ name: who, since: '', until: '~' }] : this.#db.prepare(`SELECT name, since, until FROM (SELECT name, number, iif(lag(since) OVER one IS NULL, '', since) AS since, lead(since, 1, '~') OVER one AS until FROM hurry_names WINDOW one AS (PARTITION BY name ORDER BY since)) WHERE number = ? ORDER BY since`).all(Number(who)) as any[]
  }
  /** Who has which name. The word beside a second account is the name of their first one, and it means whoever had that name when somebody wrote it there. Had nobody it? Then it is the next one who gets it. */
  #remember({ accounts, numbers }: Pick<Company, 'accounts' | 'numbers'>, since: string): void {
    for (const [name, number] of numbers) if (this.#numberOf(name, since) !== number) this.#db.prepare('INSERT OR REPLACE INTO hurry_names VALUES (?, ?, ?)').run(name, number, since)
    for (const [name, word] of accounts) if (numbers.has(name)) this.#db.prepare('INSERT INTO hurry_words VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET word = excluded.word, first = excluded.first WHERE word != excluded.word OR first = word')
      .run(numbers.get(name)!, word === name ? '' : word, String(word === name ? numbers.get(name) : this.#numberOf(word, since) ?? word))
  }
  /** Once: the history of accounts.yaml says who had which name before this service wrote it down. Somebody can be out since then, and only by the name. */
  async #history(): Promise<void> {
    const { keep, github } = this.#o
    if (keep.fact('names read')) return
    const { json } = await github.get('company-org', `commits?path=accounts.yaml&sha=${keep.fact('believed company-org') ?? 'main'}&per_page=100`)
    this.#db.exec('DELETE FROM hurry_words')
    for (const { sha, commit } of json.toReversed()) this.#remember(accountsIn(await github.file('company-org', 'accounts.yaml', sha)), new Date(commit.committer.date).toISOString())
    keep.setFact('names read', now())
    if (this.open('out').length) this.around.decided()
  }
  /** What this name goes by for good: the number of the account, as our list says it now or said it last. Whoever never had one goes by the name. */
  #who = (company: Company, name: string): string => String(company.numbers.get(name) ?? (isInvented(company, name) ? name : this.#last(name)))
  #last = (name: string): string => String(this.#numberOf(name, now()) ?? name)

  /** The numbers of whoever is out come from our files. One that was missing joins them as soon as the files say it. So does each other account of the same person, also one whose line is gone today: it can come back under any name. */
  #grow(company: Company, e: Event): void {
    if ((e.more.accounts ? !e.more.accounts.length : e.standIn) || !this.#o.keep.fact('names read')) return                // an invented person has no account
    const who = new Set(e.who.map(one => isNumber(one) ? one : String(this.#numberOf(one, e.at) ?? company.numbers.get(one) ?? one)))
    const all = new Set([...who, ...(this.#numberOf(e.about, e.at) ? [] : [e.about])])      // not everybody has an account of this name: it can be only the word beside others
    const pairs = this.#db.prepare('SELECT CAST(number AS TEXT) AS one, first FROM hurry_words').all() as { one: string, first: string }[]
    for (let had = 0; e.what === 'out' && had < all.size;) { had = all.size; for (const { one, first } of pairs) if (all.has(one) || all.has(first)) all.add(one).add(first) }
    for (const one of all) if (isNumber(one)) who.add(one)
    if ([...who].join() === e.who.join()) return
    this.#more(e, { who: [...who] })
    if (e.what === 'out') this.#strip([...who], `${e.by} put them out`)
  }
  #more(e: Event, more: More): void { this.#db.prepare('UPDATE hurry SET more = ? WHERE n = ?').run(JSON.stringify({ ...e.more, who: e.who, ...more }), e.n) }

  /** Counts from this second on, for every question that this machine answers: whoever is out has no right and is asked for nothing, and a blocked image gets no permit. */
  decide = (company: Company, lists: Lists): void => {
    this.#remember(company, now())
    for (const e of [...this.open('out'), ...this.open('not-me')]) this.#grow(company, e)
    const all = new Set(this.open('out').flatMap(e => e.who)), accounts = [...company.accounts].filter(([account]) => all.has(this.#who(company, account)))
    const out = (name: string): boolean => all.has(this.#who(company, name)) || (!company.accounts.has(name) && accounts.some(([, person]) => person === name))
    company.owners = company.owners.filter(o => !out(o))
    for (const team of company.teams.values()) for (const m of team.members) { if (out(m.name)) m.away = true; if (m.playedBy && out(m.playedBy)) delete m.playedBy }
    for (const [account] of accounts) company.accounts.delete(account)
    lists.blocked.push(...this.open('block').map(e => e.about))
  }

  /** Those of them who have a line on main of company-org. */
  #lines = (e: Event, { company }: World): string[] => e.who.filter(who => [...company.numbers.values()].some(number => String(number) === who) || [...company.teams.values()].some(t => t.members.some(m => m.name === who)))
  /** Does their line stand there, so that the sign-in lets them in? A rehearsal never takes it out. */
  listed = (e: Event, world: World): boolean => e.standIn || this.#lines(e, world).length > 0
  recordOf = (n: number, step: string): string | undefined => /\bR-\d+\b/.exec(this.steps(n).find(s => s.step === step)?.says ?? '')?.[0]
  /** Pave brings the change that somebody of Security has touched their key for already. Then nobody is asked a second time. It has to be the run record that Pave named for it, and do nothing else. */
  covers(request: Request, company: Company): void {
    const { change, record } = request
    if (!change.byPave || !record || !['company-org', 'security-guardrails'].includes(change.repository)) return
    for (const e of this.all()) {
      const back = e.ended !== undefined && this.recordOf(e.n, 'pave again') === record
      if ((e.more.because && !back) || !(back || (!e.ended && e.record === record))) continue
      const fits = e.what === 'block' ? change.files.length === 1 && change.files[0]!.path === 'blocked.yaml' && onlyLine(change.files[0]!, e.about, back) && !(back && this.open('block').some(b => b.about === e.about))
        : e.what === 'out' && !back && change.files.length > 0 && change.files.every(f => onlyWithout(f, name => e.who.includes(this.#who(company, name)) || (name === e.about && !company.numbers.has(name))))
      if (!fits) continue
      if (e.what === 'out') change.asks = ['block']                  // stopping needs one from Security, also when they asked for it themselves
      const row = this.#db.prepare('SELECT * FROM hurry WHERE n = ?').get(e.n) as any, yeses = back ? this.#db.prepare('SELECT * FROM hurry_ends WHERE n = ?').all(e.n) as any[] : [{ account: e.by, stand_in: row.stand_in, proof: row.proof, text: row.text }]
      const had = this.#o.keep.answers(request.id, request.sheet.digest)
      for (const y of yeses) if (!had.some(a => a.account === y.account)) this.#o.keep.answered({ request: request.id, digest: request.sheet.digest, head: request.head, account: y.account, standIn: y.stand_in === 1, answer: 'yes', reason: `It was agreed in a hurry already: ${this.#o.address}/hurry/${e.n}` }, y.text, JSON.parse(y.proof))
      return
    }
  }

  /** Pave has not answered for three minutes. */
  silent = (): boolean => { const last = this.#o.keep.fact('records since'); return this.#o.pave !== undefined && Date.now() - Date.parse(last ?? '') > 240_000 }

  // What somebody can choose

  /** Everybody whom Security can put out, by team. Real accounts stand apart, so nobody takes the one for the other. Somebody else can have the name of whoever is out, so a real one who is out stands there with the number. */
  people({ company }: World): { team: string, names: { name: string, role: string, out: boolean, numbers?: string }[] }[] {
    const teams = [...company.teams.values()].map(t => ({ team: t.name, names: t.members.map(m => ({ name: m.name, role: m.role, out: this.isOut(m.name, company) })) }))
    const real = [...new Set(company.accounts.values())].filter(p => !teams.some(t => t.names.some(n => n.name === p))).map(name => ({ name, role: 'real account', out: false }))
    const out = this.open('out').filter(e => e.more.accounts?.length).map(e => ({ name: e.about, role: 'real account', out: true, numbers: numbered(e.who) }))
    return [...teams, ...(real.length + out.length ? [{ team: 'real accounts', names: [...real, ...out] }] : [])]
  }

  /** Each image that some place of ours names now. */
  async places(): Promise<Place[]> {
    const { json } = await this.#o.github.get('platform-deployments', 'git/trees/main?recursive=1', { missing: true }).catch(() => ({ json: undefined }))          // GitHub is silent: then somebody names the digest
    const paths = (json?.tree ?? []).map((f: any) => String(f.path)).filter((p: string) => /^apps\/[a-z0-9-]+\/[a-z]+\.yaml$/.test(p))
    const cells = await Promise.all(paths.map(async (p: string) => { try { return parse(await this.#o.github.file('platform-deployments', p, 'main') ?? '{}') } catch { return {} } }))
    const order = ['production', 'staging', 'development']
    return cells.filter(c => DIGEST.test(String(c?.image)) && NAME.test(String(c.app))).map(c => ({ app: String(c.app), environment: plain(c.environment, 20), version: plain(c.version, 40), image: String(c.image) }))
      .sort((a, b) => a.app < b.app ? -1 : a.app > b.app ? 1 : order.indexOf(a.environment) - order.indexOf(b.environment))
  }
  /** Undefined: GitHub is silent, and nobody can list them now. Pausing one by its name works all the same. */
  async agents(): Promise<string[] | undefined> {
    let json: any
    try { ({ json } = await this.#o.github.get('platform-agents', 'git/trees/main?recursive=1', { missing: true })) } catch { return undefined }
    return (json?.tree ?? []).map((f: any) => /^([a-z0-9-]+)\/agent\.yaml$/.exec(String(f.path))?.[1]).filter(Boolean)
  }

  /** One choice, as the page shows it and the key signs it. `refusal`: this person can't do it, and why. */
  async choice(what: What, about: string, me: string, standIn: boolean): Promise<Choice | undefined> {
    const world = await this.around.now(), { company } = world, security = isSecurity(company, me, standIn), ask = `Ask ${list(approvers(company, 'security').map(n => shortName(company, n)), 'or') || 'Security'}.`
    const had = this.open(what).some(e => e.about === about)
    if (what === 'out') {
      const rows = this.people(world).flatMap(t => t.names.map(n => ({ ...n, team: t.team }))).filter(n => n.name === about), row = rows.find(n => !n.out) ?? rows[0]
      if (!row) return undefined
      const real = row.role === 'real account' || company.accounts.has(about), name = real ? about : full(about)
      const own = [...company.accounts].filter(([, person]) => person === personOf(company, about)).map(([account]) => account).sort((a, b) => Number(b === about) - Number(a === about))
      const accounts = own.length || isInvented(company, about) ? own : [about], who = accounts.length ? accounts.map(account => this.#who(company, account)) : [about]
      const refusal = !security ? `No. Only Security puts somebody out. ${ask}` : same(company, about, me) ? 'No. You can\'t put yourself out. If somebody uses your name, take "That was not me".' : row.out ? `${name} is out already.` : standIn && accounts.length ? 'No. You are played in a rehearsal, so you can put out invented people only.' : undefined
      return {
        what, about, heading: `Put ${name} out`, button: `Put ${name} out`, why: `Why does ${name} have to go?`, more: { ...(row.team === 'real accounts' ? {} : { team: row.team }), who, accounts, name }, ...(refusal ? { refusal } : {}),
        now: ['This page lets them in no more, and their passkeys are gone.', 'Every yes of theirs that nobody has used yet is asked again.'],
        later: ['Their sign-in ends. A pass that they still hold ends by itself within five minutes.', standIn ? 'This is a rehearsal, so their line in company-org stays.' : 'Their line leaves company-org.'],
      }
    }
    if (what === 'block') {
      if (!DIGEST.test(about)) return undefined
      const at = (await this.places()).filter(p => p.image === about), app = at[0]?.app, version = at[0]?.version, name = app ? `${app} ${version}` : `the image ${about.slice(7, 19)}`
      const invented = app !== undefined && company.teams.get(company.apps.get(app)?.team ?? '')?.invented === true
      const refusal = !security ? `No. Only Security blocks an image. ${ask}` : had || world.lists.blocked.includes(about) ? `${name[0]!.toUpperCase()}${name.slice(1)} is blocked already.` : standIn && !invented ? 'No. You are played in a rehearsal, so you can block images of invented teams only.' : undefined
      return {
        what, about, heading: `Block ${name}`, button: `Block ${name}`, why: `Why must ${name} start nowhere?`, more: app ? { app, version: version! } : {}, ...(refusal ? { refusal } : {}),
        now: ['It gets no permit any more, and nobody can say yes to a release with it.'],
        later: [standIn ? 'This is a rehearsal, so the clusters do not hear of it.' : 'Within five minutes no cluster starts it.', ...(at.length ? [`What runs already goes on: ${list(at.map(p => p.environment), 'and')}. To stop it too, pause ${app}.`] : [])],
      }
    }
    if (what === 'agent') {
      const every = about === 'all', names = every ? await this.agents() : NAME.test(about) ? [about] : []
      // GitHub is silent: nobody can read the cards now, and stopping an agent can't wait for that.
      const cards = names && await Promise.all(names.map(name => this.#o.github.file('platform-agents', `${name}/agent.yaml`, 'main'))).then(all => all.filter(card => card !== undefined), () => undefined)
      if (cards && !cards.length) return undefined
      const read = (cards ?? []).map(card => { try { return parse(card) ?? {} } catch { return {} } }), each = (of: (card: any) => string[]): string[] => [...new Set(read.flatMap(card => { try { return of(card) } catch { return [] } }))]      // a card that can't be read stops nobody from stopping it
      const teams = each(card => Object.values<any>(card.levels ?? {}).flatMap(t => Object.keys(t ?? {}))).filter(t => company.teams.has(t)), leads = each(card => [String(card.lead)]).filter(name => known(company, name))
      return {
        what, about, heading: every ? 'Pause all agents' : `Pause the agent ${about}`, button: every ? 'Pause all agents' : `Pause ${about}`, why: every ? 'Why do all agents have to stop?' : `Why does ${about} have to stop?`, more: { teams, ...(leads.length ? { leads } : {}) },
        now: [...(cards ? [] : [every ? 'GitHub is silent, so the agents can\'t be listed now. Every one of them stops all the same.' : `GitHub is silent, so nobody can look now whether there is an agent called ${about}. If there is one, it stops.`]), had ? 'It is paused already. Your reason stands beside the first one, and both have to be read before it starts again.' : 'It is written down here, with your name and your reason.', `An issue calls ${every ? 'whoever answers for them' : 'whoever answers for it'}.`],
        later: [`As soon as Pave has heard it, ${every ? 'no agent takes another step, and what they work on ends' : 'it takes no other step, and what it works on ends'}.`, ...(standIn ? ['This is a rehearsal, and the agent stops all the same.'] : [])],
      }
    }
    return undefined
  }
  sheet = (choice: Choice, me: string, reason: string): Sheet => makeSheet(choice.heading, [{ label: 'Who or what', value: exactly(choice.about, choice.more) }, { label: 'Why', value: reason }, { label: 'Asked by', value: me }], [...choice.now, ...choice.later])

  // What happens

  /** One touch, and it counts. */
  async start(choice: Choice, by: string, standIn: boolean, reason: string, text: string, proof: object): Promise<Event> {
    const e = this.#write(choice.what, choice.about, choice.more, by, standIn, reason, text, proof)
    if (e.what === 'out') this.#strip(e.who, `${by} put them out`)
    this.#after()
    return e
  }

  /** Their passkeys and their yeses go, under each name that these accounts had. Whoever has such a name now keeps their own. */
  #strip(all: string[], why: string): void { for (const who of all) for (const { name, since, until } of this.#names(who)) { this.#o.keep.takeBack(name, why, since, until); this.#unsay(name, since, until); this.#o.passkeys.out(name, since, until) } }
  /** Ending something takes a yes too. One of theirs counts no more there either, for as long as it has not ended. */
  #unsay(account: string, since = '', until = '~'): void {
    for (const { n } of this.#db.prepare('DELETE FROM hurry_ends WHERE account = ? AND at >= ? AND at < ? AND n IN (SELECT n FROM hurry WHERE ended IS NULL) RETURNING n').all(account, since, until) as { n: number }[]) (this.#o.log ?? console.log)(`in a hurry, ${n}: the yes of ${account} to end it does not count any more`)
  }

  /** The last yeses with my name. */
  mine(me: string): Mine[] {
    return (this.#db.prepare("SELECT rowid AS id, * FROM answers WHERE account = ? AND answer = 'yes' ORDER BY at DESC, rowid DESC LIMIT 20").all(me) as any[]).map(a => ({
      id: a.id, heading: String(a.text).split('\n')[0]!, request: a.request, image: /^Image: /m.test(a.text), at: a.at, state: a.void ? 'asked again' : this.#used(a) ? 'went on' : 'waits',
    }))
  }
  #used = (a: { request: string, head: string }): boolean => { const [, repository, number] = /^(.+)\/(\d+)$/.exec(a.request) ?? []; return repository ? this.#o.keep.wasLetIn(repository, Number(number), a.head) !== undefined : this.#o.keep.fact(`answered ${a.request}`) === 'passes' }

  /** "That was not me." It needs no key, because the key may be in the wrong hand. `id`: the yes that was not mine. */
  async notMe(me: string, id?: number, heardBy: 'us' | 'Pave' = 'us', record?: string): Promise<Event> {
    // Their key says who they are when GitHub is silent and nobody knows our lists: this stops for nobody.
    const { standIn, who } = await this.around.now().then(({ company }) => ({ standIn: !company.accounts.has(me), who: this.#who(company, me) }), () => ({ standIn: this.#o.passkeys.keysOf(me, true).some(k => k.stand_in === 1), who: this.#last(me) }))
    const a = id === undefined ? undefined : this.#db.prepare("SELECT * FROM answers WHERE rowid = ? AND account = ? AND answer = 'yes'").get(id, me) as any
    if (id !== undefined && !a) throw new Refused('No yes with this number has your name.')
    const said = String(a?.text ?? ''), image = /^Image: .*?(sha256:[0-9a-f]{64})/m.exec(said)?.[1], named = record ?? /^Run record: (R-\d+)/m.exec(said)?.[1] ?? /^(R-\d+)$/.exec(a?.request ?? '')?.[1]
    const had = this.open('not-me').find(e => e.about === me && e.more.request === a?.request && e.more.record === named)
    if (had) return had
    const name = standIn ? full(me) : me, [, repository, number] = /^(.+)\/(\d+)$/.exec(a?.request ?? '') ?? []
    const no = (digest: string, head: string, text: string): void => this.#o.keep.answered({ request: a.request, digest, head, account: me, standIn: a.stand_in === 1, answer: 'no', reason: 'The yes with this name was not theirs' }, text, {})
    // All of our half, before anybody else is asked anything. When this machine stops in the middle, nothing of it stands, and whoever says it once more is heard.
    this.#o.passkeys.suspend(me)
    const e = this.#o.keep.together(() => {
      const e = this.#write('not-me', me, { who: [who], name, ...(a ? { request: a.request } : {}), ...(named ? { record: named } : {}), ...(image ? { image } : {}) }, me, standIn, a ? `The yes to "${said.split('\n')[0]}" was not theirs` : named ? `${named} was not theirs` : 'Somebody else may have their sign-in or their key', said, {})
      if (heardBy === 'Pave') for (const step of ['issue', 'pave']) this.#done(e.n, step, 'Pave has done it')          // they said it there, and Pave called Security already
      // What was let in and is not merged yet stops here. What is merged goes back through Pave.
      if (repository) this.#o.keep.stop(repository, Number(number), a.head)
      this.#o.keep.takeBack(me, 'they said: that was not me')
      this.#unsay(me)
      if (a) no(a.digest, a.head, said)
      if (image && !this.open('block').some(b => b.about === image)) {
        const app = /^App: ([a-z0-9-]+)/m.exec(said)?.[1], version = /^Version: .*?([^\s]+)$/m.exec(said)?.[1]
        const block = this.#write('block', image, { because: e.n, ...(app && version ? { app, version } : {}) }, me, standIn, `It came in with a yes that was not from ${name}`, said, {})
        this.#done(block.n, 'issue', `Security is called for both: number ${e.n}`)
      }
      return e
    })
    this.#after()
    // Their no counts for the request as it stands now too, when its text has changed since the yes.
    const now = !a ? undefined : repository ? (await this.desk.one(repository, Number(number)).catch(() => undefined))?.request : this.desk.open.get(a.request)?.request
    if (now && !digestsOf(now).includes(a.digest)) no(now.sheet.digest, now.head, now.sheet.text)
    if (repository) await this.desk.one(repository, Number(number)).then(seen => seen && this.desk.settle(seen)).catch(() => { /* the next round does it */ })
    return e
  }

  /** Who may end this? Undefined: they may, and theirs is one of the two. */
  mayEnd(e: Event, me: string, standIn: boolean, world: World): string | undefined {
    const company = e.standIn ? world.company : realCompany(world.company, world.real), had = this.ends(e.n), short = (names: string[]): string => list(names.map(n => shortName(world.company, n)), 'or')
    const guards = this.#guards(e, company), others = this.#others(e, company), mine = (names: string[]): boolean => names.some(n => same(company, n, me)) || isSecurity(world.company, me, standIn)
    if (e.ended) return 'This is over already.'
    if (e.what === 'not-me') return 'This ends when Security has confirmed a passkey of theirs again.'
    if (standIn && !e.standIn) return 'No. A real person did this, so real people end it.'
    if (e.what === 'out' && [...company.numbers.keys(), e.about].some(name => e.who.includes(this.#who(company, name)) && same(company, name, me))) return 'No. Somebody else lets you in again.'
    if (had.some(y => same(company, y.account, me))) return `Your yes is there. ${short((had.some(y => guards.some(g => same(company, g, y.account))) ? others : guards).filter(n => !same(company, n, me))) || 'Somebody else'} has to say it too.`
    if (!mine(others)) return `No. Two people end this: ${short(others)}.`
    if (had.length && !mine(guards) && !had.some(y => guards.some(g => same(company, g, y.account)))) return `No. One of the two has to be ${short(guards)}.`
    return undefined
  }
  /** One of the two is one of these: Security, or for an agent also a team that uses it. */
  #guards = (e: Event, c: Company): string[] => [...approvers(c, 'security'), ...(e.more.teams ?? []).flatMap(t => readers(c, t))]
  #others = (e: Event, c: Company): string[] => [...new Set([...this.#guards(e, c), ...approvers(c, 'platform'), ...(e.more.team ? approvers(c, e.more.team, [e.about]) : [])])]
  /** Two different people, or one touch while there is only one real person. */
  enough = (e: Event, world: World): boolean => { const had = this.ends(e.n), people = new Set(had.map(y => personOf(world.company, y.account))); return people.size > 1 || (people.size === 1 && !had[0]!.standIn && world.alone) }

  endSheet = (e: Event, me: string): Sheet => makeSheet(ENDS[e.what as 'out'](e), [{ label: 'Number', value: String(e.n) }, { label: 'Who or what', value: exactly(e.about, { ...e.more, who: e.who }) }, { label: 'Asked by', value: me }], [])
  async end(e: Event, me: string, standIn: boolean, text: string, proof: object): Promise<boolean> {
    this.#db.prepare('INSERT OR IGNORE INTO hurry_ends VALUES (?, ?, ?, ?, ?, ?)').run(e.n, me, standIn ? 1 : 0, text, JSON.stringify(proof), now())
    if (!this.enough(e, await this.around.now())) return false
    this.#over(e)
    return true
  }
  #over(e: Event): void {
    this.#db.prepare('UPDATE hurry SET ended = ? WHERE n = ?').run(now(), e.n)
    for (const step of BACK[e.what]) this.#db.prepare('INSERT OR IGNORE INTO hurry_steps (n, step) VALUES (?, ?)').run(e.n, step)
    this.#db.prepare("UPDATE hurry_steps SET next = NULL WHERE n = ? AND done IS NULL AND step IN ('pave', 'sign-in')").run(e.n)      // the way back begins when these two are settled
    this.#after()
  }

  #write(what: What, about: string, more: More, by: string, standIn: boolean, reason: string, text: string, proof: object): Event {
    const n = Number(this.#db.prepare('INSERT INTO hurry (what, about, more, by, stand_in, reason, text, proof, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(what, about, JSON.stringify(more), by, standIn ? 1 : 0, reason, text, JSON.stringify(proof), now()).lastInsertRowid)
    for (const step of STEPS[what]) this.#db.prepare('INSERT INTO hurry_steps (n, step) VALUES (?, ?)').run(n, step)
    ;(this.#o.log ?? console.log)(`in a hurry, ${n}: ${by} ${what} ${about}`)
    return this.one(n)!
  }
  #after() { this.around.decided(); void this.round() }

  // What others have to do

  /** Brings each open step on its way, until somebody has taken it. It never throws. */
  round(): Promise<void> { return this.#busy ??= this.#round().catch(error => (this.#o.log ?? console.log)(`in a hurry: ${error.message}`)).finally(() => { this.#busy = undefined }) }
  async #round(): Promise<void> {
    this.#heard.tried = false
    await this.#history().catch(() => { /* GitHub is silent, and the next round asks again */ })
    await this.#fromPave()
    for (const e of this.open('not-me')) if (this.#o.passkeys.keysOf(e.about).length) this.#over(e)          // Security has confirmed a key of theirs again
    const due = (): { n: number, step: string, tries: number, next: string | null }[] => {
      // Did the sign-in never hear of an account of theirs? That is so when it joined them later, and on the day when this list begins.
      for (const e of this.open('out')) if (!this.#has(e.who) && this.#db.prepare("UPDATE hurry_steps SET done = NULL, says = NULL, next = NULL WHERE n = ? AND step = 'sign-in' AND done IS NOT NULL").run(e.n).changes) this.#more(e, { since: now() })
      return this.#db.prepare('SELECT n, step, tries, next FROM hurry_steps WHERE done IS NULL AND (next IS NULL OR next <= ?) ORDER BY n, rowid').all(now()) as any[]
    }
    // What came in while this ran is new, so it goes out in the same round. What failed waits a little longer each time, five minutes at most.
    for (let all = due(); all.length; all = due().filter(s => s.next === null)) for (const { n, step, tries } of all) {
      try { this.#done(n, step, await this.#step(this.one(n)!, step)) }
      catch (error) {
        const waits = error instanceof Waits, pause = waits ? 10_000 : Math.min(300_000, 10_000 * 2 ** tries)      // somebody waits at this door, so each round looks after it
        this.#db.prepare('UPDATE hurry_steps SET says = ?, tries = ?, next = ? WHERE n = ? AND step = ?').run(plain((error as Error).message, 200), waits ? tries : tries + 1, new Date(Date.now() + pause).toISOString(), n, step)
      }
    }
    // The sign-in hears the list once more each hour, and when this service begins. So it has it again after it lost its own.
    if (this.#o.pave && !this.#heard.tried && (this.#moved() || Date.now() - this.#heard.at > HOUR)) await this.#tell().catch(() => { /* the next round brings it */ })
  }
  #done(n: number, step: string, says: string) { this.#db.prepare('UPDATE hurry_steps SET done = ?, says = ? WHERE n = ? AND step = ?').run(now(), says, n, step) }

  /** Somebody said "that was not me" to Pave. Pave did its half, and this is ours: their yeses and their key. */
  async #fromPave(): Promise<void> {
    for (const { body } of this.#db.prepare(`SELECT body FROM records WHERE body LIKE '%"notMe":[{%'`).all() as { body: string }[]) {
      const said = JSON.parse(body)
      for (const { person } of said.notMe ?? []) {
        const fact = `not me ${said.record} ${person}`
        if (!NAME.test(String(person)) || this.#o.keep.fact(fact)) continue
        const yeses = this.#db.prepare("SELECT rowid AS id, text FROM answers WHERE account = ? AND answer = 'yes' AND text LIKE ? ORDER BY rowid DESC").all(person, `%Run record: ${said.record}%`) as { id: number, text: string }[]
        const a = yeses.find(one => one.text.split('\n').includes(`Run record: ${said.record}`))       // R-1077 begins like R-107
        // It counts as heard when it is done, and never before. What fails here comes again in the next round, and holds up nothing else.
        try { await this.notMe(String(person), a?.id, 'Pave', said.record); this.#o.keep.setFact(fact, now()) }
        catch (error) { (this.#o.log ?? console.log)(`${said.record}: ${person} says it was not them, and our half is not done yet: ${(error as Error).message}`) }
      }
    }
  }

  async #step(e: Event, step: string): Promise<string> {
    const { pave, github } = this.#o, again = step.endsWith(' again')
    // Over before it went out: then nothing goes out, and nothing has to come back.
    if (e.ended && e.what !== 'not-me' && !again) return step === 'sign-in' ? LATE : OVER
    if (again && this.steps(e.n).find(s => s.step === step.slice(0, -6))?.says === OVER) return 'Nothing had gone out'
    if (step.startsWith('issue')) {
      const { company } = await this.around.now()
      if (again && !this.listed(e, await this.around.now()) && e.what === 'out') throw new Waits(NO_LINE)
      if (again) return this.#tellEnd(e)
      const { repository, title, body, assignees } = this.issue(e, company)
      const all = await github.all(repository, 'issues?state=all&labels=alarm', { rights: ISSUES }), same = all.find(i => isRobot(i.user, 'approval') && String(i.body).includes(`<!-- in a hurry ${e.n} ${e.at} -->`))
      const { number } = same ?? await github.issue(repository, { title, body, labels: ['alarm'], assignees }, ISSUES)
      return `https://github.com/pavedroads/${repository}/issues/${number}`
    }
    if (!pave) throw new Error('Pave is not there')
    if (step.startsWith('sign-in')) return this.#signIn(e, again)
    // The block that came with "that was not me" needs no order of its own: Pave brings its line together with that one.
    const first = e.what === 'block' && !again && e.more.because ? this.one(e.more.because) : undefined
    if (first?.more.record) {
      if (!this.steps(first.n).find(s => s.step === 'pave')?.done) throw new Error('It waits for the order that goes to Pave first')
      return `Pave brings the line together with ${first.more.record}`
    }
    const { app, version, image, record = again ? e.record : undefined } = e.more
    const said = await this.#send(await pave.hurry({ order: again ? `${e.what} again` : e.what, about: e.about, by: e.by, reason: e.reason, n: e.n, at: e.at, ...(e.standIn ? { rehearsal: true } : {}), app, version, image, record, ...(again ? { people: this.ends(e.n).map(y => y.account) } : {}) }))
    if (!/^R-\d+$/.test(String(said.record))) throw new Error('Pave does not know this order yet')          // it took a paper, and that alone does nothing
    if (!again) this.#db.prepare('UPDATE hurry SET record = ? WHERE n = ?').run(String(said.record), e.n)
    return [`Pave has written it down as ${said.record}`, said.back ? `every call goes back to the version before: ${said.back}` : ''].filter(Boolean).join(', ')
  }

  async #send(paper: string): Promise<any> {
    const answer = await this.#o.pave!.call('POST', '/v1/approval/orders', { paper }).catch(() => undefined)
    if (!answer?.ok) throw new Error(!answer || answer.status >= 500 ? 'Pave does not answer' : `Pave answers ${answer.status}`)
    return answer.json()
  }

  // The list for the sign-in

  /** Who is out now, and since when, and who said so. "That was not me" ends every sign-in too, so whoever said it stands here until the sign-in has done that. */
  list(): Record<string, string> {
    const all = this.#db.prepare("SELECT * FROM hurry h WHERE (what = 'out' AND ended IS NULL) OR (what = 'not-me' AND EXISTS (SELECT 1 FROM hurry_steps s WHERE s.n = h.n AND s.step = 'sign-in' AND s.done IS NULL))").all().map(event)
    return Object.fromEntries(all.flatMap(e => e.who.map(who => [who, `${e.at} by ${e.by}`])).sort())
  }
  /** The last list that went out. `shut`: who of them is shut out, as the sign-in said itself, and `at`: since when. `heard`: it said so of all of them. */
  #sent = (): Pick<OutList, 'serial' | 'out'> & { shut: string[], at?: string, heard?: boolean } => JSON.parse(this.#o.keep.fact('list') ?? '{"serial":0,"shut":[]}')
  #has = (who: string[]): boolean => { const { shut } = this.#sent(); return who.every(one => shut.includes(one)) }
  #moved = (): boolean => { const { out, heard } = this.#sent(); return !heard || JSON.stringify(out) !== JSON.stringify(this.list()) }

  /** Brings the whole list to the sign-in. Pave carries the paper, and says how it went. The same paper goes to Pave each time, and a new one when its time is over.
   *  When everybody on it is shut out, this ends, and says since when these other ones can sign in: nothing means not yet. Until then it throws how far it is. */
  async #tell(still = '', since = now(), asks: string[] = []): Promise<string | undefined> {
    const { keep, pave } = this.#o, out = this.list(), key = asks.join()
    let list = this.#sent(), paper = this.#papers.get(key), silent = 'the sign-in does not answer'
    // Only a change gets a new number. Does this service come back from an older copy of its memory? Then the sign-in knows a newer list, and lets nobody in because of the old one.
    if (JSON.stringify(list.out) !== JSON.stringify(out)) {
      list = { serial: list.serial + 1, out, shut: list.shut.filter(who => Object.hasOwn(out, who)), at: list.at }      // whoever is off it can come in as soon as it has gone out, whatever we hear
      keep.setFact('list', JSON.stringify(list)); this.#papers.clear(); paper = undefined
    }
    if (!paper || paper.ends <= Date.now()) this.#papers.set(key, paper = { text: await pave!.order({ serial: list.serial, out, ...(asks.length ? { asks } : {}), order: this.#has(Object.keys(out)) ? 'in' : 'out' }), ends: Date.now() + ORDER * 1000 })
    this.#heard.tried = true
    if (!paper.refused) {
      const { state, at } = await this.#send(paper.text).catch((error: Error) => { silent = error.message; return {} }), when = Number.isNaN(Date.parse(at)) ? now() : new Date(at).toISOString()
      if (state === 'done' || (state === 'nobody' && asks.length)) {
        this.#papers.delete(key); this.#heard.at = Date.now()
        if (!list.heard) keep.setFact('list', JSON.stringify({ ...list, shut: Object.keys(out), at: when, heard: true }))
        return state === 'done' ? when : undefined
      }
      if (state === 'refused') Object.assign(paper, { refused: when, ends: Date.now() + 60_000 })
    }
    throw new Waits(`${still}. ${paper.refused ? `The sign-in refused the list at ${time(paper.refused)}, and its log says why. A new one follows` : Date.now() - Date.parse(since) > 60_000 ? `The order waits since ${time(since)}, because ${silent}` : `The order is on its way since ${time(since)}`}`)
  }

  /** The two steps at the sign-in: it has shut them out, and later it has let them in. */
  async #signIn(e: Event, again: boolean): Promise<string> {
    if (!again) {
      if (!this.#has(e.who)) await this.#tell('still open', e.more.since ?? e.at)
      const at = time(this.#sent().at)
      return e.what === 'not-me' ? `every sign-in of theirs ended at ${at}` : `closed since ${at}. A pass that they still hold ends by itself within five minutes`
    }
    const first = this.steps(e.n).find(s => s.step === 'sign-in'), out = this.list(), free = e.who.filter(who => !Object.hasOwn(out, who))
    if (e.what === 'not-me' && !first?.done) throw new Waits('It follows when every sign-in of theirs has ended')
    if (!free.length) return 'it stays closed, because Security has put them out once more'
    const lines = this.#lines(e, await this.around.now()), asks = free.filter(who => lines.includes(who)), at = asks.length || this.#moved() ? await this.#tell('still closed', e.what === 'not-me' ? first!.done! : e.ended!, asks) : undefined
    if (!asks.length) throw new Waits('Security keeps them out no more. It opens with their line in company-org')
    if (!at) throw new Error(ELSE)
    return e.what === 'not-me' ? `they can sign in anew since ${time(at)}` : `open since ${time(at)}`
  }

  /** In public it says only that something happened, and where to look. Names and reasons stand behind our sign-in. */
  /** The issue that called somebody says why it is over, and closes. "That was not me" and the image that it blocked share one, and it closes with the second of the two. */
  async #tellEnd(e: Event): Promise<string> {
    const { github, address } = this.#o, first = this.steps(e.n).find(s => s.step === 'issue'), found = (says?: string): RegExpExecArray | null => /pavedroads\/([\w.-]+)\/issues\/(\d+)$/.exec(says ?? '')
    if (first && !first.done) throw new Error('The first call has not gone out yet')
    const where = found(first?.says) ?? (e.more.because ? found(this.steps(e.more.because).find(s => s.step === 'issue')?.says) : null)
    if (!where) return 'Nobody was called'
    const how = e.what === 'not-me' ? 'Security has confirmed a passkey of theirs again.' : this.ends(e.n).length > 1 ? 'Two people agreed.' : 'One person agreed, because there is no second real one yet.'
    const waits = this.open().find(o => e.what === 'not-me' ? o.what === 'block' && o.more.because === e.n : o.what === 'not-me' && o.n === e.more.because), [, repository, number] = where as unknown as [string, string, string]
    const left = !waits ? '' : waits.what === 'block' ? ` One thing is left: the image that came in with that yes stays blocked until two people take the block away. ${address}/hurry/${waits.n}` : ' One thing is left: their passkeys count for nothing until Security has confirmed one.'
    await github.send('POST', repository, `issues/${number}/comments`, { body: `${e.what === 'block' && e.more.because ? 'The block of the image' : 'This'} is over since ${new Date().toISOString().slice(11, 16)} UTC. ${how}${left}` }, ISSUES)
    if (!waits) await github.send('PATCH', repository, `issues/${number}`, { state: 'closed', state_reason: 'completed' }, ISSUES)
    return waits ? 'The issue says so, and stays open for what is left' : 'The issue says so, and is closed'
  }

  issue(e: Event, company: Company): { repository: string, title: string, body: string, assignees: string[] } {
    const { address, site = 'https://pavedroads.dev' } = this.#o, security = (company.teams.get('security')?.members ?? []).filter(m => !m.away && m.role === 'security').map(m => m.name)
    const blocked = e.what === 'block' ? company.apps.get(e.more.app ?? '') : undefined, team = e.what === 'block' ? blocked?.team : e.more.team, lead = company.teams.get(team ?? '')?.lead, leads = (e.more.leads ?? []).filter(name => ![...company.teams.values()].some(t => t.members.some(m => m.name === name && m.away)))
    // Whoever answers for an agent is called for it, and Security beside them.
    const tell = e.what === 'agent' && leads.length ? [...new Set([...leads, ...security])] : e.what === 'not-me' || !lead ? [...security, ...company.owners] : [lead]
    // A rehearsal calls no real person at night.
    const real = e.standIn ? [] : [...new Set(tell.flatMap(p => [...company.accounts].filter(([, person]) => person === p).map(([account]) => account)))], named = tell.filter(p => !company.accounts.has(p)).map(full)
    const { app, version } = e.more, all = e.about === 'all', ends = 'When all is well again, two people'
    // What happened, and what whoever is called does now. Why, and to whom, stands behind our sign-in only.
    const [title, says, now, page] = ({
      out: ['Somebody was put out', `Security put somebody${e.more.team ? ' of your team' : ''} out, in a hurry. Their sign-in closes, and their yeses are asked again.`, `Talk to them, by voice. See which work of theirs waits, and who takes it over. ${ends} let them in, on the same page.`, 'do/my-key-is-gone'],
      block: ['An image was blocked', app ? `Security blocked the image of ${quiet(`${app} ${version}`)}, in a hurry. It starts nowhere any more. What runs goes on until it has to start again.` : 'Security blocked an image, in a hurry. No app of ours names it now.', `${app ? 'Bring out a version with another image, or go back to one. ' : ''}${ends} take the block away, on the same page.`, app ? 'do/go-back-a-version' : 'rules/sec-01'],
      agent: [all ? 'All agents were paused' : `The agent ${e.about} was paused`, all ? 'One person paused every agent, in a hurry. None of them takes another step, and what they were doing has ended.' : 'One person paused it, in a hurry. It takes no other step, and what it was doing has ended.', `Read why, and talk to whoever did it. ${ends} let ${all ? 'them' : 'it'} go on, on the same page.`, 'understand/agents'],
      'not-me': ['Alarm: something for Security', 'Somebody says that a yes with their name was not theirs. Please look at once.', 'Call them, by voice. Read what came in with that yes. When you know that it is them again, confirm a passkey of theirs. That ends this.', 'do/that-was-not-me'],
    } as const)[e.what]
    return {
      repository: { out: 'company-org', block: blocked?.repository ?? 'security-guardrails', agent: 'platform-agents', 'not-me': 'security-guardrails' }[e.what], title: `${title}${e.standIn ? ' (rehearsal)' : ''}`, assignees: real,
      body: `${says} Who and why is told behind our sign-in only: ${address}/hurry/${e.n}\n\n**What to do now:** ${now} More: ${site}/${page}/\n\nFor: ${inPublic([...named, ...real.map(a => `@${a}`)], tell.filter(p => isInvented(company, p)).map(full), n => list(n, 'and')) || 'Security'}. It closes by itself when it is over.\n\n<!-- in a hurry ${e.n} ${e.at} -->`,
    }
  }
}

export const ENDS: Record<'out' | 'block' | 'agent', (e: Event) => string> = { out: e => `Let ${e.more.name ?? e.about} in again`, block: e => `Take the block from ${e.more.app ? `${e.more.app} ${e.more.version}` : `the image ${e.about.slice(7, 19)}`}`, agent: e => e.about === 'all' ? 'Start all agents again' : `Start the agent ${e.about} again` }
/** The name is of that day. The number says for good who it is. */
export const exactly = (about: string, more: More): string => more.accounts?.length ? `${about}, ${numbered(more.who!)}` : about
const numbered = (who: string[]): string => who.some(isNumber) ? `number ${list(who.filter(isNumber), 'and')} on GitHub` : 'no number on GitHub yet'
/** Older ones have no `who`. Then their numbers of that day count, and the names where there was none. */
const event = (row: any): Event => { const more: any = JSON.parse(row.more); return ({ n: row.n, what: row.what, about: row.about, who: more.who ?? (more.accounts?.length ? more.accounts.map((account: string, i: number) => String(more.numbers?.[i] || account)) : [row.about]), more, by: row.by, standIn: row.stand_in === 1, reason: row.reason, at: row.at, ...(row.record ? { record: row.record } : {}), ...(row.ended ? { ended: row.ended } : {}) }) }

/** One line more, or one line less, and it is about this image. */
function onlyLine(file: { before?: string, after?: string }, image: string, gone: boolean): boolean {
  const lines = (text?: string): string[] => (text ?? '').split('\n').filter(l => l.trim() && !l.startsWith('#') && l.trim() !== '[]'), [less, more] = gone ? [file.after, file.before] : [file.before, file.after]
  const had = lines(less), added = lines(more).filter(l => !had.includes(l))
  return added.length === 1 && lines(more).length === had.length + 1 && new RegExp(`^- ${image}( #.*)?$`).test(added[0]!)
}
/** The file is the same but for lines of theirs: in a team, in accounts.yaml, and where they play somebody. `theirs`: does this name belong to their number now? */
function onlyWithout({ path, before, after }: { path: string, before?: string, after?: string }, theirs: (name: string) => boolean): boolean {
  if (!/^(teams\/[a-z0-9-]+|accounts)\.yaml$/.test(path) || before === undefined || after === undefined) return false
  const accounts = path === 'accounts.yaml', all = parse(before), next = parse(after), lines = (accounts ? all : all?.members) ?? {}, left = (accounts ? next : next?.members) ?? {}
  const without = (line: any): any => { if (!line?.playedBy || !theirs(String(line.playedBy).toLowerCase())) return line; const { playedBy, ...rest } = line; return Object.keys(rest).length === 1 && rest.role ? rest.role : rest }
  const mine = Object.fromEntries(Object.entries<any>(lines).filter(([name]) => Object.hasOwn(left, name) || !theirs(name.toLowerCase())).map(([name, line]) => [name, JSON.stringify(left[name]) === JSON.stringify(line) ? line : without(line)]))
  return JSON.stringify(accounts ? mine : { ...all, members: mine }) === JSON.stringify(accounts ? left : next)
}
