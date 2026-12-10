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

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : null

export const isSupabaseConfigured = supabase !== null

export const LIVE = isSupabaseConfigured && import.meta.env.VITE_USE_SAMPLE_DATA !== 'true'

// For code that only runs in LIVE mode.
export function db(): SupabaseClient {
  if (!supabase) throw new Error('Supabase is not configured')
  return supabase
}
