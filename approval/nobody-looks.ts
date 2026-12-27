// Runs on GitHub four times an hour (.github/workflows/nobody-looks.yml), because whatever stands on our machines stops together with them.
// Is the last look from outside older than half an hour? Then nobody would notice anything, and this opens an alarm. It closes it when somebody looks again.
import { isRobot } from '@pavedroads/specs/words'
import { GitHub } from './github.ts'
import { lastSign, mark, Outside, type Look, type Trouble } from './outside.ts'
import { clock } from './page.ts'

const MINUTE = 60_000, OLD = 30 * MINUTE

export async function nobodyLooks(github: GitHub, look: Look, now: () => Date = () => new Date(), log: (line: string) => void = console.log): Promise<void> {
  const outside = new Outside(':memory:', { github, look, now }), last = (await lastSign(github))?.at, at = now().toISOString()
  const trouble: Trouble = { key: 'nobody looks', word: 'nobody-looks', says: 'Nobody looks from outside: the approval machine, or its look, stands still. Until it runs, no other alarm opens.', since: last ?? at, repository: 'security-guardrails', tier: 'critical' }
  const issue = (await github.all('security-guardrails', 'issues?state=open&labels=alarm')).find(i => isRobot(i.user, 'github-actions', 'pave-approval') && String(i.body).includes(mark(trouble)))
  const silent = !last || Date.parse(at) - Date.parse(last) > OLD
  if (silent && !issue) {
    const { title, body, assignees } = outside.text(trouble, await outside.company())
    const { number } = await github.send('POST', 'security-guardrails', 'issues', { title, body: `${body}\n<!-- since ${trouble.since} -->`, labels: ['alarm'], ...(assignees.length ? { assignees } : {}) }, { issues: 'write' })
    return log(`nobody has looked since ${last ?? 'ever'}: security-guardrails/${number}`)
  }
  if (!silent && issue) {
    const since = /<!-- since (\S+) -->/.exec(String(issue.body))?.[1] ?? issue.created_at
    await github.send('POST', 'security-guardrails', `issues/${issue.number}/comments`, { body: `Somebody looks again, at ${clock(last)} for the last time. It took ${Math.max(1, Math.round((Date.parse(last) - Date.parse(since)) / MINUTE))} minutes.` }, { issues: 'write' })
    await github.send('PATCH', 'security-guardrails', `issues/${issue.number}`, { state: 'closed', state_reason: 'completed' }, { issues: 'write' })
    return log(`somebody looks again: security-guardrails/${issue.number}`)
  }
  log(silent ? `still nobody looks, security-guardrails/${issue!.number} is open` : `the last look was at ${clock(last)}`)
}

if (import.meta.main) {
  // GitHub's own token of this run. It may write issues in this repository, and nothing else.
  const github = new GitHub({ organisation: 'pavedroads', give: async () => ({ token: process.env.GH_TOKEN!, expires_at: new Date(Date.now() + 60 * MINUTE).toISOString() }) })
  await nobodyLooks(github, { site: 'https://pavedroads.github.io/company-handbook', approve: '', mine: '', store: '', clusters: [], timed: [], at: () => '' })
}
