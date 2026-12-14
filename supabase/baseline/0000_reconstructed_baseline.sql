-- Title:    Reconstructed schema baseline (D73)
-- Purpose:  Build schema public on a NEW, EMPTY database so that it matches the live one.
-- Origin:   S47, rebuilt from nine read-only catalogue queries (supabase/introspection/) run on the live database
-- In repo:  yes
-- Kind:     schema build
-- Verdict:  for new databases only

-- DO NOT RUN ON THE LIVE DATABASE. It already has all of this. The guard below stops the script
-- if it finds the identities table.
--
-- This is a picture of the live schema as it was on 13 Dec 2026, not the history of how it was built.
-- It already includes the effects of migrations 0001 to 0004, so do not run those after it.
-- Later migrations (0005 onwards) run on top of it, in order.
--
-- Not included: any data (including settings rows), comments on tables and columns, and everything
-- outside schema public (auth, storage buckets, realtime). Supabase provides the roles anon,
-- authenticated and service_role and the auth functions the policies call.
-- The extensions pg_stat_statements and supabase_vault are managed by Supabase and left to it.

begin;

do $$
begin
  if to_regclass('public.identities') is not null then
    raise exception 'public.identities already exists: this script is for an empty database only';
  end if;
end $$;

set local search_path = public, extensions;
set local check_function_bodies = off;

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;

-- ---------------------------------------------------------------------------
-- Sequence
-- ---------------------------------------------------------------------------
create sequence public.historical_rates_id_seq as integer;

-- ---------------------------------------------------------------------------
-- Tables (41): columns, types, defaults, not null
-- ---------------------------------------------------------------------------
create table public.api_keys (
  id uuid default gen_random_uuid() not null,
  name character varying(255) not null,
  key_hash character varying(64) not null,
  key_prefix character varying(20) not null,
  client_id character varying(255) not null,
  created_by character varying(255),
  permissions text[] default ARRAY[]::text[],
  is_sandbox boolean default false,
  is_active boolean default true,
  last_used_at timestamp with time zone,
  usage_count integer default 0,
  expires_at timestamp with time zone,
  metadata jsonb default '{}'::jsonb,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table public.arbitrators (
  id uuid default gen_random_uuid() not null,
  identity_did text not null,
  arbitrator_id text not null,
  public_key text,
  reputation_score numeric(3,2),
  total_cases_handled integer default 0,
  successful_resolutions integer default 0,
  active boolean default true,
  languages text[],
  specializations text[],
  kyc_verified boolean default false,
  verified_at timestamp with time zone,
  registered_at timestamp with time zone default now(),
  last_active_at timestamp with time zone
);

create table public.bitcoin_payment_addresses (
  order_id text not null,
  address text not null,
  derivation_path text not null,
  derivation_index integer not null,
  expected_amount bigint not null,
  usd_amount numeric not null,
  confirmed boolean default false,
  confirmations integer default 0,
  amount_received bigint,
  txid text,
  block_height integer,
  expires_at timestamp without time zone not null,
  created_at timestamp without time zone default now(),
  confirmed_at timestamp without time zone
);

create table public.bitcoin_vendor_payouts (
  order_id text not null,
  vendor_did text not null,
  payout_method text not null,
  btc_address text,
  bank_account text,
  amount bigint not null,
  usd_equivalent numeric not null,
  status text not null,
  txid text,
  created_at timestamp without time zone default now(),
  completed_at timestamp without time zone
);

create table public.dispute_events (
  id uuid default gen_random_uuid() not null,
  dispute_id uuid,
  event_type text not null,
  actor_did text not null,
  description text,
  metadata jsonb,
  occurred_at timestamp with time zone default now()
);

create table public.disputes (
  id uuid default gen_random_uuid() not null,
  dispute_number text not null,
  order_id uuid,
  buyer_did text not null,
  vendor_did text not null,
  dispute_type text not null,
  description text not null,
  evidence jsonb,
  vendor_response jsonb,
  status text default 'open'::text,
  resolution text,
  resolution_reason text,
  requires_arbitration boolean default false,
  arbitrator_id text,
  arbitrator_decision jsonb,
  opened_at timestamp with time zone default now(),
  vendor_response_due_at timestamp with time zone,
  resolved_at timestamp with time zone
);

create table public.escrow_log (
  id uuid default uuid_generate_v4() not null,
  escrow_id uuid not null,
  action text not null,
  reason text not null,
  timestamp timestamp with time zone default now() not null
);

create table public.escrows (
  id uuid default uuid_generate_v4() not null,
  order_id uuid not null,
  amount jsonb not null,
  status text default 'held'::text not null,
  rules jsonb not null,
  held_at timestamp with time zone not null,
  release_scheduled_at timestamp with time zone,
  released_at timestamp with time zone,
  refunded_at timestamp with time zone,
  dispute_id text
);

create table public.fee_distributions (
  id uuid default uuid_generate_v4() not null,
  order_id uuid not null,
  total_amount jsonb not null,
  protocol_amount jsonb not null,
  client_amount jsonb not null,
  vendor_amount jsonb not null,
  distributed boolean default false not null,
  distributed_at timestamp with time zone,
  vendor_payment_id text,
  protocol_payment_id text,
  client_payment_id text
);

create table public.governance_actions (
  id uuid default gen_random_uuid() not null,
  proposal_id uuid,
  action text not null,
  params jsonb not null,
  executed_by text,
  status text default 'pending'::text,
  result jsonb,
  error text,
  executed_at timestamp with time zone default now()
);

create table public.governance_approvals (
  id uuid default gen_random_uuid() not null,
  proposal_id uuid,
  signer_id text not null,
  approved boolean not null,
  signature text,
  comment text,
  approved_at timestamp with time zone default now()
);

create table public.governance_proposals (
  id uuid default gen_random_uuid() not null,
  proposal_number text not null,
  action text not null,
  params jsonb not null,
  rationale text not null,
  proposed_by text not null,
  status text default 'draft'::text,
  required_approvals integer default 2,
  current_approvals integer default 0,
  voting_starts_at timestamp with time zone,
  voting_ends_at timestamp with time zone,
  executed_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table public.governance_signers (
  id uuid default gen_random_uuid() not null,
  signer_id text not null,
  identity_did text,
  public_key text,
  role text not null,
  active boolean default true,
  added_at timestamp with time zone default now(),
  removed_at timestamp with time zone
);

create table public.historical_rates (
  id integer default nextval('historical_rates_id_seq'::regclass) not null,
  currency text not null,
  rate numeric not null,
  timestamp timestamp without time zone default now()
);

create table public.identities (
  id uuid default uuid_generate_v4() not null,
  did text not null,
  type text not null,
  client_id text not null,
  verification_status text not null,
  public_profile jsonb not null,
  contact_info jsonb,
  metadata jsonb default '{}'::jsonb not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  password_hash text,
  email text,
  public_key text,
  signing_strategy text default 'single_key'::text
);

create table public.identity_status_log (
  id uuid default uuid_generate_v4() not null,
  did text not null,
  status text not null,
  reason text,
  timestamp timestamp with time zone default now() not null
);

create table public.logistics_performance (
  id uuid default uuid_generate_v4() not null,
  logistics_did text not null,
  delivered_on_time boolean not null,
  timestamp timestamp with time zone default now() not null
);

create table public.logistics_providers (
  id uuid default gen_random_uuid() not null,
  business_name text not null,
  identity_did text not null,
  service_regions text[] not null,
  shipping_methods text[] not null,
  insurance_available boolean default false,
  average_rating numeric(3,2),
  total_deliveries integer default 0,
  created_at timestamp with time zone default now(),
  routes jsonb default '[]'::jsonb,
  modes text[] default '{}'::text[],
  incoterms_supported text[] default '{}'::text[],
  door_pickup boolean default false,
  door_delivery boolean default false,
  weight_min_kg numeric(10,2),
  weight_max_kg numeric(10,2)
);

create table public.milestones (
  id uuid default uuid_generate_v4() not null,
  order_id uuid not null,
  name text not null,
  description text,
  sequence integer not null,
  percentage numeric(5,2) not null,
  amount jsonb not null,
  status text default 'pending'::text not null,
  due_date timestamp with time zone,
  required_proof text,
  paid_at timestamp with time zone,
  released_at timestamp with time zone
);

create table public.order_status_log (
  id uuid default uuid_generate_v4() not null,
  order_id uuid not null,
  from_status text not null,
  to_status text not null,
  changed_by text not null,
  reason text,
  metadata jsonb,
  timestamp timestamp with time zone default now() not null
);

create table public.orders (
  id uuid default uuid_generate_v4() not null,
  order_number text not null,
  buyer_did text not null,
  vendor_did text not null,
  client_id text not null,
  type text not null,
  items jsonb not null,
  subtotal jsonb not null,
  fees jsonb not null,
  total jsonb not null,
  shipping_address jsonb not null,
  shipping_method text,
  shipping_cost jsonb,
  payment_method text not null,
  payment_status text default 'pending'::text not null,
  escrow_status text default 'none'::text not null,
  status text default 'payment_pending'::text not null,
  logistics_provider_id text,
  tracking_number text,
  estimated_delivery_date timestamp with time zone,
  actual_delivery_date timestamp with time zone,
  buyer_notes text,
  vendor_notes text,
  internal_notes text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  paid_at timestamp with time zone,
  shipped_at timestamp with time zone,
  delivered_at timestamp with time zone,
  completed_at timestamp with time zone,
  logistics_quote_id uuid,
  logistics_cost numeric(10,2) default 0,
  own_logistics boolean default false
);

create table public.payments (
  id uuid default uuid_generate_v4() not null,
  order_id uuid not null,
  amount jsonb not null,
  method text not null,
  status text default 'pending'::text not null,
  payment_proof jsonb,
  metadata jsonb,
  created_at timestamp with time zone default now() not null,
  processed_at timestamp with time zone
);

create table public.product_index (
  id uuid default uuid_generate_v4() not null,
  product_id uuid not null,
  vendor_did text not null,
  client_id text not null,
  name text not null,
  short_description text,
  category jsonb not null,
  keywords text[] default '{}'::text[],
  base_price jsonb not null,
  origin_country text not null,
  sample_available boolean default false,
  lead_time integer not null,
  status text not null,
  visibility text not null,
  created_at timestamp with time zone not null,
  updated_at timestamp with time zone not null,
  indexed_at timestamp with time zone default now() not null
);

create table public.product_inquiries (
  id uuid default uuid_generate_v4() not null,
  product_id uuid not null,
  vendor_did text not null,
  buyer_did text,
  buyer_email text,
  buyer_name text,
  message text not null,
  quantity integer,
  status text default 'pending'::text not null,
  created_at timestamp with time zone default now() not null,
  replied_at timestamp with time zone
);

create table public.product_views (
  id uuid default uuid_generate_v4() not null,
  product_id uuid not null,
  viewer_did text,
  viewer_ip text,
  viewer_country text,
  referrer text,
  viewed_at timestamp with time zone default now() not null
);

create table public.products (
  id uuid default uuid_generate_v4() not null,
  vendor_did text not null,
  client_id text not null,
  category jsonb not null,
  basic jsonb not null,
  advanced jsonb default '{}'::jsonb not null,
  pricing jsonb not null,
  logistics jsonb not null,
  status text default 'draft'::text not null,
  visibility text default 'public'::text not null,
  stats jsonb default '{"views": 0, "orders": 0, "inquiries": 0}'::jsonb,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  last_synced_at timestamp with time zone,
  incoterm text default 'DAP'::text,
  require_logistics_quote boolean default false,
  hs_code text
);

create table public.protocol_parameters (
  id uuid default gen_random_uuid() not null,
  parameter_name text not null,
  parameter_value jsonb not null,
  last_updated_by text,
  last_updated_at timestamp with time zone default now(),
  previous_value jsonb,
  change_reason text
);

create table public.provider_favorites (
  id uuid default gen_random_uuid() not null,
  user_did text not null,
  provider_id uuid,
  notes text,
  created_at timestamp with time zone default now()
);

create table public.quote_requests (
  id uuid default gen_random_uuid() not null,
  requester_did text not null,
  product_id uuid,
  origin_country text not null,
  destination_country text,
  weight_kg numeric(10,2) not null,
  dimensions_cm jsonb not null,
  incoterm text default 'DAP'::text not null,
  hs_code text,
  insurance_required boolean default false,
  status text default 'open'::text,
  created_at timestamp with time zone default now(),
  expires_at timestamp with time zone,
  target_provider_id uuid
);

create table public.ratings (
  id uuid default gen_random_uuid() not null,
  order_id uuid,
  buyer_did text not null,
  vendor_did text not null,
  buyer_rating integer,
  buyer_comment text,
  buyer_categories jsonb,
  buyer_submitted_at timestamp with time zone,
  vendor_rating integer,
  vendor_comment text,
  vendor_categories jsonb,
  vendor_submitted_at timestamp with time zone,
  revealed_at timestamp with time zone,
  transaction_value_sats integer,
  created_at timestamp with time zone default now()
);

create table public.refunds (
  id uuid default uuid_generate_v4() not null,
  order_id uuid not null,
  payment_id uuid,
  original_amount jsonb not null,
  refund_amount jsonb not null,
  reason text not null,
  notes text,
  status text default 'pending'::text not null,
  initiated_by text not null,
  requested_at timestamp with time zone default now() not null,
  processed_at timestamp with time zone,
  completed_at timestamp with time zone
);

create table public.reputation_proofs (
  id uuid default uuid_generate_v4() not null,
  vendor_did text not null,
  score integer not null,
  transactions_completed integer not null,
  average_rating numeric(3,2) not null,
  generated_at timestamp with time zone not null,
  valid_until timestamp with time zone not null,
  proof_version integer default 1 not null,
  protocol_version text default '1.0.0'::text not null,
  events_hash text,
  signature text not null,
  revoked boolean default false not null,
  revoked_at timestamp with time zone,
  created_at timestamp with time zone default now() not null
);

create table public.reputations (
  id uuid default uuid_generate_v4() not null,
  vendor_did text not null,
  score integer default 50 not null,
  metrics jsonb default '{"disputesWon": 0, "disputesLost": 0, "totalRatings": 0, "averageRating": 0, "disputesTotal": 0, "majorDisputes": 0, "minorDisputes": 0, "responseTimeAvg": 0, "onTimeDeliveryRate": 0, "totalTransactionValue": 0, "transactionsCompleted": 0, "verificationMultiplier": 1.0}'::jsonb not null,
  history jsonb default '[]'::jsonb not null,
  recent_events_hash text,
  last_updated timestamp with time zone default now() not null
);

create table public.sanctions_checks (
  id uuid default gen_random_uuid() not null,
  identity_did text not null,
  check_type text not null,
  match_found boolean not null,
  matched_entity_id uuid,
  confidence_score numeric(3,2),
  action text,
  reviewer_id text,
  checked_at timestamp with time zone default now(),
  reviewed_at timestamp with time zone
);

create table public.sanctions_list (
  id uuid default gen_random_uuid() not null,
  entity_name text not null,
  entity_type text,
  aliases text[],
  passport_numbers text[],
  national_ids text[],
  addresses text[],
  birth_date date,
  list_source text not null,
  program text,
  added_date date not null,
  active boolean default true,
  removed_date date,
  notes text,
  last_updated timestamp with time zone default now()
);

create table public.shipments (
  id uuid default gen_random_uuid() not null,
  order_id uuid,
  quote_id uuid,
  provider_id uuid,
  tracking_number text not null,
  status text default 'pending_pickup'::text,
  current_location text,
  estimated_delivery timestamp with time zone,
  proof_of_delivery_hash text,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table public.shipping_quotes (
  id uuid default gen_random_uuid() not null,
  order_id uuid,
  provider_id uuid,
  method text not null,
  estimated_days integer not null,
  insurance_included boolean default false,
  price_sats integer,
  price_fiat numeric(10,2),
  currency text default 'USD'::text,
  status text default 'pending'::text,
  valid_until timestamp with time zone not null,
  created_at timestamp with time zone default now(),
  product_id uuid,
  quote_type text default 'order'::text not null,
  context text default 'seller_standing'::text not null,
  is_seller_estimate boolean default false not null
);

create table public.tax_rates (
  id uuid default gen_random_uuid() not null,
  country_code text not null,
  region text,
  tax_type text not null,
  rate numeric(5,2) not null,
  product_categories text[],
  threshold_amount numeric(10,2),
  effective_from date not null,
  effective_until date,
  active boolean default true,
  description text,
  source_url text,
  last_updated timestamp with time zone default now(),
  updated_by text
);

create table public.tracking_events (
  id uuid default gen_random_uuid() not null,
  shipment_id uuid,
  status text not null,
  location text,
  notes text,
  timestamp timestamp with time zone default now()
);

create table public.treasury_movements (
  id uuid default gen_random_uuid() not null,
  proposal_id uuid,
  movement_type text not null,
  amount numeric(20,8) not null,
  currency text default 'BTC'::text,
  recipient text,
  purpose text not null,
  status text default 'pending'::text,
  txid text,
  approved_at timestamp with time zone,
  executed_at timestamp with time zone,
  created_at timestamp with time zone default now()
);

create table public.verification_records (
  id uuid default uuid_generate_v4() not null,
  did text not null,
  status text not null,
  verified_by text not null,
  notes text,
  timestamp timestamp with time zone default now() not null
);

alter sequence public.historical_rates_id_seq owned by public.historical_rates.id;

-- ---------------------------------------------------------------------------
-- Primary keys, unique and check constraints
-- ---------------------------------------------------------------------------
alter table public.api_keys add constraint api_keys_key_hash_key UNIQUE (key_hash);
alter table public.api_keys add constraint api_keys_pkey PRIMARY KEY (id);
alter table public.arbitrators add constraint arbitrators_arbitrator_id_key UNIQUE (arbitrator_id);
alter table public.arbitrators add constraint arbitrators_identity_did_key UNIQUE (identity_did);
alter table public.arbitrators add constraint arbitrators_pkey PRIMARY KEY (id);
alter table public.arbitrators add constraint valid_reputation CHECK (((reputation_score IS NULL) OR ((reputation_score >= (0)::numeric) AND (reputation_score <= (5)::numeric))));
alter table public.bitcoin_payment_addresses add constraint bitcoin_payment_addresses_address_key UNIQUE (address);
alter table public.bitcoin_payment_addresses add constraint bitcoin_payment_addresses_pkey PRIMARY KEY (order_id);
alter table public.bitcoin_vendor_payouts add constraint bitcoin_vendor_payouts_payout_method_check CHECK ((payout_method = ANY (ARRAY['btc'::text, 'fiat'::text])));
alter table public.bitcoin_vendor_payouts add constraint bitcoin_vendor_payouts_pkey PRIMARY KEY (order_id);
alter table public.bitcoin_vendor_payouts add constraint bitcoin_vendor_payouts_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text])));
alter table public.dispute_events add constraint dispute_events_pkey PRIMARY KEY (id);
alter table public.dispute_events add constraint valid_event_type CHECK ((event_type = ANY (ARRAY['opened'::text, 'vendor_responded'::text, 'evidence_added'::text, 'escalated'::text, 'arbitrator_assigned'::text, 'decision_made'::text, 'resolved'::text, 'closed'::text])));
alter table public.disputes add constraint disputes_dispute_number_key UNIQUE (dispute_number);
alter table public.disputes add constraint disputes_pkey PRIMARY KEY (id);
alter table public.disputes add constraint valid_dispute_type CHECK ((dispute_type = ANY (ARRAY['quality'::text, 'non_receipt'::text, 'logistics'::text, 'change_of_mind'::text, 'other'::text])));
alter table public.disputes add constraint valid_resolution CHECK (((resolution IS NULL) OR (resolution = ANY (ARRAY['full_refund'::text, 'partial_refund'::text, 'no_refund'::text, 'vendor_wins'::text]))));
alter table public.disputes add constraint valid_status CHECK ((status = ANY (ARRAY['open'::text, 'awaiting_vendor'::text, 'awaiting_evidence'::text, 'under_review'::text, 'arbitration'::text, 'resolved'::text, 'closed'::text])));
alter table public.escrow_log add constraint escrow_log_pkey PRIMARY KEY (id);
alter table public.escrows add constraint escrows_order_id_key UNIQUE (order_id);
alter table public.escrows add constraint escrows_pkey PRIMARY KEY (id);
alter table public.escrows add constraint escrows_status_check CHECK ((status = ANY (ARRAY['none'::text, 'held'::text, 'released'::text, 'refunded'::text, 'disputed'::text])));
alter table public.fee_distributions add constraint fee_distributions_order_id_key UNIQUE (order_id);
alter table public.fee_distributions add constraint fee_distributions_pkey PRIMARY KEY (id);
alter table public.governance_actions add constraint governance_actions_pkey PRIMARY KEY (id);
alter table public.governance_actions add constraint valid_action_status CHECK ((status = ANY (ARRAY['pending'::text, 'success'::text, 'failed'::text])));
alter table public.governance_approvals add constraint governance_approvals_pkey PRIMARY KEY (id);
alter table public.governance_approvals add constraint governance_approvals_proposal_id_signer_id_key UNIQUE (proposal_id, signer_id);
alter table public.governance_proposals add constraint governance_proposals_pkey PRIMARY KEY (id);
alter table public.governance_proposals add constraint governance_proposals_proposal_number_key UNIQUE (proposal_number);
alter table public.governance_proposals add constraint valid_action CHECK ((action = ANY (ARRAY['update_protocol_fee'::text, 'update_client_fee'::text, 'treasury_withdrawal'::text, 'emergency_pause'::text, 'emergency_unpause'::text, 'add_signer'::text, 'remove_signer'::text, 'update_escrow_duration'::text, 'update_dispute_window'::text, 'schema_migration'::text])));
alter table public.governance_proposals add constraint valid_status CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'approved'::text, 'executed'::text, 'rejected'::text, 'expired'::text])));
alter table public.governance_signers add constraint governance_signers_pkey PRIMARY KEY (id);
alter table public.governance_signers add constraint governance_signers_signer_id_key UNIQUE (signer_id);
alter table public.governance_signers add constraint valid_role CHECK ((role = ANY (ARRAY['founder'::text, 'technical'::text, 'treasury'::text, 'other'::text])));
alter table public.historical_rates add constraint historical_rates_pkey PRIMARY KEY (id);
alter table public.identities add constraint did_format CHECK ((did ~ '^did:rangkai:[a-f0-9-]{36}$'::text));
alter table public.identities add constraint identities_did_key UNIQUE (did);
alter table public.identities add constraint identities_pkey PRIMARY KEY (id);
alter table public.identities add constraint identities_type_check CHECK ((type = ANY (ARRAY['kyc'::text, 'nostr'::text, 'anonymous'::text])));
alter table public.identities add constraint identities_verification_status_check CHECK ((verification_status = ANY (ARRAY['pending'::text, 'verified'::text, 'rejected'::text, 'suspended'::text, 'banned'::text, 'inactive'::text])));
alter table public.identity_status_log add constraint identity_status_log_pkey PRIMARY KEY (id);
alter table public.logistics_performance add constraint logistics_performance_pkey PRIMARY KEY (id);
alter table public.logistics_providers add constraint logistics_providers_pkey PRIMARY KEY (id);
alter table public.logistics_providers add constraint valid_rating CHECK (((average_rating IS NULL) OR ((average_rating >= (0)::numeric) AND (average_rating <= (5)::numeric))));
alter table public.milestones add constraint milestones_percentage_check CHECK (((percentage > (0)::numeric) AND (percentage <= (100)::numeric)));
alter table public.milestones add constraint milestones_pkey PRIMARY KEY (id);
alter table public.milestones add constraint milestones_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'due'::text, 'paid'::text, 'released'::text, 'skipped'::text])));
alter table public.order_status_log add constraint order_status_log_pkey PRIMARY KEY (id);
alter table public.orders add constraint orders_escrow_status_check CHECK ((escrow_status = ANY (ARRAY['none'::text, 'held'::text, 'released'::text, 'refunded'::text, 'disputed'::text])));
alter table public.orders add constraint orders_order_number_key UNIQUE (order_number);
alter table public.orders add constraint orders_payment_method_check CHECK ((payment_method = ANY (ARRAY['lightning'::text, 'bitcoin_onchain'::text, 'stripe'::text, 'paypal'::text, 'bank_transfer'::text, 'other'::text])));
alter table public.orders add constraint orders_payment_status_check CHECK ((payment_status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text, 'refunded'::text, 'partially_refunded'::text])));
alter table public.orders add constraint orders_pkey PRIMARY KEY (id);
alter table public.orders add constraint orders_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'payment_pending'::text, 'payment_failed'::text, 'paid'::text, 'confirmed'::text, 'processing'::text, 'shipped'::text, 'delivered'::text, 'completed'::text, 'cancelled'::text, 'disputed'::text, 'refunded'::text])));
alter table public.orders add constraint orders_type_check CHECK ((type = ANY (ARRAY['sample'::text, 'wholesale'::text, 'custom'::text])));
alter table public.payments add constraint payments_method_check CHECK ((method = ANY (ARRAY['lightning'::text, 'bitcoin_onchain'::text, 'stripe'::text, 'paypal'::text, 'bank_transfer'::text, 'other'::text])));
alter table public.payments add constraint payments_pkey PRIMARY KEY (id);
alter table public.payments add constraint payments_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text, 'refunded'::text, 'partially_refunded'::text])));
alter table public.product_index add constraint product_index_pkey PRIMARY KEY (id);
alter table public.product_index add constraint product_index_product_id_key UNIQUE (product_id);
alter table public.product_index add constraint product_index_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'inactive'::text, 'out_of_stock'::text, 'discontinued'::text])));
alter table public.product_index add constraint product_index_visibility_check CHECK ((visibility = ANY (ARRAY['public'::text, 'private'::text, 'unlisted'::text])));
alter table public.product_inquiries add constraint product_inquiries_pkey PRIMARY KEY (id);
alter table public.product_inquiries add constraint product_inquiries_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'replied'::text, 'converted'::text, 'closed'::text])));
alter table public.product_views add constraint product_views_pkey PRIMARY KEY (id);
alter table public.products add constraint products_incoterm_check CHECK ((incoterm = ANY (ARRAY['EXW'::text, 'FOB'::text, 'DAP'::text, 'DDP'::text])));
alter table public.products add constraint products_pkey PRIMARY KEY (id);
alter table public.products add constraint products_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'inactive'::text, 'out_of_stock'::text, 'discontinued'::text])));
alter table public.products add constraint products_visibility_check CHECK ((visibility = ANY (ARRAY['public'::text, 'private'::text, 'unlisted'::text])));
alter table public.protocol_parameters add constraint protocol_parameters_parameter_name_key UNIQUE (parameter_name);
alter table public.protocol_parameters add constraint protocol_parameters_pkey PRIMARY KEY (id);
alter table public.provider_favorites add constraint provider_favorites_pkey PRIMARY KEY (id);
alter table public.provider_favorites add constraint provider_favorites_user_did_provider_id_key UNIQUE (user_did, provider_id);
alter table public.quote_requests add constraint quote_requests_pkey PRIMARY KEY (id);
alter table public.quote_requests add constraint quote_requests_status_check CHECK ((status = ANY (ARRAY['open'::text, 'closed'::text, 'expired'::text])));
alter table public.ratings add constraint ratings_order_id_key UNIQUE (order_id);
alter table public.ratings add constraint ratings_pkey PRIMARY KEY (id);
alter table public.ratings add constraint valid_buyer_rating CHECK (((buyer_rating IS NULL) OR ((buyer_rating >= 1) AND (buyer_rating <= 5))));
alter table public.ratings add constraint valid_vendor_rating CHECK (((vendor_rating IS NULL) OR ((vendor_rating >= 1) AND (vendor_rating <= 5))));
alter table public.refunds add constraint refunds_pkey PRIMARY KEY (id);
alter table public.refunds add constraint refunds_reason_check CHECK ((reason = ANY (ARRAY['buyer_cancelled'::text, 'vendor_cancelled'::text, 'out_of_stock'::text, 'quality_issue'::text, 'delivery_failed'::text, 'dispute_resolved'::text, 'other'::text])));
alter table public.refunds add constraint refunds_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text])));
alter table public.reputation_proofs add constraint reputation_proofs_pkey PRIMARY KEY (id);
alter table public.reputations add constraint reputations_pkey PRIMARY KEY (id);
alter table public.reputations add constraint reputations_score_check CHECK (((score >= 0) AND (score <= 500)));
alter table public.reputations add constraint reputations_vendor_did_key UNIQUE (vendor_did);
alter table public.sanctions_checks add constraint sanctions_checks_pkey PRIMARY KEY (id);
alter table public.sanctions_checks add constraint valid_action CHECK ((action = ANY (ARRAY['blocked'::text, 'flagged'::text, 'passed'::text, 'pending'::text])));
alter table public.sanctions_checks add constraint valid_check_type CHECK ((check_type = ANY (ARRAY['kyc_onboarding'::text, 'manual_review'::text, 'periodic'::text])));
alter table public.sanctions_list add constraint sanctions_list_pkey PRIMARY KEY (id);
alter table public.shipments add constraint shipments_order_id_key UNIQUE (order_id);
alter table public.shipments add constraint shipments_pkey PRIMARY KEY (id);
alter table public.shipments add constraint shipments_tracking_number_key UNIQUE (tracking_number);
alter table public.shipments add constraint valid_shipment_status CHECK ((status = ANY (ARRAY['pending_pickup'::text, 'picked_up'::text, 'in_transit'::text, 'out_for_delivery'::text, 'delivered'::text, 'failed_delivery'::text, 'returning'::text, 'returned'::text, 'lost'::text, 'cancelled'::text])));
alter table public.shipping_quotes add constraint positive_days CHECK ((estimated_days > 0));
alter table public.shipping_quotes add constraint quote_has_provider_or_estimate CHECK (((provider_id IS NOT NULL) OR (is_seller_estimate = true)));
alter table public.shipping_quotes add constraint shipping_quotes_context_check CHECK ((context = ANY (ARRAY['seller_standing'::text, 'buyer_rfq'::text])));
alter table public.shipping_quotes add constraint shipping_quotes_pkey PRIMARY KEY (id);
alter table public.shipping_quotes add constraint shipping_quotes_quote_type_check CHECK ((quote_type = ANY (ARRAY['product'::text, 'order'::text])));
alter table public.shipping_quotes add constraint valid_method CHECK ((method = ANY (ARRAY['standard'::text, 'express'::text, 'freight'::text])));
alter table public.shipping_quotes add constraint valid_price CHECK (((price_sats IS NOT NULL) OR (price_fiat IS NOT NULL)));
alter table public.shipping_quotes add constraint valid_status CHECK ((status = ANY (ARRAY['pending'::text, 'accepted'::text, 'rejected'::text, 'expired'::text])));
alter table public.tax_rates add constraint tax_rates_pkey PRIMARY KEY (id);
alter table public.tracking_events add constraint tracking_events_pkey PRIMARY KEY (id);
alter table public.tracking_events add constraint valid_event_status CHECK ((status = ANY (ARRAY['pending_pickup'::text, 'picked_up'::text, 'in_transit'::text, 'out_for_delivery'::text, 'delivered'::text, 'failed_delivery'::text, 'returning'::text, 'returned'::text, 'lost'::text, 'cancelled'::text])));
alter table public.treasury_movements add constraint treasury_movements_pkey PRIMARY KEY (id);
alter table public.treasury_movements add constraint valid_movement_status CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'executed'::text, 'failed'::text, 'cancelled'::text])));
alter table public.treasury_movements add constraint valid_movement_type CHECK ((movement_type = ANY (ARRAY['withdrawal'::text, 'deposit'::text, 'grant'::text, 'fee_collection'::text])));
alter table public.verification_records add constraint verification_records_pkey PRIMARY KEY (id);
alter table public.verification_records add constraint verification_records_status_check CHECK ((status = ANY (ARRAY['verified'::text, 'rejected'::text])));

-- ---------------------------------------------------------------------------
-- Foreign keys
-- ---------------------------------------------------------------------------
alter table public.dispute_events add constraint dispute_events_dispute_id_fkey FOREIGN KEY (dispute_id) REFERENCES disputes(id) ON DELETE CASCADE;
alter table public.disputes add constraint disputes_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
alter table public.escrow_log add constraint escrow_log_escrow_id_fkey FOREIGN KEY (escrow_id) REFERENCES escrows(id) ON DELETE CASCADE;
alter table public.escrows add constraint escrows_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public.fee_distributions add constraint fee_distributions_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public.governance_actions add constraint governance_actions_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES governance_proposals(id) ON DELETE RESTRICT;
alter table public.governance_approvals add constraint governance_approvals_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES governance_proposals(id) ON DELETE CASCADE;
alter table public.identity_status_log add constraint identity_status_log_did_fkey FOREIGN KEY (did) REFERENCES identities(did) ON DELETE CASCADE;
alter table public.logistics_performance add constraint logistics_performance_logistics_did_fkey FOREIGN KEY (logistics_did) REFERENCES identities(did) ON DELETE CASCADE;
alter table public.milestones add constraint milestones_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public.order_status_log add constraint order_status_log_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public.orders add constraint orders_buyer_did_fkey FOREIGN KEY (buyer_did) REFERENCES identities(did) ON DELETE RESTRICT;
alter table public.orders add constraint orders_logistics_quote_id_fkey FOREIGN KEY (logistics_quote_id) REFERENCES shipping_quotes(id);
alter table public.orders add constraint orders_vendor_did_fkey FOREIGN KEY (vendor_did) REFERENCES identities(did) ON DELETE RESTRICT;
alter table public.payments add constraint payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public.product_index add constraint product_index_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
alter table public.product_index add constraint product_index_vendor_did_fkey FOREIGN KEY (vendor_did) REFERENCES identities(did) ON DELETE CASCADE;
alter table public.product_inquiries add constraint product_inquiries_buyer_did_fkey FOREIGN KEY (buyer_did) REFERENCES identities(did) ON DELETE SET NULL;
alter table public.product_inquiries add constraint product_inquiries_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
alter table public.product_inquiries add constraint product_inquiries_vendor_did_fkey FOREIGN KEY (vendor_did) REFERENCES identities(did) ON DELETE CASCADE;
alter table public.product_views add constraint product_views_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
alter table public.products add constraint products_vendor_did_fkey FOREIGN KEY (vendor_did) REFERENCES identities(did) ON DELETE CASCADE;
alter table public.provider_favorites add constraint provider_favorites_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES logistics_providers(id) ON DELETE CASCADE;
alter table public.quote_requests add constraint quote_requests_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
alter table public.quote_requests add constraint quote_requests_target_provider_id_fkey FOREIGN KEY (target_provider_id) REFERENCES logistics_providers(id) ON DELETE SET NULL;
alter table public.ratings add constraint ratings_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
alter table public.refunds add constraint refunds_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public.refunds add constraint refunds_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL;
alter table public.reputation_proofs add constraint reputation_proofs_vendor_did_fkey FOREIGN KEY (vendor_did) REFERENCES identities(did) ON DELETE CASCADE;
alter table public.reputations add constraint reputations_vendor_did_fkey FOREIGN KEY (vendor_did) REFERENCES identities(did) ON DELETE CASCADE;
alter table public.sanctions_checks add constraint sanctions_checks_matched_entity_id_fkey FOREIGN KEY (matched_entity_id) REFERENCES sanctions_list(id);
alter table public.shipments add constraint shipments_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public.shipments add constraint shipments_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES logistics_providers(id) ON DELETE RESTRICT;
alter table public.shipments add constraint shipments_quote_id_fkey FOREIGN KEY (quote_id) REFERENCES shipping_quotes(id) ON DELETE RESTRICT;
alter table public.shipping_quotes add constraint shipping_quotes_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public.shipping_quotes add constraint shipping_quotes_product_id_fkey FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
alter table public.shipping_quotes add constraint shipping_quotes_provider_id_fkey FOREIGN KEY (provider_id) REFERENCES logistics_providers(id) ON DELETE RESTRICT;
alter table public.tracking_events add constraint tracking_events_shipment_id_fkey FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE CASCADE;
alter table public.treasury_movements add constraint treasury_movements_proposal_id_fkey FOREIGN KEY (proposal_id) REFERENCES governance_proposals(id);
alter table public.verification_records add constraint verification_records_did_fkey FOREIGN KEY (did) REFERENCES identities(did) ON DELETE CASCADE;

-- ---------------------------------------------------------------------------
-- Indexes not already created by a constraint above
-- ---------------------------------------------------------------------------
CREATE INDEX idx_api_keys_client_id ON public.api_keys USING btree (client_id);
CREATE INDEX idx_api_keys_created_by ON public.api_keys USING btree (created_by);
CREATE INDEX idx_api_keys_expires_at ON public.api_keys USING btree (expires_at) WHERE (expires_at IS NOT NULL);
CREATE INDEX idx_api_keys_is_active ON public.api_keys USING btree (is_active) WHERE (is_active = true);
CREATE INDEX idx_api_keys_key_hash ON public.api_keys USING btree (key_hash);
CREATE INDEX idx_arbitrators_active ON public.arbitrators USING btree (active);
CREATE INDEX idx_arbitrators_reputation ON public.arbitrators USING btree (reputation_score);
CREATE INDEX idx_bitcoin_addresses_order ON public.bitcoin_payment_addresses USING btree (order_id);
CREATE INDEX idx_dispute_events_dispute ON public.dispute_events USING btree (dispute_id);
CREATE INDEX idx_dispute_events_type ON public.dispute_events USING btree (event_type);
CREATE INDEX idx_disputes_buyer ON public.disputes USING btree (buyer_did);
CREATE INDEX idx_disputes_order ON public.disputes USING btree (order_id);
CREATE INDEX idx_disputes_status ON public.disputes USING btree (status);
CREATE INDEX idx_disputes_vendor ON public.disputes USING btree (vendor_did);
CREATE INDEX idx_escrow_log_escrow_id ON public.escrow_log USING btree (escrow_id);
CREATE INDEX idx_escrow_log_timestamp ON public.escrow_log USING btree ("timestamp" DESC);
CREATE INDEX idx_escrows_order_id ON public.escrows USING btree (order_id);
CREATE INDEX idx_escrows_release_scheduled ON public.escrows USING btree (release_scheduled_at);
CREATE INDEX idx_escrows_status ON public.escrows USING btree (status);
CREATE INDEX idx_fee_distributions_distributed ON public.fee_distributions USING btree (distributed);
CREATE INDEX idx_fee_distributions_order_id ON public.fee_distributions USING btree (order_id);
CREATE INDEX idx_actions_proposal ON public.governance_actions USING btree (proposal_id);
CREATE INDEX idx_actions_status ON public.governance_actions USING btree (status);
CREATE INDEX idx_approvals_proposal ON public.governance_approvals USING btree (proposal_id);
CREATE INDEX idx_approvals_signer ON public.governance_approvals USING btree (signer_id);
CREATE INDEX idx_proposals_action ON public.governance_proposals USING btree (action);
CREATE INDEX idx_proposals_status ON public.governance_proposals USING btree (status);
CREATE INDEX idx_signers_active ON public.governance_signers USING btree (active);
CREATE INDEX idx_historical_rates_currency_timestamp ON public.historical_rates USING btree (currency, "timestamp" DESC);
CREATE INDEX idx_identities_client_id ON public.identities USING btree (client_id);
CREATE INDEX idx_identities_created_at ON public.identities USING btree (created_at DESC);
CREATE INDEX idx_identities_did ON public.identities USING btree (did);
CREATE INDEX idx_identities_email ON public.identities USING btree (email) WHERE (email IS NOT NULL);
CREATE INDEX idx_identities_type ON public.identities USING btree (type);
CREATE INDEX idx_identities_verification_status ON public.identities USING btree (verification_status);
CREATE INDEX idx_status_log_did ON public.identity_status_log USING btree (did);
CREATE INDEX idx_status_log_timestamp ON public.identity_status_log USING btree ("timestamp" DESC);
CREATE INDEX idx_logistics_performance_did ON public.logistics_performance USING btree (logistics_did);
CREATE INDEX idx_logistics_performance_timestamp ON public.logistics_performance USING btree ("timestamp" DESC);
CREATE INDEX idx_providers_identity ON public.logistics_providers USING btree (identity_did);
CREATE INDEX idx_providers_regions ON public.logistics_providers USING gin (service_regions);
CREATE INDEX idx_milestones_order_id ON public.milestones USING btree (order_id);
CREATE INDEX idx_milestones_sequence ON public.milestones USING btree (order_id, sequence);
CREATE INDEX idx_milestones_status ON public.milestones USING btree (status);
CREATE INDEX idx_order_status_log_order_id ON public.order_status_log USING btree (order_id);
CREATE INDEX idx_order_status_log_timestamp ON public.order_status_log USING btree ("timestamp" DESC);
CREATE INDEX idx_orders_buyer_did ON public.orders USING btree (buyer_did);
CREATE INDEX idx_orders_client_id ON public.orders USING btree (client_id);
CREATE INDEX idx_orders_created_at ON public.orders USING btree (created_at DESC);
CREATE INDEX idx_orders_escrow_status ON public.orders USING btree (escrow_status);
CREATE INDEX idx_orders_order_number ON public.orders USING btree (order_number);
CREATE INDEX idx_orders_payment_status ON public.orders USING btree (payment_status);
CREATE INDEX idx_orders_status ON public.orders USING btree (status);
CREATE INDEX idx_orders_vendor_did ON public.orders USING btree (vendor_did);
CREATE INDEX idx_payments_created_at ON public.payments USING btree (created_at DESC);
CREATE INDEX idx_payments_method ON public.payments USING btree (method);
CREATE INDEX idx_payments_order_id ON public.payments USING btree (order_id);
CREATE INDEX idx_payments_status ON public.payments USING btree (status);
CREATE INDEX idx_product_index_category_primary ON public.product_index USING btree (((category ->> 'primary'::text)));
CREATE INDEX idx_product_index_client_id ON public.product_index USING btree (client_id);
CREATE INDEX idx_product_index_keywords ON public.product_index USING gin (keywords);
CREATE INDEX idx_product_index_name_search ON public.product_index USING gin (to_tsvector('english'::regconfig, name));
CREATE INDEX idx_product_index_origin_country ON public.product_index USING btree (origin_country);
CREATE INDEX idx_product_index_price_amount ON public.product_index USING btree ((((base_price ->> 'amount'::text))::numeric));
CREATE INDEX idx_product_index_sample_available ON public.product_index USING btree (sample_available);
CREATE INDEX idx_product_index_status ON public.product_index USING btree (status);
CREATE INDEX idx_product_index_vendor_did ON public.product_index USING btree (vendor_did);
CREATE INDEX idx_product_index_visibility ON public.product_index USING btree (visibility);
CREATE INDEX idx_inquiries_buyer_did ON public.product_inquiries USING btree (buyer_did);
CREATE INDEX idx_inquiries_created_at ON public.product_inquiries USING btree (created_at DESC);
CREATE INDEX idx_inquiries_product_id ON public.product_inquiries USING btree (product_id);
CREATE INDEX idx_inquiries_status ON public.product_inquiries USING btree (status);
CREATE INDEX idx_inquiries_vendor_did ON public.product_inquiries USING btree (vendor_did);
CREATE INDEX idx_product_views_product_id ON public.product_views USING btree (product_id);
CREATE INDEX idx_product_views_viewed_at ON public.product_views USING btree (viewed_at DESC);
CREATE INDEX idx_products_category_primary ON public.products USING btree (((category ->> 'primary'::text)));
CREATE INDEX idx_products_category_subcategory ON public.products USING btree (((category ->> 'subcategory'::text)));
CREATE INDEX idx_products_client_id ON public.products USING btree (client_id);
CREATE INDEX idx_products_created_at ON public.products USING btree (created_at DESC);
CREATE INDEX idx_products_description_search ON public.products USING gin (to_tsvector('english'::regconfig, (basic ->> 'description'::text)));
CREATE INDEX idx_products_name_search ON public.products USING gin (to_tsvector('english'::regconfig, (basic ->> 'name'::text)));
CREATE INDEX idx_products_status ON public.products USING btree (status);
CREATE INDEX idx_products_vendor_did ON public.products USING btree (vendor_did);
CREATE INDEX idx_products_visibility ON public.products USING btree (visibility);
CREATE INDEX idx_parameters_name ON public.protocol_parameters USING btree (parameter_name);
CREATE INDEX idx_favorites_created ON public.provider_favorites USING btree (created_at DESC);
CREATE INDEX idx_favorites_provider ON public.provider_favorites USING btree (provider_id);
CREATE INDEX idx_favorites_user ON public.provider_favorites USING btree (user_did);
CREATE INDEX idx_quote_requests_product ON public.quote_requests USING btree (product_id);
CREATE INDEX idx_quote_requests_requester ON public.quote_requests USING btree (requester_did);
CREATE INDEX idx_quote_requests_status ON public.quote_requests USING btree (status);
CREATE INDEX idx_ratings_buyer ON public.ratings USING btree (buyer_did);
CREATE INDEX idx_ratings_order ON public.ratings USING btree (order_id);
CREATE INDEX idx_ratings_revealed ON public.ratings USING btree (revealed_at);
CREATE INDEX idx_ratings_vendor ON public.ratings USING btree (vendor_did);
CREATE INDEX idx_refunds_order_id ON public.refunds USING btree (order_id);
CREATE INDEX idx_refunds_payment_id ON public.refunds USING btree (payment_id);
CREATE INDEX idx_refunds_requested_at ON public.refunds USING btree (requested_at DESC);
CREATE INDEX idx_refunds_status ON public.refunds USING btree (status);
CREATE INDEX idx_proofs_generated_at ON public.reputation_proofs USING btree (generated_at DESC);
CREATE INDEX idx_proofs_revoked ON public.reputation_proofs USING btree (revoked);
CREATE INDEX idx_proofs_valid_until ON public.reputation_proofs USING btree (valid_until);
CREATE INDEX idx_proofs_vendor_did ON public.reputation_proofs USING btree (vendor_did);
CREATE INDEX idx_reputations_last_updated ON public.reputations USING btree (last_updated DESC);
CREATE INDEX idx_reputations_score ON public.reputations USING btree (score DESC);
CREATE INDEX idx_reputations_vendor_did ON public.reputations USING btree (vendor_did);
CREATE INDEX idx_sanctions_checks_action ON public.sanctions_checks USING btree (action);
CREATE INDEX idx_sanctions_checks_identity ON public.sanctions_checks USING btree (identity_did);
CREATE INDEX idx_sanctions_checks_match ON public.sanctions_checks USING btree (match_found);
CREATE INDEX idx_sanctions_active ON public.sanctions_list USING btree (active);
CREATE INDEX idx_sanctions_name ON public.sanctions_list USING btree (entity_name);
CREATE INDEX idx_sanctions_source ON public.sanctions_list USING btree (list_source);
CREATE INDEX idx_shipments_order ON public.shipments USING btree (order_id);
CREATE INDEX idx_shipments_provider ON public.shipments USING btree (provider_id);
CREATE INDEX idx_shipments_status ON public.shipments USING btree (status);
CREATE INDEX idx_shipments_tracking ON public.shipments USING btree (tracking_number);
CREATE INDEX idx_quotes_order ON public.shipping_quotes USING btree (order_id);
CREATE INDEX idx_quotes_provider ON public.shipping_quotes USING btree (provider_id);
CREATE INDEX idx_quotes_status ON public.shipping_quotes USING btree (status);
CREATE INDEX idx_shipping_quotes_product ON public.shipping_quotes USING btree (product_id) WHERE (product_id IS NOT NULL);
CREATE UNIQUE INDEX one_accepted_standing_quote_per_product ON public.shipping_quotes USING btree (product_id) WHERE ((status = 'accepted'::text) AND (context = 'seller_standing'::text));
CREATE INDEX idx_tax_rates_active ON public.tax_rates USING btree (active);
CREATE INDEX idx_tax_rates_country ON public.tax_rates USING btree (country_code);
CREATE INDEX idx_events_shipment ON public.tracking_events USING btree (shipment_id);
CREATE INDEX idx_events_timestamp ON public.tracking_events USING btree ("timestamp");
CREATE INDEX idx_treasury_proposal ON public.treasury_movements USING btree (proposal_id);
CREATE INDEX idx_treasury_status ON public.treasury_movements USING btree (status);
CREATE INDEX idx_verification_records_did ON public.verification_records USING btree (did);
CREATE INDEX idx_verification_records_timestamp ON public.verification_records USING btree ("timestamp" DESC);

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.boost_reputation_score(p_vendor_did text, p_boost_amount integer)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
  UPDATE reputations
  SET 
    score = LEAST(score + p_boost_amount, 500), -- Cap at 500
    last_updated = NOW()
  WHERE vendor_did = p_vendor_did;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.increment_product_stat(p_product_id uuid, p_stat text)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF p_stat = 'views' THEN
    UPDATE products
    SET stats = jsonb_set(stats, '{views}', ((stats->>'views')::int + 1)::text::jsonb)
    WHERE id = p_product_id;
  ELSIF p_stat = 'inquiries' THEN
    UPDATE products
    SET stats = jsonb_set(stats, '{inquiries}', ((stats->>'inquiries')::int + 1)::text::jsonb)
    WHERE id = p_product_id;
  ELSIF p_stat = 'orders' THEN
    UPDATE products
    SET stats = jsonb_set(stats, '{orders}', ((stats->>'orders')::int + 1)::text::jsonb)
    WHERE id = p_product_id;
  END IF;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.mark_order_paid_with_escrow(p_order_id uuid, p_payment_id text, p_changed_by text, p_escrow_rules jsonb, p_release_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_order     public.orders%rowtype;
  v_escrow_id uuid;
begin
  if p_changed_by is null or btrim(p_changed_by) = '' then
    raise exception 'changed_by is required' using errcode = 'RK400';
  end if;
  if p_escrow_rules is null then
    raise exception 'escrow rules are required' using errcode = 'RK400';
  end if;

  -- Lock the order row: two callers for one payment (route and scheduler, or a
  -- webhook retry) now run one after the other.
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'RK404';
  end if;

  -- Already done: paid, and its escrow exists. Change nothing.
  if v_order.status = 'paid' then
    select id into v_escrow_id from public.escrows where order_id = p_order_id;
    if v_escrow_id is not null then
      return jsonb_build_object(
        'result', 'already_done',
        'order_id', p_order_id,
        'escrow_id', v_escrow_id
      );
    end if;
  end if;

  if v_order.status <> 'payment_pending' then
    raise exception 'order % cannot be marked paid from status %',
      p_order_id, v_order.status using errcode = 'RK409';
  end if;

  -- Never create an escrow with an empty amount (the B52 failure).
  if v_order.total is null
     or jsonb_typeof(v_order.total -> 'amount') is distinct from 'number'
     or coalesce(v_order.total ->> 'currency', '') = '' then
    raise exception 'order % has no valid total', p_order_id using errcode = 'RK400';
  end if;

  update public.orders
     set status         = 'paid',
         payment_status = 'completed',
         escrow_status  = 'held',
         paid_at        = now()
   where id = p_order_id;

  insert into public.order_status_log
    (order_id, from_status, to_status, changed_by, reason, metadata)
  values
    (p_order_id, 'payment_pending', 'paid', p_changed_by, 'Payment confirmed',
     jsonb_build_object('paymentId', p_payment_id));

  -- The amount is read from the order here, never taken from the caller.
  insert into public.escrows
    (order_id, amount, status, rules, held_at, release_scheduled_at)
  values
    (p_order_id, v_order.total, 'held', p_escrow_rules, now(), p_release_at)
  on conflict (order_id) do nothing
  returning id into v_escrow_id;

  -- With the row lock above a conflict cannot come from a concurrent call. It
  -- means an escrow already exists for an order that was still payment_pending.
  -- Raise, so the whole transaction rolls back, and let a person look.
  if v_escrow_id is null then
    raise exception 'order % is payment_pending but already has an escrow', p_order_id
      using errcode = 'RK409';
  end if;

  return jsonb_build_object(
    'result', 'paid',
    'order_id', p_order_id,
    'escrow_id', v_escrow_id
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.open_dispute_with_escrow(p_order_id uuid, p_buyer_did text, p_dispute_type text, p_description text, p_evidence jsonb, p_dispute_number text, p_window_hours integer, p_vendor_due_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_order     public.orders%rowtype;
  v_escrow    public.escrows%rowtype;
  v_dispute   uuid;
begin
  if p_order_id is null
     or p_buyer_did is null or btrim(p_buyer_did) = ''
     or p_dispute_type is null or p_dispute_type not in ('quality','non_receipt','logistics','change_of_mind','other')
     or p_description is null or btrim(p_description) = ''
     or p_dispute_number is null or btrim(p_dispute_number) = ''
     or p_window_hours is null or p_window_hours <= 0
     or p_vendor_due_at is null then
    raise exception 'order id, buyer, a valid dispute type, a description, a dispute number, a window and a vendor deadline are all required'
      using errcode = 'RK400';
  end if;

  -- Lock order: order, then escrow. (The resolve function locks dispute, order, escrow; this one
  -- takes no lock on a dispute row, so the two cannot wait on each other.)
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order % not found', p_order_id using errcode = 'RK404';
  end if;
  if v_order.buyer_did <> p_buyer_did then
    raise exception 'only the buyer of order % can open a dispute', p_order_id using errcode = 'RK403';
  end if;
  if v_order.status <> 'delivered' or v_order.delivered_at is null then
    raise exception 'order % is %, only a delivered order can be disputed', p_order_id, v_order.status
      using errcode = 'RK409';
  end if;
  if now() - v_order.delivered_at > make_interval(hours => p_window_hours) then
    raise exception 'the dispute window (% hours after delivery) has expired for order %', p_window_hours, p_order_id
      using errcode = 'RK409';
  end if;
  if exists (select 1 from public.disputes where order_id = p_order_id) then
    raise exception 'a dispute already exists for order %', p_order_id using errcode = 'RK409';
  end if;

  select * into v_escrow from public.escrows where order_id = p_order_id for update;
  if not found then
    raise exception 'order % has no escrow to freeze', p_order_id using errcode = 'RK404';
  end if;
  if v_escrow.status <> 'held' then
    raise exception 'escrow for order % is %, not held', p_order_id, v_escrow.status using errcode = 'RK409';
  end if;

  insert into public.disputes (dispute_number, order_id, buyer_did, vendor_did, dispute_type,
                               description, evidence, status, vendor_response_due_at)
    values (p_dispute_number, p_order_id, p_buyer_did, v_order.vendor_did, p_dispute_type,
            p_description, coalesce(p_evidence, '{}'::jsonb), 'awaiting_vendor', p_vendor_due_at)
    returning id into v_dispute;

  update public.orders set status = 'disputed', escrow_status = 'disputed' where id = p_order_id;

  insert into public.order_status_log (order_id, from_status, to_status, changed_by, reason, metadata)
    values (p_order_id, 'delivered', 'disputed', p_buyer_did,
            'Dispute ' || p_dispute_number || ' opened by buyer',
            jsonb_build_object('disputeId', v_dispute, 'disputeType', p_dispute_type));

  update public.escrows set status = 'disputed', dispute_id = v_dispute::text where id = v_escrow.id;

  insert into public.escrow_log (escrow_id, action, reason, "timestamp")
    values (v_escrow.id, 'disputed', 'Dispute ' || p_dispute_number || ' opened for order ' || p_order_id, now());

  insert into public.dispute_events (dispute_id, event_type, actor_did, description, occurred_at)
    values (v_dispute, 'opened', p_buyer_did, 'Dispute opened by buyer', now());

  return jsonb_build_object('result','opened','dispute_id',v_dispute,'dispute_number',p_dispute_number,'order_id',p_order_id);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.resolve_dispute_with_escrow(p_dispute_id uuid, p_resolution text, p_reason text, p_resolved_by text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_dispute      public.disputes%rowtype;
  v_order        public.orders%rowtype;
  v_escrow       public.escrows%rowtype;
  v_refund       boolean;
  v_new_status   text;
  v_new_escrow   text;
begin
  if p_dispute_id is null
     or p_resolution is null or p_resolution not in ('full_refund','partial_refund','no_refund','vendor_wins')
     or p_reason is null or btrim(p_reason) = ''
     or p_resolved_by is null or btrim(p_resolved_by) = '' then
    raise exception 'dispute id, a valid resolution, a reason and resolved_by are all required'
      using errcode = 'RK400';
  end if;

  -- Lock order: dispute, then order, then escrow (the same order every function that touches
  -- these rows must use, so two of them can never wait on each other).
  select * into v_dispute from public.disputes where id = p_dispute_id for update;
  if not found then
    raise exception 'dispute % not found', p_dispute_id using errcode = 'RK404';
  end if;

  if v_dispute.status = 'resolved' then
    if v_dispute.resolution = p_resolution then
      return jsonb_build_object('result','already_done','dispute_id',p_dispute_id);
    end if;
    raise exception 'dispute % is already resolved as %', p_dispute_id, v_dispute.resolution
      using errcode = 'RK409';
  end if;
  if v_dispute.status = 'closed' then
    raise exception 'dispute % is closed', p_dispute_id using errcode = 'RK409';
  end if;
  if v_dispute.order_id is null then
    raise exception 'dispute % has no order', p_dispute_id using errcode = 'RK404';
  end if;

  select * into v_order from public.orders where id = v_dispute.order_id for update;
  if not found then
    raise exception 'order % not found', v_dispute.order_id using errcode = 'RK404';
  end if;
  if v_order.status <> 'disputed' then
    raise exception 'order % is %, not disputed', v_order.id, v_order.status using errcode = 'RK409';
  end if;

  select * into v_escrow from public.escrows where order_id = v_order.id for update;
  if not found then
    raise exception 'order % has no escrow to settle', v_order.id using errcode = 'RK404';
  end if;
  if v_escrow.status in ('released','refunded') then
    raise exception 'escrow for order % is already %', v_order.id, v_escrow.status using errcode = 'RK409';
  end if;

  v_refund     := p_resolution in ('full_refund','partial_refund');
  v_new_status := case when v_refund then 'refunded' else 'completed' end;
  v_new_escrow := case when v_refund then 'refunded' else 'released' end;

  update public.disputes
     set status = 'resolved', resolution = p_resolution, resolution_reason = p_reason, resolved_at = now()
   where id = p_dispute_id;

  insert into public.dispute_events (dispute_id, event_type, actor_did, description, metadata, occurred_at)
    values (p_dispute_id, 'resolved', p_resolved_by,
            'Resolved: ' || p_resolution
              || case when p_resolution = 'partial_refund'
                      then '. Partial refund flagged: requires manual payout split calculation' else '' end,
            jsonb_build_object('resolution', p_resolution)
              || case when p_resolution = 'partial_refund'
                      then jsonb_build_object('manual_split_required', true) else '{}'::jsonb end,
            now());

  update public.escrows
     set status = v_new_escrow,
         refunded_at = case when v_refund then now() else refunded_at end,
         released_at = case when v_refund then released_at else now() end
   where id = v_escrow.id;

  insert into public.escrow_log (escrow_id, action, reason, "timestamp")
    values (v_escrow.id, v_new_escrow,
            'Dispute ' || v_dispute.dispute_number || ' resolved: ' || p_resolution, now());

  update public.orders
     set status = v_new_status,
         escrow_status = v_new_escrow,
         completed_at = case when v_new_status = 'completed' then now() else completed_at end
   where id = v_order.id;

  insert into public.order_status_log (order_id, from_status, to_status, changed_by, reason, metadata)
    values (v_order.id, 'disputed', v_new_status, p_resolved_by,
            'Dispute ' || v_dispute.dispute_number || ' resolved: ' || p_resolution,
            jsonb_build_object('disputeId', p_dispute_id, 'resolution', p_resolution));

  return jsonb_build_object('result','resolved','dispute_id',p_dispute_id,'order_id',v_order.id,
                            'order_status',v_new_status,'escrow_status',v_new_escrow);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.sync_product_to_index()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  -- Only sync if product is active and public
  IF NEW.status = 'active' AND NEW.visibility = 'public' THEN
    INSERT INTO product_index (
      product_id,
      vendor_did,
      client_id,
      name,
      short_description,
      category,
      keywords,
      base_price,
      origin_country,
      sample_available,
      lead_time,
      status,
      visibility,
      created_at,
      updated_at,
      indexed_at
    ) VALUES (
      NEW.id,
      NEW.vendor_did,
      NEW.client_id,
      NEW.basic->>'name',
      NEW.basic->>'shortDescription',
      NEW.category,
      COALESCE(ARRAY(SELECT jsonb_array_elements_text(NEW.advanced->'keywords')), '{}'),
      NEW.pricing->'basePrice',
      NEW.logistics->>'originCountry',
      COALESCE((NEW.pricing->'sample'->>'available')::boolean, FALSE),
      (NEW.logistics->>'leadTime')::integer,
      NEW.status,
      NEW.visibility,
      NEW.created_at,
      NEW.updated_at,
      NOW()
    )
    ON CONFLICT (product_id) DO UPDATE SET
      name = EXCLUDED.name,
      short_description = EXCLUDED.short_description,
      category = EXCLUDED.category,
      keywords = EXCLUDED.keywords,
      base_price = EXCLUDED.base_price,
      origin_country = EXCLUDED.origin_country,
      sample_available = EXCLUDED.sample_available,
      lead_time = EXCLUDED.lead_time,
      status = EXCLUDED.status,
      visibility = EXCLUDED.visibility,
      updated_at = EXCLUDED.updated_at,
      indexed_at = NOW();
  ELSE
    -- Remove from index if not active/public
    DELETE FROM product_index WHERE product_id = NEW.id;
  END IF;
  
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.update_api_keys_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$function$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
CREATE TRIGGER api_keys_updated_at_trigger BEFORE UPDATE ON public.api_keys FOR EACH ROW EXECUTE FUNCTION update_api_keys_updated_at();
CREATE TRIGGER update_identities_updated_at BEFORE UPDATE ON public.identities FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trigger_sync_product_to_index AFTER INSERT OR UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION sync_product_to_index();
CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ---------------------------------------------------------------------------
-- Row-level security: on for every table
-- ---------------------------------------------------------------------------
alter table public.api_keys enable row level security;
alter table public.arbitrators enable row level security;
alter table public.bitcoin_payment_addresses enable row level security;
alter table public.bitcoin_vendor_payouts enable row level security;
alter table public.dispute_events enable row level security;
alter table public.disputes enable row level security;
alter table public.escrow_log enable row level security;
alter table public.escrows enable row level security;
alter table public.fee_distributions enable row level security;
alter table public.governance_actions enable row level security;
alter table public.governance_approvals enable row level security;
alter table public.governance_proposals enable row level security;
alter table public.governance_signers enable row level security;
alter table public.historical_rates enable row level security;
alter table public.identities enable row level security;
alter table public.identity_status_log enable row level security;
alter table public.logistics_performance enable row level security;
alter table public.logistics_providers enable row level security;
alter table public.milestones enable row level security;
alter table public.order_status_log enable row level security;
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.product_index enable row level security;
alter table public.product_inquiries enable row level security;
alter table public.product_views enable row level security;
alter table public.products enable row level security;
alter table public.protocol_parameters enable row level security;
alter table public.provider_favorites enable row level security;
alter table public.quote_requests enable row level security;
alter table public.ratings enable row level security;
alter table public.refunds enable row level security;
alter table public.reputation_proofs enable row level security;
alter table public.reputations enable row level security;
alter table public.sanctions_checks enable row level security;
alter table public.sanctions_list enable row level security;
alter table public.shipments enable row level security;
alter table public.shipping_quotes enable row level security;
alter table public.tax_rates enable row level security;
alter table public.tracking_events enable row level security;
alter table public.treasury_movements enable row level security;
alter table public.verification_records enable row level security;

-- ---------------------------------------------------------------------------
-- Policies, as they are on the live database (B55: decision to tighten or drop is open)
-- ---------------------------------------------------------------------------
create policy "Participants can view escrows" on public.escrows
  as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM orders
  WHERE ((orders.id = escrows.order_id) AND ((orders.buyer_did = (auth.uid())::text) OR (orders.vendor_did = (auth.uid())::text))))));
create policy "Admin can view fee distributions" on public.fee_distributions
  as permissive for select to public
  using (((auth.jwt() ->> 'role'::text) = 'admin'::text));
create policy "Authenticated users can insert identities" on public.identities
  as permissive for insert to public
  with check ((auth.role() = 'authenticated'::text));
create policy "Identity owner or admin can update" on public.identities
  as permissive for update to public
  using ((((auth.uid())::text = client_id) OR ((auth.jwt() ->> 'role'::text) = 'admin'::text)));
create policy "Public identities are viewable by everyone" on public.identities
  as permissive for select to public
  using (true);
create policy "Admin can insert status logs" on public.identity_status_log
  as permissive for insert to public
  with check (((auth.jwt() ->> 'role'::text) = 'admin'::text));
create policy "Admin can view status logs" on public.identity_status_log
  as permissive for select to public
  using (((auth.jwt() ->> 'role'::text) = 'admin'::text));
create policy "Participants can view order history" on public.order_status_log
  as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM orders
  WHERE ((orders.id = order_status_log.order_id) AND ((orders.buyer_did = (auth.uid())::text) OR (orders.vendor_did = (auth.uid())::text))))));
create policy "Buyers can create orders" on public.orders
  as permissive for insert to public
  with check ((buyer_did = (auth.uid())::text));
create policy "Participants can update orders" on public.orders
  as permissive for update to public
  using (((buyer_did = (auth.uid())::text) OR (vendor_did = (auth.uid())::text)));
create policy "Users can view own orders" on public.orders
  as permissive for select to public
  using (((buyer_did = (auth.uid())::text) OR (vendor_did = (auth.uid())::text)));
create policy "Participants can view payments" on public.payments
  as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM orders
  WHERE ((orders.id = payments.order_id) AND ((orders.buyer_did = (auth.uid())::text) OR (orders.vendor_did = (auth.uid())::text))))));
create policy "Public index viewable by everyone" on public.product_index
  as permissive for select to public
  using (((status = 'active'::text) AND (visibility = 'public'::text)));
create policy "Anyone can create inquiries" on public.product_inquiries
  as permissive for insert to public
  with check (true);
create policy "Vendors can view own inquiries" on public.product_inquiries
  as permissive for select to public
  using ((vendor_did = (auth.uid())::text));
create policy "Anyone can record views" on public.product_views
  as permissive for insert to public
  with check (true);
create policy "Public products viewable by everyone" on public.products
  as permissive for select to public
  using (((status = 'active'::text) AND (visibility = 'public'::text)));
create policy "Vendors can create products" on public.products
  as permissive for insert to public
  with check ((vendor_did = (auth.uid())::text));
create policy "Vendors can update own products" on public.products
  as permissive for update to public
  using ((vendor_did = (auth.uid())::text));
create policy "Vendors can view own products" on public.products
  as permissive for select to public
  using ((vendor_did = (auth.uid())::text));
create policy "Providers can view open quote requests" on public.quote_requests
  as permissive for select to public
  using ((status = 'open'::text));
create policy "Sellers can manage their own quote requests" on public.quote_requests
  as permissive for all to public
  using ((requester_did = current_setting('app.current_user_did'::text, true)))
  with check ((requester_did = current_setting('app.current_user_did'::text, true)));
create policy "Participants can view refunds" on public.refunds
  as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM orders
  WHERE ((orders.id = refunds.order_id) AND ((orders.buyer_did = (auth.uid())::text) OR (orders.vendor_did = (auth.uid())::text))))));
create policy "Only protocol can insert proofs" on public.reputation_proofs
  as permissive for insert to public
  with check (((auth.jwt() ->> 'role'::text) = 'service_role'::text));
create policy "Public proofs are viewable" on public.reputation_proofs
  as permissive for select to public
  using ((revoked = false));
create policy "Only protocol can update reputations" on public.reputations
  as permissive for update to public
  using (((auth.jwt() ->> 'role'::text) = 'service_role'::text));
create policy "Public reputations are viewable by everyone" on public.reputations
  as permissive for select to public
  using (true);
create policy "Admin can insert verification records" on public.verification_records
  as permissive for insert to public
  with check (((auth.jwt() ->> 'role'::text) = 'admin'::text));
create policy "Admin can view verification records" on public.verification_records
  as permissive for select to public
  using (((auth.jwt() ->> 'role'::text) = 'admin'::text));

-- ---------------------------------------------------------------------------
-- Access: the backend (service_role) only, as set by migration 0002
-- ---------------------------------------------------------------------------
-- 2. Take every privilege on existing tables, sequences and functions away from the API roles.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- 3. The backend role keeps full access (explicit, so nothing depends on defaults).
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;

-- 4. Same for everything created from now on by the postgres role (what the SQL editor uses).
alter default privileges for role postgres in schema public revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
-- Postgres gives PUBLIC execute on every new function through a global default; a schema-level
-- revoke cannot remove it, so this one is global (it only affects functions postgres creates later).
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public grant  all on tables    to service_role;
alter default privileges for role postgres in schema public grant  all on sequences to service_role;
alter default privileges for role postgres in schema public grant  all on functions to service_role;

-- Supabase's own role supabase_admin also has default privileges that name anon and authenticated.
-- postgres is not allowed to change them (tried in S45), so this script does not try.

commit;
