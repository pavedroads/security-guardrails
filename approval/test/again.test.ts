import assert from 'node:assert/strict'
import { generateKeyPairSync, sign as ecdsa } from 'node:crypto'
import { after, before, test } from 'node:test'
import { again } from '../again.ts'
import { type Key, permitAgain, permitImage, permitLook } from '../permit.ts'
import { readPermits } from '../production.ts'
import { type Fake, fakeRegistry } from './fake-registry.ts'

const keyOf = (): Key & { pem: string } => { const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), pem = publicKey.export({ type: 'spki', format: 'pem' }) as string; return { pem, sign: async bytes => ecdsa('sha256', bytes, privateKey), publicKey: async () => pem } }
const old = keyOf(), today = keyOf(), stranger = keyOf(), day = new Date('2026-12-25T05:00:00Z'), later = new Date('2026-12-27T18:00:00Z')
let store: Fake, one: string, two: string, look: string
before(async () => { store = await fakeRegistry(true); one = store.image('pavedroads/refunds', { layers: ['a'] }); two = store.image('pavedroads/payments', { layers: ['b'] }); look = store.image('pavedroads/look', { layers: ['c'] }) })
after(() => store.close())
const beside = (key: Key, app: string, image: string) => readPermits(store.registry, key, `pavedroads/${app}`, image)

test('A new key signs what the old one had signed for production, word for word, and nothing else', async () => {
  const permits = [
    await permitImage(store.registry, old, { app: 'refunds', environment: 'production', image: one, record: 'R-1042', approvedBy: 'sofia-marques', rehearsal: true }, day),
    await permitImage(store.registry, old, { app: 'payments', environment: 'production', image: two, record: null, approvedBy: ['sofia-marques', 'amara-mensah'] }, day),
    await permitLook(store.registry, old, look, { app: 'refunds', environment: 'production', person: 'yuki-tanaka', approvedBy: 'sofia-marques', record: 'R-1043', minutes: 30 }, day),
  ]
  await permitImage(store.registry, stranger, { app: 'refunds', environment: 'production', image: one, record: 'R-9', approvedBy: 'nobody' }, day)
  const said: string[] = [], run = (really: boolean) => { said.length = 0; return again(store.registry, today, old.pem, permits, ['payments', 'refunds'], really, line => said.push(line)) }

  assert.equal(await run(false), 0)
  assert.deepEqual(said.map(line => line.split(':')[0]), ['would sign again', 'would sign again', 'not in the store of any app'])
  assert.deepEqual([await beside(today, 'refunds', one), await beside(today, 'payments', two)], [[], []], 'whoever only looks signs nothing')

  assert.equal(await run(true), 2)
  assert.match(said.join('\n'), /signed again: refunds sha256:\w+, R-1042, yes from sofia-marques\n.*payments.*without a record, yes from sofia-marques and amara-mensah/)
  const words = { app: 'refunds', environment: 'production', image: one, record: 'R-1042', approvedBy: 'sofia-marques', rehearsal: true, timestamp: day.toISOString() }
  assert.deepEqual(await beside(today, 'refunds', one), [words], 'also the day is that of the yes, and nothing of the stranger is in it')
  assert.deepEqual(await beside(old, 'refunds', one), [words], 'the old permit stays beside it')
  assert.deepEqual((await beside(today, 'payments', two)).map(p => p.approvedBy), [['sofia-marques', 'amara-mensah']])
  assert.deepEqual(await beside(today, 'look', look), [], 'a look has ended long ago')

  assert.equal(await run(true), 0)
  assert.deepEqual(said.slice(0, 2).map(line => line.split(':')[0]), ['has it already', 'has it already'])
  assert.equal((await beside(today, 'refunds', one)).length, 1)
})

test('A permit is signed again only for its own app, its own image, and production', async () => {
  const right = { app: 'refunds', environment: 'production', image: one, record: 'R-1042', approvedBy: 'sofia-marques', timestamp: day.toISOString() }
  for (const [app, image, permit] of [['payments', one, right], ['refunds', two, right], ['refunds', one, { ...right, environment: 'staging' }], ['refunds', one, { ...right, approvedBy: '' }], ['refunds', 'v1.0.0', { ...right, image: 'v1.0.0' }]] as [string, string, object][])
    await assert.rejects(permitAgain(store.registry, today, app, image, permit, later), /only a permit for this app and this image/)
})
