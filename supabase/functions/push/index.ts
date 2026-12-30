// Sends the "it's your turn" alert to a phone, even with the page closed.
// GET: the public key a browser needs to sign up. POST {id}: send what is due for that queue (the database calls this).
// It is open to anyone on purpose: each alert is handed out once and only when reception has called that token.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const secret = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const db = createClient(Deno.env.get('SUPABASE_URL')!, secret, { auth: { persistSession: false } })
async function rpc(fn: string, args = {}) {
  const { data, error } = await db.rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data
}
async function config() { // the first run makes the key pair; nobody ever has to see or copy it
  const saved = await rpc('push_config')
  if (saved) return saved
  const k = webpush.generateVAPIDKeys()
  return rpc('push_setup', { p_url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/push`, p_public: k.publicKey, p_private: k.privateKey })
}

// same words as `turn` in src/i18n.js
const TURN: Record<string, [string, string]> = {
  en: ['Token', 'It’s your turn. Please go in.'],
  te: ['టోకెన్', 'మీ వంతు వచ్చింది. దయచేసి లోపలికి వెళ్లండి.'],
  hi: ['टोकन', 'आपकी बारी आ गई। कृपया अंदर जाएँ।'],
}
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey, content-type' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  try {
    const c = await config()
    if (req.method === 'GET') return Response.json({ key: c.public_key }, { headers: CORS })
    const { id } = await req.json().catch(() => ({}))
    if (!/^[0-9A-F]{8}$/.test(id ?? '')) return Response.json({ error: 'bad_id' }, { status: 400 })
    const due = await rpc('push_claim', { p_id: id })
    // shortcut: one try per alert, add a retry if phones are seen to miss them
    await Promise.all(due.map(async (d: { number: number; secret: string; lang: string; name: string; push: webpush.PushSubscription }) => {
      const [token, body] = TURN[d.lang] ?? TURN.en
      try {
        await webpush.sendNotification(d.push, JSON.stringify({ title: `${token} ${d.number} · ${d.name}`, body, url: `/?q=${id}` }), {
          TTL: 900, urgency: 'high', timeout: 10000,
          vapidDetails: { subject: 'https://next-please-delta.vercel.app', publicKey: c.public_key, privateKey: c.private_key },
        })
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        console.error('alert not sent', status ?? (e as Error).message)
        if (status === 404 || status === 410) await rpc('push_gone', { p_secret: d.secret })
      }
    }))
    return Response.json({ sent: due.length })
  } catch (e) {
    console.error(e)
    return Response.json({ error: 'failed' }, { status: 500, headers: CORS })
  }
})
