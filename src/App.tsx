import type { ApiClient } from './api/client.ts'
import { ApiStatus } from './components/ApiStatus.tsx'

type Props = {
  api: ApiClient
}

export function App({ api }: Props) {
  return (
    <main>
      <h1>Loyalty Engine</h1>
      <ApiStatus getHealth={api.getHealth} />
    </main>
  )
}
