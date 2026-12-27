// The sign-in says who somebody is. The passkey says that they agree to exactly this. The approval service keeps the passkeys itself.
import { createHash, randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from '@simplewebauthn/server'

export class Refused extends Error {}

type Key = { id: string, account: string, key: Uint8Array, counter: number, transports: string, made: string, confirmed: string | null, stand_in: number }
type Question = { challenge: string, account: string, kind: string, nonce: string, what: string, until: number }

const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url')

export class Passkeys {
  #db: DatabaseSync
  #rpID: string
  #origin: string

  constructor(file: string, address: string) {
    this.#origin = new URL(address).origin
    this.#rpID = new URL(address).hostname
    this.#db = new DatabaseSync(file)
    this.#db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS keys (
        id TEXT PRIMARY KEY, account TEXT NOT NULL, key BLOB NOT NULL, counter INTEGER NOT NULL, transports TEXT NOT NULL,
        made TEXT NOT NULL, confirmed TEXT, stand_in INTEGER NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS questions (
        challenge TEXT PRIMARY KEY, account TEXT NOT NULL, kind TEXT NOT NULL, nonce TEXT NOT NULL, what TEXT NOT NULL, until INTEGER NOT NULL) STRICT;
    `)
  }

  keysOf(account: string, alsoWaiting = false): Key[] {
    return this.#db.prepare(`SELECT * FROM keys WHERE account = ? ${alsoWaiting ? '' : 'AND confirmed IS NOT NULL'}`).all(account) as any
  }

  one(id: string): Key | undefined { return this.#db.prepare('SELECT * FROM keys WHERE id = ?').get(id) as any }

  waiting(): Key[] { return this.#db.prepare('SELECT * FROM keys WHERE confirmed IS NULL ORDER BY made').all() as any }

  // The challenge is made of 32 random bytes and the exact text that the page shows. So the passkey signs this very request,
  // and everybody who has the record can check it later.
  #question(account: string, kind: string, what: string): Uint8Array<ArrayBuffer> {
    const nonce = randomBytes(32)
    const challenge = createHash('sha256').update(nonce).update(what).digest()
    this.#db.prepare('DELETE FROM questions WHERE until < ?').run(Date.now())
    this.#db.prepare('INSERT INTO questions VALUES (?, ?, ?, ?, ?, ?)').run(text(challenge), account, kind, text(nonce), what, Date.now() + 120_000)
    return Uint8Array.from(challenge)
  }

  // Taken out before anything is checked. So the same yes sent twice finds nothing the second time.
  #take(account: string, kind: string, clientData: string): Question {
    let asked = ''
    try { asked = String(JSON.parse(Buffer.from(clientData, 'base64url').toString()).challenge) } catch { /* finds nothing below */ }
    const question = this.#db.prepare('DELETE FROM questions WHERE challenge = ? AND account = ? AND kind = ? RETURNING *').get(asked, account, kind) as Question | undefined
    if (!question || question.until < Date.now()) throw new Refused('This was answered already, or two minutes have passed. Nothing happened. Ask again.')
    return question
  }

  // what: the text of the request as the page shows it, with repository, number, commit or digest, target and size.
  async askYes(account: string, what: string) {
    const keys = this.keysOf(account)
    if (!keys.length) throw new Refused(this.keysOf(account, true).length ? 'Your passkey waits until somebody has confirmed it. "My passkeys" says who can.' : 'You have no passkey here yet. Make one under "My passkeys".')
    return generateAuthenticationOptions({
      rpID: this.#rpID, challenge: this.#question(account, 'yes', what), timeout: 120_000, userVerification: 'required',
      allowCredentials: keys.map(k => ({ id: k.id, transports: JSON.parse(k.transports) })),
    })
  }

  async yes(account: string, response: AuthenticationResponseJSON) {
    const question = this.#take(account, 'yes', response?.response?.clientDataJSON ?? '')
    const key = this.keysOf(account).find(k => k.id === response.id)
    if (!key) throw new Refused('This passkey does not count here. "My passkeys" shows which of yours do.')
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response, expectedChallenge: question.challenge, expectedOrigin: this.#origin, expectedRPID: this.#rpID, requireUserVerification: true,
      credential: { id: key.id, publicKey: Uint8Array.from(key.key), counter: key.counter, transports: JSON.parse(key.transports) },
    }).catch(error => { throw new Refused(`The passkey did not fit: ${error.message}`) })
    if (!verified) throw new Refused('The passkey did not fit, so nothing happened. Try it once more.')
    this.#db.prepare('UPDATE keys SET counter = ? WHERE id = ?').run(authenticationInfo.newCounter, key.id)
    const { clientDataJSON, authenticatorData, signature } = response.response
    return { account, what: question.what, standIn: key.stand_in === 1, proof: { nonce: question.nonce, key: key.id, publicKey: text(key.key), clientDataJSON, authenticatorData, signature } }
  }

  async askKey(account: string) {
    return generateRegistrationOptions({
      rpName: 'Paved Roads approval page', rpID: this.#rpID, userName: account, userDisplayName: account,
      userID: Uint8Array.from(createHash('sha256').update(`approval:${account}`).digest()),
      challenge: this.#question(account, 'key', ''), timeout: 120_000, attestationType: 'none',
      excludeCredentials: this.keysOf(account, true).map(k => ({ id: k.id, transports: JSON.parse(k.transports) })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    })
  }

  // The new key waits. It counts from confirm() on.
  async addKey(account: string, response: RegistrationResponseJSON, standIn = false): Promise<string> {
    const question = this.#take(account, 'key', response?.response?.clientDataJSON ?? '')
    const { verified, registrationInfo } = await verifyRegistrationResponse({
      response, expectedChallenge: question.challenge, expectedOrigin: this.#origin, expectedRPID: this.#rpID, requireUserVerification: true,
    }).catch(error => { throw new Refused(`The new passkey did not fit: ${error.message}`) })
    if (!verified || !registrationInfo) throw new Refused('The new passkey did not fit.')
    const { id, publicKey, counter, transports } = registrationInfo.credential
    this.#db.prepare('INSERT INTO keys VALUES (?, ?, ?, ?, ?, ?, NULL, ?)').run(id, account, publicKey, counter, JSON.stringify(transports ?? []), new Date().toISOString(), standIn ? 1 : 0)
    return id
  }

  // by: the yes of the person's old key, or of one person from Security, to the text confirmText(). The caller has checked their team line.
  confirmText(id: string): string {
    const key = this.#db.prepare('SELECT * FROM keys WHERE id = ? AND confirmed IS NULL').get(id) as Key | undefined
    if (!key) throw new Refused('No passkey waits under this number. Somebody has confirmed it already, or it is gone.')
    return `Let the passkey ${id} say yes for ${key.account}. It was made at ${key.made}.`
  }

  confirm(id: string, yes: { account: string, what: string }) {
    if (yes.what !== this.confirmText(id)) throw new Refused('This yes was for something else.')
    this.#db.prepare('UPDATE keys SET confirmed = ? WHERE id = ?').run(`${new Date().toISOString()} by ${yes.account}`, id)
  }

  // Somebody takes a passkey of their own away: the old one after a new one counts, or one that nobody has confirmed.
  awayText(id: string): string {
    const key = this.one(id)
    if (!key) throw new Refused('No passkey has this number.')
    return `Take the passkey ${id} of ${key.account} away. It was made at ${key.made}.`
  }

  away(id: string) { this.#db.prepare('DELETE FROM keys WHERE id = ?').run(id) }

  // "That was not me": their keys wait again, until somebody from Security has confirmed one. From and until: when this name was theirs. Whoever has it now keeps their own.
  suspend(account: string, from = '', until = '~') {
    this.#db.prepare('UPDATE keys SET confirmed = NULL WHERE account = ? AND made >= ? AND made < ?').run(account, from, until)
    if (until === '~') this.#db.prepare('DELETE FROM questions WHERE account = ?').run(account)
  }

  // Security puts somebody out: all their passkeys go, and every open question of theirs.
  out(account: string, from = '', until = '~') {
    this.suspend(account, from, until)
    this.#db.prepare('DELETE FROM keys WHERE account = ? AND made >= ? AND made < ?').run(account, from, until)
  }
}
