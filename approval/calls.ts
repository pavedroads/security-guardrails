// The approval service calls outwards only. Every call to Pave carries its own short paper, signed by the key service on this machine.
// The others hold only the public half, so nothing that lies elsewhere can speak in our name.
import { createHash, randomUUID } from 'node:crypto'

/** How long an order counts, in seconds. It is written into the order, and Pave and the sign-in read it there: no other place has a number. Long enough for a Pave that starts anew in between.
 *  What it costs: an order that hangs somewhere can still put somebody out five minutes after it was given, although two people have let them in by then. So Pave brings one after the other, and the one that lets them in comes last. */
export const ORDER = 300
const text = (data: string): string => Buffer.from(data).toString('base64url')
export type Pave = { call: (method: 'GET' | 'POST', path: string, body?: object) => Promise<Response>, order: (name: string, by: string, order?: 'out' | 'in') => Promise<string>, hurry: (order: object) => Promise<string> }

export function openPave(address: string, sign: (bytes: Buffer) => Promise<Buffer>): Pave {
  async function paper(typ: 'call+jwt' | 'order+jwt', audience: string, claims: object): Promise<string> {
    const now = Math.floor(Date.now() / 1000), seconds = typ === 'order+jwt' ? ORDER : 60
    const said = `${text(JSON.stringify({ alg: 'EdDSA', typ, kid: 'approval-calls' }))}.${text(JSON.stringify({ iss: 'approval', aud: audience, iat: now, exp: now + seconds, jti: randomUUID(), ...claims }))}`
    return `${said}.${(await sign(Buffer.from(said))).toString('base64url')}`
  }
  return {
    async call(method, path, body) {
      const said = body === undefined ? '' : JSON.stringify(body)
      const pass = await paper('call+jwt', address, { call: `${method} ${path}`, body: createHash('sha256').update(said).digest('base64url') })
      return fetch(address + path, { method, signal: AbortSignal.timeout(10_000), ...(said ? { body: said } : {}), headers: { authorization: `Bearer ${pass}`, ...(said ? { 'content-type': 'application/json' } : {}) } })
    },
    // Security puts somebody out: Pave carries this paper to the program people, and can't write one itself.
    order: (name, by, order = 'out') => paper('order+jwt', 'people', { order, name, by }),
    // What somebody stopped in a hurry (hurry.ts): this paper is for Pave itself.
    hurry: order => paper('order+jwt', 'pave', order),
  }
}
