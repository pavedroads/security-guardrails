// A small GitHub for tests: repositories, branches, commits as whole trees, pull requests, runs, checks and issues. It answers what the approval service asks, and nothing else.
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { buildHome } from '@pavedroads/company-specs/words'
import type { Account } from '../requests.ts'
import { checkOf } from '../table.ts'
import { account } from './people.ts'

type Tree = Record<string, string>
type Commit = { sha: string, tree: Tree, parent?: string, date: string, message?: string, pen?: Account, unsigned?: true }      // pen: who wrote it down, when a test wants another one. unsigned: GitHub's signature is missing
export type Repo = { id: number, commits: Map<string, Commit>, branches: Record<string, string>, activity: any[], pulls: any[], runs: any[], checks: any[], issues: any[], proofs: Record<string, any[]>, events: Record<number, any[]>, private?: boolean, born?: Record<string, string> }
/** The version of the shared build that every test begins with. */
export const BUILD = 'v1.3.0'
/** The first name of the shared build, up to v1.1.0. It goes when nothing in production was signed under it any more. */
export const FIRST_HOME = 'workflows'
/** The file with our own check, as every repository has it. */
export const ci = (file: string, beside = ''): string => `on: {pull_request: {}}\njobs:\n  ours: {uses: pavedroads/${buildHome(BUILD)}/.github/workflows/${file}.yml@${BUILD}${beside}}\n`
const sha = (text: string): string => createHash('sha1').update(text).digest('hex')
const who = (actor: string | Account): Account => typeof actor === 'string' ? account(actor) : actor

export class FakeGitHub {
  repos = new Map<string, Repo>()
  /** Names that a repository had before, and the one it has now. */
  moved = new Map<string, string>()
  asked: string[] = []
  /** Names that GitHub gives no issue to: the account has another name by now, or never came in. It refuses the whole issue then. */
  unknown = new Set<string>()
  /** For some seconds after a merge GitHub names no pull request for the new commit, as seen on 28 December 2026. */
  late = false
  down = false
  /** These questions get no answer, and all others do. */
  broken?: RegExp
  /** The next question like this one is answered at once, and the answer arrives only when the time has come. */
  held?: { question: RegExp, until: Promise<unknown> }
  /** What it still calls main in a repository, while its answers come late. */
  older = new Map<string, string>()
  /** Without pages it shows no more commits than this between two, and always the newest. */
  newest = 250
  /** How many milliseconds an answer takes, and how many questions were on their way at the same time. */
  slow = 0
  most = 0
  #now = 0
  // It tells the time of its test, also where a test sets the clock: clock.ts compares the two.
  #server = createServer(async (q, a) => {
    this.most = Math.max(this.most, ++this.#now)
    a.on('close', () => { this.#now-- }).setHeader('date', new Date().toUTCString())
    if (this.slow) await new Promise(done => setTimeout(done, this.slow))
    void this.#answer(q, a)
  })
  address = ''
  #n = 0

  async start(t: { after: (f: () => void) => void }): Promise<this> {
    await new Promise<void>(done => this.#server.listen(0, '127.0.0.1', done))
    this.address = `http://127.0.0.1:${(this.#server.address() as any).port}`
    t.after(() => { this.#server.close(); this.#server.closeAllConnections() })
    return this
  }
  repo(name: string, tree: Tree = {}): Repo {
    const had = this.repos.get(name)
    if (had) return had
    const repo: Repo = { id: ++this.#n, commits: new Map(), branches: {}, activity: [], pulls: [], runs: [], checks: [], issues: [], proofs: {}, events: {} }
    this.repos.set(name, repo)
    this.push(name, 'main', 'the-beginning', { '.github/workflows/ci.yml': ci(checkOf(name)), ...tree })
    return repo
  }
  /** Another name for a repository. GitHub leads everybody on from the old one, and gives a pass for the new one only. */
  rename(from: string, to: string) {
    const repo = this.repos.get(from)!, name = (one: any): void => { if (one?.full_name === `pavedroads/${from}`) one.full_name = `pavedroads/${to}` }
    this.repos.delete(from); this.repos.set(to, repo); this.moved.set(from, to)
    for (const p of repo.pulls) { name(p.head.repo); name(p.base.repo); p.html_url = p.html_url.replace(`/${from}/`, `/${to}/`) }
    for (const r of repo.runs) name(r.head_repository)
  }
  /** A commit on a branch, sent by this account. A file that is undefined goes. */
  push(name: string, branch: string, actor: string | Account, change: Record<string, string | undefined>, at = new Date(), message?: string): string {
    const repo = this.repos.get(name)!, before = repo.branches[branch], parent = before ?? repo.branches.main
    const tree: Tree = { ...(parent ? repo.commits.get(parent)!.tree : {}) }
    for (const [path, text] of Object.entries(change)) if (text === undefined) delete tree[path]; else tree[path] = text
    const id = sha(`${name} ${this.#n++} ${JSON.stringify(tree)}`)
    repo.commits.set(id, { sha: id, tree, ...(parent ? { parent } : {}), date: at.toISOString(), ...(message ? { message } : {}) })
    repo.branches[branch] = id
    repo.activity.unshift({ activity_type: before ? 'push' : 'branch_creation', actor: who(actor), before: before ?? '0'.repeat(40), after: id, ref: `refs/heads/${branch}`, timestamp: at.toISOString() })
    for (const p of repo.pulls) if (p.head.ref === branch && p.state === 'open') p.head.sha = id
    return id
  }
  pull(name: string, branch: string, opener: string | Account, more: any = {}): number {
    const repo = this.repos.get(name)!, number = repo.pulls.length + 1, here = { id: repo.id, full_name: `pavedroads/${name}` }
    repo.pulls.push({ number, state: 'open', draft: false, title: 'A change', body: '', labels: [], html_url: `https://github.com/pavedroads/${name}/pull/${number}`, user: who(opener), head: { ref: branch, sha: repo.branches[branch], repo: { ...here } }, ...more, base: { ref: 'main', ...more.base, repo: { ...here } } })
    return number
  }
  green(name: string, head: string, file: 'app' | 'tool' | 'repository', version = BUILD, more: any = {}) {
    const repo = this.repos.get(name)!, [branch] = Object.entries(repo.branches).find(([, id]) => id === head) ?? []
    repo.runs.push({ id: ++this.#n, head_sha: head, head_branch: branch, head_repository: { id: repo.id, full_name: `pavedroads/${name}` }, created_at: new Date().toISOString(), event: 'pull_request', path: '.github/workflows/ci.yml', status: 'completed', conclusion: 'success', referenced_workflows: [{ path: `pavedroads/${buildHome(version)}/.github/workflows/${file}.yml@${version}`, ref: `refs/tags/${version}` }], ...more })
  }
  /** Squash and merge, as we do. Gives back the commit on main. */
  merge(name: string, number: number, actor = 'pavedroads-platform[bot]'): string {
    const repo = this.repos.get(name)!, p = repo.pulls[number - 1], head = repo.commits.get(p.head.sha)!.tree
    const change = Object.fromEntries([...new Set([...Object.keys(repo.commits.get(repo.branches.main!)!.tree), ...Object.keys(head)])].map(path => [path, head[path]]))
    p.state = 'closed'; p.merged_at = new Date().toISOString(); p.merge_commit_sha = this.push(name, 'main', actor, change)
    return p.merge_commit_sha
  }
  /** GitHub takes the branch away after a merge, when the repository is set like ours. */
  drop(name: string, branch: string, actor: string | Account) {
    const repo = this.repos.get(name)!, head = repo.branches[branch]!
    delete repo.branches[branch]
    repo.activity.unshift({ activity_type: 'branch_deletion', actor: who(actor), before: head, after: '0'.repeat(40), ref: `refs/heads/${branch}`, timestamp: new Date().toISOString() })
  }
  check(name: string, head: string): any { return this.repos.get(name)!.checks.filter(c => c.head_sha === head && c.name === 'approval').at(-1) }

  async #answer(q: any, a: any): Promise<void> {
    let text = ''; for await (const part of q) text += part
    const url = new URL(q.url, 'http://x'), body = text ? JSON.parse(text) : undefined, query = url.searchParams
    this.asked.push(`${q.method} ${q.url}`)
    const held = this.held?.question.test(q.url) ? this.held.until : undefined
    if (held) this.held = undefined
    const answer = (status: number, json: unknown, more: object): void => { const said = typeof json === 'string' ? json : JSON.stringify(json), mark = `"${sha(said)}"`; q.headers['if-none-match'] === mark ? a.writeHead(304).end() : a.writeHead(status, { etag: mark, ...more }).end(said) }
    const send = (status: number, json: unknown, more = {}): void => { if (held) void held.then(() => answer(status, json, more)); else answer(status, json, more) }
    if (this.down || this.broken?.test(q.url)) return send(502, {})
    if (url.pathname === '/app/installations') return send(200, [{ id: 7, account: { login: 'pavedroads' } }])
    if (url.pathname.endsWith('/access_tokens')) {
      const of = body?.repositories?.[0]
      return of && !this.repos.has(of) ? send(422, { message: 'There is at least one repository that does not exist or is not accessible to the parent installation.' }) : send(201, { token: 'test', expires_at: new Date(Date.now() + 3_600_000).toISOString() })
    }
    if (url.pathname === '/installation/repositories') return send(200, { repositories: [...this.repos].map(([name, r]) => ({ id: r.id, name, archived: false, disabled: false, private: r.private === true, default_branch: 'main' })) })
    const [, byId, byName = '', rest = ''] = /^\/(?:repositories\/(\d+)|repos\/pavedroads\/([^/]+))\/(.*)$/.exec(url.pathname) ?? [], to = this.repos.get(this.moved.get(byName) ?? '')
    if (to && !this.repos.has(byName)) return a.writeHead(q.method === 'GET' ? 301 : 307, { location: `${this.address}/repositories/${to.id}/${rest}${url.search}` }).end()
    const repo = byId ? [...this.repos.values()].find(r => r.id === Number(byId)) : this.repos.get(byName)
    if (!repo) return send(404, { message: 'Not Found' })
    const page = <T>(all: T[]): T[] => all.slice((Number(query.get('page') ?? 1) - 1) * Number(query.get('per_page') ?? 30)).slice(0, Number(query.get('per_page') ?? 30))
    const find = (ref: string): Commit | undefined => repo.commits.get(repo.branches[ref] ?? ref)
    const line = (ref: string): Commit[] => { const out: Commit[] = []; for (let c = find(ref); c; c = c.parent ? repo.commits.get(c.parent) : undefined) out.push(c); return out }
    const by = (c: Commit): Account => repo.activity.find(x => x.after === c.sha)?.actor ?? account('')
    const show = (c: Commit): any => ({ sha: c.sha, html_url: `https://github.com/pavedroads/${[...this.repos].find(([, r]) => r === repo)![0]}/commit/${c.sha}`, commit: { message: c.message ?? `Change ${c.sha.slice(0, 4)}`, committer: { date: c.date }, verification: { verified: !c.unsigned } }, author: by(c), committer: c.pen ?? (by(c).login.endsWith('[bot]') ? account('web-flow') : by(c)), parents: c.parent ? [{ sha: c.parent }] : [] })
    let m: RegExpExecArray | null
    if (rest === 'pulls') {
      // As GitHub does it: the newest ones first, unless somebody wants another order.
      const sort = query.get('sort') ?? 'created', up = (query.get('direction') ?? (sort === 'created' ? 'desc' : 'asc')) === 'asc' ? 1 : -1, at = (p: any): number => sort === 'updated' ? Date.parse(p.updated_at ?? p.merged_at ?? '') || 0 : p.number
      return send(200, page(repo.pulls.filter(p => (query.get('state') === 'all' || p.state === (query.get('state') ?? 'open')) && (!query.get('base') || query.get('base') === p.base.ref) && (!query.get('head') || query.get('head') === `${p.head.repo?.full_name.split('/')[0]}:${p.head.ref}`)).toSorted((a, b) => (at(a) - at(b) || a.number - b.number) * up)))
    }
    if ((m = /^pulls\/(\d+)$/.exec(rest))) return repo.pulls[Number(m[1]) - 1] ? send(200, repo.pulls[Number(m[1]) - 1]) : send(404, {})
    if ((m = /^pulls\/(\d+)\/files$/.exec(rest))) {
      const p = repo.pulls[Number(m[1]) - 1], after = find(p.head.sha)!.tree, mine = line(p.head.sha), before = line('main').find(c => mine.some(x => x.sha === c.sha))!.tree
      const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(k => before[k] !== after[k])
      return send(200, page(paths.map(filename => ({ filename, sha: sha(after[filename] ?? ''), status: before[filename] === undefined ? 'added' : after[filename] === undefined ? 'removed' : 'modified', additions: 1, deletions: 1, patch: [...(before[filename] ?? '').split('\n').filter(l => l && !(after[filename] ?? '').split('\n').includes(l)).map(l => `-${l}`), ...(after[filename] ?? '').split('\n').filter(l => l && !(before[filename] ?? '').split('\n').includes(l)).map(l => `+${l}`)].join('\n') }))))
    }
    if ((m = /^compare\/(.+)\.\.\.(.+)$/.exec(rest))) {
      const head = line(m[2]!), base = line(m[1]!), common = base.find(b => head.some(h => h.sha === b.sha))
      if (!common) return send(404, { message: 'No common ancestor', status: '404' })
      const commits = head.slice(0, head.findIndex(h => h.sha === common.sha)).reverse(), pages = query.has('per_page') || query.has('page')
      return send(200, { status: common.sha === base[0]!.sha ? (commits.length ? 'ahead' : 'identical') : commits.length ? 'diverged' : 'behind', merge_base_commit: { sha: common.sha }, commits: (pages ? page(commits) : commits.slice(-this.newest)).map(show), total_commits: commits.length })
    }
    if ((m = /^contents\/(.+)$/.exec(rest))) { const file = find(query.get('ref') ?? 'main')?.tree[decodeURIComponent(m[1]!)]; return file === undefined ? send(404, {}) : send(200, file) }
    if ((m = /^git\/trees\/(.+)$/.exec(rest))) { const commit = find(m[1]!); return commit ? send(200, { truncated: false, tree: Object.keys(commit.tree).map(path => ({ path, type: 'blob' })) }) : send(404, {}) }
    if (rest === 'activity') {
      // No page numbers, as at GitHub: each page names the one before it and the next one.
      const all = repo.activity.filter(x => x.ref === query.get('ref')), size = Number(query.get('per_page') ?? 30), from = Number(query.get('after')?.slice(1) ?? 0), here = `<${this.address}/repositories/${repo.id}/activity?ref=${encodeURIComponent(query.get('ref')!)}&per_page=${size}`
      const link = [...(from ? [`${here}&before=c${from}>; rel="prev"`] : []), ...(from + size < all.length ? [`${here}&after=c${from + size}>; rel="next"`] : [])].join(', ')
      return send(200, all.slice(from, from + size), link ? { link } : {})
    }
    if (rest === 'actions/runs') { const all = repo.runs.filter(r => r.head_sha === query.get('head_sha')); return send(200, { workflow_runs: page(all) }) }
    if ((m = /^attestations\/(sha256:[0-9a-f]{64})$/.exec(rest))) return repo.proofs[m[1]!] ? send(200, { attestations: repo.proofs[m[1]!]!.map(bundle => ({ bundle })) }) : send(404, {})
    if (rest === 'commits') return send(200, page(line(query.get('sha') ?? 'main').filter((c, i, all) => !query.get('path') || c.tree[query.get('path')!] !== all[i + 1]?.tree[query.get('path')!]).map(show)))
    if ((m = /^commits\/([^/]+)\/pulls$/.exec(rest))) return send(200, this.late ? [] : repo.pulls.filter(p => p.merge_commit_sha === m![1]))
    if ((m = /^commits\/([^/]+)\/check-runs$/.exec(rest))) return send(200, { check_runs: repo.checks.filter(c => c.head_sha === find(m![1]!)?.sha && c.name === query.get('check_name')).slice(-1) })
    if ((m = /^commits\/([^/]+)$/.exec(rest))) {
      const c = find(m[1] === 'main' && this.older.get(byName) || m[1]!), before = c?.parent ? repo.commits.get(c.parent)!.tree : {}
      if (!c) return send(404, {})
      const paths = [...new Set([...Object.keys(before), ...Object.keys(c.tree)])].filter(k => before[k] !== c.tree[k])
      return send(200, { ...show(c), files: paths.map(filename => ({ filename, status: before[filename] === undefined ? 'added' : c.tree[filename] === undefined ? 'removed' : 'modified', additions: 1, deletions: 0 })) })
    }
    if (rest === 'check-runs' && q.method === 'POST') { const check = { id: repo.checks.length + 1, app: { id: 6385411 }, ...body }; repo.checks.push(check); return send(201, check) }
    if ((m = /^check-runs\/(\d+)$/.exec(rest)) && q.method === 'PATCH') return send(200, Object.assign(repo.checks[Number(m[1]) - 1], body))
    if ((m = /^assignees\/(.+)$/.exec(rest))) return this.unknown.has(m[1]!) ? send(404, { message: 'Not Found' }) : a.writeHead(204).end()
    if (rest === 'issues' && q.method === 'POST' && body.assignees?.some((name: string) => this.unknown.has(name))) return send(422, { message: 'Validation Failed', errors: [{ value: body.assignees, resource: 'Issue', field: 'assignees', code: 'invalid' }] })
    if (rest === 'issues' && q.method === 'POST') { const issue = { number: repo.issues.length + 1, state: 'open', user: account('pavedroads-approval[bot]'), performed_via_github_app: { id: 6385411 }, assignees: [], ...body, labels: (body.labels ?? []).map((name: string) => ({ name })) }; repo.issues.push(issue); return send(201, issue) }
    if (rest === 'issues') return send(200, page(repo.issues.filter(i => (query.get('state') === 'all' || i.state === (query.get('state') ?? 'open')) && (query.get('labels') ?? '').split(',').filter(Boolean).every(l => i.labels.some((x: any) => x.name === l)))))
    if ((m = /^issues\/(\d+)\/events$/.exec(rest))) return send(200, page(repo.events[Number(m[1])] ?? []))
    if ((m = /^issues\/(\d+)$/.exec(rest)) && q.method === 'GET') return repo.issues[Number(m[1]) - 1] ? send(200, repo.issues[Number(m[1]) - 1]) : send(404, {})
    if ((m = /^actions\/workflows\/([\w.-]+)$/.exec(rest))) return repo.born?.[m[1]!] ? send(200, { created_at: repo.born[m[1]!] }) : send(404, {})
    if ((m = /^actions\/workflows\/([\w.-]+)\/runs$/.exec(rest))) { const all = repo.runs.filter(r => r.path === `.github/workflows/${m![1]}`); return all.length ? send(200, { workflow_runs: page(all) }) : send(404, {}) }
    if ((m = /^issues\/(\d+)$/.exec(rest)) && q.method === 'PATCH') return send(200, Object.assign(repo.issues[Number(m[1]) - 1], body))
    if ((m = /^issues\/(\d+)\/comments$/.exec(rest)) && q.method === 'POST') { (repo.issues[Number(m[1]) - 1].said ??= []).push(body.body); return send(201, {}) }
    send(404, { message: `not played: ${q.method} ${q.url}` })
  }
}
