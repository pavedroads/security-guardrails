// A sign-in for tests: it knows the code flow, and lets in whoever the test names.
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { createServer } from 'node:http'

const b = (d: any) => Buffer.from(JSON.stringify(d)).toString('base64url')
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const paper = (claims: any) => { const p = `${b({ alg: 'RS256', kid: 'k' })}.${b(claims)}`; return `${p}.${sign('sha256', Buffer.from(p), privateKey).toString('base64url')}` }

export async function fakeSignIn(t: { after: (f: () => void) => void }) {
  const codes = new Map<string, any>()
  const server = createServer(async (q, a) => {
    let body = ''; for await (const p of q) body += p
    const form = new URLSearchParams(body), path = q.url!.replace('/realms/pavedroads', '')
    if (path === '/protocol/openid-connect/certs') return a.end(JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k', alg: 'RS256', use: 'sig' }] }))
    if (path === '/protocol/openid-connect/userinfo') return a.end('{}')
    const c = codes.get(form.get('code')!); codes.delete(form.get('code')!)
    if (!c || createHash('sha256').update(form.get('code_verifier')!).digest('base64url') !== c.code_challenge) return a.writeHead(400).end('{}')
    a.end(JSON.stringify({ access_token: paper({ iss: issuer, aud: 'approval', typ: 'Bearer', exp: Math.floor(Date.now() / 1000) + 600, preferred_username: c.name }) }))
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  const issuer = `http://127.0.0.1:${(server.address() as any).port}/realms/pavedroads`
  t.after(() => { server.close(); server.closeAllConnections() })
  /** Like a browser whose owner signs in as this account. */
  const as = (name: string) => async (location: string): Promise<string> => {
    const asked = new URL(location).searchParams, code = randomBytes(8).toString('hex')
    codes.set(code, { ...Object.fromEntries(asked), name })
    return `${asked.get('redirect_uri')}?${new URLSearchParams({ state: asked.get('state')!, code, iss: issuer })}`
  }
  return { issuer, as }
}
