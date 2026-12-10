import { useEffect, useState } from 'react'
import { CONNECTION_TEXT, checkConnection, type ConnectionStatus } from '../lib/connection'

// Development only: shows whether the website can reach Supabase.
export default function SupabaseStatus() {
  const [status, setStatus] = useState<ConnectionStatus>('checking')

  useEffect(() => {
    let active = true
    checkConnection().then((result) => {
      if (active) setStatus(result)
    })
    return () => {
      active = false
    }
  }, [])

  const good = status === 'connected'
  const neutral = status === 'checking' || status === 'not_configured' || status === 'sample'
  return (
    <span
      role="status"
      className={`rounded-full border px-2 py-0.5 font-semibold ${
        good
          ? 'border-success text-success'
          : neutral
            ? 'border-line text-ink-muted'
            : 'border-danger text-danger'
      }`}
    >
      {CONNECTION_TEXT[status]}
    </span>
  )
}
