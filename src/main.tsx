import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App.tsx'
// Importing the client validates the configuration before rendering.
import { api } from './api/client.ts'
import { createQueryClient } from './queries/queryClient.ts'
import './styles/tokens.css'
import './styles/base.css'
import './styles/layout.css'
import './styles/forms.css'
import './styles/tables.css'
import './styles/feedback.css'

const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root element')

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <BrowserRouter>
        <App api={api} />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
