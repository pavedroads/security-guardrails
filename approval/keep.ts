// What the approval service remembers: one small database beside the program. The passkeys lie in the same file (passkeys.ts).
import { DatabaseSync } from 'node:sqlite'
import { appOf } from '@pavedroads/company-specs/words'

export type Answer = { request: string, digest: string, head: string, account: string, standIn: boolean, answer: 'yes' | 'no', reason: string, at: string }
/** A yes for the same request when it said something else, with the text that they signed. `taken`: somebody took that yes back. */
export type Earlier = { account: string, head: string, at: string, text: string, taken: boolean }
/** A text that people have answered, and the last word of each about exactly this text. */
export type Past = { text: string, answers: (Answer & { taken: boolean })[] }
export type LetIn = { repository: string, number: number, head: string, title: string, at: string }

const now = (): string => new Date().toISOString()

/** An app stands here under its one name, whatever its repository is called. So a repository can get another name, and no line in here changes: what somebody said counts on, and nobody is asked twice.
 *  `name`: a repository, alone or with a number or a commit behind it. */
export const kept = (name: string): string => { const [repository = '', ...rest] = name.split('/'); return [appOf(repository) ?? repository, ...rest].join('/') }
const marks = (all: string[]): string => all.map(() => '?').join(', ')

export class Keep {
  readonly db: DatabaseSync

  constructor(file: string) {
    this.db = new DatabaseSync(file)
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS answers (
        request TEXT NOT NULL, digest TEXT NOT NULL, head TEXT NOT NULL, account TEXT NOT NULL, stand_in INTEGER NOT NULL,
        answer TEXT NOT NULL, reason TEXT NOT NULL, text TEXT NOT NULL, proof TEXT NOT NULL, at TEXT NOT NULL, void TEXT) STRICT;
      CREATE TABLE IF NOT EXISTS let_in (repository TEXT, number INTEGER, head TEXT, title TEXT, at TEXT, PRIMARY KEY (repository, number, head)) STRICT;
      CREATE TABLE IF NOT EXISTS checks (repository TEXT, head TEXT, id INTEGER, said TEXT, PRIMARY KEY (repository, head)) STRICT;
      CREATE TABLE IF NOT EXISTS facts (name TEXT PRIMARY KEY, value TEXT NOT NULL, at TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS permits (request TEXT, digest TEXT, permit TEXT, bundle TEXT, at TEXT, PRIMARY KEY (request, digest)) STRICT;
      CREATE TABLE IF NOT EXISTS letters (record TEXT, body TEXT, sent TEXT, PRIMARY KEY (record, body)) STRICT;
      CREATE TABLE IF NOT EXISTS records (record TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS alarms (name TEXT PRIMARY KEY, repository TEXT, number INTEGER, since TEXT, last TEXT, ended TEXT) STRICT;
    `)
  }

  /** An answer is never changed. A later one of the same person counts instead of it. */
  answered(a: Omit<Answer, 'at'>, text: string, proof: object) {
    this.db.prepare('INSERT INTO answers VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)').run(kept(a.request), a.digest, a.head, a.account, a.standIn ? 1 : 0, a.answer, a.reason, text, JSON.stringify(proof), now())
  }
  /** The last word of each person about exactly this text. Two digests: the same text, with each of two names of its repository. */
  answers(request: string, ...digests: string[]): Answer[] {
    const all = this.db.prepare(`SELECT * FROM answers WHERE request = ? AND digest IN (${marks(digests)}) AND void IS NULL ORDER BY at, rowid`).all(kept(request), ...digests) as any[]
    return [...new Map(all.map(a => [a.account, { ...a, standIn: a.stand_in === 1 } as Answer])).values()]
  }
  /** Everybody who said yes to this request before it became what it is now, and has not answered since. */
  earlier(request: string, ...digests: string[]): Earlier[] {
    const all = this.db.prepare("SELECT * FROM answers WHERE request = ? AND answer = 'yes' ORDER BY at, rowid").all(kept(request)) as any[], now = new Set(this.answers(request, ...digests).map(a => a.account))
    return [...new Map(all.filter(a => !now.has(a.account)).map(a => [a.account, { account: a.account, head: a.head, at: a.at, text: a.text, taken: a.void !== null } as Earlier])).values()]
  }
  /** All that was ever said about a request, the newest text first. For whoever comes back when it is over. */
  past(request: string): Past[] {
    const all = this.db.prepare('SELECT * FROM answers WHERE request = ? ORDER BY at, rowid').all(kept(request)) as any[]
    return [...Map.groupBy(all, a => a.digest).values()].reverse().map(said => ({ text: said[0].text, answers: [...new Map(said.map(a => [a.account, { ...a, standIn: a.stand_in === 1, taken: a.void !== null }])).values()] }))
  }
  /** "That was not me", or Security puts somebody out: every yes of theirs that nobody has used yet is asked again. A no of theirs stands: nobody lets something in because the one who stopped it has gone. From and until: when this name was theirs. */
  takeBack(account: string, why: string, from = '', until = '~'): number {
    return Number(this.db.prepare(`UPDATE answers SET void = ? WHERE account = ? AND at >= ? AND at < ? AND answer = 'yes' AND void IS NULL AND request NOT IN (SELECT repository || '/' || number FROM let_in) AND 'answered ' || request NOT IN (SELECT name FROM facts)`).run(`${now()} ${why}`, account, from, until).changes)
  }
  /** All of it, or nothing: also when this machine stops in the middle. */
  together<T>(all: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try { const out = all(); this.db.exec('COMMIT'); return out } catch (error) { this.db.exec('ROLLBACK'); throw error }
  }

  letIn(repository: string, number: number, head: string, title: string) { this.db.prepare('INSERT OR IGNORE INTO let_in VALUES (?, ?, ?, ?, ?)').run(kept(repository), number, head, title, now()) }
  wasLetIn(repository: string, number: number, head: string): LetIn | undefined { return this.db.prepare('SELECT * FROM let_in WHERE repository = ? AND number = ? AND head = ?').get(kept(repository), number, head) as any }
  stop(repository: string, number: number, head: string) { this.db.prepare('DELETE FROM let_in WHERE repository = ? AND number = ? AND head = ?').run(kept(repository), number, head) }

  check(repository: string, head: string): { id: number, said: string } | undefined { return this.db.prepare('SELECT id, said FROM checks WHERE repository = ? AND head = ?').get(kept(repository), head) as any }
  setCheck(repository: string, head: string, id: number, said: string) { this.db.prepare('INSERT OR REPLACE INTO checks VALUES (?, ?, ?, ?)').run(kept(repository), head, id, said) }

  fact(name: string): string | undefined { return (this.db.prepare('SELECT value FROM facts WHERE name = ?').get(name) as any)?.value }
  setFact(name: string, value: string) { this.db.prepare('INSERT OR REPLACE INTO facts VALUES (?, ?, ?)').run(name, value, now()) }
  facts(begin: string): { name: string, value: string }[] { return this.db.prepare('SELECT name, value FROM facts WHERE substr(name, 1, ?) = ? ORDER BY at').all(begin.length, begin) as any }
  dropFact(name: string) { this.db.prepare('DELETE FROM facts WHERE name = ?').run(name) }

  permit(request: string, digest: string): { permit: string, bundle: string } | undefined { return this.db.prepare('SELECT permit, bundle FROM permits WHERE request = ? AND digest = ?').get(kept(request), digest) as any }
  setPermit(request: string, digest: string, permit: string, bundle = '') { this.db.prepare('INSERT OR IGNORE INTO permits VALUES (?, ?, ?, ?, ?)').run(kept(request), digest, permit, bundle, now()) }

  /** What Pave still has to hear. It stays here until Pave has taken it. */
  tell(record: string, body: object) { this.db.prepare('INSERT OR IGNORE INTO letters VALUES (?, ?, NULL)').run(record, JSON.stringify(body)) }
  untold(): { record: string, body: string }[] { return this.db.prepare('SELECT record, body FROM letters WHERE sent IS NULL ORDER BY rowid').all() as any }
  told(record: string, body: string) { this.db.prepare('UPDATE letters SET sent = ? WHERE record = ? AND body = ?').run(now(), record, body) }

  record(record: string): any { const r = this.db.prepare('SELECT body FROM records WHERE record = ?').get(record) as any; return r && JSON.parse(r.body) }
  setRecord(record: string, body: object) { this.db.prepare('INSERT OR REPLACE INTO records VALUES (?, ?)').run(record, JSON.stringify(body)) }
}
