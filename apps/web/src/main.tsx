import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@tl/ui/fonts.css'
import '@tl/ui/tokens.css'
import './placeholder.css'

// Placeholder until the app shell (build plan step 5).
function App() {
  return (
    <main>
      <h1>True Library</h1>
      <p>Under construction.</p>
    </main>
  )
}

const root = document.getElementById('root')
if (!root) throw new Error('#root missing')
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
