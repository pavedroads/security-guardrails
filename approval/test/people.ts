// The company of the example, for tests: five invented teams, fifteen invented people, and real accounts that nobody has.
import { robots } from '@pavedroads/company-specs/words'
import { parse } from 'yaml'
import { type Company, readCompany } from '../company.ts'
import type { Account } from '../requests.ts'
import type { Change } from '../table.ts'

const team = (name: string, buddy: string, members: string, invented = true) => `apiVersion: pavedroads.dev/v1\nkind: Team\nname: ${name}\npurpose: A team of the tests\nlead: ${members.split(':')[0]!.trim()}\nbuddy: ${buddy}\nbudget: £400 a month\n${invented ? 'invented: true\n' : ''}members:\n${members.split(/, (?![^{]*})/).map(m => `  ${m}\n`).join('')}`
export const TEAMS = {
  checkout: ['settlement', 'sofia-marques: approver, yuki-tanaka: approver, leila-haddad: engineer, owen-price: engineer, ben-whitfield: product'],
  settlement: ['checkout', 'marta-nowak: approver, ravi-shah: approver, chloe-dubois: engineer'],
  merchants: ['checkout', 'ines-carvalho: approver'],
  platform: ['security', 'tom-okafor: platform, elin-berg: platform, mateo-ruiz: platform, priya-nair: product'],
  security: ['platform', 'amara-mensah: security, daniel-cho: security'],
} as const
export const teamText = (name: keyof typeof TEAMS, change: (members: string) => string = m => m, invented = true, buddy: string = TEAMS[name][0]): string => team(name, buddy, change(TEAMS[name][1]), invented)
export const REPOSITORIES = `.github: platform\ncompany-handbook: platform\ncompany-org: security\ncompany-specs: platform\nplatform-agents: platform\nplatform-archetypes: platform\nplatform-cli: platform\nplatform-clusters: platform\nplatform-deployments: platform\nplatform-images: platform\nplatform-workflows: platform\nproduct-api-ledger: settlement\nproduct-api-payments: checkout\nproduct-api-payouts: settlement\nproduct-api-refunds: checkout\nproduct-web-merchant-app: merchants\nsecurity-guardrails: security\nsecurity-scanning: security\nsecurity-scanning-results: security\nteam-checkout: checkout\nteam-platform: platform\n`
/** What the repository of an app was called before: the name in the middle, and its first one. These names go when nothing in production was signed under them any more. */
export const older = (repository: string): [string, string] => [repository.replace(/^product-/, 'app-'), repository.replace(/^product-[a-z]+-/, '')]
/** The same list with the first name of each app. Only for the tests in which a repository gets its name of today. */
export const OLDER = REPOSITORIES.replaceAll(/product-(?:api|web)-/g, '')

export function files(more: Record<string, string> = {}): Map<string, string> {
  return new Map(Object.entries({
    ...Object.fromEntries(Object.keys(TEAMS).map(name => [`teams/${name}.yaml`, teamText(name as keyof typeof TEAMS)])),
    'accounts.yaml': 'an-owner: 11\nanother-owner: 12\nowners-second: {number: 13, person: an-owner}\n',
    'strong-accounts.yaml': 'github: {platform: an-owner, security: no second person}\n',
    'repositories.yaml': REPOSITORIES,
    'rota.yaml': '2026-12-21: {first: chloe-dubois, second: elin-berg}\n2026-12-28: {first: yuki-tanaka, second: mateo-ruiz}\n',
    ...more,
  }))
}
export const company = (more: Record<string, string> = {}): Company => readCompany(files(more), new Date('2026-12-25T10:00:00Z'))
/** Everybody in the example as real people, as at work: the scenarios of the spec say so. */
export const workFiles = (more: Record<string, string> = {}): Record<string, string> => ({
  ...Object.fromEntries(Object.keys(TEAMS).map(name => [`teams/${name}.yaml`, teamText(name as keyof typeof TEAMS, m => m, false)])),
  'accounts.yaml': Object.values(TEAMS).flatMap(([, m]) => m.split(', ')).map((m, n) => `${m.split(':')[0]}: ${n + 100}\n`).join('') + 'leilas-second: {number: 99, person: leila-haddad}\n',
  'strong-accounts.yaml': 'github: {platform: tom-okafor, security: amara-mensah}\n', ...more,
})
export const atWork = (more: Record<string, string> = {}): Company => company(workFiles(more))
const NUMBERS: Record<string, number> = {
  'a-reader': 14, evil: 66, 'web-flow': robots['web-flow'], 'dependabot[bot]': robots.dependabot, 'github-actions[bot]': robots['github-actions'],
  ...Object.fromEntries((['platform', 'approval', 'org-admin', 'org-settings', 'security-scanning'] as const).map(app => [`pavedroads-${app}[bot]`, robots[app]])),
  ...Object.fromEntries([files().get('accounts.yaml')!, workFiles()['accounts.yaml']!].flatMap(text => Object.entries<any>(parse(text)).map(([name, line]) => [name, line.number ?? line]))),
}
/** An account as GitHub shows it. Robots have their real numbers, and people the ones in the lists above. Anybody else gets a number that nobody here has. */
export const account = (login: string): Account => ({ login, id: NUMBERS[login] ?? 1_000_000_000 + [...login].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 1_000_000_007, 7) })
export const everybody = Object.values(TEAMS).flatMap(([, m]) => m.split(', ').map(x => x.split(':')[0]!.trim()))
export const code = (more: Partial<Change> = {}): Change => ({ repository: 'product-api-refunds', writers: ['leila-haddad'], files: [{ path: 'src/server.ts' }], ...more })
