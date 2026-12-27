// The pages for a bad hour. Few words, one thing after the other. First somebody chooses, and only the next page does it, with the whole name on it and on its button.
import { type Choice, ENDS, type Event, exactly, type Hurry, type Step, type What } from './hurry.ts'
import { byHand } from './hurry-words.ts'
import { shortName } from './company.ts'
import { clock, safe, shell, teamName } from './page.ts'
import { type Passkeys, Refused } from './passkeys.ts'
import { plain } from './sheet.ts'
import { full, list } from './words.ts'
import type { World } from './world.ts'

const page = (title: string, body: string, me: string): string => shell(title, `<link rel="stylesheet" href="/hurry.css">\n<script type="module" src="/hurry.js"></script>\n${body}`, me)
const row = (to: string, name: string, about: string, off = ''): string => off ? `<li><span class="row off"><b>${safe(name)}</b><span>${safe(off)}</span></span></li>` : `<li><a class="row" href="${safe(to)}"><b>${safe(name)}</b><span>${safe(about)}</span></a></li>`
const lines = (all: string[]): string => `<ul class="plain">${all.map(l => `<li>${safe(l)}</li>`).join('')}</ul>`
const HAND = 'http://by-hand.production.pavedroads.localhost:7080'

/** What an event is called once it has happened. */
const who = (e: Event): string => e.more.name ?? e.about
const IS: Record<What, (e: Event) => string> = {
  out: e => `${who(e)} is out`, block: e => `${e.more.app ? `${e.more.app} ${e.more.version}` : `The image ${e.about.slice(7, 19)}`} is blocked`, agent: e => e.about === 'all' ? 'All agents are paused' : `${e.about} is paused`, 'not-me': e => `${who(e)} says: that was not me`,
}
const OVER: Record<What, (e: Event) => string> = { ...IS, out: e => `${who(e)} is in again`, block: e => `The block of ${e.more.app ?? 'the image'} is gone`, agent: e => e.about === 'all' ? 'This pause of all agents is over' : `This pause of ${e.about} is over`, 'not-me': e => `The key of ${who(e)} counts again` }
/** "Out" is true when their sign-in is closed too, and "in again" when nothing keeps them out any more. Until then the heading says how far it is. */
function heading(hurry: Hurry, e: Event, world?: World): string {
  if (e.what !== 'out') return (e.ended ? OVER : IS)[e.what](e)
  const waits = (step: string): boolean => hurry.steps(e.n).some(s => s.step === step && !s.done)
  if (!e.ended) return waits('sign-in') ? `${who(e)} is out here, and their sign-in is still open` : IS.out(e)
  if (hurry.outAgain(e)) return `${who(e)} is out once more`
  return waits('sign-in again') || (world && theirLine(hurry, e, world)?.done === false) ? `${who(e)} may come in again, and is not in yet` : OVER.out(e)
}
const STEP: Record<string, string> = { issue: 'Told', pave: 'Pave', 'sign-in': 'Sign-in', 'issue again': 'Told again', 'pave again': 'Pave again', 'sign-in again': 'Sign-in again', platform: 'Platform', 'platform again': 'Platform again' }

/** Undefined: this address is no page of ours. */
export async function hurryPage(hurry: Hurry, path: string, me: string, standIn: boolean, world: World): Promise<string | undefined> {
  const [, first, what, about] = /^\/(hurry|not-me)(?:\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?)?$/.exec(path) ?? []
  if (first === 'not-me') return what === undefined ? notMe(hurry, me) : notMeOne(hurry, me, what)
  if (first !== 'hurry') return undefined
  if (!what) return start(hurry, me)
  if (/^\d+$/.test(what)) { const e = hurry.one(Number(what)); return e && !about ? happened(hurry, e, me, standIn, world) : undefined }
  if (what !== 'out' && what !== 'block' && what !== 'agent') return undefined
  if (!about) return choose(hurry, what, me, world)
  const choice = await hurry.choice(what, what === 'block' ? `sha256:${about}` : about, me, standIn)
  return choice && one(choice, path, me, hurry, world, world.alone && !standIn)
}

function start(hurry: Hurry, me: string): string {
  const open = hurry.open(), silent = hurry.silent()
  return page('In a hurry', `
<h1>In a hurry</h1>
<p>One person is enough. Nothing happens yet: the next pages ask who or what.</p>
<ul class="rows">
${row('/not-me', 'That was not me', 'Somebody said yes in my name, or may have my sign-in or my key.')}
${row('/hurry/out', 'Put somebody out', 'They get in nowhere. Security does this.')}
${row('/hurry/block', 'Block an image', 'It starts nowhere any more. Security does this.')}
${row('/hurry/agent', 'Pause an agent', 'Everybody of us may do this.')}
</ul>
${open.length ? `<h2>Stopped now</h2>\n<ul class="rows">${open.map(e => row(`/hurry/${e.n}`, heading(hurry, e), `Since ${clock(e.at)}`)).join('')}</ul>` : ''}
${silent ? '<p class="state no"><b>Pave is silent.</b> This page works without it. What only Pave can do goes out by itself when Pave is back.</p>' : ''}
<details${silent ? ' open' : ''}><summary>What works while something is silent</summary>
<dl class="silent">
<dt>Pave</dt><dd>This page works. Their yeses, their keys, permits for a blocked image: that ends here, at once. The sign-in, the files in Git and the way back to an older version wait for Pave.</dd>
<dt>Going back</dt><dd>An app that does worse goes back or stops <a href="${HAND}">by hand</a>, with the emergency key.</dd>
<dt>GitHub</dt><dd>This page works for an hour with the teams it knows. Issues and files wait.</dd>
<dt>The sign-in, or this page</dt><dd>Nobody new gets in, they neither. Platform ends a sign-in by hand: "In a hurry" in the wiki of Platform.</dd>
</dl></details>`, me)
}

async function choose(hurry: Hurry, what: 'out' | 'block' | 'agent', me: string, world: World): Promise<string> {
  if (what === 'out') return page('Put somebody out', `
<h1>Who has to go?</h1>
<p>Nothing happens yet.</p>
${hurry.people(world).map(t => `<h2>${safe(teamName(t.team))}</h2>\n<ul class="rows">${t.names.map(n => row(`/hurry/out/${n.name}`, n.role === 'real account' ? n.name : full(n.name), n.role, n.out ? `is out already${n.numbers ? `, ${n.numbers}` : ''}` : '')).join('')}</ul>`).join('\n')}
<h2>Somebody whose line has gone</h2>
<p>When many lines leave company-org at once, the sign-in waits for a yes from Security. Until then they can still sign in.</p>
<form class="other" data-what="out"><label for="other">Their name on GitHub</label><input id="other" autocomplete="off" autocapitalize="none" spellcheck="false"><button type="submit" class="quiet">Look at it</button><p id="say" role="status" aria-live="polite"></p></form>`, me)
  if (what === 'block') {
    const places = await hurry.places(), images = [...new Map(places.map(p => [p.image, places.filter(q => q.image === p.image)])).entries()]
    return page('Block an image', `
<h1>Which image?</h1>
<p>Nothing happens yet.</p>
${images.length ? '' : '<p class="state no"><b>GitHub does not name our images now,</b> so there is no list. Blocking works all the same, with the digest.</p>\n'}<ul class="rows">${images.map(([image, at]) => row(`/hurry/block/${image.slice(7)}`, `${at[0]!.app} ${at[0]!.version}`, `in ${list(at.map(p => p.environment), 'and')}, ${image.slice(7, 19)}`, world.lists.blocked.includes(image) ? 'is blocked already' : '')).join('')}</ul>
<h2>Another one</h2>
<form class="other" data-what="block"><label for="other">Its digest, sha256 and 64 letters after it</label><input id="other" autocomplete="off" spellcheck="false"><button type="submit" class="quiet">Look at it</button><p id="say" role="status" aria-live="polite"></p></form>`, me)
  }
  const agents = await hurry.agents(), paused = (name: string): boolean => hurry.open('agent').some(e => e.about === name), all = row('/hurry/agent/all', 'All of them', paused('all') ? 'are paused already' : 'every agent of ours')
  if (!agents) return page('Pause an agent', `
<h1>Which agent?</h1>
<p>Nothing happens yet.</p>
<p class="state no"><b>GitHub is silent,</b> so the agents can't be listed now. Pausing works all the same: all of them, or one by its name.</p>
<ul class="rows">${all}</ul>
<h2>One of them</h2>
<form class="other" data-what="agent"><label for="other">Its name, like upkeep</label><input id="other" autocomplete="off" autocapitalize="none" spellcheck="false"><button type="submit" class="quiet">Look at it</button><p id="say" role="status" aria-live="polite"></p></form>`, me)
  return page('Pause an agent', `
<h1>Which agent?</h1>
<p>Nothing happens yet.</p>
<ul class="rows">${agents.map(name => row(`/hurry/agent/${name}`, name, paused(name) ? 'is paused already' : 'an agent of ours')).join('')}${agents.length ? all : '<li>There is no agent.</li>'}</ul>`, me)
}

function one(choice: Choice, path: string, me: string, hurry: Hurry, { company }: World, alone: boolean): string {
  const role = choice.what === 'out' ? company.teams.get(choice.more.team ?? '')?.members.find(m => m.name === choice.about)?.role : undefined
  const about = choice.what === 'out' ? `${exactly(choice.about, choice.more)}${role ? `, ${role} in ${teamName(choice.more.team!)}` : ', a real account'}` : choice.about
  return page(choice.heading, `
<h1>${safe(choice.heading)}</h1>
<p class="exactly">${safe(about)}</p>
${choice.refusal ? `<section class="answer"><p class="refusal">${safe(choice.refusal)}</p></section>` : `<section class="answer hurry" data-path="${safe(path)}">
<label for="reason">${safe(choice.why)} One sentence. It stays for ten years, so no names of customers.</label><textarea id="reason" maxlength="300" rows="2" autofocus></textarea>
<button type="button" id="go" class="stop">${safe(choice.button)}</button>
<p id="say" role="status" aria-live="polite"></p>
</section>`}
<h2>At once</h2>
${lines(choice.now)}
<h2>${hurry.silent() ? 'When Pave is back' : 'Within minutes'}</h2>
${lines(choice.later)}
<p class="small">Ending it takes two people${alone ? '. While there is no second real person, you are enough' : ''}. <a href="/hurry${choice.what === 'out' ? '/out' : choice.what === 'block' ? '/block' : '/agent'}">No, somebody or something else</a></p>`, me)
}

function notMe(hurry: Hurry, me: string): string {
  const mine = hurry.mine(me), STATE = { waits: 'was not used yet', 'went on': 'was used', 'asked again': 'is asked again already' }
  return page('That was not me', `
<h1>Which yes was not yours?</h1>
<p>Nothing happens yet.</p>
<ul class="rows">${mine.map(m => row(`/not-me/${m.id}`, m.heading, `${m.request}. Yes at ${clock(m.at)}. It ${STATE[m.state]}.`)).join('')}
${row('/not-me/key', mine.length ? 'None of these' : 'I said no yes here', 'But somebody may have my sign-in or my key.')}</ul>
<p class="small">These are the last yeses with your name. Was something asked for in your name? <code>pave refuse R-1077 --not-me</code>, with its number.</p>`, me)
}
function notMeOne(hurry: Hurry, me: string, which: string): string | undefined {
  const yes = which === 'key' ? undefined : hurry.mine(me).find(m => String(m.id) === which)
  if (which !== 'key' && !yes) return undefined
  return page('That was not me', `
<h1>That was not me</h1>
<p class="exactly">${yes ? `Yes at ${clock(yes.at)}: ${safe(yes.heading)}, ${safe(yes.request)}` : 'Somebody may have my sign-in or my key'}</p>
<section class="answer hurry" data-path="/not-me/${safe(which)}" data-key="none">
<button type="button" id="go" class="stop">That was not me</button>
<p>You need no key and nobody else.</p>
<p id="say" role="status" aria-live="polite"></p>
</section>
<h2>At once</h2>
${lines([...(yes ? [yes.image ? 'What waited stops, and its image is blocked until Security has read it.' : 'What waited stops.'] : []), 'Every yes of yours that nobody has used yet is asked again.', 'Your key does not count until somebody from Security has confirmed it.', 'Security is called.'])}
<h2>${hurry.silent() ? 'When Pave is back' : 'Within minutes'}</h2>
${lines([...(yes?.image ? ['If it is live, every call goes back to the version before.'] : []), 'You are signed out everywhere, and you can sign in again.'])}
<p class="small"><a href="/not-me">No, another one</a></p>`, me)
}

/** Do the clusters refuse it already? They read the list on main every minute, and only a person takes something back there. */
function inClusters(hurry: Hurry, e: Event, { listed }: World): { done: boolean, says: string } | undefined {
  if (e.what !== 'block') return undefined
  if (e.standIn) return { done: true, says: 'this is a rehearsal, so they do not hear of it' }
  const on = listed.includes(e.about)
  if (e.ended) return { done: !on, says: on ? 'the line still stands on the list that they follow' : 'the line is off the list that they follow' }
  if (on) return { done: on, says: 'the line stands on the list that they read every minute' }
  // Pave writes that line. While it is silent nothing is on its way, and a dangerous image does not wait.
  if (hurry.silent() && !hurry.steps(e.n).some(s => s.step === 'pave' && s.done)) return { done: false, says: `Pave is silent, so no line is on its way. Don't wait for it. Somebody from Platform blocks it at once on the machine of the clusters: <code>/srv/clusters/blocked/add ${safe(e.about)}</code>` }
  return { done: false, says: 'the line is on its way to the list that they follow' }
}

/** Letting a real person in takes their line in company-org too. It went when they were put out, and Pave asks for it again. */
function theirLine(hurry: Hurry, e: Event, world: World): { done: boolean, says: string } | undefined {
  if (e.what !== 'out' || !e.ended || e.standIn || hurry.outAgain(e)) return undefined
  const record = hurry.recordOf(e.n, 'pave again')
  if (hurry.listed(e, world)) return { done: true, says: 'it stands in company-org again' }
  return { done: false, says: `it is not back in company-org yet, and without it they get in nowhere. ${record ? `Pave asks for it, and one from Security reads it: <a href="/requests/${record}">${record}</a>` : 'Pave asks for it as soon as it answers'}` }
}

function happened(hurry: Hurry, e: Event, me: string, standIn: boolean, world: World): string {
  const { company } = world, steps = hurry.steps(e.n), ends = hurry.ends(e.n), refusal = hurry.mayEnd(e, me, standIn, world), there = inClusters(hurry, e, world), line = theirLine(hurry, e, world), key = e.what === 'not-me' && !e.ended
  const waits = steps.some(s => !s.done) || there?.done === false || line?.done === false, item = (done: boolean, name: string, says: string): string => `<li class="${done ? 'fine' : 'missing'}"><b>${done ? 'Done' : 'Waits'}</b> ${name}: ${says}</li>`
  const say = (s: Step): string => /^https:\/\/github\.com\/pavedroads\/[\w.-]+\/issues\/\d+$/.test(s.says ?? '') ? `<a href="${safe(s.says)}">An issue calls ${s.step === 'platform' ? 'Platform, because this takes too long' : e.what === 'not-me' ? 'Security' : 'whoever has to know'}</a>` : safe(s.says ?? 'On its way')
  const items = steps.map(s => item(Boolean(s.done), safe(STEP[s.step] ?? s.step), say(s)))
  return page(heading(hurry, e, world), `
<h1>${safe(heading(hurry, e, world))}</h1>${e.more.accounts?.length ? `\n<p class="exactly">${safe(exactly(e.about, { ...e.more, who: e.who }))}</p>` : ''}
<p class="state ${e.ended ? 'passes' : 'no'}"><b>${clock(e.at)}.</b> ${safe(shortName(company, e.by))}: ${safe(e.reason)}${e.standIn ? ' (rehearsal)' : ''}</p>
<ul class="proofs"${waits ? ' data-waits="yes"' : ''}><li class="fine"><b>Done</b> Here, at once</li>${items.join('')}${line ? item(line.done, 'Their line', line.says) : ''}${there ? item(there.done, 'Clusters', there.says) : ''}</ul>
${byHand(e, steps, e.ended ? ends[0]?.account ?? e.by : e.by)}
${line ? '<p>They need a new passkey, because theirs are gone. They add it <a href="/keys">on the page of the passkeys</a>, and somebody from Security confirms it.</p>' : ''}
${there && e.ended && !e.standIn ? `<p>The clusters go on refusing it until somebody from Platform takes it back on their machine:</p>\n<p class="exactly">blocked/lift ${safe(e.about)}</p>` : ''}
${!e.ended && hurry.silent() && waits ? `<p>Pave is silent. ${e.what === 'not-me' && e.more.record ? `Is that version live? <a href="${HAND}">Go back by hand</a>. ` : ''}What waits goes out by itself when Pave is back.</p>` : ''}
${ends.length ? `<h2>Who agrees to end it</h2>\n${lines(ends.map(y => `${shortName(company, y.account)} at ${clock(y.at)}${y.standIn ? ' (rehearsal)' : ''}`))}` : ''}
${key ? `<p>Their key counts again when somebody from Security has confirmed it, <a href="/keys">on the page of the passkeys</a>. Talk to them first.</p>` : ''}
${e.ended || key ? '' : `<details${ends.length ? ' open' : ''}><summary>${safe(ENDS[e.what as 'out'](e))}</summary>
<section class="answer hurry" data-path="/hurry/${e.n}">
${refusal ? `<p class="refusal">${safe(refusal)}</p>` : `<p>That takes two people, one of them from Security${e.what === 'agent' ? ' or a team that uses it' : ''}. ${ends.length ? 'You are the second one.' : world.alone && !standIn ? 'There is no second real person yet, so you are enough.' : 'You are the first one.'}</p>\n<button type="button" id="go">${safe(ENDS[e.what as 'out'](e))}</button>`}
<p id="say" role="status" aria-live="polite"></p>
</section></details>`}`, me)
}

/** The answers of these pages. Undefined: not ours. Whoever may not hears why, as `Refused`. */
export async function hurryAnswer(hurry: Hurry, passkeys: Passkeys, path: string, me: string, said: any): Promise<object | undefined> {
  const not = /^\/not-me\/(key|\d+)$/.exec(path)?.[1]
  if (not) { const e = await hurry.notMe(me, not === 'key' ? undefined : Number(not)); return { say: 'It has stopped. Security is called.', to: `/hurry/${e.n}` } }
  const standIn = passkeys.keysOf(me, true).some(k => k.stand_in === 1), [, n, step] = /^\/hurry\/(\d+)\/(ask|do)$/.exec(path) ?? []
  if (n) {
    const e = hurry.one(Number(n)), refusal = e && hurry.mayEnd(e, me, standIn, await hurry.around.now())
    if (!e || refusal) throw new Refused(refusal ?? 'There is nothing with this number.')
    const { text } = hurry.endSheet(e, me)
    if (step === 'ask') return passkeys.askYes(me, text)
    const yes = await passkeys.yes(me, said.key)
    if (yes.what !== text) throw new Refused('This yes was for something else.')
    const over = await hurry.end(e, me, yes.standIn, text, yes.proof)
    return { say: !over ? 'Your yes is kept. One more has to say it.' : e.what === 'block' && !e.standIn ? 'It is over here. The clusters need one more step, by hand.' : e.what === 'out' && !e.standIn ? 'It is agreed. The next page says when they are in again.' : 'It is over. The rest goes its way.', to: `/hurry/${n}` }
  }
  const [, what, about, then] = /^\/hurry\/(out|block|agent)\/([a-z0-9-]+)\/(ask|do)$/.exec(path) ?? []
  if (!what) return undefined
  const choice = await hurry.choice(what as What, what === 'block' ? `sha256:${about}` : about!, me, standIn), reason = plain(String(said.reason ?? '').trim(), 300)
  if (!choice || choice.refusal) throw new Refused(choice?.refusal ?? 'Nobody and nothing here has this name.')
  if (reason.length < 3) throw new Refused('Say in a few words why. Others have to understand it later.')
  const { text } = hurry.sheet(choice, me, reason)
  if (then === 'ask') return passkeys.askYes(me, text)
  const yes = await passkeys.yes(me, said.key)
  if (yes.what !== text) throw new Refused('This has changed since you touched your key. Nothing happened. Look again.')
  const e = await hurry.start(choice, me, yes.standIn, reason, text, yes.proof)
  return { say: e.what === 'out' ? `${who(e)} is out here. The next page says when their sign-in has closed.` : `${IS[e.what](e)}.`, to: `/hurry/${e.n}` }
}
