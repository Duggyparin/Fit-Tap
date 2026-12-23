// LOCAL copy only: Realtime must respect Row Level Security. Signed in as the
// perf test owner, listen to ALL new check-ins (no gym filter), then add one
// check-in to the owner's gym and one to another gym. Only the first may
// arrive.
//   FITTAP_LOCAL_ENV=<env file> node realtime-rls-local.mjs <session.json> <other-gym-id>
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
const [sessionFile, otherGym] = process.argv.slice(2)
const env = Object.fromEntries(
  readFileSync(process.env.FITTAP_LOCAL_ENV, 'utf8').split(/\r?\n/).filter(Boolean)
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
)
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(env.API_URL)) throw new Error('local only')
const OWN = 'f0000000-0000-4000-8000-000000000001'
const session = JSON.parse(readFileSync(sessionFile, 'utf8'))
const owner = createClient(env.API_URL, env.ANON_KEY, { auth: { persistSession: false } })
await owner.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token })
owner.realtime.setAuth(session.access_token)
const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const got = []
await new Promise((resolve, reject) => {
  owner.channel('all-checkins')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'checkin' }, (p) => got.push(p.new.gym_id))
    .subscribe((status) => { if (status === 'SUBSCRIBED') resolve(); if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(new Error(status)) })
})
await new Promise((r) => setTimeout(r, 1000))
// A scanner for each gym (a temporary one for the other gym, removed below).
const ownScanner = (await admin.from('scanner').select('scanner_id').eq('gym_id', OWN).limit(1).single()).data.scanner_id
const temp = await admin.from('scanner').insert({ gym_id: otherGym, scanner_name: 'RLS test (temporary)', token_hash: (await import('node:crypto')).createHash('sha256').update('rls-test-' + Date.now()).digest('hex') }).select('scanner_id').single()
if (temp.error) throw temp.error
try {
for (const [gym, scanner] of [[OWN, ownScanner], [otherGym, temp.data.scanner_id]]) {
  const { error } = await admin.from('checkin').insert({ gym_id: gym, scanner_id: scanner, result: 'unknown', source: 'online', card_uid: 'RLSTEST01' })
  if (error) throw error
}
await new Promise((r) => setTimeout(r, 4000))
const own = got.filter((g) => g === OWN).length, other = got.filter((g) => g !== OWN).length
console.log(`${own === 1 ? 'PASS' : 'FAIL'}  own gym's new check-in arrived (${own})`)
console.log(`${other === 0 ? 'PASS' : 'FAIL'}  another gym's check-in did not arrive (${other})`)
} finally {
  await admin.from('checkin').delete().eq('card_uid', 'RLSTEST01')
  await admin.from('scanner').delete().eq('scanner_id', temp.data.scanner_id)
}
process.exit(0)
