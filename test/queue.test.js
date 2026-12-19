import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as api from '../src/api.js'
import { LANGS, TEXT, pickLang } from '../src/i18n.js'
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

  await new Promise((r) => setTimeout(r, 1500))
  assert.ok(pings > before, 'screens are told about changes')
  s = await api.staffAction(q.id, q.key, 'reset')
  assert.equal(s.now, null); assert.deepEqual(s.next, [])
  assert.equal((await api.takeToken(q.id)).number, 1)
  await stop()
})
