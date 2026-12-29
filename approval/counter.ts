// The counter between two users of this machine. pave-outside looks at everything, and holds no password. What it may do at GitHub it asks for here.
// systemd starts this as the user `approval` for each question, with the connection as its input and output (pave-counter.socket). So it answers also while the approval service stands still.
//   token product-api-refunds   a token for this one repository and one hour. It reads files and writes issues, so nobody can set the check "approval" with it, or sign a permit
//   past                        what came past us in `company-org`, `security-guardrails` and `platform-deployments`, for the alarm to Security
//   believed                    the commit of `company-org` that counts, so that nobody who came past us decides who hears of it
//   looks                       the permits for a look into production that hold now, for whoever is on call. They tell no name and no reason
import { readFileSync } from 'node:fs'
import { connect } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { appJwt, GitHub, type Rights, Said } from './github.ts'
import { openKeys, signAsApp } from './keys.ts'

export type Parts = { token: (repository: string, rights: Rights) => Promise<{ token: string, expires_at: string }>, past: () => object, believed: () => object, looks: () => object }
export const ALARMS: Rights = { contents: 'read', issues: 'write' }
/** No alarm belongs there, and strangers must not read what the scanner found. */
const CLOSED = ['security-scanning-results']

export async function answer(question: string, parts: Parts): Promise<object> {
  const repository = /^token ([a-z0-9._-]{1,100})$/i.exec(question.trim())?.[1]
  if (repository && !CLOSED.includes(repository.toLowerCase())) {
    try { const { token, expires_at } = await parts.token(repository, ALARMS); return { token, expires_at } } catch (error) {
      // GitHub gives none for a name that it does not have. Whoever asks hears that, and can ask for the other name of the same repository (github.ts).
      if (error instanceof Said) return { no: error.message, status: error.status }
      throw error
    }
  }
  if (question.trim() === 'past') return parts.past()
  if (question.trim() === 'believed') return parts.believed()
  if (question.trim() === 'looks') return parts.looks()
  return { no: 'This counter gives a token for the issues of one repository, says what came past us, which commit of company-org counts, and who may look inside now. Nothing else.' }
}

export type OpenLook = { record: string, app: string, since: string, until: string }
/** What production.ts wrote down with each permit for a look, as long as it holds. */
export const openLooks = (facts: { name: string, value: string }[], now = new Date()): OpenLook[] => facts.map(({ name, value }) => ({ record: name.slice(5), ...JSON.parse(value) })).filter(look => Date.parse(look.until) > now.getTime())

/** What the approval service has written down for the check from outside. */
export const written = (read: <T>(ask: (db: DatabaseSync) => T) => T): Omit<Parts, 'token'> => {
  const fact = (db: DatabaseSync, name: string): string | undefined => (db.prepare('SELECT value FROM facts WHERE name = ?').get(name) as { value: string } | undefined)?.value
  return {
    past: () => read(db => JSON.parse(fact(db, 'came past us') ?? '[]')),
    believed: () => read(db => ({ commit: fact(db, 'believed company-org') })),
    looks: () => read(db => openLooks(db.prepare("SELECT name, value FROM facts WHERE name LIKE 'look R-%'").all() as any)),
  }
}

/** The other side of the counter. */
export async function ask(address: string, question: string): Promise<any> {
  const line = connect(address)
  let text = ''
  line.setTimeout(30_000, () => line.destroy(new Error('the counter does not answer')))
  line.end(question)
  for await (const part of line) text += part
  if (!text) throw new Error('the counter gave no answer')
  const said = JSON.parse(text)
  if (said.no) throw new Said(said.no, said.status ?? 0)
  return said
}

if (import.meta.main) {
  const settings = JSON.parse(readFileSync('/etc/approval/settings.json', 'utf8'))
  const read = <T>(ask: (db: DatabaseSync) => T): T => { const db = new DatabaseSync(`${settings.data}/approval.db`, { readOnly: true }); try { return ask(db) } finally { db.close() } }
  let question = ''
  for await (const part of process.stdin) question += part
  const said = await answer(question, {
    token: (repository, rights) => new GitHub({ organisation: settings.organisation, jwt: appJwt(settings.app, signAsApp(openKeys(settings.keyService, `${settings.secrets}/approval.password`))) }).make(repository, rights),
    ...written(read),
  }).catch((error: Error) => { console.error(error.message); return { no: error.message } })
  process.stdout.write(JSON.stringify(said))
}
