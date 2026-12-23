import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'

// App version for error reports: package version + the Git commit Vercel
// builds (VERCEL_GIT_COMMIT_SHA), or "local" on this computer.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }
const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local'

// Perf fix 5: open the connection to Supabase early (before the code that
// needs it has loaded). Only the origin (https://<project-ref>.supabase.co)
// goes into the page; nothing is added when no Supabase URL is set.
function supabasePreconnect(url: string | undefined): Plugin {
  let origin = ''
  try {
    if (url) origin = new URL(url).origin
  } catch {
    origin = ''
  }
  return {
    name: 'supabase-preconnect',
    transformIndexHtml() {
      if (!origin) return []
      return [{ tag: 'link', attrs: { rel: 'preconnect', href: origin, crossorigin: '' }, injectTo: 'head' }]
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [react(), tailwindcss(), supabasePreconnect(env.VITE_SUPABASE_URL)],
    build: {
      rolldownOptions: {
        output: {
          // Fewer, bigger files: all icons in one file
          // instead of one tiny file per icon (perf fix 5).
          codeSplitting: {
            groups: [
              { name: 'icons', test: /node_modules[\\/]lucide-react[\\/]/ },
            ],
          },
        },
      },
    },
    define: {
      __APP_VERSION__: JSON.stringify(`${pkg.version}+${commit}`),
    },
  }
})
