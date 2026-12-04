import { registerSW } from 'virtual:pwa-register'
import { toast } from './ui/toast'

/** Service worker: offline app shell + cover cache. A new version waits for the user (docs/04, release flow). */
export function registerServiceWorker() {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return
  const update = registerSW({
    onNeedRefresh() {
      toast('New version on the shelf. Undo reloads it.', () => update(true))
    },
  })
}
