import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { ApiClient } from '../api/client.ts'
import { OwnBalances } from '../components/OwnBalances.tsx'
import { OwnMovements } from '../components/OwnMovements.tsx'
import { PageLayout } from '../components/PageLayout.tsx'
import { pageFrom } from './pageFrom.ts'

type Props = {
  api: Pick<ApiClient, 'listOwnAccounts' | 'listOwnMovements'>
}

/**
 * The signed-in member's own section (API D67), read only: their balance in
 * every program beside their history, newest first, whose page lives in the
 * URL.
 */
export function WalletSection({ api }: Props) {
  const [params, setParams] = useSearchParams()
  const page = useMemo(() => pageFrom(params), [params])

  return (
    <PageLayout side={<OwnBalances listOwnAccounts={api.listOwnAccounts} />}>
      <OwnMovements
        listOwnMovements={api.listOwnMovements}
        page={page}
        onPageChange={({ number, size }) => setParams({ page: String(number), size: String(size) })}
      />
    </PageLayout>
  )
}
