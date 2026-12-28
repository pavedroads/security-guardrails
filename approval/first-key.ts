// The very first passkey is confirmed by hand, at the console of the approval machine, with two people present, or one while there is only one. All later ones are confirmed on the page.
// node first-key.ts FILE ACCOUNT        shows the passkeys that wait for this account
// node first-key.ts FILE ACCOUNT ID     confirms exactly that one
import { Passkeys } from './passkeys.ts'

const [file, account, id] = process.argv.slice(2), address = process.env.ADDRESS ?? 'http://approve.pavedroads.localhost:7080'
const stop: (why: string) => never = why => { console.error(why); process.exit(1) }
if (!file || !account) stop('Whose passkey? The account on GitHub is missing at the end of the line.')
const passkeys = new Passkeys(file, address), all = passkeys.keysOf(account, true), waiting = all.filter(key => !key.confirmed)
if (!waiting.length) stop(all.length ? `Every passkey of ${account} counts already. Nothing is left to do here.` : `No passkey of ${account} waits. Make one on ${address}/keys, and run this line once more.`)
if (!id) {
  for (const key of waiting) console.log(`${key.id}   ${passkeys.confirmText(key.id)}`)
  console.log('\nIs it yours? "My passkeys" shows the beginning of the same number. Then run this line once more, with the whole number behind it.')
} else if (!waiting.some(key => key.id === id)) stop(`${account} has no waiting passkey with this number. Run the line without it, and it shows the right one.`)
else { passkeys.confirm(id, { account: 'the console', what: passkeys.confirmText(id) }); console.log(`From now on this passkey can say yes for ${account}.`) }
