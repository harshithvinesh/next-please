import QRCode from 'qrcode'
import * as api from './api.js'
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

// the wall's dark stripe sits behind a solid thing (the display), never behind words
let stripeAt = null
function stripe(sel, part = 0.5) { stripeAt = () => { const r = $(sel)?.getBoundingClientRect(); if (r) app.style.setProperty('--line', `${Math.round(r.top + scrollY + r.height * part)}px`) }; stripeAt() }
addEventListener('resize', () => stripeAt?.())
document.fonts?.ready.then(() => stripeAt?.())

/* seven-segment digits, drawn like the display over a clinic counter */
const SEG = ['M6 2L10 -2H40L44 2L40 6H10Z', 'M46 4L50 8V36L46 40L42 36V8Z', 'M46 44L50 48V76L46 80L42 76V48Z', 'M6 82L10 78H40L44 82L40 86H10Z', 'M4 44L8 48V76L4 80L0 76V48Z', 'M4 4L8 8V36L4 40L0 36V8Z', 'M6 42L10 38H40L44 42L40 46H10Z']
const DIGIT = { 0: '012345', 1: '12', 2: '01346', 3: '01236', 4: '1256', 5: '02356', 6: '023456', 7: '012', 8: '0123456', 9: '012356', '-': '6' }
function led(n, title = 'Now serving') {
  const t = n ? String(n).padStart(2, '0') : '--'
  return `<div class="led"><p>${title}</p><svg viewBox="-2 -4 ${t.length * 64 - 8} 92" role="img" aria-label="${n ? `Token ${n}` : 'No one yet'}">${[...t].map((c, i) => `<g transform="translate(${i * 64} 0)">${SEG.map((d, k) => `<path d="${d}" class="${DIGIT[c].includes(k) ? 'on' : 'off'}"/>`).join('')}</g>`).join('')}</svg></div>`
}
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
  app.innerHTML = `<div class="home">
    <div><h1>Wait anywhere but the waiting room.</h1>
      <p class="lead">Patients scan a code, take a token and watch their turn on their own phone. Reception taps one button.</p>
      <a class="btn main" href="/?demo">Try both screens</a></div>
    ${led(24)}
    <div class="below">
      <ol class="steps"><li>Stick the QR code at the door.</li><li>Patients take a token, with no app and no sign-up.</li><li>Tap “Call next”. Their phone rings and the display changes.</li><li>Nothing personal is stored: only token numbers.</li></ol>
      <form class="start"><h2><label for="name">Start a queue for your clinic</label></h2><input id="name" maxlength="40" required autocomplete="organization" placeholder="Clinic or shop name"><button class="main">Open the queue</button><p role="alert" class="quiet"></p></form>
    </div></div>`
  stripe('.below', 0)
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
  app.innerHTML = `<div class="desk"><header><h2 id="title"></h2><a class="btn" href="/?tv=${id}" target="_blank" rel="noopener">Waiting-room screen</a></header>
    <section><div id="note"></div><div id="lamp"></div><button class="main call" data-do="next"></button>
      <div class="row"><button data-do="skip">Didn’t come</button><button data-do="walkin">Add a walk-in</button><button data-do="pause"></button></div><p role="alert" class="row"></p></section>
    <aside class="poster"><div class="panel"><h2 id="count"></h2><ul class="roll" id="next"></ul><div id="missed"></div></div>
      <div class="panel scan"><h2>Scan to take a token</h2><img class="qr" alt="QR code for patients"><p class="noprint"><button data-do="print">Print for the door</button> <a class="plain btn" href="/?q=${id}" target="_blank" rel="noopener">Open it</a></p></div>
      <p class="noprint"><button class="plain" data-do="reset">Start a new day</button></p></aside></div>`
  drawQR(id)
  function paint(state) {
    if (!state) { stop(); return oops('This reception link doesn’t work any more.') }
    s = state; document.title = `${s.now ? `${s.now} · ` : ''}${s.name}`
    $('#title').textContent = s.name
    if (shown !== s.now) { $('#lamp').innerHTML = led(s.now); shown = s.now }
    stripe('.led')
    $('#note').innerHTML = s.paused ? '<p class="paused">On a break. Patients can see this.</p>' : ''
    const call = $('.call'); call.textContent = s.next.length ? `Call ${s.next[0]}` : s.now ? `Finish ${s.now}` : 'No one is waiting'; call.disabled = busy || (!s.next.length && !s.now)
    $('[data-do=skip]').disabled = busy || !s.now; $('[data-do=pause]').textContent = s.paused ? 'Back from break' : 'Take a break'
    $('#count').textContent = s.waiting ? `${s.waiting} waiting` : 'Nobody waiting'
    $('#next').innerHTML = s.next.slice(0, 24).map((n) => `<li>${n}</li>`).join('') + (s.next.length > 24 ? `<li>+${s.next.length - 24}</li>` : '')
    $('#missed').innerHTML = s.skipped.length ? `<p style="margin-top:16px">Didn’t come when called. Tap if they’re back:</p><ul class="roll skipped">${s.skipped.map((n) => `<li><button data-do="recall" data-n="${n}" aria-label="Put token ${n} back in the queue">${n}</button></li>`).join('')}</ul>` : ''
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
  let mine = store.get(`token:${id}`), last = null, fresh = false
  const called = (s) => s.mine?.status === 'called'
  function paint(s) {
    if (!s) { stop(); return oops('This queue isn’t open any more.') }
    const m = s.mine, wasCalled = last && called(last)
    if (mine && !m) { mine = null; store.set(`token:${id}`, null) } // reception started a new day
    if (called(s) && last && !wasCalled) chime()
    const keep = last && JSON.stringify([last.mine, last.now, last.paused, last.waiting]) === JSON.stringify([m, s.now, s.paused, s.waiting]) && !fresh && m?.status !== 'waiting'
    document.title = called(s) ? 'Your turn!' : m?.status === 'waiting' ? `${m.ahead} ahead · ${s.name}` : s.name
    const lampChanged = last && last.now !== s.now
    last = s
    if (keep) return
    const wait = waitText(waitMinutes({ ahead: m ? m.ahead : s.waiting, avgSecs: s.avg_secs, since: s.since }))
    let body
    if (!m) body = `<h2>${s.waiting ? `${s.waiting} waiting, ${wait}` : 'No one is waiting'}</h2><button class="main" data-do="take">Take a token</button><p class="foot">No app, no sign-up. We only keep your number.</p>`
    else if (m.status === 'waiting') body = ticket(m.number, `<p class="say">${m.ahead ? `${m.ahead} ahead of you` : 'You’re next'}</p><p>${s.paused ? 'On a short break. You keep your place.' : s.now || m.ahead ? wait : 'Waiting for reception to start'}</p>`) + `<p class="foot">Keep this page open. It rings when it’s your turn.</p><button class="plain" data-do="leave">Give up my place</button>`
    else if (m.status === 'called') body = ticket(m.number, '<p class="say">It’s your turn. Please go in.</p>', 'yours')
    else if (m.status === 'skipped') body = ticket(m.number, '<p class="say">We called you and missed you.</p><p>Tell reception you’re here and they’ll put you back in the queue.</p>')
    else body = `<h2>${m.status === 'done' ? 'All done. Take care!' : 'You’ve left the queue.'}</h2><button class="main" data-do="again">Take a new token</button>`
    app.innerHTML = `<div class="phone"><h2>${esc(s.name)}</h2>${led(s.now)}<div class="phone" aria-live="polite">${body}</div><p role="alert"></p></div>`
    if (lampChanged) $('.led').classList.add('blink')
    stripe('.led')
    fresh = false
  }
  const ticket = (n, text, cls = '') => `<div class="ticket-wrap ${fresh ? 'fresh' : ''}"><div class="ticket ${cls}"><p>Your token</p><p class="number">${n}</p><hr>${text}</div></div>`
  const newest = latest()
  const refresh = () => { const asked = mine?.secret; return newest(() => api.queueState(id, asked), (s) => { if (asked === mine?.secret) paint(s) }).catch((e) => { if (!last) oops(problem(e)) }) }
  app.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-do]'); if (!b || b.disabled) return
    b.disabled = true
    try {
      if (b.dataset.do === 'leave') { if (!confirm('Give up your place in the queue?')) { b.disabled = false; return } await api.leaveQueue(id, mine.secret) }
      else { audio ??= window.AudioContext ? new AudioContext() : undefined; audio?.resume(); mine = await api.takeToken(id); store.set(`token:${id}`, mine); fresh = true; navigator.wakeLock?.request('screen').catch(() => {}) }
      await refresh()
    } catch (err) { b.disabled = false; $('[role=alert]').textContent = problem(err) }
  })
  const stop = api.watch(id, refresh)
  refresh()
}

/* ---------- waiting-room screen ---------- */
function tv(id) {
  let now
  app.innerHTML = `<div class="tv"><div id="lamp"></div><div class="panel"><h2 id="title"></h2><img class="qr" alt="QR code to take a token"><p>Scan to take a token</p><p id="count"></p></div></div>`
  drawQR(id)
  const refresh = () => api.queueState(id).then((s) => {
    if (!s) { stop(); return oops('This queue isn’t open any more.') }
    $('#title').textContent = s.name; $('#count').textContent = s.paused ? 'On a short break' : `${s.waiting} waiting`
    if (now !== s.now) { $('#lamp').innerHTML = led(s.now); if (now !== undefined) $('.led').classList.add('blink'); now = s.now; stripe('.led', 0.8) }
  }).catch((e) => { if (now === undefined) oops(problem(e)) })
  const stop = api.watch(id, refresh)
  refresh()
}

/* ---------- try it: a throwaway queue with both screens side by side ---------- */
async function demo() {
  app.style.setProperty('--line', '40dvh')
  let q = store.get('demo')
  try {
    if (!q || !(await api.staffState(q.id, q.key))) {
      q = await api.createQueue('Sunrise Clinic'); store.set('demo', q)
      for (let i = 0; i < 3; i++) await api.takeToken(q.id)
      await api.staffAction(q.id, q.key, 'next')
    }
  } catch (e) { return oops(problem(e)) }
  app.innerHTML = `<div class="demo"><header><h2>Take a token on the phone, then call it from reception.</h2><a class="btn" href="/">Back</a></header>
    <figure><iframe title="Reception" src="/?desk=${q.id}#${q.key}"></iframe><figcaption>Reception</figcaption></figure>
    <figure class="handset"><iframe title="Patient’s phone" src="/?q=${q.id}" allow="autoplay"></iframe><figcaption>Patient’s phone</figcaption></figure></div>`
}

const clean = (v) => (/^[0-9A-F]{8}$/.test(v || '') ? v : null)
if (params.has('demo')) demo()
else if (clean(params.get('desk'))) desk(params.get('desk'))
else if (clean(params.get('q'))) phone(params.get('q'))
else if (clean(params.get('tv'))) tv(params.get('tv'))
else home()
