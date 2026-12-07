import { useQuery } from '@tanstack/react-query'
import type { Collection, OperatorPartner, Page } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { formatNumber } from './numbers.ts'
import { Pagination } from './Pagination.tsx'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  listAllPartners: (page?: Page) => Promise<Collection<OperatorPartner>>
  /** The page to show; undefined is the API's first page. Kept by the parent. */
  page: Page | undefined
  onPageChange: (page: Page) => void
  onSelect: (partnerId: string) => void
}

/** Every partner, a page at a time, with its programs and number of members (API D49). */
export function OperatorPartnerList({ listAllPartners, page, onPageChange, onSelect }: Props) {
  const partners = useQuery({
    queryKey: queryKeys.operator.partners(page),
    queryFn: () => listAllPartners(page),
  })

  return (
    <section aria-labelledby="operator-partners-heading">
      <h2 id="operator-partners-heading">Partners</h2>
      {partners.isPending && <p>Loading partners…</p>}
      {partners.isError && <p role="alert">Could not load partners: {describeError(partners.error)}.</p>}
      {partners.isSuccess && partners.data.total === 0 && <p className="empty-state">No partners yet.</p>}
      {partners.isSuccess && partners.data.total > 0 && (
        <>
          <Pagination
            label="Partners pages"
            pages={partners.data.pages}
            total={partners.data.total}
            noun={['partner', 'partners']}
            onPage={onPageChange}
          />
          <TableScroll label="Partners">
            <table aria-label="Partners">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Programs</th>
                  <th scope="col" className="num">
                    Members
                  </th>
                </tr>
              </thead>
              <tbody>
                {partners.data.items.map((partner) => (
                  <tr key={partner.id}>
                    <td>
                      <button type="button" className="link-button" onClick={() => onSelect(partner.id)}>
                        {partner.name}
                      </button>
                    </td>
                    <td>{partner.programs.map((p) => `${p.name} (${p.currency})`).join(', ')}</td>
                    <td className="num">{formatNumber(partner.memberCount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </>
      )}
    </section>
  )
}
