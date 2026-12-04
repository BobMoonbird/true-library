import { useSearch } from '@tanstack/react-router'

/** Find (UX spec §9): Search Spotify and Saved on Spotify. Built in step 10 (and the import UI of step 6). */
export function FindScreen() {
  const { tab } = useSearch({ from: '/find' })
  return (
    <div className="page">
      <h2>Find albums</h2>
      <p className="lede">
        Search Spotify or bring in what you already saved. New arrivals land on the table until you give them
        a place.
      </p>
      <p className="muted">{tab === 'saved' ? 'Saved on Spotify' : 'Search Spotify'} arrives in step 10.</p>
    </div>
  )
}
