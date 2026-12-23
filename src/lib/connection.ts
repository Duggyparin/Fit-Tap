// Development check: can the website reach Supabase with the values in
// .env.local?
//
// It asks for one row of `gym` while logged out. The database must refuse
// that (logged-out visitors have no table access), so a "permission denied"
// answer proves three things at once: the URL is right, the key was accepted,
// and the database is protecting its data. No data is read or changed.

import { LIVE, isSupabaseConfigured, loadSupabase } from './supabase'

export type ConnectionStatus =
  | 'checking'
  | 'not_configured' // a value is missing in .env.local: sample data only
  | 'sample' // VITE_USE_SAMPLE_DATA=true: the real project is not contacted
  | 'connected' // reached the database and the key was accepted
  | 'bad_key' // the server answered but rejected the key
  | 'unreachable' // no answer: wrong URL, no internet, or the project is paused
  | 'unexpected' // logged-out visitors could read data: should never happen

export async function checkConnection(): Promise<ConnectionStatus> {
  if (!isSupabaseConfigured) return 'not_configured'
  if (!LIVE) return 'sample'
  try {
    const supabase = await loadSupabase()
    const { error, status } = await supabase.from('gym').select('gym_id').limit(1)
    if (!error) return 'unexpected'
    if (error.code === '42501') return 'connected'
    if (status === 401 || status === 403 || /api key/i.test(error.message)) return 'bad_key'
    return 'unreachable'
  } catch {
    return 'unreachable'
  }
}

export const CONNECTION_TEXT: Record<ConnectionStatus, string> = {
  checking: 'Supabase: checking…',
  not_configured: 'Supabase: not set up (sample data)',
  sample: 'Sample data (VITE_USE_SAMPLE_DATA is on)',
  connected: 'Supabase: connected',
  bad_key: 'Supabase: key rejected, check .env.local',
  unreachable: 'Supabase: no answer (URL, internet, or project paused?)',
  unexpected: 'Supabase: WARNING, logged-out visitors can read data',
}
