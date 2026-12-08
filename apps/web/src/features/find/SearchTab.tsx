import type { LibraryRecord } from '@tl/core'
import type { Album, Playlist } from '@tl/spotify'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { db } from '../../data/db-instance'
import { removeFromLibrary } from '../../data/remove'
import { useUi } from '../../state/ui'
import { toast } from '../../ui/toast'
import { Cover } from '../records/Cover'
import s from './Find.module.css'
import { addToTable, fromSearch, takeBack, writeContext } from './library'
import { SignInCard } from './SavedTab'
import type { FindSource } from './source'

type Hit = Album | Playlist

const DEBOUNCE_MS = 300

/** Search Spotify (UX spec §9). Results can only be added to the table, never played from here. */
export function SearchTab({ q, source }: { q: string; source: FindSource | null | undefined }) {
  const records = useLiveQuery(() => db.records.toArray(), [])
  const shelves = useLiveQuery(() => db.shelves.toArray(), [])
  const byId = useMemo(() => new Map((records ?? []).map((r) => [r.id, r])), [records])
  const shelfName = useMemo(() => new Map((shelves ?? []).map((x) => [x.id, x.name])), [shelves])

  const query = q.trim()
  const results = useSearchResults(source, query)
  const suggestions = useSuggestions(source, query ? null : records)

  if (source === undefined) return null
  if (source === null)
    return (
      <SignInCard title="Search Spotify" text="Sign in with Spotify to search for albums and playlists." />
    )

  const card = (hit: Hit) => (
    <ResultCard key={hit.uri} hit={hit} record={byId.get(hit.uri)} shelfName={shelfName} source={source} />
  )

  if (!query) {
    if (!suggestions?.length) return null
    return (
      <>
        <div className={s.sec}>New from artists on your shelves</div>
        <div className={s.results}>{suggestions.map(card)}</div>
      </>
    )
  }
  if (results.error) return <p className="muted">Spotify search failed: {results.error}</p>
  if (!results.hits) return <p className="muted">Searching…</p>
  if (!results.hits.length) return <p className="muted">Nothing on Spotify for “{query}”.</p>
  return (
    <>
      <div className={s.sec}>
        {results.hits.length}
        {results.more ? '+' : ''} result{results.hits.length > 1 ? 's' : ''} on Spotify
      </div>
      <div className={s.results}>{results.hits.map(card)}</div>
      {results.more && (
        <div className={s.more}>
          <button type="button" className="btn" onClick={results.loadMore} disabled={results.loading}>
            {results.loading ? 'Loading…' : 'More results'}
          </button>
        </div>
      )}
    </>
  )
}

function ResultCard({
  hit,
  record,
  shelfName,
  source,
}: {
  hit: Hit
  record: LibraryRecord | undefined
  shelfName: Map<string, string>
  source: FindSource
}) {
  const openSheet = useUi((u) => u.openSheet)
  const [busy, setBusy] = useState(false)
  const album = 'album_type' in hit
  const title = hit.name || 'Untitled'
  const sub = album
    ? `${hit.artists.map((a) => a.name).join(', ')} · ${hit.release_date?.slice(0, 4) ?? ''}`
    : `mixtape · ${hit.owner.display_name ?? hit.owner.id}`
  const cover = { title, cover_url: hit.images?.[0]?.url ?? null, kind: album ? 'album' : 'mixtape' } as const

  return (
    <div className={s.res} data-result={hit.uri}>
      <Cover record={cover} />
      <div className={s.t}>{title}</div>
      <div className={s.a}>{sub}</div>
      <div className={s.act}>
        {record && record.status !== 'removed' ? (
          <button
            type="button"
            className={s.inLib}
            onClick={() => openSheet({ kind: 'record', recordId: record.id })}
          >
            <i data-table={record.shelf_id ? undefined : ''} />
            {record.shelf_id ? (shelfName.get(record.shelf_id) ?? 'On a shelf') : 'New in collection'}
          </button>
        ) : (
          <button
            type="button"
            className={`btn sm${record ? '' : ' primary'}`}
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await addHit(hit, source)
              } finally {
                setBusy(false)
              }
            }}
          >
            {record ? 'Restore' : '+ Add to collection'}
          </button>
        )}
      </div>
    </div>
  )
}

/**
 * Add one result to the table, then save it in Spotify too (Boris, 2026-12-04), so the next sync
 * sees it as saved. The local write comes first: the table updates even if Spotify is slow.
 */
export async function addHit(hit: Hit, source: FindSource): Promise<void> {
  const ctx = await writeContext(db)
  const { record, how } = await addToTable(db, fromSearch(hit, ctx.now), ctx)
  useUi.getState().openDock('table')
  if (how === 'already') return
  toast(
    how === 'restored'
      ? `${record.title} is back in New in collection`
      : `${record.title} is in New in collection`,
    async () => {
      const undo = await writeContext(db)
      if (how === 'restored') await removeFromLibrary(db, record.id, undo)
      else await takeBack(db, [record.id], undo)
    },
  )
  try {
    await source.saveToLibrary([hit.uri])
  } catch (e) {
    toast(`Couldn't save it in Spotify too: ${e instanceof Error ? e.message : String(e)}`)
  }
}

interface Results {
  hits: Hit[] | null
  more: boolean
  loading: boolean
  error: string | null
  loadMore(): void
}

function useSearchResults(source: FindSource | null | undefined, query: string): Results {
  const [state, setState] = useState<{
    q: string
    hits: Hit[] | null
    offset: number
    more: boolean
    loading: boolean
    error: string | null
  }>({ q: '', hits: null, offset: 0, more: false, loading: false, error: null })

  const fetchPage = async (q: string, offset: number) => {
    if (!source) return
    setState((x) => ({ ...x, loading: true }))
    try {
      const res = await source.search(q, offset)
      const page: Hit[] = [...(res.albums?.items ?? []), ...(res.playlists?.items ?? [])]
      const more = !!(res.albums?.next || res.playlists?.next)
      setState((x) =>
        x.q !== q
          ? x
          : {
              q,
              hits: offset ? [...(x.hits ?? []), ...page] : page,
              offset,
              more,
              loading: false,
              error: null,
            },
      )
    } catch (e) {
      setState((x) =>
        x.q !== q ? x : { ...x, loading: false, error: e instanceof Error ? e.message : String(e) },
      )
    }
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: fetchPage is recreated each render; query and source drive it
  useEffect(() => {
    setState({ q: query, hits: null, offset: 0, more: false, loading: false, error: null })
    if (!query || !source) return
    const id = setTimeout(() => void fetchPage(query, 0), DEBOUNCE_MS)
    return () => clearTimeout(id)
  }, [query, source])

  return {
    hits: state.hits,
    more: state.more,
    loading: state.loading,
    error: state.error,
    loadMore: () => void fetchPage(state.q, state.offset + 10),
  }
}

/** Session cache, so going back and forth doesn't search again. */
let suggestionCache: Album[] | null = null

/**
 * "New from artists on your shelves": the newest albums by up to three of the artists you have
 * shelved most, that aren't in the library yet. Computed on the fly, never stored.
 */
function useSuggestions(source: FindSource | null | undefined, records: LibraryRecord[] | undefined | null) {
  const [list, setList] = useState<Album[] | null>(suggestionCache)
  const ready = !!source && !!records && records.length > 0
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once when the library and source are ready
  useEffect(() => {
    if (!ready || suggestionCache || !source || !records) return
    let live = true
    const counts = new Map<string, number>()
    for (const r of records)
      if (r.kind === 'album' && r.shelf_id && r.status === 'saved') {
        const artist = r.artist.split(', ')[0] as string
        counts.set(artist, (counts.get(artist) ?? 0) + 1)
      }
    const artists = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([a]) => a)
    const known = new Set(records.map((r) => r.id))
    void Promise.all(artists.map((a) => source.search(`artist:"${a}"`, 0).catch(() => null))).then((all) => {
      const seen = new Set<string>()
      const out = all
        .flatMap((res) => res?.albums?.items ?? [])
        .filter((a) => a.album_type === 'album' && !known.has(a.uri) && !seen.has(a.uri) && seen.add(a.uri))
        .sort((a, b) => (b.release_date ?? '').localeCompare(a.release_date ?? ''))
        .slice(0, 8)
      suggestionCache = out
      if (live) setList(out)
    })
    return () => {
      live = false
    }
  }, [ready])
  return list
}
