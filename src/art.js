import { LANGS } from './i18n.js'
import { rupees, upiLink } from './upi.js'
import { waitMinutes, waitText } from './wait.js'

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/* departure-board digits: each changed digit folds from the old one to the new one */
const pad = (n) => (n ? String(n).padStart(2, '0') : '––')
export function flaps(n, from = n) {
  const to = pad(n), old = pad(from).padStart(to.length, '0')
  return `<span class="flaps" role="img" aria-label="${n || '–'}">${[...to].map((c, i) => { const o = old.slice(-to.length)[i]
    return `<span class="flap" aria-hidden="true"><i class="top">${c}</i><i class="low">${o}</i>${o === c ? '' : `<i class="top fall">${o}</i><i class="low rise">${c}</i>`}</span>` }).join('')}</span>`
}

/* the queue as a flight path: you on the left, the doctor's door on the right, a dot for each person between */
const at = (p) => [(1 - p) ** 2 * 24 + 2 * (1 - p) * p * 168 + p * p * 312, (1 - p) ** 2 * 84 + 2 * (1 - p) * p * -28 + p * p * 84]
export const place = (status, ahead, from) => (status === 'called' ? 1 : ahead ? 0.8 * (1 - ahead / Math.max(from, ahead)) : 0.84)
export function path(pos, was, ahead) {
  const dots = Math.min(ahead, 8), curve = 'M24 84Q168 -28 312 84'
  const people = Array.from({ length: dots }, (_, i) => { const [x, y] = at(pos + (1 - pos) * ((i + 1) / (dots + 1))); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" class="person"/>` }).join('')
  return `<svg class="path" viewBox="0 0 336 108" aria-hidden="true"><path d="${curve}" class="todo"/><path d="${curve}" pathLength="1" class="done" style="stroke-dasharray:${pos} 2"/>${people}
    <g transform="translate(312 84)"><circle r="20" class="door"/><path d="M-6 9V-9H6V9M-9 9H9M2.500 0v1" class="door-line"/></g>
    <g class="me" style="--a:${was * 100}%;--b:${pos * 100}%"><circle r="13"/><circle r="5" class="dot"/></g></svg>`
}

/* what a patient sees. Used by the real page and by the phone on the start page, so the picture can't drift from the product. */
export function patientView(s, { t, lang, fresh, from = 0, prev, alerts = 'none' }) {
  const m = s.mine, status = m?.status, ahead = m ? m.ahead : s.waiting, live = status === 'waiting' || status === 'called'
  const wait = waitText(waitMinutes({ ahead, avgSecs: s.avg_secs, since: s.since }), t)
  const pos = place(status, ahead, from), now = `<div class="now"><span>${t.now}</span>${flaps(s.now, prev?.now)}</div>`
  const head = `<header><h2>${esc(s.name)}</h2><div class="langs" role="group" aria-label="${t.language}">${Object.entries(LANGS).map(([k, v]) => `<button lang="${k}" data-lang="${k}" aria-pressed="${k === lang}">${v}</button>`).join('')}</div></header>`
  const token = `<div class="token ${fresh ? 'fresh' : ''}"><p>${t.yours}</p><p class="number">${m?.number}</p></div>`
  // alerts: see alertStatus() in alerts.js. The start page's phone passes none and shows the plain note.
  const alert = m?.alert ? `<p class="note">${t.alertOn}</p>` : alerts === 'blocked' ? `<p class="note">${t.alertBlocked}</p>` : alerts === 'none' ? `<p class="note">${t.keepOpen}</p>`
    : `<button class="wide" data-do="alert">${t.alert}</button><p class="note">${alerts === 'how' ? t.alertHow : t.keepOpen}</p>`
  const pay = !s.pay || !m ? '' : m.paid ? `<p class="note">${t.paid}</p>` : `<a class="btn wide" href="${esc(upiLink(s.pay, s.name, m.number))}">${t.pay(s.pay.fee && rupees(s.pay.fee))}</a><p class="note">${esc(t.payTo(s.name, s.pay.upi))}</p>`
  let sheet
  if (!m) sheet = `<p class="say">${t.waiting(s.waiting)}</p>${s.waiting ? `<p class="soft">${wait}</p>` : ''}<button class="main" data-do="take">${t.take}</button><p class="note">${t.note}</p>`
  else if (status === 'waiting') sheet = `<p class="say">${t.ahead(m.ahead)}</p><p class="soft">${s.paused ? t.paused : s.now || m.ahead ? wait : t.notStarted}</p>${now}${alert}${pay}<button class="plain" data-do="leave">${t.leave}</button>`
  else if (status === 'called') sheet = `<p class="say">${t.turn}</p>${pay}`
  else if (status === 'skipped') sheet = `<p class="say">${t.missed}</p><p class="soft">${t.missedHow}</p>${now}`
  else sheet = `<p class="say">${status === 'done' ? t.done : t.left}</p>${status === 'done' ? pay : ''}<button class="main" data-do="again">${t.again}</button>`
  return `<div class="phone ${status === 'called' ? 'go' : ''}" lang="${lang}"><div class="sky">${head}${live || status === 'skipped' ? token : `<div class="token"><p>${t.now}</p>${flaps(s.now, prev?.now)}</div>`}${live ? path(pos, prev?.pos ?? pos, status === 'called' ? 0 : ahead) : ''}</div>
    <div class="sheet" aria-live="polite">${sheet}<p role="alert"></p></div></div>`
}

export const handset = (inside, cls = '') => `<div class="handset ${cls}"><div class="glass">${inside}</div></div>`
