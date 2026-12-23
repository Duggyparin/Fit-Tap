/// <reference types="vite/client" />

// Public settings read from .env.local (see src/lib/supabase.ts).
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_USE_SAMPLE_DATA?: string // 'true' = sample data even with the keys set
  readonly VITE_VAPID_PUBLIC_KEY?: string // public key for phone notifications (not secret)
  readonly VITE_SENTRY_DSN?: string // error alerts (src/lib/monitoring.ts); unset = off
}

// Set in vite.config.ts: package version + Git commit, e.g. "0.0.0+8b74b2e".
declare const __APP_VERSION__: string

interface ImportMeta {
  readonly env: ImportMetaEnv
}
