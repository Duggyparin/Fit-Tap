import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'

// App version for error reports: package version + the Git commit Vercel
// builds (VERCEL_GIT_COMMIT_SHA), or "local" on this computer.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }
const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(`${pkg.version}+${commit}`),
  },
})
