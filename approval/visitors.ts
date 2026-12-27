// Who opens the approval page. The sign-in says their name; the passkey comes later, for every single yes.
import { createHash, randomBytes } from 'node:crypto'
import { createRemoteJWKSet, jwtVerify } from 'jose'

const random = () => randomBytes(32).toString('base64url')
const cookie = (name: string, value: string, seconds: number) => `__Host-${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${seconds}`
const read = (header: string | undefined, name: string) => header?.split(/; */).find(c => c.startsWith(`__Host-${name}=`))?.slice(name.length + 8)

export class Visitors {
  #issuer: string
  #address: string
  #keys: ReturnType<typeof createRemoteJWKSet>
  #starts = new Map<string, { verifier: string, to: string, until: number }>()
  #visits = new Map<string, { account: string, pass: string, until: number }>()

  constructor(issuer: string, address: string) {
    this.#issuer = issuer
    this.#address = address
    this.#keys = createRemoteJWKSet(new URL(`${issuer}/protocol/openid-connect/certs`), { cacheMaxAge: 300_000 })
  }

  // GET /sign-in?to=/requests/42
  start(to: string): { location: string, cookie: string } {
    for (const [old, s] of this.#starts) if (s.until < Date.now()) this.#starts.delete(old)
    const state = random(), verifier = random()
    this.#starts.set(state, { verifier, to: /^\/(?!\/)[\w./-]*$/.test(to) ? to : '/', until: Date.now() + 600_000 })
    return {
      cookie: cookie('start', state, 600),
      location: `${this.#issuer}/protocol/openid-connect/auth?${new URLSearchParams({
        client_id: 'approval', response_type: 'code', scope: 'openid', redirect_uri: `${this.#address}/signed-in`, state,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
      })}`,
    }
  }

  // GET /signed-in?code&state&iss
  async back(query: URLSearchParams, cookies: string | undefined): Promise<{ to: string, cookie: string }> {
    const state = query.get('state') ?? '', begun = this.#starts.get(state)
    this.#starts.delete(state)
    if (!begun || begun.until < Date.now() || read(cookies, 'start') !== state || query.get('iss') !== this.#issuer || !query.get('code')) throw new Error('Your sign-in took too long, was used already, or was not started here. Nothing is lost: please sign in once more.')
    const answer = await fetch(`${this.#issuer}/protocol/openid-connect/token`, {
      method: 'POST', signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({ grant_type: 'authorization_code', client_id: 'approval', code: query.get('code')!, redirect_uri: `${this.#address}/signed-in`, code_verifier: begun.verifier }),
    })
    if (!answer.ok) throw new Error('Your sign-in did not go through. Nothing is lost: please sign in once more.')
    const { access_token: pass } = await answer.json() as any
    const { payload } = await jwtVerify(pass, this.#keys, { issuer: this.#issuer, audience: 'approval', algorithms: ['RS256'], requiredClaims: ['exp', 'preferred_username'] })
    if (payload.typ !== 'Bearer') throw new Error('This is not a pass.')
    const visit = random()
    for (const [old, v] of this.#visits) if (v.until < Date.now()) this.#visits.delete(old)
    this.#visits.set(visit, { account: String(payload.preferred_username), pass, until: payload.exp! * 1000 })
    return { to: begun.to, cookie: cookie('visit', visit, payload.exp! - Math.floor(Date.now() / 1000)) }
  }

  // Undefined: send them to /sign-in. A visit lasts as long as its pass, four minutes, and the next one needs no click while they are signed in.
  who(cookies: string | undefined): string | undefined {
    const visit = this.#visits.get(read(cookies, 'visit') ?? '')
    return visit && visit.until > Date.now() ? visit.account : undefined
  }

  // Signing out: this visit is over, here and in the browser. The sign-in is not asked, so it goes on.
  forget(cookies: string | undefined): string {
    this.#visits.delete(read(cookies, 'visit') ?? '')
    return cookie('visit', '', 0)
  }

  // Right before a yes counts. Here a sign-in that does not answer means no: nothing is lost, they ask again.
  async stillIn(cookies: string | undefined): Promise<string> {
    const id = read(cookies, 'visit') ?? '', visit = this.#visits.get(id)
    if (!visit || visit.until < Date.now()) throw new Error('Sign in first.')
    const answer = await fetch(`${this.#issuer}/protocol/openid-connect/userinfo`, { headers: { authorization: `Bearer ${visit.pass}` }, signal: AbortSignal.timeout(5_000) })
    if (answer.status === 401 || answer.status === 403) this.#visits.delete(id)
    if (!answer.ok) throw new Error(answer.status >= 500 ? 'The sign-in does not answer. It is not you' : 'Your sign-in has ended.')
    return visit.account
  }

  // For the browser all our names are one site, also the pages of apps. So a cookie proves nothing about where a click came from.
  fromOurPage(headers: { origin?: string, 'sec-fetch-site'?: string | string[] }): boolean {
    return headers.origin === this.#address && (headers['sec-fetch-site'] ?? 'same-origin') === 'same-origin'
  }
}

export const pageHeaders = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin', 'referrer-policy': 'same-origin',
  'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'permissions-policy': 'publickey-credentials-get=(self), publickey-credentials-create=(self)',
}
