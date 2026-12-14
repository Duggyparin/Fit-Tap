import { ScanLine, TriangleAlert, Wifi } from 'lucide-react'
import { Link } from 'react-router'
import ButtonLink from '../components/ButtonLink'
import EmptyState from '../components/EmptyState'
import Icon from '../components/Icon'
import ErrorNote from '../components/ErrorNote'
import PageHeader from '../components/PageHeader'
import StatusBadge from '../components/StatusBadge'
import { setDefaultScanner, useIsOwner, useOpenScannerTickets, useScanners } from '../lib/data'
import { STATUS_LABEL } from '../lib/support'
import { formatAgo } from '../lib/format'
import { scannerStatusLook } from '../lib/status'
import { useNow } from '../lib/useNow'
import { useAction } from '../lib/useAction'
import { useOnline } from '../lib/useOnline'
import { signalWords } from '../lib/wifiSetup'

export default function ScannersPage() {
  // A fixed order, so rows do not jump when the default changes.
  const scanners = [...useScanners().data].sort((a, b) =>
    a.scanner.scanner_id.localeCompare(b.scanner.scanner_id),
  )
  const isOwner = useIsOwner()
  const online = useOnline()
  const now = useNow(30_000)
  const choose = useAction()
  const openTickets = useOpenScannerTickets()

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <PageHeader
        title="Scanners"
        subtitle="The default scanner is used when linking cards"
        action={
          <ButtonLink variant="secondary" icon={Wifi} to="/scanners/wifi-setup">
            Set up scanner Wi-Fi
          </ButtonLink>
        }
      />
      <ErrorNote message={choose.error} />
      {scanners.length === 0 && (
        <EmptyState
          icon={ScanLine}
          title="No scanner yet"
          text="FitTap sets up your scanner and it appears here once it is registered. Until then, check members in by hand from their profile."
        />
      )}
      <fieldset disabled={!isOwner || !online || choose.busy}>
        <legend className="sr-only">Default scanner</legend>
        <ul className="flex flex-col gap-3">
          {scanners.map(({ scanner, online: up }) => (
            <li key={scanner.scanner_id} className="rounded-xl border border-line bg-card">
              <div className="flex items-center justify-between gap-3 p-4">
                <p className="font-semibold">{scanner.scanner_name}</p>
                <StatusBadge {...scannerStatusLook(scanner.status, up)} />
              </div>
              <dl className="grid grid-cols-2 gap-3 px-4 pb-3 text-sm">
                <div>
                  <dt className="text-ink-muted">Last seen</dt>
                  <dd className="font-medium">
                    {scanner.last_seen_at ? formatAgo(scanner.last_seen_at, now) : 'Never'}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Firmware</dt>
                  <dd className="font-medium">{scanner.firmware_version ?? 'Unknown'}</dd>
                </div>
                {scanner.wifi_ssid && (
                  <div className="col-span-2">
                    <dt className="text-ink-muted">Wi-Fi</dt>
                    <dd className="font-medium">
                      {scanner.wifi_ssid}
                      {scanner.wifi_rssi != null && ` · ${signalWords(scanner.wifi_rssi)}`}
                    </dd>
                  </div>
                )}
              </dl>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2 text-sm">
                {openTickets.get(scanner.scanner_id) ? (
                  <Link
                    to={`/support/tickets/${openTickets.get(scanner.scanner_id)!.ticket_id}`}
                    className="min-h-11 content-center font-semibold text-primary underline"
                  >
                    Ticket #{openTickets.get(scanner.scanner_id)!.ticket_number} ·{' '}
                    {STATUS_LABEL[openTickets.get(scanner.scanner_id)!.status]}
                  </Link>
                ) : (
                  <span className="text-ink-muted">No open ticket</span>
                )}
                <Link
                  to={`/support/tickets/new?scanner=${scanner.scanner_id}`}
                  className="inline-flex min-h-11 items-center gap-2 font-semibold text-primary"
                >
                  <Icon icon={TriangleAlert} size={16} />
                  Report a problem
                </Link>
              </div>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 border-t border-line px-4 text-sm font-medium has-disabled:cursor-not-allowed">
                <input
                  type="radio"
                  name="default-scanner"
                  className="size-5 accent-primary"
                  checked={scanner.is_default}
                  disabled={scanner.status !== 'active'}
                  onChange={() => choose.run(() => setDefaultScanner(scanner.scanner_id))}
                />
                {scanner.is_default ? 'Default scanner' : 'Make default'}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
    </div>
  )
}
