// One pull request, read by ourselves from GitHub. What it says about itself is a quotation; what counts is what GitHub knows about it.
import { createHash } from 'node:crypto'
import { buildHome, isRobot, namesOf } from '@pavedroads/company-specs/words'
import { parse } from 'yaml'
import { appChange, toOutside } from './app-file.ts'
import { appThatEnds, pauseIn } from './cell-file.ts'
import { type Company, oursAt } from './company.ts'
import type { Answer, GitHub } from './github.ts'
import { ownerOf, wrote } from './judge.ts'
import { partnerFile } from './partner-file.ts'
import { type Fact, type Sheet, makeSheet, plain, valuesOf } from './sheet.ts'
import { type Change, type File, checkOf } from './table.ts'
import type { Ask } from './asks.ts'

/** An account as GitHub shows it. Whose it is follows from the number, and the name is only for the eye. */
export type Account = { login: string, id?: number }
export type Lists = { versions: Record<string, string[]>, blocked: string[], people: number, touches: number }
export type Pull = { number: number, title: string, body: string | null, html_url: string, draft: boolean, user: Account, labels: { name: string }[], head: { ref: string, sha: string, repo: { id: number, full_name: string } | null }, base: { ref: string, repo: { id: number } }, merged_at?: string | null, updated_at?: string }
export type Cell = { app: string, environment: string, path: string, version: string, image: string, record: string, before?: any, now: any }
export type Request = {
  id: string, repository: string, number: number, head: string, start: string, url: string, opener: string
  theirs: { title: string, text: string }
  change: Change, cell?: Cell, record?: string, ask?: Ask, afterwards?: true, sheet: Sheet
  former?: Sheet[]                     // the same text with each older name of the repository. Somebody may have signed one of those
  price?: string                       // what Pave says about the money, for the page only. Nobody signs it
}
/** The texts that count for this request, whichever of them somebody has signed. The first one is what the page shows. */
export const sheetsOf = ({ sheet, former = [] }: Pick<Request, 'sheet' | 'former'>): Sheet[] => [sheet, ...former]
export const digestsOf = (request: Pick<Request, 'sheet' | 'former'>): string[] => sheetsOf(request).map(s => s.digest)
/** Does this branch lie in our own repository, and not in a copy outside? GitHub's number for a repository says so. A name would not: it changes, and then everybody of ours would be a stranger for a minute. */
const own = ({ head, base }: Pick<Pull, 'head' | 'base'>): boolean => typeof head.repo?.id === 'number' && head.repo.id === base.repo.id
type Around = { github: GitHub, organisation: string, company: Company, lists: Lists, asker?: (record: string) => string | undefined, ended?: (record: string) => string | undefined, back?: (cell: Cell) => Promise<string | undefined> }

// The files whose text decides who is asked, or that a person wants to see value by value.
const READ: [RegExp, RegExp][] = [
  [/./, /^app\.yaml$/], [/^platform-deployments$/, /^apps\/.+\.yaml$/], [/^company-org$/, /^([a-z-]+|teams\/[a-z0-9-]+|settings\/[a-z0-9/-]+)\.yaml$/], [/^security-guardrails$/, /^(blocked|build-versions|(partners|exceptions|rules)\/[a-z0-9-]+)\.yaml$/],
  [/^platform-images$/, /^[a-z0-9-]+\.yaml$/], [/^platform-agents$/, /^[a-z0-9-]+\/agent\.yaml$/],
]
const wanted = (repository: string, path: string): boolean => READ.some(([r, p]) => r.test(repository) && p.test(path))

export async function readRequest(around: Around, repository: string, pull: Pull): Promise<Request> {
  const { github, company } = around, head = pull.head.sha, problems: string[] = []
  const compared = (await github.get(repository, `compare/main...${head}?per_page=1`)).json, start = String(compared.merge_base_commit.sha)
  const listed = await github.all(repository, `pulls/${pull.number}/files`, { most: 3000 })
  if (!listed.length) problems.push('There is nothing in this change')
  const files: File[] = []
  for (const f of listed) {
    // Another name for a file is one file less and one more.
    const names = f.status === 'renamed' ? [f.previous_filename, f.filename] : [f.filename]
    for (const path of names) {
      const file: File = { path }
      if (wanted(repository, path)) {
        const [before, now, after] = await Promise.all([github.file(repository, path, start), github.file(repository, path, 'main'), github.file(repository, path, head)])
        if (before !== now) problems.push(`${plain(path)} changed on main meanwhile. Take main into this branch first`)
        if (before !== undefined) file.before = before
        if (after !== undefined) file.after = after
        // One that can't be read on main may be mended here, so only the new text has to be right.
        try { if (after !== undefined) parse(after) } catch { problems.push(`${plain(path)} can't be read`) }
      }
      files.push(file)
    }
  }
  const sent = await senders(github, repository, pull)
  const byPave = isRobot(pull.user, 'platform') && sent.length > 0 && sent.every(s => isRobot(s, 'platform'))
  const robot = sent.length > 0 && sent.every(s => isRobot(s, 'dependabot')) && listed.every(onlyVersions) ? 'Dependabot' : undefined
  const record = byPave ? recordIn(pull.body) : undefined
  const asked = byPave ? ((record && around.asker?.(record)) || /^Asked by: ([a-z0-9-]+)$/m.exec(pull.body ?? '')?.[1])?.toLowerCase() : undefined
  // Pave writes in its first line which agent did it, and names nobody who asked. Only Pave's own requests are read this way.
  const agent = byPave && !asked && !record ? /^An agent wrote this: ([a-z][a-z0-9-]*)\. /.exec(pull.body ?? '')?.[1] : undefined
  const { people, strangers } = whoIn(company, sent)
  const change: Change = {
    repository, files, problems, byPave, ...(agent ? { agent } : {}),
    writers: byPave ? (asked ? [asked] : []) : robot ? [] : people,
    ...(robot ? { robot } : {}), ...(byPave && !asked ? { unasked: true } : {}),
    ...(!byPave && !robot && strangers ? { strangers } : {}),
    // Some seconds after a push GitHub shows it and does not say yet whose it is. Nobody is blamed for that, and nobody is asked. After two minutes it counts as somebody from outside.
    // What Pave opened waits until GitHub says it, however long that takes: which proofs a release needs depends on it.
    ...(!sent.length && own(pull) && (isRobot(pull.user, 'platform') || (sent !== MANY && Date.now() - Date.parse(pull.updated_at ?? '') < 120_000)) ? { unknown: true } : {}),
    ...(sent === MANY ? { many: true } : {}),
  }
  problems.push(...await ownCheck(around, repository, pull, listed.some(f => f.filename === CI || f.previous_filename === CI)))
  const cell = byPave && repository === 'platform-deployments' ? cellOf(change) : undefined
  if (cell) {
    const pause = pauseIn(cell.before, cell.now), back = pause || cell.environment !== 'production' ? undefined : await around.back?.(cell)
    if (pause) change.pause = pause
    if (back) change.goesBack = back
    problems.push(...looksRight(cell, change, company, around.lists))
  }
  // An app for practice needs nobody, but it opens no door to outsiders and calls no real partner without Security. The desk looks at its production.
  // Practice is what one of us does there. What an agent wrote unasked has two readers in every app, or nobody would see whether it does its work well.
  if (isPractice(change, company, cell) && !change.strangers && (cell || !change.unasked) && cell?.environment !== 'production' && files.every(f => f.path !== 'app.yaml' || (!appChange(f.before, f.after).security.length && !toOutside(f.before, f.after).length))) change.practice = true
  const ends = byPave ? appThatEnds(change) : undefined, left = ends && repository === 'platform-deployments' ? (await github.get(repository, `git/trees/${head}?recursive=1`)).json.tree.some((t: any) => t.type === 'blob' && String(t.path).startsWith(`apps/${ends}/`)) : false
  if (ends && !left && ends.startsWith('practice-')) change.practice = true
  else if (ends && !left && record && around.ended?.(record) === ends) change.ends = true
  if (byPave && repository === 'platform-deployments' && files.length > 1 && !ends) problems.push(`It changes ${files.length} files at once. Pave has to bring one file at a time`)
  if (byPave && files.length === 1 && files[0]!.path === '.github/dependabot.yml') change.copied = isCopy(await github.file('company-org', 'settings/dependabot.yml', 'main'), await github.file(repository, '.github/dependabot.yml', head))
  const request = { id: `${repository}/${pull.number}`, repository, number: pull.number, head, start, url: pull.html_url, opener: pull.user.login, theirs: { title: plain(pull.title, 200), text: plain(pull.body ?? '', 600, true) }, change, ...(cell ? { cell } : {}), ...(record ? { record } : {}) }
  const price = cell?.environment === 'production' ? priceIn(pull.body) : undefined
  const [sheet, ...former] = namesOf(repository).map(called => describe(request, pull, listed, company, called)) as [Sheet, ...Sheet[]]
  return { ...request, sheet, former, ...(price ? { price } : {}) }
}

/** Pave writes the last line of its pull requests. What stands above it may hold somebody's own words. */
export const recordIn = (body: string | null): string | undefined => /(?:^|\n)Run record: ((?:R|P|E)-\d+)\s*$/.exec(body ?? '')?.[1]

/** What a release costs, in Pave's own words. The settings of the app stand above that line, and a setting may hold any words. So the last one counts. */
const priceIn = (body: string | null): string | undefined => [...(body ?? '').matchAll(/^- (It costs (?:as much as before|about £\d[\d,]* a month (?:more|less)))\r?$/gm)].at(-1)?.[1]

/** A change that is on main already and that nobody else has read. It gets its yes afterwards, on its own page. */
export async function readCommit(around: Around, repository: string, commit: string): Promise<Request | undefined> {
  const { github, company } = around, { status, json } = await github.get(repository, `commits/${commit}`, { missing: true })
  if (status !== 200 || json.sha !== commit) return undefined
  const on = (await github.get(repository, `compare/${commit}...main?per_page=1`, { missing: true })).json, parent = json.parents?.[0]?.sha as string | undefined
  if (!['ahead', 'identical'].includes(on?.status)) return undefined                    // only what is on main can be read afterwards
  const listed: any[] = json.files ?? [], problems: string[] = listed.length >= 300 ? ['There are too many files in it to look at'] : [], files: File[] = []
  for (const f of listed) for (const path of f.status === 'renamed' ? [f.previous_filename, f.filename] : [f.filename]) {
    const file: File = { path }
    if (wanted(repository, path)) {
      const before = parent && await github.file(repository, path, parent), after = await github.file(repository, path, commit)
      if (before !== undefined) file.before = before
      if (after !== undefined) file.after = after
    }
    files.push(file)
  }
  if (!files.length) files.push({ path: 'nothing' })                      // one without a file came past us like any other, and what follows it waits for a yes
  const [pull] = await github.mergedAs(repository, commit, true)         // whoever wrote it for another branch wrote it here too
  const sent = pull ? await senders(github, repository, pull) : await pusher(github, repository, commit)
  const { people, strangers } = whoIn(company, sent)
  const change: Change = { repository, files, problems, writers: people, ...(strangers ? { strangers } : {}), ...(sent === MANY ? { many: true } : {}) }
  const request = { id: `${repository}/${commit}`, repository, number: 0, head: commit, start: parent ?? '', url: String(json.html_url), opener: '', theirs: { title: plain(String(json.commit?.message ?? '').split('\n')[0], 200), text: '' }, change, afterwards: true as const }
  const [sheet, ...former] = namesOf(repository).map(called => { const { facts, changes } = describe(request, undefined, listed, company, called); return makeSheet(`Read a change that is already in ${called}`, facts, changes.length ? changes : ['No file changes in it']) }) as [Sheet, ...Sheet[]]
  return { ...request, sheet, former }
}

/** How far back we look for the pushes to one branch. */
const FAR = 1000
/** The pushes to a branch, the newest first. GitHub gives a hundred at a time. A page number changes nothing there, and each page says where the next one begins. */
async function pushesTo(github: GitHub, repository: string, branch: string): Promise<any[]> {
  const out: any[] = []
  for (let next: string | undefined = ''; next !== undefined && out.length < FAR;) {
    const page: Answer = await github.get(repository, `activity?ref=${encodeURIComponent(`refs/heads/${branch}`)}&per_page=100${next && `&after=${next}`}`)
    out.push(...page.json); next = page.next
  }
  return out
}

/** Who sent this commit straight to main? The first push that brought it. Did nobody ever take main back? Then it came only once, mostly as the newest one of its push, and else we find it sooner from the newest push on.
 *  To look into a push costs a question, so we look into a hundred of them. Of more than that, and with a main that was taken back, nobody could say which one was the first. */
async function pusher(github: GitHub, repository: string, commit: string): Promise<Account[]> {
  const pushes = await pushesTo(github, repository, 'main'), once = pushes.every(p => ['push', 'pr_merge', 'branch_creation'].includes(p.activity_type)), its = once && pushes.find(p => p.after === commit)
  if (its) return [its.actor ?? GONE]
  if (!once && pushes.length > 100) return MANY
  for (const { before, after, actor } of once ? pushes.slice(0, 100) : pushes.toReversed()) {
    if (after !== commit && (/^0+$/.test(before) || !((await github.get(repository, `compare/${before}...${after}`, { missing: true })).json?.commits ?? []).some((c: any) => c.sha === commit))) continue
    return [actor ?? GONE]
  }
  return pushes.length > 100 ? MANY : []
}

const GONE: Account = { login: 'somebody who is gone' }
/** Our people among these accounts, by the names in our list. `strangers`: somebody else is among them too, or nobody knows who it was. */
function whoIn(company: Company, sent: Account[]): { people: string[], strangers: boolean } {
  const each = sent.map(({ id }) => oursAt(company, id))
  return { people: [...new Set(each.flat())], strangers: !each.length || each.some(names => !names.length) }
}
/** Nobody, and it stays so: there were more pushes than we look at. */
const MANY: Account[] = []
/** Whoever sent the commits of this branch to GitHub. The names inside the commits say nothing: anybody can write any name there. Empty: nobody can tell. */
export async function senders(github: GitHub, repository: string, pull: Pull): Promise<Account[]> {
  if (!own(pull)) return []                                                             // from a copy outside
  const all = await pushesTo(github, repository, pull.head.ref), full = all.length >= FAR
  // Newest first. A branch of the same name may have lived and gone before.
  if (pull.merged_at && all[0]?.activity_type === 'branch_deletion') all.shift()       // it went away after the merge
  const gone = all.findIndex(a => a.activity_type === 'branch_deletion'), now = gone < 0 ? all : all.slice(0, gone)
  if (now[0]?.after !== pull.head.sha) return []                                        // GitHub does not know yet, or no longer
  if (now.at(-1)?.activity_type !== 'branch_creation') return full && gone < 0 ? MANY : []   // the beginning is missing
  return [...new Map(now.map(({ actor }): [unknown, Account] => [actor?.id, actor ?? GONE])).values()]
}

/** A robot's line may change a version, a digest or a check sum, and nothing beside it. */
export function onlyVersions(file: { filename: string, patch?: string, status: string }): boolean {
  const name = file.filename.split('/').at(-1)!
  if (file.status !== 'modified') return false
  if (/^(package-lock\.json|uv\.lock|go\.sum)$/.test(name)) return true                 // the check of locks in the shared build looks inside
  if (!/^(package\.json|pyproject\.toml|go\.mod|pom\.xml|Dockerfile|.+\.ya?ml)$/.test(name) || !file.patch) return false
  const plainly = (line: string): string => line.slice(1).replace(/@[0-9a-f]{40}\b/g, '@#').replace(/sha256:[0-9a-f]{64}/g, 'sha256:#').replace(/\bv?\d+(\.\d+)*([-+.][0-9A-Za-z.]+)?\b/g, '#')
  const lines = file.patch.split('\n'), gone = lines.filter(l => l.startsWith('-')).map(plainly), come = lines.filter(l => l.startsWith('+')).map(plainly)
  return gone.length > 0 && gone.length === come.length && gone.every((l, i) => l === come[i])
}

/** The whole run that calls our shared check has to be green on this commit, whatever else runs beside it (decisions 160 and 219). */
export async function ownCheck(around: Pick<Around, 'github' | 'organisation' | 'lists'>, repository: string, pull: Pick<Pull, 'number' | 'head'>, touched: boolean): Promise<string[]> {
  const { github, organisation } = around, kind = checkOf(repository), counts = around.lists.versions[kind] ?? [], { ref, sha, repo } = pull.head
  const runs = (await github.all(repository, `actions/runs?head_sha=${sha}&event=pull_request`, { in: 'workflow_runs' }))
    .filter(r => r.path === CI && r.head_branch === ref && r.head_repository?.id === repo?.id && r.conclusion !== 'cancelled')
  if (!runs.length) return counts.length ? [`Our own check, ${kind}.yml, has not run on this commit`] : []
  if (runs.some(r => r.status !== 'completed')) return ['Our own check is still running']
  const red = runs.find(r => r.conclusion !== 'success')
  if (red) return [`Our own check is red: ${red.conclusion === 'failure' ? 'it failed' : plain(red.conclusion, 30)}`]
  if (!counts.length) return []
  // GitHub says which files a run names, also when the job that calls them was skipped. So the call itself may have nothing beside it that skips it.
  const calls = counts.map(v => `${organisation}/${buildHome(v)}/.github/workflows/${kind}.yml@${v}`), called = runs.every(r => (r.referenced_workflows ?? []).some((w: any) => calls.includes(w.path) && counts.some(v => w.ref === `refs/tags/${v}`)))
  if (!called) return [`Our own check does not call ${kind}.yml in a version that counts: ${counts.join(', ')}`]
  if (!surely(await github.file(repository, CI, touched ? sha : 'main'), calls)) return [`Something can skip our own check. In ${CI}, the job that calls ${kind}.yml may hold only "uses", "permissions" and "name"`]
  // The same commit may have run for another target, with another file. Such a run says nothing about main.
  const moved = (await github.all(repository, `issues/${pull.number}/events`)).filter(e => /^(base_ref_changed|automatic_base_change_succeeded)$/.test(e.event)).map(e => Date.parse(e.created_at))
  if (runs.some(r => moved.some(at => Date.parse(r.created_at) <= at))) return ['Its target changed after our own check ran. Push once more']
  const other = (await github.all(repository, `pulls?state=all&head=${encodeURIComponent(`${repo?.full_name.split('/')[0]}:${ref}`)}`)).find(p => p.base.ref !== 'main')
  return other ? [`The same branch also went to ${plain(other.base.ref, 60)}, in number ${other.number}. Give this change a branch of its own`] : []
}

const CI = '.github/workflows/ci.yml'
/** A call that nothing can skip: beside it stand only its name and its rights. */
function surely(text: string | undefined, calls: string[]): boolean {
  try { return Object.values<any>(parse(text ?? '')?.jobs ?? {}).some(job => calls.includes(job?.uses) && Object.keys(job).every(key => ['name', 'uses', 'permissions'].includes(key))) } catch { return false }
}

function cellOf(change: Change): Cell | undefined {
  const [file] = change.files, [, app, environment] = /^apps\/([a-z0-9-]+)\/([a-z]+)\.yaml$/.exec(file?.path ?? '') ?? []
  if (change.files.length !== 1 || !app || !environment || !file!.after) return undefined
  try {
    const now = parse(file!.after), before = file!.before ? parse(file!.before) : undefined
    return { app, environment, path: file!.path, version: String(now.version), image: String(now.image), record: String(now.record), now, ...(before ? { before } : {}) }
  } catch { return undefined }
}

/** Is it what it says it is? Its place, its app, its image. */
function looksRight(cell: Cell, change: Change, company: Company, lists: Lists): string[] {
  const { now } = cell, out: string[] = []
  if (now.kind !== 'Cell' || now.app !== cell.app || now.environment !== cell.environment) out.push(`The file says ${plain(now.app, 60)} in ${plain(now.environment, 30)}, and it lies under ${cell.path}`)
  if (!/^sha256:[0-9a-f]{64}$/.test(cell.image)) out.push('It names no image by its digest')
  if (lists.blocked.includes(cell.image) && change.pause !== 'stops') out.push('Security has blocked this image')
  const team = company.apps.get(cell.app)?.team
  if (!team) out.push(`${cell.app} does not stand in the list of repositories`)
  else if (now.owner !== team) out.push(`The file says that ${plain(now.owner, 60)} answers for it, and company-org says ${team}`)
  return out
}

/** Pave copies the blocks that a repository needs. Each one has to stand in company-org word for word, and nothing beside them. */
export function isCopy(ours: string | undefined, copy: string | undefined): boolean {
  if (!ours || !copy) return false
  try {
    const all = parse(ours), one = parse(copy), blocks = (all.updates ?? []).map((b: unknown) => JSON.stringify(b))
    return Object.keys(one).every(k => k === 'updates' || JSON.stringify(one[k]) === JSON.stringify(all[k])) && one.updates.length > 0 && one.updates.every((b: unknown) => blocks.includes(JSON.stringify(b)))
  } catch { return false }
}

/** An app for practice has a name of its own that begins with practice-, and it stands in our list. A repository that is only called like one is none. */
export const isPractice = (change: Change, company: Company, cell?: Cell): boolean => (cell ? company.apps.get(cell.app) : [...company.apps.values()].find(a => a.repository === change.repository))?.app.startsWith('practice-') === true

/** `called`: the name of the repository, as this text says it. */
function describe(request: Omit<Request, 'sheet'>, pull: Pull | undefined, listed: any[], company: Company, called = request.repository): Sheet {
  const { change, cell } = request, team = ownerOf(change, company), facts: Fact[] = []
  let heading = `Read a change in ${called}`, changes: string[] = []
  if (cell) {
    const first = !cell.before, where = cell.environment === 'production' ? 'live' : `into ${cell.environment}`
    heading = change.goesBack ? `Take ${cell.app} back to ${cell.version}` : change.pause ? `${change.pause === 'stops' ? 'Stop' : 'Start'} ${cell.app} in ${cell.environment}${change.pause === 'stops' ? '' : ' again'}` : first ? `Put ${cell.app} ${where} for the first time` : `Put ${cell.app} ${cell.version} ${where}`
    facts.push({ label: 'App', value: `${cell.app}, team ${team || 'nobody'}` }, { label: 'Version', value: first ? cell.version : `${plain(cell.before.version, 40)} → ${cell.version}` }, { label: 'Image', value: cell.image }, { label: 'Run record', value: cell.record })
    changes = valuesOf(change.files[0]!, ['version', 'image', 'record'])
  } else {
    const seen = change.files.filter(f => f.before !== undefined || f.after !== undefined).map(f => ({ path: f.path, lines: valuesOf(f) }))
    const partners = request.repository === 'security-guardrails' ? change.files.map(partnerFile).filter(p => p !== undefined) : []
    changes = [...partners.flatMap(p => p.says), ...seen.flatMap(f => f.lines.map(line => seen.length > 1 || f.path !== 'app.yaml' ? `${f.path}: ${line}` : line))]
    // Where only a comment is another one, no value changes. The file is named all the same.
    const others = listed.filter(f => !seen.some(s => s.path === f.filename && s.lines.length)), shown = others.slice(0, 30)
    changes.push(...shown.map(f => `${f.filename} (${f.status === 'added' ? 'new, ' : f.status === 'removed' ? 'gone, ' : f.status === 'renamed' ? `was ${f.previous_filename}, ` : ''}${f.status === 'removed' ? '' : `${f.additions} ${f.additions === 1 ? 'line' : 'lines'}`}${f.status === 'added' || f.status === 'removed' ? '' : ` in, ${f.deletions} out`})`.replace(', )', ')')))
    if (others.length > shown.length) changes.push(`${others.length - shown.length} more ${others.length - shown.length === 1 ? 'file' : 'files'}. All of them together: ${createHash('sha256').update(JSON.stringify(others.map(f => [f.filename, f.sha]))).digest('hex').slice(0, 16)}`)
    const size = (pull?.labels ?? []).map(l => l.name).filter(n => ['patch', 'minor', 'major'].includes(n)).join(', ')
    facts.push({ label: 'Repository', value: `${called}, team ${team || 'nobody'}` }, ...partners.map(p => ({ label: 'Partner', value: p.partner })), ...(size ? [{ label: 'Size', value: size }] : []))
  }
  facts.push({ label: 'Who', value: wrote(change, company) }, ...(pull ? [{ label: 'Pull request', value: `${called}/${request.number} into ${pull.base.ref}` }] : []), { label: 'Commit', value: request.head })
  return makeSheet(heading, facts, changes)
}
