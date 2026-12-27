import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { Visitors } from '../visitors.ts'

const b = (d: any) => Buffer.from(JSON.stringify(d)).toString('base64url')
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const now = () => Math.floor(Date.now() / 1000)
const paper = (claims: any) => { const p = `${b({ alg: 'RS256', kid: 'k' })}.${b(claims)}`; return `${p}.${sign('sha256', Buffer.from(p), privateKey).toString('base64url')}` }

// The three addresses of the sign-in that the page asks. A code counts once.
async function signIn(t: any) {
  let ended = false
  const codes = new Map<string, any>()
  const server = createServer(async (q, a) => {
    let body = ''; for await (const p of q) body += p
    const form = new URLSearchParams(body), path = q.url!.replace('/realms/pavedroads', '')
    if (path === '/protocol/openid-connect/certs') return a.end(JSON.stringify({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k', alg: 'RS256', use: 'sig' }] }))
    if (path === '/protocol/openid-connect/userinfo') return a.writeHead(ended ? 401 : 200).end('{}')
    const c = codes.get(form.get('code')!); codes.delete(form.get('code')!)
    if (!c || createHash('sha256').update(form.get('code_verifier')!).digest('base64url') !== c.code_challenge || c.redirect_uri !== form.get('redirect_uri')) return a.writeHead(400).end('{}')
    a.end(JSON.stringify({ access_token: paper({ iss: issuer, aud: 'approval', typ: 'Bearer', exp: now() + 600, preferred_username: 'leila-haddad' }) }))
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  const issuer = `http://127.0.0.1:${(server.address() as any).port}/realms/pavedroads`
  t.after(() => { server.close(); server.closeAllConnections() })
  return { issuer, end: () => { ended = true }, codes }
}

test('a visit to the approval page', async t => {
  const s = await signIn(t), address = 'http://approve.pavedroads.localhost:7080'
  const visitors = new Visitors(s.issuer, address)
  const begin = (to = '/requests/42') => { const { location, cookie } = visitors.start(to), q = new URL(location).searchParams; s.codes.set('c', Object.fromEntries(q)); return { cookie: cookie.split(';')[0], back: new URLSearchParams({ state: q.get('state')!, code: 'c', iss: s.issuer }), all: cookie } }
  const one = begin()
  assert.match(one.all, /^__Host-start=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600$/)
  await assert.rejects(visitors.back(one.back, undefined), /not started here/)
  await assert.rejects(visitors.back(one.back, one.cookie), /not started here/, 'a start counts once, also when it failed')
  const two = begin(), done = await visitors.back(two.back, `a=b; ${two.cookie}`), cookies = `x=y; ${done.cookie.split(';')[0]}`
  assert.equal(done.to, '/requests/42')
  assert.equal(visitors.who(cookies), 'leila-haddad')
  assert.equal(visitors.who('__Host-visit=guess'), undefined)
  assert.equal(await visitors.stillIn(cookies), 'leila-haddad')
  const other = begin(), another = (await visitors.back(other.back, other.cookie)).cookie.split(';')[0]
  assert.equal(visitors.forget(another), '__Host-visit=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0')
  assert.deepEqual([visitors.who(another), visitors.who(cookies)], [undefined, 'leila-haddad'], 'signing out ends one visit, also for whoever has kept its cookie')
  await assert.rejects(visitors.stillIn(another), /Sign in first/)
  s.end()
  await assert.rejects(visitors.stillIn(cookies), /has ended/)
  assert.equal(visitors.who(cookies), undefined)
  for (const to of ['//evil.example', 'https://evil.example', '/\\evil', '/a?b']) { const x = begin(to); assert.equal((await visitors.back(x.back, x.cookie)).to, '/', to) }
  assert.equal(visitors.fromOurPage({ origin: address, 'sec-fetch-site': 'same-origin' }), true)
  assert.equal(visitors.fromOurPage({ origin: 'http://refunds.development.pavedroads.localhost:7080', 'sec-fetch-site': 'same-site' }), false)
  assert.equal(visitors.fromOurPage({}), false)
})
