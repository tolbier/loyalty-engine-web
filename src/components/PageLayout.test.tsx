import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PageLayout } from './PageLayout.tsx'

describe('PageLayout', () => {
  it('[FE_7_10] has no side column without widgets', () => {
    const { container } = render(<PageLayout side={null}>Body</PageLayout>)

    expect(container).toHaveTextContent('Body')
    expect(container.querySelector('.page__side')).not.toBeInTheDocument()
  })

  it('[FE_7_18] puts the lead before the side column and the body', () => {
    const { container } = render(
      <PageLayout lead={<p>Lead</p>} side={<p>Widget</p>}>
        Body
      </PageLayout>,
    )

    const lead = container.querySelector('.page__lead')
    expect(lead).toHaveTextContent('Lead')
    expect(lead?.nextElementSibling).toHaveClass('page__side')
  })

  it('[FE_7_18] keeps the lead before the body without widgets', () => {
    const { container } = render(
      <PageLayout lead={<p>Lead</p>} side={null}>
        Body
      </PageLayout>,
    )

    expect(container).toHaveTextContent('LeadBody')
  })

  it('[FE_8_9] puts the page in the body, and its widgets in a side column before it', () => {
    const { container } = render(<PageLayout side={<p>Widget</p>}>Body</PageLayout>)

    const body = container.querySelector('.page__body')
    const side = container.querySelector('.page__side')
    expect(body).toHaveTextContent('Body')
    expect(side).toContainElement(screen.getByText('Widget'))
    expect(side?.nextElementSibling).toBe(body)
  })
})
