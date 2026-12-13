import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { renderWithQueries } from '../test/renderWithQueries.tsx'
import { ApiKeysHelp } from './ApiKeysHelp.tsx'

function setup() {
  const user = userEvent.setup()
  renderWithQueries(
    <MemoryRouter initialEntries={['/api-keys/help']}>
      <Routes>
        <Route path="/api-keys" element={<p>The keys</p>} />
        <Route path="/api-keys/help" element={<ApiKeysHelp />} />
      </Routes>
    </MemoryRouter>,
  )
  return { user }
}

describe('ApiKeysHelp', () => {
  it('[FE_8_14] goes back to the keys', async () => {
    const { user } = setup()

    await user.click(screen.getByRole('link', { name: 'Back to API keys' }))

    expect(await screen.findByText('The keys')).toBeInTheDocument()
  })

  it("[FE_10_3] shows the curl examples of the partner's API with a key to fill in", () => {
    setup()

    const examples = screen.getByRole('region', { name: 'Call the API' })
    expect(examples).toHaveTextContent('export LOYALTY_API_KEY=your-api-key')
    expect(examples).toHaveTextContent('export LOYALTY_API=http://api.test')
    expect(examples).toHaveTextContent('curl -X POST "$LOYALTY_API/api/v1/wallets/$WALLET_ID/earn"')
    expect(examples.querySelectorAll('summary')).toHaveLength(5)
  })
})
