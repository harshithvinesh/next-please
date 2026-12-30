import QRCode from 'qrcode'
import { alertStatus, turnOnAlerts } from './alerts.js'
import * as api from './api.js'
import { esc, flaps, handset, patientView, place } from './art.js'
import { crowd } from './crowd.js'
import { LANGS, TEXT, pickLang } from './i18n.js'
import { rupees } from './upi.js'
import { announce, canSpeak, missing, voices } from './voice.js'

const app = document.querySelector('#app'), params = new URLSearchParams(location.search)
const $ = (s) => app.querySelector(s)
const store = { // private mode or blocked storage: the page still works, it just forgets
  get(k) { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch { /* see above */ } },
}
const PROBLEMS = { queue_full: 'This queue is full right now. Please ask at reception.', queue_not_found: 'This queue isn’t open any more.', too_busy: 'Too many queues were started in the last hour. Please try again later.', bad_name: 'Type a name of up to 40 letters.', bad_payment: 'Check the UPI ID (like clinic@okaxis) and the fee, in whole rupees up to 1,00,000.' }
const problem = (e) => PROBLEMS[e.code] || 'Couldn’t reach the queue. Check your internet and try again.'
function oops(text) { app.innerHTML = `<div class="oops"><h2>${esc(text)}</h2><p><a href="/">Go to the start</a></p></div>` }

// Replies can arrive out of order: only the newest question's answer may touch the screen.
function latest() { let n = 0; return (ask, use) => { const mine = ++n; return ask().then((v) => { if (mine === n) use(v) }) } }

const patientLink = (id) => `${location.origin}/?q=${id}`
async function drawQR(id) { const el = $('.qr'); if (el) el.src = await QRCode.toDataURL(patientLink(id), { width: 640, margin: 2, color: { dark: '#0b0b0d' } }) }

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
const everyTongue = (k) => Object.keys(LANGS).map((l) => `<span lang="${l}">${TEXT[l][k]}</span>`).join('')
function home() {
  const visit = (now, mine, waiting = 4) => ({ name: 'Sunrise Clinic', now, waiting, avg_secs: 480, since: 300, paused: false, mine })
  const waiting = (now, ahead) => visit(now, { number: 26, status: 'waiting', ahead })
  const card = (n, colour, l, title, line, more = '') => `<li lang="${l}" ${more}><span class="chip ${colour}">${n}</span><span><b>${title}</b><small>${line}</small></span></li>`
  // Scrolling acts out one visit. Each step: the phone's state and language, the explanation, and what sits on the other side.
  const STEPS = [
    { s: waiting(23, 2) },
    { s: visit(23, null, 3), title: 'Scan the code at the door', line: 'Your camera opens the queue. There’s no app to install.', side: '<li class="poster"><p>Scan to take a token</p><img alt="" id="door"></li>' },
    { s: waiting(23, 2), title: 'Take a token', line: 'One tap gets your number, how many are ahead and about how long.', side: card(26, '', 'en', TEXT.en.ahead(2), TEXT.en.mins(20)) },
    { s: waiting(23, 2), lang: 'te', title: 'Read it in your language', line: 'English, Telugu or Hindi. The phone remembers your choice.', side: card(26, '', 'te', TEXT.te.ahead(2), TEXT.te.mins(20)) + card(26, '', 'hi', TEXT.hi.ahead(2), TEXT.hi.mins(20)) },
    { s: waiting(24, 1), title: 'Go and have a chai', line: 'Your dot moves closer to the door each time someone is called.', side: card(24, 'dark', 'en', 'Now serving 24', 'Sunrise Clinic') + card(26, '', 'en', TEXT.en.ahead(1), TEXT.en.mins(10)) },
    { s: visit(26, { number: 26, status: 'called', ahead: 0 }), title: 'It’s your turn', line: 'The phone rings and turns green. Turn on alerts and it tells you even with the page closed.', side: card(26, 'green', 'te', 'మీ వంతు వచ్చింది', 'దయచేసి లోపలికి వెళ్లండి') + card(26, 'green', 'hi', 'आपकी बारी आ गई', 'कृपया अंदर जाएँ') },
  ]
  // around the phone before you scroll: side, top, lit or faded
  const CARDS = [
    ['left:24px', 12, 'on', 26, '', 'en', TEXT.en.ahead(2), TEXT.en.mins(20)], ['right:24px', 54, '', 26, '', 'te', TEXT.te.ahead(1), TEXT.te.mins(10)],
    ['left:0px', 118, '', 24, 'dark', 'en', 'Now serving 24', 'Sunrise Clinic'], ['right:4px', 160, '', 26, 'green', 'hi', 'आपकी बारी आ गई', 'कृपया अंदर जाएँ'],
    ['left:32px', 224, '', 26, 'green', 'en', 'It’s your turn', 'Please go in'], ['right:28px', 266, 'on', 26, '', 'hi', TEXT.hi.ahead(2), TEXT.hi.mins(20)],
  ]
  app.innerHTML = `<div class="tour"><canvas class="crowd" aria-hidden="true"></canvas>
    <nav class="nav"><span class="logo"><img src="/icon.svg" alt="">Next Please</span><a class="btn main" href="/?demo">Try the demo</a></nav>
    <section class="hero"><h1>Wait anywhere but the waiting room</h1>
      <p class="lead">A token queue for clinics. Patients scan a code, take a token and follow their turn from the tea stall, the car or home.</p></section>
    <section class="story" style="--steps:${STEPS.length}"><div class="pin"><div class="stage">
      <ul class="cards" data-step="0" aria-hidden="true">${CARDS.map(([x, y, on, n, colour, l, a, b]) => card(n, colour, l, a, b, `class="${on}" style="${x};top:${y}px"`)).join('')}</ul>
      <ol class="says">${STEPS.slice(1).map((x, i) => `<li data-step="${i + 1}"><h2 class="big">${x.title}</h2><p>${x.line}</p></li>`).join('')}</ol>
      <div class="held" role="img" aria-label="A patient’s phone showing token 26, how many people are ahead and the wait"><div inert>${handset('')}</div></div>
      <div class="sides" aria-hidden="true">${STEPS.slice(1).map((x, i) => `<ul data-step="${i + 1}">${x.side}</ul>`).join('')}</div></div></div></section></div>
    <section class="night"><div><h2 class="big">One tap at reception, every screen moves</h2><p class="lead">Go on, call the next patient.</p>
      <div class="grid"><div class="tile wide"><div><h2>Reception gets one big button</h2><p>Someone didn’t come? Skip them and bring them back later. Walk-ins get a token too.</p></div>
          <div class="counter"><h2>Sunrise Clinic</h2><div class="board"><p>Now serving</p><span data-now></span></div><button class="call" data-call></button></div></div>
        <div class="tile"><h2>Any TV becomes the token board</h2><p>Open one link on a screen with a browser. It can call out each token in Telugu, Hindi and English.</p><div class="wall"><div class="board"><div class="tri">${everyTongue('now')}</div><span data-now></span></div></div></div>
        <div class="tile"><h2>Each patient reads their own language</h2><p>One tap to switch, and the phone remembers.</p><ul class="speak">${Object.keys(LANGS).map((l) => `<li lang="${l}">${TEXT[l].ahead(2)}</li>`).join('')}</ul></div></div></div></section>
    <section class="begin"><div><div><h2 class="big">Start a queue for your clinic</h2>
        <form><label for="name">Clinic or shop name</label><div class="field"><input id="name" maxlength="40" required autocomplete="organization" placeholder="Sri Sai Clinic"><button class="main">Open the queue</button></div><p class="soft">Free, with no sign-up. It keeps token numbers, never patients’ names or phone numbers.</p><p role="alert"></p></form></div>
      <div class="poster"><p>Scan to take a token</p><img alt="" id="sample"><p lang="te">${TEXT.te.scan}</p><p lang="hi">${TEXT.hi.scan}</p></div></div></section>`
  QRCode.toDataURL(`${location.origin}/?demo`, { width: 464, margin: 0, color: { dark: '#0b0b0d' } }).then((u) => { $('#sample').src = $('#door').src = u })

  let step = -1
  function show(n) {
    const { s, lang = 'en' } = STEPS[n], old = STEPS[step]?.s
    $('.glass').innerHTML = patientView(s, { t: TEXT[lang], lang, from: 3, fresh: s.mine && old && !old.mine, prev: old && { now: old.now, pos: old.mine ? place(old.mine.status, old.mine.ahead, 3) : 0 } })
    app.querySelectorAll('[data-step]').forEach((el) => el.classList.toggle('on', Number(el.dataset.step) === n))
    step = n
  }
  const walk = crowd($('.crowd'), matchMedia('(prefers-reduced-motion: reduce)').matches, () => [...app.querySelectorAll('.hero > *, .cards.on li, .says .on > *')]), story = $('.story')
  function follow() {
    const r = story.getBoundingClientRect(), p = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)))
    const n = Math.min(STEPS.length - 1, Math.floor(p * STEPS.length + 0.6)) // the first explanation comes in early, the last one stays a little longer
    if (n !== step) show(n)
    walk(Math.min(1, p / 0.86), n === STEPS.length - 1)
  }
  addEventListener('scroll', follow, { passive: true }); addEventListener('resize', follow); follow()
  let now = 24
  const serve = (from) => { app.querySelectorAll('[data-now]').forEach((el) => { el.innerHTML = flaps(now, from) }); $('[data-call]').textContent = `Call ${now + 1}` }
  serve(now)
  app.addEventListener('click', (e) => {
    if (e.target.closest('[data-call]')) { now = now === 98 ? 1 : now + 1; serve(now - 1) }
  })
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
    <section><div id="note"></div><div class="board"><p>Now serving</p><span id="lamp"></span></div><button class="call" data-do="next"></button>
      <div class="row"><button data-do="skip">Didn’t come</button><button data-do="walkin">Add a walk-in</button><button data-do="pause"></button></div><p role="alert" class="row"></p></section>
    <aside><div class="panel"><h2 id="count"></h2><ul class="roll" id="next"></ul><div id="missed"></div></div>
      <div class="panel money"><h2>Payments</h2><div id="owed"></div>
        <form hidden><p class="soft">Patients pay straight to this UPI ID from their phone. Check that the money arrived, then mark their token paid here.</p>
          <label for="upi">Clinic’s UPI ID</label><input id="upi" maxlength="130" placeholder="clinic@okaxis" autocomplete="off" autocapitalize="none" spellcheck="false">
          <label for="fee">Fee in rupees (leave empty if it varies)</label><input id="fee" type="number" inputmode="numeric" min="1" max="100000" step="1">
          <p role="alert"></p><div class="row"><button class="main">Save</button><button type="button" data-do="closepay">Cancel</button></div></form></div>
      <div class="panel scan"><h2>${TEXT.en.scan}</h2><p><span lang="te">${TEXT.te.scan}</span><br><span lang="hi">${TEXT.hi.scan}</span></p><img class="qr" alt="QR code for patients"><p class="noprint"><button data-do="print">Print for the door</button> <a class="plain btn" href="/?q=${id}" target="_blank" rel="noopener">Open it</a></p></div>
      <p class="noprint"><button class="plain" data-do="reset">Start a new day</button></p></aside></div></div>`
  drawQR(id)
  function paint(state) {
    if (!state) { stop(); return oops('This reception link doesn’t work any more.') }
    s = state; document.title = `${s.now ? `${s.now} · ` : ''}${s.name}`
    $('#title').textContent = s.name
    if (shown !== s.now) { $('#lamp').innerHTML = flaps(s.now, shown); shown = s.now }
    $('#note').innerHTML = s.paused ? '<p class="paused">On a break. Patients can see this.</p>' : ''
    const call = $('.call'); call.textContent = s.next.length ? `Call ${s.next[0]}` : s.now ? `Finish ${s.now}` : 'No one is waiting'; call.disabled = busy || (!s.next.length && !s.now)
    $('[data-do=skip]').disabled = busy || !s.now; $('[data-do=pause]').textContent = s.paused ? 'Back from break' : 'Take a break'
    $('#count').textContent = s.waiting ? `${s.waiting} waiting` : 'Nobody waiting'
    $('#next').innerHTML = s.next.slice(0, 24).map((n) => `<li>${n}</li>`).join('') + (s.next.length > 24 ? `<li>+${s.next.length - 24}</li>` : '')
    $('#missed').innerHTML = s.skipped.length ? `<p class="missed">Didn’t come when called. Tap if they’re back:</p><ul class="roll skipped">${s.skipped.map((n) => `<li><button data-do="recall" data-n="${n}" aria-label="Put token ${n} back in the queue">${n}</button></li>`).join('')}</ul>` : ''
    money()
  }
  function money() {
    const roll = (list, act, label) => `<ul class="roll">${list.map((n) => `<li><button data-do="${act}" data-n="${n}" aria-label="${label(n)}">${n}</button></li>`).join('')}</ul>`
    $('#owed').innerHTML = !s.pay ? '<p class="soft">Let patients pay by UPI from their phone.</p><p><button data-do="editpay">Set up UPI</button></p>'
      : `<p class="soft">${s.pay.fee ? `${rupees(s.pay.fee)} to ` : 'To '}${esc(s.pay.upi)} <button class="plain" data-do="editpay">Change</button></p>
        ${s.unpaid.length ? `<p>Not paid yet. Tap when the money arrives:</p>${roll(s.unpaid, 'paid', (n) => `Mark token ${n} paid`)}` : ''}${s.paid.length ? `<p>Paid. Tap to undo:</p>${roll(s.paid, 'unpaid', (n) => `Mark token ${n} not paid`)}` : ''}`
  }
  const payForm = (open) => { $('.money form').hidden = !open; $('#owed').hidden = open; $('.money [role=alert]').textContent = ''; if (open) { $('#upi').value = s.pay?.upi || ''; $('#fee').value = s.pay?.fee || ''; $('#upi').focus() } }
  $('.money form').addEventListener('submit', async (e) => {
    e.preventDefault(); const b = $('.money form .main'); b.disabled = true
    try { await api.setPayment(id, key, $('#upi').value, Number($('#fee').value) || null); await refresh(); payForm(false) }
    catch (err) { $('.money [role=alert]').textContent = problem(err) }
    b.disabled = false
  })
  const newest = latest()
  const refresh = () => newest(() => api.staffState(id, key), paint).catch((e) => { if (!s) oops(problem(e)) })
  app.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-do]'); if (!b || busy || !s) return
    const act = b.dataset.do
    if (act === 'print') return print()
    if (act === 'editpay' || act === 'closepay') return payForm(act === 'editpay')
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
  // An iPhone keeps a home-screen page's storage apart from Safari's, so the token travels in the address (after the #, never sent to a server).
  const carried = location.hash.match(/^#(\d+)\.([0-9a-f-]{36})$/)
  let mine = store.get(`token:${id}`) || (carried && { number: Number(carried[1]), secret: carried[2] }), alerts = alertStatus(), last = null, drawn = '', prev, fresh = false, lang = pickLang(store.get('lang'), navigator.languages), t = TEXT[lang]
  const called = (s) => s.mine?.status === 'called'
  const trouble = (e) => (e.code === 'queue_full' ? t.full : e.code === 'queue_not_found' ? t.closed : t.offline)
  function paint(s) {
    if (!s) { stop(); return oops(t.closed) }
    const m = s.mine
    if (mine && !m) { mine = null; store.set(`token:${id}`, null) } // reception started a new day
    if (called(s) && last && !called(last)) chime()
    if (m && mine && m.ahead > (mine.from || 0)) store.set(`token:${id}`, mine = { ...mine, from: m.ahead }) // where you joined, so the path shows how far you've come
    last = s
    draw()
  }
  function draw() {
    const s = last, m = s.mine, from = mine?.from, at = { now: s.now, pos: place(m?.status, m ? m.ahead : 0, from) }
    document.documentElement.lang = lang
    document.title = `${called(s) ? `🔔 ${m.number}` : m?.status === 'waiting' ? `${m.number} (${m.ahead})` : ''} ${s.name}`.trim()
    document.querySelector('[name=theme-color]').content = called(s) ? '#2fd27a' : '#ffc933'
    const html = patientView(s, { t, lang, from, prev: at, alerts })
    if (html === drawn) return // nothing new to show: don't disturb a tap or a screen reader
    drawn = html; app.innerHTML = patientView(s, { t, lang, from, fresh, prev: prev || at, alerts }); fresh = false; prev = at
  }
  const newest = latest()
  const refresh = () => { const asked = mine?.secret; return newest(() => api.queueState(id, asked), (s) => { if (asked === mine?.secret) paint(s) }).catch((e) => { if (!last) oops(trouble(e)) }) }
  app.addEventListener('click', async (e) => {
    const pick = e.target.closest('[data-lang]')
    if (pick) { lang = pick.dataset.lang; t = TEXT[lang]; store.set('lang', lang); draw(); $(`[data-lang=${lang}]`).focus(); return }
    const b = e.target.closest('[data-do]'); if (!b || b.disabled) return
    if (b.dataset.do === 'leave' && !confirm(t.leaveSure)) return
    if (b.dataset.do === 'alert' && (alerts === 'iphone' || alerts === 'how')) { history.replaceState(null, '', `#${mine.number}.${mine.secret}`); alerts = 'how'; return draw() }
    b.disabled = true
    if (b.dataset.do === 'alert') {
      const ok = await turnOnAlerts(id, mine.secret, lang).catch((e) => { console.error(e); return null })
      alerts = alertStatus()
      if (ok) await refresh()
      else { drawn = ''; draw(); if (ok === null) $('[role=alert]').textContent = t.alertFailed }
      return
    }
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
  app.innerHTML = `<div class="tv"><div class="board"><div class="tri">${everyTongue('now')}</div><span id="lamp"></span></div><div class="panel"><h2 id="title"></h2><img class="qr" alt="QR code to take a token">${Object.keys(LANGS).map((l) => `<p lang="${l}">${TEXT[l].scan}</p>`).join('')}<p class="paused tri" id="rest" hidden>${everyTongue('break')}</p>${canSpeak ? '<button class="voice">Turn on the voice</button><p id="heard" role="status"></p>' : ''}</div></div>`
  drawQR(id)
  let speaking = false // browsers stay silent until someone taps the page
  $('.voice')?.addEventListener('click', async () => {
    const gone = missing(await voices())
    speaking = gone.length < Object.keys(LANGS).length; $('.voice').hidden = speaking
    $('#heard').textContent = gone.length ? `This device has no voice for ${gone.join(', ')}.` : 'The voice is on.'
    if (now) announce(now)
    if (speaking) setTimeout(() => { $('#heard').textContent = '' }, 10000)
  })
  const refresh = () => api.queueState(id).then((s) => {
    if (!s) { stop(); return oops(TEXT.en.closed) }
    $('#title').textContent = s.name; $('#rest').hidden = !s.paused
    if (now !== s.now) { $('#lamp').innerHTML = flaps(s.now, now); now = s.now; if (speaking && now) announce(now) }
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
    <figure><div class="window"><iframe title="Reception" src="/?desk=${q.id}#${q.key}"></iframe></div><figcaption>Reception</figcaption></figure>
    <figure class="phone-side">${handset(`<iframe title="Patient’s phone" src="/?q=${q.id}" allow="autoplay"></iframe>`)}<figcaption>Patient’s phone</figcaption></figure></div></div>`
}

const clean = (v) => (/^[0-9A-F]{8}$/.test(v || '') ? v : null)
if (params.has('demo')) demo()
else if (clean(params.get('desk'))) desk(params.get('desk'))
else if (clean(params.get('q'))) phone(params.get('q'))
else if (clean(params.get('tv'))) tv(params.get('tv'))
else home()
