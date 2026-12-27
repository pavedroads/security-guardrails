import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { Passkeys, Refused } from '../passkeys.ts'
import { StandInKey } from '../stand-in-key.ts'

const address = 'http://approve.pavedroads.localhost:7080'
const folder = mkdtempSync(join(tmpdir(), 'approval-'))
let made = 0
after(() => rmSync(folder, { recursive: true }))
const fresh = () => new Passkeys(join(folder, `keys-${++made}.db`), address)
const what = 'payouts 42 at 0a1b2c to production, ordinary size'

async function ready() {
  const passkeys = fresh(), sofia = new StandInKey('seed', 'sofia-marques', address), amara = new StandInKey('seed', 'amara-mensah', address)
  const id = await passkeys.addKey('sofia-marques', sofia.register(await passkeys.askKey('sofia-marques')), true)
  return { passkeys, sofia, amara, id }
}

test('a new key waits until somebody else has said yes to exactly this key', async () => {
  const { passkeys, id } = await ready()
  await assert.rejects(passkeys.askYes('sofia-marques', what), /Your passkey waits until somebody has confirmed it/)
  assert.throws(() => passkeys.confirm(id, { account: 'amara-mensah', what: 'something else' }), Refused)
  passkeys.confirm(id, { account: 'amara-mensah', what: passkeys.confirmText(id) })
  assert.equal(passkeys.keysOf('sofia-marques').length, 1)
  assert.throws(() => passkeys.confirmText(id), /No passkey waits/)
})

test('the first passkey of all is confirmed at the console, and each line there says what comes next', async () => {
  const at = (...words: string[]): [number | null, string] => { const { status, stdout, stderr } = spawnSync(process.execPath, [new URL('../first-key.ts', import.meta.url).pathname, ...words], { encoding: 'utf8' }); return [status, stdout + stderr] }
  const { passkeys, id } = await ready(), file = join(folder, `keys-${made}.db`)
  assert.deepEqual(at(file), [1, 'Whose passkey? The account on GitHub is missing at the end of the line.\n'])
  assert.deepEqual(at(file, 'an-owner'), [1, `No passkey of an-owner waits. Make one on ${address}/keys, and run this line once more.\n`])
  const [status, says] = at(file, 'sofia-marques')
  assert.equal(status, 0); assert.ok(says.startsWith(`${id}   Let the passkey ${id} say yes for sofia-marques.`)); assert.match(says, /with the whole number behind it\.\n$/)
  assert.match(at(file, 'sofia-marques', 'another')[1], /has no waiting passkey with this number/)
  assert.equal(passkeys.keysOf('sofia-marques').length, 0, 'nothing counts yet')
  assert.deepEqual(at(file, 'sofia-marques', id), [0, 'From now on this passkey can say yes for sofia-marques.\n'])
  assert.equal(passkeys.keysOf('sofia-marques').length, 1)
  assert.deepEqual(at(file, 'sofia-marques'), [1, 'Every passkey of sofia-marques counts already. Nothing is left to do here.\n'])
})

test('one yes, for one request, once', async () => {
  const { passkeys, sofia, id } = await ready()
  passkeys.confirm(id, { account: 'amara-mensah', what: passkeys.confirmText(id) })
  const options = await passkeys.askYes('sofia-marques', what)
  assert.equal(options.userVerification, 'required')
  const yes = await passkeys.yes('sofia-marques', sofia.answer(options))
  assert.equal(yes.what, what)
  assert.equal(yes.standIn, true)
  const asked = JSON.parse(Buffer.from(yes.proof.clientDataJSON, 'base64url').toString()).challenge
  assert.equal(asked, createHash('sha256').update(Buffer.from(yes.proof.nonce, 'base64url')).update(what).digest('base64url'), 'the record proves what was agreed')
  await assert.rejects(passkeys.yes('sofia-marques', sofia.answer(options)), /answered already/)
})

test('a yes needs a finger, a face or a PIN: a key that somebody only touched is refused', async () => {
  const { passkeys, sofia, id } = await ready()
  passkeys.confirm(id, { account: 'amara-mensah', what: passkeys.confirmText(id) })
  const checked = 0b100, answer: any = sofia.answer(await passkeys.askYes('sofia-marques', what)), said = Buffer.from(answer.response.authenticatorData, 'base64url')
  assert.equal(said[32]! & checked, checked, 'the key says that it looked who is there')
  await assert.rejects(passkeys.yes('sofia-marques', sofia.answer(await passkeys.askYes('sofia-marques', what), { checked: false })), Refused)
})

test('somebody else, another address or two minutes later: no', async t => {
  const { passkeys, sofia, amara, id } = await ready()
  passkeys.confirm(id, { account: 'amara-mensah', what: passkeys.confirmText(id) })
  const first = await passkeys.askYes('sofia-marques', what)
  await assert.rejects(passkeys.yes('amara-mensah', amara.answer(first)), /answered already/)
  await assert.rejects(passkeys.yes('sofia-marques', amara.answer(first)), /does not count here/)
  const elsewhere = new StandInKey('seed', 'sofia-marques', 'http://refunds.development.pavedroads.localhost:7080')
  await assert.rejects(passkeys.yes('sofia-marques', elsewhere.answer(await passkeys.askYes('sofia-marques', what))), /did not fit/)
  const late = await passkeys.askYes('sofia-marques', what)
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 121_000 })
  await assert.rejects(passkeys.yes('sofia-marques', sofia.answer(late)), /two minutes/)
})

test('put out: no key and no open question is left', async () => {
  const { passkeys, sofia, id } = await ready()
  passkeys.confirm(id, { account: 'amara-mensah', what: passkeys.confirmText(id) })
  const options = await passkeys.askYes('sofia-marques', what), one = await passkeys.askYes('sofia-marques', what), key = await passkeys.askKey('sofia-marques')
  passkeys.out('sofia-marques', '', '2026-01-01T00:00:00.000Z')
  assert.equal((await passkeys.yes('sofia-marques', sofia.answer(one))).what, what, 'somebody else had the name until then: whoever has it now keeps their question')
  passkeys.out('sofia-marques')
  await assert.rejects(passkeys.yes('sofia-marques', sofia.answer(options)), Refused)
  await assert.rejects(passkeys.addKey('sofia-marques', sofia.register(key)), /two minutes/)
  assert.deepEqual(passkeys.keysOf('sofia-marques', true), [])
})
