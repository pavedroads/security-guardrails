// One whole approval service for a test: real HTTP, a small GitHub, a small sign-in, and the people of the example.
import { GitHub } from '../github.ts'
import type { Production } from '../desk.ts'
import type { Account } from '../requests.ts'
import type { Pave } from '../calls.ts'
import { Visit } from '../rehearse.ts'
import { Approval, type Settings } from '../server.ts'
import { StandInKey } from '../stand-in-key.ts'
import { BUILD, FakeGitHub } from './fake-github.ts'
import { fakeSignIn } from './fake-sign-in.ts'
import { files, older, teamText } from './people.ts'

export const ADDRESS = 'http://approve.pavedroads.localhost:7080', SEED = 'a seed for tests only', IMAGE = `sha256:${'a'.repeat(64)}`, PAVE = 'pavedroads-platform[bot]'
export const cell = (environment: string, more: Record<string, unknown> = {}): string => Object.entries({ apiVersion: 'pavedroads.dev/v1', kind: 'Cell', app: 'refunds', environment, version: 'v1.1.0', image: `"${IMAGE}"`, record: 'R-1077', owner: 'checkout', tier: 'critical', data: 'confidential', components: '{api: {type: api 3.1.0, copies: 3}}', ...more }).map(([k, v]) => `${k}: ${v}\n`).join('')

export async function begin(t: any, org: Record<string, string> = {}, parts: { production?: (g: GitHub, a: Approval) => Production, pave?: Pave, settings?: Partial<Settings> } = {}) {
  const github = await new FakeGitHub().start(t), signIn = await fakeSignIn(t), said: string[] = []
  github.repo('company-org', Object.fromEntries(files(org)))
  github.repo('security-guardrails', { 'build-versions.yaml': `app: [${BUILD}]\ntool: [${BUILD}]\nrepository: [${BUILD}]\n`, 'blocked.yaml': '# nothing yet\n', 'rules/sec-03.yaml': 'limits: {people: 2}\n' })
  github.repo('platform-deployments', { 'README.md': 'Only Pave writes here\n' })
  const now = 'product-api-refunds', [, old] = older(now), app = new RegExp(`^${old}:`, 'm').test(org['repositories.yaml'] ?? '') ? old : now // what company-org calls it when the test begins
  github.repo(app, { 'app.yaml': 'name: refunds\n', 'src/server.ts': 'one\n' })
  const settings: Settings = { organisation: 'pavedroads', app: 6385411, address: ADDRESS, issuer: signIn.issuer, listen: '127.0.0.1:0', api: 'http://api', store: 'https://store', keyService: 'http://keys', data: ':memory:', secrets: '/nowhere', ...parts.settings }
  const client = new GitHub({ address: github.address, organisation: 'pavedroads', jwt: async () => 'test' })
  const approval = new Approval(settings, { github: client, seed: SEED, log: line => said.push(line), ...(parts.production ? { production: (a: Approval) => parts.production!(client, a) } : {}), ...(parts.pave ? { pave: parts.pave } : {}) })
  const server = await approval.listen()
  t.after(() => { server.close(); server.closeAllConnections() })
  const at = `http://127.0.0.1:${(server.address() as any).port}`
  const visitor = async (name: string): Promise<Visit> => { const v = new Visit(ADDRESS, at); await v.signIn(signIn.as(name)); return v }
  const key = (name: string, seed = SEED): StandInKey => new StandInKey(seed, name, ADDRESS)
  /** A pull request in refunds that one of us wrote, with our own check green on it. */
  const change = (actor: string | Account, branch = 'a-branch', files: Record<string, string | undefined> = { 'src/server.ts': 'two\n' }, repository = app): { number: number, head: string } => {
    const head = github.push(repository, branch, actor, files)
    github.green(repository, head, 'app')
    return { number: github.pull(repository, branch, actor), head }
  }
  return { github, approval, visitor, key, change, at, said, as: signIn.as }
}
/** These people have registered a passkey of their own, and somebody has confirmed it. */
export async function withKeys(s: Pick<Awaited<ReturnType<typeof begin>>, 'approval' | 'visitor' | 'key'>, ...names: string[]): Promise<void> {
  const { passkeys, around } = s.approval
  for (const name of names) {
    const v = await s.visitor(name)
    await v.ask('POST', '/keys/add', s.key(name).register(JSON.parse((await v.ask('POST', '/keys/ask', {})).text)))
    const { id } = passkeys.waiting()[0]!
    passkeys.confirm(id, { account: 'the console', what: passkeys.confirmText(id) })
  }
  around.forget()
}
export const played = (more: Record<string, string> = {}) => ({ 'teams/checkout.yaml': teamText('checkout', m => m.replace('leila-haddad: engineer', 'leila-haddad: {role: engineer, playedBy: an-owner}')), ...more })
