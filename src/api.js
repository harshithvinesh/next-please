import { createClient } from '@supabase/supabase-js'

// The publishable key is meant to be public: the tables are closed, only the checked functions answer to it.
const db = createClient('https://mzqeotvvwxspyxrohmvd.supabase.co', 'sb_publishable_Es0T7Hfr82FVmXD-NxcNJQ_sghZPjiS', { auth: { persistSession: false } })

async function call(fn, args) {
  const { data, error } = await db.rpc(fn, args)
  if (error) throw Object.assign(new Error(error.message), { code: error.message })
  return data
}

export const createQueue = (name) => call('create_queue', { p_name: name })
export const takeToken = (id) => call('take_token', { p_id: id })
export const leaveQueue = (id, secret) => call('leave_queue', { p_id: id, p_secret: secret })
export const queueState = (id, secret = null) => call('queue_state', { p_id: id, p_secret: secret })
export const staffState = (id, key) => call('staff_state', { p_id: id, p_key: key })
export const staffAction = (id, key, action, { number = null, current = null } = {}) =>
  call('staff_action', { p_id: id, p_key: key, p_action: action, p_number: number, p_current: current })

// The message says only "something changed"; the screen then asks for the state it is allowed to see.
// Polling covers a dropped connection or a phone that has just woken up.
export function watch(id, refresh, every = 20000) {
  const channel = db.channel(`queue:${id}`).on('broadcast', { event: 'changed' }, refresh).subscribe((s) => { if (s === 'SUBSCRIBED') refresh() })
  const timer = setInterval(refresh, every)
  const wake = () => { if (document.visibilityState === 'visible') refresh() }
  globalThis.document?.addEventListener('visibilitychange', wake)
  return () => { clearInterval(timer); globalThis.document?.removeEventListener('visibilitychange', wake); return db.removeChannel(channel) }
}
// used by the test to prove the tables are closed
export const rawTable = (name) => db.from(name).select('*')
