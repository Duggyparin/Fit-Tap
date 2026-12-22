// The website's connection to Supabase.
//
// It uses only the two public values from .env.local:
//   VITE_SUPABASE_URL       the project URL
//   VITE_SUPABASE_ANON_KEY  the publishable (anon) key
// Both are safe in the browser: Row Level Security decides what each signed-in
// user may read, and every write goes through a database function. The
// service-role key must NEVER be put in .env.local or anywhere in the website.
//
// LIVE (real database) when both values are set. Sample data from src/mock
// when either is missing, or when VITE_USE_SAMPLE_DATA=true (handy for
// trying screens without touching the real project).

import type { SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

export const isSupabaseConfigured = Boolean(url && anonKey)

export const LIVE = isSupabaseConfigured && import.meta.env.VITE_USE_SAMPLE_DATA !== 'true'

// The Supabase library is its own file (about 28 KB compressed). It is
// downloaded only when needed (performance fix 5): at start-up when there is a
// saved login or we come back from Google, else when "Continue with Google"
// is tapped. The sign-in page itself does not wait for it.
let client: SupabaseClient | null = null
let loading: Promise<SupabaseClient> | null = null

export function loadSupabase(): Promise<SupabaseClient> {
  if (!url || !anonKey) return Promise.reject(new Error('Supabase is not configured'))
  loading ??= import('@supabase/supabase-js').then(({ createClient }) => {
    client = createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
    return client
  })
  return loading
}

// For code that only runs in LIVE mode, after loadSupabase().
export function db(): SupabaseClient {
  if (!client) throw new Error('Supabase is not loaded yet')
  return client
}

// A saved login on this device (Supabase keeps it as sb-<project>-auth-token),
// or the address Google sends the person back to.
export function hasSavedLogin(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      if (/^sb-.+-auth-token$/.test(localStorage.key(i) ?? '')) return true
    }
  } catch {
    return true // storage blocked: let Supabase decide
  }
  return /[?&#](code|access_token|error)=/.test(window.location.search + window.location.hash)
}
