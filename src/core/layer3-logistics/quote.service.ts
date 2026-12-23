// Layer 3: Logistics Coordination - Quote Service
// Path: src/core/layer3-logistics/quote.service.ts

import { SupabaseClient } from '@supabase/supabase-js';
import {
  ShippingQuote,
  QuoteRequest,
  SubmitQuoteInput,
  QuoteWithProvider,
} from './types';

/**
 * D39: a quote request refused for a client-side reason (bad input, a missing
 * row, a wrong state), not a database failure. The code names the HTTP status
 * the API should answer, in the same RKxxx style as DisputeError: RK400 bad
 * request, RK404 missing row, RK409 conflict. Database failures stay plain
 * Error, so they still reach the client as 500.
 */
export type QuoteErrorCode = 'RK400' | 'RK404' | 'RK409';

export class QuoteError extends Error {
  readonly code: QuoteErrorCode;

  constructor(code: QuoteErrorCode, message: string) {
    super(message);
    this.name = 'QuoteError';
    this.code = code;
  }
}

export class QuoteService {
  constructor(private supabase: SupabaseClient) {}

  /**
   * Request quotes from providers
   * Validates that order is in correct state (payment_confirmed)
   * Returns the order ID which providers can use to submit quotes
   */
  async requestQuotes(request: QuoteRequest): Promise<string> {
    // Verify order exists and is in correct state
    const { data: order, error: orderError } = await this.supabase
      .from('orders')
      .select('*')
      .eq('id', request.order_id)
      .single();

    if (orderError) {
      if (orderError.code === 'PGRST116') {
        throw new QuoteError('RK404', 'Order not found');
      }
      throw new Error(`Failed to get order: ${orderError.message}`);
    }
    if (!order) {
      throw new QuoteError('RK404', 'Order not found');
    }

    if (order.status !== 'paid') {
      throw new QuoteError('RK409', 'Order must be paid before requesting quotes');
    }

    // Validate request data
    if (request.weight_kg <= 0) {
      throw new QuoteError('RK400', 'Weight must be greater than 0');
    }

    if (request.dimensions_cm.length <= 0 || 
        request.dimensions_cm.width <= 0 || 
        request.dimensions_cm.height <= 0) {
      throw new QuoteError('RK400', 'All dimensions must be greater than 0');
    }

    // In a real implementation, you might store the quote request
    // in a separate table and notify providers via webhook/event
    // For now, we just return the order ID for providers to respond to
    // (order was confirmed to exist above, so this is safe)
    return request.order_id!;
  }

  /**
   * Provider submits a quote for an order
   * Quote expires after specified hours
   */
  async submitQuote(input: SubmitQuoteInput): Promise<ShippingQuote> {
    const isProductQuote = !!input.product_id;
    const isOrderQuote = !!input.order_id;

    // Validate pricing (must have either sats or fiat)
    if (!input.price_sats && !input.price_fiat) {
      throw new QuoteError('RK400', 'Must provide either price_sats or price_fiat');
    }

    // Verify provider exists
    const { data: provider, error: providerError } = await this.supabase
      .from('logistics_providers')
      .select('*')
      .eq('id', input.provider_id)
      .single();

    if (providerError) {
      if (providerError.code === 'PGRST116') {
        throw new QuoteError('RK404', 'Provider not found');
      }
      throw new Error(`Failed to get provider: ${providerError.message}`);
    }
    if (!provider) {
      throw new QuoteError('RK404', 'Provider not found');
    }

    if (isOrderQuote) {
      // Order-level quote: verify order exists and is confirmed
      const { data: order, error: orderError } = await this.supabase
        .from('orders')
        .select('*')
        .eq('id', input.order_id)
        .single();

      if (orderError) {
        if (orderError.code === 'PGRST116') {
          throw new QuoteError('RK404', 'Order not found');
        }
        throw new Error(`Failed to get order: ${orderError.message}`);
      }
      if (!order) {
        throw new QuoteError('RK404', 'Order not found');
      }

      if (order.status !== 'confirmed') {
        throw new QuoteError('RK409', 'Can only quote for confirmed orders');
      }

      // Check if provider already has a pending quote for this order
      const { data: existingQuote } = await this.supabase
        .from('shipping_quotes')
        .select('id')
        .eq('order_id', input.order_id)
        .eq('provider_id', input.provider_id)
        .eq('status', 'pending')
        .maybeSingle();

      if (existingQuote) {
        throw new QuoteError('RK409', 'Provider already has a pending quote for this order');
      }
    }

    if (isProductQuote) {
      // Product-level quote: verify product exists
      const { data: product, error: productError } = await this.supabase
        .from('products')
        .select('id')
        .eq('id', input.product_id)
        .single();

      if (productError) {
        if (productError.code === 'PGRST116') {
          throw new QuoteError('RK404', 'Product not found');
        }
        throw new Error(`Failed to get product: ${productError.message}`);
      }
      if (!product) {
        throw new QuoteError('RK404', 'Product not found');
      }

      // Check if provider already has a pending quote for this product
      const { data: existingQuote } = await this.supabase
        .from('shipping_quotes')
        .select('id')
        .eq('product_id', input.product_id)
        .eq('provider_id', input.provider_id)
        .eq('status', 'pending')
        .maybeSingle();

      if (existingQuote) {
        throw new QuoteError('RK409', 'Provider already has a pending quote for this product');
      }
    }

    // Product quotes are valid 30 days by default; order quotes use valid_hours
    const validUntil = new Date();
    if (isProductQuote) {
      validUntil.setDate(validUntil.getDate() + 30);
    } else {
      validUntil.setHours(validUntil.getHours() + (input.valid_hours || 24));
    }

    // Create quote
    // D35: context distinguishes seller standing quotes (shown to all buyers)
    // from buyer RFQ accepts (only relevant to that buyer's checkout session).
    // Buyer RFQ quotes are product-scoped and created from a quote_requests row
    // where requester_did is not the product's vendor. All other quotes default
    // to seller_standing.
    const context = 'seller_standing'; // submitQuote() is always seller context
    // (buyer RFQ accepts go through acceptQuote(), not submitQuote)

    const { data: quote, error } = await this.supabase
      .from('shipping_quotes')
      .insert({
        order_id: input.order_id || null,
        product_id: input.product_id || null,
        quote_type: isProductQuote ? 'product' : 'order',
        provider_id: input.provider_id,
        method: input.method,
        price_sats: input.price_sats || null,
        price_fiat: input.price_fiat || null,
        currency: input.currency || 'USD',
        estimated_days: input.estimated_days,
        insurance_included: input.insurance_included,
        valid_until: validUntil.toISOString(),
        context,
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to submit quote: ${error.message}`);
    }

    return quote;
  }

  /**
   * Seller submits their own shipping estimate for a product (D24 — S38).
   * No provider involved: provider_id is null, is_seller_estimate is true.
   * Goes straight to accepted (seller is both author and accepter) with
   * context seller_standing, so the product page and cart pick it up through
   * the exact same query path as a real accepted quote. Always displays as
   * 'estimated', never 'firm' — see getAcceptedQuoteForProduct().
   * Superseded automatically when the seller accepts a real provider quote
   * (see acceptQuote). Ownership is verified at the route layer.
   */
  async submitSellerEstimate(input: {
    product_id: string;
    price_fiat: number;
    currency?: string;
    estimated_days?: number;
    method?: string;
  }): Promise<ShippingQuote> {
    if (!input.price_fiat || input.price_fiat <= 0) {
      throw new QuoteError('RK400', 'Estimate price must be greater than 0');
    }

    // Verify product exists
    const { data: product, error: productError } = await this.supabase
      .from('products')
      .select('id')
      .eq('id', input.product_id)
      .single();

    if (productError) {
      if (productError.code === 'PGRST116') {
        throw new QuoteError('RK404', 'Product not found');
      }
      throw new Error(`Failed to get product: ${productError.message}`);
    }
    if (!product) {
      throw new QuoteError('RK404', 'Product not found');
    }

    // Block if the product already has an accepted standing quote —
    // a real provider quote always outranks a seller estimate, and two
    // estimates make no sense. The D29 unique index enforces this at the
    // schema level too; this check just gives a readable error first.
    const { data: existingAccepted } = await this.supabase
      .from('shipping_quotes')
      .select('id, is_seller_estimate')
      .eq('product_id', input.product_id)
      .eq('status', 'accepted')
      .eq('context', 'seller_standing')
      .maybeSingle();

    if (existingAccepted) {
      throw new QuoteError(
        'RK409',
        existingAccepted.is_seller_estimate
          ? 'This product already has a seller estimate'
          : 'This product already has an accepted provider quote'
      );
    }

    // valid_until is meaningless for a seller estimate (it displays as
    // 'estimated' regardless) but the column is required — set it far out
    // so expiry logic never touches it.
    const validUntil = new Date();
    validUntil.setFullYear(validUntil.getFullYear() + 1);

    const { data: quote, error } = await this.supabase
      .from('shipping_quotes')
      .insert({
        order_id: null,
        product_id: input.product_id,
        quote_type: 'product',
        provider_id: null,
        is_seller_estimate: true,
        method: input.method || 'standard',
        price_sats: null,
        price_fiat: input.price_fiat,
        currency: input.currency || 'USD',
        estimated_days: input.estimated_days || null,
        insurance_included: false,
        valid_until: validUntil.toISOString(),
        status: 'accepted',
        context: 'seller_standing',
      })
      .select()
      .single();

    if (error) {
      // D39: a 23505 here is the D29 partial unique index
      // (one_accepted_standing_quote_per_product), a conflict; other database
      // errors stay plain Error (500).
      if (error.code === '23505') {
        throw new QuoteError('RK409', 'This product already has an accepted standing quote');
      }
      throw new Error(`Failed to submit seller estimate: ${error.message}`);
    }

    return quote;
  }

  /**
   * Get all active quotes for an order
   * Only returns pending quotes that haven't expired
   */
  async getQuotesForOrder(orderId: string): Promise<ShippingQuote[]> {
    const now = new Date().toISOString();

    const { data, error } = await this.supabase
      .from('shipping_quotes')
      .select('*')
      .eq('order_id', orderId)
      .eq('status', 'pending')
      .gte('valid_until', now)
      .order('price_sats', { ascending: true, nullsFirst: false })
      .order('price_fiat', { ascending: true, nullsFirst: false });

    if (error) {
      throw new Error(`Failed to get quotes: ${error.message}`);
    }

    return data || [];
  }

  /**
   * Get quotes with provider details
   * Useful for displaying to buyers/vendors
   */
  async getQuotesWithProviders(orderId: string): Promise<QuoteWithProvider[]> {
    const now = new Date().toISOString();

    const { data, error } = await this.supabase
      .from('shipping_quotes')
      .select(`
        *,
        provider:logistics_providers(*)
      `)
      .eq('order_id', orderId)
      .eq('status', 'pending')
      .gte('valid_until', now)
      .order('price_sats', { ascending: true, nullsFirst: false });

    if (error) {
      throw new Error(`Failed to get quotes with providers: ${error.message}`);
    }

    return data || [];
  }

  /**
   * Get quotes with provider details, scoped to a product (L13 — S32)
   * Seller-facing: shows pending quotes to review/accept, plus the
   * accepted one if already chosen. Unlike getQuotesWithProviders(orderId),
   * this doesn't filter out expired pending quotes — the seller should see
   * everything submitted, even stale offers, so they can decide.
   */
  async getQuotesWithProvidersForProduct(productId: string): Promise<QuoteWithProvider[]> {
    const { data, error } = await this.supabase
      .from('shipping_quotes')
      .select(`
        *,
        provider:logistics_providers(*)
      `)
      .eq('product_id', productId)
      .in('status', ['pending', 'accepted'])
      .order('price_fiat', { ascending: true, nullsFirst: false });

    if (error) {
      throw new Error(`Failed to get quotes with providers: ${error.message}`);
    }

    return data || [];
  }

  /**
   * Get the accepted shipping quote for a product, buyer-facing (L14 — S33).
   * Returns only the accepted quote — never pending ones, so competing
   * provider bids stay seller-only (see L13's ownership-gated endpoint for those).
   * priceStatus is computed here, not stored: 'firm' while valid_until is in
   * the future, 'estimated' once it's passed — seller still bears the gap if
   * the real logistics cost differs at fulfillment (see D23, D24).
   */
  async getAcceptedQuoteForProduct(
    productId: string
  ): Promise<(QuoteWithProvider & { priceStatus: 'firm' | 'estimated' }) | null> {
    // Uses limit(1) + newest-first rather than maybeSingle(): the app's own
    // acceptQuote() flow enforces at most one accepted quote per product, but
    // raw SQL test-data inserts can (and did, S33) violate that invariant.
    // Degrade gracefully to "use the newest" rather than 500ing — see D29 for
    // the real fix (a DB-level constraint that makes this state impossible).
    // D35: filter to seller_standing only — buyer RFQ accepts must not
    // bleed through to the product page or cart price display for other buyers.
    const { data, error } = await this.supabase
      .from('shipping_quotes')
      .select(`
        *,
        provider:logistics_providers(*)
      `)
      .eq('product_id', productId)
      .eq('status', 'accepted')
      .eq('context', 'seller_standing')
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) {
      throw new Error(`Failed to get accepted quote: ${error.message}`);
    }

    if (!data || data.length === 0) return null;

    const quote = data[0];
    // D24: seller estimates are always 'estimated', never 'firm',
    // regardless of valid_until.
    const priceStatus: 'firm' | 'estimated' =
      quote.is_seller_estimate || new Date(quote.valid_until) < new Date()
        ? 'estimated'
        : 'firm';

    return { ...quote, priceStatus };
  }

  /**
   * Accept a quote
   * Automatically rejects all other quotes for the same order
   */
  async acceptQuote(quoteId: string): Promise<ShippingQuote> {
    // Get the quote
    const { data: quote, error: getError } = await this.supabase
      .from('shipping_quotes')
      .select('*')
      .eq('id', quoteId)
      .single();

    if (getError) {
      if (getError.code === 'PGRST116') {
        throw new QuoteError('RK404', 'Quote not found');
      }
      throw new Error(`Failed to get quote: ${getError.message}`);
    }
    if (!quote) {
      throw new QuoteError('RK404', 'Quote not found');
    }

    // Verify quote is still pending
    if (quote.status !== 'pending') {
      throw new QuoteError('RK409', `Cannot accept quote with status: ${quote.status}`);
    }

    // Verify quote hasn't expired
    if (new Date(quote.valid_until) < new Date()) {
      throw new QuoteError('RK409', 'Quote has expired');
    }

    // Check if this order or product already has an accepted quote.
    // For order-scoped quotes: always enforce one accepted quote per order.
    // For product-scoped quotes: only enforce this for seller-context accepts
    // (seller reviewing standing quotes for their product via L13). Skip the
    // guard for buyer-initiated RFQ accepts (L15c) — a buyer accepting their
    // own logistics quote lives alongside the seller's accepted standing quote;
    // the two serve different purposes and must not conflict.
    if (quote.order_id) {
      const { data: existingAccepted } = await this.supabase
        .from('shipping_quotes')
        .select('id')
        .eq('order_id', quote.order_id)
        .eq('status', 'accepted')
        .maybeSingle();

      if (existingAccepted) {
        throw new QuoteError('RK409', 'This order already has an accepted quote');
      }
    } else if (quote.product_id) {
      // Determine whether this is a buyer RFQ accept or a seller standing-quote accept.
      // A buyer RFQ accept means there is a quote_requests row for this product
      // where requester_did is NOT the product's vendor.
      const { data: product } = await this.supabase
        .from('products')
        .select('vendor_did')
        .eq('id', quote.product_id)
        .maybeSingle();

      const isBuyerRfqAccept = product
        ? await (async () => {
            const { data: rfq } = await this.supabase
              .from('quote_requests')
              .select('id')
              .eq('product_id', quote.product_id)
              .neq('requester_did', product.vendor_did)
              .limit(1)
              .maybeSingle();
            return !!rfq;
          })()
        : false;

      if (!isBuyerRfqAccept) {
        // Seller context: enforce one accepted quote per product.
        // Exception (D24): if the existing accepted quote is the seller's own
        // estimate, a real provider quote supersedes it automatically — mark
        // the estimate rejected and let the accept proceed. Sellers should
        // never have to manually clean up their placeholder estimate.
        const { data: existingAccepted } = await this.supabase
          .from('shipping_quotes')
          .select('id, is_seller_estimate')
          .eq('product_id', quote.product_id)
          .eq('status', 'accepted')
          .eq('context', 'seller_standing')
          .maybeSingle();

        if (existingAccepted) {
          if (existingAccepted.is_seller_estimate) {
            const { error: supersedeError } = await this.supabase
              .from('shipping_quotes')
              .update({ status: 'rejected' })
              .eq('id', existingAccepted.id);

            if (supersedeError) {
              throw new Error(
                `Failed to supersede seller estimate: ${supersedeError.message}`
              );
            }
          } else {
            throw new QuoteError('RK409', 'This product already has an accepted quote');
          }
        }
      }
      // Buyer RFQ context: no guard — buyer's accepted quote coexists with
      // the seller's standing accepted quote intentionally.
    }

    // Accept this quote — set context at accept time so buyer RFQ accepts
    // are distinguishable from seller standing accepted quotes (D35).
    // Determine final context: for product quotes we need to check
    // whether a quote_request exists (buyer RFQ) or not (seller standing).
    let finalContext = 'seller_standing';
    if (quote.product_id) {
      const { data: productForContext } = await this.supabase
        .from('products')
        .select('vendor_did')
        .eq('id', quote.product_id)
        .maybeSingle();
      if (productForContext) {
        const { data: rfqForContext } = await this.supabase
          .from('quote_requests')
          .select('id')
          .eq('product_id', quote.product_id)
          .neq('requester_did', productForContext.vendor_did)
          .limit(1)
          .maybeSingle();
        if (rfqForContext) finalContext = 'buyer_rfq';
      }
    }

    const { data: acceptedQuote, error: updateError } = await this.supabase
      .from('shipping_quotes')
      .update({ status: 'accepted', context: finalContext })
      .eq('id', quoteId)
      .select()
      .single();

    if (updateError) {
      // D39: 23505 is the partial unique index on accepted standing quotes
      // (the accept raced another accept); other errors stay 500.
      if (updateError.code === '23505') {
        throw new QuoteError('RK409', 'This product already has an accepted standing quote');
      }
      throw new Error(`Failed to accept quote: ${updateError.message}`);
    }

    // Reject all other pending quotes for the same order or product
    // Use the correct discriminator so product quotes don't cross-contaminate
    if (quote.order_id) {
      await this.supabase
        .from('shipping_quotes')
        .update({ status: 'rejected' })
        .eq('order_id', quote.order_id)
        .eq('status', 'pending')
        .neq('id', quoteId);
    } else if (quote.product_id) {
      // For product quotes in seller context: reject other pending quotes on this product.
      // For buyer RFQ context: do NOT reject other pending quotes — the buyer may have
      // multiple RFQ responses and the seller's standing quotes must be left untouched.
      const { data: product } = await this.supabase
        .from('products')
        .select('vendor_did')
        .eq('id', quote.product_id)
        .maybeSingle();

      if (product) {
        const { data: rfq } = await this.supabase
          .from('quote_requests')
          .select('id')
          .eq('product_id', quote.product_id)
          .neq('requester_did', product.vendor_did)
          .limit(1)
          .maybeSingle();

        if (!rfq) {
          // Seller context: reject competing pending quotes
          await this.supabase
            .from('shipping_quotes')
            .update({ status: 'rejected' })
            .eq('product_id', quote.product_id)
            .eq('status', 'pending')
            .neq('id', quoteId);
        }
        // Buyer RFQ context: leave other pending quotes alone
      }
    }

    return acceptedQuote;
  }

  /**
   * Reject a quote
   * Can be called by buyer/vendor if they don't like the offer
   */
  async rejectQuote(quoteId: string, reason?: string): Promise<void> {
    const { error } = await this.supabase
      .from('shipping_quotes')
      .update({ status: 'rejected' })
      .eq('id', quoteId)
      .eq('status', 'pending');

    if (error) {
      throw new Error(`Failed to reject quote: ${error.message}`);
    }

    // In a real system, you might store the rejection reason
    // and notify the provider
  }

  /**
   * Expire old quotes (meant to be run as a cron job)
   * Marks pending quotes past their valid_until as expired
   */
  async expireOldQuotes(): Promise<number> {
    const now = new Date().toISOString();

    const { data, error } = await this.supabase
      .from('shipping_quotes')
      .update({ status: 'expired' })
      .eq('status', 'pending')
      .lt('valid_until', now)
      .select();

    if (error) {
      throw new Error(`Failed to expire quotes: ${error.message}`);
    }

    return data?.length || 0;
  }

  /**
   * Get quote by ID
   */
  async getQuote(quoteId: string): Promise<ShippingQuote> {
    const { data, error } = await this.supabase
      .from('shipping_quotes')
      .select('*')
      .eq('id', quoteId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        throw new QuoteError('RK404', 'Quote not found');
      }
      throw new Error(`Failed to get quote: ${error.message}`);
    }

    return data;
  }

  /**
   * Get all quotes for a provider
   * Useful for provider dashboard
   */
  async getProviderQuotes(
    providerId: string,
    status?: 'pending' | 'accepted' | 'rejected' | 'expired'
  ): Promise<ShippingQuote[]> {
    let query = this.supabase
      .from('shipping_quotes')
      .select('*')
      .eq('provider_id', providerId);

    if (status) {
      query = query.eq('status', status);
    }

    query = query.order('created_at', { ascending: false });

    const { data, error } = await query;

    if (error) {
      throw new Error(`Failed to get provider quotes: ${error.message}`);
    }

    return data || [];
  }
}