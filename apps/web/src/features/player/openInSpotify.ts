import { spotifyAppLink, spotifyWebUrl } from '@tl/spotify'

/** Same breakpoint as the rest of the app: narrower than this is a phone. */
const isPhone = () => window.matchMedia('(max-width: 899px)').matches

/** Reused tab on desktop, so playing record after record doesn't pile up open.spotify.com tabs. */
const TAB = 'tl-spotify'

/**
 * Hand a record to Spotify (ADR-003): True Library plays no audio of its own. Phones switch to the
 * Spotify app by its URI; if the app doesn't take over within 2 s (not installed), the web page
 * opens instead. Desktop opens the album or playlist on open.spotify.com, which the Spotify
 * desktop app picks up when it is installed.
 *
 * Call it straight from a click or drop, before any await: browsers only allow new tabs then.
 * Returns false when the browser blocked the new tab. Without a uri, it just opens Spotify.
 */
export function openInSpotify(uri: string | null | undefined): boolean {
  // Lets tests (and ?debug) see where Play went without leaving the page.
  window.dispatchEvent(new CustomEvent('tl:open-spotify', { detail: uri }))
  if (isPhone()) {
    const left = () => document.visibilityState === 'hidden'
    followLink(uri ? spotifyAppLink(uri) : 'spotify:')
    setTimeout(() => {
      if (!left()) openTab(spotifyWebUrl(uri ?? ''))
    }, 2000)
    return true
  }
  return openTab(spotifyWebUrl(uri ?? ''))
}

function openTab(url: string): boolean {
  const tab = window.open(url, TAB)
  if (!tab) return false
  try {
    tab.opener = null
  } catch {
    // Cross-origin already: nothing to cut.
  }
  return true
}

/** Follow an app link the way a tapped link would (iOS and Android hand it to the Spotify app). */
function followLink(href: string) {
  const a = document.createElement('a')
  a.href = href
  a.rel = 'noreferrer'
  a.style.display = 'none'
  document.body.append(a)
  try {
    a.click()
  } catch {
    // Some browsers throw on unknown schemes; the web fallback covers them.
  } finally {
    a.remove()
  }
}
