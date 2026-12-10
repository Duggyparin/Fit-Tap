// A save that failed: shown near the button that was used. Nothing when null.
export default function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-xl border border-danger bg-card p-4 text-sm font-semibold">
      {message}
    </p>
  )
}
