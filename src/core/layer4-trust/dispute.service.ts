// Layer 4: Trust & Compliance - Dispute Service
// Path: src/core/layer4-trust/dispute.service.ts

import { SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_DISPUTE_WINDOW_HOURS,
  DEFAULT_VENDOR_RESPONSE_HOURS,
  Dispute,
  CreateDisputeInput,
  SubmitVendorResponseInput,
  DisputeEvent,
  DisputeStatus,
  DisputeResolution,
  AutoResolutionResult,
  DisputeStats,
} from './types';

/**
 * D70: the two dispute functions
 * (`supabase/migrations/0003_resolve_dispute_with_escrow.sql` and
 * `0004_open_dispute_with_escrow.sql`) raise SQLSTATEs so the caller can tell
 * their failures apart; the Supabase client returns that code as
 * `error.code`. Same shape as D71's `OrderPaymentError`.
 */
export type DisputeFunctionErrorCode = 'RK400' | 'RK403' | 'RK404' | 'RK409';

const DISPUTE_FUNCTION_MEANING: Record<DisputeFunctionErrorCode, string> = {
  RK400: 'the request is missing an argument or has an invalid one, so nothing was written',
  RK403: "only the order's buyer may open a dispute",
  RK404: 'the order, dispute or escrow does not exist',
  RK409: 'the order, escrow or dispute is not in a state that allows this',
};

function isDisputeFunctionErrorCode(
  code: string
): code is DisputeFunctionErrorCode {
  return (
    code === 'RK400' || code === 'RK403' || code === 'RK404' || code === 'RK409'
  );
}

/**
 * The actor on an automatic resolution or escalation (D70). A person's DID is
 * passed by the caller instead; rows written before D70 hold a plain 'system'.
 */
export const SYSTEM_DISPUTE_ACTOR = 'system:dispute';

/** What `open_dispute_with_escrow` returns. */
export interface OpenDisputeResult {
  result: 'opened';
  dispute_id: string;
  dispute_number: string;
  order_id: string;
}

/** What `resolve_dispute_with_escrow` returns. */
export interface ResolveDisputeResult {
  result: 'resolved' | 'already_done';
  dispute_id: string;
  order_id?: string;
  order_status?: string;
  escrow_status?: string;
}

/**
 * Thrown when a dispute function refuses the request. `code` is the
 * function's SQLSTATE, so an API route can answer RK403 as a 403, RK404 as a
 * 404 and RK409 as a 409 instead of a generic server error.
 */
export class DisputeError extends Error {
  readonly code: DisputeFunctionErrorCode;

  constructor(code: DisputeFunctionErrorCode, message: string) {
    super(message);
    this.name = 'DisputeError';
    this.code = code;
  }
}

/**
 * Timing rules that live in the code, not in the database functions (D70).
 */
export interface DisputeServiceOptions {
  /** Hours after delivery in which the buyer may open a dispute. */
  disputeWindowHours?: number;
  /** Hours the vendor has to respond. */
  vendorResponseHours?: number;
}

export class DisputeService {
  private disputeWindowHours: number;
  private vendorResponseHours: number;

  constructor(
    private supabase: SupabaseClient,
    options: DisputeServiceOptions = {}
  ) {
    this.disputeWindowHours =
      options.disputeWindowHours ?? DEFAULT_DISPUTE_WINDOW_HOURS;
    this.vendorResponseHours =
      options.vendorResponseHours ?? DEFAULT_VENDOR_RESPONSE_HOURS;
  }

  /**
   * Open a new dispute (D70).
   *
   * One `supabase.rpc('open_dispute_with_escrow', ...)` call. The function
   * writes the dispute (`awaiting_vendor`), the order (`disputed`), its history
   * row, the escrow (`disputed`, linked to the dispute), the escrow log and the
   * `opened` event in one transaction, so a failure part-way leaves none of
   * them behind. It also refuses a caller who is not the order's buyer
   * (RK403), an order that is not `delivered` or is past the window (RK409), a
   * second dispute for the order (RK409) and an escrow that is not `held`
   * (RK409). This replaced five separate writes and a `pauseEscrow` call whose
   * errors were all ignored.
   *
   * Timing stays here, not in SQL: the window the buyer may open in
   * (`disputeWindowHours`, 72 today; B33 changes the setting) and the vendor's
   * deadline (`vendorResponseHours`) are passed in; the function only writes.
   */
  async openDispute(input: CreateDisputeInput): Promise<Dispute> {
    const disputeNumber = await this.generateDisputeNumber();

    const vendorResponseDue = new Date();
    vendorResponseDue.setHours(
      vendorResponseDue.getHours() + this.vendorResponseHours
    );

    const { data, error } = await this.supabase.rpc(
      'open_dispute_with_escrow',
      {
        p_order_id: input.order_id,
        p_buyer_did: input.buyer_did,
        p_dispute_type: input.dispute_type,
        p_description: input.description,
        p_evidence: input.evidence ?? {},
        p_dispute_number: disputeNumber,
        p_window_hours: this.disputeWindowHours,
        p_vendor_due_at: vendorResponseDue.toISOString(),
      }
    );

    if (error) {
      // Never swallow it: the function's codes are the only way to tell a
      // missing order from a caller who is not the buyer from a wrong state.
      const code = String(error.code || '');
      if (isDisputeFunctionErrorCode(code)) {
        throw new DisputeError(
          code,
          `${DISPUTE_FUNCTION_MEANING[code]}: ${error.message}`
        );
      }
      throw new Error(
        `open_dispute_with_escrow failed${code ? ` (${code})` : ''}: ${error.message}`
      );
    }

    const result = data as OpenDisputeResult | null;
    if (!result || result.result !== 'opened' || !result.dispute_id) {
      throw new Error(
        `open_dispute_with_escrow returned an unexpected result: ${JSON.stringify(
          data
        )}`
      );
    }

    // The function returns the new id; the caller gets the row it wrote, so
    // the API's response is the stored dispute and not a guess.
    return this.getDispute(result.dispute_id);
  }

  /**
   * Vendor submits response to dispute
   */
  async submitVendorResponse(input: SubmitVendorResponseInput): Promise<Dispute> {
    const dispute = await this.getDispute(input.dispute_id);

    if (dispute.vendor_did !== input.vendor_did) {
      throw new Error('Only the vendor can submit response');
    }

    if (dispute.status !== 'awaiting_vendor') {
      throw new Error(`Cannot submit response in status: ${dispute.status}`);
    }

    const vendorResponse = {
      response_text: input.response_text,
      counter_evidence: input.counter_evidence,
      proposed_resolution: input.proposed_resolution,
      submitted_at: new Date().toISOString(),
    };

    const { data: updated, error } = await this.supabase
      .from('disputes')
      .update({ vendor_response: vendorResponse, status: 'under_review' })
      .eq('id', input.dispute_id)
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to submit response: ${error.message}`);
    }

    await this.logEvent(input.dispute_id, 'vendor_responded', input.vendor_did, 'Vendor submitted response');
    await this.attemptAutoResolution(input.dispute_id);

    return updated;
  }

  /**
   * Attempt automated resolution based on evidence
   */
  async attemptAutoResolution(disputeId: string): Promise<void> {
    const dispute = await this.getDispute(disputeId);
    const result = await this.evaluateForAutoResolution(dispute);

    if (result.can_auto_resolve) {
      await this.resolveDispute(
        disputeId,
        result.resolution!,
        result.reasoning,
        SYSTEM_DISPUTE_ACTOR
      );
    } else {
      await this.escalateToArbitration(
        disputeId,
        result.reasoning,
        SYSTEM_DISPUTE_ACTOR
      );
    }
  }

  /**
   * Evaluate if dispute can be auto-resolved
   */
  private async evaluateForAutoResolution(dispute: Dispute): Promise<AutoResolutionResult> {
    const evidence = dispute.evidence || {};
    const vendorResponse = (dispute.vendor_response || {}) as any;

    if (dispute.dispute_type === 'non_receipt') {
      if (evidence.tracking_events && evidence.tracking_events.length > 0) {
        const hasDeliveryProof = evidence.tracking_events.some(
          (e: any) => e.status === 'delivered'
        );
        if (hasDeliveryProof) {
          return { can_auto_resolve: true, resolution: 'vendor_wins', confidence: 0.95,
            reasoning: 'Tracking confirms delivery', evidence_analyzed: ['tracking_events'] };
        }
      }
      if (!evidence.tracking_number) {
        return { can_auto_resolve: true, resolution: 'full_refund', confidence: 0.90,
          reasoning: 'No tracking information provided', evidence_analyzed: ['tracking_absence'] };
      }
    }

    if (dispute.dispute_type === 'quality') {
      const hasPhotos = (evidence.photo_urls?.length ?? 0) > 0;
      const hasVendorCounterEvidence = vendorResponse.counter_evidence?.photo_urls?.length > 0;

      if (hasPhotos && !hasVendorCounterEvidence) {
        return { can_auto_resolve: true, resolution: 'full_refund', confidence: 0.85,
          reasoning: 'Buyer provided photo evidence, vendor did not counter',
          evidence_analyzed: ['buyer_photos', 'vendor_response_absence'] };
      }
      if (hasPhotos && hasVendorCounterEvidence) {
        return { can_auto_resolve: false, confidence: 0.50,
          reasoning: 'Conflicting evidence from both parties',
          evidence_analyzed: ['buyer_photos', 'vendor_photos'] };
      }
    }

    if (dispute.dispute_type === 'logistics') {
      return { can_auto_resolve: true, resolution: 'full_refund', confidence: 0.80,
        reasoning: 'Logistics issue — courier responsibility', evidence_analyzed: ['dispute_type'] };
    }

    if (dispute.dispute_type === 'change_of_mind') {
      return { can_auto_resolve: true, resolution: 'no_refund', confidence: 1.00,
        reasoning: 'Change of mind is non-refundable per policy', evidence_analyzed: ['dispute_type'] };
    }

    return { can_auto_resolve: false, confidence: 0.30,
      reasoning: 'Insufficient or conflicting evidence', evidence_analyzed: ['all_available'] };
  }

  /**
   * Resolve a dispute and settle the order and its escrow (D70).
   *
   * One `supabase.rpc('resolve_dispute_with_escrow', ...)` call. The function
   * writes the dispute (`resolved`), the `resolved` event, the escrow, the
   * escrow log, the order (`refunded` or `completed`) and its history row in
   * one transaction, so a dispute can no longer be `resolved` while the order
   * and escrow stay where they were. A repeat call with the same resolution on
   * a resolved dispute returns `already_done` and is a success; a different
   * resolution, a closed dispute, an order that is not `disputed` or a settled
   * escrow is RK409.
   *
   * No money moves here and no payment provider is called. `partial_refund`
   * only records `manual_split_required` in the `resolved` event's metadata:
   * the split itself is a manual calculation. The old code also tried to write
   * a separate `partial_refund_pending` event, which the live table's
   * `valid_event_type` check refuses (and the error was dropped), so that flag
   * was never recorded.
   *
   * `resolvedBy` is the actor in the history row and the event: the person or
   * arbiter who ruled, or `SYSTEM_DISPUTE_ACTOR` from the automatic path.
   */
  async resolveDispute(
    disputeId: string,
    resolution: DisputeResolution,
    reason: string,
    resolvedBy: string
  ): Promise<Dispute> {
    const { data, error } = await this.supabase.rpc(
      'resolve_dispute_with_escrow',
      {
        p_dispute_id: disputeId,
        p_resolution: resolution,
        p_reason: reason,
        p_resolved_by: resolvedBy,
      }
    );

    if (error) {
      const code = String(error.code || '');
      if (isDisputeFunctionErrorCode(code)) {
        throw new DisputeError(
          code,
          `${DISPUTE_FUNCTION_MEANING[code]}: ${error.message}`
        );
      }
      throw new Error(
        `resolve_dispute_with_escrow failed${code ? ` (${code})` : ''}: ${error.message}`
      );
    }

    const result = data as ResolveDisputeResult | null;
    if (
      !result ||
      (result.result !== 'resolved' && result.result !== 'already_done')
    ) {
      throw new Error(
        `resolve_dispute_with_escrow returned an unexpected result: ${JSON.stringify(
          data
        )}`
      );
    }

    return this.getDispute(disputeId);
  }

  /**
   * Escalate to arbitration.
   *
   * `actor` is recorded in the `escalated` event (D70): the automatic path
   * passes `SYSTEM_DISPUTE_ACTOR`, and an arbiter or a person ruling passes
   * their own DID. The dispute row moves to `arbitration` with
   * `requires_arbitration` set true, and the update's error is checked (D79):
   * a failed update throws before the event is logged, so the `escalated`
   * event is written only when the row really moved.
   */
  async escalateToArbitration(
    disputeId: string,
    reason: string,
    actor: string
  ): Promise<void> {
    const { error } = await this.supabase
      .from('disputes')
      .update({ status: 'arbitration', requires_arbitration: true })
      .eq('id', disputeId);

    if (error) {
      throw new Error(`Failed to escalate dispute: ${error.message}`);
    }

    await this.logEvent(disputeId, 'escalated', actor, reason);
  }

  /**
   * Get dispute by ID
   */
  async getDispute(disputeId: string): Promise<Dispute> {
    const { data, error } = await this.supabase
      .from('disputes')
      .select('*')
      .eq('id', disputeId)
      .single();

    if (error) {
      throw new Error(`Dispute not found: ${error.message}`);
    }

    return data;
  }

  /**
   * Get all disputes for an order
   */
  async getDisputesByOrder(orderId: string): Promise<Dispute[]> {
    const { data, error } = await this.supabase
      .from('disputes')
      .select('*')
      .eq('order_id', orderId)
      .order('opened_at', { ascending: false });

    if (error) throw new Error(`Failed to get disputes: ${error.message}`);
    return data || [];
  }

  /**
   * Get dispute events
   */
  async getDisputeEvents(disputeId: string): Promise<DisputeEvent[]> {
    const { data, error } = await this.supabase
      .from('dispute_events')
      .select('*')
      .eq('dispute_id', disputeId)
      .order('occurred_at', { ascending: true });

    if (error) throw new Error(`Failed to get events: ${error.message}`);
    return data || [];
  }

  /**
   * Get dispute statistics
   */
  async getDisputeStats(): Promise<DisputeStats> {
    const { data: disputes } = await this.supabase.from('disputes').select('*');

    const total = disputes?.length || 0;
    const open = disputes?.filter(d => !['resolved','closed'].includes(d.status)).length || 0;
    const resolved = disputes?.filter(d => d.status === 'resolved').length || 0;
    const autoResolved = disputes?.filter(d => d.status === 'resolved' && !d.requires_arbitration).length || 0;
    const arbitrated = disputes?.filter(d => d.requires_arbitration).length || 0;

    const resolutionBreakdown = {
      full_refund: disputes?.filter(d => d.resolution === 'full_refund').length || 0,
      partial_refund: disputes?.filter(d => d.resolution === 'partial_refund').length || 0,
      no_refund: disputes?.filter(d => d.resolution === 'no_refund').length || 0,
      vendor_wins: disputes?.filter(d => d.resolution === 'vendor_wins').length || 0,
    };

    const resolvedDisputes = disputes?.filter(d => d.resolved_at) || [];
    const totalTime = resolvedDisputes.reduce((sum, d) => {
      return sum + (new Date(d.resolved_at!).getTime() - new Date(d.opened_at).getTime());
    }, 0);
    const averageTime = resolvedDisputes.length > 0
      ? totalTime / resolvedDisputes.length / (1000 * 60 * 60)
      : 0;

    const typeCounts: Record<string, number> = {};
    disputes?.forEach(d => { typeCounts[d.dispute_type] = (typeCounts[d.dispute_type] || 0) + 1; });
    const topReasons = Object.entries(typeCounts)
      .map(([type, count]) => ({ type: type as any, count }))
      .sort((a, b) => b.count - a.count);

    return {
      total_disputes: total, open_disputes: open, resolved_disputes: resolved,
      auto_resolved_count: autoResolved, arbitration_count: arbitrated,
      resolution_breakdown: resolutionBreakdown,
      average_resolution_time_hours: averageTime,
      top_dispute_reasons: topReasons,
    };
  }

  // ============================================================================
  // PRIVATE HELPERS
  // ============================================================================

  /**
   * Generate dispute number using timestamp to avoid count-based collisions
   */
  private async generateDisputeNumber(): Promise<string> {
    // Use timestamp + random suffix instead of row count to avoid race conditions
    const ts = Date.now().toString(36).toUpperCase();
    const rand = Math.random().toString(36).substring(2, 5).toUpperCase();
    return `DIS-${ts}-${rand}`;
  }

  private async logEvent(
    disputeId: string,
    eventType: string,
    actorDid: string,
    description?: string
  ): Promise<void> {
    await this.supabase
      .from('dispute_events')
      .insert({ dispute_id: disputeId, event_type: eventType, actor_did: actorDid, description });
  }
}
