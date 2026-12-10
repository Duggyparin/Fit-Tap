/// <reference types="vite/client" />

// Public settings read from .env.local (see src/lib/supabase.ts).
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_USE_SAMPLE_DATA?: string // 'true' = sample data even with the keys set
  readonly VITE_VAPID_PUBLIC_KEY?: string // public key for phone notifications (not secret)
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
