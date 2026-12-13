import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/errors.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { AddEmailForm } from './AddEmailForm.tsx'

function setup(addOwnEmail: (email: string) => Promise<void>) {
  const user = userEvent.setup()
  renderWithQueries(<AddEmailForm addOwnEmail={addOwnEmail} />)
  return { user }
}

async function add(user: ReturnType<typeof userEvent.setup>, email: string) {
  if (email) await user.type(screen.getByLabelText('Email'), email)
  await user.click(screen.getByRole('button', { name: 'Send verification link' }))
}

describe('AddEmailForm', () => {
  it('[FE_9_3] requires an email without asking the API', async () => {
    const addOwnEmail = vi.fn(() => Promise.resolve())
    const { user } = setup(addOwnEmail)

    await add(user, '')

    expect(screen.getByText('Email is required.')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(addOwnEmail).not.toHaveBeenCalled()
  })

  it("[FE_9_3] shows the API's error on the email field", async () => {
    const error = new ApiError(422, [
      {
        status: 422,
        code: 'invalid_format',
        title: 'Invalid attribute',
        detail: 'email has an invalid format',
        pointer: '/data/attributes/email',
      },
    ])
    const { user } = setup(() => Promise.reject(error))

    await add(user, 'ada')

    expect(await screen.findByText('email has an invalid format')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-describedby', 'add-email-error')
  })

  it('[FE_9_3] says to wait when too many links were requested', async () => {
    const error = new ApiError(429, [{ status: 429, code: 'too_many_requests', title: 'Too Many Requests' }])
    const { user } = setup(() => Promise.reject(error))

    await add(user, 'ada@work.example')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many links were requested. Try again later.',
    )
  })

  it('[FE_11_4] sends the trimmed email and says a link was sent to it', async () => {
    const addOwnEmail = vi.fn(() => Promise.resolve())
    const { user } = setup(addOwnEmail)

    await add(user, ' ada@work.example ')

    expect(await screen.findByRole('status')).toHaveTextContent(
      'We sent a link to ada@work.example. Open it to add its points to your wallet. It works once, for a limited time.',
    )
    expect(addOwnEmail).toHaveBeenCalledWith('ada@work.example')
    expect(screen.getByLabelText('Email')).toHaveValue('')
  })
})
