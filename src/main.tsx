import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// `?preview=<rat|croc|otter|dog|cat|parrot|duck|penguin>` opens a character model sheet instead of the game.
const CharacterPreview = lazy(() => import('./render/characters/CharacterPreview.tsx'))
const preview = new URLSearchParams(window.location.search).get('preview')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {preview ? (
      <Suspense fallback={null}>
        <CharacterPreview id={preview} />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
