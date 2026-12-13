import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { Member, NewEnrolment } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { EnrolmentForm } from './EnrolmentForm.tsx'

const ada: Member = { id: 'ada', name: 'Ada Lovelace', email: 'ada@example.com', wallets: [] }

function setup(enrolMember: (member: NewEnrolment) => Promise<Member> = () => Promise.resolve(ada)) {
  const user = userEvent.setup()
  const onCreated = vi.fn()
  const onView = vi.fn()
  const create = vi.fn(enrolMember)
  renderWithQueries(<EnrolmentForm enrolMember={create} onCreated={onCreated} onView={onView} />)

  const fill = async (name: string, email: string, reference = 'C-1') => {
    if (reference) await user.type(screen.getByLabelText('Customer reference'), reference)
    if (name) await user.type(screen.getByLabelText('Name'), name)
    if (email) await user.type(screen.getByLabelText('Email'), email)
  }
  const submit = () => user.click(screen.getByRole('button', { name: 'Enrol customer' }))

  return { user, create, onCreated, onView, fill, submit }
}

function validationError(code: string, field: string, detail: string) {
  return new ApiError(422, [
    { status: 422, code, title: 'Invalid attribute', detail, pointer: `/data/attributes/${field}` },
  ])
}

describe('EnrolmentForm', () => {
  it('[FE_1_7] checks required fields before sending anything', async () => {
    const { create, submit } = setup()

    await submit()

    expect(screen.getByLabelText('Customer reference')).toHaveAccessibleDescription(
      'Customer reference is required.',
    )
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Name is required.')
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Email is required.')
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'true')
    expect(create).not.toHaveBeenCalled()
  })

  it('[FE_1_7] checks the email format and the name length before sending anything', async () => {
    const { create, fill, submit } = setup()

    await fill('x'.repeat(101), 'ada@example')
    await submit()

    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Name must be at most 100 characters.')
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Email is not valid.')
    expect(create).not.toHaveBeenCalled()
  })

  it('[FE_1_7] shows the detail of other API validation errors on their fields', async () => {
    const { fill, submit } = setup(() =>
      Promise.reject(validationError('too_long', 'name', 'name is too long')),
    )

    await fill('Ada', 'ada@example.com')
    await submit()

    expect(await screen.findByText('name is too long')).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('name is too long')
  })

  it('[FE_1_8] shows a customer reference the partner already uses on its field', async () => {
    const { fill, submit } = setup(() =>
      Promise.reject(validationError('taken', 'customerReference', 'customerReference is already used')),
    )

    await fill('Ada Lovelace', 'ada@example.com')
    await submit()

    expect(await screen.findByLabelText('Customer reference')).toHaveAccessibleDescription(
      'This customer reference is already used.',
    )
  })

  it('[FE_5_4] enrols the customer with the trimmed values and reports it once the API confirms', async () => {
    const { create, onCreated, fill, submit } = setup()

    await fill('  Ada Lovelace ', ' ada@example.com ', ' C-1 ')
    await submit()

    expect(create).toHaveBeenCalledWith({
      customerReference: 'C-1',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    })
    expect(await screen.findByText('Ada Lovelace was enrolled.')).toBeInTheDocument()
    expect(onCreated).toHaveBeenCalledWith(ada)
    expect(screen.getByLabelText('Name')).toHaveValue('')
    expect(screen.getByLabelText('Email')).toHaveValue('')
    expect(screen.getByLabelText('Customer reference')).toHaveValue('')
  })

  it('[FE_5_4] opens the enrolled member', async () => {
    const { user, onView, fill, submit } = setup()

    await fill('Ada Lovelace', 'ada@example.com')
    await submit()
    await user.click(await screen.findByRole('button', { name: 'View Ada Lovelace' }))

    expect(onView).toHaveBeenCalledWith('ada')
  })

  it('[FE_5_4] disables the button while the request is pending, so it cannot be sent twice', async () => {
    const { create, fill, submit } = setup(() => new Promise(() => {}))

    await fill('Ada Lovelace', 'ada@example.com')
    await submit()

    expect(screen.getByRole('button', { name: 'Enrolling…' })).toBeDisabled()
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('[FE_5_4] says on the email field that the partner already enrolled the customer, keeping the values', async () => {
    const { fill, submit } = setup(() =>
      Promise.reject(validationError('taken', 'email', 'email has already been taken')),
    )

    await fill('Ada Lovelace', 'ada@example.com')
    await submit()

    expect(await screen.findByText('This customer is already enrolled.')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('This customer is already enrolled.')
    expect(screen.getByLabelText('Name')).toHaveValue('Ada Lovelace')
  })

  it('[FE_5_4] shows other failures as a form error', async () => {
    const { fill, submit } = setup(() => Promise.reject(new NetworkError()))

    await fill('Ada Lovelace', 'ada@example.com')
    await submit()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not enrol the customer: the API could not be reached.',
    )
    expect(screen.getByRole('button', { name: 'Enrol customer' })).toBeEnabled()
  })

  it('[FE_5_4] shows a validation error for a field the form does not know as a form error', async () => {
    const { fill, submit } = setup(() =>
      Promise.reject(validationError('invalid', 'nickname', 'nickname is invalid')),
    )

    await fill('Ada Lovelace', 'ada@example.com')
    await submit()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not enrol the customer: the API answered 422.',
    )
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-invalid')
  })

  it('[FE_5_4] clears previous errors when the customer is then enrolled', async () => {
    const create = vi
      .fn<(member: NewEnrolment) => Promise<Member>>()
      .mockRejectedValueOnce(validationError('taken', 'email', 'email has already been taken'))
      .mockResolvedValueOnce(ada)
    const { user, fill, submit } = setup(create)

    await fill('Ada Lovelace', 'ada@example.com')
    await submit()
    expect(await screen.findByText('This customer is already enrolled.')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Email'))
    await user.type(screen.getByLabelText('Email'), 'ada2@example.com')
    await submit()

    expect(await screen.findByText('Ada Lovelace was enrolled.')).toBeInTheDocument()
    expect(screen.queryByText('This customer is already enrolled.')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Email')).not.toHaveAttribute('aria-invalid')
  })
})
