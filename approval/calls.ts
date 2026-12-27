// The approval service calls outwards only. Every call to Pave carries its own short paper, signed by the key service on this machine.
// The others hold only the public half, so nothing that lies elsewhere can speak in our name.
import { createHash, randomUUID } from 'node:crypto'

/** How long an order counts, in seconds. It is written into the order, and Pave and the sign-in read it there: no other place has a number. Long enough for a Pave that starts anew in between.
 *  One that hangs somewhere does no harm: the sign-in takes no list that is older than the one it has. */
export const ORDER = 300
/** Everybody who is out, by the number of each of their accounts on GitHub, by "github.NAME" while nobody here knows the number, and an invented person by the name. Beside each stands when, and by whom.
 *  `serial` grows with each change. `after`: the ones before it that this service has sent, from the last one that the sign-in had for sure. So it sees when we have forgotten something. `asks`: is it so for these by now? Whoever is on the list has to be shut out, and whoever is not has to be able to sign in.
 *  `order` is for Pave, which can't read the rest. "out": somebody has to go, and when this paper waits at the sign-in for longer than a minute Pave calls Platform, at night too. */
export type OutList = { serial: number, after: number[], out: Record<string, string>, asks: string[], order: 'out' | 'in' }
const text = (data: string): string => Buffer.from(data).toString('base64url')
export type Pave = { call: (method: 'GET' | 'POST', path: string, body?: object) => Promise<Response>, order: (list: OutList) => Promise<string>, hurry: (order: object) => Promise<string> }

export function openPave(address: string, sign: (bytes: Buffer) => Promise<Buffer>): Pave {
  async function paper(typ: 'call+jwt' | 'order+jwt' | 'people-out+jwt', audience: string, claims: object): Promise<string> {
    const now = Math.floor(Date.now() / 1000), seconds = typ === 'call+jwt' ? 60 : ORDER
    const said = `${text(JSON.stringify({ alg: 'EdDSA', typ, kid: 'approval-calls' }))}.${text(JSON.stringify({ iss: 'approval', aud: audience, iat: now, exp: now + seconds, jti: randomUUID(), ...claims }))}`
    return `${said}.${(await sign(Buffer.from(said))).toString('base64url')}`
  }
  return {
    async call(method, path, body) {
      const said = body === undefined ? '' : JSON.stringify(body)
      const pass = await paper('call+jwt', address, { call: `${method} ${path}`, body: createHash('sha256').update(said).digest('base64url') })
      return fetch(address + path, { method, signal: AbortSignal.timeout(10_000), ...(said ? { body: said } : {}), headers: { authorization: `Bearer ${pass}`, ...(said ? { 'content-type': 'application/json' } : {}) } })
    },
    // Who is out, always all of them: Pave carries this paper to the program people beside the sign-in, and can't write one itself.
    order: list => paper('people-out+jwt', 'people', list),
    // What somebody stopped in a hurry (hurry.ts): this paper is for Pave itself.
    hurry: order => paper('order+jwt', 'pave', order),
  }
}
