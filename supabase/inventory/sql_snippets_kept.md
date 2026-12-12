# SQL snippets inventory (kept)

The 23 snippets from the old Supabase SQL editor list that are worth keeping, after the D72 review (S46). The old raw list had 170; it stays in git history (`sql_snippets_raw.md`).

**Nothing here is to be re-run.** Every snippet below has already been applied to the live database. Running a schema or migration again would error or change data. The headers are SQL comments: they change nothing. The live database is the source of truth (D73).

Moved out: SQL 4 and 7 (they drop tables) are in `supabase/history/` and marked DO NOT RUN. The 17 read-only checks are in `supabase/introspection/introspection_checks.sql`. Eight snippets that were identical copies of files already in `supabase/migrations/` and `supabase/tests/` were dropped.

## Kept

| # | Title | Kind |
|---|---|---|
| 1 | Identity and reputation schema | schema |
| 2 | Product discovery and catalog schema | schema |
| 3 | Transactions and settlement schema | schema |
| 5 | Governance multisig schema | schema |
| 6 | Trust and compliance schema | schema |
| 8 | Provider favorites schema | schema |
| 15 | Bitcoin payments and payouts schema | schema |
| 37 | Add login columns to identities | migration |
| 43 | Add product quotes to shipping_quotes | migration |
| 44 | Add incoterm to products | migration |
| 45 | Create quote_requests | schema |
| 46 | Add provider capability columns | migration |
| 47 | Row level security for quote_requests | migration |
| 58 | Add logistics columns to orders | migration |
| 63 | Add require_logistics_quote and own_logistics | migration |
| 74 | Add hs_code to products | migration |
| 85 | Allow quote_requests without a destination | migration |
| 109 | Add target_provider_id to quote_requests | migration |
| 117 | Add context to shipping_quotes | migration |
| 120 | Seed the sanctions list | migration |
| 122 | Find duplicate standing quotes | read-only check |
| 123 | Seller self-declared estimates | migration |
| 130 | Derive require_logistics_quote from incoterm | one-off |

### Snippet 1

```sql
-- Title:    Identity and reputation schema
-- Purpose:  Creates the identities and reputation tables, triggers and policies. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     schema
-- Verdict:  keep

-- ============================================================================
-- Layer 0: Identity & Reputation Database Schema
-- Supabase PostgreSQL
-- ============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- IDENTITIES TABLE
-- ============================================================================

CREATE TABLE identities (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Core identity fields
  did TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('kyc', 'nostr', 'anonymous')),
  client_id TEXT NOT NULL,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('pending', 'verified', 'rejected', 'suspended', 'banned', 'inactive')),

  -- Public profile (visible to all)
  public_profile JSONB NOT NULL,

  -- Contact info (optional, client-controlled)
  contact_info JSONB,

  -- Type-specific metadata
  metadata JSONB NOT NULL DEFAULT '{}',

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Indexes
  CONSTRAINT did_format CHECK (did ~ '^did:rangkai:[a-f0-9-]{36}$')
);

-- Indexes for performance
CREATE INDEX idx_identities_did ON identities(did);
CREATE INDEX idx_identities_client_id ON identities(client_id);
CREATE INDEX idx_identities_type ON identities(type);
CREATE INDEX idx_identities_verification_status ON identities(verification_status);
CREATE INDEX idx_identities_created_at ON identities(created_at DESC);

-- ============================================================================
-- REPUTATIONS TABLE
-- ============================================================================

CREATE TABLE reputations (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign key to identity
  vendor_did TEXT UNIQUE NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

  -- Reputation score (0-500)
  score INTEGER NOT NULL DEFAULT 50 CHECK (score >= 0 AND score <= 500),

  -- Metrics (JSONB for flexibility)
  metrics JSONB NOT NULL DEFAULT '{
    "transactionsCompleted": 0,
    "totalTransactionValue": 0,
    "averageRating": 0,
    "totalRatings": 0,
    "onTimeDeliveryRate": 0,
    "responseTimeAvg": 0,
    "disputesTotal": 0,
    "disputesWon": 0,
    "disputesLost": 0,
    "minorDisputes": 0,
    "majorDisputes": 0,
    "verificationMultiplier": 1.0
  }',

  -- Event history (JSONB array)
  history JSONB NOT NULL DEFAULT '[]',

  -- Merkle hash of recent events
  recent_events_hash TEXT,

  -- Timestamp
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_reputations_vendor_did ON reputations(vendor_did);
CREATE INDEX idx_reputations_score ON reputations(score DESC);
CREATE INDEX idx_reputations_last_updated ON reputations(last_updated DESC);

-- ============================================================================
-- REPUTATION PROOFS TABLE
-- ============================================================================

CREATE TABLE reputation_proofs (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign key to identity
  vendor_did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

  -- Proof data
  score INTEGER NOT NULL,
  transactions_completed INTEGER NOT NULL,
  average_rating DECIMAL(3,2) NOT NULL,

  -- Validity
  generated_at TIMESTAMPTZ NOT NULL,
  valid_until TIMESTAMPTZ NOT NULL,

  -- Versioning
  proof_version INTEGER NOT NULL DEFAULT 1,
  protocol_version TEXT NOT NULL DEFAULT '1.0.0',

  -- Events hash (for verification)
  events_hash TEXT,

  -- Signature
  signature TEXT NOT NULL,

  -- Revocation
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  revoked_at TIMESTAMPTZ,

  -- Timestamp
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_proofs_vendor_did ON reputation_proofs(vendor_did);
CREATE INDEX idx_proofs_valid_until ON reputation_proofs(valid_until);
CREATE INDEX idx_proofs_revoked ON reputation_proofs(revoked);
CREATE INDEX idx_proofs_generated_at ON reputation_proofs(generated_at DESC);

-- ============================================================================
-- VERIFICATION RECORDS TABLE (Audit trail)
-- ============================================================================

CREATE TABLE verification_records (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign key to identity
  did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

  -- Verification details
  status TEXT NOT NULL CHECK (status IN ('verified', 'rejected')),
  verified_by TEXT NOT NULL, -- Operator or client ID
  notes TEXT,

  -- Timestamp
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_verification_records_did ON verification_records(did);
CREATE INDEX idx_verification_records_timestamp ON verification_records(timestamp DESC);

-- ============================================================================
-- IDENTITY STATUS LOG TABLE (Audit trail)
-- ============================================================================

CREATE TABLE identity_status_log (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign key to identity
  did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

  -- Status change details
  status TEXT NOT NULL,
  reason TEXT,

  -- Timestamp
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_status_log_did ON identity_status_log(did);
CREATE INDEX idx_status_log_timestamp ON identity_status_log(timestamp DESC);

-- ============================================================================
-- LOGISTICS PERFORMANCE TABLE (for Layer 3, but related to reputation)
-- ============================================================================

CREATE TABLE logistics_performance (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign key to logistics provider identity
  logistics_did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

  -- Performance data
  delivered_on_time BOOLEAN NOT NULL,

  -- Timestamp
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_logistics_performance_did ON logistics_performance(logistics_did);
CREATE INDEX idx_logistics_performance_timestamp ON logistics_performance(timestamp DESC);

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function to boost reputation score
CREATE OR REPLACE FUNCTION boost_reputation_score(
  p_vendor_did TEXT,
  p_boost_amount INTEGER
)
RETURNS VOID AS $$
BEGIN
  UPDATE reputations
  SET
    score = LEAST(score + p_boost_amount, 500), -- Cap at 500
    last_updated = NOW()
  WHERE vendor_did = p_vendor_did;
END;
$$ LANGUAGE plpgsql;

-- Function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-update updated_at on identities
CREATE TRIGGER update_identities_updated_at
BEFORE UPDATE ON identities
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE reputations ENABLE ROW LEVEL SECURITY;
ALTER TABLE reputation_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity_status_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE logistics_performance ENABLE ROW LEVEL SECURITY;

-- Public read access to identities (public profile only)
CREATE POLICY "Public identities are viewable by everyone"
ON identities FOR SELECT
USING (true);

-- Only authenticated users can insert identities
CREATE POLICY "Authenticated users can insert identities"
ON identities FOR INSERT
WITH CHECK (auth.role() = 'authenticated');

-- Only identity owner or admin can update
CREATE POLICY "Identity owner or admin can update"
ON identities FOR UPDATE
USING (
  auth.uid()::text = client_id OR
  auth.jwt() ->> 'role' = 'admin'
);

-- Public read access to reputations
CREATE POLICY "Public reputations are viewable by everyone"
ON reputations FOR SELECT
USING (true);

-- Only protocol can update reputations
CREATE POLICY "Only protocol can update reputations"
ON reputations FOR UPDATE
USING (auth.jwt() ->> 'role' = 'service_role');

-- Public read access to non-revoked proofs
CREATE POLICY "Public proofs are viewable"
ON reputation_proofs FOR SELECT
USING (revoked = false);

-- Only protocol can insert proofs
CREATE POLICY "Only protocol can insert proofs"
ON reputation_proofs FOR INSERT
WITH CHECK (auth.jwt() ->> 'role' = 'service_role');

-- Admin-only access to verification records
CREATE POLICY "Admin can view verification records"
ON verification_records FOR SELECT
USING (auth.jwt() ->> 'role' = 'admin');

CREATE POLICY "Admin can insert verification records"
ON verification_records FOR INSERT
WITH CHECK (auth.jwt() ->> 'role' = 'admin');

-- Admin-only access to status logs
CREATE POLICY "Admin can view status logs"
ON identity_status_log FOR SELECT
USING (auth.jwt() ->> 'role' = 'admin');

CREATE POLICY "Admin can insert status logs"
ON identity_status_log FOR INSERT
WITH CHECK (auth.jwt() ->> 'role' = 'admin');

-- ============================================================================
-- SAMPLE DATA (Optional - for testing)
-- ============================================================================

-- Insert a sample KYC identity
INSERT INTO identities (did, type, client_id, verification_status, public_profile, metadata)
VALUES (
  'did:rangkai:' || uuid_generate_v4()::text,
  'kyc',
  'rangkai-client',
  'pending',
  '{
    "displayName": "Sample Footwear Manufacturer",
    "country": "MY",
    "businessType": "manufacturer",
    "verified": false
  }',
  '{
    "kyc": {
      "businessName": "Sample Footwear Sdn Bhd",
      "registrationNumber": "202401234567",
      "country": "MY",
      "email": "contact@samplefootwear.com",
      "phoneNumber": "+60123456789"
    }
  }'
);

-- Note: Reputation will be automatically initialized via the protocol service

-- ============================================================================
-- CLEANUP (if needed)
-- ============================================================================

-- To drop all tables (USE WITH CAUTION):
-- DROP TABLE IF EXISTS logistics_performance CASCADE;
-- DROP TABLE IF EXISTS identity_status_log CASCADE;
-- DROP TABLE IF EXISTS verification_records CASCADE;
-- DROP TABLE IF EXISTS reputation_proofs CASCADE;
-- DROP TABLE IF EXISTS reputations CASCADE;
-- DROP TABLE IF EXISTS identities CASCADE;
```

### Snippet 2

```sql
-- Title:    Product discovery and catalog schema
-- Purpose:  Creates products, product index and catalog tables. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     schema
-- Verdict:  keep

-- ============================================================================
-- Layer 1: Discovery & Catalog Database Schema
-- Supabase PostgreSQL
-- ============================================================================

-- ============================================================================
-- PRODUCTS TABLE
-- ============================================================================

CREATE TABLE products (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign keys
  vendor_did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,
  client_id TEXT NOT NULL,

  -- Category
  category JSONB NOT NULL,

  -- Specifications (stored as JSONB for flexibility)
  basic JSONB NOT NULL,
  advanced JSONB NOT NULL DEFAULT '{}',

  -- Pricing (supports multi-currency and tiered pricing)
  pricing JSONB NOT NULL,

  -- Logistics
  logistics JSONB NOT NULL,

  -- Status and visibility
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'inactive', 'out_of_stock', 'discontinued')),
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private', 'unlisted')),

  -- Analytics
  stats JSONB DEFAULT '{
    "views": 0,
    "inquiries": 0,
    "orders": 0
  }',

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_synced_at TIMESTAMPTZ
);

-- Indexes for performance
CREATE INDEX idx_products_vendor_did ON products(vendor_did);
CREATE INDEX idx_products_client_id ON products(client_id);
CREATE INDEX idx_products_status ON products(status);
CREATE INDEX idx_products_visibility ON products(visibility);
CREATE INDEX idx_products_created_at ON products(created_at DESC);
CREATE INDEX idx_products_category_primary ON products((category->>'primary'));
CREATE INDEX idx_products_category_subcategory ON products((category->>'subcategory'));

-- Full-text search index on product name and description
CREATE INDEX idx_products_name_search ON products USING GIN (to_tsvector('english', basic->>'name'));
CREATE INDEX idx_products_description_search ON products USING GIN (to_tsvector('english', basic->>'description'));

-- ============================================================================
-- PRODUCT INDEX TABLE (for federated search)
-- ============================================================================

CREATE TABLE product_index (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Product reference
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,

  -- Vendor and client
  vendor_did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,
  client_id TEXT NOT NULL,

  -- Searchable fields (denormalized for fast search)
  name TEXT NOT NULL,
  short_description TEXT,

  -- Category
  category JSONB NOT NULL,

  -- Keywords
  keywords TEXT[] DEFAULT '{}',

  -- Filter fields
  base_price JSONB NOT NULL,
  origin_country TEXT NOT NULL,
  sample_available BOOLEAN DEFAULT FALSE,
  lead_time INTEGER NOT NULL,

  -- Status
  status TEXT NOT NULL CHECK (status IN ('draft', 'active', 'inactive', 'out_of_stock', 'discontinued')),
  visibility TEXT NOT NULL CHECK (visibility IN ('public', 'private', 'unlisted')),

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  indexed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Unique constraint
  UNIQUE(product_id)
);

-- Indexes for federated search
CREATE INDEX idx_product_index_client_id ON product_index(client_id);
CREATE INDEX idx_product_index_vendor_did ON product_index(vendor_did);
CREATE INDEX idx_product_index_status ON product_index(status);
CREATE INDEX idx_product_index_visibility ON product_index(visibility);
CREATE INDEX idx_product_index_origin_country ON product_index(origin_country);
CREATE INDEX idx_product_index_sample_available ON product_index(sample_available);
CREATE INDEX idx_product_index_category_primary ON product_index((category->>'primary'));
CREATE INDEX idx_product_index_price_amount ON product_index(((base_price->>'amount')::numeric));

-- Full-text search on name
CREATE INDEX idx_product_index_name_search ON product_index USING GIN (to_tsvector('english', name));

-- GIN index for keywords array
CREATE INDEX idx_product_index_keywords ON product_index USING GIN (keywords);

-- ============================================================================
-- PRODUCT VIEWS TABLE (analytics)
-- ============================================================================

CREATE TABLE product_views (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Product reference
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,

  -- Viewer info (optional)
  viewer_did TEXT,
  viewer_ip TEXT,
  viewer_country TEXT,

  -- Referrer
  referrer TEXT,

  -- Timestamp
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_product_views_product_id ON product_views(product_id);
CREATE INDEX idx_product_views_viewed_at ON product_views(viewed_at DESC);

-- ============================================================================
-- PRODUCT INQUIRIES TABLE
-- ============================================================================

CREATE TABLE product_inquiries (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Product and vendor
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  vendor_did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

  -- Buyer info
  buyer_did TEXT REFERENCES identities(did) ON DELETE SET NULL,
  buyer_email TEXT,
  buyer_name TEXT,

  -- Inquiry details
  message TEXT NOT NULL,
  quantity INTEGER,

  -- Status
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'replied', 'converted', 'closed')),

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  replied_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX idx_inquiries_product_id ON product_inquiries(product_id);
CREATE INDEX idx_inquiries_vendor_did ON product_inquiries(vendor_did);
CREATE INDEX idx_inquiries_buyer_did ON product_inquiries(buyer_did);
CREATE INDEX idx_inquiries_status ON product_inquiries(status);
CREATE INDEX idx_inquiries_created_at ON product_inquiries(created_at DESC);

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Function to increment product stats
CREATE OR REPLACE FUNCTION increment_product_stat(
  p_product_id UUID,
  p_stat TEXT
)
RETURNS VOID AS $$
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
$$ LANGUAGE plpgsql;

-- Trigger to auto-update updated_at on products
CREATE TRIGGER update_products_updated_at
BEFORE UPDATE ON products
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Function to auto-sync product to index on changes
CREATE OR REPLACE FUNCTION sync_product_to_index()
RETURNS TRIGGER AS $$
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
$$ LANGUAGE plpgsql;

-- Trigger to auto-sync products
CREATE TRIGGER trigger_sync_product_to_index
AFTER INSERT OR UPDATE ON products
FOR EACH ROW
EXECUTE FUNCTION sync_product_to_index();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

-- Enable RLS
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_index ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_inquiries ENABLE ROW LEVEL SECURITY;

-- Public read access to active products
CREATE POLICY "Public products viewable by everyone"
ON products FOR SELECT
USING (status = 'active' AND visibility = 'public');

-- Vendors can view their own products (all statuses)
CREATE POLICY "Vendors can view own products"
ON products FOR SELECT
USING (vendor_did = auth.uid()::text);

-- Vendors can insert their own products
CREATE POLICY "Vendors can create products"
ON products FOR INSERT
WITH CHECK (vendor_did = auth.uid()::text);

-- Vendors can update their own products
CREATE POLICY "Vendors can update own products"
ON products FOR UPDATE
USING (vendor_did = auth.uid()::text);

-- Public read access to product index
CREATE POLICY "Public index viewable by everyone"
ON product_index FOR SELECT
USING (status = 'active' AND visibility = 'public');

-- Anyone can record product views
CREATE POLICY "Anyone can record views"
ON product_views FOR INSERT
WITH CHECK (true);

-- Anyone can create inquiries
CREATE POLICY "Anyone can create inquiries"
ON product_inquiries FOR INSERT
WITH CHECK (true);

-- Vendors can view inquiries for their products
CREATE POLICY "Vendors can view own inquiries"
ON product_inquiries FOR SELECT
USING (vendor_did = auth.uid()::text);

-- ============================================================================
-- SAMPLE DATA (Optional - for testing)
-- ============================================================================

-- Insert a sample product
DO $$
DECLARE
  v_vendor_did TEXT;
BEGIN
  -- Get a sample vendor DID from identities table
  SELECT did INTO v_vendor_did FROM identities WHERE type = 'kyc' LIMIT 1;

  IF v_vendor_did IS NOT NULL THEN
    INSERT INTO products (
      vendor_did,
      client_id,
      category,
      basic,
      advanced,
      pricing,
      logistics,
      status,
      visibility
    ) VALUES (
      v_vendor_did,
      'rangkai-client',
      '{"primary": "footwear", "subcategory": "leather-shoes", "tags": ["formal", "leather"]}'::jsonb,
      '{
        "name": "Classic Oxford Leather Shoes",
        "description": "Premium full-grain leather Oxford shoes, handcrafted with attention to detail. Perfect for formal occasions.",
        "shortDescription": "Premium leather Oxford shoes",
        "images": {
          "primary": "https://example.com/oxford-main.jpg",
          "gallery": ["https://example.com/oxford-1.jpg", "https://example.com/oxford-2.jpg"],
          "thumbnail": "https://example.com/oxford-thumb.jpg"
        },
        "condition": "new"
      }'::jsonb,
      '{
        "attributes": {
          "material": "Full Grain Leather",
          "sizes": ["39", "40", "41", "42", "43"],
          "colors": ["Black", "Brown"],
          "sole_material": "Rubber",
          "gender": "Men",
          "style": "Formal"
        },
        "keywords": ["oxford", "leather", "formal", "dress shoes", "handcrafted"]
      }'::jsonb,
      '{
        "basePrice": {"amount": 89.99, "currency": "USD"},
        "moq": 10,
        "tiers": [
          {"minQuantity": 10, "maxQuantity": 49, "pricePerUnit": 89.99, "currency": "USD"},
          {"minQuantity": 50, "maxQuantity": 99, "pricePerUnit": 79.99, "currency": "USD"},
          {"minQuantity": 100, "pricePerUnit": 69.99, "currency": "USD"}
        ],
        "sample": {
          "available": true,
          "price": {"amount": 95.00, "currency": "USD"},
          "leadTime": 7,
          "maxQuantity": 2
        }
      }'::jsonb,
      '{
        "weight": {"value": 0.8, "unit": "kg"},
        "dimensions": {"length": 30, "width": 15, "height": 12, "unit": "cm"},
        "originCountry": "MY",
        "leadTime": 14,
        "shippingMethods": ["air", "sea"]
      }'::jsonb,
      'active',
      'public'
    );
  END IF;
END $$;
```

### Snippet 3

```sql
-- Title:    Transactions and settlement schema
-- Purpose:  Creates orders, payments, escrows and their policies and triggers. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     schema
-- Verdict:  keep

-- ============================================================================
-- Layer 2: Transaction & Settlement Database Schema
-- Supabase PostgreSQL
-- ============================================================================

-- ============================================================================
-- ORDERS TABLE
-- ============================================================================

CREATE TABLE orders (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_number TEXT UNIQUE NOT NULL,

  -- Participants
  buyer_did TEXT NOT NULL REFERENCES identities(did) ON DELETE RESTRICT,
  vendor_did TEXT NOT NULL REFERENCES identities(did) ON DELETE RESTRICT,
  client_id TEXT NOT NULL,

  -- Order details
  type TEXT NOT NULL CHECK (type IN ('sample', 'wholesale', 'custom')),
  items JSONB NOT NULL,

  -- Pricing
  subtotal JSONB NOT NULL,
  fees JSONB NOT NULL,
  total JSONB NOT NULL,

  -- Shipping
  shipping_address JSONB NOT NULL,
  shipping_method TEXT,
  shipping_cost JSONB,

  -- Payment
  payment_method TEXT NOT NULL CHECK (payment_method IN ('lightning', 'bitcoin_onchain', 'stripe', 'paypal', 'bank_transfer', 'other')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'processing', 'completed', 'failed', 'refunded', 'partially_refunded')),
  escrow_status TEXT NOT NULL DEFAULT 'none' CHECK (escrow_status IN ('none', 'held', 'released', 'refunded', 'disputed')),

  -- Status
  status TEXT NOT NULL DEFAULT 'payment_pending' CHECK (status IN ('draft', 'payment_pending', 'payment_failed', 'paid', 'confirmed', 'processing', 'shipped', 'delivered', 'completed', 'cancelled', 'disputed', 'refunded')),

  -- Logistics
  logistics_provider_id TEXT,
  tracking_number TEXT,
  estimated_delivery_date TIMESTAMPTZ,
  actual_delivery_date TIMESTAMPTZ,

  -- Notes
  buyer_notes TEXT,
  vendor_notes TEXT,
  internal_notes TEXT,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ,
  shipped_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX idx_orders_buyer_did ON orders(buyer_did);
CREATE INDEX idx_orders_vendor_did ON orders(vendor_did);
CREATE INDEX idx_orders_client_id ON orders(client_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_payment_status ON orders(payment_status);
CREATE INDEX idx_orders_escrow_status ON orders(escrow_status);
CREATE INDEX idx_orders_created_at ON orders(created_at DESC);
CREATE INDEX idx_orders_order_number ON orders(order_number);

-- ============================================================================
-- ORDER STATUS LOG TABLE
-- ============================================================================

CREATE TABLE order_status_log (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign key
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,

  -- Status change
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  reason TEXT,

  -- Metadata
  metadata JSONB,

  -- Timestamp
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_order_status_log_order_id ON order_status_log(order_id);
CREATE INDEX idx_order_status_log_timestamp ON order_status_log(timestamp DESC);

-- ============================================================================
-- PAYMENTS TABLE
-- ============================================================================

CREATE TABLE payments (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign key
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,

  -- Amount
  amount JSONB NOT NULL,

  -- Method
  method TEXT NOT NULL CHECK (method IN ('lightning', 'bitcoin_onchain', 'stripe', 'paypal', 'bank_transfer', 'other')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'refunded', 'partially_refunded')),

  -- Payment proof
  payment_proof JSONB,

  -- Metadata
  metadata JSONB,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX idx_payments_order_id ON payments(order_id);
CREATE INDEX idx_payments_status ON payments(status);
CREATE INDEX idx_payments_method ON payments(method);
CREATE INDEX idx_payments_created_at ON payments(created_at DESC);

-- ============================================================================
-- ESCROWS TABLE
-- ============================================================================

CREATE TABLE escrows (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign key
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,

  -- Amount held
  amount JSONB NOT NULL,

  -- Status
  status TEXT NOT NULL DEFAULT 'held' CHECK (status IN ('none', 'held', 'released', 'refunded', 'disputed')),

  -- Rules
  rules JSONB NOT NULL,

  -- Timestamps
  held_at TIMESTAMPTZ NOT NULL,
  release_scheduled_at TIMESTAMPTZ,
  released_at TIMESTAMPTZ,
  refunded_at TIMESTAMPTZ,

  -- Dispute
  dispute_id TEXT
);

-- Indexes
CREATE INDEX idx_escrows_order_id ON escrows(order_id);
CREATE INDEX idx_escrows_status ON escrows(status);
CREATE INDEX idx_escrows_release_scheduled ON escrows(release_scheduled_at);

-- ============================================================================
-- ESCROW LOG TABLE
-- ============================================================================

CREATE TABLE escrow_log (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign key
  escrow_id UUID NOT NULL REFERENCES escrows(id) ON DELETE CASCADE,

  -- Action
  action TEXT NOT NULL,
  reason TEXT NOT NULL,

  -- Timestamp
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_escrow_log_escrow_id ON escrow_log(escrow_id);
CREATE INDEX idx_escrow_log_timestamp ON escrow_log(timestamp DESC);

-- ============================================================================
-- REFUNDS TABLE
-- ============================================================================

CREATE TABLE refunds (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign keys
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  payment_id UUID REFERENCES payments(id) ON DELETE SET NULL,

  -- Amounts
  original_amount JSONB NOT NULL,
  refund_amount JSONB NOT NULL,

  -- Reason
  reason TEXT NOT NULL CHECK (reason IN ('buyer_cancelled', 'vendor_cancelled', 'out_of_stock', 'quality_issue', 'delivery_failed', 'dispute_resolved', 'other')),
  notes TEXT,

  -- Status
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),

  -- Initiated by
  initiated_by TEXT NOT NULL,

  -- Timestamps
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX idx_refunds_order_id ON refunds(order_id);
CREATE INDEX idx_refunds_payment_id ON refunds(payment_id);
CREATE INDEX idx_refunds_status ON refunds(status);
CREATE INDEX idx_refunds_requested_at ON refunds(requested_at DESC);

-- ============================================================================
-- FEE DISTRIBUTIONS TABLE
-- ============================================================================

CREATE TABLE fee_distributions (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign key
  order_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,

  -- Amounts
  total_amount JSONB NOT NULL,
  protocol_amount JSONB NOT NULL,
  client_amount JSONB NOT NULL,
  vendor_amount JSONB NOT NULL,

  -- Status
  distributed BOOLEAN NOT NULL DEFAULT FALSE,
  distributed_at TIMESTAMPTZ,

  -- Payment records (references to actual transfers)
  vendor_payment_id TEXT,
  protocol_payment_id TEXT,
  client_payment_id TEXT
);

-- Indexes
CREATE INDEX idx_fee_distributions_order_id ON fee_distributions(order_id);
CREATE INDEX idx_fee_distributions_distributed ON fee_distributions(distributed);

-- ============================================================================
-- MILESTONES TABLE (for large orders)
-- ============================================================================

CREATE TABLE milestones (
  -- Primary key
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

  -- Foreign key
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,

  -- Milestone details
  name TEXT NOT NULL,
  description TEXT,
  sequence INTEGER NOT NULL,

  -- Amount
  percentage DECIMAL(5,2) NOT NULL CHECK (percentage > 0 AND percentage <= 100),
  amount JSONB NOT NULL,

  -- Status
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'due', 'paid', 'released', 'skipped')),

  -- Conditions
  due_date TIMESTAMPTZ,
  required_proof TEXT,

  -- Timestamps
  paid_at TIMESTAMPTZ,
  released_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX idx_milestones_order_id ON milestones(order_id);
CREATE INDEX idx_milestones_status ON milestones(status);
CREATE INDEX idx_milestones_sequence ON milestones(order_id, sequence);

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- Trigger to auto-update updated_at on orders
CREATE TRIGGER update_orders_updated_at
BEFORE UPDATE ON orders
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

-- Enable RLS
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_status_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE escrows ENABLE ROW LEVEL SECURITY;
ALTER TABLE escrow_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_distributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE milestones ENABLE ROW LEVEL SECURITY;

-- Orders: Buyers and vendors can view their own orders
CREATE POLICY "Users can view own orders"
ON orders FOR SELECT
USING (
  buyer_did = auth.uid()::text OR
  vendor_did = auth.uid()::text
);

-- Buyers can create orders
CREATE POLICY "Buyers can create orders"
ON orders FOR INSERT
WITH CHECK (buyer_did = auth.uid()::text);

-- Buyers and vendors can update their orders (status changes)
CREATE POLICY "Participants can update orders"
ON orders FOR UPDATE
USING (
  buyer_did = auth.uid()::text OR
  vendor_did = auth.uid()::text
);

-- Order status log: Visible to order participants
CREATE POLICY "Participants can view order history"
ON order_status_log FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM orders
    WHERE orders.id = order_status_log.order_id
    AND (orders.buyer_did = auth.uid()::text OR orders.vendor_did = auth.uid()::text)
  )
);

-- Payments: Visible to order participants
CREATE POLICY "Participants can view payments"
ON payments FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM orders
    WHERE orders.id = payments.order_id
    AND (orders.buyer_did = auth.uid()::text OR orders.vendor_did = auth.uid()::text)
  )
);

-- Escrows: Visible to order participants
CREATE POLICY "Participants can view escrows"
ON escrows FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM orders
    WHERE orders.id = escrows.order_id
    AND (orders.buyer_did = auth.uid()::text OR orders.vendor_did = auth.uid()::text)
  )
);

-- Refunds: Visible to order participants
CREATE POLICY "Participants can view refunds"
ON refunds FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM orders
    WHERE orders.id = refunds.order_id
    AND (orders.buyer_did = auth.uid()::text OR orders.vendor_did = auth.uid()::text)
  )
);

-- Fee distributions: Protocol admin only
CREATE POLICY "Admin can view fee distributions"
ON fee_distributions FOR SELECT
USING (auth.jwt() ->> 'role' = 'admin');

-- ============================================================================
-- SAMPLE DATA (Optional - for testing)
-- ============================================================================

-- Sample data will be created by test script
```

### Snippet 5

```sql
-- Title:    Governance multisig schema
-- Purpose:  Creates governance tables and seeds protocol_parameters rows. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     schema
-- Verdict:  keep

-- Layer 6: Governance & Multisig
-- Migration: 005_layer6_governance.sql
-- Path: supabase/migrations/005_layer6_governance.sql

-- ============================================================================
-- GOVERNANCE SIGNERS
-- Core team members who can approve proposals (2-of-3 multisig)
-- ============================================================================
CREATE TABLE governance_signers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  signer_id TEXT UNIQUE NOT NULL, -- e.g., 'founder', 'tech_lead', 'treasury_manager'
  identity_did TEXT, -- Optional: Link to protocol identity
  public_key TEXT, -- For signature verification (optional in MVP)
  role TEXT NOT NULL, -- 'founder', 'technical', 'treasury'
  active BOOLEAN DEFAULT true,
  added_at TIMESTAMPTZ DEFAULT NOW(),
  removed_at TIMESTAMPTZ,

  CONSTRAINT valid_role CHECK (role IN ('founder', 'technical', 'treasury', 'other'))
);

CREATE INDEX idx_signers_active ON governance_signers(active);

-- ============================================================================
-- GOVERNANCE PROPOSALS
-- Protocol-level proposals requiring multisig approval
-- ============================================================================
CREATE TABLE governance_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_number TEXT UNIQUE NOT NULL, -- Human-readable: 'GOV-001'

  -- Proposal details
  action TEXT NOT NULL, -- 'update_protocol_fee', 'treasury_withdrawal', etc.
  params JSONB NOT NULL, -- Action-specific parameters
  rationale TEXT NOT NULL, -- Why this change is needed

  -- Proposer
  proposed_by TEXT NOT NULL, -- Signer ID who created proposal

  -- Status
  status TEXT DEFAULT 'draft',

  -- Voting
  required_approvals INTEGER DEFAULT 2, -- Quorum threshold
  current_approvals INTEGER DEFAULT 0,

  -- Timing
  voting_starts_at TIMESTAMPTZ,
  voting_ends_at TIMESTAMPTZ,
  executed_at TIMESTAMPTZ,

  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT valid_status CHECK (status IN ('draft', 'active', 'approved', 'executed', 'rejected', 'expired')),
  CONSTRAINT valid_action CHECK (action IN (
    'update_protocol_fee',
    'update_client_fee',
    'treasury_withdrawal',
    'emergency_pause',
    'emergency_unpause',
    'add_signer',
    'remove_signer',
    'update_escrow_duration',
    'update_dispute_window',
    'schema_migration'
  ))
);

CREATE INDEX idx_proposals_status ON governance_proposals(status);
CREATE INDEX idx_proposals_action ON governance_proposals(action);

-- ============================================================================
-- GOVERNANCE APPROVALS
-- Individual signer votes on proposals
-- ============================================================================
CREATE TABLE governance_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id UUID REFERENCES governance_proposals(id) ON DELETE CASCADE,
  signer_id TEXT NOT NULL,

  -- Approval
  approved BOOLEAN NOT NULL, -- true = approve, false = reject
  signature TEXT, -- Optional: cryptographic signature (PGP, BTC-style)

  -- Metadata
  comment TEXT, -- Optional signer comment
  approved_at TIMESTAMPTZ DEFAULT NOW(),

  -- Prevent double-voting
  UNIQUE(proposal_id, signer_id)
);

CREATE INDEX idx_approvals_proposal ON governance_approvals(proposal_id);
CREATE INDEX idx_approvals_signer ON governance_approvals(signer_id);

-- ============================================================================
-- GOVERNANCE ACTIONS
-- Execution log (immutable audit trail)
-- ============================================================================
CREATE TABLE governance_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id UUID REFERENCES governance_proposals(id) ON DELETE RESTRICT,

  -- Action details
  action TEXT NOT NULL,
  params JSONB NOT NULL,

  -- Execution
  executed_by TEXT, -- System or signer ID who triggered execution
  status TEXT DEFAULT 'pending',

  -- Result
  result JSONB, -- Execution result or error
  error TEXT, -- Error message if failed

  -- Audit
  executed_at TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT valid_action_status CHECK (status IN ('pending', 'success', 'failed'))
);

CREATE INDEX idx_actions_proposal ON governance_actions(proposal_id);
CREATE INDEX idx_actions_status ON governance_actions(status);

-- ============================================================================
-- PROTOCOL PARAMETERS
-- Current protocol-wide settings controlled by governance
-- ============================================================================
CREATE TABLE protocol_parameters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parameter_name TEXT UNIQUE NOT NULL,
  parameter_value JSONB NOT NULL,

  -- Governance
  last_updated_by TEXT, -- Proposal ID that changed this
  last_updated_at TIMESTAMPTZ DEFAULT NOW(),

  -- History
  previous_value JSONB,
  change_reason TEXT
);

-- Insert default parameters
INSERT INTO protocol_parameters (parameter_name, parameter_value, change_reason) VALUES
  ('protocol_fee_percentage', '3', 'Initial protocol fee'),
  ('default_client_fee_percentage', '0', 'Default client fee (can be 0-5%)'),
  ('escrow_hold_duration_days', '7', 'Days to hold funds in escrow after delivery'),
  ('dispute_window_days', '7', 'Days buyer can dispute after delivery'),
  ('emergency_pause_enabled', 'false', 'Circuit breaker status'),
  ('max_order_value_usd', '100000', 'Maximum single order value without manual review'),
  ('min_provider_rating', '3.0', 'Minimum rating for logistics providers');

CREATE INDEX idx_parameters_name ON protocol_parameters(parameter_name);

-- ============================================================================
-- TREASURY RECORDS
-- Track protocol treasury movements approved by governance
-- ============================================================================
CREATE TABLE treasury_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id UUID REFERENCES governance_proposals(id),

  -- Transaction
  movement_type TEXT NOT NULL, -- 'withdrawal', 'deposit', 'grant'
  amount DECIMAL(20, 8) NOT NULL,
  currency TEXT DEFAULT 'BTC',

  -- Details
  recipient TEXT, -- DID or wallet address
  purpose TEXT NOT NULL,

  -- Status
  status TEXT DEFAULT 'pending',

  -- Transaction proof
  txid TEXT, -- Bitcoin transaction ID (if on-chain)

  -- Timestamps
  approved_at TIMESTAMPTZ,
  executed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT valid_movement_type CHECK (movement_type IN ('withdrawal', 'deposit', 'grant', 'fee_collection')),
  CONSTRAINT valid_movement_status CHECK (status IN ('pending', 'approved', 'executed', 'failed', 'cancelled'))
);

CREATE INDEX idx_treasury_proposal ON treasury_movements(proposal_id);
CREATE INDEX idx_treasury_status ON treasury_movements(status);

-- ============================================================================
-- COMMENTS
-- ============================================================================
COMMENT ON TABLE governance_signers IS 'Core team members authorized to approve governance proposals (2-of-3 multisig)';
COMMENT ON TABLE governance_proposals IS 'Protocol-level change proposals requiring multisig approval';
COMMENT ON TABLE governance_approvals IS 'Individual signer votes on proposals (prevents double-voting)';
COMMENT ON TABLE governance_actions IS 'Immutable audit log of executed governance actions';
COMMENT ON TABLE protocol_parameters IS 'Live protocol configuration controlled by governance';
COMMENT ON TABLE treasury_movements IS 'Approved protocol treasury transactions';

COMMENT ON COLUMN governance_proposals.params IS 'JSON payload with action-specific parameters';
COMMENT ON COLUMN governance_approvals.signature IS 'Optional cryptographic signature for verification';
COMMENT ON COLUMN protocol_parameters.previous_value IS 'Value before last governance change (audit trail)';
```

### Snippet 6

```sql
-- Title:    Trust and compliance schema
-- Purpose:  Creates disputes, ratings and sanctions tables. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     schema
-- Verdict:  keep

-- Layer 4: Trust & Compliance
-- Migration: 006_layer4_trust.sql
-- Path: supabase/migrations/006_layer4_trust.sql

-- ============================================================================
-- DISPUTES
-- Buyer-vendor disputes with evidence and automated resolution
-- ============================================================================
CREATE TABLE disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_number TEXT UNIQUE NOT NULL, -- 'DIS-001'
  order_id UUID REFERENCES orders(id) ON DELETE RESTRICT,

  -- Parties
  buyer_did TEXT NOT NULL,
  vendor_did TEXT NOT NULL,

  -- Dispute details
  dispute_type TEXT NOT NULL,
  description TEXT NOT NULL,

  -- Evidence
  evidence JSONB, -- Photos, videos, tracking, messages
  vendor_response JSONB, -- Counter-evidence from vendor

  -- Status
  status TEXT DEFAULT 'open',
  resolution TEXT, -- 'full_refund', 'partial_refund', 'no_refund', 'vendor_wins'
  resolution_reason TEXT,

  -- Arbitration
  requires_arbitration BOOLEAN DEFAULT false,
  arbitrator_id TEXT,
  arbitrator_decision JSONB,

  -- Timestamps
  opened_at TIMESTAMPTZ DEFAULT NOW(),
  vendor_response_due_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,

  CONSTRAINT valid_dispute_type CHECK (dispute_type IN (
    'quality', 'non_receipt', 'logistics', 'change_of_mind', 'other'
  )),
  CONSTRAINT valid_status CHECK (status IN (
    'open', 'awaiting_vendor', 'awaiting_evidence', 'under_review',
    'arbitration', 'resolved', 'closed'
  )),
  CONSTRAINT valid_resolution CHECK (resolution IS NULL OR resolution IN (
    'full_refund', 'partial_refund', 'no_refund', 'vendor_wins'
  ))
);

CREATE INDEX idx_disputes_order ON disputes(order_id);
CREATE INDEX idx_disputes_buyer ON disputes(buyer_did);
CREATE INDEX idx_disputes_vendor ON disputes(vendor_did);
CREATE INDEX idx_disputes_status ON disputes(status);

-- ============================================================================
-- RATINGS
-- Buyer and vendor ratings after transaction completion
-- ============================================================================
CREATE TABLE ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE RESTRICT UNIQUE,

  -- Raters
  buyer_did TEXT NOT NULL,
  vendor_did TEXT NOT NULL,

  -- Buyer rates vendor
  buyer_rating INTEGER, -- 1-5 stars
  buyer_comment TEXT,
  buyer_categories JSONB, -- {quality: 5, delivery: 4, communication: 5}
  buyer_submitted_at TIMESTAMPTZ,

  -- Vendor rates buyer
  vendor_rating INTEGER, -- 1-5 stars
  vendor_comment TEXT,
  vendor_categories JSONB, -- {payment: 5, communication: 4}
  vendor_submitted_at TIMESTAMPTZ,

  -- Visibility
  revealed_at TIMESTAMPTZ, -- When both submitted or 7 days passed

  -- Metadata
  transaction_value_sats INTEGER, -- For weighting
  created_at TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT valid_buyer_rating CHECK (buyer_rating IS NULL OR (buyer_rating >= 1 AND buyer_rating <= 5)),
  CONSTRAINT valid_vendor_rating CHECK (vendor_rating IS NULL OR (vendor_rating >= 1 AND vendor_rating <= 5))
);

CREATE INDEX idx_ratings_order ON ratings(order_id);
CREATE INDEX idx_ratings_buyer ON ratings(buyer_did);
CREATE INDEX idx_ratings_vendor ON ratings(vendor_did);
CREATE INDEX idx_ratings_revealed ON ratings(revealed_at);

-- ============================================================================
-- SANCTIONS LIST
-- Sanctioned entities (OFAC, UN, EU, etc.)
-- ============================================================================
CREATE TABLE sanctions_list (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Entity details
  entity_name TEXT NOT NULL,
  entity_type TEXT, -- 'individual', 'organization', 'vessel'
  aliases TEXT[], -- Alternative names

  -- Identifiers
  passport_numbers TEXT[],
  national_ids TEXT[],
  addresses TEXT[],
  birth_date DATE,

  -- Sanction details
  list_source TEXT NOT NULL, -- 'OFAC', 'UN', 'EU', etc.
  program TEXT, -- Sanction program name
  added_date DATE NOT NULL,

  -- Status
  active BOOLEAN DEFAULT true,
  removed_date DATE,

  -- Metadata
  notes TEXT,
  last_updated TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_sanctions_name ON sanctions_list(entity_name);
CREATE INDEX idx_sanctions_active ON sanctions_list(active);
CREATE INDEX idx_sanctions_source ON sanctions_list(list_source);

-- ============================================================================
-- SANCTIONS CHECKS
-- Log of all sanctions screening checks
-- ============================================================================
CREATE TABLE sanctions_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Check details
  identity_did TEXT NOT NULL,
  check_type TEXT NOT NULL, -- 'kyc_onboarding', 'manual_review'

  -- Result
  match_found BOOLEAN NOT NULL,
  matched_entity_id UUID REFERENCES sanctions_list(id),
  confidence_score DECIMAL(3,2), -- 0.00 to 1.00

  -- Action taken
  action TEXT, -- 'blocked', 'flagged', 'passed'
  reviewer_id TEXT, -- Who reviewed if manual

  -- Timestamps
  checked_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,

  CONSTRAINT valid_check_type CHECK (check_type IN ('kyc_onboarding', 'manual_review', 'periodic')),
  CONSTRAINT valid_action CHECK (action IN ('blocked', 'flagged', 'passed', 'pending'))
);

CREATE INDEX idx_sanctions_checks_identity ON sanctions_checks(identity_did);
CREATE INDEX idx_sanctions_checks_match ON sanctions_checks(match_found);
CREATE INDEX idx_sanctions_checks_action ON sanctions_checks(action);

-- ============================================================================
-- TAX RATES
-- Optional tax information by jurisdiction
-- ============================================================================
CREATE TABLE tax_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Jurisdiction
  country_code TEXT NOT NULL, -- ISO 2-letter
  region TEXT, -- State/province if applicable

  -- Tax details
  tax_type TEXT NOT NULL, -- 'VAT', 'GST', 'sales_tax', etc.
  rate DECIMAL(5,2) NOT NULL, -- e.g., 6.00 for 6%

  -- Applicability
  product_categories TEXT[], -- Which categories this applies to
  threshold_amount DECIMAL(10,2), -- Minimum transaction amount

  -- Status
  effective_from DATE NOT NULL,
  effective_until DATE,
  active BOOLEAN DEFAULT true,

  -- Metadata
  description TEXT,
  source_url TEXT, -- Link to official tax authority
  last_updated TIMESTAMPTZ DEFAULT NOW(),
  updated_by TEXT -- Governance proposal ID
);

CREATE INDEX idx_tax_rates_country ON tax_rates(country_code);
CREATE INDEX idx_tax_rates_active ON tax_rates(active);

-- ============================================================================
-- ARBITRATORS
-- Registered arbitrators for dispute escalation
-- ============================================================================
CREATE TABLE arbitrators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Identity
  identity_did TEXT NOT NULL UNIQUE,
  arbitrator_id TEXT UNIQUE NOT NULL, -- Human-readable ID

  -- Qualifications
  public_key TEXT,
  reputation_score DECIMAL(3,2),
  total_cases_handled INTEGER DEFAULT 0,
  successful_resolutions INTEGER DEFAULT 0,

  -- Availability
  active BOOLEAN DEFAULT true,
  languages TEXT[], -- Supported languages
  specializations TEXT[], -- 'electronics', 'textiles', etc.

  -- Verification
  kyc_verified BOOLEAN DEFAULT false,
  verified_at TIMESTAMPTZ,

  -- Timestamps
  registered_at TIMESTAMPTZ DEFAULT NOW(),
  last_active_at TIMESTAMPTZ,

  CONSTRAINT valid_reputation CHECK (reputation_score IS NULL OR (reputation_score >= 0 AND reputation_score <= 5))
);

CREATE INDEX idx_arbitrators_active ON arbitrators(active);
CREATE INDEX idx_arbitrators_reputation ON arbitrators(reputation_score);

-- ============================================================================
-- DISPUTE EVENTS
-- Audit trail of all dispute actions
-- ============================================================================
CREATE TABLE dispute_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dispute_id UUID REFERENCES disputes(id) ON DELETE CASCADE,

  -- Event details
  event_type TEXT NOT NULL,
  actor_did TEXT NOT NULL, -- Who performed this action
  description TEXT,
  metadata JSONB,

  -- Timestamp
  occurred_at TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT valid_event_type CHECK (event_type IN (
    'opened', 'vendor_responded', 'evidence_added', 'escalated',
    'arbitrator_assigned', 'decision_made', 'resolved', 'closed'
  ))
);

CREATE INDEX idx_dispute_events_dispute ON dispute_events(dispute_id);
CREATE INDEX idx_dispute_events_type ON dispute_events(event_type);

-- ============================================================================
-- COMMENTS
-- ============================================================================
COMMENT ON TABLE disputes IS 'Buyer-vendor disputes with evidence and automated/arbitrated resolution';
COMMENT ON TABLE ratings IS 'Mutual ratings between buyers and vendors after transaction completion';
COMMENT ON TABLE sanctions_list IS 'Sanctioned entities from various international lists (OFAC, UN, EU)';
COMMENT ON TABLE sanctions_checks IS 'Audit log of all sanctions screening checks';
COMMENT ON TABLE tax_rates IS 'Tax rates by jurisdiction for informational purposes';
COMMENT ON TABLE arbitrators IS 'Registered arbitrators for dispute escalation';
COMMENT ON TABLE dispute_events IS 'Immutable audit trail of all dispute lifecycle events';

COMMENT ON COLUMN disputes.evidence IS 'JSON containing photo URLs, video URLs, tracking data, messages';
COMMENT ON COLUMN ratings.revealed_at IS 'Ratings revealed after both submit or 7 days pass';
COMMENT ON COLUMN sanctions_checks.confidence_score IS 'Match confidence from 0.00 (no match) to 1.00 (exact match)';
```

### Snippet 8

```sql
-- Title:    Provider favorites schema
-- Purpose:  Creates the provider_favorites table. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     schema
-- Verdict:  keep

-- Layer 3: Logistics Coordination (Extension)
-- Migration: 005_provider_favorites.sql
-- Purpose: Allow users to favorite providers they trust

-- ============================================================================
-- PROVIDER FAVORITES
-- Users can favorite providers for quick selection
-- ============================================================================
CREATE TABLE provider_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_did TEXT NOT NULL, -- DID of the user (vendor or buyer)
  provider_id UUID REFERENCES logistics_providers(id) ON DELETE CASCADE,
  notes TEXT, -- Optional notes about why they favorited this provider
  created_at TIMESTAMPTZ DEFAULT NOW(),

  -- Prevent duplicate favorites
  UNIQUE(user_did, provider_id)
);

-- Indexes for fast lookups
CREATE INDEX idx_favorites_user ON provider_favorites(user_did);
CREATE INDEX idx_favorites_provider ON provider_favorites(provider_id);
CREATE INDEX idx_favorites_created ON provider_favorites(created_at DESC);

-- ============================================================================
-- COMMENTS
-- ============================================================================
COMMENT ON TABLE provider_favorites IS 'Users favorite providers they trust for quick selection';
COMMENT ON COLUMN provider_favorites.user_did IS 'DID of the user who favorited the provider';
COMMENT ON COLUMN provider_favorites.provider_id IS 'The favorited logistics provider';
COMMENT ON COLUMN provider_favorites.notes IS 'Optional notes (e.g., "Fast delivery", "Great communication")';
```

### Snippet 15

```sql
-- Title:    Bitcoin payments and payouts schema
-- Purpose:  Creates bitcoin_payment_addresses and payout tables. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     schema
-- Verdict:  keep

-- Bitcoin payment addresses
CREATE TABLE IF NOT EXISTS bitcoin_payment_addresses (
  order_id TEXT PRIMARY KEY,
  address TEXT NOT NULL UNIQUE,
  derivation_path TEXT NOT NULL,
  derivation_index INTEGER NOT NULL,
  expected_amount BIGINT NOT NULL,
  usd_amount NUMERIC NOT NULL,
  confirmed BOOLEAN DEFAULT false,
  confirmations INTEGER DEFAULT 0,
  amount_received BIGINT,
  txid TEXT,
  block_height INTEGER,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  confirmed_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bitcoin_addresses_order
ON bitcoin_payment_addresses(order_id);

-- Bitcoin vendor payouts
CREATE TABLE IF NOT EXISTS bitcoin_vendor_payouts (
  order_id TEXT PRIMARY KEY,
  vendor_did TEXT NOT NULL,
  payout_method TEXT NOT NULL CHECK (payout_method IN ('btc', 'fiat')),
  btc_address TEXT,
  bank_account TEXT,
  amount BIGINT NOT NULL,
  usd_equivalent NUMERIC NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  txid TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  completed_at TIMESTAMP
);

-- Historical rates
CREATE TABLE IF NOT EXISTS historical_rates (
  id SERIAL PRIMARY KEY,
  currency TEXT NOT NULL,
  rate NUMERIC NOT NULL,
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_historical_rates_currency_timestamp
ON historical_rates(currency, timestamp DESC);
```

### Snippet 37

```sql
-- Title:    Add login columns to identities
-- Purpose:  Adds password_hash, email, public_key, signing_strategy and an email index. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

ALTER TABLE identities
  ADD COLUMN password_hash TEXT NULL,
  ADD COLUMN email TEXT NULL,
  ADD COLUMN public_key TEXT NULL,
  ADD COLUMN signing_strategy TEXT DEFAULT 'single_key';

CREATE INDEX IF NOT EXISTS idx_identities_email ON identities(email) WHERE email IS NOT NULL;
```

### Snippet 43

```sql
-- Title:    Add product quotes to shipping_quotes
-- Purpose:  Adds product_id and quote_type to shipping_quotes, plus an index. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

ALTER TABLE shipping_quotes
ADD COLUMN product_id UUID REFERENCES products(id) ON DELETE CASCADE,
ADD COLUMN quote_type TEXT NOT NULL DEFAULT 'order'
  CHECK (quote_type IN ('product', 'order'));

CREATE INDEX idx_shipping_quotes_product ON shipping_quotes(product_id)
  WHERE product_id IS NOT NULL;
```

### Snippet 44

```sql
-- Title:    Add incoterm to products
-- Purpose:  Adds products.incoterm with a check. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

ALTER TABLE products
ADD COLUMN incoterm TEXT DEFAULT 'DAP'
  CHECK (incoterm IN ('EXW', 'FOB', 'DAP', 'DDP'));
```

### Snippet 45

```sql
-- Title:    Create quote_requests
-- Purpose:  Creates the quote_requests table and its indexes. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     schema
-- Verdict:  keep

CREATE TABLE quote_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_did TEXT NOT NULL,
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  origin_country TEXT NOT NULL,
  destination_country TEXT NOT NULL,
  weight_kg DECIMAL(10,2) NOT NULL,
  dimensions_cm JSONB NOT NULL,
  incoterm TEXT NOT NULL DEFAULT 'DAP',
  hs_code TEXT,
  insurance_required BOOLEAN DEFAULT false,
  status TEXT DEFAULT 'open'
    CHECK (status IN ('open', 'closed', 'expired')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

CREATE INDEX idx_quote_requests_product ON quote_requests(product_id);
CREATE INDEX idx_quote_requests_requester ON quote_requests(requester_did);
CREATE INDEX idx_quote_requests_status ON quote_requests(status);
```

### Snippet 46

```sql
-- Title:    Add provider capability columns
-- Purpose:  Adds routes, modes, incoterms and related columns to logistics_providers. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

ALTER TABLE logistics_providers
ADD COLUMN routes JSONB DEFAULT '[]',
ADD COLUMN modes TEXT[] DEFAULT '{}',
ADD COLUMN incoterms_supported TEXT[] DEFAULT '{}',
ADD COLUMN door_pickup BOOLEAN DEFAULT false,
ADD COLUMN door_delivery BOOLEAN DEFAULT false,
ADD COLUMN weight_min_kg DECIMAL(10,2),
ADD COLUMN weight_max_kg DECIMAL(10,2);
```

### Snippet 47

```sql
-- Title:    Row level security for quote_requests
-- Purpose:  Enables RLS and creates quote_requests policies. Already applied (S45 B55 tightens policies).
-- Origin:   unknown
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

ALTER TABLE quote_requests ENABLE ROW LEVEL SECURITY;

-- Sellers can create and view their own quote requests
CREATE POLICY "Sellers can manage their own quote requests"
ON quote_requests
FOR ALL
USING (requester_did = current_setting('app.current_user_did', true))
WITH CHECK (requester_did = current_setting('app.current_user_did', true));

-- Logistics providers can view open quote requests
CREATE POLICY "Providers can view open quote requests"
ON quote_requests
FOR SELECT
USING (status = 'open');
```

### Snippet 58

```sql
-- Title:    Add logistics columns to orders
-- Purpose:  Adds orders.logistics_quote_id and logistics_cost. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

ALTER TABLE orders
ADD COLUMN logistics_quote_id UUID REFERENCES shipping_quotes(id),
ADD COLUMN logistics_cost DECIMAL(10,2) DEFAULT 0;
```

### Snippet 63

```sql
-- Title:    Add require_logistics_quote and own_logistics
-- Purpose:  Adds products.require_logistics_quote and orders.own_logistics. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

ALTER TABLE products
ADD COLUMN require_logistics_quote BOOLEAN DEFAULT false;

ALTER TABLE orders
ADD COLUMN own_logistics BOOLEAN DEFAULT false;
```

### Snippet 74

```sql
-- Title:    Add hs_code to products
-- Purpose:  Adds products.hs_code. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

ALTER TABLE products ADD COLUMN hs_code TEXT;
```

### Snippet 85

```sql
-- Title:    Allow quote_requests without a destination
-- Purpose:  DROP NOT NULL on quote_requests.destination_country. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

ALTER TABLE quote_requests ALTER COLUMN destination_country DROP NOT NULL;
```

### Snippet 109

```sql
-- Title:    Add target_provider_id to quote_requests
-- Purpose:  L15d: adds the direct-request column. Already applied.
-- Origin:   S35
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

-- L15d (S35): add target_provider_id to quote_requests
-- NULL = broadcast (existing behaviour), SET = direct request to one provider
ALTER TABLE quote_requests
  ADD COLUMN target_provider_id uuid REFERENCES logistics_providers(id) ON DELETE SET NULL;

COMMENT ON COLUMN quote_requests.target_provider_id IS
  'NULL = open broadcast to the pool. Set = direct request to one specific provider (L15d).';
```

### Snippet 117

```sql
-- Title:    Add context to shipping_quotes
-- Purpose:  D35: adds the context column (seller_standing or buyer_rfq) and backfills. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

-- D35: add context column to shipping_quotes
-- 'seller_standing' = seller's accepted standing quote shown to all buyers (L13)
-- 'buyer_rfq'       = buyer's own RFQ accept at checkout (L15c/L15d)
ALTER TABLE shipping_quotes
  ADD COLUMN context text NOT NULL DEFAULT 'seller_standing'
  CHECK (context IN ('seller_standing', 'buyer_rfq'));

-- Back-fill: any existing row that was accepted via a quote_request
-- (i.e. has a matching quote_requests row for its product) is buyer_rfq.
-- Everything else stays seller_standing.
UPDATE shipping_quotes sq
SET context = 'buyer_rfq'
WHERE sq.product_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM quote_requests qr
    WHERE qr.product_id = sq.product_id
  );
```

### Snippet 120

```sql
-- Title:    Seed the sanctions list
-- Purpose:  Inserts 8 named sanctions_list rows (setup data the app reads). Applied. Two of them, Islamic State of Iraq and Muammar Gaddafi Estate, were removed from the live list in S46 at Pam's request (D72 step 3), so the live list has 7 seeded rows; do not re-run this.
-- Origin:   unknown
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

INSERT INTO sanctions_list
  (entity_name, entity_type, aliases, list_source, program, added_date, active, notes, last_updated)
VALUES
  ('Kim Jong Un', 'individual', ARRAY['Kim Jong-un', 'KIM JONG UN'], 'UN', 'DPRK', '2006-10-14', true, 'DPRK Supreme Leader. UN Security Council Resolution 1718.', NOW()),
  ('Muammar Gaddafi Estate', 'entity', ARRAY['Qadhafi', 'Gaddafi'], 'UN', 'Libya', '2011-02-26', true, 'UN Security Council Resolution 1970.', NOW()),
  ('Al-Qaida', 'entity', ARRAY['Al-Qaeda', 'Al Qaeda', 'Islamic Army'], 'UN', 'Taliban/Al-Qaida', '1999-10-15', true, 'UN Security Council Resolution 1267.', NOW()),
  ('Islamic State of Iraq', 'entity', ARRAY['ISIS', 'ISIL', 'Daesh', 'Islamic State'], 'UN', 'ISIL/Da''esh', '2015-03-26', true, 'UN Security Council Resolution 2199.', NOW()),
  ('Specially Designated Nationals Test Entity', 'entity', ARRAY['SDN Test'], 'OFAC', 'TEST', '2024-01-01', false, 'Inactive test entry for sanctions screening validation.', NOW()),
  ('Viktor Bout', 'individual', ARRAY['Victor Bout', 'Viktor Anatoliyevich Bout'], 'OFAC', 'SDGT', '2004-04-26', true, 'Arms trafficking. OFAC Specially Designated Global Terrorist.', NOW()),
  ('Aum Shinrikyo', 'entity', ARRAY['Aleph', 'Aum Supreme Truth'], 'EU', 'Terrorism', '2001-12-28', true, 'EU terrorist organisation designation.', NOW()),
  ('Hamas', 'entity', ARRAY['Harakat al-Muqawama al-Islamiyya', 'Islamic Resistance Movement'], 'EU', 'Terrorism', '2003-09-02', true, 'EU Council Common Position 2003/651/CFSP.', NOW());
```

### Snippet 122

```sql
-- Title:    Find duplicate standing quotes
-- Purpose:  Finds products with more than one accepted seller_standing quote (a D35 invariant). Reusable, read-only.
-- Origin:   unknown
-- In repo:  no
-- Kind:     read-only check
-- Verdict:  keep

SELECT product_id, COUNT(*)
FROM shipping_quotes
WHERE status = 'accepted' AND context = 'seller_standing' AND product_id IS NOT NULL
GROUP BY product_id
HAVING COUNT(*) > 1;
```

### Snippet 123

```sql
-- Title:    Seller self-declared estimates
-- Purpose:  D24: provider_id nullable, is_seller_estimate column, safety check. Already applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     migration
-- Verdict:  keep

-- D24: seller self-declared estimates
ALTER TABLE shipping_quotes
  ALTER COLUMN provider_id DROP NOT NULL;

ALTER TABLE shipping_quotes
  ADD COLUMN is_seller_estimate boolean NOT NULL DEFAULT false;

-- Safety: a quote must have a real provider unless it's a seller estimate
ALTER TABLE shipping_quotes
  ADD CONSTRAINT quote_has_provider_or_estimate
  CHECK (provider_id IS NOT NULL OR is_seller_estimate = true);

-- D29: at most one accepted standing quote per product, enforced at schema level
CREATE UNIQUE INDEX one_accepted_standing_quote_per_product
  ON shipping_quotes (product_id)
  WHERE status = 'accepted' AND context = 'seller_standing';
```

### Snippet 130

```sql
-- Title:    Derive require_logistics_quote from incoterm
-- Purpose:  R21: backfills the column from the incoterm. A data update that has been applied.
-- Origin:   unknown
-- In repo:  no
-- Kind:     one-off
-- Verdict:  keep

UPDATE products
SET require_logistics_quote = (incoterm IN ('DAP','DDP'));
```

## Removed

128 snippets were dropped as dev look-ups, one-off test-data edits, deletes, duplicates or copies of repo files. Their text is in git history. Nothing was removed from the database.

| # | Title | Kind |
|---|---|---|
| 9 | Find a product by name | read-only check |
| 10 | Latest shipping quote check | read-only check |
| 11 | Shipment tracking events lookup | read-only check |
| 12 | Shipment by id lookup | read-only check |
| 13 | Mark one order's quote accepted | one-off |
| 14 | Latest accepted shipping quote | read-only check |
| 16 | Delete a bitcoin address for one order | destructive |
| 17 | Delete the escrow of one order | destructive |
| 18 | Reset one order to payment pending | one-off |
| 19 | Revert one order's payment state | destructive |
| 20 | Recent orders overview | read-only check |
| 21 | Recent bitcoin payment addresses | read-only check |
| 22 | Delete a bitcoin address for another order | destructive |
| 23 | Bitcoin addresses by derivation index | read-only check |
| 24 | Order by order number | read-only check |
| 25 | Set the vendor on one order | one-off |
| 26 | Order by order number (detail) | read-only check |
| 27 | Payment address by order id | read-only check |
| 28 | Escrow by order id | read-only check |
| 29 | Order by order number (short) | read-only check |
| 30 | Identity by DID | read-only check |
| 31 | Latest products | read-only check |
| 32 | Latest identities | read-only check |
| 33 | Identities matching display names | read-only check |
| 34 | Top products by vendor | read-only check |
| 35 | Identity by DID (second copy) | read-only check |
| 36 | Identities table columns | read-only check |
| 38 | Truncate all orders, products and identities | destructive |
| 39 | Check which identities have a password | read-only check |
| 40 | Truncate orders, escrows, bitcoin addresses | destructive |
| 41 | Identity names | read-only check |
| 42 | Check logistics tables exist | read-only check |
| 48 | Logistics providers sample | read-only check |
| 49 | Providers with their identity | read-only check |
| 50 | One product id | read-only check |
| 51 | Delete all logistics providers | destructive |
| 52 | Logistics marketplace identities | read-only check |
| 53 | Latest logistics providers | read-only check |
| 54 | Set one provider's routes and modes (1) | one-off |
| 55 | Set one provider's routes and modes (2) | one-off |
| 56 | Check new logistics columns exist | read-only check |
| 57 | Check order logistics columns exist (1) | read-only check |
| 59 | Check order logistics columns exist (2) | read-only check |
| 60 | Latest orders' logistics cost | read-only check |
| 61 | Check order logistics columns exist (3) | read-only check |
| 62 | Check require_logistics_quote exists | read-only check |
| 64 | Products table columns | read-only check |
| 65 | Product of test account testBit2 | read-only check |
| 66 | Turn require_logistics_quote on (placeholder id) | one-off |
| 67 | Turn require_logistics_quote on for the boots | one-off |
| 68 | Latest order logistics fields (1) | read-only check |
| 69 | Turn require_logistics_quote off (placeholder id) | one-off |
| 70 | Turn require_logistics_quote off for the boots | one-off |
| 71 | Turn require_logistics_quote on again | one-off |
| 72 | Latest order logistics fields (2) | read-only check |
| 73 | Turn require_logistics_quote off again | one-off |
| 75 | Latest product incoterm and HS code | read-only check |
| 76 | Latest quote request (1) | read-only check |
| 77 | BitHaul routes | read-only check |
| 78 | Product require_logistics_quote (placeholder id) | read-only check |
| 79 | Quote requests for one product (1) | read-only check |
| 80 | Set BitHaul's routes and incoterms (1) | one-off |
| 81 | Product require_logistics_quote (1) | read-only check |
| 82 | Quote requests for one product (2) | read-only check |
| 83 | Account type of testBit2 | read-only check |
| 84 | Check destination_country nullability | read-only check |
| 86 | Latest quote request (2) | read-only check |
| 87 | Set BitHaul's routes and incoterms (2) | one-off |
| 88 | Product require_logistics_quote (2) | read-only check |
| 89 | Check buyer_did and vendor_did exist | read-only check |
| 90 | BitHaul provider id | read-only check |
| 91 | Insert a test product quote (1) | one-off |
| 92 | Quotes for one product | read-only check |
| 93 | Insert a test product quote for the boots (1) | one-off |
| 94 | Insert a test product quote for the boots (2) | one-off |
| 95 | Accepted quotes on the boots (1) | read-only check |
| 96 | Reject older accepted quotes on the boots | one-off |
| 97 | Accepted quotes on the boots (2) | read-only check |
| 98 | Insert a test product | one-off |
| 99 | Insert a test quote on the new test product | one-off |
| 100 | Copy an image onto the new test product | one-off |
| 101 | Latest 5 quote requests | read-only check |
| 102 | Delete recent pending quotes on one product | destructive |
| 103 | Clean quotes and duplicate requests | destructive |
| 104 | Delete all pending quotes on one product | destructive |
| 105 | Delete buyer RFQ accepted quotes (1) | destructive |
| 106 | Delete buyer RFQ accepted quotes (2) | destructive |
| 107 | quote_requests columns (1) | read-only check |
| 108 | quote_requests columns (2) | read-only check |
| 110 | Add target_provider_id (second copy) | migration |
| 111 | One buyer's quote requests | read-only check |
| 112 | Latest 5 quote requests with target | read-only check |
| 113 | Latest order totals (1) | read-only check |
| 114 | Latest order totals (2) | read-only check |
| 115 | Close one buyer's open quote requests | one-off |
| 116 | shipping_quotes columns | read-only check |
| 118 | Latest 10 orders with tracking | read-only check |
| 119 | Check sanctions tables exist | read-only check |
| 121 | Delete one identity and its sanctions checks | destructive |
| 124 | Quotes on the boots (1) | read-only check |
| 125 | Accepted quotes on the boots (3) | read-only check |
| 126 | Estimate test quotes | read-only check |
| 127 | Quotes on one product | read-only check |
| 128 | Restore BitHaul quote and clean buyer RFQ quotes (1) | destructive |
| 129 | Restore BitHaul quote and clean buyer RFQ quotes (2) | destructive |
| 131 | Check logistics_providers schema | read-only check |
| 132 | Check product ownership and status | read-only check |
| 133 | Check for duplicate RFQs (D43 baseline) | read-only check |
| 134 | Open RFQs before the D43 fix | read-only check |
| 135 | B24 evidence: product logistics blob | read-only check |
| 136 | shipping_quotes schema (T21) | read-only check |
| 137 | product_index columns (T21) | read-only check |
| 138 | Escrows columns | read-only check |
| 139 | Orders and order_status_log columns | read-only check |
| 140 | Latest escrows with amount check | read-only check |
| 148 | Migration 0001: mark order paid with escrow | migration |
| 149 | Test for 0001 | test |
| 158 | Migration 0002: lock down public schema | migration |
| 159 | 0002 check (superseded draft) | read-only check |
| 161 | Check for 0002 | read-only check |
| 162 | Find payment_pending orders | read-only check |
| 163 | Smoke check: latest order (1) | read-only check |
| 164 | Smoke check: latest order (2) | read-only check |
| 165 | Migration 0003 title, smoke check body | read-only check |
| 166 | Migration 0003: resolve dispute with escrow | migration |
| 167 | Test for 0003 | test |
| 169 | Migration 0004: open dispute with escrow | migration |
| 170 | Test for 0004 | test |