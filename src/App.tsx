import { useState } from 'react'
import type { ApiClient } from './api/client.ts'
import type { Page } from './api/types.ts'
import { ApiStatus } from './components/ApiStatus.tsx'
import { MemberDetails } from './components/MemberDetails.tsx'
import { MemberForm } from './components/MemberForm.tsx'
import { MemberList } from './components/MemberList.tsx'

type Props = {
  api: ApiClient
}

export function App({ api }: Props) {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null)
  // Kept here, not in MemberList, so the page survives opening a member's details.
  const [membersPage, setMembersPage] = useState<Page | undefined>(undefined)
  const [membersReloadKey, setMembersReloadKey] = useState(0)

  return (
    <main>
      <h1>Loyalty Engine</h1>
      <ApiStatus getHealth={api.getHealth} />
      {selectedMemberId === null ? (
        <>
          <MemberForm
            createMember={api.createMember}
            onCreated={() => setMembersReloadKey((key) => key + 1)}
            onView={setSelectedMemberId}
          />
          <MemberList
            listMembers={api.listMembers}
            page={membersPage}
            onPageChange={setMembersPage}
            onSelect={setSelectedMemberId}
            reloadKey={membersReloadKey}
          />
        </>
      ) : (
        <MemberDetails
          memberId={selectedMemberId}
          getMember={api.getMember}
          listMemberWallets={api.listMemberWallets}
          onBack={() => setSelectedMemberId(null)}
        />
      )}
    </main>
  )
}
