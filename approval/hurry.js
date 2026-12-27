// The browser's half of a bad hour: one button, one touch, and then the page of what happened.
import { own, send, tell } from '/page.js'

const box = document.querySelector('.hurry'), go = document.querySelector('#go')
go?.addEventListener('click', async () => {
  const { path, key } = box.dataset, reason = document.querySelector('#reason')?.value
  go.disabled = true
  tell('One moment.')
  try {
    const said = key === 'none' ? await send(path) : await send(`${path}/do`, { reason, key: await own(await send(`${path}/ask`, { reason })) })
    tell(said.say)
    setTimeout(() => location.assign(said.to), 1200)
  } catch (error) {
    tell(error.name === 'NotAllowedError' ? 'No key was used, so nothing happened.' : error.message)
    go.disabled = false
  }
})

document.querySelector('.other')?.addEventListener('submit', event => {
  event.preventDefault()
  const { what } = event.currentTarget.dataset, named = what !== 'block'
  const [, one] = (named ? /^\s*([a-z0-9][a-z0-9-]{0,62})\s*$/i : /^\s*(?:.*@)?(?:sha256:)?([0-9a-f]{64})\s*$/).exec(document.querySelector('#other').value) ?? []
  if (one) location.assign(`/hurry/${what}/${one.toLowerCase()}`); else tell(named ? 'Nobody and nothing is called like that. A name has letters, digits and hyphens.' : 'That is no digest. It begins with sha256, and 64 letters and digits follow.')
})

// What is still on its way: look again, but never while somebody types or has opened something.
if (document.querySelector('[data-waits]')) setTimeout(() => { if (!document.querySelector('details[open]') && !document.querySelector(':focus')) location.reload() }, 5000)
