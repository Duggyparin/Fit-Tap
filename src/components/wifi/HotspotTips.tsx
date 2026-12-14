// What to set on a phone hotspot so a scanner can use it (#34-#36). The ESP32
// only sees 2.4 GHz networks and cannot join a WPA3-only network.
export default function HotspotTips({ open = false }: { open?: boolean }) {
  return (
    <details open={open} className="rounded-xl border border-line bg-page p-4 text-sm">
      <summary className="min-h-6 cursor-pointer font-semibold">
        Using a phone hotspot? Set it up like this first
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        <div>
          <p className="font-semibold">Android</p>
          <ul className="ml-5 list-disc">
            <li>
              Settings › Hotspot › <strong>AP band: 2.4 GHz</strong> (not 5 GHz).
            </li>
            <li>
              Security: <strong>WPA2</strong> (or WPA2/WPA3), not WPA3 only.
            </li>
            <li>
              Turn <strong>off</strong> “Turn off hotspot automatically”.
            </li>
          </ul>
        </div>
        <div>
          <p className="font-semibold">iPhone</p>
          <ul className="ml-5 list-disc">
            <li>
              Settings › Personal Hotspot › <strong>Maximize Compatibility: on</strong> (this
              makes it 2.4 GHz).
            </li>
            <li>
              <strong>Allow Others to Join: on</strong>. Keep the phone charging at the front desk.
            </li>
            <li>
              The hotspot’s name is the phone’s name, often with a curly apostrophe (“Juan’s
              iPhone”). Pick it from the list instead of typing it.
            </li>
          </ul>
        </div>
        <p className="text-ink-muted">
          The scanner reconnects by itself when the hotspot comes back. It only needs the name and
          password to stay the same.
        </p>
      </div>
    </details>
  )
}
