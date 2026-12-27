// Is a signed statement about an image real, and who signed it? GitHub's own command `gh attestation verify` decides, without the internet:
// the file that says which authorities count (trusted_root.json) lies beside our programs. So nobody can send us a list of their own.
// The approval machine has a copy of this file, byte for byte.
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BUNDLE, isDigest, sha256, type Document, type Registry } from './registry.ts'

export const BUILD_RECORD = 'https://slsa.dev/provenance/v1'
export const PARTS_LIST = 'https://spdx.dev/Document/v2.3'
export const READY = 'https://pavedroads.dev/evidence/ready/v1'
export const COPY = 'https://pavedroads.dev/evidence/copy/v1'
const US = { name: 'pavedroads', number: '372887418' }      // a name can change hands, a number can't
const MOST = 10                                            // statements of one kind that we look at for one image

/** Our shared build or another workflow of ours, exactly as GitHub writes it into a signature. `at` is a version or a branch. */
export const workflow = (repository: string, file: string, at: string): string =>
  `https://github.com/${US.name}/${repository}/.github/workflows/${file}@${/^v\d/.test(at) ? 'refs/tags' : 'refs/heads'}/${at}`

export type Wanted = {
  type: string                    // which statement
  signers: string[]               // the workflows that count, from `workflow(…)`
  repository?: string             // whose run it was: product-api-refunds
  number?: string                 // GitHub's number of that repository. Somebody else can take a name that is free again, and never a number
  branch?: string                 // of which branch: main, or refs/pull/41/merge
}
export type Statement = { predicate: any; signer: string; repository: string; commit: string; branch: string; run: string; trigger: string; at: string }
/** What was signed: a document that we hold, or a file on our disk that is too large to hold. */
export type Signed = Pick<Document, 'digest' | 'bytes'> | { digest: string; file: string }
export type Checker = (image: Signed, bundles: unknown[], wanted: Wanted) => Promise<Statement>

/** There is no proof that counts. The message says which one is missing. */
export class NoProof extends Error {
  readonly status = 422
}
/** We could not look. That is our trouble, and says nothing about the image. */
export class CannotLook extends Error {
  readonly status = 503
}

const NAMES: Record<string, string> = { [BUILD_RECORD]: 'build record', [PARTS_LIST]: 'parts list', [READY]: 'yes from the scanner', [COPY]: 'record of our copy' }
const typeOf = (bundle: any): string | undefined => {
  try { return JSON.parse(Buffer.from(bundle.dsseEnvelope.payload, 'base64').toString('utf8')).predicateType } catch { return undefined }
}

/** Checks with the command `gh`. It gets no sign-in, no settings and nothing else from us but these files. */
export function proofChecker({ trust, gh = 'gh', owner = US }: { trust: string; gh?: string; owner?: typeof US }): Checker {
  return async (image, bundles, wanted) => {
    if (!isDigest(image.digest) || ('bytes' in image && sha256(image.bytes) !== image.digest)) throw new NoProof('This is not the image that its digest names')
    const missing = `There is no ${NAMES[wanted.type] ?? wanted.type} that counts for this image`
    const right = bundles.filter(bundle => typeOf(bundle) === wanted.type).slice(-MOST)
    if (right.length === 0 || wanted.signers.length === 0) throw new NoProof(missing)
    const folder = await mkdtemp(join(tmpdir(), 'proof-'))
    try {
      const at = (name: string) => join(folder, name), what = 'file' in image ? image.file : at('manifest.json')
      if ('bytes' in image) await writeFile(what, image.bytes)
      await writeFile(at('trust.jsonl'), `${JSON.stringify(JSON.parse(await readFile(trust, 'utf8')))}\n`)      // the command wants one whole line
      const signers = wanted.signers.map(name => name.replace(/[^\w/:-]/g, '\\$&')).join('|')
      let why = ''
      for (const bundle of right) {
        await writeFile(at('bundle.json'), JSON.stringify(bundle))
        const said = await run(gh, folder, [
          'attestation', 'verify', what, '--bundle', at('bundle.json'), '--custom-trusted-root', at('trust.jsonl'), '--deny-self-hosted-runners', '--format', 'json',
          '--predicate-type', wanted.type, '--cert-identity-regex', `^(${signers})$`,
          ...(wanted.repository ? ['--repo', `${owner.name}/${wanted.repository}`] : ['--owner', owner.name]), ...(wanted.branch ? ['--source-ref', wanted.branch.startsWith('refs/') ? wanted.branch : `refs/heads/${wanted.branch}`] : []),
        ])
        if ('no' in said) { why = said.no; continue }
        const { statement, signature: { certificate: c }, verifiedTimestamps: [first] } = said.yes[0].verificationResult
        // The command counts the digest of a file itself, and says yes to that one. It has to be the one that we were asked about.
        if (!statement.subject.some(({ digest }: any) => `sha256:${digest.sha256}` === image.digest)) { why = 'signed for another file'; continue }
        if (c.sourceRepositoryOwnerIdentifier !== owner.number) { why = `signed for another ${owner.name}`; continue }
        if (wanted.number !== undefined && c.sourceRepositoryIdentifier !== wanted.number) { why = `signed in another repository with the name ${wanted.repository}`; continue }
        return {
          predicate: statement.predicate, signer: c.subjectAlternativeName, repository: c.sourceRepositoryURI.split('/').pop(), commit: c.sourceRepositoryDigest,
          branch: c.sourceRepositoryRef.replace('refs/heads/', ''), run: c.runInvocationURI, trigger: c.buildTrigger, at: new Date(first.timestamp).toISOString(),
        }
      }
      throw new NoProof(`${missing}. ${why}`)
    } finally { await rm(folder, { recursive: true, force: true }) }
  }
}

function run(gh: string, folder: string, args: string[]): Promise<{ yes: any[] } | { no: string }> {
  return new Promise((done, fail) => {
    const env = { PATH: process.env.PATH, HOME: folder, GH_CONFIG_DIR: folder, GH_TOKEN: '', GH_NO_UPDATE_NOTIFIER: '1', GH_PROMPT_DISABLED: '1' }
    execFile(gh, args, { env, cwd: folder, timeout: 30_000, maxBuffer: 64 * 1024 * 1024 }, (error, out, err) => {
      if (!error) return done({ yes: JSON.parse(out) })
      if (error.killed || typeof error.code === 'string') return fail(new CannotLook(`The program that checks proofs does not run: ${error.code ?? 'it took too long'}`))
      done({ no: err.trim().split('\n').filter(Boolean).pop()?.replace(/^.*Error: /, '').slice(0, 300) ?? '' })
    })
  })
}

/** An image in a registry, and every signed statement that lies beside it. */
export async function besideImage(registry: Registry, repository: string, digest: string): Promise<{ image: Document; bundles: unknown[] }> {
  const image = await registry.document(repository, digest), bundles: unknown[] = []
  for (const one of await registry.attached(repository, digest)) {
    if (one.artifactType && one.artifactType !== BUNDLE) continue
    const { json } = await registry.document(repository, one.digest)
    for (const layer of json.layers ?? []) if (layer.mediaType === BUNDLE) bundles.push(JSON.parse((await registry.blob(repository, layer.digest)).toString('utf8')))
  }
  return { image, bundles }
}
