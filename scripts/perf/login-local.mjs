// LOCAL copy only: makes a password login for the perf test owner and saves
// the session to a file, so a browser test can open the real website signed
// in (the website itself only offers Google sign-in).
//   FITTAP_LOCAL_ENV=<supabase status -o env file> node login-local.mjs <session-out.json>
import { randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const env = Object.fromEntries(
  readFileSync(process.env.FITTAP_LOCAL_ENV, 'utf8').split(/\r?\n/).filter(Boolean)
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }),
)
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(env.API_URL)) throw new Error('local only')
const email = 'perf-login@example.com'
const password = randomBytes(18).toString('base64url') // throwaway, never printed
const admin = { apikey: env.SERVICE_ROLE_KEY, authorization: `Bearer ${env.SERVICE_ROLE_KEY}`, 'content-type': 'application/json' }

let res = await fetch(`${env.API_URL}/auth/v1/admin/users`, {
  method: 'POST', headers: admin, body: JSON.stringify({ email, password, email_confirm: true }),
})
let user = await res.json()
if (!res.ok) {
  // Already made by an earlier run: set a new password.
  const list = await (await fetch(`${env.API_URL}/auth/v1/admin/users?per_page=1000`, { headers: admin })).json()
  user = list.users.find((u) => u.email === email)
  res = await fetch(`${env.API_URL}/auth/v1/admin/users/${user.id}`, { method: 'PUT', headers: admin, body: JSON.stringify({ password }) })
  if (!res.ok) throw new Error(`could not set password: ${res.status}`)
}
const session = await (await fetch(`${env.API_URL}/auth/v1/token?grant_type=password`, {
  method: 'POST', headers: { apikey: env.ANON_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ email, password }),
})).json()
if (!session.access_token) throw new Error('sign-in failed')
writeFileSync(process.argv[2], JSON.stringify(session))
console.log(`signed in ${email} as user ${user.id}`)
