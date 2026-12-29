// The approval service: its pages, and the rounds behind them. It listens on this machine, and the door leads here.
import { readFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { openPave, type Pave } from './calls.ts'
import { inTime } from './clock.ts'
import { appNamed, isSecurity, known, shortName, type Company } from './company.ts'
import { Desk, type Production, type Seen } from './desk.ts'
import { alarmNews, cameNews, keyNews } from './from-outside.ts'
import { appJwt, GitHub, Said } from './github.ts'
import { Hurry } from './hurry.ts'
import { hurryAnswer, hurryPage } from './hurry-page.ts'
import { Keep, kept } from './keep.ts'
import { openKeys, signAsApp, signCall } from './keys.ts'
import { NewKeys } from './new-keys.ts'
import { byHand, clock, homePage, keysPage, type Link, overPage, requestPage, wordPage } from './page.ts'
import { Passkeys, Refused } from './passkeys.ts'
import { production } from './production.ts'
import { proofChecker } from './proofs.ts'
import { Registry } from './registry.ts'
import { digestsOf, sheetsOf } from './requests.ts'
import { StandInKey } from './stand-in-key.ts'
import { openBao } from './statement.ts'
import { plain } from './sheet.ts'
import { pageHeaders, Visitors } from './visitors.ts'
import { list } from './words.ts'
import { Around, companyOrgWaits } from './world.ts'

export type Settings = {
  organisation: string, app: number, address: string, issuer: string, listen: string, api: string, site?: string, store: string, keyService: string
  data: string, secrets: string, everywhere?: boolean, aloneWithoutKey?: boolean, lookTool?: string, github?: string, byHand?: string, metrics?: string
}
class Stop extends Error { readonly status: number; constructor(status: number, say: string) { super(say); this.status = status } }
const LATER = 'We can\'t look at this right now. It is not you, and nothing is lost. Try again in a minute.', NOT_OURS = 'This did not come from our own page.'
const MINUTE = 'That happens for about a minute while it gets another name'
/** Something that we can't show. `last`: it may still come, so the page looks again by itself. After two minutes it says this. `links`: where more of it stands. */
class NotHere extends Stop { readonly title: string; readonly last?: string; readonly links: Link[]; constructor(title: string, say: string, last?: string, links: Link[] = []) { super(404, say); this.title = title; this.links = links; if (last) this.last = last } }
const OVER: Record<string, string> = { done: 'is done', refused: 'was refused', 'taken-back': 'was taken back', failed: 'ended without a result' }
const LOOKS = 24                          // one every five seconds
const REQUEST = /^\/requests\/([A-Za-z0-9._-]+)(?:\/([0-9a-f]{40}|\d+)(?![0-9a-f]))?/, RECORD = /^[RPE]-\d{1,9}$/
const here = new URL('.', import.meta.url)
const files: Record<string, [string, string]> = { '/page.js': ['text/javascript', 'page.js'], '/page.css': ['text/css', 'page.css'], '/hurry.js': ['text/javascript', 'hurry.js'], '/hurry.css': ['text/css', 'hurry.css'] }

export class Approval {
  readonly settings: Settings
  readonly keep: Keep
  readonly passkeys: Passkeys
  readonly visitors: Visitors
  readonly github: GitHub
  readonly around: Around
  readonly desk: Desk
  readonly pave: Pave | undefined
  readonly hurry: Hurry
  readonly newKeys: NewKeys
  #seed: string
  lastRound = 0
  readonly #started = Date.now()

  constructor(settings: Settings, parts: { github: GitHub, seed?: string, pave?: Pave, production?: (a: Approval) => Production, log?: (line: string) => void }) {
    this.settings = settings
    this.#seed = parts.seed ?? ''
    const file = settings.data === ':memory:' ? ':memory:' : `${settings.data}/approval.db`
    this.keep = new Keep(file)
    this.passkeys = new Passkeys(file, settings.address)
    this.visitors = new Visitors(settings.issuer, settings.address)
    this.github = parts.github
    this.pave = parts.pave
    this.hurry = new Hurry({ keep: this.keep, passkeys: this.passkeys, github: this.github, address: settings.address, ...(parts.pave ? { pave: parts.pave } : {}), ...(settings.site ? { site: settings.site } : {}), ...(parts.log ? { log: parts.log } : {}) })
    this.newKeys = new NewKeys({ keep: this.keep, passkeys: this.passkeys, github: this.github, address: settings.address, ...(settings.site ? { site: settings.site } : {}), ...(parts.log ? { log: parts.log } : {}) })
    this.around = new Around({ github: this.github, keep: this.keep, app: settings.app, decide: this.hurry.decide, hasKey: account => this.#hasKey(account) })
    const production = parts.production?.(this)
    this.desk = new Desk({
      github: this.github, keep: this.keep, around: this.around, organisation: settings.organisation, app: settings.app, address: settings.address, everywhere: settings.everywhere === true, aloneWithoutKey: settings.aloneWithoutKey === true, hurry: this.hurry,
      asker: record => this.keep.record(record)?.asked?.person, ...(production ? { production } : {}), ...(parts.log ? { log: parts.log } : {}),
    })
    Object.assign(this.hurry, { around: this.around, desk: this.desk })
  }

  /** Each invented person gets a passkey of code, marked as one. A real account never does. */
  async standIns(company: Company): Promise<void> {
    if (!this.#seed) return
    for (const team of company.teams.values()) for (const { name } of team.members) {
      if (!team.invented || company.accounts.has(name) || this.hurry.isOut(name, company) || this.passkeys.keysOf(name, true).length) continue
      const key = new StandInKey(this.#seed, name, new URL(this.settings.address).origin)
      const id = await this.passkeys.addKey(name, key.register(await this.passkeys.askKey(name) as any), true)
      this.passkeys.confirm(id, { account: 'the rehearsal', what: this.passkeys.confirmText(id) })
    }
  }

  async round(quick = false): Promise<void> {
    const { company, real, strangers, unreadable } = await this.around.now()
    // Our check lets in no list that can't be read. So one like that came past us too.
    this.keep.setFact('came past us', JSON.stringify([...strangers, ...unreadable.map(({ repository, path }) => ({ repository, commit: path }))]))
    if (real.length && !this.keep.fact('first key')) this.keep.setFact('first key', new Date().toISOString())
    await this.standIns(company)
    await this.fromPave().catch(() => { /* Pave does not answer. What it asked before still stands here */ })
    await this.desk.round(quick)
    await this.letters()
    await this.hurry.round()
    await this.newKeys.round()
    this.lastRound = Date.now()
  }

  /** What people ask through Pave, and who asked for which run record. */
  async fromPave(): Promise<void> {
    const asks = await this.#heard()
    if (asks) await this.desk.asks(asks)
  }

  /** Undefined: Pave does not say what it asks now. */
  async #heard(): Promise<unknown[] | undefined> {
    if (!this.pave) return undefined
    const since = this.keep.fact('records since') ?? new Date(Date.now() - 7 * 86_400_000).toISOString(), begun = new Date(Date.now() - 60_000).toISOString()
    const records = await this.pave.call('GET', `/v1/approval/records?since=${encodeURIComponent(since)}`)
    if (records.ok) {
      const said = await records.json() as any, all = Array.isArray(said) ? said : said.records ?? []
      for (const one of all) if (/^[RPE]-\d+$/.test(one?.record)) this.keep.setRecord(one.record, one)
      this.keep.setFact('records since', begun)
    }
    const asks = await this.pave.call('GET', '/v1/approval/asks')
    return asks.ok ? await asks.json() as unknown[] : undefined
  }

  #news?: { at: number, asks: Promise<unknown[] | undefined> }
  /** Pave writes our address into its answer, and people are quicker than the next round. So a page that does not know its run record asks at once. Everybody who waits shares one question every three seconds. */
  async #byRecord(record: string): Promise<Seen> {
    if (!this.#news || Date.now() - this.#news.at > 3_000) this.#news = { at: Date.now(), asks: this.#heard().catch(() => undefined) }
    const asks = await this.#news.asks, raw = asks?.find((one: any) => one?.record === record), ask = raw === undefined ? undefined : await this.desk.ask(raw)
    if (ask) return ask
    const known = this.keep.record(record), why = `"pave why ${record}"`
    if (OVER[known?.state]) throw new NotHere('This is over', `${record} ${OVER[known.state]}, so nobody has to say yes any more. ${why} tells the whole story.`)
    const pull = known && await this.desk.byRecord(record, known.app)
    if ((pull && 'id' in pull && pull.merged) || this.keep.fact(`answered ${record}`)) throw new NotHere('It goes on', `Nobody has to say yes to ${record} any more. ${why} says where it stands.`)
    if (pull && !('id' in pull)) return pull
    if (!asks) throw new NotHere('Not here yet', `Pave does not answer right now, so we can't look ${record} up.`, `Pave does not answer, so we can't look ${record} up. Nothing is lost: what waits comes here when Pave is back.`)
    if (!known) throw new NotHere('Not here yet', `We have not heard of ${record} yet.`, `Nobody here knows ${record}, and Pave does not either. Look at the number once more.`)
    throw new NotHere('Not here yet', `Pave is working on ${record}, and nobody has to say yes to it yet.`, `Pave is working on ${record}, and nobody has to say yes to it now. ${why} says where it stands.`)
  }

  /** What Pave has to hear, until it has heard it. */
  async letters(): Promise<void> {
    for (const { record, body } of this.pave ? this.keep.untold() : []) {
      const answer = await this.pave!.call('POST', '/v1/approval/answers', JSON.parse(body)).catch(() => undefined)
      if (answer?.ok || answer?.status === 409) this.keep.told(record, body)
    }
  }

  async handle(q: IncomingMessage, a: ServerResponse): Promise<void> {
    const url = new URL(q.url ?? '/', this.settings.address), wantsPage = q.method === 'GET'
    const send = (status: number, type: string, body: string, more: Record<string, string | string[]> = {}): void => { a.writeHead(status, { ...pageHeaders, 'content-type': `${type}; charset=utf-8`, ...more }).end(body) }
    const go = (to: string, cookie?: string): void => { a.writeHead(303, { ...pageHeaders, location: to, ...(cookie ? { 'set-cookie': cookie } : {}) }).end() }
    let me: string | undefined
    try {
      if (url.pathname === '/favicon.ico') return void a.writeHead(204).end()              // or a browser begins a second sign-in beside the first
      if (url.pathname === '/health') {
        const why = this.github.clock.wrong() ?? (Date.now() - Math.max(this.lastRound, this.#started) < 300_000 ? undefined : 'no round has ended for five minutes, so nobody\'s yes goes on')
        return send(200, 'application/json', JSON.stringify({ ok: !why, ...(why ? { why } : {}), lastRound: this.lastRound ? new Date(this.lastRound).toISOString() : null }))
      }
      if (q.headers.host !== new URL(this.settings.address).host) throw new Stop(421, `This page has one address: ${this.settings.address}`)
      if (wantsPage && files[url.pathname]) return send(200, files[url.pathname]![0], readFileSync(new URL(files[url.pathname]![1], here), 'utf8'))
      if (wantsPage && url.pathname === '/sign-in') { const start = this.visitors.start(url.searchParams.get('to') ?? '/'); return go(start.location, start.cookie) }
      if (wantsPage && url.pathname === '/signed-in') { const back = await this.visitors.back(url.searchParams, q.headers.cookie); return go(back.to, back.cookie) }
      if (q.method === 'POST' && url.pathname === '/sign-out') {
        if (!this.visitors.fromOurPage(q.headers as any)) throw new Stop(403, NOT_OURS)
        return send(200, 'text/html', wordPage('You are signed out here', 'This page has forgotten you. The sign-in has not: in this browser it lets you in again without a password. A yes needs your passkey each time.', undefined, [{ to: '/', says: 'Sign in again' }]), { 'set-cookie': this.visitors.forget(q.headers.cookie) })
      }
      me = this.visitors.who(q.headers.cookie)?.toLowerCase()
      if (!me) { if (wantsPage) return go(`/sign-in?to=${encodeURIComponent(url.pathname)}`); throw new Stop(401, 'Sign in first.') }
      const { company } = await this.around.now()
      if (this.hurry.isOut(me, company)) throw new Stop(403, 'Security has put you out. Call them: two people can let you in again.')
      if (!known(company, me)) throw new Stop(403, 'You are signed in, but you stand in no team file and in no list of accounts. The lead of your team writes your line into company-org.')
      const moved = wantsPage && newAddress(company, url.pathname)
      if (moved) return go(moved)
      if (wantsPage) return send(200, 'text/html', await this.#page(url.pathname, me))
      if (q.method !== 'POST') throw new Stop(405, 'This page is read, or answered.')
      if (!this.visitors.fromOurPage(q.headers as any)) throw new Stop(403, NOT_OURS)
      if (!/^application\/json\b/.test(q.headers['content-type'] ?? '')) throw new Stop(415, 'This page speaks JSON.')
      if ((await this.visitors.stillIn(q.headers.cookie)).toLowerCase() !== me) throw new Stop(401, 'Sign in first.')
      return send(200, 'application/json', JSON.stringify(await this.#answer(url.pathname, me, await body(q))))
    } catch (error) {
      const status = error instanceof Stop ? error.status : error instanceof Refused ? 403 : wantsPage && url.pathname === '/signed-in' ? 400 : /Sign in first|sign-in has ended/.test((error as Error).message) ? 401 : 503
      if (status === 503) console.error(`${q.method} ${url.pathname}: ${(error as Error).message}`)
      const say = status === 503 ? LATER : (error as Error).message
      if (wantsPage && error instanceof NotHere) {
        const looked = Number(url.searchParams.get('looked')) || 0, again = error.last !== undefined && looked < LOOKS
        send(status, 'text/html', wordPage(error.title, again ? `${say} This page looks again by itself.` : error.last ?? say, me, error.links, again ? `${url.pathname}?looked=${looked + 1}` : undefined))
      } else if (wantsPage) send(status, 'text/html', wordPage(status === 503 ? 'Not right now' : 'No', say, me, status === 400 ? [{ to: '/', says: 'Sign in once more' }] : []))
      else send(status, 'application/json', JSON.stringify({ say }))
    }
  }

  async #seen(path: string): Promise<Seen> {
    try { return await this.#find(path) } catch (error) {
      if (!(error instanceof Said) || error.status !== 422) throw error
      // GitHub gives no token for a name that it does not have. The repository got another one, and we read company-org some seconds before that. So the page asks again, and we read company-org again too.
      console.error(`${path}: ${error.message}`)
      this.around.again()
      throw new NotHere('Not here yet', `GitHub does not know one of our repositories by its name right now. ${companyOrgWaits(await this.around.now()) ?? MINUTE}.`, LATER)
    }
  }
  async #find(path: string): Promise<Seen> {
    const [, one = '', two] = REQUEST.exec(path) ?? []
    const known = two ? undefined : this.desk.record(one)
    const moved = two?.length === 40 ? (await this.around.now()).strangers.find(s => s.moved && s.commit === two && kept(s.repository) === kept(one))?.moved : undefined
    if (moved) throw new NotHere('Somebody moved main', `main of ${one} no longer follows ${moved}, the last commit that came through here. The newest commit does not show what else is new there, and what is gone. So no yes helps here. It is over when main is back there.`)
    const seen = known?.request.ask ? await this.desk.ask(known.request.ask) : known ? await this.desk.one(known.request.repository, known.request.number) : two?.length === 40 ? await this.desk.afterwards(one, two) : two ? await this.desk.one(one, Number(two)) : undefined
    if (!seen && !two && RECORD.test(one)) return this.#byRecord(one)
    const none = 'No open request has this name. It may be merged or closed already.'
    if (!seen && await this.desk.away(one)) { this.around.again(); throw new NotHere('Not here yet', `We can't find the repository ${one} right now. ${companyOrgWaits(await this.around.now()) ?? MINUTE}.`, none) }
    if (!seen) throw new NotHere('Nothing here', none)
    return seen
  }

  /** Whoever comes back when it is over still reads what was said here. That stands in our own memory. GitHub knows what came of a pull request, and which one belonged to a run record. */
  async #over(path: string, me: string, error: unknown): Promise<string> {
    if (!(error instanceof NotHere) || error.last !== undefined) throw error
    const [, one = '', two] = REQUEST.exec(path) ?? [], { company } = await this.around.now(), known = two ? undefined : this.keep.record(one)
    const pull = two ? await this.desk.gone(one, two) : known && await this.desk.byRecord(one, known.app).catch(() => undefined), gone = pull && 'id' in pull ? pull : undefined
    const own = this.keep.past(two ? `${one}/${two}` : one), texts = own.length || !gone ? own : this.keep.past(gone.id), record = known ? one : gone?.record
    const links: Link[] = [...(gone ? [{ to: `${gone.url}/files`, says: 'Read every line on GitHub' }] : []), ...(record ? [{ to: `${this.settings.address.replace('//approve.', '//portal.')}/records/${record}`, says: `Its run record, ${record}` }] : [])]
    if (!texts.length && !(two && gone?.title)) throw two && gone ? new NotHere('This is over', `${gone.merged ? 'It is merged' : 'It was closed without a merge'}, and this page remembers nothing about it.`, undefined, links) : new NotHere(error.title, error.message, undefined, links)
    // What came in is the last commit. A yes to another one stands below it, and never as if it was for this one.
    const last = gone?.merged ? texts.find(({ answers }) => answers.some(a => a.head === gone.head)) : texts[0]
    return overPage(company, last, texts.filter(text => text !== last), !two ? { state: ['refused', 'taken-back', 'failed'].includes(known?.state) ? 'no' : 'passes', word: `${error.title}.`, says: error.message }
      : !gone ? { state: 'waits', word: 'Not open here.', says: error.message }
      : gone.merged ? { state: 'passes', word: 'Merged', says: `at ${clock(gone.merged)}. ${gone.title ?? (last ? '' : 'Nobody answered its last commit here.')}` } : { state: 'no', word: 'Closed.', says: 'Nobody merged it, so nothing of it came in.' }, links, me)
  }

  async #page(path: string, me: string): Promise<string> {
    const standIn = this.passkeys.keysOf(me, true).some(k => k.stand_in === 1), world = await this.around.now()
    if (path === '/') {
      const open = [...this.desk.open.values()].filter(s => s.state === 'waits'), mine = open.filter(s => !this.desk.mayNot(s, me, standIn))
      return homePage(me, mine, open.filter(s => !mine.includes(s)), [...world.strangers.map(s => cameNews(s, this.settings.site ?? 'https://pavedroads.dev')), ...(this.#security(me, standIn, world.company) ? (await Promise.all([keyNews(this.settings.byHand), alarmNews(this.settings.metrics, this.settings.site ?? 'https://pavedroads.dev')])).flat() : []), ...world.unreadable.map(u => ({ says: `${u.path} in ${u.repository} can't be read, or it names somebody or an app twice. The last one without a mistake counts until somebody mends it.` }))], this.lastRound === 0)
    }
    if (path === '/keys') {
      const row = (k: any) => ({ id: k.id, account: k.account, made: k.made, confirmed: k.confirmed !== null, standIn: k.stand_in === 1 })
      const waiting = this.#security(me, standIn, world.company) ? this.passkeys.waiting().filter(k => k.account !== me && (!standIn || k.stand_in === 1)) : []
      // Nobody can call somebody invented. So a real person reads which real one can confirm it here. While there is none, it is done at the console.
      const mayConfirm = (account: string): boolean => account !== me && this.#security(account, false, world.company) && this.#hasKey(account)
      const others = standIn ? [] : [...new Set([...world.company.accounts].filter(([account]) => mayConfirm(account)).map(([, person]) => shortName(world.company, person)))]
      return keysPage(me, this.passkeys.keysOf(me, true).map(row), waiting.map(row), world.company.accounts.has(me) || !standIn, { alone: !others.length, security: list(others, 'or') || this.#whoOfSecurity(world.company, me) })
    }
    const hurry = await hurryPage(this.hurry, path, me, standIn, world)
    if (hurry) return hurry
    const seen = await this.#seen(path).catch(error => this.#over(path, me, error))
    if (typeof seen === 'string') return seen
    const before = this.keep.earlier(seen.request.id, ...digestsOf(seen.request)).find(e => e.account === me), refusal = this.desk.mayNot(seen, me, standIn), keys = this.passkeys.keysOf(me, true)
    return requestPage(seen, { me, ...(keys.some(k => k.confirmed) ? {} : { noKey: keys.length ? 'waits' : 'none' }), mayNo: this.desk.maySayNo(seen, me, standIn), waitsForPave: false, ...(refusal ? { refusal } : {}), ...(before ? { before } : {}) })
  }

  #whoOfSecurity = (company: Company, me: string): string => list((company.teams.get('security')?.members ?? []).filter(m => m.role === 'security' && !m.away && m.name !== me).map(m => shortName(company, m.name)), 'or') || 'nobody of them is there'
  #security = (me: string, standIn: boolean, company: Company): boolean => isSecurity(company, me, standIn)
  /** A passkey that counts, and none of code from a rehearsal. */
  #hasKey = (account: string): boolean => this.passkeys.keysOf(account).some(k => k.stand_in === 0)

  async #answer(path: string, me: string, said: any): Promise<object> {
    const { company } = await this.around.now(), key = /^\/keys\/([\w-]{1,200})\/(ask|confirm)$/.exec(path), away = /^\/keys\/([\w-]{1,200})\/(away-ask|away)$/.exec(path)
    if (path === '/keys/ask') { if (!company.accounts.has(me)) throw new Stop(403, 'No. You are played in a rehearsal, so your passkey is one of code.'); return this.passkeys.askKey(me) }
    if (path === '/keys/add') {
      void this.newKeys.made(await this.passkeys.addKey(me, said))
      return { say: 'Your new passkey waits. It counts after your old one, or somebody from Security, has confirmed it.' }
    }
    if (away) {
      const mine = this.passkeys.keysOf(me, true), one = mine.find(k => k.id === away[1])
      if (!one) throw new Stop(404, 'You have no passkey with this number.')
      if (one.stand_in === 1) throw new Stop(403, 'No. You are played in a rehearsal, so your passkey is one of code.')
      // One that nobody has confirmed counts for nothing, so it goes without a touch.
      if (one.confirmed) {
        if (mine.filter(k => k.confirmed).length < 2) throw new Stop(409, 'This is your only passkey that counts. Make another one first, and let it be confirmed.')
        const text = this.passkeys.awayText(one.id)
        if (away[2] === 'away-ask') return this.passkeys.askYes(me, text)
        if ((await this.passkeys.yes(me, said)).what !== text) throw new Stop(409, 'This yes was for something else.')
      }
      this.passkeys.away(one.id)
      void this.newKeys.round()
      return { say: 'This passkey is gone. Nobody can say yes with it any more.' }
    }
    if (key) {
      const text = this.passkeys.confirmText(key[1]!), of = this.passkeys.waiting().find(k => k.id === key[1])!, standIn = this.passkeys.keysOf(me, true).some(k => k.stand_in === 1)
      if (of.account !== me && ((standIn && of.stand_in !== 1) || !this.#security(me, standIn, company))) throw new Stop(403, 'No. Their own old passkey, or one person from Security, confirms it.')
      if (key[2] === 'ask') return this.passkeys.askYes(me, text)
      this.passkeys.confirm(key[1]!, await this.passkeys.yes(me, said))
      this.around.again()
      return { say: `From now on this passkey can say yes for ${of.account}.` }
    }
    const hurried = await hurryAnswer(this.hurry, this.passkeys, path, me, said)
    if (hurried) return hurried
    const what = /\/(ask|yes|no)$/.exec(path)?.[1]
    if (!what) throw new Stop(404, 'There is nothing here to answer.')
    const seen = await this.#seen(path), { request } = seen, standIn = this.passkeys.keysOf(me, true).some(k => k.stand_in === 1)
    // Whoever opened the page before the repository got its new name reads the text with the old one. It is the same request, and what they have read is what counts.
    const changed = 'This has changed since you opened it. Look again.', read = sheetsOf(request).find(s => s.digest === said.digest)
    if (what === 'no') {
      if (!read) throw new Stop(409, changed)
      if (!this.desk.maySayNo(seen, me, standIn)) throw new Stop(403, this.desk.mayNot(seen, me, standIn) ?? 'No. You are not one of those we ask.')
      const reason = plain(String(said.reason ?? '').trim(), 300)
      if (reason.length < 3) throw new Stop(400, 'Say in a few words why. They need it to go on.')
      this.keep.answered({ request: request.id, digest: read.digest, head: request.head, account: me, standIn, answer: 'no', reason }, read.text, {})
      await this.#settle(request)
      return { say: 'You said no. They read your reason on their pull request.' }
    }
    const refusal = this.desk.mayNot(seen, me, standIn)
    if (what === 'ask') {
      if (!read) throw new Stop(409, changed)
      if (refusal) throw new Stop(403, refusal)
      return this.passkeys.askYes(me, read.text)
    }
    const yes = await this.passkeys.yes(me, said), signed = sheetsOf(request).find(s => s.text === yes.what)
    if (!signed) throw new Stop(409, changed)
    if (refusal) throw new Stop(403, refusal)
    this.keep.answered({ request: request.id, digest: signed.digest, head: request.head, account: me, standIn: yes.standIn, answer: 'yes', reason: '' }, yes.what, yes.proof)
    const now = await this.#settle(request)
    return { say: now?.state !== 'passes' ? `Your yes is kept. ${now?.title ?? ''}`.trim() : byHand(request) ? 'Yes. Now it can be merged on GitHub. Nobody does that by itself.' : 'Yes. It goes on now, and you can close this page.' }
  }

  /** The yes is kept already. When GitHub does not answer now, the next round does the rest. */
  async #settle(request: Seen['request']): Promise<Seen | undefined> {
    try { const seen = request.ask ? await this.desk.ask(request.ask) : request.afterwards ? await this.desk.afterwards(request.repository, request.head) : await this.desk.one(request.repository, request.number); if (seen) await this.desk.settle(seen); void this.letters(); return seen } catch (error) { console.error(`${request.id}: ${(error as Error).message}`); return undefined }
  }

  listen(): Promise<ReturnType<typeof createServer>> {
    const [host, port] = this.settings.listen.split(':'), server = createServer((q, a) => void this.handle(q, a))
    server.headersTimeout = 10_000; server.requestTimeout = 20_000
    server.keepAliveTimeout = 65 * 60_000                       // longer than the door in front of us keeps a quiet connection. Node closes one after five seconds, and a yes that is sent just then is lost
    return new Promise(done => server.listen(Number(port), host, () => done(server)))
  }
}

/** Addresses with the name that a repository had before, or with the name of its app, stand in mails, issues and bookmarks. They lead on to the one of today. */
function newAddress(company: Company, path: string): string | undefined {
  const [, name = '', rest] = /^\/requests\/([a-z0-9-]+)\/(\d+|[0-9a-f]{40})$/.exec(path) ?? [], app = rest ? appNamed(company, name) : undefined
  return app && app.repository !== name ? `/requests/${app.repository}/${rest}` : undefined
}

async function body(q: IncomingMessage): Promise<any> {
  let text = ''
  for await (const part of q) { text += part; if (text.length > 65_536) throw new Stop(413, 'This is too long.') }
  try { return JSON.parse(text || '{}') } catch { throw new Stop(400, 'This is no JSON.') }
}

if (import.meta.main) {
  const settings = JSON.parse(readFileSync(process.argv[2] ?? '/etc/approval/settings.json', 'utf8')) as Settings
  const keys = openKeys(settings.keyService, `${settings.secrets}/approval.password`)
  const github = new GitHub({ organisation: settings.organisation, jwt: appJwt(settings.app, signAsApp(keys)), ...(settings.github ? { address: settings.github } : {}) })
  const store = new Registry(settings.store, { user: 'approval', password: readFileSync(`${settings.secrets}/store.password`, 'utf8').trim() })
  const check = proofChecker({ trust: new URL('trusted_root.json', here).pathname, gh: '/opt/gh/bin/gh' })
  const approval = new Approval(settings, {
    github, seed: readFileSync(`${settings.secrets}/stand-in.seed`, 'utf8').trim(), pave: openPave(settings.api, signCall(keys)),
    production: a => production({ github, numbers: app => a.desk.numbers(app), keep: a.keep, address: settings.address, store, key: inTime(openBao(settings.keyService, 'permit', keys.token), github.clock), check, organisation: settings.organisation, app: settings.app, ...(settings.lookTool ? { lookTool: settings.lookTool } : {}) }),
  })
  await approval.listen()
  console.log(`The approval service listens on ${settings.listen}`)
  for (let n = 0; ; n++) {
    await approval.round(n % 2 !== 0).catch(error => console.error(`a round did not end: ${error.message}`))
    await new Promise(done => setTimeout(done, 15_000))
  }
}
