// What we look at ourselves before a yes to production counts, never at what Pave says about it. Then the permit.
import { createHash, verify } from 'node:crypto'
import { buildHome, isRobot, namesOf, type robots } from '@pavedroads/company-specs/words'
import { parse } from 'yaml'
import { isBack } from './cell-file.ts'
import type { App } from './company.ts'
import type { Production, Proof, Seen } from './desk.ts'
import { type GitHub, Said } from './github.ts'
import type { Keep } from './keep.ts'
import { answerLook } from './look-answer.ts'
import { clock } from './page.ts'
import { type Key, permitImage, permitSecret } from './permit.ts'
import { BUILD_RECORD, CannotLook, type Checker, NoProof, PARTS_LIST, READY, type Statement, besideImage, workflow } from './proofs.ts'
import { Missing, type Registry, isDigest } from './registry.ts'
import type { Cell, Request } from './requests.ts'
import { plain } from './sheet.ts'
import { PERMIT, pae } from './statement.ts'
import { type VersionAsk, versionLooks } from './tool.ts'
import { cameThrough, companyOrgWaits, type World } from './world.ts'

export const MINUTES = 30, RESULTS = 'security-scanning-results'
/** Did one of our Apps make this commit on GitHub, signed by GitHub? A name inside a commit alone says nothing: anybody can write any name there. */
const made = (c: any, parents: number, ...apps: (keyof typeof robots)[]): boolean => c?.commit?.verification?.verified === true && isRobot(c.committer, 'web-flow') && isRobot(c.author, ...apps) && c.parents?.length === parents
/** `numbers`: the repositories that GitHub has under a name of this app, each with its number (desk.ts). */
type Options = { github: GitHub, numbers: (app: App) => Promise<{ name: string, number: string }[]>, keep: Pick<Keep, 'fact' | 'setFact' | 'wasLetIn'>, address: string, store: Registry, key: Key, check: Checker, organisation: string, app: number, lookTool?: string, now?: () => Date }

export function production({ github, numbers, keep, address, store, key, check, organisation, app, lookTool, now = () => new Date() }: Options): Production {
  const repo = (name: string): string => `${organisation}/${name}`
  const fine = (what: string, says: string): Proof => ({ what, says, holds: false }), holds = (what: string, says: string): Proof => ({ what, says, holds: true })

  /** Which images this file has named on main, newest first, each with the time it came in. */
  async function history(path: string, most = 40): Promise<{ image: string, version: string, text: string, at: string }[]> {
    const { json } = await github.get('platform-deployments', `commits?path=${encodeURIComponent(path)}&sha=main&per_page=${most}`), out = []
    for (const c of json) {
      const text = await github.file('platform-deployments', path, c.sha)
      if (text === undefined) break                     // the app ended here once. What was before does not count
      const cell = parse(text)
      out.push({ image: String(cell.image), version: String(cell.version), text, at: String(c.commit.committer.date) })
    }
    return out
  }

  /** The two healthy versions before the one that runs. A version that was taken back is none of them. */
  async function healthy(path: string): Promise<{ image: string, version: string, text: string }[]> {
    const line: { image: string, version: string, text: string }[] = []
    for (const one of (await history(path)).reverse()) {
      const at = line.findIndex(l => l.image === one.image)
      if (at >= 0) line.splice(at + 1)                  // it went back here: whatever came after it was taken back
      if (at < 0) line.push(one); else line[at] = one
    }
    return line.slice(-3, -1).reverse()
  }

  const good = new Map<string, Statement>()             // a statement that was right stays right, for as long as its version of the build and the names of its repository count
  /** Our store keeps an image under the one name of its app. The build that made it names the repository as it was called on that day. No name counts that this repository never had,
   *  and no other repository either that somebody made later with one of them. */
  async function record(name: string, image: string, world: World, type: string): Promise<Statement> {
    const app = world.company.apps.get(name)
    if (!app) throw new NoProof(`${name} does not stand in our list of apps`)
    const names = namesOf(app.repository), there = await numbers(app), number = there[0]?.number
    if (there.length > 1) throw new NoProof(`GitHub has ${there.length} repositories for ${name}, called ${there.map(r => r.name).join(' and ')}. Until Security has looked at them, nobody can tell whose image this is`)
    if (!number) throw new Said(`GitHub shows no repository of ${name} right now`, 422)
    const versions = world.lists.versions.app ?? [], known = `${names} ${number} ${image} ${type} ${versions}`, had = good.get(known)
    if (had) return had
    const beside = await besideImage(store, repo(name), image)
    let no: unknown
    for (const repository of names) {
      try {
        const said = await check(beside.image, beside.bundles, { type, signers: versions.map(v => workflow(buildHome(v), 'app.yml', v)), repository, number, branch: 'main' })
        if (good.size > 500) good.clear()
        good.set(known, said)
        return said
      } catch (error) { if (!(error instanceof NoProof)) throw error; no ??= error }
    }
    throw no
  }

  /** An image belongs to an app only when our shared build made it from main of the repository of this very app. The name in the file alone says nothing. */
  async function own({ app, image }: Cell, world: World): Promise<Proof[]> {
    if (!isDigest(image)) return []
    const home = world.company.apps.get(app)?.repository ?? app, way = `An environment of ${app} takes only what our build made from main of ${home}. Merge the change there, and Pave brings the right image by itself`
    try {
      const built = await record(app, image, world, BUILD_RECORD)
      return [fine('Built', `from ${built.repository} at ${built.commit.slice(0, 7)} on main`)]
    } catch (error) {
      if (error instanceof NoProof) return [holds('Built', `${error.message.replace(/\.$/, '')}. ${way}`)]
      if (error instanceof Said) return [holds('Built', `GitHub does not show the repository of ${app} right now, so we don't know where this image comes from. ${companyOrgWaits(world) ?? 'We look again by ourselves'}`)]
      return [holds('Built', error instanceof Missing && error.status === 404 ? `Our store has no such image of ${app} yet. The minutes after a build it is still on its way, and we look again by ourselves. If it never comes, it was not made from main of ${home}: merge the change there, and Pave brings the right image by itself` : 'We can\'t read our store right now, so we don\'t know where this image comes from. We look again by ourselves')]
    }
  }

  /** Has everything between the two versions had its yes? */
  async function changes(name: string, commit: string, before: string | undefined): Promise<Proof> {
    const what = 'Changes'
    let all: any[]
    if (before) {
      const { json } = await github.get(name, `compare/${before}...${commit}?per_page=100`)
      if (json.status === 'identical') return fine(what, 'the same commit as before')
      if (json.status !== 'ahead') return holds(what, 'This version does not follow the one that runs now')
      if (json.total_commits > json.commits.length) return holds(what, `There are ${json.total_commits} changes in it, more than we can look at. Release in smaller steps`)
      all = json.commits
    } else {
      all = await github.all(name, `commits?sha=${commit}`, { most: 300 })
      // GitHub's own first commit, when `people.yml` in company-org makes the repository, and after it one of Pave with the starter code. Everything later needs its yes.
      if (made(all.at(-1), 0, 'org-admin', 'platform')) { all.pop(); if (made(all.at(-1), 1, 'platform')) all.pop() }
    }
    const open: string[] = []
    for (const c of all) if (!await cameThrough(github, keep, app, name, c.sha)) open.push(String(c.sha))
    if (open.length) return holds(what, `Nobody else has read ${open.length === 1 ? 'the change' : `${open.length} changes, the first one is`} ${open[0]!.slice(0, 7)}. It can still be read at ${address}/requests/${name}/${open[0]}`)
    return fine(what, all.length ? all.length === 1 ? 'one change, let in here' : `${all.length} changes, each let in here` : 'only the first files, which Pave put there')
  }

  async function scanner(image: string): Promise<{ until: string, looked: string, exceptions: string[] } | undefined> {
    const { status, json } = await github.get('security-scanning', `attestations/${image}?per_page=100&predicate_type=${encodeURIComponent(READY)}`, { missing: true, rights: { attestations: 'read', metadata: 'read' } })
    let newest: { until: string, looked: string, exceptions: string[] } | undefined
    for (const { bundle } of status === 404 ? [] : json.attestations ?? []) {
      try {
        const { predicate } = await check(await imageOf(image), [bundle], { type: READY, signers: [workflow('security-scanning', 'look.yml', 'main')], repository: 'security-scanning', branch: 'main' })
        if (predicate.image === image && (!newest || predicate.until > newest.until)) newest = { until: String(predicate.until), looked: String(predicate.looked), exceptions: (predicate.exceptions ?? []).map(String) }
      } catch (error) { if (!(error instanceof NoProof)) throw error }
    }
    return newest
  }
  const images = new Map<string, Awaited<ReturnType<typeof besideImage>>['image']>()
  const imageOf = async (image: string) => images.get(image) ?? Promise.reject(new CannotLook('the image was not read yet'))

  async function look(request: Request, world: World): Promise<Proof[]> {
    const cell = request.cell!, out: Proof[] = []
    if (!isDigest(cell.image)) return out
    try { images.clear(); images.set(cell.image, (await besideImage(store, repo(cell.app), cell.image)).image) } catch { return [holds('Image', 'This image is not in our store yet')] }
    let built: Statement | undefined
    try {
      built = await record(cell.app, cell.image, world, BUILD_RECORD)
      out.push(fine('Built', `from ${built.repository} at ${built.commit.slice(0, 7)} on main, by ${built.signer.replace(/^.*\/workflows\//, '')}`))
      const parts = await record(cell.app, cell.image, world, PARTS_LIST), base = parts.predicate?.packages?.find((p: any) => p.SPDXID === 'SPDXRef-Base')
      const sum = `sha256:${base?.checksums?.find((c: any) => c.algorithm === 'SHA256')?.checksumValue}`
      out.push(world.lists.blocked.includes(sum) ? holds('Parts', 'Security has blocked the base it stands on') : fine('Parts', `${parts.predicate?.packages?.length ?? 0} of them, all on its list`))
    } catch (error) {
      if (!(error instanceof NoProof)) throw error
      out.push(holds('Built', error.message))
    }
    if (built) {
      // The number is only a name. When it exists already it has to be this very commit.
      const repository = world.company.apps.get(cell.app)!.repository, named = await github.get(repository, `commits/${encodeURIComponent(cell.version)}`, { missing: true })
      if (named.status === 200 && named.json.sha !== built.commit) out.push(holds('Version', `This image is not ${cell.version}. That one was made from ${String(named.json.sha).slice(0, 7)}, and this image from ${built.commit.slice(0, 7)}`))
      let before: string | undefined
      if (cell.before) {
        before = await record(cell.app, String(cell.before.image), world, BUILD_RECORD).then(r => r.commit, async error => {
          if (!(error instanceof NoProof)) throw error          // no proof for the old one: then its number has to lead to a commit
          const tag = await github.get(repository, `commits/${encodeURIComponent(String(cell.before.version))}`, { missing: true })
          return tag.status === 200 ? String(tag.json.sha) : undefined
        })
        if (!before) out.push(holds('Changes', `Nobody can tell which commit ${plain(cell.before.version, 40)} was made from`))
      }
      if (before || !cell.before) out.push(await changes(repository, built.commit, before))
    }
    // Half an hour in staging, and a look of the scanner. When that cluster or the scanner is down, two named people sign for what is missing, one of them from Security.
    const without: string[] = [], instead = (what: string, says: string): void => { without.push(says); out.push({ what, says: `${says}. So somebody from Security has to say yes too`, holds: false, missing: true }) }
    const staging = await history(`apps/${cell.app}/staging.yaml`), long = (from?: string): boolean => from !== undefined && now().getTime() - Date.parse(from) >= MINUTES * 60_000
    let since: string | undefined
    for (const one of staging) { if (one.image !== cell.image) break; since = one.at }
    if (long(since)) out.push(fine('Staging', `since ${clock(since!)}`))
    else instead('Staging', since ? `It runs in staging only since ${clock(since)}, and not for ${MINUTES} minutes` : 'It has not run in staging')
    const said = await scanner(cell.image)
    if (said && Date.parse(said.until) > now().getTime()) out.push(fine('The scanner', `ready, until ${clock(said.until)}${said.exceptions.length ? `, with ${said.exceptions.join(', ')}` : ''}`))
    else if (said) out.push(holds('The scanner', `The scanner said "ready" at ${clock(said.looked)}, and that counts for 48 hours. The scanner has to look again`))
    else if (long(since) || long(built?.at)) instead('The scanner', 'The scanner has not looked at it')
    else out.push(holds('The scanner', 'The scanner has not looked at it yet'))
    const stopped = await held(cell.image)
    if (stopped) out.push(holds('The scanner', stopped))
    if (without.length) request.change.without = without
    return out
  }

  async function held(image: string): Promise<string | undefined> {
    try {
      const all = await github.all(RESULTS, 'issues?state=open&labels=holds', { rights: { issues: 'read', metadata: 'read' } })
      const ours = all.filter(i => isRobot(i.user, 'security-scanning') && !i.pull_request && String(i.body).includes(image))
      return ours.length ? `The scanner holds it up: ${ours.length === 1 ? 'one finding' : `${ours.length} findings`}. The team and Security can read ${ours.length === 1 ? 'it' : 'them'} in ${RESULTS}` : undefined
    } catch (error) { if (error instanceof Said && error.status === 422) return 'We can\'t read whether the scanner holds something up'; throw error }
  }

  return {
    look, own, version: versionLooks({ github, keep, address, store, check, organisation, app }),
    // Only the version goes back. A door or any other line that is new with it needs its yes like any other release.
    async back(cell) {
      const was = cell.before && (await healthy(cell.path)).find(h => h.image === cell.image)
      return was && isBack(cell.before, parse(was.text), cell.now) ? was.version : undefined
    },
    async permit(seen: Seen) {
      const { request, verdict } = seen, cell = request.cell!, live = verdict.needs.find(n => n.id === 'live' || n.id === 'alone')
      if (!live?.by[0]) throw new Error('nobody said yes to production')
      return permitImage(store, key, {
        app: cell.app, environment: 'production', image: cell.image, record: cell.record, approvedBy: live.by[0],
        cell: { path: cell.path, sha256: createHash('sha256').update(request.change.files[0]!.after!).digest('hex') }, ...(verdict.note === 'rehearsal' ? { rehearsal: true as const } : {}),
      }, now())
    },
    async answer({ request, verdict }: Seen) {
      const ask = request.ask!, by = verdict.needs.flatMap(n => n.by)[0]
      if (ask.kind === 'look') {
        const at = now()
        // Written down before the permit is signed, so there is none that nobody hears of: outside.ts tells whoever is on call.
        if (ask.environment === 'production' && by) keep.setFact(`look ${ask.record}`, JSON.stringify({ app: ask.app, since: at.toISOString(), until: new Date(at.getTime() + Number(ask.minutes) * 60_000).toISOString() }))
        return answerLook({ store, key, tool: lookTool, repository: repo('look'), now: at }, ask, by)
      }
      if (!by) throw new Error('nobody said yes')
      if (ask.kind === 'version') return { commit: (ask as VersionAsk).commit }                     // Pave compares it with the one it will bring out
      if (ask.kind === 'secret') return { permit: await permitSecret(key, { app: ask.app, environment: ask.environment!, secret: ask.secret!, sealed: ask.sealed!, record: ask.record, approvedBy: by }, now()) }
      return {}
    },
    // The nightly practice puts the same image live again and again. A person said yes to it once.
    async practice(request) {
      const cell = request.cell!
      const permits = await readPermits(store, key, repo(cell.app), cell.image)
      return permits.some(p => p.app === cell.app && p.environment === 'production' && p.image === cell.image && typeof p.approvedBy === 'string' && p.approvedBy !== '')
    },
  }
}

/** The permits beside an image that our key really signed. */
export async function readPermits(store: Registry, key: Key, repository: string, digest: string): Promise<any[]> {
  const out: any[] = [], publicKey = await key.publicKey()
  for (const { dsseEnvelope: envelope } of (await besideImage(store, repository, digest)).bundles as any[]) {
    const payload = Buffer.from(String(envelope?.payload ?? ''), 'base64'), signature = Buffer.from(String(envelope?.signatures?.[0]?.sig ?? ''), 'base64')
    let right = false
    try { right = verify('sha256', pae(String(envelope?.payloadType), payload), publicKey, signature) } catch { /* signed by somebody else, in another way */ }
    if (!right) continue
    const said = JSON.parse(payload.toString())
    if (said.predicateType === PERMIT && said.subject?.[0]?.digest?.sha256 === digest.slice(7)) out.push(said.predicate)
  }
  return out
}
