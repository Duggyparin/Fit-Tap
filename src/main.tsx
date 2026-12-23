import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App.tsx'
import ErrorScreen from './components/ErrorScreen'
import { startLive } from './lib/live'
import { startMonitoring } from './lib/monitoring'

// Error alerts (only when VITE_SENTRY_DSN is set; loads as its own file).
startMonitoring()

// LIVE mode: check the saved login and load the data (no effect on sample data).
startLive()

// After a new version is deployed, a page left open may ask for screen files
// that no longer exist. Reload once to get the new version (not in a loop:
// at most once a minute).
window.addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(sessionStorage.getItem('fittap-reloaded-at') ?? 0)
    if (Date.now() - last < 60_000) return
    sessionStorage.setItem('fittap-reloaded-at', String(Date.now()))
  } catch {
    // No session storage (private mode): still reload once.
  }
  event.preventDefault()
  window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ErrorScreen>
        <App />
      </ErrorScreen>
    </BrowserRouter>
  </StrictMode>,
)
