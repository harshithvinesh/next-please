import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as api from '../src/api.js'
import { LANGS, TEXT, pickLang } from '../src/i18n.js'
import { rupees, upiLink } from '../src/upi.js'
import { voiceFor } from '../src/voice.js'
import { waitMinutes, waitText } from '../src/wait.js'

test('wait estimate', () => {
  assert.equal(waitMinutes({ ahead: 2, avgSecs: 480, since: 120 }), 22)
  assert.equal(waitMinutes({ ahead: 0, avgSecs: 480, since: 900 }), 0)
  assert.equal(waitMinutes({ ahead: 1, avgSecs: 480, since: null }), 8)
  assert.equal(waitText(1, TEXT.en), 'Any moment now')
  assert.equal(waitText(22, TEXT.en), 'About 20 min')
  assert.equal(waitText(59, TEXT.en), 'About 1 hr')
  assert.equal(waitText(119, TEXT.en), 'About 2 hr')
  assert.equal(waitText(75, TEXT.hi), 'लगभग 1 घंटा 20 मिनट')
})

test('languages', () => {
  const keys = Object.keys(TEXT.en).sort()
  for (const l of Object.keys(LANGS)) {
    assert.deepEqual(Object.keys(TEXT[l]).sort(), keys, `${l} has every phrase`)
    for (const k of keys) assert.equal(typeof TEXT[l][k], typeof TEXT.en[k], `${l}.${k}`)
  }
  assert.equal(pickLang(null, ['te-IN', 'en']), 'te')
  assert.equal(pickLang('hi', ['te']), 'hi')
  assert.equal(pickLang('xx', ['fr']), 'en')
})

test('UPI link', () => {
  assert.equal(upiLink({ upi: 'a.clinic@okaxis', fee: 500 }, 'Sai & Sons', 26), 'upi://pay?pa=a.clinic@okaxis&pn=Sai%20%26%20Sons&am=500.00&cu=INR&tn=Token%2026')
  assert.ok(!upiLink({ upi: 'a.clinic@okaxis', fee: null }, 'Sai', 1).includes('am='))
  assert.equal(rupees(100000), '₹1,00,000')
})

test('voices', () => {
  const list = [{ lang: 'en-US' }, { lang: 'en_IN' }, { lang: 'hi-IN' }, { lang: 'ten-XX' }]
  assert.equal(voiceFor('en', list).lang, 'en_IN', 'an Indian voice first')
  assert.equal(voiceFor('hi', list).lang, 'hi-IN')
  assert.equal(voiceFor('te', list), undefined, 'no Telugu voice: stay silent')
})

// Runs against the real database with a throwaway queue.
test('a full queue, live', async () => {
  const q = await api.createQueue('  Test Clinic  ')
  let pings = 0
  const stop = api.watch(q.id, () => { pings++ }, 1e6)
  await new Promise((r) => setTimeout(r, 2500))
  const before = pings

  const tokens = await Promise.all([1, 2, 3, 4].map(() => api.takeToken(q.id)))
  assert.deepEqual(tokens.map((t) => t.number).sort(), [1, 2, 3, 4], 'taken at once, still unique')
  const by = (n) => tokens.find((t) => t.number === n).secret

  let s = await api.staffAction(q.id, q.key, 'next')
  assert.equal(s.now, 1); assert.deepEqual(s.next, [2, 3, 4]); assert.equal(s.name, 'Test Clinic')

  // double tap: both saw token 1, only one person is called
  await Promise.all([0, 1].map(() => api.staffAction(q.id, q.key, 'next', { current: 1 })))
  s = await api.staffState(q.id, q.key)
  assert.equal(s.now, 2); assert.deepEqual(s.next, [3, 4])

  s = await api.staffAction(q.id, q.key, 'skip', { current: 2 })
  assert.equal(s.now, 3); assert.deepEqual(s.skipped, [2])
  assert.equal((await api.queueState(q.id, by(2))).mine.status, 'skipped')
  s = await api.staffAction(q.id, q.key, 'recall', { number: 2 })
  assert.deepEqual(s.next, [2, 4])
  assert.equal((await api.queueState(q.id, by(4))).mine.ahead, 1)

  await api.leaveQueue(q.id, by(2))
  assert.equal((await api.queueState(q.id, by(4))).mine.ahead, 0)

  // what a stranger can and can't do
  const open = await api.queueState(q.id)
  assert.equal(open.mine, null); assert.ok(!('next' in open))
  assert.equal(await api.staffState(q.id, 'wrong'), null)
  await assert.rejects(api.staffAction(q.id, 'wrong', 'next', { current: 3 }), /queue_not_found/)
  await assert.rejects(api.staffAction(q.id, q.key, 'explode'), /bad_action/)
  await assert.rejects(api.createQueue('   '), /bad_name/)
  for (const t of ['queues', 'tokens']) assert.ok((await api.rawTable(t)).error, `${t} must be closed`)

  // payments
  assert.equal(open.pay, null)
  s = await api.setPayment(q.id, q.key, ' clinic@okaxis ', 500)
  assert.deepEqual(s.pay, { upi: 'clinic@okaxis', fee: 500 }); assert.deepEqual(s.unpaid, [1, 3, 4], 'not the one who left'); assert.deepEqual(s.paid, [])
  s = await api.staffAction(q.id, q.key, 'paid', { number: 3 })
  assert.deepEqual(s.unpaid, [1, 4]); assert.deepEqual(s.paid, [3])
  assert.equal((await api.queueState(q.id, by(3))).mine.paid, true)
  s = await api.staffAction(q.id, q.key, 'unpaid', { number: 3 }); assert.deepEqual(s.paid, [])
  for (const [upi, fee] of [['not a upi id', 500], ['clinic@okaxis&am=1', 500], ['clinic@okaxis', 0], ['clinic@okaxis', 100001]]) await assert.rejects(api.setPayment(q.id, q.key, upi, fee), /bad_payment/)
  await assert.rejects(api.setPayment(q.id, 'wrong', 'thief@okaxis', 500), /queue_not_found/)
  s = await api.setPayment(q.id, q.key, '', 500); assert.equal(s.pay, null)

  // alerts
  const push = (endpoint) => ({ endpoint, keys: { p256dh: 'x', auth: 'y' } })
  for (const bad of ['https://example.com/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.example.com/x', 'https://x@example.com/fcm.googleapis.com/']) await assert.rejects(api.saveAlert(q.id, by(4), push(bad), 'te'), /bad_alert/, bad)
  await assert.rejects(api.saveAlert(q.id, by(1), push('https://fcm.googleapis.com/x'), 'te'), /bad_alert/, 'visit is over')
  await api.saveAlert(q.id, by(4), push('https://fcm.googleapis.com/x'), 'te')
  assert.equal((await api.queueState(q.id, by(4))).mine.alert, true)
  await api.leaveQueue(q.id, by(4))
  assert.equal((await api.queueState(q.id, by(4))).mine.alert, false, 'deleted when they leave')
  for (const [fn, args] of [['push_config', {}], ['push_claim', { p_id: q.id }], ['push_gone', { p_secret: by(4) }], ['push_setup', { p_url: 'x', p_public: 'x', p_private: 'x' }]]) await assert.rejects(api.rawCall(fn, args), /permission denied/, fn)

  await new Promise((r) => setTimeout(r, 1500))
  assert.ok(pings > before, 'screens are told about changes')
  s = await api.staffAction(q.id, q.key, 'reset')
  assert.equal(s.now, null); assert.deepEqual(s.next, [])
  assert.equal((await api.takeToken(q.id)).number, 1)
  await stop()
})
