// Two real statements of ours, signed on GitHub. The real command `gh` checks them here, without the internet, and nothing is played.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { BUILD_RECORD, COPY, NoProof, PARTS_LIST, proofChecker, workflow, type Statement, type Wanted } from '../proofs.ts'
import { sha256 } from '../registry.ts'

const check = proofChecker({ trust: new URL('../trusted_root.json', import.meta.url).pathname })
const signed = (name: string) => {
  const { manifest, bundle } = JSON.parse(readFileSync(new URL(`record/${name}.json`, import.meta.url), 'utf8')), bytes = Buffer.from(manifest)
  return (wanted: Wanted): Promise<Statement> => check({ bytes, digest: sha256(bytes) }, [bundle], wanted)
}

test('our copy of an image counts when the workflow on main signed it, and no other', async () => {
  const copy = signed('copy'), right = { type: COPY, signers: [workflow('platform-images', 'copy.yml', 'main')], repository: 'platform-images', branch: 'main' }
  const said = await copy(right)
  assert.deepEqual([said.signer, said.repository, said.branch, said.predicate.name], [right.signers[0], 'platform-images', 'main', 'node-26'])
  for (const wrong of [{ signers: [workflow('platform-images', 'copy.yml', 'a-branch')] }, { signers: [workflow('platform-images', 'other.yml', 'main')] }, { signers: [] }, { repository: 'product-api-refunds' }, { branch: 'a-branch' }, { type: BUILD_RECORD }])
    await assert.rejects(copy({ ...right, ...wrong }), NoProof, JSON.stringify(wrong))
})
test('Somebody else had the name of the repository: GitHub\'s number of it has to be the right one too', async () => {
  const copy = signed('copy'), right = { type: COPY, signers: [workflow('platform-images', 'copy.yml', 'main')], repository: 'platform-images', branch: 'main' }
  assert.equal((await copy({ ...right, number: '1510823454' })).repository, 'platform-images')
  for (const number of ['1510925773', '1', '']) await assert.rejects(copy({ ...right, number }), (error: Error) => error instanceof NoProof && /signed in another repository with the name platform-images$/.test(error.message), number)
})
test('a build by the shared file of a branch counts for nothing, also when main of the right app started it', async () => {
  const build = signed('build-by-a-branch'), of = { type: BUILD_RECORD, repository: 'rbac-test-public', branch: 'main' }
  const branch = 'https://github.com/pavedroads/rbac-test-public/.github/workflows/app.yml@refs/heads/wf-lib'
  assert.equal((await build({ ...of, signers: [branch] })).signer, branch, 'the statement itself is real, so only its signer is wrong below')
  for (const at of ['v1.3.0', 'main', 'wf-lib']) await assert.rejects(build({ ...of, signers: [workflow('platform-workflows', 'app.yml', at)] }), NoProof, at)
  for (const wrong of [{ branch: 'a-branch' }, { repository: 'product-api-refunds' }, { type: PARTS_LIST }]) await assert.rejects(build({ ...of, signers: [branch], ...wrong }), NoProof, JSON.stringify(wrong))
})
