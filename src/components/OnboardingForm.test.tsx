import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError } from '../api/errors.ts'
import type { NewPartner, OperatorPartner } from '../api/types.ts'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { OnboardingForm } from './OnboardingForm.tsx'

const globex: OperatorPartner = { id: 'p-2', name: 'Globex', memberCount: 0, programs: [] }

function setup(onboard: (partner: NewPartner) => Promise<OperatorPartner> = () => Promise.resolve(globex)) {
  const user = userEvent.setup()
  const onCreated = vi.fn()
  const onboardPartner = vi.fn(onboard)
  renderWithQueries(<OnboardingForm onboardPartner={onboardPartner} onCreated={onCreated} />)

  const type = (label: string, value: string) => user.type(screen.getByLabelText(label), value)
  const submit = () => user.click(screen.getByRole('button', { name: 'Onboard partner' }))

  return { onboardPartner, onCreated, type, submit }
}

function validationError(code: string, field: string, detail: string) {
  return new ApiError(422, [
    { status: 422, code, title: 'Invalid attribute', detail, pointer: `/data/attributes/${field}` },
  ])
}

describe('OnboardingForm', () => {
  it('[FE_6_3] onboards the partner with the trimmed values and reports it once the API confirms', async () => {
    const { onboardPartner, onCreated, type, submit } = setup()

    await type('Partner name', ' Globex ')
    await type('Program name', 'Globex Miles')
    await type('Currency', ' GLOB ')
    await type('First user email', 'hank@globex.com')
    await submit()

    expect(onboardPartner).toHaveBeenCalledWith({
      name: 'Globex',
      programName: 'Globex Miles',
      currency: 'GLOB',
      userEmail: 'hank@globex.com',
    })
    await vi.waitFor(() => expect(onCreated).toHaveBeenCalledWith(globex))
  })

  it('[FE_6_3] requires a name and a currency, and checks the formats, before calling the API', async () => {
    const { onboardPartner, type, submit } = setup()

    await type('Currency', 'glob')
    await type('First user email', 'nope')
    await submit()

    expect(screen.getByText('Name is required.')).toBeInTheDocument()
    expect(screen.getByText('Currency must be 2 to 10 capital letters or digits.')).toBeInTheDocument()
    expect(screen.getByText('Email is not valid.')).toBeInTheDocument()
    expect(screen.getByLabelText('Partner name')).toHaveAttribute('aria-invalid', 'true')
    expect(onboardPartner).not.toHaveBeenCalled()
  })

  it("[FE_6_3] shows the API's validation errors on their fields", async () => {
    const { type, submit } = setup(() =>
      Promise.reject(validationError('taken', 'currency', 'currency is already used')),
    )

    await type('Partner name', 'Globex')
    await type('Currency', 'DEMO')
    await submit()

    expect(await screen.findByText('This currency is already used.')).toBeInTheDocument()
    expect(screen.getByLabelText('Currency')).toHaveAttribute('aria-invalid', 'true')
  })

  it('[FE_6_3] reports an error that is not about a field', async () => {
    const { type, submit } = setup(() => Promise.reject(new NetworkError()))

    await type('Partner name', 'Globex')
    await type('Currency', 'GLOB')
    await submit()

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not onboard the partner')
  })
})
