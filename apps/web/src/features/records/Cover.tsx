import type { LibraryRecord } from '@tl/core'
import s from './Cover.module.css'

/**
 * A record's artwork exactly as the source serves it. Nothing (labels, markers, buttons) is ever
 * drawn on top: put those on the spine, caption or shelf lip instead. Records without artwork
 * (some mixtapes) get a plain paper sleeve with a hand-written name.
 */
export function Cover({
  record,
  width,
  className,
}: {
  record: Pick<LibraryRecord, 'title' | 'cover_url' | 'kind'>
  width?: number | string | undefined
  className?: string | undefined
}) {
  return (
    <div className={className ? `${s.cover} ${className}` : s.cover} style={width ? { width } : undefined}>
      {record.cover_url ? (
        <img src={record.cover_url} alt="" loading="lazy" decoding="async" draggable={false} />
      ) : (
        <div className={s.blank}>{record.title}</div>
      )}
    </div>
  )
}
