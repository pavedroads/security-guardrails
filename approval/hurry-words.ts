// What the page says on a bad day about a door that does not close, or does not open again.
import type { Event, Step } from './hurry.ts'
import { safe } from './page.ts'

export const WIKI = 'https://github.com/pavedroads/team-platform/blob/main/org/people.md#in-a-hurry'
export const time = (at = ''): string => `${at.slice(11, 16)} UTC`

/** Nobody waits for a sign-in that does not answer. Longer than a minute is too long on such a day. Platform does it by hand, and the order goes on trying. */
export function byHand(e: Event, steps: Step[], by: string): string {
  const late = steps.find(s => s.step.startsWith('sign-in') && !s.done && /The order waits|refused the list|can't shut them/.test(s.says ?? '')), word = late?.step === 'sign-in' ? 'out' : 'in'
  if (!late) return ''
  return `<h2>Do this now</h2>
<p>${word === 'out' ? 'Whoever has their laptop can still sign in. Do not wait: somebody from Platform closes the sign-in by hand' : 'They can\'t sign in yet. Somebody from Platform can open the sign-in by hand'}, on the machine of the clusters:</p>
${e.who.map(who => `<p class="exactly"><code>/srv/tools/kubectl --context k3d-platform -n sign-in exec deploy/people -- /nodejs/bin/node /app/main.ts ${word} ${safe(who)} ${safe(by)}</code></p>`).join('\n')}
<p class="small">The order goes on trying by itself, and both together do no harm. ${word === 'out' ? 'What was closed by hand stays closed until somebody opens it by hand: the same line, with "in" instead of "out". ' : ''}This answers with an error too? <a href="${WIKI}">"In a hurry" in the wiki of Platform</a> says what else there is.</p>`
}
