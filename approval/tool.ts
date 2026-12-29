// A new version of one of our own tools, such as `platform-workflows`. Pave had it built, compared all of it and asks. One approver of the team that owns the tool agrees, with a key of their own.
// Others install a tool, so the yes is for exactly these bytes. What can be seen from here we look at ourselves. The files are not among it: they lie at a draft,
// GitHub shows a draft only to those who can write, and this App may only read. So the page says that only Pave has compared them.
import { sharedBuild } from '@pavedroads/company-specs/words'
import type { Ask } from './asks.ts'
import type { Proof } from './desk.ts'
import type { GitHub } from './github.ts'
import type { Keep } from './keep.ts'
import { BUILD_RECORD, type Checker, NoProof, PARTS_LIST, besideImage, workflow } from './proofs.ts'
import { Missing, type Registry } from './registry.ts'
import type { Request } from './requests.ts'
import type { Fact } from './sheet.ts'
import { checkOf } from './table.ts'
import { NO_KEY } from './judge.ts'
import { cameThrough, type World } from './world.ts'

type Thing = { name: string, digest: string }
export type VersionAsk = Ask & { version: string, since: string, commit: string, changes: string[], images: Thing[], files: Thing[], uses: string[] }
const VERSION = /^v\d{1,5}\.\d{1,5}\.\d{1,5}$/, COMMIT = /^[0-9a-f]{40}$/, DIGEST = /^sha256:[0-9a-f]{64}$/, NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
const things = (list: unknown): boolean => Array.isArray(list) && list.length <= 40 && list.every(one => NAME.test(one?.name ?? '') && DIGEST.test(one?.digest ?? ''))
const words = (list: unknown): boolean => Array.isArray(list) && list.length <= 60 && list.every(one => typeof one === 'string')
/** Above 0: `a` is the newer one. */
const compare = (a: string, b: string): number => { const [x, y] = [a, b].map(v => v.slice(1).split('.').map(Number)) as [number[], number[]]; return x[0]! - y[0]! || x[1]! - y[1]! || x[2]! - y[2]! }

/** Nobody can say yes to something that does not say exactly what comes out. */
export function versionProblems(asked: Ask, team: string | undefined): string[] {
  const ask = asked as VersionAsk
  if (checkOf(ask.app) !== 'tool') return [`${ask.app} is none of our tools`]
  if (team !== 'platform' && team !== 'security') return [`${ask.app} belongs to neither Platform nor Security, so nobody can agree to its versions`]
  if (!VERSION.test(ask.version ?? '') || !VERSION.test(ask.since ?? '') || !COMMIT.test(ask.commit ?? '') || !things(ask.images) || !things(ask.files) || !words(ask.changes) || !words(ask.uses) || ask.images.length + ask.files.length === 0) return ['It does not say exactly what comes out']
  return compare(ask.version, ask.since) > 0 ? [] : [`${ask.version} is not newer than ${ask.since}`]
}
export function versionFacts(asked: Ask): Fact[] {
  const { version, since, commit, images = [], files = [], uses = [] } = asked as VersionAsk, each = (label: string, list: Thing[]): Fact[] => list.map(({ name, digest }) => ({ label, value: `${name}, ${digest}` }))
  return [{ label: 'Version', value: `${version}, after ${since}` }, ...uses.map(value => ({ label: 'What will use it', value })), { label: 'Commit', value: commit }, ...each('Image', images), ...each('File', files)]
}

type Around = { github: GitHub, keep: Pick<Keep, 'fact' | 'wasLetIn'>, address: string, store: Registry, check: Checker, organisation: string, app: number }
export function versionLooks({ github, keep, address, store, check, organisation, app }: Around) {
  const had = new Map<string, { at: number, proofs: Proof[] }>()

  async function look(ask: VersionAsk, world: World): Promise<Proof[]> {
    const { version, since, commit } = ask, out: Proof[] = [], short = commit.slice(0, 7)
    const fine = (what: string, says: string) => out.push({ what, says, holds: false }), holds = (what: string, says: string) => out.push({ what, says, holds: true }), only = (what: string, says: string) => out.push({ what, says, holds: false, missing: true })
    const tagOf = async (name: string): Promise<string | undefined> => { const { status, json } = await github.get(ask.app, `commits/${encodeURIComponent(`tags/${name}`)}`, { missing: true }); return status === 200 ? String(json.sha) : undefined }

    const main = await github.get(ask.app, `compare/${commit}...main?per_page=1`, { missing: true }), [before, there] = [await tagOf(since), await tagOf(version)]
    if (main.status === 200 && ['ahead', 'identical'].includes(main.json.status)) fine('Commit', `${short} stands on main`); else holds('Commit', `The commit ${short} is not on main`)
    if (there && there !== commit) holds('Version', `${version} exists already, and stands on another commit`)
    if (!before) holds('Version', `There is no ${since} that this version could follow`)
    else {
      const { json } = await github.get(ask.app, `compare/${before}...${commit}?per_page=100`)
      if (json.status !== 'ahead') holds('Changes', `This version does not follow ${since}`)
      else if (json.total_commits > json.commits.length) holds('Changes', `There are ${json.total_commits} changes in it, more than we can look at. Bring them out in smaller steps`)
      else {
        const open: string[] = [], many = json.commits.length
        let bare = 0
        for (const { sha } of json.commits) { const title = await cameThrough(github, keep, app, ask.app, sha); if (!title) open.push(String(sha)); else if (title.includes(NO_KEY)) bare++ }
        // Nobody else has read those without a key either. So each kind is named, and the number has both.
        const unread = open.length + bare, count = unread === many ? (many === 1 ? 'the change in it' : `any of the ${many} changes in it`) : `${unread} of the ${many} changes in it`, where = `${address}/requests/${ask.app}/${open[0]}`
        if (bare) only('Changes', `${bare < many ? `${bare} of the ${many} changes` : many === 1 ? 'The change' : `All ${many} changes`} since ${since} went in without a key, because one person built this alone. Your yes counts for ${bare === 1 ? 'it' : 'them'} too`)
        if (!open.length && !bare) fine('Changes', `${many === 1 ? 'one' : many} since ${since}, ${many === 1 ? '' : 'each '}let in here`)
        else if (open.length && world.alone) only('Changes', `Nobody else has read ${count}. You are the only real person here, so your yes counts for that too. The first one: ${where}`)
        else if (open.length) holds('Changes', `Nobody else has read ${count}. The first one can still be read at ${where}`)
      }
    }

    const signers = (world.lists.versions.tool ?? []).map(v => workflow(sharedBuild, 'tool.yml', v))
    for (const { name, digest } of ask.images) {
      if (world.lists.blocked.includes(digest)) { holds('Image', `Security has blocked the image ${name}`); continue }
      try {
        const beside = await besideImage(store, `${organisation}/${name}`, digest)
        for (const type of [BUILD_RECORD, PARTS_LIST]) if ((await check(beside.image, beside.bundles, { type, signers, repository: ask.app, branch: 'main' })).commit !== commit) throw new NoProof(`It was built from another commit than ${short}`)
        fine('Image', `${name} was built from ${short} on main, by our own shared build`)
      } catch (error) {
        if (error instanceof NoProof) holds('Image', `The image ${name} does not count. ${error.message}`)
        else if (error instanceof Missing) only('Image', `Our own store does not have the image ${name} yet, so only Pave has compared it`)
        else throw error
      }
    }
    if (ask.files.length) only('Files', `Only Pave has compared ${ask.files.length === 1 ? `the file ${ask.files[0]!.name}` : `the ${ask.files.length} files`} with its signature. GitHub shows a draft to nobody who may only read`)
    return out
  }

  /** Every 15 seconds somebody asks, and little changes. So an answer counts for two minutes, and for ten seconds when a person looks. */
  return async (request: Request, world: World, person = false): Promise<Proof[]> => {
    const { change } = request, ask = request.ask as VersionAsk
    if (change.problems?.length) return []
    const about = JSON.stringify([ask, world.alone, world.lists.versions.tool, world.lists.blocked]), known = had.get(about), proofs = known && Date.now() - known.at < (person ? 10_000 : 120_000) ? known.proofs : await look(ask, world)
    if (proofs !== known?.proofs) { if (had.size > 50) had.clear(); had.set(about, { at: Date.now(), proofs }) }
    change.problems = [...change.problems ?? [], ...proofs.filter(p => p.holds).map(p => p.says)]
    return proofs
  }
}
