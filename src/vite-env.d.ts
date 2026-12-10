/// <reference types="vite/client" />

// Public settings read from .env.local (see src/lib/supabase.ts).
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  readonly VITE_USE_SAMPLE_DATA?: string // 'true' = sample data even with the keys set
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
