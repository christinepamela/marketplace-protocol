/**
 * Order Service
 * Handles order lifecycle, state machine, and management
 */

import { v4 as uuidv4 } from 'uuid';
import type {
  Order,
  OrderStatus,
  OrderType,
  CreateOrderRequest,
  CreateOrderResponse,
  UpdateOrderStatusRequest,
  OrderStatusChange,
  OrderFees,
  FeeConfiguration
} from './types';

// Import constants separately
import { DEFAULT_ESCROW_RULES, DEFAULT_FEE_CONFIG } from './types';
import { isValidTransition, canCancelOrder } from './types';
import type { Price } from '../layer1-catalog/types';

/**
 * D71: `mark_order_paid_with_escrow` raises SQLSTATEs so the caller can tell
 * its failures apart; the Supabase client returns that code as `error.code`.
 */
export type PaymentFunctionErrorCode = 'RK400' | 'RK404' | 'RK409';

const PAYMENT_FUNCTION_MEANING: Record<PaymentFunctionErrorCode, string> = {
  RK400: 'the order has no valid total, so no escrow was created',
  RK404: 'the order does not exist',
  RK409: 'the order cannot be marked paid in its current state'
};

/** What `mark_order_paid_with_escrow` returns. */
export interface MarkOrderPaidResult {
  result: 'paid' | 'already_done';
  order_id: string;
  escrow_id: string;
}

/**
 * Thrown when `mark_order_paid_with_escrow` refuses the request. `code` is the
 * function's SQLSTATE, so an API route can answer RK404 as a 404 and RK409 as
 * a bad request instead of a generic server error.
 */
export class OrderPaymentError extends Error {
  readonly code: PaymentFunctionErrorCode;

  constructor(code: PaymentFunctionErrorCode, message: string) {
    super(message);
    this.name = 'OrderPaymentError';
    this.code = code;
  }
}

export class OrderService {
  private dbClient: any;
  private feeConfig: FeeConfiguration;
  
  constructor(dbClient: any, feeConfig?: FeeConfiguration) {
    this.dbClient = dbClient;
    this.feeConfig = feeConfig || DEFAULT_FEE_CONFIG;
  }

  /**
   * Create a new order
   */
  async createOrder(request: CreateOrderRequest): Promise<CreateOrderResponse> {
    // Validate items
    if (request.items.length === 0) {
      throw new Error('Order must contain at least one item');
    }

    // L11 (S32): if a product requires a logistics quote, buyer must either
    // select one (logisticsQuoteId set) or explicitly opt into own logistics.
    if (!request.logisticsQuoteId && !request.ownLogistics) {
      const productIds = request.items.map(item => item.productId);
      const { data: products, error: productsError } = await this.dbClient
        .from('products')
        .select('id, require_logistics_quote, basic')
        .in('id', productIds);

      if (productsError) throw productsError;

      const blockingProduct = products?.find((p: any) => p.require_logistics_quote);
      if (blockingProduct) {
        const productName = blockingProduct.basic?.name || blockingProduct.id;
        throw new Error(
          `"${productName}" requires a logistics quote. Select a shipping option or choose "I'll arrange my own logistics" to continue.`
        );
      }
    }
    
    // Calculate pricing
    // Fee model (confirmed S30): buyer pays product + logistics only.
    // Protocol takes 0.5% from seller payout and 0.5% from logistics payout at escrow release.
    // No fee is added to buyer's total.
    const subtotal = this.calculateSubtotal(request.items);
    const logisticsCost = request.logisticsCost || 0;
    const fees = this.calculateFees(subtotal, request.paymentMethod);
    const total = {
      amount: subtotal.amount + logisticsCost,
      currency: subtotal.currency
    };
    
    // Generate order number
    const orderNumber = await this.generateOrderNumber();
    
    // Create order
    const order: Order = {
      id: uuidv4(),
      orderNumber,
      buyerDid: request.buyerDid,
      vendorDid: request.vendorDid,
      clientId: request.clientId,
      type: request.type,
      items: request.items,
      subtotal,
      fees,
      total,
      shippingAddress: request.shippingAddress,
      paymentMethod: request.paymentMethod,
      paymentStatus: 'pending',
      escrowStatus: 'none',
      status: 'payment_pending',
      createdAt: new Date(),
      updatedAt: new Date(),
      buyerNotes: request.buyerNotes,
      logisticsQuoteId: request.logisticsQuoteId,
      logisticsCost: request.logisticsCost,
      ownLogistics: request.ownLogistics
    };
    
    // Store in database
    await this.storeOrder(order);
    
    // Log status change
    await this.logStatusChange({
      orderId: order.id,
      fromStatus: 'draft',
      toStatus: 'payment_pending',
      changedBy: request.buyerDid,
      reason: 'Order created',
      timestamp: new Date()
    });
    
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      total: order.total,
      paymentRequired: order.total,
      status: order.status
    };
  }

  /**
   * Get order by ID
   */
  async getOrderById(orderId: string): Promise<Order | null> {
    const { data, error } = await this.dbClient
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();
    
    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    
    return this.mapDatabaseToOrder(data);
  }

  /**
   * Get order by order number
   */
  async getOrderByNumber(orderNumber: string): Promise<Order | null> {
    const { data, error } = await this.dbClient
      .from('orders')
      .select('*')
      .eq('order_number', orderNumber)
      .single();
    
    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    
    return this.mapDatabaseToOrder(data);
  }

  /**
   * Update order status (state machine)
   */
  async updateStatus(request: UpdateOrderStatusRequest): Promise<void> {
    const { orderId, newStatus, changedBy, reason, metadata } = request;
    
    // Get current order
    const order = await this.getOrderById(orderId);
    if (!order) {
      throw new Error(`Order not found: ${orderId}`);
    }
    
    // Validate transition
    if (!isValidTransition(order.status, newStatus)) {
      throw new Error(
        `Invalid status transition: ${order.status} → ${newStatus}`
      );
    }
    
    const oldStatus = order.status;
    order.status = newStatus;
    order.updatedAt = new Date();
    
    // Update status-specific timestamps
    switch (newStatus) {
      case 'paid':
        order.paidAt = new Date();
        order.paymentStatus = 'completed';
        order.escrowStatus = 'held';
        break;
      case 'shipped':
        order.shippedAt = new Date();
        break;
      case 'delivered':
        order.deliveredAt = new Date();
        break;
      case 'completed':
        order.completedAt = new Date();
        order.escrowStatus = 'released';
        break;
      case 'cancelled':
      case 'refunded':
        order.escrowStatus = 'refunded';
        break;
    }
    
    // Save to database
    await this.updateOrderInDb(order);
    
    // Log status change
    await this.logStatusChange({
      orderId,
      fromStatus: oldStatus,
      toStatus: newStatus,
      changedBy,
      reason,
      timestamp: new Date(),
      metadata
    });
  }

  /**
   * Mark an order paid and create its escrow (D71, B52).
   *
   * Both writes happen inside one database function, so an order can never be
   * `paid` without its escrow, and the escrow amount is read from the order's
   * own `total` rather than from the caller (the B52 empty-escrow bug). A
   * repeat call for an order that is already paid and has its escrow returns
   * `already_done` and changes nothing, so a webhook retry and the scheduler
   * can race safely.
   */
  async markAsPaid(
    orderId: string,
    paymentId: string,
    changedBy: string
  ): Promise<MarkOrderPaidResult> {
    const escrowRules = DEFAULT_ESCROW_RULES;
    const releaseAt = new Date();
    releaseAt.setDate(releaseAt.getDate() + escrowRules.holdDuration);

    const { data, error } = await this.dbClient.rpc(
      'mark_order_paid_with_escrow',
      {
        p_order_id: orderId,
        p_payment_id: paymentId,
        p_changed_by: changedBy,
        p_escrow_rules: escrowRules,
        p_release_at: releaseAt.toISOString()
      }
    );

    if (error) {
      // Never swallow it: the function's codes are the only way to tell a
      // missing order from a bad total from a wrong state.
      const code = String(error.code || '');
      if (code === 'RK400' || code === 'RK404' || code === 'RK409') {
        throw new OrderPaymentError(
          code,
          `${PAYMENT_FUNCTION_MEANING[code]}: ${error.message}`
        );
      }
      throw new Error(
        `mark_order_paid_with_escrow failed${code ? ` (${code})` : ''}: ${error.message}`
      );
    }

    if (!data || (data.result !== 'paid' && data.result !== 'already_done')) {
      throw new Error(
        `mark_order_paid_with_escrow returned an unexpected result: ${JSON.stringify(data)}`
      );
    }

    return data as MarkOrderPaidResult;
  }

  /**
   * Confirm order (vendor accepts)
   */
  async confirmOrder(orderId: string, vendorDid: string): Promise<void> {
    const order = await this.getOrderById(orderId);
    if (!order) throw new Error('Order not found');
    
    if (order.vendorDid !== vendorDid) {
      throw new Error('Unauthorized: Only vendor can confirm order');
    }
    
    await this.updateStatus({
      orderId,
      newStatus: 'confirmed',
      changedBy: vendorDid,
      reason: 'Vendor confirmed order'
    });
  }

  /**
   * Mark order as shipped
   */
  async markAsShipped(
    orderId: string,
    trackingNumber: string | undefined,
    logisticsProviderId: string | undefined,
    changedBy: string
  ): Promise<void> {
    const order = await this.getOrderById(orderId);
    if (!order) throw new Error('Order not found');
    
    order.trackingNumber = trackingNumber;
    order.logisticsProviderId = logisticsProviderId;
    
    await this.updateOrderInDb(order);
    
    await this.updateStatus({
      orderId,
      newStatus: 'shipped',
      changedBy,
      reason: 'Order shipped',
      metadata: { trackingNumber, logisticsProviderId }
    });
  }

  /**
   * Mark order as delivered
   */
  async markAsDelivered(orderId: string, changedBy: string): Promise<void> {
    await this.updateStatus({
      orderId,
      newStatus: 'delivered',
      changedBy,
      reason: 'Order delivered'
    });
  }

  /**
   * Complete order (release escrow)
   */
  async completeOrder(orderId: string, changedBy: string): Promise<void> {
    await this.updateStatus({
      orderId,
      newStatus: 'completed',
      changedBy,
      reason: 'Order completed, funds released'
    });
  }

  /**
   * Cancel order
   */
  async cancelOrder(
    orderId: string,
    cancelledBy: string,
    reason: string
  ): Promise<void> {
    const order = await this.getOrderById(orderId);
    if (!order) throw new Error('Order not found');
    
    if (!canCancelOrder(order.status)) {
      throw new Error(`Cannot cancel order in status: ${order.status}`);
    }
    
    await this.updateStatus({
      orderId,
      newStatus: 'cancelled',
      changedBy: cancelledBy,
      reason,
      metadata: { cancelledBy }
    });
  }

  /**
   * Get orders by buyer
   */
  async getOrdersByBuyer(
    buyerDid: string,
    filters?: {
      status?: OrderStatus;
      limit?: number;
      offset?: number;
    }
  ): Promise<Order[]> {
    let query = this.dbClient
      .from('orders')
      .select('*')
      .eq('buyer_did', buyerDid);
    
    if (filters?.status) {
      query = query.eq('status', filters.status);
    }
    
    if (filters?.limit) {
      query = query.limit(filters.limit);
    }
    
    if (filters?.offset) {
      query = query.range(
        filters.offset,
        filters.offset + (filters.limit || 10) - 1
      );
    }
    
    query = query.order('created_at', { ascending: false });
    
    const { data, error } = await query;
    if (error) throw error;
    
    return data.map(this.mapDatabaseToOrder);
  }

  /**
   * Get orders by vendor
   */
  async getOrdersByVendor(
    vendorDid: string,
    filters?: {
      status?: OrderStatus;
      limit?: number;
      offset?: number;
    }
  ): Promise<Order[]> {
    let query = this.dbClient
      .from('orders')
      .select('*')
      .eq('vendor_did', vendorDid);
    
    if (filters?.status) {
      query = query.eq('status', filters.status);
    }
    
    if (filters?.limit) {
      query = query.limit(filters.limit);
    }
    
    if (filters?.offset) {
      query = query.range(
        filters.offset,
        filters.offset + (filters.limit || 10) - 1
      );
    }
    
    query = query.order('created_at', { ascending: false });
    
    const { data, error } = await query;
    if (error) throw error;
    
    return data.map(this.mapDatabaseToOrder);
  }

  /**
   * Get order status history
   */
  async getOrderHistory(orderId: string): Promise<OrderStatusChange[]> {
    const { data, error } = await this.dbClient
      .from('order_status_log')
      .select('*')
      .eq('order_id', orderId)
      .order('timestamp', { ascending: true });
    
    if (error) throw error;
    
    return data.map((d: any) => ({
      orderId: d.order_id,
      fromStatus: d.from_status,
      toStatus: d.to_status,
      changedBy: d.changed_by,
      reason: d.reason,
      timestamp: new Date(d.timestamp),
      metadata: d.metadata
    }));
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  /**
   * Calculate subtotal
   */
  private calculateSubtotal(items: any[]): Price {
    let total = 0;
    const currency = items[0]?.totalPrice.currency || 'USD';
    
    items.forEach(item => {
      total += item.totalPrice.amount;
    });
    
    return { amount: total, currency };
  }

  /**
   * Calculate fees
   */
  private calculateFees(subtotal: Price, paymentMethod: string): OrderFees {
    const protocolFeeAmount = 
      (subtotal.amount * this.feeConfig.protocolFeePercentage) / 100;
    
    const clientFeeAmount = 
      (subtotal.amount * this.feeConfig.clientFeePercentage) / 100;
    
    let paymentProcessingFee = 0;
    if (this.feeConfig.paymentMethodFees) {
      // Simplified fee calculation
      if (paymentMethod === 'stripe') {
        paymentProcessingFee = subtotal.amount * 0.029 + 0.30; // 2.9% + $0.30
      } else if (paymentMethod === 'lightning') {
        paymentProcessingFee = subtotal.amount * 0.001; // 0.1%
      }
    }
    
    const totalFeesAmount = protocolFeeAmount + clientFeeAmount + paymentProcessingFee;
    
    return {
      protocolFee: {
        amount: protocolFeeAmount,
        currency: subtotal.currency
      },
      protocolFeePercentage: this.feeConfig.protocolFeePercentage,
      clientFee: {
        amount: clientFeeAmount,
        currency: subtotal.currency
      },
      clientFeePercentage: this.feeConfig.clientFeePercentage,
      paymentProcessingFee: paymentProcessingFee > 0 ? {
        amount: paymentProcessingFee,
        currency: subtotal.currency
      } : undefined,
      totalFees: {
        amount: totalFeesAmount,
        currency: subtotal.currency
      }
    };
  }

  /**
   * Generate unique order number
   */
  private async generateOrderNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.random().toString(36).substring(2, 5).toUpperCase();
    
    return `ORD-${year}-${timestamp}-${random}`;
  }

  /**
   * Store order in database
   */
  private async storeOrder(order: Order): Promise<void> {
    const { error } = await this.dbClient
      .from('orders')
      .insert({
        id: order.id,
        order_number: order.orderNumber,
        buyer_did: order.buyerDid,
        vendor_did: order.vendorDid,
        client_id: order.clientId,
        type: order.type,
        items: order.items,
        subtotal: order.subtotal,
        fees: order.fees,
        total: order.total,
        shipping_address: order.shippingAddress,
        shipping_method: order.shippingMethod,
        shipping_cost: order.shippingCost,
        payment_method: order.paymentMethod,
        payment_status: order.paymentStatus,
        escrow_status: order.escrowStatus,
        status: order.status,
        buyer_notes: order.buyerNotes,
        vendor_notes: order.vendorNotes,
        internal_notes: order.internalNotes,
        logistics_quote_id: order.logisticsQuoteId || null,
        logistics_cost: order.logisticsCost || 0,
        own_logistics: order.ownLogistics || false,
        created_at: order.createdAt,
        updated_at: order.updatedAt
      });
    
    if (error) throw error;
  }

  /**
   * Update order in database
   */
  private async updateOrderInDb(order: Order): Promise<void> {
    const { error } = await this.dbClient
      .from('orders')
      .update({
        status: order.status,
        payment_status: order.paymentStatus,
        escrow_status: order.escrowStatus,
        tracking_number: order.trackingNumber,
        logistics_provider_id: order.logisticsProviderId,
        estimated_delivery_date: order.estimatedDeliveryDate,
        actual_delivery_date: order.actualDeliveryDate,
        vendor_notes: order.vendorNotes,
        internal_notes: order.internalNotes,
        updated_at: order.updatedAt,
        paid_at: order.paidAt,
        shipped_at: order.shippedAt,
        delivered_at: order.deliveredAt,
        completed_at: order.completedAt
      })
      .eq('id', order.id);
    
    if (error) throw error;
  }

  /**
   * Log status change
   */
  private async logStatusChange(change: OrderStatusChange): Promise<void> {
    const { error } = await this.dbClient
      .from('order_status_log')
      .insert({
        order_id: change.orderId,
        from_status: change.fromStatus,
        to_status: change.toStatus,
        changed_by: change.changedBy,
        reason: change.reason,
        timestamp: change.timestamp,
        metadata: change.metadata
      });
    
    if (error) throw error;
  }

  /**
   * Map database record to Order
   */
  private mapDatabaseToOrder(data: any): Order {
    return {
      id: data.id,
      orderNumber: data.order_number,
      buyerDid: data.buyer_did,
      vendorDid: data.vendor_did,
      clientId: data.client_id,
      type: data.type,
      items: data.items,
      subtotal: data.subtotal,
      fees: data.fees,
      total: data.total,
      shippingAddress: data.shipping_address,
      shippingMethod: data.shipping_method,
      shippingCost: data.shipping_cost,
      paymentMethod: data.payment_method,
      paymentStatus: data.payment_status,
      escrowStatus: data.escrow_status,
      status: data.status,
      logisticsProviderId: data.logistics_provider_id,
      trackingNumber: data.tracking_number,
      estimatedDeliveryDate: data.estimated_delivery_date ? new Date(data.estimated_delivery_date) : undefined,
      actualDeliveryDate: data.actual_delivery_date ? new Date(data.actual_delivery_date) : undefined,
      createdAt: new Date(data.created_at),
      updatedAt: new Date(data.updated_at),
      paidAt: data.paid_at ? new Date(data.paid_at) : undefined,
      shippedAt: data.shipped_at ? new Date(data.shipped_at) : undefined,
      deliveredAt: data.delivered_at ? new Date(data.delivered_at) : undefined,
      completedAt: data.completed_at ? new Date(data.completed_at) : undefined,
      buyerNotes: data.buyer_notes,
      vendorNotes: data.vendor_notes,
      internalNotes: data.internal_notes,
      logisticsQuoteId: data.logistics_quote_id,
      logisticsCost: data.logistics_cost,
      ownLogistics: data.own_logistics
    };
  }
}