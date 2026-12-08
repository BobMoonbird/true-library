import type { LibraryRecord } from '@tl/core'
import type { CSSProperties, HTMLAttributes } from 'react'
import type { ShelfLayout } from '../../state/ui'
import { Cover } from './Cover'
import { spineColor, spineWidth } from './color'
import s from './RecordViews.module.css'

export interface RecordMarks {
  playing?: boolean
  stacked?: boolean
  /** Find in my room: highlighted match / dimmed non-match. */
  hit?: boolean
  dim?: boolean
}

type Props = {
  record: LibraryRecord
  marks?: RecordMarks | undefined
  /** Spines layout only: render this one face-out (the first record on a shelf). */
  faceOut?: boolean | undefined
} & Omit<HTMLAttributes<HTMLButtonElement>, 'children'>

function cls(...names: (string | false | undefined)[]) {
  return names.filter(Boolean).join(' ')
}

function Mark({ marks, className }: { marks: RecordMarks | undefined; className?: string | undefined }) {
  if (marks?.playing)
    return <i className={cls(s.mark, s.playing, className)} role="img" aria-label="playing" />
  if (marks?.stacked)
    return <i className={cls(s.mark, s.stacked, className)} role="img" aria-label="in Play next" />
  return null
}

const label = (r: LibraryRecord) =>
  `${r.title} by ${r.artist}${r.status === 'gone' ? ' (no longer in Spotify)' : ''}`

/** Covers layout: face-out sleeve, title and artist below the art. */
export function CoverCard({ record, marks, faceOut: _f, className, ...rest }: Props) {
  return (
    <button
      type="button"
      {...rest}
      data-record-id={record.id}
      aria-label={label(record)}
      className={cls(
        s.rec,
        s.fc,
        marks?.hit && s.hit,
        marks?.dim && s.dim,
        record.status === 'gone' && s.gone,
        className,
      )}
    >
      <Cover record={record} className={s.art} />
      <div className={s.t}>
        <Mark marks={marks} />
        <span>{record.title}</span>
      </div>
      <div className={s.a}>{record.artist}</div>
    </button>
  )
}

/** Spines layout: a narrow spine, or the face-out first record. */
export function Spine({ record, marks, faceOut, className, ...rest }: Props) {
  if (faceOut)
    return (
      <button
        type="button"
        {...rest}
        data-record-id={record.id}
        aria-label={label(record)}
        className={cls(
          s.rec,
          s.face,
          marks?.hit && s.hit,
          marks?.dim && s.dim,
          record.status === 'gone' && s.gone,
          className,
        )}
      >
        <Cover record={record} />
      </button>
    )
  const style = {
    '--sw': `${spineWidth(record.title)}px`,
    // a variable, not `background`, so each format (data-format on <html>) can draw its own spine
    '--spine': spineColor(record.id),
  } as CSSProperties
  return (
    <button
      type="button"
      {...rest}
      data-record-id={record.id}
      aria-label={label(record)}
      style={style}
      className={cls(
        s.rec,
        s.spine,
        record.kind === 'mixtape' && s.mix,
        marks?.hit && s.hit,
        marks?.dim && s.dim,
        record.status === 'gone' && s.gone,
        className,
      )}
    >
      <Mark marks={marks} className={s.spineMark} />
      <span className={s.t}>{record.title}</span>
      <span className={s.a}>{record.artist}</span>
    </button>
  )
}

/** Flip bin layout: overlapping sleeves; the name shows on the shelf lip on hover/tap. */
export function BinSleeve({ record, marks, faceOut: _f, className, ...rest }: Props) {
  return (
    <button
      type="button"
      {...rest}
      data-record-id={record.id}
      aria-label={label(record)}
      className={cls(
        s.rec,
        s.bn,
        marks?.hit && s.hit,
        marks?.dim && s.dim,
        record.status === 'gone' && s.gone,
        className,
      )}
    >
      <Cover record={record} className={s.art} />
    </button>
  )
}

export const recordViewFor: Record<ShelfLayout, typeof CoverCard> = {
  covers: CoverCard,
  spines: Spine,
  bin: BinSleeve,
}
