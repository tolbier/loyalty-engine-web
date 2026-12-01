import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Validate the configuration before rendering, so a bad value fails fast.
import './config.ts'
import { App } from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
