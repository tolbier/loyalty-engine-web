import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useMemo, useState } from 'react'
import { NavLink, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import type { ApiMethods } from '../api/client.ts'
import { IMPORT_ROW_STATUSES } from '../api/types.ts'
import { ApiKeys } from '../components/ApiKeys.tsx'
import { ApiKeysHelp } from '../components/ApiKeysHelp.tsx'
import { Overview } from '../components/Dashboard.tsx'
import { EnrolmentForm } from '../components/EnrolmentForm.tsx'
import { ImportDetails, type RowFilter } from '../components/ImportDetails.tsx'
import { Imports } from '../components/Imports.tsx'
import { MemberDetails } from '../components/MemberDetails.tsx'
import { MemberList } from '../components/MemberList.tsx'
import { NewApiKey } from '../components/NewApiKey.tsx'
import { PageLayout } from '../components/PageLayout.tsx'
import { PartnerUsers } from '../components/PartnerUsers.tsx'
import { Transactions } from '../components/Transactions.tsx'
import { Webhooks } from '../components/Webhooks.tsx'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { useWholeList } from '../queries/settings.ts'
import { pageFrom, TRANSACTIONS_PAGE, withPage } from './pageFrom.ts'

type Props = {
  api: ApiMethods
  /** Where the section is mounted: `/partner`, or the managed partner's path for an operator. */
  basePath?: string
}

type RouteProps = { api: ApiMethods }

const BasePath = createContext('/partner')

/**
 * The partner staff's section: the overview and the members, one member's
 * details, and the partner's imports (API D68), API keys (API D47), users (API
 * D59), and webhooks (API D62).
 * A partner user works for their partner at `/partner`; an operator works for
 * a partner they choose under its path, with a client that names it (API D52,
 * D60).
 */
export function PartnerSection({ api, basePath = '/partner' }: Props) {
  return (
    <BasePath.Provider value={basePath}>
      <nav aria-label="Partner" className="tabs tabs--page">
        <NavLink to={basePath} end>
          Members
        </NavLink>{' '}
        <NavLink to={`${basePath}/imports`}>Imports</NavLink>{' '}
        <NavLink to={`${basePath}/api-keys`}>API keys</NavLink>{' '}
        <NavLink to={`${basePath}/users`}>Users</NavLink>{' '}
        <NavLink to={`${basePath}/webhooks`}>Webhooks</NavLink>
      </nav>
      <Routes>
        <Route index element={<MembersRoute api={api} />} />
        <Route path="members/:memberId" element={<MemberRoute api={api} />} />
        <Route path="imports" element={<ImportsRoute api={api} />} />
        <Route path="imports/:importId" element={<ImportRoute api={api} />} />
        <Route
          path="api-keys"
          element={
            <ApiKeys
              listApiKeys={api.listApiKeys}
              revokeApiKey={api.revokeApiKey}
              archiveApiKey={api.archiveApiKey}
              setApiKeyAllowedIps={api.setApiKeyAllowedIps}
            />
          }
        />
        <Route path="api-keys/new" element={<NewApiKey createApiKey={api.createApiKey} />} />
        <Route path="api-keys/help" element={<ApiKeysHelp />} />
        <Route
          path="users"
          element={<PartnerUsers listPartnerUsers={api.listPartnerUsers} inviteUser={api.inviteUser} />}
        />
        <Route
          path="webhooks"
          element={
            <Webhooks
              getWebhookEndpoint={api.getWebhookEndpoint}
              putWebhookEndpoint={api.putWebhookEndpoint}
              rotateWebhookSecret={api.rotateWebhookSecret}
              listWebhookEvents={api.listWebhookEvents}
              getWebhookEvent={api.getWebhookEvent}
              redeliverWebhookEvent={api.redeliverWebhookEvent}
              listDemoDeliveries={api.listDemoDeliveries}
            />
          }
        />
      </Routes>
    </BasePath.Provider>
  )
}

function useMemberPath() {
  const basePath = useContext(BasePath)
  return (id: string) => `${basePath}/members/${encodeURIComponent(id)}`
}

function MembersRoute({ api }: RouteProps) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const keys = usePartnerKeys()
  const memberPath = useMemberPath()
  // The list reloads when its page changes, so keep the object while the URL does.
  const page = useMemo(() => pageFrom(params), [params])
  const transactionsPage = useMemo(() => pageFrom(params, TRANSACTIONS_PAGE), [params])

  return (
    <PageLayout
      side={
        <>
          <Overview getActivity={api.getActivity} />
          <EnrolmentForm
            enrolMember={api.enrolMember}
            onCreated={() => queryClient.invalidateQueries({ queryKey: keys.members.all })}
            onView={(id) => navigate(memberPath(id))}
          />
        </>
      }
    >
      <Transactions
        listTransactions={api.listTransactions}
        page={transactionsPage}
        onPageChange={(next) => setParams(withPage(params, next, TRANSACTIONS_PAGE))}
        onSelect={(id) => navigate(memberPath(id))}
      />
      <MemberList
        listMembers={api.listMembers}
        page={page}
        onPageChange={(next) => setParams(withPage(params, next))}
        onSelect={(id) => navigate(memberPath(id))}
      />
    </PageLayout>
  )
}

function ImportsRoute({ api }: RouteProps) {
  const [params, setParams] = useSearchParams()
  const listPrograms = useWholeList(api.getSettings, api.listPrograms)

  return (
    <Imports
      uploadImport={api.uploadImport}
      listImports={api.listImports}
      listPrograms={listPrograms}
      getSettings={api.getSettings}
      page={pageFrom(params)}
      onPageChange={(next) => setParams(withPage(params, next))}
      onUploaded={() => setParams({})}
    />
  )
}

function ImportRoute({ api }: RouteProps) {
  const { importId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const basePath = useContext(BasePath)

  // The rows chosen replace the URL, so going back leaves the import; one
  // opened by its URL goes to the first page of the imports. It is noted at
  // first, since replacing the URL changes the location's key.
  const [openedByUrl] = useState(location.key === 'default')
  const back = () => (openedByUrl ? navigate(`${basePath}/imports`) : navigate(-1))

  return (
    <ImportDetails
      importId={importId}
      getImport={api.getImport}
      listImportRows={api.listImportRows}
      getSettings={api.getSettings}
      filter={rowFilterFrom(params)}
      page={pageFrom(params)}
      onChange={(filter, page) => {
        const next = new URLSearchParams({ status: filter })
        setParams(page ? withPage(next, page) : next, { replace: true })
      }}
      onBack={back}
    />
  )
}

/** Reads `?status=failed`, or `all`; any other value lets the view choose. */
function rowFilterFrom(params: URLSearchParams): RowFilter | undefined {
  const filters: RowFilter[] = ['all', ...IMPORT_ROW_STATUSES]
  return filters.find((filter) => filter === params.get('status'))
}

function MemberRoute({ api }: RouteProps) {
  const { memberId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const keys = usePartnerKeys()
  const basePath = useContext(BasePath)
  const listPrograms = useWholeList(api.getSettings, api.listPrograms)

  // Going back keeps the members page the user came from; a member opened
  // by its URL has no such page, so it goes to the first one.
  const back = () => (location.key === 'default' ? navigate(basePath) : navigate(-1))

  return (
    <MemberDetails
      memberId={memberId}
      getMember={api.getMember}
      listMemberWallets={api.listMemberWallets}
      listPrograms={listPrograms}
      earnPoints={api.earnPoints}
      redeemPoints={api.redeemPoints}
      listWalletTransactions={api.listWalletTransactions}
      reverseTransaction={api.reverseTransaction}
      onMoved={() => queryClient.invalidateQueries({ queryKey: keys.members.all })}
      onBack={back}
    />
  )
}
