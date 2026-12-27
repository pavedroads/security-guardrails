// A bad hour: somebody said yes in my name, somebody has to go now, an image must start nowhere, an agent has to stop.
// One person stops it, alone and at once. What this machine decides itself counts from the same second on, also while Pave is silent.
// The rest is brought to Pave until Pave has taken it. Letting it go on again needs two.
import { isRobot } from '@pavedroads/company-specs/words'
import { parse } from 'yaml'
import { ORDER, type Pave } from './calls.ts'
import { type Company, isInvented, isSecurity, known, personOf, realCompany, same, shortName } from './company.ts'
import { type Desk, quiet } from './desk.ts'
import type { GitHub, Rights } from './github.ts'
import { approvers, readers } from './judge.ts'
import type { Keep } from './keep.ts'
import { type Passkeys, Refused } from './passkeys.ts'
import { digestsOf, type Lists, type Request } from './requests.ts'
import { makeSheet, plain, type Sheet } from './sheet.ts'
import { full, inPublic, list } from './words.ts'
import type { Around, World } from './world.ts'

export type What = 'out' | 'block' | 'agent' | 'not-me'
/** Whatever we know about it beside its name. `accounts`: of the person who is out, and `numbers`: what GitHub calls these accounts for good, whatever name they take. `record`, `request`: the yes that was not theirs. `because`: the "not me" that blocked this image. */
export type More = { accounts?: string[], numbers?: number[], team?: string, app?: string, version?: string, request?: string, record?: string, because?: number, image?: string, teams?: string[], leads?: string[], name?: string }
export type Event = { n: number, what: What, about: string, more: More, by: string, standIn: boolean, reason: string, at: string, record?: string, ended?: string }
export type Step = { step: string, done?: string, says?: string }
/** One order for the sign-in, for one of their accounts. `since`: when it was given. `ends`: when this paper is over. `went`: what the sign-in said, and `at`, since when. `taken`: Pave has it and can't say more. */
export type Order = { step: string, account: string, order: 'out' | 'in', paper: string, since: string, ends: string, went?: 'done' | 'nobody' | 'refused' | 'taken' | 'out again', at?: string }
export type EndYes = { account: string, standIn: boolean, at: string }
export type Mine = { id: number, heading: string, request: string, image: boolean, at: string, state: 'waits' | 'went on' | 'asked again' }
export type Place = { app: string, environment: string, version: string, image: string }
/** One thing that somebody can do here: what it says on the page and on the button, and what the passkey signs. */
export type Choice = { what: What, about: string, heading: string, button: string, why: string, now: string[], later: string[], more: More, refusal?: string }

/** The accounts of whoever this order put out, by the names in our list now. A new name on GitHub makes nobody somebody else: the number stays. */
const theirs = (company: Company, { about, more }: Pick<Event, 'about' | 'more'>): string[] => [...company.accounts].filter(([account, person]) => person === about || more.numbers?.includes(company.numbers.get(account)!)).map(([account]) => account)
const STEPS: Record<What, string[]> = { out: ['issue', 'pave', 'sign-in'], block: ['issue', 'pave'], agent: ['issue', 'pave'], 'not-me': ['issue', 'pave', 'sign-in'] }
const BACK: Record<What, string[]> = { out: ['pave again', 'sign-in again', 'issue again'], block: ['pave again', 'issue again'], agent: ['pave again', 'issue again'], 'not-me': ['issue again'] }
const OVER = 'It was over before this went out', LATE = 'It was over before the sign-in had done it', NO_LINE = 'It says so when their line stands in company-org again'
const ISSUES: Rights = { issues: 'write' }, DIGEST = /^sha256:[0-9a-f]{64}$/, NAME = /^[a-z0-9][a-z0-9-]{0,62}$/
type Options = { keep: Keep, passkeys: Passkeys, github: GitHub, address: string, pave?: Pave, site?: string, log?: (line: string) => void }

export class Hurry {
  readonly #o: Options
  around!: Around                        // both are set once by the server, because they ask this one too
  desk!: Desk
  #busy: Promise<void> | undefined
  constructor(options: Options) {
    this.#o = options
    this.#db.exec(`
      CREATE TABLE IF NOT EXISTS hurry (n INTEGER PRIMARY KEY AUTOINCREMENT, what TEXT NOT NULL, about TEXT NOT NULL, more TEXT NOT NULL, by TEXT NOT NULL, stand_in INTEGER NOT NULL,
        reason TEXT NOT NULL, text TEXT NOT NULL, proof TEXT NOT NULL, at TEXT NOT NULL, record TEXT, ended TEXT) STRICT;
      CREATE TABLE IF NOT EXISTS hurry_steps (n INTEGER NOT NULL, step TEXT NOT NULL, done TEXT, says TEXT, tries INTEGER NOT NULL DEFAULT 0, next TEXT, PRIMARY KEY (n, step)) STRICT;
      CREATE TABLE IF NOT EXISTS hurry_ends (n INTEGER NOT NULL, account TEXT NOT NULL, stand_in INTEGER NOT NULL, text TEXT NOT NULL, proof TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (n, account)) STRICT;
      CREATE TABLE IF NOT EXISTS hurry_orders (n INTEGER NOT NULL, step TEXT NOT NULL, account TEXT NOT NULL, what TEXT NOT NULL, paper TEXT NOT NULL, since TEXT NOT NULL, ends TEXT NOT NULL, went TEXT, at TEXT, PRIMARY KEY (n, step, account, what)) STRICT;`)
  }
  get #db() { return this.#o.keep.db }

  // What stands here

  all(): Event[] { return (this.#db.prepare('SELECT * FROM hurry ORDER BY n DESC LIMIT 200').all() as any[]).map(event) }
  one(n: number): Event | undefined { const row = this.#db.prepare('SELECT * FROM hurry WHERE n = ?').get(n) as any; return row && event(row) }
  open(what?: What): Event[] { return (this.#db.prepare('SELECT * FROM hurry WHERE ended IS NULL ORDER BY n').all() as any[]).map(event).filter(e => !what || e.what === what) }
  steps(n: number): Step[] { return (this.#db.prepare('SELECT step, done, says FROM hurry_steps WHERE n = ? ORDER BY rowid').all(n) as any[]).map(s => ({ step: s.step, ...(s.done ? { done: s.done } : {}), ...(s.says ? { says: s.says } : {}) })) }
  ends(n: number): EndYes[] { return (this.#db.prepare('SELECT account, stand_in, at FROM hurry_ends WHERE n = ? ORDER BY at').all(n) as any[]).map(y => ({ account: y.account, standIn: y.stand_in === 1, at: y.at })) }
  orders(n: number): Order[] { return (this.#db.prepare('SELECT * FROM hurry_orders WHERE n = ? ORDER BY rowid').all(n) as any[]).map(o => ({ step: o.step, account: o.account, order: o.what, paper: o.paper, since: o.since, ends: o.ends, ...(o.went ? { went: o.went, at: o.at } : {}) })) }
  /** Is this account out? Its number says so too, when it has another name by now. */
  isOut(account: string, number?: number): boolean { return this.open('out').some(e => e.about === account || e.more.accounts?.includes(account) || (number !== undefined && e.more.numbers?.includes(number))) }

  /** Counts from this second on, for every question that this machine answers: whoever is out has no right and is asked for nothing, and a blocked image gets no permit. */
  decide = (company: Company, lists: Lists): void => {
    for (const e of this.open('out')) {
      const accounts = theirs(company, e), names = new Set([e.about, ...accounts.map(account => personOf(company, account))])
      for (const team of company.teams.values()) for (const m of team.members) { if (names.has(m.name)) m.away = true; if (m.playedBy && names.has(personOf(company, m.playedBy))) delete m.playedBy }
      for (const account of accounts) company.accounts.delete(account)
      company.owners = company.owners.filter(o => !names.has(o))
    }
    lists.blocked.push(...this.open('block').map(e => e.about))
  }

  /** Does their line stand on main of company-org, so that the sign-in lets them in? A rehearsal never takes it out. */
  listed = (e: Event, { company }: World): boolean => e.standIn || theirs(company, e).length > 0 || [...company.teams.values()].some(t => t.members.some(m => m.name === e.about))
  recordOf = (n: number, step: string): string | undefined => /\bR-\d+\b/.exec(this.steps(n).find(s => s.step === step)?.says ?? '')?.[0]
  /** Pave brings the change that somebody of Security has touched their key for already. Then nobody is asked a second time. It has to be the run record that Pave named for it, and do nothing else. */
  covers(request: Request): void {
    const { change, record } = request
    if (!change.byPave || !record || !['company-org', 'security-guardrails'].includes(change.repository)) return
    for (const e of this.all()) {
      const back = e.ended !== undefined && this.recordOf(e.n, 'pave again') === record
      if ((e.more.because && !back) || !(back || (!e.ended && e.record === record))) continue
      const fits = e.what === 'block' ? change.files.length === 1 && change.files[0]!.path === 'blocked.yaml' && onlyLine(change.files[0]!, e.about, back) && !(back && this.open('block').some(b => b.about === e.about))
        : e.what === 'out' && !back && change.files.length > 0 && change.files.every(f => onlyWithout(f, e.about, e.more.accounts ?? []))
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

  /** Everybody whom Security can put out, by team. Real accounts stand apart, so nobody takes the one for the other. */
  people({ company }: World): { team: string, names: { name: string, role: string, out: boolean }[] }[] {
    const out = new Set(this.open('out').map(e => e.about)), teams = [...company.teams.values()].map(t => ({ team: t.name, names: t.members.map(m => ({ name: m.name, role: m.role, out: out.has(m.name) })) }))
    const real = [...new Set([...company.accounts.values(), ...this.open('out').filter(e => e.more.accounts?.length).map(e => e.about)])].filter(p => !teams.some(t => t.names.some(n => n.name === p)))
    return [...teams, ...(real.length ? [{ team: 'real accounts', names: real.map(name => ({ name, role: 'real account', out: out.has(name) })) }] : [])]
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
      const row = this.people(world).flatMap(t => t.names.map(n => ({ ...n, team: t.team }))).find(n => n.name === about)
      if (!row) return undefined
      const real = row.role === 'real account' || company.accounts.has(about), accounts = [...company.accounts].filter(([, person]) => person === about).map(([account]) => account), name = real ? about : full(about)
      const refusal = !security ? `No. Only Security puts somebody out. ${ask}` : same(company, about, me) ? 'No. You can\'t put yourself out. If somebody uses your name, take "That was not me".' : had ? `${name} is out already.` : standIn && real ? 'No. You are played in a rehearsal, so you can put out invented people only.' : undefined
      return {
        what, about, heading: `Put ${name} out`, button: `Put ${name} out`, why: `Why does ${name} have to go?`, more: { ...(row.team === 'real accounts' ? {} : { team: row.team }), accounts, numbers: accounts.map(account => company.numbers.get(account)!), name }, ...(refusal ? { refusal } : {}),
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
  sheet = (choice: Choice, me: string, reason: string): Sheet => makeSheet(choice.heading, [{ label: 'Who or what', value: choice.about }, { label: 'Why', value: reason }, { label: 'Asked by', value: me }], [...choice.now, ...choice.later])

  // What happens

  /** One touch, and it counts. */
  async start(choice: Choice, by: string, standIn: boolean, reason: string, text: string, proof: object): Promise<Event> {
    const e = this.#write(choice.what, choice.about, choice.more, by, standIn, reason, text, proof)
    if (e.what === 'out') for (const account of [e.about, ...e.more.accounts ?? []]) { this.#o.keep.takeBack(account, `${by} put them out`); this.#unsay(account); this.#o.passkeys.out(account) }
    this.#after()
    return e
  }

  /** Ending something takes a yes too. One of theirs counts no more there either, for as long as it has not ended. */
  #unsay(account: string): void {
    for (const { n } of this.#db.prepare('DELETE FROM hurry_ends WHERE account = ? AND n IN (SELECT n FROM hurry WHERE ended IS NULL) RETURNING n').all(account) as { n: number }[]) (this.#o.log ?? console.log)(`in a hurry, ${n}: the yes of ${account} to end it does not count any more`)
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
    const standIn = await this.around.now().then(({ company }) => !company.accounts.has(me), () => this.#o.passkeys.keysOf(me, true).some(k => k.stand_in === 1))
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
      const e = this.#write('not-me', me, { name, ...(a ? { request: a.request } : {}), ...(named ? { record: named } : {}), ...(image ? { image } : {}) }, me, standIn, a ? `The yes to "${said.split('\n')[0]}" was not theirs` : named ? `${named} was not theirs` : 'Somebody else may have their sign-in or their key', said, {})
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
    if (e.what === 'out' && [e.about, ...e.more.accounts ?? []].some(a => same(company, a, me))) return 'No. Somebody else lets you in again.'
    if (had.some(y => same(company, y.account, me))) return `Your yes is there. ${short((had.some(y => guards.some(g => same(company, g, y.account))) ? others : guards).filter(n => !same(company, n, me))) || 'Somebody else'} has to say it too.`
    if (!mine(others)) return `No. Two people end this: ${short(others)}.`
    if (had.length && !mine(guards) && !had.some(y => guards.some(g => same(company, g, y.account)))) return `No. One of the two has to be ${short(guards)}.`
    return undefined
  }
  /** One of the two is one of these: Security, or for an agent also a team that uses it. */
  #guards = (e: Event, c: Company): string[] => [...approvers(c, 'security'), ...(e.more.teams ?? []).flatMap(t => readers(c, t))]
  #others = (e: Event, c: Company): string[] => [...new Set([...this.#guards(e, c), ...approvers(c, 'platform'), ...(e.more.team ? approvers(c, e.more.team, [e.about]) : [])])]
  /** Two different people, or one touch while there is only one real person. */
  enough = (e: Event, world: World): boolean => { const had = this.ends(e.n); return had.length > 1 || (had.length === 1 && !had[0]!.standIn && world.alone) }

  endSheet = (e: Event, me: string): Sheet => makeSheet(ENDS[e.what as 'out'](e), [{ label: 'Number', value: String(e.n) }, { label: 'Who or what', value: e.about }, { label: 'Asked by', value: me }], [])
  async end(e: Event, me: string, standIn: boolean, text: string, proof: object): Promise<boolean> {
    this.#db.prepare('INSERT OR IGNORE INTO hurry_ends VALUES (?, ?, ?, ?, ?, ?)').run(e.n, me, standIn ? 1 : 0, text, JSON.stringify(proof), new Date().toISOString())
    if (!this.enough(e, await this.around.now())) return false
    this.#over(e)
    return true
  }
  #over(e: Event): void {
    this.#db.prepare('UPDATE hurry SET ended = ? WHERE n = ?').run(new Date().toISOString(), e.n)
    for (const step of BACK[e.what]) this.#db.prepare('INSERT OR IGNORE INTO hurry_steps (n, step) VALUES (?, ?)').run(e.n, step)
    this.#db.prepare("UPDATE hurry_steps SET next = NULL WHERE n = ? AND done IS NULL AND step IN ('pave', 'sign-in')").run(e.n)      // the way back begins when these two are settled
    this.#after()
  }

  #write(what: What, about: string, more: More, by: string, standIn: boolean, reason: string, text: string, proof: object): Event {
    const n = Number(this.#db.prepare('INSERT INTO hurry (what, about, more, by, stand_in, reason, text, proof, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(what, about, JSON.stringify(more), by, standIn ? 1 : 0, reason, text, JSON.stringify(proof), new Date().toISOString()).lastInsertRowid)
    for (const step of STEPS[what]) this.#db.prepare('INSERT INTO hurry_steps (n, step) VALUES (?, ?)').run(n, step)
    ;(this.#o.log ?? console.log)(`in a hurry, ${n}: ${by} ${what} ${about}`)
    return this.one(n)!
  }
  #after() { this.around.decided(); void this.round() }

  // What others have to do

  /** Brings each open step on its way, until somebody has taken it. It never throws. */
  round(): Promise<void> { return this.#busy ??= this.#round().catch(error => (this.#o.log ?? console.log)(`in a hurry: ${error.message}`)).finally(() => { this.#busy = undefined }) }
  async #round(): Promise<void> {
    await this.#fromPave()
    for (const e of this.open('not-me')) if (this.#o.passkeys.keysOf(e.about).length) this.#over(e)          // Security has confirmed a key of theirs again
    // What came in while this ran is new, so it goes out in the same round. What failed waits a little longer each time, five minutes at most.
    const due = (): { n: number, step: string, tries: number }[] => this.#db.prepare('SELECT n, step, tries FROM hurry_steps WHERE done IS NULL AND (next IS NULL OR next <= ?) ORDER BY n, rowid').all(new Date().toISOString()) as any[]
    for (let all = due(); all.length; all = due().filter(s => s.tries === 0)) for (const { n, step, tries } of all) {
      try { this.#done(n, step, await this.#step(this.one(n)!, step)) }
      catch (error) {
        const { message } = error as Error, wait = step.startsWith('sign-in') || message === NO_LINE ? 10_000 : Math.min(300_000, 10_000 * 2 ** tries)      // somebody waits at this door, so each round looks after it
        this.#db.prepare('UPDATE hurry_steps SET says = ?, tries = ?, next = ? WHERE n = ? AND step = ?').run(plain(message, 200), tries + 1, new Date(Date.now() + wait).toISOString(), n, step)
      }
    }
  }
  #done(n: number, step: string, says: string) { this.#db.prepare('UPDATE hurry_steps SET done = ?, says = ? WHERE n = ? AND step = ?').run(new Date().toISOString(), says, n, step) }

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
        try { await this.notMe(String(person), a?.id, 'Pave', said.record); this.#o.keep.setFact(fact, new Date().toISOString()) }
        catch (error) { (this.#o.log ?? console.log)(`${said.record}: ${person} says it was not them, and our half is not done yet: ${(error as Error).message}`) }
      }
    }
  }

  async #step(e: Event, step: string): Promise<string> {
    const { pave, github } = this.#o, again = step.endsWith(' again')
    // Over before it went out: then nothing goes out, and nothing has to come back.
    if (e.ended && e.what !== 'not-me' && !again) return this.orders(e.n).some(o => o.step === step) ? LATE : OVER
    if (again && this.steps(e.n).find(s => s.step === step.slice(0, -6))?.says === OVER) return 'Nothing had gone out'
    if (step.startsWith('issue')) {
      const { company } = await this.around.now()
      if (again && !this.listed(e, await this.around.now()) && e.what === 'out') throw new Error(NO_LINE)
      if (again) return this.#tellEnd(e)
      const { repository, title, body, assignees } = this.issue(e, company)
      const all = await github.all(repository, 'issues?state=all&labels=alarm', { rights: ISSUES }), same = all.find(i => isRobot(i.user, 'approval') && String(i.body).includes(`<!-- in a hurry ${e.n} ${e.at} -->`))
      const { number } = same ?? await github.issue(repository, { title, body, labels: ['alarm'], assignees }, ISSUES)
      return `https://github.com/pavedroads/${repository}/issues/${number}`
    }
    if (!pave) throw new Error('Pave is not there')
    const send = async (paper: string): Promise<any> => {
      const answer = await pave.call('POST', '/v1/approval/orders', { paper }).catch(() => undefined)
      if (!answer?.ok) throw new Error(!answer || answer.status >= 500 ? 'Pave does not answer' : `Pave answers ${answer.status}`)
      return answer.json()
    }
    if (step.startsWith('sign-in')) {
      // "Not me" ends every sign-in and lets them come again. Their key does not count until Security has confirmed it.
      const orders: ('out' | 'in')[] = e.what === 'not-me' ? ['out', 'in'] : [again ? 'in' : 'out'], all: boolean[] = []
      // The "in" is written when the "out" before it is done. Otherwise a new "out" for one that ran out of time would come last, and shut them out.
      // The sign-in knows them by the name of that day. Whoever has another one since then stands there under both.
      const now = again && e.more.numbers?.length ? theirs((await this.around.now()).company, e) : [], names = new Set([...(e.more.accounts?.length ? e.more.accounts : [e.about]), ...now])
      for (const account of names) { let done = true; for (const order of orders) done &&= await this.#order(e, step, account, order, send); all.push(done) }
      if (!all.every(Boolean)) throw new Error('The sign-in has not done it yet')
      if (!this.orders(e.n).some(o => o.step === step && o.went === 'taken')) return 'The sign-in has done it'
      return again ? 'Pave has the order that opens it again' : e.what === 'not-me' ? 'Pave has the order that ends every one of theirs. They sign in anew' : 'Pave has the order that ends it'
    }
    // The block that came with "that was not me" needs no order of its own: Pave brings its line together with that one.
    const first = e.what === 'block' && !again && e.more.because ? this.one(e.more.because) : undefined
    if (first?.more.record) {
      if (!this.steps(first.n).find(s => s.step === 'pave')?.done) throw new Error('It waits for the order that goes to Pave first')
      return `Pave brings the line together with ${first.more.record}`
    }
    const { app, version, image, record = again ? e.record : undefined } = e.more
    const said = await send(await pave.hurry({ order: again ? `${e.what} again` : e.what, about: e.about, by: e.by, reason: e.reason, n: e.n, at: e.at, ...(e.standIn ? { rehearsal: true } : {}), app, version, image, record, ...(again ? { people: this.ends(e.n).map(y => y.account) } : {}) }))
    if (!/^R-\d+$/.test(String(said.record))) throw new Error('Pave does not know this order yet')          // it took a paper, and that alone does nothing
    if (!again) this.#db.prepare('UPDATE hurry SET record = ? WHERE n = ?').run(String(said.record), e.n)
    return [`Pave has written it down as ${said.record}`, said.back ? `every call goes back to the version before: ${said.back}` : ''].filter(Boolean).join(', ')
  }

  /** Is this order done? The same paper goes to Pave each time: Pave brings it once, and says how it went. A new one is written only when the time of the last one is over. */
  async #order(e: Event, step: string, account: string, order: 'out' | 'in', send: (paper: string) => Promise<any>): Promise<boolean> {
    const had = this.orders(e.n).find(o => o.step === step && o.account === account && o.order === order), now = (): string => new Date().toISOString()
    if (had?.went && had.went !== 'refused') return true
    const ends = (went: string, at: string, until?: string) => this.#db.prepare("UPDATE hurry_orders SET went = ?, at = ?, ends = coalesce(?, ends) WHERE n = ? AND step = ? AND account = ? AND what = ?").run(went, at, until ?? null, e.n, step, account, order)
    let paper = had?.paper
    if (!had || had.ends <= now()) {
      // Security has put them out once more. Then this one opens nothing.
      if (order === 'in' && this.open('out').some(o => o.n !== e.n && (o.about === e.about || o.more.accounts?.includes(account) || o.more.numbers?.some(n => e.more.numbers?.includes(n))))) paper = ''
      else paper = await this.#o.pave!.order(account, step.endsWith(' again') ? this.ends(e.n).map(y => y.account).join(' and ') : e.by, order)
      this.#db.prepare('INSERT INTO hurry_orders (n, step, account, what, paper, since, ends) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET paper = excluded.paper, ends = excluded.ends, went = NULL, at = NULL').run(e.n, step, account, order, paper, now(), new Date(Date.now() + ORDER * 1000).toISOString())
      if (!paper) { ends('out again', now()); return true }
    } else if (had.went) return false                   // refused a moment ago
    const said = await send(paper!)
    if (!said.paper) throw new Error('Pave did not take the order')
    if (said.state === 'waits') return false
    if (said.state === 'refused') { ends('refused', now(), new Date(Date.now() + 60_000).toISOString()); return false }
    ends(['done', 'nobody'].includes(said.state) ? said.state : 'taken', Number.isNaN(Date.parse(said.at)) ? now() : new Date(said.at).toISOString())
    return true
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
const event = (row: any): Event => ({ n: row.n, what: row.what, about: row.about, more: JSON.parse(row.more), by: row.by, standIn: row.stand_in === 1, reason: row.reason, at: row.at, ...(row.record ? { record: row.record } : {}), ...(row.ended ? { ended: row.ended } : {}) })

/** One line more, or one line less, and it is about this image. */
function onlyLine(file: { before?: string, after?: string }, image: string, gone: boolean): boolean {
  const lines = (text?: string): string[] => (text ?? '').split('\n').filter(l => l.trim() && !l.startsWith('#') && l.trim() !== '[]'), [less, more] = gone ? [file.after, file.before] : [file.before, file.after]
  const had = lines(less), added = lines(more).filter(l => !had.includes(l))
  return added.length === 1 && lines(more).length === had.length + 1 && new RegExp(`^- ${image}( #.*)?$`).test(added[0]!)
}
/** The file is the same but for this person: their line in a team, their number, the places where they play somebody. */
function onlyWithout(file: { path: string, before?: string, after?: string }, person: string, accounts: string[]): boolean {
  if (!/^(teams\/[a-z0-9-]+|accounts)\.yaml$/.test(file.path) || file.before === undefined || file.after === undefined) return false
  const gone = new Set([person, ...accounts]), without = (all: any): any => Object.fromEntries(Object.entries<any>(all ?? {}).filter(([k]) => !gone.has(k)).map(([k, line]) => [k, line && typeof line === 'object' && gone.has(String(line.playedBy).toLowerCase()) ? (({ playedBy, ...rest }) => Object.keys(rest).length === 1 && rest.role ? rest.role : rest)(line) : line]))
  const before = parse(file.before), after = parse(file.after)
  return file.path === 'accounts.yaml' ? JSON.stringify(without(before)) === JSON.stringify(after) : JSON.stringify({ ...before, members: without(before.members) }) === JSON.stringify(after)
}
