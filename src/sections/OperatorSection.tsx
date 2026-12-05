import { useMemo } from 'react'
import { NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import type { ApiClient } from '../api/client.ts'
import { OperatorMemberDetails } from '../components/OperatorMemberDetails.tsx'
import { OperatorMemberList } from '../components/OperatorMemberList.tsx'
import { OperatorPartnerDetails } from '../components/OperatorPartnerDetails.tsx'
import { OperatorPartnerList } from '../components/OperatorPartnerList.tsx'
import { pageFrom } from './pageFrom.ts'

type Props = {
  api: ApiClient
}

const partnersPath = '/operator'
const membersPath = '/operator/members'
const partnerPath = (id: string) => `/operator/partners/${encodeURIComponent(id)}`
const memberPath = (id: string) => `${membersPath}/${encodeURIComponent(id)}`

/**
 * The operator's section (API D49): every partner, with its programs and
 * number of members, and every member, with every enrolment and their
 * balances in every program, each with its details.
 */
export function OperatorSection({ api }: Props) {
  return (
    <>
      <nav aria-label="Operator">
        <NavLink to={partnersPath} end>
          Partners
        </NavLink>{' '}
        <NavLink to={membersPath}>Members</NavLink>
      </nav>
      <Routes>
        <Route index element={<PartnersRoute api={api} />} />
        <Route path="partners/:partnerId" element={<PartnerRoute api={api} />} />
        <Route path="members" element={<MembersRoute api={api} />} />
        <Route path="members/:memberId" element={<MemberRoute api={api} />} />
      </Routes>
    </>
  )
}

/** Goes back to the page the user came from, or to a list for a page opened by its URL. */
function useBack(fallback: string) {
  const navigate = useNavigate()
  const location = useLocation()
  return () => (location.key === 'default' ? navigate(fallback) : navigate(-1))
}

function PartnersRoute({ api }: Props) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const page = useMemo(() => pageFrom(params), [params])

  return (
    <OperatorPartnerList
      listAllPartners={api.listAllPartners}
      page={page}
      onPageChange={({ number, size }) => setParams({ page: String(number), size: String(size) })}
      onSelect={(id) => navigate(partnerPath(id))}
    />
  )
}

function PartnerRoute({ api }: Props) {
  const { partnerId = '' } = useParams()
  return (
    <OperatorPartnerDetails
      partnerId={partnerId}
      getAnyPartner={api.getAnyPartner}
      onBack={useBack(partnersPath)}
    />
  )
}

function MembersRoute({ api }: Props) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const page = useMemo(() => pageFrom(params), [params])

  return (
    <OperatorMemberList
      listAllMembers={api.listAllMembers}
      page={page}
      onPageChange={({ number, size }) => setParams({ page: String(number), size: String(size) })}
      onSelect={(id) => navigate(memberPath(id))}
    />
  )
}

function MemberRoute({ api }: Props) {
  const { memberId = '' } = useParams()
  const navigate = useNavigate()
  return (
    <OperatorMemberDetails
      memberId={memberId}
      getAnyMember={api.getAnyMember}
      onPartner={(id) => navigate(partnerPath(id))}
      onBack={useBack(membersPath)}
    />
  )
}
