// What Security has to hear at once and nobody else would see: somebody used the emergency key, or tried a key that is not one, and the alarms that ring for Security only.
// The program `by-hand` in production says the first to everybody who asks. It names no secret, and it can't be asked to forget.
import type { Trouble } from './outside.ts'
import { clock } from './page.ts'
import { plain } from './sheet.ts'

type Use = { app: string, do: string, who: string, at: string, state: string, over?: string }
type Said = { uses: Use[], refused: { at: string, why: string }[] }
const DAY = 86_400_000, NAME = /^[a-z0-9][a-z0-9-]{0,62}$/

/** One trouble for each use, and one for all refused tries together. Each stands for a day, so that nobody has to be awake in the same hour. */
export function usesOf(said: Said, now: Date): Trouble[] {
  const fresh = (at: string): boolean => now.getTime() - Date.parse(at) < DAY, base = { word: 'strong-account-used', repository: 'platform-clusters', tier: 'critical' as const, security: true as const }
  const tries = (said.refused ?? []).filter(r => fresh(r.at)).sort((a, b) => a.at < b.at ? -1 : 1)
  return [
    ...(said.uses ?? []).filter(u => NAME.test(u.app) && fresh(u.at)).map(u => ({ ...base, key: `emergency-key ${u.app} ${new Date(u.at).toISOString()}`, says: `${plain(u.who, 60)} used the emergency key on ${u.app}: ${plain(u.do, 60)}.`, since: new Date(u.at).toISOString() })),
    ...(tries.length ? [{ ...base, key: 'emergency-key refused', says: `The emergency key was tried ${tries.length} ${tries.length === 1 ? 'time' : 'times'} and refused.`, since: new Date(tries[0]!.at).toISOString() }] : []),
  ]
}

/** Throws when nobody answers there: whoever could not look can't say that all is well. */
export async function byHand(address: string, now: Date): Promise<Trouble[]> {
  const answer = await fetch(`${address}/v1/uses`, { redirect: 'manual', signal: AbortSignal.timeout(10_000), headers: { 'user-agent': 'pavedroads' } })
  if (!answer.ok) throw new Error(`by-hand answers ${answer.status}`)
  return usesOf(await answer.json() as Said, now)
}

/** One line for whoever of Security reads our page. `page`: what to do. `read`: where the thing itself is read, and gets its yes. */
export type News = { says: string, page?: string, read?: string }
/** The same for whoever of Security reads our page: who, what and when. The public issue says only where to look. */
export async function keyNews(address: string | undefined, now = new Date()): Promise<News[]> {
  if (!address) return []
  try { return (await byHand(address, now)).map(t => ({ says: `${t.says} That was at ${clock(t.since)}. Call them: was it really them?` })) } catch { return [{ says: 'Nobody can see now whether the emergency key was used: by-hand does not answer.' }] }
}
/** A commit that nobody said yes to here. Our lists wait for that yes. What stands in platform-deployments runs already. `moved`: somebody moved main away from this one, and no yes helps. */
export const cameNews = ({ repository, commit, moved }: { repository: string, commit: string, moved?: string }, site: string): News => ({
  says: moved ? `Somebody moved main of ${repository} away from ${moved.slice(0, 12)}, the last commit that came through here. ${repository === 'platform-deployments' ? 'The clusters follow it all the same.' : 'The files from before count.'} No yes helps here. It is over when main is back there.` : `The commit ${commit.slice(0, 12)} in ${repository} came past us. ${repository === 'platform-deployments' ? 'Nobody said yes to it here, and the clusters follow it all the same. Security reads it now, and takes it back when nobody knows it.' : 'Until Security has looked at it, the files before it count.'}`,
  page: `${site}/alarms/commit-came-past-us/`, ...(moved ? {} : { read: `/requests/${repository}/${commit}` }),
})
/** The alarms that ring for Security now, with the name of the program and the cluster. Their public issue names nothing and sends Security to our page. */
export async function alarmNews(address: string | undefined, site: string): Promise<News[]> {
  if (!address) return []
  try {
    const answer = await fetch(`${address}/api/v1/alerts`, { redirect: 'manual', signal: AbortSignal.timeout(5_000), headers: { 'user-agent': 'pavedroads' } })
    if (!answer.ok) throw new Error(`it answers ${answer.status}`)
    const all = ((await answer.json()) as any).data.alerts.filter((a: any) => a.state === 'firing' && a.labels?.to === 'security')
    return all.map(({ labels, annotations, activeAt }: any) => ({
      says: `${plain(annotations?.says ?? labels.alertname, 400).replace(/\.$/, '')}. ${labels.cluster ? `Cluster: ${plain(labels.cluster, 30)}. ` : ''}${Number.isNaN(Date.parse(activeAt)) ? '' : `Since ${clock(activeAt)}.`}`.trim(),
      ...(/^[a-z-]{3,60}$/.test(labels.alarm ?? '') ? { page: `${site}/alarms/${labels.alarm}/` } : {}),
    }))
  } catch { return [{ says: 'Nobody can see now which alarms ring for Security: the figures do not answer.' }] }
}
