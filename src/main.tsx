import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Importing the client validates the configuration before rendering.
import { api } from './api/client.ts'
import { App } from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App api={api} />
  </StrictMode>,
)
