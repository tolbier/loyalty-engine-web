import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { PartnerUser } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { PartnerUsers } from './PartnerUsers.tsx'

const ada: PartnerUser = { id: 'u-1', email: 'ada@acme.com', roles: ['partner_user'] }
const lin: PartnerUser = { id: 'u-2', email: 'lin@acme.com', roles: ['partner_user'] }

const taken = new ApiError(422, [
  {
    status: 422,
    code: 'taken',
    title: 'Invalid attribute',
    detail: 'email is already used',
    pointer: '/data/attributes/email',
  },
])

function setup({
  listPartnerUsers = () => Promise.resolve([ada]),
  inviteUser = () => Promise.resolve(lin),
}: {
  listPartnerUsers?: () => Promise<PartnerUser[]>
  inviteUser?: (email: string) => Promise<PartnerUser>
} = {}) {
  const user = userEvent.setup()
  const list = vi.fn(listPartnerUsers)
  const invite = vi.fn(inviteUser)
  renderWithQueries(<PartnerUsers listPartnerUsers={list} inviteUser={invite} />)
  return { user, list, invite }
}

const emails = async () =>
  within(await screen.findByRole('table', { name: 'Users' }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.querySelector('td')?.textContent)

describe('PartnerUsers', () => {
  it("[FE_6_12] lists the partner's users", async () => {
    setup({ listPartnerUsers: () => Promise.resolve([ada, lin]) })

    expect(await emails()).toEqual(['ada@acme.com', 'lin@acme.com'])
  })

  it('[FE_6_12] invites a colleague, says they will get an email, and reloads the list', async () => {
    const users = [ada]
    const { user, list, invite } = setup({
      listPartnerUsers: () => Promise.resolve([...users]),
      inviteUser: (email) => {
        users.push({ ...lin, email })
        return Promise.resolve(lin)
      },
    })
    await emails()

    await user.type(screen.getByLabelText('Email'), ' lin@acme.com ')
    await user.click(screen.getByRole('button', { name: 'Invite' }))

    expect(invite).toHaveBeenCalledWith('lin@acme.com')
    expect(await screen.findByRole('status')).toHaveTextContent('Invited lin@acme.com')
    expect(screen.getByLabelText('Email')).toHaveValue('')
    expect(await screen.findByText('lin@acme.com', { selector: 'td' })).toBeInTheDocument()
    expect(list).toHaveBeenCalledTimes(2)
  })

  it('[FE_6_12] needs an email before sending anything', async () => {
    const { user, invite } = setup()
    await emails()

    await user.click(screen.getByRole('button', { name: 'Invite' }))

    expect(screen.getByText('Email is required.')).toBeInTheDocument()
    expect(invite).not.toHaveBeenCalled()
  })

  it('[FE_6_12] shows an email the API rejects on its field', async () => {
    const { user } = setup({ inviteUser: () => Promise.reject(taken) })
    await emails()

    await user.type(screen.getByLabelText('Email'), 'ada@acme.com')
    await user.click(screen.getByRole('button', { name: 'Invite' }))

    expect(await screen.findByText('email is already used')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
  })

  it('[FE_6_12] says so when the users cannot be loaded', async () => {
    setup({ listPartnerUsers: () => Promise.reject(new NetworkError()) })

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the users')
  })
})
