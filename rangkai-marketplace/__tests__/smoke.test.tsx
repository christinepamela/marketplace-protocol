/**
 * B51 smoke test: proves the runner is wired up by rendering a real component.
 * OrderStatus takes only props (no API, no context, no router), so nothing here
 * depends on the network or on a live backend.
 */

import { render, screen } from '@testing-library/react'
import OrderStatus from '@/components/orders/OrderStatus'

describe('rangkai-marketplace test runner', () => {
  it('renders the order status badge', () => {
    render(<OrderStatus status="shipped" />)

    expect(screen.getByText('Shipped')).toBeInTheDocument()
  })
})
