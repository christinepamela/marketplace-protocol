/**
 * D66: the order timeline names who changed a status instead of printing the
 * first 30 characters of `changed_by`.
 *
 * Two layers are checked. `describeActor` is the mapping itself, driven with
 * the values the protocol really stores: DIDs in the `did:rangkai:<uuid>` form
 * the identity check enforces, the six `system:` actors D69 introduced, and the
 * plain `system` that older rows hold. `OrderTimeline` is then rendered with a
 * history shaped like the API's (`OrderStatusChange`), so the mapping is proven
 * to reach the page and nothing else in the timeline was lost.
 */

import { render, screen } from '@testing-library/react'
import OrderTimeline from '@/components/orders/OrderTimeline'
import {
  AUTOMATION_LABELS,
  AUTOMATIC_LABEL,
  describeActor,
  shortenDid,
  type OrderParties,
} from '@/lib/utils/order-actor'
import type { OrderStatusChange } from '@rangkai/sdk'

// DIDs in the form `identities.did` is checked against:
// `^did:rangkai:[a-f0-9-]{36}$`.
const BUYER = 'did:rangkai:7c1e2a4b-5d6f-4a8b-9c0d-1e2f3a4b5c6d'
const VENDOR = 'did:rangkai:a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d'
const PROVIDER = 'did:rangkai:f0e1d2c3-b4a5-4968-8778-695a4b3c2d1e'
const ARBITER = 'did:rangkai:11223344-5566-4778-8999-aabbccddeeff'

const parties: OrderParties = {
  buyerDid: BUYER,
  vendorDid: VENDOR,
  logisticsProviderId: PROVIDER,
}

describe('describeActor', () => {
  it('names the buyer, the seller and the logistics provider', () => {
    expect(describeActor(BUYER, parties)).toBe('Buyer')
    expect(describeActor(VENDOR, parties)).toBe('Seller')
    expect(describeActor(PROVIDER, parties)).toBe('Logistics provider')
  })

  it('does not call an order with no logistics provider a provider change', () => {
    const withoutProvider: OrderParties = {
      buyerDid: BUYER,
      vendorDid: VENDOR,
      logisticsProviderId: undefined,
    }

    const label = describeActor(PROVIDER, withoutProvider)

    expect(label).not.toBe('Logistics provider')
    expect(label).toBe(shortenDid(PROVIDER))
  })

  const automationCases: Array<[string, string]> = [
    ['system:stripe', 'Automatic (Stripe)'],
    ['system:btcpay', 'Automatic (BTCPay)'],
    ['system:bitcoin-monitor', 'Automatic (Bitcoin monitor)'],
    ['system:bitcoin-route', 'Automatic (Bitcoin payment check)'],
    ['system:tracking', 'Automatic (delivery tracking)'],
    ['system:dispute', 'Automatic (dispute)'],
  ]

  it.each(automationCases)('names %s', (changedBy, expected) => {
    expect(describeActor(changedBy, parties)).toBe(expected)
  })

  it('knows exactly the six actors D69 writes, and no others', () => {
    expect(Object.keys(AUTOMATION_LABELS).sort()).toEqual(
      automationCases.map(([changedBy]) => changedBy.replace('system:', '')).sort()
    )
  })

  it('reads a row written before D69 as plain Automatic', () => {
    expect(describeActor('system', parties)).toBe(AUTOMATIC_LABEL)
  })

  it('reads an unknown system suffix as Automatic, not as the raw value', () => {
    expect(describeActor('system:someone-new', parties)).toBe(AUTOMATIC_LABEL)
  })

  it('shortens an unrecognised DID from the end, so two of them differ', () => {
    const arbiter = describeActor(ARBITER, parties)
    const other = describeActor('did:rangkai:99887766-5544-4332-2110-ffeeddccbbaa', parties)

    expect(arbiter).toBe(`did:...${ARBITER.slice(-8)}`)
    expect(arbiter).not.toBe(other)
  })

  it('reads an actor who is both buyer and vendor as Buyer', () => {
    const selfOrder: OrderParties = { buyerDid: BUYER, vendorDid: BUYER }

    expect(describeActor(BUYER, selfOrder)).toBe('Buyer')
  })
})

describe('OrderTimeline', () => {
  const history: OrderStatusChange[] = [
    {
      orderId: 'order-1',
      fromStatus: 'payment_pending',
      toStatus: 'paid',
      changedBy: 'system:stripe',
      timestamp: new Date('2026-11-30T10:00:00Z'),
    },
    {
      orderId: 'order-1',
      fromStatus: 'paid',
      toStatus: 'confirmed',
      changedBy: VENDOR,
      timestamp: new Date('2026-12-01T10:00:00Z'),
    },
    {
      orderId: 'order-1',
      fromStatus: 'confirmed',
      toStatus: 'shipped',
      changedBy: 'system:tracking',
      timestamp: new Date('2026-12-02T10:00:00Z'),
    },
    {
      orderId: 'order-1',
      fromStatus: 'shipped',
      toStatus: 'delivered',
      changedBy: BUYER,
      reason: 'Received in good order',
      timestamp: new Date('2026-12-03T10:00:00Z'),
    },
  ]

  it('renders each change with the actor named, not the DID', () => {
    render(<OrderTimeline history={history} order={parties} />)

    expect(screen.getByText('By: Seller')).toBeInTheDocument()
    expect(screen.getByText('By: Buyer')).toBeInTheDocument()
    expect(screen.getByText('By: Automatic (Stripe)')).toBeInTheDocument()
    expect(screen.getByText('By: Automatic (delivery tracking)')).toBeInTheDocument()
    expect(screen.queryByText(/By: did:/)).not.toBeInTheDocument()
  })

  it('keeps the full DID as a tooltip, for an arbitrator reading the page', () => {
    render(<OrderTimeline history={history} order={parties} />)

    expect(screen.getByTitle(VENDOR)).toHaveTextContent('By: Seller')
    expect(screen.getByTitle(BUYER)).toBeInTheDocument()
  })

  it('still shows the status, the time and the reason', () => {
    render(<OrderTimeline history={history} order={parties} />)

    expect(screen.getByText('Delivered')).toBeInTheDocument()
    expect(screen.getByText('"Received in good order"')).toBeInTheDocument()
    expect(screen.getByText(/Dec 1, 2026/)).toBeInTheDocument()
  })

  it('renders a DID that is none of the order parties as a shortened DID', () => {
    const disputed: OrderStatusChange[] = [
      {
        orderId: 'order-1',
        fromStatus: 'delivered',
        toStatus: 'completed',
        changedBy: ARBITER,
        timestamp: new Date('2026-12-04T10:00:00Z'),
      },
    ]

    render(<OrderTimeline history={disputed} order={parties} />)

    expect(screen.getByText(`By: ${shortenDid(ARBITER)}`)).toBeInTheDocument()
  })

  it('shows no actor line when the log row has no changedBy', () => {
    const anonymous: OrderStatusChange[] = [
      {
        orderId: 'order-1',
        fromStatus: 'payment_pending',
        toStatus: 'cancelled',
        changedBy: '',
        timestamp: new Date('2026-12-05T10:00:00Z'),
      },
    ]

    render(<OrderTimeline history={anonymous} order={parties} />)

    expect(screen.getByText('Cancelled')).toBeInTheDocument()
    expect(screen.queryByText(/^By: /)).not.toBeInTheDocument()
  })
})
