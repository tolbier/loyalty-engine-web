import type { ApiClient } from './api/client.ts'
import { ApiStatus } from './components/ApiStatus.tsx'
import { MemberList } from './components/MemberList.tsx'

type Props = {
  api: ApiClient
}

export function App({ api }: Props) {
  return (
    <main>
      <h1>Loyalty Engine</h1>
      <ApiStatus getHealth={api.getHealth} />
      <MemberList listMembers={api.listMembers} />
    </main>
  )
}
