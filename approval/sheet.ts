// The sheet: what a person is asked about, as a list of plain lines. The page shows exactly these lines, and the key signs their digest.
// Whatever comes from a pull request is a value beside one of our labels. It can never become a label, a heading or a line of its own.
import { createHash } from 'node:crypto'
import { parse } from 'yaml'
import { difference, readFile } from './app-file.ts'
import type { File } from './table.ts'

export type Fact = { label: string, value: string }
export type Sheet = { heading: string, facts: Fact[], changes: string[], text: string, digest: string }

/** Letters that can't be seen, or that turn the direction of a line, become a box that everybody can see. `lines`: in a quotation a line end stays one. */
export const plain = (text: unknown, most = 300, lines = false): string => {
  const seen = (lines ? String(text ?? '').replace(/\r\n/g, '\n') : String(text ?? '')).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cs}]/gu, c => lines && c === '\n' ? c : '\u25a1')
  return seen.length > most ? `${seen.slice(0, most)} [${seen.length - most} more letters]` : seen
}

export function makeSheet(heading: string, facts: Fact[], changes: string[]): Sheet {
  const clean = { heading: plain(heading), facts: facts.map(f => ({ label: f.label, value: plain(f.value) })), changes: changes.map(c => plain(c, 500)) }
  const text = [clean.heading, ...clean.facts.map(f => `${f.label}: ${f.value}`), ...(clean.changes.length ? ['What changes:', ...clean.changes.map(c => `- ${c}`)] : [])].join('\n')
  return { ...clean, text, digest: createHash('sha256').update(text).digest('hex') }
}

/** The same lines, read back from a text that somebody signed. A value has no line end (`plain`), so each line is what it was. */
export function sheetOf(text: string): Omit<Sheet, 'text' | 'digest'> {
  const [heading = '', ...rest] = text.split('\n'), at = rest.indexOf('What changes:'), end = at < 0 ? rest.length : at
  return { heading, facts: rest.slice(0, end).map(line => { const colon = line.indexOf(': '); return { label: line.slice(0, colon), value: line.slice(colon + 2) } }), changes: rest.slice(end + 1).map(line => line.slice(2)) }
}

/** What stands here and did not stand in the text that somebody signed before, and what has gone. The commit is another one each time, so it is no news. */
export function newSince(was: string, { text }: Sheet): { now: string[], gone: string[] } {
  const lines = (all: string): string[] => all.split('\n').filter(l => !/^(Commit: |What changes:$)/.test(l)).map(l => l.replace(/^- /, '')), before = lines(was), after = lines(text)
  return { now: after.filter(l => !before.includes(l)), gone: before.filter(l => !after.includes(l)) }
}

/** A setting that nobody has written is not "none": then ours counts. Copies are two in production and one elsewhere. */
const unwritten = (fact: string): string => {
  const [, where, what] = /\benvironments (\S+) (\S+)$/.exec(fact) ?? []
  return !what ? 'none' : what === 'copies' ? `not written, so ${where === 'production' ? 2 : 1}` : 'not written'
}
/** Of a long list somebody wants to know what comes and what goes, and not to compare it name by name. */
const inList = (was = '', is = ''): string | undefined => {
  const names = (list: string): string[] => /^\[.*\]$/.test(list) ? list.slice(1, -1).split(', ') : [], before = names(was), after = names(is)
  const come = after.filter(n => !before.includes(n)), gone = before.filter(n => !after.includes(n)), stay = after.length - come.length
  return stay > 3 && come.length + gone.length ? [...come.map(n => `none → ${n}`), ...gone.map(n => `${n} → gone`), `${stay} others stay`].join(', ') : undefined
}
/** Each value of a file that will be another one: `api: copies: 2 → 3`. `shown`: facts that stand on the page already, by their whole name, because a component may be called `image` too. */
export function valuesOf(file: File, shown: string[] = []): string[] {
  const before = readFile(file.before)
  let after: any
  try { after = file.after ? parse(file.after) : undefined } catch { return [`${file.path} can't be read`] }
  const name = (fact: string): string => fact.replace(/^(components|resources|members) (\S+) ?/, (_, _part, one) => `${one}: `)
  return difference(before, after).filter(l => !['apiVersion', 'kind', ...shown].includes(l.fact)).map(l => `${name(l.fact)}: ${before === undefined ? l.is : after === undefined ? `${l.was} → gone` : inList(l.was, l.is) ?? `${l.was ?? unwritten(l.fact)} → ${l.is ?? unwritten(l.fact)}`}`.replace(/: : /, ': '))
}
