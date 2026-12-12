-- Title:    Live schema export (tables only)
-- Purpose:  Reference copy of the table definitions as Supabase reports them. Not runnable (it says so itself). Functions, triggers, policies and grants are NOT in it; D73 still has to add them.
-- Origin:   S46 (exported from the Supabase dashboard by Pam, 12 Dec 2026, after the D72 cleanup)
-- In repo:  supabase/baseline/schema_export_2026-12-12.sql
-- Kind:     schema
-- Verdict:  keep

-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE public.identities (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  did text NOT NULL UNIQUE CHECK (did ~ '^did:rangkai:[a-f0-9-]{36}$'::text),
  type text NOT NULL CHECK (type = ANY (ARRAY['kyc'::text, 'nostr'::text, 'anonymous'::text])),
  client_id text NOT NULL,
  verification_status text NOT NULL CHECK (verification_status = ANY (ARRAY['pending'::text, 'verified'::text, 'rejected'::text, 'suspended'::text, 'banned'::text, 'inactive'::text])),
  public_profile jsonb NOT NULL,
  contact_info jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  password_hash text,
  email text,
  public_key text,
  signing_strategy text DEFAULT 'single_key'::text,
  CONSTRAINT identities_pkey PRIMARY KEY (id)
);
CREATE TABLE public.reputations (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  vendor_did text NOT NULL UNIQUE,
  score integer NOT NULL DEFAULT 50 CHECK (score >= 0 AND score <= 500),
  metrics jsonb NOT NULL DEFAULT '{"disputesWon": 0, "disputesLost": 0, "totalRatings": 0, "averageRating": 0, "disputesTotal": 0, "majorDisputes": 0, "minorDisputes": 0, "responseTimeAvg": 0, "onTimeDeliveryRate": 0, "totalTransactionValue": 0, "transactionsCompleted": 0, "verificationMultiplier": 1.0}'::jsonb,
  history jsonb NOT NULL DEFAULT '[]'::jsonb,
  recent_events_hash text,
  last_updated timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT reputations_pkey PRIMARY KEY (id),
  CONSTRAINT reputations_vendor_did_fkey FOREIGN KEY (vendor_did) REFERENCES public.identities(did)
);
CREATE TABLE public.reputation_proofs (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  vendor_did text NOT NULL,
  score integer NOT NULL,
  transactions_completed integer NOT NULL,
  average_rating numeric NOT NULL,
  generated_at timestamp with time zone NOT NULL,
  valid_until timestamp with time zone NOT NULL,
  proof_version integer NOT NULL DEFAULT 1,
  protocol_version text NOT NULL DEFAULT '1.0.0'::text,
  events_hash text,
  signature text NOT NULL,
  revoked boolean NOT NULL DEFAULT false,
  revoked_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT reputation_proofs_pkey PRIMARY KEY (id),
  CONSTRAINT reputation_proofs_vendor_did_fkey FOREIGN KEY (vendor_did) REFERENCES public.identities(did)
);
CREATE TABLE public.verification_records (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  did text NOT NULL,
  status text NOT NULL CHECK (status = ANY (ARRAY['verified'::text, 'rejected'::text])),
  verified_by text NOT NULL,
  notes text,
  timestamp timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT verification_records_pkey PRIMARY KEY (id),
  CONSTRAINT verification_records_did_fkey FOREIGN KEY (did) REFERENCES public.identities(did)
);
CREATE TABLE public.identity_status_log (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  did text NOT NULL,
  status text NOT NULL,
  reason text,
  timestamp timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT identity_status_log_pkey PRIMARY KEY (id),
  CONSTRAINT identity_status_log_did_fkey FOREIGN KEY (did) REFERENCES public.identities(did)
);
CREATE TABLE public.logistics_performance (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  logistics_did text NOT NULL,
  delivered_on_time boolean NOT NULL,
  timestamp timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT logistics_performance_pkey PRIMARY KEY (id),
  CONSTRAINT logistics_performance_logistics_did_fkey FOREIGN KEY (logistics_did) REFERENCES public.identities(did)
);
CREATE TABLE public.products (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  vendor_did text NOT NULL,
  client_id text NOT NULL,
  category jsonb NOT NULL,
  basic jsonb NOT NULL,
  advanced jsonb NOT NULL DEFAULT '{}'::jsonb,
  pricing jsonb NOT NULL,
  logistics jsonb NOT NULL,
  status text NOT NULL DEFAULT 'draft'::text CHECK (status = ANY (ARRAY['draft'::text, 'active'::text, 'inactive'::text, 'out_of_stock'::text, 'discontinued'::text])),
  visibility text NOT NULL DEFAULT 'public'::text CHECK (visibility = ANY (ARRAY['public'::text, 'private'::text, 'unlisted'::text])),
  stats jsonb DEFAULT '{"views": 0, "orders": 0, "inquiries": 0}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  last_synced_at timestamp with time zone,
  incoterm text DEFAULT 'DAP'::text CHECK (incoterm = ANY (ARRAY['EXW'::text, 'FOB'::text, 'DAP'::text, 'DDP'::text])),
  require_logistics_quote boolean DEFAULT false,
  hs_code text,
  CONSTRAINT products_pkey PRIMARY KEY (id),
  CONSTRAINT products_vendor_did_fkey FOREIGN KEY (vendor_did) REFERENCES public.identities(did)
);
CREATE TABLE public.product_index (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  product_id uuid NOT NULL UNIQUE,
  vendor_did text NOT NULL,
  client_id text NOT NULL,
  name text NOT NULL,
  short_description text,
  category jsonb NOT NULL,
  keywords ARRAY DEFAULT '{}'::text[],
  base_price jsonb NOT NULL,
  origin_country text NOT NULL,
  sample_available boolean DEFAULT false,
  lead_time integer NOT NULL,
  status text NOT NULL CHECK (status = ANY (ARRAY['draft'::text, 'active'::text, 'inactive'::text, 'out_of_stock'::text, 'discontinued'::text])),
  visibility text NOT NULL CHECK (visibility = ANY (ARRAY['public'::text, 'private'::text, 'unlisted'::text])),
  created_at timestamp with time zone NOT NULL,
  updated_at timestamp with time zone NOT NULL,
  indexed_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT product_index_pkey PRIMARY KEY (id),
  CONSTRAINT product_index_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id),
  CONSTRAINT product_index_vendor_did_fkey FOREIGN KEY (vendor_did) REFERENCES public.identities(did)
);
CREATE TABLE public.product_views (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  product_id uuid NOT NULL,
  viewer_did text,
  viewer_ip text,
  viewer_country text,
  referrer text,
  viewed_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT product_views_pkey PRIMARY KEY (id),
  CONSTRAINT product_views_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id)
);
CREATE TABLE public.product_inquiries (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  product_id uuid NOT NULL,
  vendor_did text NOT NULL,
  buyer_did text,
  buyer_email text,
  buyer_name text,
  message text NOT NULL,
  quantity integer,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'replied'::text, 'converted'::text, 'closed'::text])),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  replied_at timestamp with time zone,
  CONSTRAINT product_inquiries_pkey PRIMARY KEY (id),
  CONSTRAINT product_inquiries_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id),
  CONSTRAINT product_inquiries_vendor_did_fkey FOREIGN KEY (vendor_did) REFERENCES public.identities(did),
  CONSTRAINT product_inquiries_buyer_did_fkey FOREIGN KEY (buyer_did) REFERENCES public.identities(did)
);
CREATE TABLE public.orders (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  order_number text NOT NULL UNIQUE,
  buyer_did text NOT NULL,
  vendor_did text NOT NULL,
  client_id text NOT NULL,
  type text NOT NULL CHECK (type = ANY (ARRAY['sample'::text, 'wholesale'::text, 'custom'::text])),
  items jsonb NOT NULL,
  subtotal jsonb NOT NULL,
  fees jsonb NOT NULL,
  total jsonb NOT NULL,
  shipping_address jsonb NOT NULL,
  shipping_method text,
  shipping_cost jsonb,
  payment_method text NOT NULL CHECK (payment_method = ANY (ARRAY['lightning'::text, 'bitcoin_onchain'::text, 'stripe'::text, 'paypal'::text, 'bank_transfer'::text, 'other'::text])),
  payment_status text NOT NULL DEFAULT 'pending'::text CHECK (payment_status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text, 'refunded'::text, 'partially_refunded'::text])),
  escrow_status text NOT NULL DEFAULT 'none'::text CHECK (escrow_status = ANY (ARRAY['none'::text, 'held'::text, 'released'::text, 'refunded'::text, 'disputed'::text])),
  status text NOT NULL DEFAULT 'payment_pending'::text CHECK (status = ANY (ARRAY['draft'::text, 'payment_pending'::text, 'payment_failed'::text, 'paid'::text, 'confirmed'::text, 'processing'::text, 'shipped'::text, 'delivered'::text, 'completed'::text, 'cancelled'::text, 'disputed'::text, 'refunded'::text])),
  logistics_provider_id text,
  tracking_number text,
  estimated_delivery_date timestamp with time zone,
  actual_delivery_date timestamp with time zone,
  buyer_notes text,
  vendor_notes text,
  internal_notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  paid_at timestamp with time zone,
  shipped_at timestamp with time zone,
  delivered_at timestamp with time zone,
  completed_at timestamp with time zone,
  logistics_quote_id uuid,
  logistics_cost numeric DEFAULT 0,
  own_logistics boolean DEFAULT false,
  CONSTRAINT orders_pkey PRIMARY KEY (id),
  CONSTRAINT orders_buyer_did_fkey FOREIGN KEY (buyer_did) REFERENCES public.identities(did),
  CONSTRAINT orders_vendor_did_fkey FOREIGN KEY (vendor_did) REFERENCES public.identities(did),
  CONSTRAINT orders_logistics_quote_id_fkey FOREIGN KEY (logistics_quote_id) REFERENCES public.shipping_quotes(id)
);
CREATE TABLE public.order_status_log (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  order_id uuid NOT NULL,
  from_status text NOT NULL,
  to_status text NOT NULL,
  changed_by text NOT NULL,
  reason text,
  metadata jsonb,
  timestamp timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT order_status_log_pkey PRIMARY KEY (id),
  CONSTRAINT order_status_log_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id)
);
CREATE TABLE public.payments (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  order_id uuid NOT NULL,
  amount jsonb NOT NULL,
  method text NOT NULL CHECK (method = ANY (ARRAY['lightning'::text, 'bitcoin_onchain'::text, 'stripe'::text, 'paypal'::text, 'bank_transfer'::text, 'other'::text])),
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text, 'refunded'::text, 'partially_refunded'::text])),
  payment_proof jsonb,
  metadata jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  processed_at timestamp with time zone,
  CONSTRAINT payments_pkey PRIMARY KEY (id),
  CONSTRAINT payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id)
);
CREATE TABLE public.escrows (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  order_id uuid NOT NULL UNIQUE,
  amount jsonb NOT NULL,
  status text NOT NULL DEFAULT 'held'::text CHECK (status = ANY (ARRAY['none'::text, 'held'::text, 'released'::text, 'refunded'::text, 'disputed'::text])),
  rules jsonb NOT NULL,
  held_at timestamp with time zone NOT NULL,
  release_scheduled_at timestamp with time zone,
  released_at timestamp with time zone,
  refunded_at timestamp with time zone,
  dispute_id text,
  CONSTRAINT escrows_pkey PRIMARY KEY (id),
  CONSTRAINT escrows_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id)
);
CREATE TABLE public.escrow_log (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  escrow_id uuid NOT NULL,
  action text NOT NULL,
  reason text NOT NULL,
  timestamp timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT escrow_log_pkey PRIMARY KEY (id),
  CONSTRAINT escrow_log_escrow_id_fkey FOREIGN KEY (escrow_id) REFERENCES public.escrows(id)
);
CREATE TABLE public.refunds (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  order_id uuid NOT NULL,
  payment_id uuid,
  original_amount jsonb NOT NULL,
  refund_amount jsonb NOT NULL,
  reason text NOT NULL CHECK (reason = ANY (ARRAY['buyer_cancelled'::text, 'vendor_cancelled'::text, 'out_of_stock'::text, 'quality_issue'::text, 'delivery_failed'::text, 'dispute_resolved'::text, 'other'::text])),
  notes text,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text])),
  initiated_by text NOT NULL,
  requested_at timestamp with time zone NOT NULL DEFAULT now(),
  processed_at timestamp with time zone,
  completed_at timestamp with time zone,
  CONSTRAINT refunds_pkey PRIMARY KEY (id),
  CONSTRAINT refunds_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id),
  CONSTRAINT refunds_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES public.payments(id)
);
CREATE TABLE public.fee_distributions (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  order_id uuid NOT NULL UNIQUE,
  total_amount jsonb NOT NULL,
  protocol_amount jsonb NOT NULL,
  client_amount jsonb NOT NULL,
  vendor_amount jsonb NOT NULL,
  distributed boolean NOT NULL DEFAULT false,
  distributed_at timestamp with time zone,
  vendor_payment_id text,
  protocol_payment_id text,
  client_payment_id text,
  CONSTRAINT fee_distributions_pkey PRIMARY KEY (id),
  CONSTRAINT fee_distributions_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id)
);
CREATE TABLE public.milestones (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  order_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  sequence integer NOT NULL,
  percentage numeric NOT NULL CHECK (percentage > 0::numeric AND percentage <= 100::numeric),
  amount jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'due'::text, 'paid'::text, 'released'::text, 'skipped'::text])),
  due_date timestamp with time zone,
  required_proof text,
  paid_at timestamp with time zone,
  released_at timestamp with time zone,
  CONSTRAINT milestones_pkey PRIMARY KEY (id),
  CONSTRAINT milestones_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id)
);
CREATE TABLE public.logistics_providers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  business_name text NOT NULL,
  identity_did text NOT NULL,
  service_regions ARRAY NOT NULL,
  shipping_methods ARRAY NOT NULL,
  insurance_available boolean DEFAULT false,
  average_rating numeric CHECK (average_rating IS NULL OR average_rating >= 0::numeric AND average_rating <= 5::numeric),
  total_deliveries integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now(),
  routes jsonb DEFAULT '[]'::jsonb,
  modes ARRAY DEFAULT '{}'::text[],
  incoterms_supported ARRAY DEFAULT '{}'::text[],
  door_pickup boolean DEFAULT false,
  door_delivery boolean DEFAULT false,
  weight_min_kg numeric,
  weight_max_kg numeric,
  CONSTRAINT logistics_providers_pkey PRIMARY KEY (id)
);
CREATE TABLE public.shipping_quotes (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid,
  provider_id uuid,
  method text NOT NULL CHECK (method = ANY (ARRAY['standard'::text, 'express'::text, 'freight'::text])),
  estimated_days integer NOT NULL CHECK (estimated_days > 0),
  insurance_included boolean DEFAULT false,
  price_sats integer,
  price_fiat numeric,
  currency text DEFAULT 'USD'::text,
  status text DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'accepted'::text, 'rejected'::text, 'expired'::text])),
  valid_until timestamp with time zone NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  product_id uuid,
  quote_type text NOT NULL DEFAULT 'order'::text CHECK (quote_type = ANY (ARRAY['product'::text, 'order'::text])),
  context text NOT NULL DEFAULT 'seller_standing'::text CHECK (context = ANY (ARRAY['seller_standing'::text, 'buyer_rfq'::text])),
  is_seller_estimate boolean NOT NULL DEFAULT false,
  CONSTRAINT shipping_quotes_pkey PRIMARY KEY (id),
  CONSTRAINT shipping_quotes_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id),
  CONSTRAINT shipping_quotes_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.logistics_providers(id),
  CONSTRAINT shipping_quotes_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id)
);
CREATE TABLE public.shipments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid UNIQUE,
  quote_id uuid,
  provider_id uuid,
  tracking_number text NOT NULL UNIQUE,
  status text DEFAULT 'pending_pickup'::text CHECK (status = ANY (ARRAY['pending_pickup'::text, 'picked_up'::text, 'in_transit'::text, 'out_for_delivery'::text, 'delivered'::text, 'failed_delivery'::text, 'returning'::text, 'returned'::text, 'lost'::text, 'cancelled'::text])),
  current_location text,
  estimated_delivery timestamp with time zone,
  proof_of_delivery_hash text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT shipments_pkey PRIMARY KEY (id),
  CONSTRAINT shipments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id),
  CONSTRAINT shipments_quote_id_fkey FOREIGN KEY (quote_id) REFERENCES public.shipping_quotes(id),
  CONSTRAINT shipments_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.logistics_providers(id)
);
CREATE TABLE public.tracking_events (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  shipment_id uuid,
  status text NOT NULL CHECK (status = ANY (ARRAY['pending_pickup'::text, 'picked_up'::text, 'in_transit'::text, 'out_for_delivery'::text, 'delivered'::text, 'failed_delivery'::text, 'returning'::text, 'returned'::text, 'lost'::text, 'cancelled'::text])),
  location text,
  notes text,
  timestamp timestamp with time zone DEFAULT now(),
  CONSTRAINT tracking_events_pkey PRIMARY KEY (id),
  CONSTRAINT tracking_events_shipment_id_fkey FOREIGN KEY (shipment_id) REFERENCES public.shipments(id)
);
CREATE TABLE public.governance_signers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  signer_id text NOT NULL UNIQUE,
  identity_did text,
  public_key text,
  role text NOT NULL CHECK (role = ANY (ARRAY['founder'::text, 'technical'::text, 'treasury'::text, 'other'::text])),
  active boolean DEFAULT true,
  added_at timestamp with time zone DEFAULT now(),
  removed_at timestamp with time zone,
  CONSTRAINT governance_signers_pkey PRIMARY KEY (id)
);
CREATE TABLE public.governance_proposals (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  proposal_number text NOT NULL UNIQUE,
  action text NOT NULL CHECK (action = ANY (ARRAY['update_protocol_fee'::text, 'update_client_fee'::text, 'treasury_withdrawal'::text, 'emergency_pause'::text, 'emergency_unpause'::text, 'add_signer'::text, 'remove_signer'::text, 'update_escrow_duration'::text, 'update_dispute_window'::text, 'schema_migration'::text])),
  params jsonb NOT NULL,
  rationale text NOT NULL,
  proposed_by text NOT NULL,
  status text DEFAULT 'draft'::text CHECK (status = ANY (ARRAY['draft'::text, 'active'::text, 'approved'::text, 'executed'::text, 'rejected'::text, 'expired'::text])),
  required_approvals integer DEFAULT 2,
  current_approvals integer DEFAULT 0,
  voting_starts_at timestamp with time zone,
  voting_ends_at timestamp with time zone,
  executed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT governance_proposals_pkey PRIMARY KEY (id)
);
CREATE TABLE public.governance_approvals (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  proposal_id uuid,
  signer_id text NOT NULL,
  approved boolean NOT NULL,
  signature text,
  comment text,
  approved_at timestamp with time zone DEFAULT now(),
  CONSTRAINT governance_approvals_pkey PRIMARY KEY (id),
  CONSTRAINT governance_approvals_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.governance_proposals(id)
);
CREATE TABLE public.governance_actions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  proposal_id uuid,
  action text NOT NULL,
  params jsonb NOT NULL,
  executed_by text,
  status text DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'success'::text, 'failed'::text])),
  result jsonb,
  error text,
  executed_at timestamp with time zone DEFAULT now(),
  CONSTRAINT governance_actions_pkey PRIMARY KEY (id),
  CONSTRAINT governance_actions_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.governance_proposals(id)
);
CREATE TABLE public.protocol_parameters (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  parameter_name text NOT NULL UNIQUE,
  parameter_value jsonb NOT NULL,
  last_updated_by text,
  last_updated_at timestamp with time zone DEFAULT now(),
  previous_value jsonb,
  change_reason text,
  CONSTRAINT protocol_parameters_pkey PRIMARY KEY (id)
);
CREATE TABLE public.treasury_movements (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  proposal_id uuid,
  movement_type text NOT NULL CHECK (movement_type = ANY (ARRAY['withdrawal'::text, 'deposit'::text, 'grant'::text, 'fee_collection'::text])),
  amount numeric NOT NULL,
  currency text DEFAULT 'BTC'::text,
  recipient text,
  purpose text NOT NULL,
  status text DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'executed'::text, 'failed'::text, 'cancelled'::text])),
  txid text,
  approved_at timestamp with time zone,
  executed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT treasury_movements_pkey PRIMARY KEY (id),
  CONSTRAINT treasury_movements_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES public.governance_proposals(id)
);
CREATE TABLE public.disputes (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  dispute_number text NOT NULL UNIQUE,
  order_id uuid,
  buyer_did text NOT NULL,
  vendor_did text NOT NULL,
  dispute_type text NOT NULL CHECK (dispute_type = ANY (ARRAY['quality'::text, 'non_receipt'::text, 'logistics'::text, 'change_of_mind'::text, 'other'::text])),
  description text NOT NULL,
  evidence jsonb,
  vendor_response jsonb,
  status text DEFAULT 'open'::text CHECK (status = ANY (ARRAY['open'::text, 'awaiting_vendor'::text, 'awaiting_evidence'::text, 'under_review'::text, 'arbitration'::text, 'resolved'::text, 'closed'::text])),
  resolution text CHECK (resolution IS NULL OR (resolution = ANY (ARRAY['full_refund'::text, 'partial_refund'::text, 'no_refund'::text, 'vendor_wins'::text]))),
  resolution_reason text,
  requires_arbitration boolean DEFAULT false,
  arbitrator_id text,
  arbitrator_decision jsonb,
  opened_at timestamp with time zone DEFAULT now(),
  vendor_response_due_at timestamp with time zone,
  resolved_at timestamp with time zone,
  CONSTRAINT disputes_pkey PRIMARY KEY (id),
  CONSTRAINT disputes_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id)
);
CREATE TABLE public.ratings (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid UNIQUE,
  buyer_did text NOT NULL,
  vendor_did text NOT NULL,
  buyer_rating integer CHECK (buyer_rating IS NULL OR buyer_rating >= 1 AND buyer_rating <= 5),
  buyer_comment text,
  buyer_categories jsonb,
  buyer_submitted_at timestamp with time zone,
  vendor_rating integer CHECK (vendor_rating IS NULL OR vendor_rating >= 1 AND vendor_rating <= 5),
  vendor_comment text,
  vendor_categories jsonb,
  vendor_submitted_at timestamp with time zone,
  revealed_at timestamp with time zone,
  transaction_value_sats integer,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT ratings_pkey PRIMARY KEY (id),
  CONSTRAINT ratings_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id)
);
CREATE TABLE public.sanctions_list (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  entity_name text NOT NULL,
  entity_type text,
  aliases ARRAY,
  passport_numbers ARRAY,
  national_ids ARRAY,
  addresses ARRAY,
  birth_date date,
  list_source text NOT NULL,
  program text,
  added_date date NOT NULL,
  active boolean DEFAULT true,
  removed_date date,
  notes text,
  last_updated timestamp with time zone DEFAULT now(),
  CONSTRAINT sanctions_list_pkey PRIMARY KEY (id)
);
CREATE TABLE public.sanctions_checks (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  identity_did text NOT NULL,
  check_type text NOT NULL CHECK (check_type = ANY (ARRAY['kyc_onboarding'::text, 'manual_review'::text, 'periodic'::text])),
  match_found boolean NOT NULL,
  matched_entity_id uuid,
  confidence_score numeric,
  action text CHECK (action = ANY (ARRAY['blocked'::text, 'flagged'::text, 'passed'::text, 'pending'::text])),
  reviewer_id text,
  checked_at timestamp with time zone DEFAULT now(),
  reviewed_at timestamp with time zone,
  CONSTRAINT sanctions_checks_pkey PRIMARY KEY (id),
  CONSTRAINT sanctions_checks_matched_entity_id_fkey FOREIGN KEY (matched_entity_id) REFERENCES public.sanctions_list(id)
);
CREATE TABLE public.tax_rates (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  country_code text NOT NULL,
  region text,
  tax_type text NOT NULL,
  rate numeric NOT NULL,
  product_categories ARRAY,
  threshold_amount numeric,
  effective_from date NOT NULL,
  effective_until date,
  active boolean DEFAULT true,
  description text,
  source_url text,
  last_updated timestamp with time zone DEFAULT now(),
  updated_by text,
  CONSTRAINT tax_rates_pkey PRIMARY KEY (id)
);
CREATE TABLE public.arbitrators (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  identity_did text NOT NULL UNIQUE,
  arbitrator_id text NOT NULL UNIQUE,
  public_key text,
  reputation_score numeric CHECK (reputation_score IS NULL OR reputation_score >= 0::numeric AND reputation_score <= 5::numeric),
  total_cases_handled integer DEFAULT 0,
  successful_resolutions integer DEFAULT 0,
  active boolean DEFAULT true,
  languages ARRAY,
  specializations ARRAY,
  kyc_verified boolean DEFAULT false,
  verified_at timestamp with time zone,
  registered_at timestamp with time zone DEFAULT now(),
  last_active_at timestamp with time zone,
  CONSTRAINT arbitrators_pkey PRIMARY KEY (id)
);
CREATE TABLE public.dispute_events (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  dispute_id uuid,
  event_type text NOT NULL CHECK (event_type = ANY (ARRAY['opened'::text, 'vendor_responded'::text, 'evidence_added'::text, 'escalated'::text, 'arbitrator_assigned'::text, 'decision_made'::text, 'resolved'::text, 'closed'::text])),
  actor_did text NOT NULL,
  description text,
  metadata jsonb,
  occurred_at timestamp with time zone DEFAULT now(),
  CONSTRAINT dispute_events_pkey PRIMARY KEY (id),
  CONSTRAINT dispute_events_dispute_id_fkey FOREIGN KEY (dispute_id) REFERENCES public.disputes(id)
);
CREATE TABLE public.api_keys (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name character varying NOT NULL,
  key_hash character varying NOT NULL UNIQUE,
  key_prefix character varying NOT NULL,
  client_id character varying NOT NULL,
  created_by character varying,
  permissions ARRAY DEFAULT ARRAY[]::text[],
  is_sandbox boolean DEFAULT false,
  is_active boolean DEFAULT true,
  last_used_at timestamp with time zone,
  usage_count integer DEFAULT 0,
  expires_at timestamp with time zone,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT api_keys_pkey PRIMARY KEY (id)
);
CREATE TABLE public.provider_favorites (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_did text NOT NULL,
  provider_id uuid,
  notes text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT provider_favorites_pkey PRIMARY KEY (id),
  CONSTRAINT provider_favorites_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES public.logistics_providers(id)
);
CREATE TABLE public.bitcoin_payment_addresses (
  order_id text NOT NULL,
  address text NOT NULL UNIQUE,
  derivation_path text NOT NULL,
  derivation_index integer NOT NULL,
  expected_amount bigint NOT NULL,
  usd_amount numeric NOT NULL,
  confirmed boolean DEFAULT false,
  confirmations integer DEFAULT 0,
  amount_received bigint,
  txid text,
  block_height integer,
  expires_at timestamp without time zone NOT NULL,
  created_at timestamp without time zone DEFAULT now(),
  confirmed_at timestamp without time zone,
  CONSTRAINT bitcoin_payment_addresses_pkey PRIMARY KEY (order_id)
);
CREATE TABLE public.bitcoin_vendor_payouts (
  order_id text NOT NULL,
  vendor_did text NOT NULL,
  payout_method text NOT NULL CHECK (payout_method = ANY (ARRAY['btc'::text, 'fiat'::text])),
  btc_address text,
  bank_account text,
  amount bigint NOT NULL,
  usd_equivalent numeric NOT NULL,
  status text NOT NULL CHECK (status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text])),
  txid text,
  created_at timestamp without time zone DEFAULT now(),
  completed_at timestamp without time zone,
  CONSTRAINT bitcoin_vendor_payouts_pkey PRIMARY KEY (order_id)
);
CREATE TABLE public.historical_rates (
  id integer NOT NULL DEFAULT nextval('historical_rates_id_seq'::regclass),
  currency text NOT NULL,
  rate numeric NOT NULL,
  timestamp timestamp without time zone DEFAULT now(),
  CONSTRAINT historical_rates_pkey PRIMARY KEY (id)
);
CREATE TABLE public.quote_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  requester_did text NOT NULL,
  product_id uuid,
  origin_country text NOT NULL,
  destination_country text,
  weight_kg numeric NOT NULL,
  dimensions_cm jsonb NOT NULL,
  incoterm text NOT NULL DEFAULT 'DAP'::text,
  hs_code text,
  insurance_required boolean DEFAULT false,
  status text DEFAULT 'open'::text CHECK (status = ANY (ARRAY['open'::text, 'closed'::text, 'expired'::text])),
  created_at timestamp with time zone DEFAULT now(),
  expires_at timestamp with time zone,
  target_provider_id uuid,
  CONSTRAINT quote_requests_pkey PRIMARY KEY (id),
  CONSTRAINT quote_requests_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id),
  CONSTRAINT quote_requests_target_provider_id_fkey FOREIGN KEY (target_provider_id) REFERENCES public.logistics_providers(id)
);