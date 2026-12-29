// The desk: it looks at the open pull requests, asks the judge, and sets the check `approval`. After a yes come the permit, the check and the letter to Pave, in this order.
import { isRobot, namesOf } from '@pavedroads/company-specs/words'
import type { Around, World } from './world.ts'
import type { GitHub, Rights } from './github.ts'
import { type Verdict, isRehearsal, judge, mayNot } from './judge.ts'
import { type Answer, type Earlier, type Keep, kept } from './keep.ts'
import { askRequest } from './asks.ts'
import { type Cell, type Request, type Pull, digestsOf, isPractice, readCommit, readRequest, recordIn, sheetsOf } from './requests.ts'
import { toOutside } from './app-file.ts'
import { newSince, plain } from './sheet.ts'
import { checkOf } from './table.ts'
import { type App, appNamed, asWeCallThem, type Company, shortName, speaksFor } from './company.ts'
import { list } from './words.ts'

/** `again`: whose yes was for something else, so they are asked again. */
export type Seen = { request: Request, verdict: Verdict, answers: Answer[], again: Earlier[], world: World, proofs: Proof[], state: 'waits' | 'passes' | 'no', title: string, at: number }
/** A pull request that is over. `head`: its last commit. `merged`: when. `title`: what we said when we let it in. */
export type Gone = { id: string, url: string, head: string, merged?: string, title?: string, record?: string }
/** One thing we looked at ourselves, and what we found. `holds`: nothing goes on before it is right, and `says` is a whole sentence. */
export type Proof = { what: string, says: string, holds: boolean, missing?: true }          // missing: two people can stand in for it
export type Production = { look: (request: Request, world: World) => Promise<Proof[]>, own: (cell: Cell, world: World) => Promise<Proof[]>, back: (cell: Cell) => Promise<string | undefined>, permit: (seen: Seen) => Promise<string>, answer: (seen: Seen) => Promise<object>, practice: (request: Request) => Promise<boolean>, version?: (request: Request, world: World, person?: boolean) => Promise<Proof[]> }
type Options = {
  github: GitHub, keep: Keep, around: Around, organisation: string, app: number, address: string
  asker?: (record: string) => string | undefined
  production?: Production
  everywhere?: boolean                   // false: tools and lists wait for their yes only when Pave opened the pull request
  aloneWithoutKey?: boolean              // while one real person builds this alone, their own work in our own repositories needs no touch
  hurry?: { covers: (request: Request, company: Company) => void }          // what one of Security has decided in a hurry (hurry.ts)
  log?: (line: string) => void
}
const WRITE: Rights = { checks: 'write', contents: 'read' }

/** GitHub needs a quarter of a second for an answer, and a round has hundreds of questions. So four things are looked at side by side. More would soon be too many for GitHub, which counts them by the minute. */
async function each<T>(all: T[], look: (one: T) => Promise<void>): Promise<void> {
  const rest = all.values()
  await Promise.all(Array.from({ length: 4 }, async () => { for (const one of rest) await look(one) }))
}

export class Desk {
  readonly #o: Options
  /** By the name that stands in our memory (`kept`), so a request stays the same one when its repository gets another name. */
  readonly open = new Map<string, Seen>()
  /** Our repositories, as GitHub calls them, each with its number there. */
  #there: { name: string, id: number }[] = []
  #listed = 0
  /** Requests that have every yes and no signature of ours yet, and why, in a sentence. */
  readonly #unsigned = new Map<string, string>()
  constructor(options: Options) { this.#o = options }

  /** One round. `quick`: only where Pave may wait for us (a release, a line in company-org for a new app, whatever else it has open), and where a yes stands on GitHub that a new commit or another size would take back. */
  async round(quick = false): Promise<void> {
    const { log = console.log } = this.#o, all: { repository: string, pull: Pull }[] = [], repositories = await this.repositories(quick), here = new Set(repositories.map(kept))
    // A repository that was deleted or archived takes its requests along. Nobody lists them any more, so nothing else would end them here.
    for (const [id, { request }] of this.open) if (!request.ask && !here.has(kept(request.repository))) this.open.delete(id)
    const waits = new Set(['platform-deployments', 'company-org', ...[...this.open.values()].filter(s => s.request.change.byPave || s.state === 'passes').map(s => kept(s.request.repository))])
    await each(quick ? repositories.filter(r => waits.has(kept(r))) : repositories, async repository => {
      try { all.push(...(await this.#list(repository)).map(pull => ({ repository, pull }))) } catch (error) { log(`${repository}: ${(error as Error).message}`) }
    })
    // First what has its yes already: whoever merges in the next seconds relies on it.
    const passed = ({ repository, pull }: typeof all[number]): boolean => this.open.get(kept(`${repository}/${pull.number}`))?.state === 'passes'
    await each([...all.filter(passed), ...all.filter(one => !passed(one))], async ({ repository, pull }) => {
      try { await this.settle(await this.see(repository, pull)) } catch (error) { log(`${repository}/${pull.number}: ${(error as Error).message}`) }
    })
    // A yes to a commit that is on main already is kept at once. What follows from it needs GitHub, and GitHub may have been silent in that second. Then it follows here.
    if (!quick) for (const { repository, commit, moved } of (await this.#o.around.now()).strangers) if (!moved && this.#o.keep.past(`${repository}/${commit}`).length) {
      try { const seen = await this.afterwards(repository, commit); if (seen) await this.settle(seen) } catch (error) { log(`${repository}/${commit}: ${(error as Error).message}`) }
    }
  }

  /** Our repositories, by the names in our own list. GitHub is asked once a minute. `had`: what it said last is new enough. */
  async repositories(had = false): Promise<string[]> {
    if (!this.#there.length || (!had && Date.now() - this.#listed >= 60_000)) {
      const all = await this.#o.github.everyRepository(), there = all.filter(r => !r.archived && !r.disabled && r.default_branch === 'main' && !['security-scanning-results'].includes(r.name)).map(({ name, id }) => ({ name, id }))
      // A name that we have not seen: its line came into company-org just before it, and we may have read company-org before that.
      if (there.some(({ name }) => !this.#there.some(had => had.name === name))) this.#o.around.again()
      this.#there = there
      this.#listed = Date.now()
    }
    return asWeCallThem((await this.#o.around.now()).company, this.#there.map(r => r.name))
  }
  /** The repositories that GitHub has under a name of this app, the newest name first. One is as it should be. A name can be given away, a number never. */
  async numbers(app: App): Promise<{ name: string, number: string }[]> { await this.repositories(); return namesOf(app.repository).flatMap(name => this.#there.filter(r => r.name === name).map(r => ({ name, number: String(r.id) }))) }
  /** The repository that somebody means, also by its old name or by the name of its app. Undefined: we have none like that. */
  async #where(name: string): Promise<string | undefined> {
    const all = await this.repositories(), repository = appNamed((await this.#o.around.now()).company, name)?.repository ?? name
    return all.includes(repository) ? repository : undefined
  }
  /** An app of ours, and nothing on GitHub has this name of its repository right now. It may be a name that came into company-org some seconds ago, and we have not read it yet. */
  async away(name: string): Promise<boolean> { return (await this.#o.around.now()).company.apps.has(kept(name)) && await this.#where(name) === undefined }

  /** The open ones of one repository that get our check. The same commit twice: the first pull request counts. */
  async #list(repository: string): Promise<Pull[]> {
    const pulls = await this.#o.github.all(repository, 'pulls?state=open&base=main&sort=created&direction=asc') as Pull[]
    const here = kept(repository)
    for (const id of this.open.keys()) if (id.startsWith(`${here}/`) && !pulls.some(p => `${here}/${p.number}` === id)) this.open.delete(id)
    const ours = pulls.filter(p => this.#ours(repository, p))
    return ours.filter((p, i) => ours.findIndex(o => o.head.sha === p.head.sha) === i)
  }
  // From the first real passkey on, only what came through here counts in these two. So each change there gets its check, whoever opened it.
  #ours = (repository: string, pull: Pull): boolean => this.#o.everywhere === true || repository === 'platform-deployments' || checkOf(repository) === 'app' || isRobot(pull.user, 'platform') || (['company-org', 'security-guardrails'].includes(repository) && this.#o.keep.fact('first key') !== undefined)

  /** The asks of Pave that are no pull request. One that Pave no longer lists is over. */
  async asks(all: unknown[]): Promise<void> {
    const world = await this.#o.around.now(), seen = new Set<string>()
    for (const raw of all.slice(0, 500)) {
      const request = askRequest(raw, world.company)
      if (!request) continue
      seen.add(request.id)
      try { await this.settle(this.judged(request, world, await this.#version(request, world))) } catch (error) { (this.#o.log ?? console.log)(`${request.id}: ${(error as Error).message}`) }
    }
    for (const [id, had] of this.open) if (had.request.ask && !seen.has(id)) this.open.delete(id)
  }
  /** One of them, as it stands this second. */
  async ask(raw: unknown): Promise<Seen | undefined> {
    const world = await this.#o.around.now(), request = askRequest(raw, world.company)
    return request && this.judged(request, world, await this.#version(request, world, true))
  }
  /** What we see ourselves of a new version of a tool. The other asks have nothing that one could look at. */
  #version = async (request: Request, world: World, person = false): Promise<Proof[]> => request.ask?.kind === 'version' && this.#o.production?.version ? this.#o.production.version(request, world, person) : []

  /** Everything about one pull request, asked anew. */
  async see(repository: string, pull: Pull): Promise<Seen> {
    const { github, organisation, keep, production, asker } = this.#o, world = await this.#o.around.now()
    const request = await readRequest({ github, organisation, company: world.company, lists: world.lists, ended: record => keep.fact(`ends ${record}`), ...(asker ? { asker } : {}), ...(production ? { back: production.back } : {}) }, repository, pull)
    const { change } = request, live = request.cell?.environment === 'production', proofs: Proof[] = []
    if (change.goesBack) proofs.push({ what: 'Going back', says: `${request.cell!.version} ran healthy here before`, holds: false })
    // Going back, stopping and starting again bring nothing that main has not named already. So they wait for no proof, and for no store.
    else if (live && !change.pause && production) {
      if (isPractice(change, world.company, request.cell) && !toOutside(change.files[0]!.before, change.files[0]!.after).length && await production.practice(request)) change.practice = true
      proofs.push(...await production.look(request, world))
      change.problems!.push(...proofs.filter(p => p.holds).map(p => p.says))
    } else if (live && !change.pause) change.problems!.push('Nobody here can check the proofs yet')
    // Development and staging need no yes, but they take only what our build made from main of this very app. An app that only stops names nothing new.
    else if (request.cell && !change.pause) {
      proofs.push(...production ? await production.own(request.cell, world) : [{ what: 'Built', says: 'Nobody here can check the proofs yet', holds: true }])
      change.problems!.push(...proofs.filter(p => p.holds).map(p => p.says))
    }
    if (repository === 'company-org' && world.real.length > 1) request.change.leavesOneAlone = this.#o.around.realAfter(world, request.change.files) < 2
    this.#o.hurry?.covers(request, world.company)
    return this.judged(request, world, proofs)
  }

  judged(request: Request, world: World, proofs: Proof[]): Seen {
    const answers = this.#o.keep.answers(request.id, ...digestsOf(request))
    const verdict = judge(request.change, world.company, this.facts(world, answers, request))
    const no = answers.filter(a => a.answer === 'no')
    // What was let in once stays let in, for exactly this commit: the merge may take a minute.
    const unsigned = verdict.state === 'passes' ? this.#unsigned.get(`${request.id} ${request.sheet.digest}`) : undefined
    const again = verdict.needs.some(n => n.by.length < n.count) ? this.#o.keep.earlier(request.id, ...digestsOf(request)).filter(e => !e.taken) : []
    const seen: Seen = {
      request, verdict, answers, world, proofs, at: Date.now(), state: no.length ? 'no' : unsigned ? 'waits' : verdict.state, again,
      title: no.length ? `${list(no.map(a => shortName(world.company, a.account)), 'and')} said no: ${no.at(-1)!.reason}` : unsigned ?? `${again.length ? `It has changed since ${list(again.map(e => shortName(world.company, e.account)), 'and')} said yes. ` : ''}${verdict.title}`,
    }
    this.open.set(kept(request.id), seen)
    return seen
  }

  // A commit that went past us has no pull request, and nobody has checked it. So it needs a key, always.
  /** `withoutKey`: our own check has to say yes in the place of a key. While no version of it counts, nobody waits for it (`ownCheck`), so then the key is needed. */
  facts = (world: World, answers: Answer[], { afterwards, repository }: Pick<Request, 'afterwards' | 'repository'>) => ({ yeses: answers.filter(a => a.answer === 'yes').map(a => ({ account: a.account, standIn: a.standIn })), real: world.real, alone: world.alone, people: world.lists.people, touches: world.lists.touches, withoutKey: this.#o.aloneWithoutKey === true && !afterwards && Boolean(world.lists.versions[checkOf(repository)]?.length) })

  /** One request by its number, as it stands on GitHub this second. */
  async one(name: string, number: number): Promise<Seen | undefined> {
    const repository = await this.#where(name)
    if (!repository) return undefined
    const { status, json } = await this.#o.github.get(repository, `pulls/${number}`, { missing: true })
    if (status === 404 || json.state !== 'open' || json.base.ref !== 'main') return undefined
    return this.see(repository, json)
  }
  /** What came of a request that is not open any more. Undefined: it is open, or GitHub has none with this number. */
  async gone(name: string, number: string): Promise<Gone | undefined> {
    const repository = await this.#where(name)
    if (!repository || !/^\d{1,9}$/.test(number)) return undefined
    const { status, json } = await this.#o.github.get(repository, `pulls/${number}`, { missing: true })
    return status === 404 || json.state === 'open' ? undefined : this.#over(repository, json)
  }
  #over(repository: string, { number, html_url: url, merged_at: merged, head, user, body }: Pull): Gone {
    const title = this.#o.keep.wasLetIn(repository, number, head.sha)?.title, record = isRobot(user, 'platform') ? recordIn(body) : undefined
    return { id: `${repository}/${number}`, url, head: head.sha, ...(merged ? { merged } : {}), ...(title ? { title } : {}), ...(record ? { record } : {}) }
  }
  /** The pull request of a run record that no round has met yet, or that is over. Pave names its branch after the record. */
  async byRecord(record: string, app?: string): Promise<Seen | Gone | undefined> {
    const { github, organisation } = this.#o
    let over: Gone | undefined
    for (const name of new Set(['platform-deployments', 'company-org', 'security-guardrails', app ?? ''])) {
      const repository = await this.#where(name)
      if (!repository) continue
      for (const pull of (await github.get(repository, `pulls?state=all&base=main&head=${organisation}:pave/${record}&per_page=5`)).json) {
        if (pull.state === 'open') return this.see(repository, pull as Pull)
        if (!over?.merged) over = this.#over(repository, pull)
      }
    }
    return over
  }
  /** A change that is on main and never had its yes. */
  async afterwards(name: string, commit: string): Promise<Seen | undefined> {
    const repository = await this.#where(name)
    if (!repository) return undefined
    const { github, organisation } = this.#o, world = await this.#o.around.now(), request = await readCommit({ github, organisation, company: world.company, lists: world.lists }, repository, commit)
    return request && this.judged(request, world, [])
  }
  /** The open pull request of a run record. */
  record(record: string): Seen | undefined { return [...this.open.values()].find(s => s.request.record === record) }

  /** May this person say yes here? Undefined: yes, they may. */
  mayNot(seen: Seen, account: string, standIn: boolean): string | undefined {
    if (seen.state === 'no' && (!seen.verdict.needs.length || !seen.answers.some(a => a.account === account && a.answer === 'no'))) return `${seen.title}. A new commit asks everybody again.`
    if (seen.request.repository === 'platform-deployments' && seen.verdict.problems.length) return `No. ${seen.verdict.problems.join('. ')}.`
    return mayNot(seen.request.change, seen.world.company, this.facts(seen.world, seen.answers, seen.request), { account, standIn })
  }
  /** Whoever could give a yes can also say no, and so can everybody of the team that is asked. */
  maySayNo = (seen: Seen, account: string, standIn: boolean): boolean => !this.mayNot(seen, account, standIn) || seen.verdict.needs.some(n => n.from.some(name => speaksFor(seen.world.company, account, standIn, name)))

  async settle(seen: Seen): Promise<void> {
    const { request, verdict } = seen, { keep, production } = this.#o
    if (seen.state === 'waits' && verdict.state === 'passes') Object.assign(seen, { state: 'passes', title: verdict.title })          // only our signature was missing. Now it is tried once more
    if (request.afterwards) {
      this.open.delete(kept(request.id))
      if (seen.state === 'passes') { keep.setFact(`agreed ${kept(request.repository)} ${request.head}`, seen.title); this.#o.around.again() }
      return
    }
    if (request.ask) {
      if (seen.state === 'waits' || keep.fact(`answered ${request.id}`)) return
      const more = seen.state === 'passes' && production ? await this.#signed(seen, () => production.answer(seen)) : {}
      if (!more) return
      this.#tell(seen, more)
      if (seen.state === 'passes' && request.ask.kind === 'retire') keep.setFact(`ends ${request.id}`, request.ask.app)       // Pave now takes its files out, and marks its line. Nobody is asked again
      keep.setFact(`answered ${request.id}`, seen.state)
      ;(this.#o.log ?? console.log)(`${request.id}: ${seen.title}`)
      return
    }
    if (seen.state === 'passes' && request.cell?.environment === 'production' && production && !keep.permit(request.id, request.sheet.digest) && !request.change.goesBack && !request.change.pause && !request.change.practice) {
      const permit = await this.#signed(seen, () => production.permit(seen))
      if (permit) keep.setPermit(request.id, request.sheet.digest, permit)
    }
    const conclusion = seen.state === 'no' ? 'failure' : seen.state === 'waits' ? undefined : verdict.note ? 'neutral' : 'success'
    if (!await this.#check(request, conclusion, seen.title, this.#summary(seen)) || seen.state === 'waits') return
    if (seen.state === 'passes') keep.letIn(request.repository, request.number, request.head, seen.title)
    this.#tell(seen)
  }

  /** Everybody said yes, and we can't sign: our clock is wrong, the key service or our store is silent. Then it waits and says why, and each round tries again. Nobody touches twice for that. */
  async #signed<T>(seen: Seen, sign: () => Promise<T>): Promise<T | undefined> {
    const key = `${seen.request.id} ${seen.request.sheet.digest}`
    try { const out = await sign(); this.#unsigned.delete(key); return out } catch (error) {
      const said = plain((error as Error).message, 160).replace(/[.\s]+$/, ''), why = /fetch failed|abort|timeout|timed out|ECONN|socket|terminated/i.test(said) ? 'the key service or our store does not answer' : said
      seen.state = 'waits'
      seen.title = `Everybody said yes. The permit is not signed yet: ${why}. It goes on by itself, and nobody has to say yes again.`
      this.#unsigned.set(key, seen.title)
      ;(this.#o.log ?? console.log)(`${seen.request.id}: no permit. ${said}`)
      return undefined
    }
  }

  #tell(seen: Seen, more: object = {}): void {
    const { request: { record }, verdict, answers, world } = seen
    if (!record) return
    // A yes that somebody still had to give for nothing, such as a file for staging, has nobody behind it.
    const by = [...new Set(answers.map(a => world.company.accounts.get(a.account) ?? a.account))]
    this.#o.keep.tell(record, { record, answer: seen.state === 'no' ? 'no' : 'yes', by, ...(verdict.note === 'rehearsal' || verdict.note === 'no second person' ? { note: verdict.note } : {}), ...(seen.state === 'no' ? { reason: answers.findLast(a => a.answer === 'no')!.reason } : {}), ...more })
  }

  #summary({ request, verdict, proofs, again, world }: Seen): string {
    const fresh = (e: Earlier): string => { const { now, gone } = newSince(e.text, ...sheetsOf(request)), all = [...now, ...gone.map(l => `gone: ${l}`)]; return `New since ${shortName(world.company, e.account)} said yes: ${all.length ? `${all.slice(0, 5).join('; ')}${all.length > 5 ? `; and ${all.length - 5} more` : ''}` : 'the commit. What this page names is the same'}` }
    const lines = [...again.map(fresh), ...proofs.map(p => p.holds || p.missing ? p.says : `${p.what}: ${p.says}`), ...verdict.needs.map(n => `${n.count > 1 ? `${n.count} people` : 'One person'} ${n.id.startsWith('line') || n.id === 'security' || n.id === 'guard' ? 'who did not write it ' : ''}${n.by.length >= n.count ? 'said yes' : 'still to say yes'}`),
      ...(verdict.state === 'passes' && verdict.note === 'no second person' && !verdict.needs.length ? ['One real person builds this alone so far. What they write in our own repositories needs no passkey meanwhile, and a release still does'] : [])]
    return [`The yes is given on [our own page](${this.#o.address}/requests/${request.id}), with a passkey. "Approve" here on GitHub counts as a comment.`, '', ...lines.map(l => `- ${quiet(l)}`)].join('\n')
  }

  /** False: too late, it has gone in already. */
  async #check(request: Request, conclusion: string | undefined, title: string, summary: string): Promise<boolean> {
    const { github, keep, address } = this.#o, { repository, head } = request
    const body = { name: 'approval', head_sha: head, details_url: `${address}/requests/${request.id}`, ...(conclusion ? { status: 'completed', conclusion } : { status: 'in_progress' }), output: { title: flat(title).slice(0, 250), summary } }
    const said = JSON.stringify(body), had = keep.check(repository, head)
    if (had?.said === said) return true
    // What was let in is asked again only while the pull request is open. After the merge its branch is gone, and with it everything that we would judge by.
    if (had && letIn(had.said) && !letIn(said)) {
      const { json } = await github.get(repository, `pulls/${request.number}`, { missing: true })
      if (json?.state !== 'open') return false
      keep.stop(repository, request.number, head)
    }
    // A check that has ended is not opened again: a new one takes its place.
    const again = had && !had.said.includes('"status":"completed"')
    const { id } = again ? await github.send('PATCH', repository, `check-runs/${had.id}`, body, WRITE) : await github.send('POST', repository, 'check-runs', body, WRITE)
    keep.setCheck(repository, head, id, said)
    ;(this.#o.log ?? console.log)(`${request.id} ${head.slice(0, 7)}: ${conclusion ?? 'waits'}. ${title}`)
    return true
  }

  rehearsal = (seen: Seen): boolean => isRehearsal(seen.request.change, seen.world.company)
}

const letIn = (check: string): boolean => /"conclusion":"(success|neutral)"/.test(check)

/** A title on GitHub is plain text. No name rings a bell there. */
export const flat = (text: string): string => plain(text, 2000).replace(/@/g, '(at)')
/** Text on a page of GitHub: no name rings a bell there, and nothing becomes a link or a heading. */
export const quiet = (text: string): string => flat(text).replace(/([\\`*_{}[\]<>#|~])/g, '\\$1')
