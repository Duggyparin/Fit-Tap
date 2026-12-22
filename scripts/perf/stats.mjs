// Small helpers shared by the performance scripts.
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export function stats(values) {
  const v = [...values].sort((a, b) => a - b)
  if (v.length === 0) return { n: 0 }
  const at = (p) => v[Math.min(v.length - 1, Math.ceil((p / 100) * v.length) - 1)]
  return { n: v.length, min: v[0], median: at(50), p95: at(95), max: v.at(-1) }
}

export function line(label, s, unit = 'ms') {
  if (!s.n) return `${label}: no data`
  const f = (x) => `${Math.round(x)} ${unit}`
  return `${label}: n=${s.n} min ${f(s.min)} / median ${f(s.median)} / p95 ${f(s.p95)} / max ${f(s.max)}`
}

// One POST like the firmware sends: JSON body, x-scanner-token header.
// Returns the time to the full reply and the parsed reply.
export async function post(url, token, body) {
  const t0 = performance.now()
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-scanner-token': token },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  const ms = performance.now() - t0
  let json = null
  try { json = JSON.parse(text) } catch { /* not JSON */ }
  return { ms, status: res.status, json }
}

// A GET is refused by the function at once (405), before any database work:
// its time is the network + function start-up only.
export async function ping(url) {
  const t0 = performance.now()
  const res = await fetch(url, { method: 'GET' })
  await res.text()
  return { ms: performance.now() - t0, status: res.status }
}
