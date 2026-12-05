import { getMeta, type LibraryDB, setMeta } from '../../data/db'
import type { ImportSource } from '../../data/import'
import {
  CHECKPOINT_MAX_AGE_MS,
  readSaved,
  type Scan,
  type ScanCheckpoint,
  type ScanProgress,
} from './library'

const CHECKPOINT_KEY = 'scan_checkpoint'
/** Save the checkpoint at most this often; a 3,000-album list is too big to rewrite every page. */
const CHECKPOINT_EVERY_MS = 2_000

/** An interrupted scan to carry on from, if there is a recent one. */
export async function loadCheckpoint(d: LibraryDB, now = Date.now()): Promise<ScanCheckpoint | null> {
  const cp = await getMeta<ScanCheckpoint>(d, CHECKPOINT_KEY)
  if (!cp) return null
  if (now - cp.started_at > CHECKPOINT_MAX_AGE_MS) {
    await setMeta(d, CHECKPOINT_KEY, null)
    return null
  }
  return cp
}

export function clearCheckpoint(d: LibraryDB): Promise<void> {
  return setMeta(d, CHECKPOINT_KEY, null)
}

/**
 * Reads the library with a saved checkpoint: resumes an interrupted scan, saves progress every
 * couple of seconds and when a page fails, and clears it once the scan is applied.
 */
export async function scanWithCheckpoint(
  d: LibraryDB,
  source: ImportSource,
  onProgress: (p: ScanProgress) => void,
  opts: { sleep?: (ms: number) => Promise<void>; now?: () => number } = {},
): Promise<Scan> {
  const now = opts.now ?? Date.now
  let savedAt = now()
  let latest: ScanCheckpoint | null = null
  const save = (cp: ScanCheckpoint) =>
    setMeta(d, CHECKPOINT_KEY, { ...cp, albums: [...cp.albums], playlists: [...cp.playlists] })
  try {
    return await readSaved(source, {
      ...opts,
      resume: await loadCheckpoint(d, now()),
      onProgress,
      onCheckpoint: async (cp) => {
        latest = cp
        if (now() - savedAt < CHECKPOINT_EVERY_MS) return
        savedAt = now()
        await save(cp)
      },
    })
  } catch (e) {
    if (latest) await save(latest)
    throw e
  }
}
