import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/errors.ts'
import type { Operator } from '../api/types.ts'
import { queryKeys } from '../queries/keys.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { NewOperator } from './NewOperator.tsx'
import { Operators } from './Operators.tsx'

const me: Operator = {
  id: 'op-1',
  email: 'op@example.com',
  status: 'active',
  lastSignedInAt: '2026-12-08T09:00:00Z',
  insertedAt: '2026-12-01T09:00:00Z',
}
const grace: Operator = {
  id: 'op-2',
  email: 'grace@example.com',
  status: 'invited',
  lastSignedInAt: null,
  insertedAt: '2026-12-07T09:00:00Z',
}

function setupList({
  operators = [me, grace],
  revokeOperator = () => Promise.resolve(),
}: {
  operators?: Operator[]
  revokeOperator?: (id: string) => Promise<void>
} = {}) {
  const user = userEvent.setup()
  const list = vi.fn(() => Promise.resolve(operators))
  const revoke = vi.fn(revokeOperator)
  const { client } = renderWithQueries(
    <MemoryRouter initialEntries={['/operators']}>
      <Routes>
        <Route
          path="/operators"
          element={<Operators listOperators={list} revokeOperator={revoke} currentUserId="op-1" />}
        />
        <Route path="/operators/new" element={<p>The invitation</p>} />
      </Routes>
    </MemoryRouter>,
  )
  return { user, list, revoke, client }
}

describe('Operators', () => {
  it('[FE_8_18] lists the operators with their status, last sign-in, and when they were added', async () => {
    setupList()

    const table = await screen.findByRole('table', { name: 'Operators' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows[0]).toHaveTextContent('op@example.com')
    expect(rows[0]).toHaveTextContent('Active')
    expect(rows[0]).toHaveTextContent('You')
    expect(rows[1]).toHaveTextContent('grace@example.com')
    expect(rows[1]).toHaveTextContent('Invited')
    expect(rows[1]).toHaveTextContent('Never')
  })

  it('[FE_8_18] opens the invitation on its own page', async () => {
    const { user } = setupList()

    await user.click(await screen.findByRole('link', { name: 'Invite operator' }))

    expect(screen.getByText('The invitation')).toBeInTheDocument()
  })

  it('[FE_8_18] revokes another operator after a confirmation, and never offers to revoke oneself', async () => {
    const { user, revoke, list } = setupList()

    await screen.findByRole('table', { name: 'Operators' })
    expect(screen.queryByRole('button', { name: 'Revoke op@example.com' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Revoke grace@example.com' }))
    expect(revoke).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Yes, revoke grace@example.com' }))

    expect(revoke).toHaveBeenCalledWith('op-2')
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
  })

  it('[FE_8_18] cancels a revocation', async () => {
    const { user, revoke } = setupList()

    await user.click(await screen.findByRole('button', { name: 'Revoke grace@example.com' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(revoke).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Revoke grace@example.com' })).toBeInTheDocument()
  })

  it('[FE_8_18] says why a revocation failed', async () => {
    const { user } = setupList({
      revokeOperator: () =>
        Promise.reject(
          new ApiError(409, [{ status: 409, code: 'operator_self_revocation', title: 'Conflict' }]),
        ),
    })

    await user.click(await screen.findByRole('button', { name: 'Revoke grace@example.com' }))
    await user.click(screen.getByRole('button', { name: 'Yes, revoke grace@example.com' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not revoke them: you cannot revoke yourself.',
    )
  })
})

function setupNew(inviteOperator: (email: string) => Promise<Operator> = () => Promise.resolve(grace)) {
  const user = userEvent.setup()
  const invite = vi.fn(inviteOperator)
  const { client } = renderWithQueries(
    <MemoryRouter initialEntries={['/operators/new']}>
      <Routes>
        <Route path="/operators" element={<p>The operators</p>} />
        <Route path="/operators/new" element={<NewOperator inviteOperator={invite} />} />
      </Routes>
    </MemoryRouter>,
  )
  client.setQueryData(queryKeys.operator.operators, [me])
  return { user, invite, client }
}

describe('NewOperator', () => {
  it('[FE_8_18] invites an operator by email, says they will get an email, and refreshes the list', async () => {
    const { user, invite, client } = setupNew()

    await user.type(screen.getByLabelText('Email'), ' grace@example.com ')
    await user.click(screen.getByRole('button', { name: 'Invite' }))

    expect(invite).toHaveBeenCalledWith('grace@example.com')
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Invited grace@example.com: they will get an email to sign in.',
    )
    expect(screen.getByLabelText('Email')).toHaveValue('')
    expect(client.getQueryState(queryKeys.operator.operators)?.isInvalidated).toBe(true)
  })

  it('[FE_8_18] shows the API’s email error beside the field, and requires an email', async () => {
    const { user, invite } = setupNew(() =>
      Promise.reject(
        new ApiError(422, [
          {
            status: 422,
            code: 'taken',
            title: 'Unprocessable',
            detail: 'email is already used',
            pointer: '/data/attributes/email',
          },
        ]),
      ),
    )

    await user.click(screen.getByRole('button', { name: 'Invite' }))
    expect(screen.getByText('Email is required.')).toBeInTheDocument()
    expect(invite).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('Email'), 'ada@acme.com')
    await user.click(screen.getByRole('button', { name: 'Invite' }))

    expect(await screen.findByText('email is already used')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
  })

  it('[FE_8_18] goes back to the operators', async () => {
    const { user } = setupNew()

    await user.click(screen.getByRole('link', { name: 'Back to operators' }))

    expect(screen.getByText('The operators')).toBeInTheDocument()
  })
})
