-- DO NOT RUN. This script starts with DROP TABLE IF EXISTS ... CASCADE and wipes tables.
-- It is kept only as a record of how the schema was first built. The live schema is
-- the source of truth, not this file (see D73).
-- Title:    Logistics coordination layer schema  (DO NOT RUN without a backup)
-- Purpose:  Creates the logistics tables. Starts with DROP TABLE IF EXISTS ... CASCADE, so re-running wipes them.
-- Origin:   unknown
-- In repo:  supabase/history/schema_4_logistics_coordination_DO_NOT_RUN.sql
-- Kind:     destructive
-- Verdict:  add to repo

-- Drop old tables
DROP TABLE IF EXISTS tracking_events CASCADE;
DROP TABLE IF EXISTS shipments CASCADE;
DROP TABLE IF EXISTS shipping_quotes CASCADE;
DROP TABLE IF EXISTS logistics_providers CASCADE;

-- Layer 3: Logistics Coordination
-- Migration: 004_layer3_logistics.sql
-- Path: supabase/migrations/004_layer3_logistics.sql

-- ============================================================================
-- LOGISTICS PROVIDERS
-- Companies that offer shipping services (must be KYC-verified)
-- ============================================================================
CREATE TABLE logistics_providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name TEXT NOT NULL,
  identity_did TEXT NOT NULL, -- DID instead of UUID reference
  service_regions TEXT[] NOT NULL, -- ISO country codes: ['MY', 'SG', 'ID']
  shipping_methods TEXT[] NOT NULL, -- ['standard', 'express', 'freight']
  insurance_available BOOLEAN DEFAULT false,
  average_rating DECIMAL(3,2), -- 0.00 to 5.00
  total_deliveries INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT valid_rating CHECK (average_rating IS NULL OR (average_rating >= 0 AND average_rating <= 5))
);

CREATE INDEX idx_providers_identity ON logistics_providers(identity_did);
CREATE INDEX idx_providers_regions ON logistics_providers USING GIN(service_regions);

-- ============================================================================
-- SHIPPING QUOTES
-- Providers submit competitive bids for shipping an order
-- ============================================================================
CREATE TABLE shipping_quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  provider_id UUID REFERENCES logistics_providers(id) ON DELETE RESTRICT,

  -- Shipping details
  method TEXT NOT NULL, -- 'standard', 'express', 'freight'
  estimated_days INTEGER NOT NULL,
  insurance_included BOOLEAN DEFAULT false,

  -- Pricing (provider chooses bitcoin or fiat)
  price_sats INTEGER,
  price_fiat DECIMAL(10,2),
  currency TEXT DEFAULT 'USD',

  -- Quote lifecycle
  status TEXT DEFAULT 'pending', -- pending, accepted, rejected, expired
  valid_until TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT valid_method CHECK (method IN ('standard', 'express', 'freight')),
  CONSTRAINT valid_status CHECK (status IN ('pending', 'accepted', 'rejected', 'expired')),
  CONSTRAINT valid_price CHECK (price_sats IS NOT NULL OR price_fiat IS NOT NULL),
  CONSTRAINT positive_days CHECK (estimated_days > 0)
);

CREATE INDEX idx_quotes_order ON shipping_quotes(order_id);
CREATE INDEX idx_quotes_provider ON shipping_quotes(provider_id);
CREATE INDEX idx_quotes_status ON shipping_quotes(status);

-- ============================================================================
-- SHIPMENTS
-- Tracking information for active shipments
-- ============================================================================
CREATE TABLE shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE UNIQUE,
  quote_id UUID REFERENCES shipping_quotes(id) ON DELETE RESTRICT,
  provider_id UUID REFERENCES logistics_providers(id) ON DELETE RESTRICT,

  -- Tracking info
  tracking_number TEXT UNIQUE NOT NULL,
  status TEXT DEFAULT 'pending_pickup',
  current_location TEXT,
  estimated_delivery TIMESTAMPTZ,

  -- Proof of delivery (cryptographic hash of photo/signature)
  proof_of_delivery_hash TEXT,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT valid_shipment_status CHECK (status IN (
    'pending_pickup',
    'picked_up',
    'in_transit',
    'out_for_delivery',
    'delivered',
    'failed_delivery',
    'returning',
    'returned',
    'lost',
    'cancelled'
  ))
);

CREATE INDEX idx_shipments_order ON shipments(order_id);
CREATE INDEX idx_shipments_tracking ON shipments(tracking_number);
CREATE INDEX idx_shipments_provider ON shipments(provider_id);
CREATE INDEX idx_shipments_status ON shipments(status);

-- ============================================================================
-- TRACKING EVENTS
-- Audit trail of all shipment status changes
-- ============================================================================
CREATE TABLE tracking_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID REFERENCES shipments(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  location TEXT,
  notes TEXT,
  timestamp TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT valid_event_status CHECK (status IN (
    'pending_pickup',
    'picked_up',
    'in_transit',
    'out_for_delivery',
    'delivered',
    'failed_delivery',
    'returning',
    'returned',
    'lost',
    'cancelled'
  ))
);

CREATE INDEX idx_events_shipment ON tracking_events(shipment_id);
CREATE INDEX idx_events_timestamp ON tracking_events(timestamp);

-- ============================================================================
-- COMMENTS
-- ============================================================================
COMMENT ON TABLE logistics_providers IS 'KYC-verified shipping companies offering logistics services';
COMMENT ON TABLE shipping_quotes IS 'Competitive bids from providers for shipping orders';
COMMENT ON TABLE shipments IS 'Active shipments with real-time tracking';
COMMENT ON TABLE tracking_events IS 'Audit trail of all shipment status changes';

COMMENT ON COLUMN shipments.proof_of_delivery_hash IS 'SHA-256 hash of delivery confirmation (photo/signature)';
COMMENT ON COLUMN shipping_quotes.valid_until IS 'Quote expires after this timestamp';
COMMENT ON COLUMN logistics_providers.average_rating IS 'Rolling average of delivery ratings (0-5 scale)';
