import { RouterProvider } from '@tanstack/react-router'
import '@tl/ui/fonts.css'
import '@tl/ui/tokens.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/global.css'
import { router } from './app/router'
import { seedDemoIfAsked } from './data/demo'
import { registerStackAndPlay } from './features/play/register'
import { registerServiceWorker } from './pwa'
import { startSession } from './session/useSession'

const root = document.getElementById('root')
if (!root) throw new Error('#root missing')

// Finish a Spotify login redirect before the router reads the URL.
void Promise.all([startSession(), seedDemoIfAsked()]).finally(() => {
  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  )
})
registerStackAndPlay()
registerServiceWorker()
