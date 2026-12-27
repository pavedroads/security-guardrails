// The yes of an invented person, played on the approval machine: it signs them in with the two forms a person would fill in, and answers with their passkey of code.
// The seed of the sign-in comes in through a pipe, for this one run. Such a yes counts for apps of invented teams only.
//   ... | node rehearse.ts platform-deployments/42 sofia-marques          says yes
//   ... | node rehearse.ts R-1077 sofia-marques no "Not today"   says no
import { readFileSync } from 'node:fs'
import http from 'node:http'
import { formOn, jar as signInJar, open } from './copies/check/sign-in-as.ts'
import { codeAt, standIn } from './copies/people/stand-in.ts'
import { StandInKey } from './stand-in-key.ts'

/** Goes to the sign-in with this address and comes back with the address that the sign-in sends them to. */
export type SignIn = (location: string) => Promise<string>
type Said = { status: number, headers: http.IncomingHttpHeaders, text: string }

export class Visit {
  readonly #address: URL
  readonly #at: string
  readonly #jar = new Map<string, string>()
  constructor(address: string, at: string) { this.#address = new URL(address); this.#at = at }

  /** Asks our page where it really listens, with the name that a browser would use. */
  ask(method: 'GET' | 'POST', path: string, body?: object, more: Record<string, string> = {}): Promise<Said> {
    return new Promise((done, failed) => {
      const said = body && JSON.stringify(body)
      http.request(`${this.#at}${path}`, {
        method, timeout: 60_000,
        headers: { host: this.#address.host, cookie: [...this.#jar].map(([k, v]) => `${k}=${v}`).join('; '), ...(said ? { origin: this.#address.origin, 'sec-fetch-site': 'same-origin', 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(said)) } : {}), ...more },
      }, async answer => {
        let text = ''
        for await (const part of answer) text += part
        for (const line of answer.headers['set-cookie'] ?? []) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(line)!; this.#jar.set(k!, v!) }
        done({ status: answer.statusCode!, headers: answer.headers, text })
      }).on('error', failed).end(said)
    })
  }

  async signIn(through: SignIn, to = '/'): Promise<void> {
    const start = await this.ask('GET', `/sign-in?to=${encodeURIComponent(to)}`), back = new URL(await through(start.headers.location!))
    if (back.origin !== this.#address.origin) throw new Error(`the sign-in sends us to ${back.origin}`)
    const done = await this.ask('GET', `${back.pathname}${back.search}`)
    if (done.status !== 303) throw new Error(`we were not signed in: ${done.status}`)
  }

  /** The page of a request, and the digest of the text that a key would sign. An address with the name from before leads on to the one of today. */
  async page(request: string): Promise<{ status: number, text: string, id: string, digest: string }> {
    const first = await this.ask('GET', `/requests/${request}`), to = first.status === 303 && first.headers.location?.startsWith('/requests/') ? first.headers.location : undefined
    const { status, text } = to ? await this.ask('GET', to) : first
    return { status, text, id: /data-request="([^"]+)"/.exec(text)?.[1] ?? '', digest: /data-digest="([0-9a-f]{64})"/.exec(text)?.[1] ?? '' }
  }
  async #post(path: string, body: object): Promise<any> {
    const { status, text } = await this.ask('POST', path, body), said = JSON.parse(text)
    if (status !== 200) throw new Error(said.say)
    return said
  }
  async yes(request: string, key: StandInKey): Promise<string> {
    const { id, digest } = await this.page(request)
    if (!id) throw new Error('No open request has this name.')
    return (await this.#post(`/requests/${id}/yes`, key.answer(await this.#post(`/requests/${id}/ask`, { digest })))).say
  }
  async no(request: string, reason: string): Promise<string> {
    const { id, digest } = await this.page(request)
    if (!id) throw new Error('No open request has this name.')
    return (await this.#post(`/requests/${id}/no`, { digest, reason })).say
  }
}

/** Fills in name and password, then the code of this half minute. */
export const byForms = (name: string, seed: string): SignIn => async location => {
  signInJar.clear()
  const own = standIn(seed, name), first = await open(location)
  const second = await open(formOn(first.text, 'kc-form-login'), { username: name, password: own.password })
  let third = await open(formOn(second.text, 'kc-otp-login-form'), { otp: codeAt(own.secret) })
  if (third.status === 200) {
    // A code counts once. If it was used a moment ago, the next one comes with the next half minute.
    await new Promise(done => setTimeout(done, 30_500 - Date.now() % 30_000))
    third = await open(formOn(third.text, 'kc-otp-login-form'), { otp: codeAt(own.secret) })
  }
  if (!third.to) throw new Error(`the sign-in did not let ${name} in: ${third.status}`)
  return third.to
}

if (import.meta.main) {
  const [request, person, word = 'yes', reason = 'This is a rehearsal'] = process.argv.slice(2)
  if (!request || !person) { console.error('rehearse.ts REQUEST PERSON [yes | no REASON], with the seed of the sign-in on its input'); process.exit(2) }
  const settings = JSON.parse(readFileSync('/etc/approval/settings.json', 'utf8')), seed = readFileSync(0, 'utf8').trim()
  const key = new StandInKey(readFileSync('/etc/approval/stand-in.seed', 'utf8').trim(), person, new URL(settings.address).origin)
  const visit = new Visit(settings.address, `http://127.0.0.1:${settings.listen.split(':')[1]}`)
  try {
    await visit.signIn(byForms(person, seed), `/requests/${request}`)
    console.log(word === 'no' ? await visit.no(request, reason) : await visit.yes(request, key))
  } catch (error) { console.error((error as Error).message); process.exit(1) }
}
