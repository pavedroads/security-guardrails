// Somebody made a new passkey for a real account. Its owner hears of it at once, so nobody brings one in behind their back.
// The issue names the account and nothing else, because strangers read it too. It closes when the passkey counts, or when it is gone.
import { isRobot } from '@pavedroads/company-specs/words'
import type { GitHub, Rights } from './github.ts'
import type { Keep } from './keep.ts'
import { clock } from './page.ts'
import type { Passkeys } from './passkeys.ts'

const ISSUES: Rights = { issues: 'write' }, REPOSITORY = 'security-guardrails', FACT = 'new key '
type Options = { keep: Keep, passkeys: Passkeys, github: GitHub, address: string, site?: string, log?: (line: string) => void }

export class NewKeys {
  readonly #o: Options
  #busy: Promise<void> | undefined
  constructor(options: Options) { this.#o = options }

  /** From now on its owner has to hear of it. When GitHub is silent, the next round tries again. */
  made(id: string): Promise<void> { this.#o.keep.setFact(`${FACT}${id}`, 'to tell'); return this.round() }

  /** It never throws. */
  round(): Promise<void> { return this.#busy ??= this.#round().catch(error => (this.#o.log ?? console.log)(`a new passkey: ${error.message}`)).finally(() => { this.#busy = undefined }) }
  async #round(): Promise<void> {
    const { keep, passkeys, github } = this.#o
    for (const { name, value } of keep.facts(FACT)) {
      const id = name.slice(FACT.length), key = passkeys.one(id)
      if (value === 'to tell' && key) keep.setFact(name, String(await this.#tell(id, key.account, key.made)))
      else if (!key || key.confirmed) {
        if (value !== 'to tell') {
          const [, by] = /by (.+)$/.exec(key?.confirmed ?? '') ?? [], who = by === 'the console' ? 'Somebody confirmed it at the console of the approval machine' : by === key?.account ? 'An older passkey of the same person confirmed it' : 'Somebody from Security confirmed it'
          await github.send('POST', REPOSITORY, `issues/${value}/comments`, { body: key ? `${who}. The passkey counts now.` : 'This passkey is gone. Nobody can say yes with it.' }, ISSUES)
          await github.send('PATCH', REPOSITORY, `issues/${value}`, { state: 'closed' }, ISSUES)
        }
        keep.dropFact(name)
      }
    }
  }

  async #tell(id: string, account: string, made: string): Promise<number> {
    const { github, address, site = 'https://pavedroads.dev' } = this.#o, number = id.slice(0, 12), mark = `<!-- new passkey ${number} -->`
    const had = (await github.all(REPOSITORY, 'issues?state=open', { rights: ISSUES })).find(i => isRobot(i.user, 'approval') && String(i.body).includes(mark))
    if (had) return had.number
    const body = `Somebody who is signed in as @${account} made a new passkey for the approval page, at ${clock(made)}. Its number begins with \`${number}\`. It counts for nothing yet.

- **Was it you?** Confirm it with your older passkey, or ask somebody from Security: ${address}/keys
- **Was it not you?** Then somebody else has your sign-in. Press the button here at once: ${address}/not-me/key

This closes by itself when the passkey counts, or when it is gone. More about it: ${site}/do/my-key-is-gone/

${mark}`
    return (await github.issue(REPOSITORY, { title: 'A new passkey waits for its yes', body, assignees: [account] }, ISSUES)).number
  }
}
