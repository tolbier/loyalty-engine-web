import { useQueries, useQuery } from '@tanstack/react-query'
import type { Collection, Member, Page } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'

type Props = {
  listMembers: (page?: Page) => Promise<Collection<Member>>
  onSelect: (memberId: string) => void
}

const LATEST = 5
const FIRST_PAGE: Page = { number: 1, size: LATEST }

/**
 * A concise overview, limited to what the API exposes: the number of members
 * and the latest ones. The API lists members in their order of insertion, so
 * the latest are on its last page; points totals wait for an API summary.
 */
export function Dashboard({ listMembers, onSelect }: Props) {
  const first = useQuery({
    queryKey: queryKeys.members.page(FIRST_PAGE),
    queryFn: () => listMembers(FIRST_PAGE),
  })
  // The last page can hold fewer than LATEST members, so the one before it may be needed too.
  const lastNumber = first.data?.pages.last?.number ?? 1
  const tailNumbers = [lastNumber - 1, lastNumber].filter((n) => n > FIRST_PAGE.number)
  const tail = useQueries({
    queries: tailNumbers.map((number) => {
      const page = { ...FIRST_PAGE, number }
      return {
        queryKey: queryKeys.members.page(page),
        queryFn: () => listMembers(page),
        enabled: first.isSuccess,
      }
    }),
  })

  const pages = [...(tailNumbers.includes(lastNumber - 1) ? [] : [first]), ...tail]
  const error = first.error ?? tail.find((q) => q.error)?.error
  const loaded = first.isSuccess && pages.every((q) => q.isSuccess)
  const latest = loaded
    ? pages
        .flatMap((q) => q.data?.items ?? [])
        .slice(-LATEST)
        .reverse()
    : []

  return (
    <section aria-labelledby="overview-heading">
      <h2 id="overview-heading">Overview</h2>
      {error ? (
        <p role="alert">Could not load the overview: {describeError(error)}.</p>
      ) : !loaded || !first.data ? (
        <p>Loading overview…</p>
      ) : (
        <>
          <p>
            {first.data.total} {first.data.total === 1 ? 'member' : 'members'}
          </p>
          {first.data.total === 0 ? (
            <p>No members yet.</p>
          ) : (
            <ul aria-label="Latest members">
              {latest.map((member) => (
                <li key={member.id}>
                  <button type="button" onClick={() => onSelect(member.id)}>
                    {member.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
