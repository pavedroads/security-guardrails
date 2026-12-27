// The key service was made again, so there is a new key for permits. This signs every permit for production once more, word for word, and nothing there loses its yes.
// Only when nobody else can ever have had the old key. If somebody may have it, nothing that it signed counts any more: put each app live again.
//   node again.ts OLD.pub show APP...     which permits it would sign, for these apps. OLD.pub is the old public half, as `rules/trust/permit.pub` in platform-clusters had it
//   node again.ts OLD.pub sign APP...     signs them. Safe to run again: what the new key has signed already stays as it is
// While the new key still stands beside the old one (key-service/up beside), write KEY_SERVICE=http://127.0.0.1:8210 in front.
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { isDeepStrictEqual } from 'node:util'
import { openKeys } from './keys.ts'
import { type Key, permitAgain } from './permit.ts'
import { readPermits } from './production.ts'
import { Missing, Registry } from './registry.ts'
import { openBao } from './statement.ts'

/** `permit` is what we wrote down when we signed: the digest of the permit in the store. It names no app, so each app is asked for it. */
export async function again(store: Registry, key: Key, old: string, permits: string[], apps: string[], really: boolean, say: (line: string) => void): Promise<number> {
  const seen = new Set<string>()
  let signed = 0
  for (const permit of permits) {
    let found = false
    for (const app of apps) {
      const repository = `pavedroads/${app}`, image = await store.document(repository, permit).then(d => String(d.json.subject?.digest), error => { if (error instanceof Missing) return ''; throw error })
      if (!image) continue
      found = true
      if (seen.has(`${app} ${image}`)) continue
      seen.add(`${app} ${image}`)
      const today = await readPermits(store, key, repository, image)
      for (const one of await readPermits(store, { ...key, publicKey: async () => old }, repository, image)) {
        const what = `${app} ${image.slice(0, 19)}, ${one.record ?? 'without a record'}, yes from ${[one.approvedBy].flat().join(' and ')}`
        if (one.app !== app || one.environment !== 'production') continue
        if (today.some(t => isDeepStrictEqual(t, one))) { say(`has it already: ${what}`); continue }
        if (really) { await permitAgain(store, key, app, image, one); signed++ }
        say(`${really ? 'signed again' : 'would sign again'}: ${what}`)
      }
    }
    if (!found) say(`not in the store of any app: the permit ${permit.slice(0, 19)}`)
  }
  return signed
}

if (import.meta.main) {
  const [file, word, ...apps] = process.argv.slice(2)
  if (!file || !['show', 'sign'].includes(word ?? '') || !apps.length) { console.error('node again.ts OLD.pub show|sign APP...'); process.exit(2) }
  const settings = JSON.parse(readFileSync(process.env.SETTINGS ?? '/etc/approval/settings.json', 'utf8')), keyService = process.env.KEY_SERVICE ?? settings.keyService, keys = openKeys(keyService, `${settings.secrets}/approval.password`)
  const store = new Registry(settings.store, { user: 'approval', password: readFileSync(`${settings.secrets}/store.password`, 'utf8').trim() })
  const db = new DatabaseSync(`${settings.data}/approval.db`, { readOnly: true })
  const permits = (db.prepare('SELECT permit FROM permits ORDER BY at').all() as { permit: string }[]).map(row => row.permit)
  const n = await again(store, openBao(keyService, 'permit', keys.token), readFileSync(file, 'utf8'), permits, apps, word === 'sign', console.log)
  console.log(word === 'sign' ? `${n} signed again` : 'Nothing was signed. To sign them, write "sign" in place of "show"')
}
