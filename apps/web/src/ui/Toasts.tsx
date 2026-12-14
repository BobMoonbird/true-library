import s from './Toasts.module.css'
import { useToasts } from './toast'

export function Toasts() {
  const { toasts, dismiss } = useToasts()
  return (
    <div className={s.host} role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={s.toast}>
          <span>{t.text}</span>
          {t.undo && (
            <button
              type="button"
              className={s.undo}
              onClick={async () => {
                dismiss(t.id)
                await t.undo?.()
              }}
            >
              Undo
            </button>
          )}
          {t.action && (
            <button
              type="button"
              className={s.undo}
              onClick={() => {
                dismiss(t.id)
                t.action?.run()
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
