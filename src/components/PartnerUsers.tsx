import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { ApiError } from '../api/errors.ts'
import type { PartnerUser } from '../api/types.ts'
import { usePartnerKeys } from '../queries/partnerScope.tsx'
import { describeError } from './describeError.ts'
import { PageLayout } from './PageLayout.tsx'
import { TableScroll } from './TableScroll.tsx'

type Props = {
  listPartnerUsers: () => Promise<PartnerUser[]>
  inviteUser: (email: string) => Promise<PartnerUser>
}

/** An email error of a 422 on /data/attributes/email, or null when it is another failure. */
export function emailErrorFrom(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 422) return null
  const onEmail = error.errors.find((e) => e.pointer === '/data/attributes/email')
  return onEmail ? (onEmail.detail ?? onEmail.title) : null
}

/**
 * The partner's users (API D59): the list, oldest first, and a form that
 * invites a colleague by email, who is emailed a link to sign in.
 */
export function PartnerUsers({ listPartnerUsers, inviteUser }: Props) {
  const queryClient = useQueryClient()
  const cacheKeys = usePartnerKeys()
  const users = useQuery({ queryKey: cacheKeys.users, queryFn: listPartnerUsers })
  const refresh = () => queryClient.invalidateQueries({ queryKey: cacheKeys.users })

  return (
    <section aria-labelledby="users-heading">
      <h2 id="users-heading">Users</h2>
      {users.isPending && <p>Loading users…</p>}
      {users.isError && <p role="alert">Could not load the users: {describeError(users.error)}.</p>}
      {users.isSuccess && (
        <PageLayout side={<Invitation inviteUser={inviteUser} onInvited={refresh} />}>
          <TableScroll label="Users">
            <table aria-label="Users">
              <thead>
                <tr>
                  <th scope="col">Email</th>
                </tr>
              </thead>
              <tbody>
                {users.data.map((user) => (
                  <tr key={user.id}>
                    <td>{user.email}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        </PageLayout>
      )}
    </section>
  )
}

type InvitationProps = { inviteUser: Props['inviteUser']; onInvited: () => void }

/** Invites a colleague by email, and says they will get an email to sign in. */
function Invitation({ inviteUser, onInvited }: InvitationProps) {
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [invited, setInvited] = useState<string | null>(null)
  const invitation = useMutation({
    mutationFn: (email: string) => inviteUser(email),
    onSuccess: (_user, email) => {
      setEmail('')
      setInvited(email)
      onInvited()
    },
    onError: (error) => {
      const onEmail = emailErrorFrom(error)
      if (onEmail) setEmailError(onEmail)
      else setFormError(`Could not invite them: ${describeError(error)}.`)
    },
  })
  const pending = invitation.isPending

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const trimmed = email.trim()
    setFormError(null)
    setInvited(null)
    if (!trimmed) return setEmailError('Email is required.')
    setEmailError(null)
    invitation.mutate(trimmed)
  }

  return (
    <>
      <form onSubmit={submit} noValidate>
        <p>
          <label htmlFor="invite-email">Email</label>{' '}
          <input
            id="invite-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? 'invite-email-error' : undefined}
          />{' '}
          {emailError && (
            <span className="field-error" id="invite-email-error">
              {emailError}
            </span>
          )}
        </p>
        <button type="submit" disabled={pending}>
          {pending ? 'Inviting…' : 'Invite'}
        </button>
      </form>
      {formError && <p role="alert">{formError}</p>}
      {invited && <p role="status">Invited {invited}: they will get an email to sign in.</p>}
    </>
  )
}
