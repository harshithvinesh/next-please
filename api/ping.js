// Runs once a day (vercel.json): the free database sleeps after a week without visitors.
export default async function handler(req, res) {
  const r = await fetch('https://mzqeotvvwxspyxrohmvd.supabase.co/rest/v1/rpc/queue_state', {
    method: 'POST', headers: { apikey: 'sb_publishable_Es0T7Hfr82FVmXD-NxcNJQ_sghZPjiS', 'content-type': 'application/json' }, body: '{"p_id":"00000000"}',
  })
  res.status(r.ok ? 200 : 502).json({ ok: r.ok })
}
