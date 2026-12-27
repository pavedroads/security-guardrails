// What a change of cell files does: it stops something, starts it again, goes back, or ends an app. The files say so, never what Pave calls it.
import { isDeepStrictEqual } from 'node:util'
import { appOf } from '@pavedroads/company-specs/words'
import { readFile } from './app-file.ts'
import type { Change } from './table.ts'

/** Every line `paused` of a cell, by the place where it stands. No name: the whole app. */
const stopped = (cell: any): Map<string, string> => new Map([['', cell?.paused], ...Object.entries<any>(cell?.components ?? {}).map(([name, part]) => [name, part?.paused])].filter(([, record]) => record !== undefined) as [string, string][])
const without = (thing: any, ...keys: string[]): any => Object.fromEntries(Object.entries(thing ?? {}).filter(([key, value]) => !keys.includes(key) && value !== undefined))
const parts = (cell: any, ...keys: string[]): any => Object.fromEntries(Object.entries(cell?.components ?? {}).map(([name, part]) => [name, without(part, ...keys)]))

/** Undefined: something else changes too, so this is no simple stop and no simple start. */
export function pauseIn(before: any, after: any): 'stops' | 'starts' | undefined {
  const bare = (cell: any): any => ({ ...without(cell, 'record', 'paused'), components: parts(cell, 'paused') })
  if (!before || !after || !isDeepStrictEqual(bare(before), bare(after))) return undefined
  const was = stopped(before), is = stopped(after), come = [...is].filter(([place, record]) => was.get(place) !== record), gone = [...was.keys()].filter(place => !is.has(place))
  if (come.some(([, record]) => !/^R-\d{1,9}$/.test(String(record)))) return undefined
  return come.length && !gone.length ? 'stops' : gone.length && !come.length ? 'starts' : undefined
}

/**
 * Is `after` the older file, as going back leaves it? Version, image, calls, settings, secrets and schedule come from the older one.
 * Doors, promises, copies, size and whatever is stopped stay as they are now, and so do owner, tier and data. Nothing that holds data goes away.
 * Pave writes it like this: `back` in platform-cli/api/release.ts.
 */
export function isBack(now: any, old: any, after: any): boolean {
  if (!now || !old || !after) return false
  const components = Object.fromEntries(Object.entries<any>(old.components ?? {}).map(([name, part]) => {
    const { openTo, objectives, copies, size, paused } = now.components?.[name] ?? without(part, 'paused')
    return [name, without({ ...part, openTo, objectives, copies, size, paused })]
  }))
  const resources = { ...old.resources, ...now.resources }, { paused, owner, tier, data } = now
  const wanted = without({ ...old, paused, owner, tier, data, components, resources: Object.keys(resources).length ? resources : undefined }, 'record')
  return isDeepStrictEqual(wanted, { ...without(after, 'record'), components: parts(after) })
}

/** The one app that this change ends, by its own name: all files in it go, or the line of its repository in company-org says since when it is retired. */
export function appThatEnds({ repository, files }: Pick<Change, 'repository' | 'files'>): string | undefined {
  if (repository === 'platform-deployments') {
    const apps = [...new Set(files.map(f => /^apps\/([a-z0-9-]+)\/[a-z]+\.yaml$/.exec(f.path)?.[1]))]
    return apps.length === 1 && files.every(f => f.before !== undefined && f.after === undefined) ? apps[0] : undefined
  }
  if (repository !== 'company-org' || files.length !== 1 || files[0]!.path !== 'repositories.yaml') return undefined
  const before = readFile(files[0]!.before) ?? {}, after = readFile(files[0]!.after) ?? {}, [name, ...more] = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(n => !isDeepStrictEqual(before[n], after[n]))
  if (!name || more.length || !(name in before) || typeof after[name] !== 'object' || !after[name]) return undefined
  const line = typeof before[name] === 'object' ? before[name] : { team: before[name] }
  return !line.retired && /^\d{4}-\d{2}-\d{2}$/.test(String(after[name].retired)) && isDeepStrictEqual(line, without(after[name], 'retired')) ? appOf(name) ?? name : undefined
}
