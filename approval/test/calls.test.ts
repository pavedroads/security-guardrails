import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, sign, verify } from 'node:crypto'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { openPave } from '../calls.ts'

test('every call carries its own paper, signed by the key service', async t => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const server = createServer(async (q, a) => { let body = ''; for await (const p of q) body += p; a.end(JSON.stringify({ path: q.url, auth: q.headers.authorization, body })) })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  t.after(() => { server.close(); server.closeAllConnections() })
  const base = `http://127.0.0.1:${(server.address() as any).port}`, pave = openPave(base, async bytes => sign(null, bytes, privateKey))
  const got = await (await pave.call('POST', '/v1/approval/answers', { record: 'R-1077', answer: 'yes' })).json() as any
  const [head, claims, signature] = got.auth.replace('Bearer ', '').split('.')
  assert.ok(verify(null, Buffer.from(`${head}.${claims}`), publicKey, Buffer.from(signature, 'base64url')))
  const says = JSON.parse(Buffer.from(claims, 'base64url').toString())
  assert.equal(says.call, 'POST /v1/approval/answers')
  assert.equal(says.aud, base)
  assert.equal(says.body, createHash('sha256').update(got.body).digest('base64url'))
  assert.equal(says.exp - says.iat, 60)
  const [kind, order] = (await pave.order({ serial: 7, after: [5, 6], out: { 'owen-price': 'T by amara-mensah' }, asks: ['owen-price'], order: 'out' })).split('.').slice(0, 2).map(part => JSON.parse(Buffer.from(part, 'base64url').toString()))
  assert.deepEqual([kind.typ, order.iss, order.aud, order.serial, order.after, order.out, order.asks, order.order], ['people-out+jwt', 'approval', 'people', 7, [5, 6], { 'owen-price': 'T by amara-mensah' }, ['owen-price'], 'out'])
  assert.equal(order.exp - order.iat, 300, 'an order lives on while Pave starts anew, and says itself until when')
})
