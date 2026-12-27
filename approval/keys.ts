// The key service on this machine. It signs with three keys, and gives none of them away.
import { signIn } from './statement.ts'

export type Keys = { address: string, token: () => Promise<string> }
export const openKeys = (address: string, passwordFile: string): Keys => ({ address, token: signIn(address, 'approval', passwordFile) })

async function signature(keys: Keys, path: string, body: object): Promise<Buffer> {
  const answer = await fetch(`${keys.address}/v1/transit/sign/${path}`, { method: 'POST', signal: AbortSignal.timeout(10_000), headers: { 'x-vault-token': await keys.token(), 'content-type': 'application/json' }, body: JSON.stringify(body) })
  if (!answer.ok) throw new Error(`the key service answers ${answer.status} for ${path}`)
  return Buffer.from(String(((await answer.json()) as any).data.signature).split(':')[2] ?? '', 'base64')
}
/** For GitHub: the App's sign-in. */
export const signAsApp = (keys: Keys) => (bytes: Buffer): Promise<Buffer> => signature(keys, 'approval-app/sha2-256', { input: bytes.toString('base64'), signature_algorithm: 'pkcs1v15' })
/** For Pave: a paper for one call. */
export const signCall = (keys: Keys) => (bytes: Buffer): Promise<Buffer> => signature(keys, 'approval-calls', { input: bytes.toString('base64') })
