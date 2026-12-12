import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router'
import type { ApiClient } from '../api/client.ts'
import type { MemberFilter } from '../api/types.ts'
import { AuditLog } from '../components/AuditLog.tsx'
import { Overview } from '../components/Dashboard.tsx'
import { AuditFilters, MemberFilters } from '../components/Filters.tsx'
import { NewOperator } from '../components/NewOperator.tsx'
import { OnboardingForm } from '../components/OnboardingForm.tsx'
import { OperatorMemberDetails } from '../components/OperatorMemberDetails.tsx'
import { OperatorMemberList } from '../components/OperatorMemberList.tsx'
import { OperatorPartnerDetails } from '../components/OperatorPartnerDetails.tsx'
import { OperatorPartnerList } from '../components/OperatorPartnerList.tsx'
import { Operators } from '../components/Operators.tsx'
import { PageLayout } from '../components/PageLayout.tsx'
import { PlatformSummary } from '../components/PlatformSummary.tsx'
import { Reconciliation } from '../components/Reconciliation.tsx'
import { Transactions } from '../components/Transactions.tsx'
import { queryKeys } from '../queries/keys.ts'
import { PartnerScope } from '../queries/partnerScope.tsx'
import { useSession } from '../session/useSession.ts'
import { PartnerSection } from './PartnerSection.tsx'
import { pageFrom, TRANSACTIONS_PAGE, withPage } from './pageFrom.ts'

type Props = {
  api: ApiClient
}

const platformPath = '/operator'
const partnersPath = '/operator/partners'
const membersPath = '/operator/members'
const reconciliationPath = '/operator/reconciliation'
const auditPath = '/operator/audit'
const operatorsPath = '/operator/operators'
const partnerPath = (id: string) => `/operator/partners/${encodeURIComponent(id)}`
const managePath = (id: string) => `${partnerPath(id)}/manage`
const memberPath = (id: string) => `${membersPath}/${encodeURIComponent(id)}`
const membersOfPartnerPath = (id: string) => `${membersPath}?partner=${encodeURIComponent(id)}`

/**
 * The operator's section (API D49): the platform's summary, its home page,
 * every partner, with its programs and number of members, and every member,
 * with every enrolment and their balances in every program, each with its
 * details. An operator onboards a partner above the partners and lands on
 * its details, which show
 * its activity (API D51, D53), and
 * manages any partner in the Partner section, under that partner's path, with
 * a notice of whom they act for (API D52). The reconciliation checks the
 * ledger's consistency (API D55), the audit log says who did what, for
 * which partner, and when (API D57), and an operator invites and revokes the
 * other operators (API D64).
 */
export function OperatorSection({ api }: Props) {
  return (
    <>
      <nav aria-label="Operator" className="tabs tabs--page">
        <NavLink to={platformPath} end>
          Platform
        </NavLink>{' '}
        <NavLink to={partnersPath}>Partners</NavLink> <NavLink to={membersPath}>Members</NavLink>{' '}
        <NavLink to={reconciliationPath}>Reconciliation</NavLink> <NavLink to={auditPath}>Audit log</NavLink>{' '}
        <NavLink to={operatorsPath}>Operators</NavLink>
      </nav>
      <Routes>
        <Route index element={<PlatformRoute api={api} />} />
        <Route path="partners" element={<PartnersRoute api={api} />} />
        <Route path="partners/:partnerId" element={<PartnerRoute api={api} />} />
        <Route path="partners/:partnerId/manage/*" element={<ManageRoute api={api} />} />
        <Route path="members" element={<MembersRoute api={api} />} />
        <Route path="members/:memberId" element={<MemberRoute api={api} />} />
        <Route path="audit" element={<AuditRoute api={api} />} />
        <Route path="operators" element={<OperatorsRoute api={api} />} />
        <Route path="operators/new" element={<NewOperator inviteOperator={api.inviteOperator} />} />
        <Route path="reconciliation" element={<Reconciliation getReconciliation={api.getReconciliation} />} />
      </Routes>
    </>
  )
}

/** The operators, where the signed-in one is marked and cannot revoke themselves. */
function OperatorsRoute({ api }: Props) {
  const session = useSession(api)
  return (
    <Operators
      listOperators={api.listOperators}
      revokeOperator={api.revokeOperator}
      currentUserId={session.data?.user.id}
    />
  )
}

/** Goes back to the page the user came from, or to a list for a page opened by its URL. */
function useBack(fallback: string) {
  const navigate = useNavigate()
  const location = useLocation()
  return () => (location.key === 'default' ? navigate(fallback) : navigate(-1))
}

function PlatformRoute({ api }: Props) {
  const navigate = useNavigate()
  return (
    <PlatformSummary
      getPlatformSummary={api.getPlatformSummary}
      onPartner={(id) => navigate(partnerPath(id))}
    />
  )
}

function PartnersRoute({ api }: Props) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const page = useMemo(() => pageFrom(params), [params])
  const queryClient = useQueryClient()

  return (
    <PageLayout
      side={
        <OnboardingForm
          onboardPartner={api.onboardPartner}
          onCreated={(partner) => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.operator.allPartners })
            navigate(partnerPath(partner.id))
          }}
        />
      }
    >
      <OperatorPartnerList
        listAllPartners={api.listAllPartners}
        page={page}
        onPageChange={({ number, size }) => setParams({ page: String(number), size: String(size) })}
        onSelect={(id) => navigate(partnerPath(id))}
      />
    </PageLayout>
  )
}

/**
 * A partner's details, then its figures and its transactions, a page at a
 * time, read for that partner (API D52, D53), whose members open in this
 * section, all of them filtered by the partner from its *Members* card.
 */
function PartnerRoute({ api }: Props) {
  const { partnerId = '' } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const transactionsPage = useMemo(() => pageFrom(params, TRANSACTIONS_PAGE), [params])
  const scoped = useMemo(() => api.forPartner(partnerId), [api, partnerId])
  const openMember = (id: string) => navigate(memberPath(id))

  return (
    <>
      <OperatorPartnerDetails
        partnerId={partnerId}
        getAnyPartner={api.getAnyPartner}
        onBack={useBack(partnersPath)}
        onManage={(id) => navigate(managePath(id))}
        onAuditLog={(id) => navigate(`${auditPath}?partner=${encodeURIComponent(id)}`)}
      />
      <PartnerScope partnerId={partnerId}>
        <PageLayout
          side={
            <Overview
              getActivity={scoped.getActivity}
              titled={false}
              onViewMembers={() => navigate(membersOfPartnerPath(partnerId))}
            />
          }
        >
          <Transactions
            listTransactions={scoped.listTransactions}
            page={transactionsPage}
            onPageChange={(next) => setParams(withPage(params, next, TRANSACTIONS_PAGE))}
            onSelect={openMember}
          />
        </PageLayout>
      </PartnerScope>
    </>
  )
}

/**
 * The Partner section for the partner of the URL, with a client and a cache
 * of its own (API D52), under a notice that says whom the operator acts for.
 * Each partner gets a fresh section, with none of another partner's state.
 */
function ManageRoute({ api }: Props) {
  const { partnerId = '' } = useParams()
  const partner = useQuery({
    queryKey: queryKeys.operator.partner(partnerId),
    queryFn: () => api.getAnyPartner(partnerId),
  })
  const scoped = useMemo(() => api.forPartner(partnerId), [api, partnerId])

  return (
    <PartnerScope partnerId={partnerId}>
      <p role="status" className="acting-for">
        Acting for {partner.data?.name ?? 'a partner'} <Link to={partnersPath}>Change partner</Link>
      </p>
      {/* Keyed by the partner, so going to another one starts its views afresh
          instead of keeping the previous partner's forms and secrets. */}
      <PartnerSection key={partnerId} api={scoped} basePath={managePath(partnerId)} />
    </PartnerScope>
  )
}

/** The members' filters as URL parameters, without the absent ones. */
const memberFilterParams = ({ email, partnerId }: MemberFilter): Record<string, string> => ({
  ...(email && { email }),
  ...(partnerId && { partner: partnerId }),
})

/** The operator's members, whose filters and page live in the URL; new filters start at the first page. */
function MembersRoute({ api }: Props) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const page = useMemo(() => pageFrom(params), [params])
  const email = params.get('email') || undefined
  const partnerId = params.get('partner') || undefined
  const filter = useMemo(() => ({ email, partnerId }), [email, partnerId])

  return (
    <PageLayout
      side={
        <MemberFilters
          listAllPartners={api.listAllPartners}
          getSettings={api.getSettings}
          filter={filter}
          onFilter={(next) => setParams(memberFilterParams(next))}
        />
      }
    >
      <OperatorMemberList
        listAllMembers={api.listAllMembers}
        page={page}
        filter={filter}
        onPageChange={({ number, size }) =>
          setParams({ ...memberFilterParams(filter), page: String(number), size: String(size) })
        }
        onSelect={(id) => navigate(memberPath(id))}
        onPartner={(id) => navigate(partnerPath(id))}
      />
    </PageLayout>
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

/** The audit log, whose partner filter and page live in the URL. */
function AuditRoute({ api }: Props) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const page = useMemo(() => pageFrom(params), [params])
  const partnerId = params.get('partner') || undefined
  const withPartner = (rest: Record<string, string>) => (partnerId ? { partner: partnerId, ...rest } : rest)

  return (
    <AuditLog
      listAuditEntries={api.listAuditEntries}
      page={page}
      partnerId={partnerId}
      filters={
        <AuditFilters
          listAllPartners={api.listAllPartners}
          getSettings={api.getSettings}
          partnerId={partnerId}
          onPartnerChange={(id) => setParams(id ? { partner: id } : {})}
        />
      }
      onPageChange={({ number, size }) =>
        setParams(withPartner({ page: String(number), size: String(size) }))
      }
      onPartner={(id) => navigate(partnerPath(id))}
      onMember={(id) => navigate(memberPath(id))}
    />
  )
}
