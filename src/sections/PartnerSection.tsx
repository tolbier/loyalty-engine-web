import { useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import type { ApiClient } from '../api/client.ts'
import type { Page } from '../api/types.ts'
import { Dashboard } from '../components/Dashboard.tsx'
import { EnrolmentForm } from '../components/EnrolmentForm.tsx'
import { MemberDetails } from '../components/MemberDetails.tsx'
import { MemberList } from '../components/MemberList.tsx'
import { queryKeys } from '../queries/keys.ts'

type Props = {
  api: ApiClient
}

const membersPath = '/partner'
const memberPath = (id: string) => `${membersPath}/members/${encodeURIComponent(id)}`

/** The partner staff's section: the overview and the members, and one member's details. */
export function PartnerSection({ api }: Props) {
  return (
    <Routes>
      <Route index element={<MembersRoute api={api} />} />
      <Route path="members/:memberId" element={<MemberRoute api={api} />} />
    </Routes>
  )
}

/** Reads `?page=2&size=10`; any other value means the API's first page. */
function pageFrom(params: URLSearchParams): Page | undefined {
  const number = Number(params.get('page'))
  const size = Number(params.get('size'))
  const valid = (n: number) => Number.isInteger(n) && n >= 1
  return valid(number) && valid(size) ? { number, size } : undefined
}

function MembersRoute({ api }: Props) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  // The list reloads when its page changes, so keep the object while the URL does.
  const page = useMemo(() => pageFrom(params), [params])

  return (
    <>
      <Dashboard listMembers={api.listMembers} onSelect={(id) => navigate(memberPath(id))} />
      <EnrolmentForm
        enrolMember={api.enrolMember}
        onCreated={() => queryClient.invalidateQueries({ queryKey: queryKeys.members.all })}
        onView={(id) => navigate(memberPath(id))}
      />
      <MemberList
        listMembers={api.listMembers}
        page={page}
        onPageChange={({ number, size }) => setParams({ page: String(number), size: String(size) })}
        onSelect={(id) => navigate(memberPath(id))}
      />
    </>
  )
}

function MemberRoute({ api }: Props) {
  const { memberId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()

  // Going back keeps the members page the user came from; a member opened
  // by its URL has no such page, so it goes to the first one.
  const back = () => (location.key === 'default' ? navigate(membersPath) : navigate(-1))

  return (
    <MemberDetails
      memberId={memberId}
      getMember={api.getMember}
      listMemberWallets={api.listMemberWallets}
      listPrograms={api.listPrograms}
      earnPoints={api.earnPoints}
      redeemPoints={api.redeemPoints}
      listWalletTransactions={api.listWalletTransactions}
      reverseTransaction={api.reverseTransaction}
      onMoved={() => queryClient.invalidateQueries({ queryKey: queryKeys.members.all })}
      onBack={back}
    />
  )
}
