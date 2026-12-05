import { Link, useRouterState } from '@tanstack/react-router'
import { scanProgressText } from './SavedTab'
import { useScan } from './scan'

/**
 * A big library takes a while to read. Once the user has left Find, this pill in the top bar
 * keeps the progress in view and leads back to the list. Quiet background resyncs don't show it.
 */
export function ScanPill({ className }: { className: string }) {
  const path = useRouterState({ select: (r) => r.location.pathname })
  const { status, foreground, progress } = useScan()
  if (status !== 'scanning' || !foreground || path === '/find') return null
  const waiting = !!progress?.waitingUntil && progress.waitingUntil > Date.now()
  return (
    <Link
      to="/find"
      search={{ tab: 'saved' }}
      className={className}
      aria-live="polite"
      title="Reading your Spotify library"
      data-scan-pill=""
    >
      {waiting ? 'Waiting for Spotify…' : `Reading ${scanProgressText(progress)}`}
    </Link>
  )
}
