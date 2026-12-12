/**
 * D66: who changed an order's status, in words.
 *
 * `order_status_log.changed_by` holds whatever the caller passed. Since D57
 * that is the actor's DID when a person acted, and since D69 a prefixed actor
 * when an automation did (`system:stripe` and the five others below); rows
 * written before D69 hold a plain `system`. The protocol keeps sending the
 * stored value, because an arbitrator may need the full DID: naming it is the
 * marketplace's job, and only the marketplace knows which DID is the buyer, the
 * seller or the logistics provider for the order it is showing.
 */

import type { Order } from '@rangkai/sdk'

/**
 * The order fields that say which DID belongs to which party. A narrower type
 * than `Order` so a caller cannot pass an order-shaped object with the fields
 * missing and get every actor labelled as an unknown DID.
 */
export type OrderParties = Pick<
  Order,
  'buyerDid' | 'vendorDid' | 'logisticsProviderId'
>

/**
 * The `system:<name>` actors the protocol writes (D69), and what each one did.
 * These are the six prefixes named in `layer2-transaction/types.ts`; a suffix
 * not listed here is shown as plain "Automatic" rather than echoed back at a
 * reader, so a new automation reads oddly but never leaks a raw value into the
 * page.
 */
export const AUTOMATION_LABELS: Record<string, string> = {
  stripe: 'Automatic (Stripe)',
  btcpay: 'Automatic (BTCPay)',
  'bitcoin-monitor': 'Automatic (Bitcoin monitor)',
  'bitcoin-route': 'Automatic (Bitcoin payment check)',
  tracking: 'Automatic (delivery tracking)',
  dispute: 'Automatic (dispute)',
}

/** The label for any `system` actor: no person acted. */
export const AUTOMATIC_LABEL = 'Automatic'

const SYSTEM_PREFIX = 'system:'

/**
 * Shorten a DID for display from the end, so two of them stay distinguishable.
 * The first characters are identical for every Rangkai DID, which is why
 * slicing from the front showed the same text for every actor.
 */
export function shortenDid(did: string): string {
  const tail = did.slice(-8)
  return did.startsWith('did:') ? `did:...${tail}` : `...${tail}`
}

/**
 * A readable name for one `changedBy` value:
 *
 * - the order's buyer, seller or logistics provider, when the DID is one of
 *   theirs (checked in that order, so a buyer who is also the vendor of the
 *   same order reads as Buyer);
 * - "Automatic" or "Automatic (<what>)" for a `system` actor;
 * - a shortened DID for anyone else, because guessing a role would be worse
 *   than showing that the actor is not a party to this order.
 *
 * `changedBy` is expected to be a non-empty string; callers render nothing when
 * it is missing.
 */
export function describeActor(changedBy: string, order: OrderParties): string {
  if (changedBy === order.buyerDid) return 'Buyer'
  if (changedBy === order.vendorDid) return 'Seller'
  if (order.logisticsProviderId && changedBy === order.logisticsProviderId) {
    return 'Logistics provider'
  }
  if (changedBy === 'system') return AUTOMATIC_LABEL
  if (changedBy.startsWith(SYSTEM_PREFIX)) {
    return AUTOMATION_LABELS[changedBy.slice(SYSTEM_PREFIX.length)] ?? AUTOMATIC_LABEL
  }
  return shortenDid(changedBy)
}
