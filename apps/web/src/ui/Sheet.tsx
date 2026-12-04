import { type ReactNode, useEffect, useRef } from 'react'
import { Icon } from './Icon'
import s from './Sheet.module.css'

/**
 * Modal sheet: right drawer on desktop, bottom sheet on phone. Esc, the scrim or a downward
 * swipe on the grip closes it. Focus moves into the sheet and returns on close.
 */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  const startY = useRef<number | null>(null)

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [onClose])

  return (
    <>
      <div className={s.scrim} onClick={onClose} aria-hidden="true" />
      <aside
        ref={ref}
        className={s.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onPointerDown={(e) => {
          startY.current = e.clientY
        }}
        onPointerUp={(e) => {
          const target = e.target as HTMLElement
          if (startY.current !== null && e.clientY - startY.current > 80 && target.closest('[data-grip]'))
            onClose()
          startY.current = null
        }}
      >
        <div className={s.grip} data-grip />
        <div className={s.head} data-grip>
          <h3>{title}</h3>
          <button type="button" className={s.close} onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        <div className={s.body}>{children}</div>
      </aside>
    </>
  )
}
