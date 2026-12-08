import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/errors.ts'
import type { Operator } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { describeError } from './describeError.ts'
import { TableScroll } from './TableScroll.tsx'
import { formatTime } from './time.ts'

type Props = {
  listOperators: () => Promise<Operator[]>
  revokeOperator: (id: string) => Promise<void>
  /** The signed-in operator, who cannot revoke themselves. */
  currentUserId: string | undefined
}

const statusLabels: Record<Operator['status'], string> = { invited: 'Invited', active: 'Active' }

/** Why a revocation failed, naming the API's refusal to revoke oneself. */
function revocationError(error: unknown): string {
  if (error instanceof ApiError && error.errors.some((e) => e.code === 'operator_self_revocation'))
    return 'you cannot revoke yourself'
  return describeError(error)
}

/**
 * The platform's operators (API D64), oldest first, with their status,
 * invited until they first sign in, and a link to invite one on its own page.
 * Any other operator is revoked after a confirmation in its row, which ends
 * their sessions; the signed-in operator is marked *You* and has none.
 */
export function Operators({ listOperators, revokeOperator, currentUserId }: Props) {
  const queryClient = useQueryClient()
  const operators = useQuery({ queryKey: queryKeys.operator.operators, queryFn: listOperators })
  const [confirming, setConfirming] = useState<string | null>(null)
  const revocation = useMutation({
    mutationFn: (id: string) => revokeOperator(id),
    onSettled: () => {
      setConfirming(null)
      void queryClient.invalidateQueries({ queryKey: queryKeys.operator.operators })
    },
  })

  return (
    <section aria-labelledby="operators-heading">
      <h2 id="operators-heading">Operators</h2>
      <p>
        <Link to="new">Invite operator</Link>
      </p>
      {operators.isPending && <p>Loading operators…</p>}
      {operators.isError && (
        <p role="alert">Could not load the operators: {describeError(operators.error)}.</p>
      )}
      {operators.isSuccess && (
        <TableScroll label="Operators">
          <table aria-label="Operators">
            <thead>
              <tr>
                <th scope="col">Email</th>
                <th scope="col">Status</th>
                <th scope="col">Last sign-in</th>
                <th scope="col">Added</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {operators.data.map((operator) => (
                <tr key={operator.id}>
                  <td>{operator.email}</td>
                  <td>{statusLabels[operator.status]}</td>
                  <td>{operator.lastSignedInAt ? formatTime(operator.lastSignedInAt) : 'Never'}</td>
                  <td>{formatTime(operator.insertedAt)}</td>
                  <td>
                    {operator.id === currentUserId && 'You'}
                    {operator.id !== currentUserId && confirming !== operator.id && (
                      <button
                        type="button"
                        aria-label={`Revoke ${operator.email}`}
                        onClick={() => setConfirming(operator.id)}
                        disabled={revocation.isPending}
                      >
                        Revoke
                      </button>
                    )}
                    {confirming === operator.id && (
                      <>
                        <button
                          type="button"
                          className="button--danger"
                          onClick={() => revocation.mutate(operator.id)}
                          disabled={revocation.isPending}
                        >
                          Yes, revoke {operator.email}
                        </button>{' '}
                        <button
                          type="button"
                          onClick={() => setConfirming(null)}
                          disabled={revocation.isPending}
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      )}
      {revocation.isError && <p role="alert">Could not revoke them: {revocationError(revocation.error)}.</p>}
    </section>
  )
}
