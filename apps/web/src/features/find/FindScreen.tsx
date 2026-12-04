import { useNavigate, useSearch } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { create } from 'zustand'
import { db } from '../../data/db-instance'
import { Icon } from '../../ui/Icon'
import s from './Find.module.css'
import { classify } from './library'
import { SavedTab } from './SavedTab'
import { SearchTab } from './SearchTab'
import { useScan } from './scan'
import { useFindSource } from './source'

/** The Find query survives switching tabs and screens for the session. */
export const useFindQuery = create<{ q: string; set(q: string): void }>((set) => ({
  q: '',
  set: (q) => set({ q }),
}))

/**
 * Find (UX spec §9): Search Spotify, and Saved on Spotify (the import). Searching your own
 * library is "Find in my room" in the Room header (§3).
 */
export function FindScreen() {
  const { tab } = useSearch({ from: '/find' })
  const navigate = useNavigate()
  const { q, set } = useFindQuery()
  const source = useFindSource()
  const newCount = useNewCount()

  const go = (next: 'search' | 'saved') => navigate({ to: '/find', search: { tab: next }, replace: true })

  return (
    <div className="page">
      <h2>Find albums</h2>
      <p className="lede">
        Search Spotify or bring in what you already saved. New arrivals land on the table until you give them
        a place.
      </p>
      <label className={s.search}>
        <Icon name="find" size={20} />
        <input
          type="search"
          placeholder="Albums, artists, playlists"
          value={q}
          onChange={(e) => {
            set(e.target.value)
            if (tab !== 'search') go('search')
          }}
          autoComplete="off"
          enterKeyHint="search"
          aria-label="Search Spotify"
        />
      </label>
      <div className="chips" role="tablist" aria-label="Find">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'search'}
          className={`chip${tab === 'search' ? ' on' : ''}`}
          onClick={() => go('search')}
        >
          Search Spotify
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'saved'}
          className={`chip${tab === 'saved' ? ' on' : ''}`}
          onClick={() => go('saved')}
        >
          Saved on Spotify {newCount !== null && <span className={s.chipCount}>{newCount}</span>}
        </button>
      </div>
      {tab === 'search' ? <SearchTab q={q} source={source} /> : <SavedTab source={source} />}
    </div>
  )
}

/** How many saved items are not in the room yet, once a scan has run. */
function useNewCount(): number | null {
  const scan = useScan((x) => x.scan)
  const records = useLiveQuery(() => db.records.toArray(), [])
  return useMemo(() => {
    if (!scan || !records) return null
    const { albums, mixtapes } = classify(scan, new Map(records.map((r) => [r.id, r])), Date.now())
    return [...albums, ...mixtapes].filter((i) => i.state === 'new').length
  }, [scan, records])
}
