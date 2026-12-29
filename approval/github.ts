// GitHub, asked as the App `approval`. The key of the App never comes here: the key service signs, and GitHub gives a token for one repository and one hour.
import { Clock } from './clock.ts'

export type Rights = Record<string, 'read' | 'write'>
/** `next`: a list without page numbers goes on there. */
export type Answer = { status: number, json: any, text: string, same: boolean, next?: string }

const NEWEST = '2022-11-28'
export class Said extends Error {
  readonly status: number
  constructor(message: string, status: number) { super(message); this.status = status }
}

export class GitHub {
  readonly #address: string
  readonly #organisation: string
  readonly #jwt?: () => Promise<string>
  readonly #give: (repository: string, rights: Rights) => Promise<{ token: string, expires_at: string }>
  readonly #tokens = new Map<string, { token: string, until: number }>()
  readonly #known = new Map<string, { mark: string, answer: Answer }>()
  readonly #none = new Map<string, number>()
  /** When we asked about a commit for the first time. */
  readonly #met = new Map<string, number>()
  #installation = 0
  /** What is left of our questions for this hour. */
  left = 5000
  /** What time it is there. */
  readonly clock = new Clock()
  /** What a repository can be called there right now, the likeliest name first. Whoever knows our list of apps says it (`onGitHub` in company.ts). */
  names: (repository: string) => string[] = repository => [repository]

  /** `jwt` is the pass of the App itself. Whoever may not have it brings `give`, and gets its tokens from somebody else (counter.ts). */
  constructor(options: { address?: string, organisation: string, jwt?: () => Promise<string>, give?: (repository: string, rights: Rights) => Promise<{ token: string, expires_at: string }> }) {
    this.#address = options.address ?? 'https://api.github.com'
    this.#organisation = options.organisation
    this.#jwt = options.jwt
    this.#give = options.give ?? ((repository, rights) => this.make(repository, rights))
  }

  async #ask(method: string, path: string, authorization: string, body?: object, headers: Record<string, string> = {}): Promise<Response> {
    const answer = await fetch(path.startsWith('http') ? path : `${this.#address}${path}`, {
      method, signal: AbortSignal.timeout(20_000), ...(body ? { body: JSON.stringify(body) } : {}),
      headers: { accept: 'application/vnd.github+json', 'x-github-api-version': NEWEST, 'user-agent': 'pavedroads', authorization, ...headers },
    })
    const left = answer.headers.get('x-ratelimit-remaining')
    if (left) this.left = Number(left)
    this.clock.hear(answer.headers.get('date'))
    return answer
  }

  /** For one repository, or for a few public questions about the organisation when no repository is named. `name`: what GitHub calls the repository now.
   *  GitHub gives a token only for the name of today. So the first name with a token is the right one, and the question goes to that one too. */
  async token(repository: string, rights: Rights): Promise<{ token: string, name: string }> {
    const names = this.names(repository)
    let no: unknown
    for (const name of names) {
      const key = `${name} ${JSON.stringify(rights)}`, had = this.#tokens.get(key)
      if (had && had.until > Date.now()) return { token: had.token, name }
      if ((this.#none.get(key) ?? 0) > Date.now()) continue
      try {
        const said = await this.#give(name, rights)
        this.#tokens.set(key, { token: said.token, until: Date.parse(said.expires_at) - 600_000 })
        return { token: said.token, name }
      } catch (error) {
        if (!(error instanceof Said) || error.status !== 422) throw error
        no ??= error
        if (names.length > 1) this.#none.set(key, Date.now() + 10_000)        // it comes within a minute, so we ask for it again soon, and not with each question
      }
    }
    throw no ?? new Said(`GitHub has no ${repository} for us right now`, 422)
  }

  /** Asks GitHub for a token, with the pass of the App. */
  async make(repository: string, rights: Rights): Promise<{ token: string, expires_at: string }> {
    if (!this.#jwt) throw new Said('This program has no pass of the App', 0)
    const app = `Bearer ${await this.#jwt()}`
    if (!this.#installation) {
      const answer = await this.#ask('GET', '/app/installations', app), all = await answer.json() as any
      const ours = Array.isArray(all) ? all.find(i => i.account?.login === this.#organisation) : undefined
      if (!ours) throw new Said(`GitHub does not know our App: ${answer.status}`, answer.status)
      this.#installation = ours.id
    }
    const answer = await this.#ask('POST', `/app/installations/${this.#installation}/access_tokens`, app, { ...(repository ? { repositories: [repository] } : {}), permissions: rights })
    const said = await answer.json() as any
    if (!answer.ok) throw new Said(`GitHub gives no token for ${repository}: ${answer.status} ${String(said.message).slice(0, 200)}`, answer.status)
    return said
  }

  /** Asks only for what is new: GitHub answers "the same as before" for nothing. */
  async get(repository: string, path: string, options: { accept?: string, rights?: Rights, missing?: true } = {}): Promise<Answer> {
    const { token, name } = await this.token(repository, options.rights ?? READ)
    const address = path.startsWith('/') ? path : `/repos/${this.#organisation}/${name}/${path}`, key = `${options.accept ?? ''} ${address}`, known = this.#known.get(key)
    const answer = await this.#ask('GET', address, `Bearer ${token}`, undefined, { ...(options.accept ? { accept: options.accept } : {}), ...(known ? { 'if-none-match': known.mark } : {}) })
    if (answer.status === 304 && known) return { ...known.answer, same: true }
    const text = await answer.text()
    if (!answer.ok && !(options.missing && [404, 422].includes(answer.status))) throw new Said(`GitHub answers ${answer.status} to ${address}: ${text.slice(0, 200)}`, answer.status)
    const next = /[?&]after=([^&>]+)[^>]*>; rel="next"/.exec(answer.headers.get('link') ?? '')?.[1]
    const out: Answer = { status: answer.status, text, json: options.accept?.includes('raw') || !text ? undefined : JSON.parse(text), same: false, ...(next ? { next } : {}) }
    const mark = answer.headers.get('etag')
    if (mark && answer.ok) {
      if (this.#known.size > 3000) this.#known.clear()
      this.#known.set(key, { mark, answer: out })
    }
    return out
  }

  /** All pages of a list. More than `most` entries is an error, never a short list. */
  async all(repository: string, path: string, options: { rights?: Rights, in?: string, most?: number } = {}): Promise<any[]> {
    const out: any[] = [], most = options.most ?? 1000
    for (let page = 1; ; page++) {
      const { json } = await this.get(repository, `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`, options), some = options.in ? json[options.in] : json
      out.push(...some)
      if (some.length < 100) return out
      if (out.length >= most) throw new Said(`${path} has more than ${most} entries`, 0)
    }
  }

  /** The pull requests that ended as this commit on main, or on any branch with `anywhere`. For some seconds after a merge GitHub does not find them by the commit. So for the first two minutes we also look through the 50 closed ones that changed last: there each merge that we measured stood within a second.
   *  After that the first answer knows it or nobody does, and nothing waits for the second one any more. */
  async mergedAs(repository: string, commit: string, anywhere = false): Promise<any[]> {
    const those = async (path: string): Promise<any[]> => ((await this.get(repository, path)).json as any[]).filter(p => p.merge_commit_sha === commit && (anywhere || p.base?.ref === 'main') && p.merged_at)
    if (this.#met.size > 3000) this.#met.clear()
    if (!this.#met.has(commit)) this.#met.set(commit, Date.now())
    const first = await those(`commits/${commit}/pulls`)
    return first.length || Date.now() - this.#met.get(commit)! > 120_000 ? first : those('pulls?state=closed&base=main&sort=updated&direction=desc&per_page=50')
  }

  /** Every repository that this App may see. */
  async everyRepository(): Promise<{ id: number, name: string, archived: boolean, disabled: boolean, private: boolean, default_branch: string }[]> {
    const out: any[] = [], token = `Bearer ${(await this.token('', { metadata: 'read' })).token}`
    for (let page = 1; ; page++) {
      const answer = await this.#ask('GET', `/installation/repositories?per_page=100&page=${page}`, token), said = await answer.json() as any
      if (!answer.ok) throw new Said(`GitHub does not list our repositories: ${answer.status}`, answer.status)
      out.push(...said.repositories)
      if (said.repositories.length < 100) return out
    }
  }

  async send(method: 'POST' | 'PATCH', repository: string, path: string, body: object, rights: Rights): Promise<any> {
    const { token, name } = await this.token(repository, rights)
    const answer = await this.#ask(method, `/repos/${this.#organisation}/${name}/${path}`, `Bearer ${token}`, body), text = await answer.text()
    if (!answer.ok) throw new Said(`GitHub answers ${answer.status} to ${method} ${path}: ${text.slice(0, 300)}`, answer.status)
    return JSON.parse(text)
  }

  /** Opens an issue for these accounts. GitHub refuses the whole issue when one of them can't get it: it has another name there by now, or it has not come in yet. Then the issue goes out to the others, because an alarm counts more than whose it is.
   *  Whoever can't get it loses the at sign in the text too: by now it would call a stranger who has that name. */
  async issue(repository: string, { assignees = [], ...issue }: { title: string, body: string, labels?: string[], assignees?: string[] }, rights: Rights): Promise<{ number: number }> {
    const open = (people: string[], body: string): Promise<{ number: number }> => this.send('POST', repository, 'issues', { ...issue, body, ...(people.length ? { assignees: people } : {}) }, rights)
    try { return await open(assignees, issue.body) } catch (error) {
      if (!assignees.length || !(error instanceof Said) || error.status !== 422) throw error
      // GitHub does not say whom it means, so each one is asked for alone. It says nothing? Then the issue goes out to nobody, and not never.
      const here = await Promise.all(assignees.map(name => this.get(repository, `assignees/${name}`, { rights, missing: true }).then(({ status }) => status === 204, () => undefined)))
      const gone = assignees.filter((_, n) => here[n] === false)
      return open(gone.length ? assignees.filter((_, n) => here[n]) : [], gone.reduce((text, name) => text.replaceAll(new RegExp(`@${name}(?![a-z0-9-])`, 'gi'), name), issue.body))
    }
  }

  /** The text of a file at one commit. Undefined: there is none. */
  async file(repository: string, path: string, ref: string): Promise<string | undefined> {
    const { status, text } = await this.get(repository, `contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${ref}`, { accept: 'application/vnd.github.raw+json', missing: true })
    return status !== 200 ? undefined : text
  }
}

export const READ: Rights = { contents: 'read', pull_requests: 'read', checks: 'read' }

/** The App's own pass for GitHub, good for five minutes, signed by the key service. */
export function appJwt(app: number, sign: (bytes: Buffer) => Promise<Buffer>): () => Promise<string> {
  const text = (data: object): string => Buffer.from(JSON.stringify(data)).toString('base64url')
  return async () => {
    const now = Math.floor(Date.now() / 1000), paper = `${text({ alg: 'RS256', typ: 'JWT' })}.${text({ iat: now - 30, exp: now + 300, iss: String(app) })}`
    return `${paper}.${(await sign(Buffer.from(paper))).toString('base64url')}`
  }
}
