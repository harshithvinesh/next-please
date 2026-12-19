import QRCode from 'qrcode'
import * as api from './api.js'
import { garland, led, scene, waitingRow } from './art.js'
import { LANGS, TEXT, pickLang } from './i18n.js'
import { waitMinutes, waitText } from './wait.js'

const app = document.querySelector('#app'), params = new URLSearchParams(location.search)
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const $ = (s) => app.querySelector(s)
const store = { // private mode or blocked storage: the page still works, it just forgets
  get(k) { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch { /* see above */ } },
}
const PROBLEMS = { queue_full: 'This queue is full right now. Please ask at reception.', queue_not_found: 'This queue isn’t open any more.', too_busy: 'Too many queues were started in the last hour. Please try again later.', bad_name: 'Type a name of up to 40 letters.' }
const problem = (e) => PROBLEMS[e.code] || 'Couldn’t reach the queue. Check your internet and try again.'
function oops(text) { app.innerHTML = `<div class="oops"><h2>${esc(text)}</h2><p><a href="/">Go to the start</a></p></div>` }

// Replies can arrive out of order: only the newest question's answer may touch the screen.
function latest() { let n = 0; return (ask, use) => { const mine = ++n; return ask().then((v) => { if (mine === n) use(v) }) } }

const patientLink = (id) => `${location.origin}/?q=${id}`
async function drawQR(id) { const el = $('.qr'); if (el) el.src = await QRCode.toDataURL(patientLink(id), { width: 640, margin: 2, color: { dark: '#17302b' } }) }

let audio
function chime() { // two notes, like the bell at the counter; needs an earlier tap, which taking a token is
  try {
    audio ??= new AudioContext()
    ;[[660, 0], [523, 0.28]].forEach(([f, at]) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at
      o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.75) })
  } catch { /* no sound here: the screen still changes */ }
  navigator.vibrate?.([300, 120, 300])
}

/* ---------- start page ---------- */
function home() {
  app.innerHTML = `<section class="hero">${scene(24, 26)}<div class="hero-text"><p class="name">Next Please</p>
      <h1>Wait anywhere but the waiting room</h1>
      <p class="lead">Patients scan a code, take a token and watch their turn on their own phone, in English, Telugu or Hindi. Reception taps one button.</p>
      <a class="btn main" href="/?demo">Try both screens</a></div></section>
    <section class="below"><div class="inner"><ol class="how">
        <li><div class="thing"><div class="sheet"><img alt="" id="sample">Scan me</div></div><h2>Stick the code at the door</h2><p>No app to install and nothing to sign up for</p></li>
        <li><div class="thing"><div class="ticket-wrap"><div class="ticket"><p>మీ టోకెన్</p><p class="number">26</p></div></div></div><h2>Patients take a token</h2><p>They see who’s ahead and roughly how long, in their language</p></li>
        <li><div class="thing"><div class="key">Call 25</div></div><h2>Tap to call the next one</h2><p>Their phone rings and the waiting-room screen changes</p></li></ol>
      <form class="start"><h2><label for="name">Start a queue for your clinic or shop</label></h2><div class="field"><input id="name" maxlength="40" required autocomplete="organization" placeholder="Clinic name"><button class="main">Open the queue</button></div><p class="small">Free. Only token numbers are kept, never names or phone numbers.</p><p role="alert"></p></form></div></section>`
  QRCode.toDataURL(`${location.origin}/?demo`, { width: 408, margin: 0, color: { dark: '#17302b', light: '#fffaf0' } }).then((u) => { $('#sample').src = u })
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault(); const b = $('form button'); b.disabled = true
    try { const q = await api.createQueue($('#name').value); store.set(`desk:${q.id}`, q.key); location.href = `/?desk=${q.id}#${q.key}` }
    catch (err) { $('form [role=alert]').textContent = problem(err); b.disabled = false }
  })
}

/* ---------- reception ---------- */
function desk(id) {
  const key = location.hash.slice(1) || store.get(`desk:${id}`)
  if (!key) return oops('Open this page from the reception link you were given.')
  store.set(`desk:${id}`, key)
  let s = null, busy = false, shown
  app.innerHTML = `<div class="desk"><div><header><h2 id="title"></h2><a class="btn" href="/?tv=${id}" target="_blank" rel="noopener">Waiting-room screen</a></header>
    <section><div id="note"></div><div id="lamp"></div><button class="main call" data-do="next"></button>
      <div class="row"><button data-do="skip">Didn’t come</button><button data-do="walkin">Add a walk-in</button><button data-do="pause"></button></div><p role="alert" class="row"></p></section>
    <aside><div class="panel"><h2 id="count"></h2><ul class="roll" id="next"></ul><div id="missed"></div></div>
      <div class="panel scan"><h2>${TEXT.en.scan}</h2><p><span lang="te">${TEXT.te.scan}</span><br><span lang="hi">${TEXT.hi.scan}</span></p><img class="qr" alt="QR code for patients"><p class="noprint"><button data-do="print">Print for the door</button> <a class="plain btn" href="/?q=${id}" target="_blank" rel="noopener">Open it</a></p></div>
      <p class="noprint"><button class="plain" data-do="reset">Start a new day</button></p></aside></div></div>`
  drawQR(id)
  function paint(state) {
    if (!state) { stop(); return oops('This reception link doesn’t work any more.') }
    s = state; document.title = `${s.now ? `${s.now} · ` : ''}${s.name}`
    $('#title').textContent = s.name
    if (shown !== s.now) { $('#lamp').innerHTML = led(s.now, 'Now serving'); shown = s.now }
    $('#note').innerHTML = s.paused ? '<p class="paused">On a break. Patients can see this.</p>' : ''
    const call = $('.call'); call.textContent = s.next.length ? `Call ${s.next[0]}` : s.now ? `Finish ${s.now}` : 'No one is waiting'; call.disabled = busy || (!s.next.length && !s.now)
    $('[data-do=skip]').disabled = busy || !s.now; $('[data-do=pause]').textContent = s.paused ? 'Back from break' : 'Take a break'
    $('#count').textContent = s.waiting ? `${s.waiting} waiting` : 'Nobody waiting'
    $('#next').innerHTML = s.next.slice(0, 24).map((n) => `<li>${n}</li>`).join('') + (s.next.length > 24 ? `<li>+${s.next.length - 24}</li>` : '')
    $('#missed').innerHTML = s.skipped.length ? `<p class="missed">Didn’t come when called. Tap if they’re back:</p><ul class="roll skipped">${s.skipped.map((n) => `<li><button data-do="recall" data-n="${n}" aria-label="Put token ${n} back in the queue">${n}</button></li>`).join('')}</ul>` : ''
  }
  const newest = latest()
  const refresh = () => newest(() => api.staffState(id, key), paint).catch((e) => { if (!s) oops(problem(e)) })
  app.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-do]'); if (!b || busy || !s) return
    const act = b.dataset.do
    if (act === 'print') return print()
    if (act === 'reset' && !confirm('Clear every token and start again from 1?')) return
    busy = true; $('section [role=alert]').textContent = ''; paint(s)
    try {
      if (act === 'walkin') { const t = await api.takeToken(id); $('section [role=alert]').textContent = `Token ${t.number}. Tell the patient their number.` }
      else await api.staffAction(id, key, act === 'pause' && s.paused ? 'resume' : act, { number: Number(b.dataset.n) || null, current: s.now })
      busy = false; await refresh()
    } catch (err) { busy = false; paint(s); $('section [role=alert]').textContent = problem(err) }
  })
  const stop = api.watch(id, refresh)
  refresh()
}

/* ---------- patient ---------- */
function phone(id) {
  let mine = store.get(`token:${id}`), last = null, drawn = '', fresh = false, lang = pickLang(store.get('lang'), navigator.languages), t = TEXT[lang]
  const called = (s) => s.mine?.status === 'called'
  const trouble = (e) => (e.code === 'queue_full' ? t.full : e.code === 'queue_not_found' ? t.closed : t.offline)
  const ticket = (n, text, cls = '') => `<div class="ticket-wrap ${fresh ? 'fresh' : ''}"><div class="ticket ${cls}"><p>${t.yours}</p><p class="number">${n}</p><hr>${text}</div></div>`
  function paint(s) {
    if (!s) { stop(); return oops(t.closed) }
    const m = s.mine
    if (mine && !m) { mine = null; store.set(`token:${id}`, null) } // reception started a new day
    if (called(s) && last && !called(last)) chime()
    const moved = last && last.now !== s.now
    last = s
    draw(moved)
  }
  function draw(moved = false) {
    const s = last, m = s.mine, ahead = m ? m.ahead : s.waiting
    const wait = waitText(waitMinutes({ ahead, avgSecs: s.avg_secs, since: s.since }), t)
    document.documentElement.lang = lang
    document.title = `${called(s) ? `🔔 ${m.number}` : m?.status === 'waiting' ? `${m.number} (${m.ahead})` : ''} ${s.name}`.trim()
    let body, foot = t.note
    if (!m) body = `<div><p class="say">${t.waiting(s.waiting)}</p>${s.waiting ? `<p>${wait}</p>` : ''}</div><button class="main" data-do="take">${t.take}</button>`
    else if (m.status === 'waiting') { body = ticket(m.number, `<p class="say">${t.ahead(m.ahead)}</p><p>${s.paused ? t.paused : s.now || m.ahead ? wait : t.notStarted}</p>`); foot = t.keepOpen }
    else if (m.status === 'called') { body = ticket(m.number, `<p class="say">${t.turn}</p>`, 'yours'); foot = '' }
    else if (m.status === 'skipped') { body = ticket(m.number, `<p class="say">${t.missed}</p><p>${t.missedHow}</p>`); foot = '' }
    else { body = `<p class="say">${m.status === 'done' ? t.done : t.left}</p><button class="main" data-do="again">${t.again}</button>` }
    const inLine = m?.status === 'waiting', open = m?.status === 'called'
    const html = `<div class="phone">${garland(4)}<header><h2>${esc(s.name)}</h2>
      <div class="langs" role="group" aria-label="${t.language}">${Object.entries(LANGS).map(([k, v]) => `<button lang="${k}" data-lang="${k}" aria-pressed="${k === lang}">${v}</button>`).join('')}</div>${led(s.now, t.now)}</header>
      <div class="body" aria-live="polite">${body}<p role="alert"></p></div>
      <div class="floor">${waitingRow({ ahead: inLine || !m ? ahead : 0, me: inLine || open, open, label: t.you })}<p>${foot}</p>${inLine ? `<button class="plain" data-do="leave">${t.leave}</button>` : ''}</div></div>`
    if (html === drawn) return // nothing new to show: don't disturb a tap or a screen reader
    drawn = html; app.innerHTML = html; fresh = false
    if (moved) $('.led').classList.add('blink')
  }
  const newest = latest()
  const refresh = () => { const asked = mine?.secret; return newest(() => api.queueState(id, asked), (s) => { if (asked === mine?.secret) paint(s) }).catch((e) => { if (!last) oops(trouble(e)) }) }
  app.addEventListener('click', async (e) => {
    const pick = e.target.closest('[data-lang]')
    if (pick) { lang = pick.dataset.lang; t = TEXT[lang]; store.set('lang', lang); draw(); $(`[data-lang=${lang}]`).focus(); return }
    const b = e.target.closest('[data-do]'); if (!b || b.disabled) return
    if (b.dataset.do === 'leave' && !confirm(t.leaveSure)) return
    b.disabled = true
    try {
      if (b.dataset.do === 'leave') await api.leaveQueue(id, mine.secret)
      else { audio ??= window.AudioContext ? new AudioContext() : undefined; audio?.resume(); mine = await api.takeToken(id); store.set(`token:${id}`, mine); fresh = true; navigator.wakeLock?.request('screen').catch(() => {}) }
      await refresh()
    } catch (err) { b.disabled = false; $('[role=alert]').textContent = trouble(err) }
  })
  const stop = api.watch(id, refresh)
  refresh()
}

/* ---------- waiting-room screen ---------- */
function tv(id) {
  let now
  const all = (k) => Object.keys(LANGS).map((l) => `<span lang="${l}">${TEXT[l][k]}</span>`).join('')
  app.innerHTML = `<div class="tv">${garland(12)}<div><div id="lamp"></div><div class="panel"><h2 id="title"></h2><img class="qr" alt="QR code to take a token">${Object.keys(LANGS).map((l) => `<p lang="${l}">${TEXT[l].scan}</p>`).join('')}<p class="paused" id="rest" hidden>${all('break')}</p></div></div></div>`
  drawQR(id)
  const refresh = () => api.queueState(id).then((s) => {
    if (!s) { stop(); return oops(TEXT.en.closed) }
    $('#title').textContent = s.name; $('#rest').hidden = !s.paused
    if (now !== s.now) { $('#lamp').innerHTML = led(s.now, all('now')); if (now !== undefined) $('.led').classList.add('blink'); now = s.now }
  }).catch((e) => { if (now === undefined) oops(problem(e)) })
  const stop = api.watch(id, refresh)
  refresh()
}

/* ---------- try it: a throwaway queue with both screens side by side ---------- */
async function demo() {
  let q = store.get('demo')
  try {
    if (!q || !(await api.staffState(q.id, q.key))) {
      q = await api.createQueue('Sunrise Clinic'); store.set('demo', q)
      for (let i = 0; i < 3; i++) await api.takeToken(q.id)
      await api.staffAction(q.id, q.key, 'next')
    }
  } catch (e) { return oops(problem(e)) }
  app.innerHTML = `<div class="demo"><div><header><h2>Take a token on the phone, then call it from reception</h2><a class="btn" href="/">Back</a></header>
    <figure><iframe title="Reception" src="/?desk=${q.id}#${q.key}"></iframe><figcaption>Reception</figcaption></figure>
    <figure class="handset"><iframe title="Patient’s phone" src="/?q=${q.id}" allow="autoplay"></iframe><figcaption>Patient’s phone</figcaption></figure></div></div>`
}

const clean = (v) => (/^[0-9A-F]{8}$/.test(v || '') ? v : null)
if (params.has('demo')) demo()
else if (clean(params.get('desk'))) desk(params.get('desk'))
else if (clean(params.get('q'))) phone(params.get('q'))
else if (clean(params.get('tv'))) tv(params.get('tv'))
else home()
