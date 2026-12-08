**SQL 1 : Identity \& Reputation Schema**



\-- ============================================================================

\-- Layer 0: Identity \& Reputation Database Schema

\-- Supabase PostgreSQL

\-- ============================================================================



\-- Enable UUID extension

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";



\-- ============================================================================

\-- IDENTITIES TABLE

\-- ============================================================================



CREATE TABLE identities (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Core identity fields

&#x20; did TEXT UNIQUE NOT NULL,

&#x20; type TEXT NOT NULL CHECK (type IN ('kyc', 'nostr', 'anonymous')),

&#x20; client\_id TEXT NOT NULL,

&#x20; verification\_status TEXT NOT NULL CHECK (verification\_status IN ('pending', 'verified', 'rejected', 'suspended', 'banned', 'inactive')),

&#x20; 

&#x20; -- Public profile (visible to all)

&#x20; public\_profile JSONB NOT NULL,

&#x20; 

&#x20; -- Contact info (optional, client-controlled)

&#x20; contact\_info JSONB,

&#x20; 

&#x20; -- Type-specific metadata

&#x20; metadata JSONB NOT NULL DEFAULT '{}',

&#x20; 

&#x20; -- Timestamps

&#x20; created\_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

&#x20; updated\_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

&#x20; 

&#x20; -- Indexes

&#x20; CONSTRAINT did\_format CHECK (did \~ '^did:rangkai:\[a-f0-9-]{36}$')

);



\-- Indexes for performance

CREATE INDEX idx\_identities\_did ON identities(did);

CREATE INDEX idx\_identities\_client\_id ON identities(client\_id);

CREATE INDEX idx\_identities\_type ON identities(type);

CREATE INDEX idx\_identities\_verification\_status ON identities(verification\_status);

CREATE INDEX idx\_identities\_created\_at ON identities(created\_at DESC);



\-- ============================================================================

\-- REPUTATIONS TABLE

\-- ============================================================================



CREATE TABLE reputations (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign key to identity

&#x20; vendor\_did TEXT UNIQUE NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

&#x20; 

&#x20; -- Reputation score (0-500)

&#x20; score INTEGER NOT NULL DEFAULT 50 CHECK (score >= 0 AND score <= 500),

&#x20; 

&#x20; -- Metrics (JSONB for flexibility)

&#x20; metrics JSONB NOT NULL DEFAULT '{

&#x20;   "transactionsCompleted": 0,

&#x20;   "totalTransactionValue": 0,

&#x20;   "averageRating": 0,

&#x20;   "totalRatings": 0,

&#x20;   "onTimeDeliveryRate": 0,

&#x20;   "responseTimeAvg": 0,

&#x20;   "disputesTotal": 0,

&#x20;   "disputesWon": 0,

&#x20;   "disputesLost": 0,

&#x20;   "minorDisputes": 0,

&#x20;   "majorDisputes": 0,

&#x20;   "verificationMultiplier": 1.0

&#x20; }',

&#x20; 

&#x20; -- Event history (JSONB array)

&#x20; history JSONB NOT NULL DEFAULT '\[]',

&#x20; 

&#x20; -- Merkle hash of recent events

&#x20; recent\_events\_hash TEXT,

&#x20; 

&#x20; -- Timestamp

&#x20; last\_updated TIMESTAMPTZ NOT NULL DEFAULT NOW()

);



\-- Indexes

CREATE INDEX idx\_reputations\_vendor\_did ON reputations(vendor\_did);

CREATE INDEX idx\_reputations\_score ON reputations(score DESC);

CREATE INDEX idx\_reputations\_last\_updated ON reputations(last\_updated DESC);



\-- ============================================================================

\-- REPUTATION PROOFS TABLE

\-- ============================================================================



CREATE TABLE reputation\_proofs (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign key to identity

&#x20; vendor\_did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

&#x20; 

&#x20; -- Proof data

&#x20; score INTEGER NOT NULL,

&#x20; transactions\_completed INTEGER NOT NULL,

&#x20; average\_rating DECIMAL(3,2) NOT NULL,

&#x20; 

&#x20; -- Validity

&#x20; generated\_at TIMESTAMPTZ NOT NULL,

&#x20; valid\_until TIMESTAMPTZ NOT NULL,

&#x20; 

&#x20; -- Versioning

&#x20; proof\_version INTEGER NOT NULL DEFAULT 1,

&#x20; protocol\_version TEXT NOT NULL DEFAULT '1.0.0',

&#x20; 

&#x20; -- Events hash (for verification)

&#x20; events\_hash TEXT,

&#x20; 

&#x20; -- Signature

&#x20; signature TEXT NOT NULL,

&#x20; 

&#x20; -- Revocation

&#x20; revoked BOOLEAN NOT NULL DEFAULT FALSE,

&#x20; revoked\_at TIMESTAMPTZ,

&#x20; 

&#x20; -- Timestamp

&#x20; created\_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);



\-- Indexes

CREATE INDEX idx\_proofs\_vendor\_did ON reputation\_proofs(vendor\_did);

CREATE INDEX idx\_proofs\_valid\_until ON reputation\_proofs(valid\_until);

CREATE INDEX idx\_proofs\_revoked ON reputation\_proofs(revoked);

CREATE INDEX idx\_proofs\_generated\_at ON reputation\_proofs(generated\_at DESC);



\-- ============================================================================

\-- VERIFICATION RECORDS TABLE (Audit trail)

\-- ============================================================================



CREATE TABLE verification\_records (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign key to identity

&#x20; did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

&#x20; 

&#x20; -- Verification details

&#x20; status TEXT NOT NULL CHECK (status IN ('verified', 'rejected')),

&#x20; verified\_by TEXT NOT NULL, -- Operator or client ID

&#x20; notes TEXT,

&#x20; 

&#x20; -- Timestamp

&#x20; timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()

);



\-- Indexes

CREATE INDEX idx\_verification\_records\_did ON verification\_records(did);

CREATE INDEX idx\_verification\_records\_timestamp ON verification\_records(timestamp DESC);



\-- ============================================================================

\-- IDENTITY STATUS LOG TABLE (Audit trail)

\-- ============================================================================



CREATE TABLE identity\_status\_log (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign key to identity

&#x20; did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

&#x20; 

&#x20; -- Status change details

&#x20; status TEXT NOT NULL,

&#x20; reason TEXT,

&#x20; 

&#x20; -- Timestamp

&#x20; timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()

);



\-- Indexes

CREATE INDEX idx\_status\_log\_did ON identity\_status\_log(did);

CREATE INDEX idx\_status\_log\_timestamp ON identity\_status\_log(timestamp DESC);



\-- ============================================================================

\-- LOGISTICS PERFORMANCE TABLE (for Layer 3, but related to reputation)

\-- ============================================================================



CREATE TABLE logistics\_performance (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign key to logistics provider identity

&#x20; logistics\_did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

&#x20; 

&#x20; -- Performance data

&#x20; delivered\_on\_time BOOLEAN NOT NULL,

&#x20; 

&#x20; -- Timestamp

&#x20; timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()

);



\-- Indexes

CREATE INDEX idx\_logistics\_performance\_did ON logistics\_performance(logistics\_did);

CREATE INDEX idx\_logistics\_performance\_timestamp ON logistics\_performance(timestamp DESC);



\-- ============================================================================

\-- FUNCTIONS

\-- ============================================================================



\-- Function to boost reputation score

CREATE OR REPLACE FUNCTION boost\_reputation\_score(

&#x20; p\_vendor\_did TEXT,

&#x20; p\_boost\_amount INTEGER

)

RETURNS VOID AS $$

BEGIN

&#x20; UPDATE reputations

&#x20; SET 

&#x20;   score = LEAST(score + p\_boost\_amount, 500), -- Cap at 500

&#x20;   last\_updated = NOW()

&#x20; WHERE vendor\_did = p\_vendor\_did;

END;

$$ LANGUAGE plpgsql;



\-- Function to automatically update updated\_at timestamp

CREATE OR REPLACE FUNCTION update\_updated\_at\_column()

RETURNS TRIGGER AS $$

BEGIN

&#x20; NEW.updated\_at = NOW();

&#x20; RETURN NEW;

END;

$$ LANGUAGE plpgsql;



\-- Trigger to auto-update updated\_at on identities

CREATE TRIGGER update\_identities\_updated\_at

BEFORE UPDATE ON identities

FOR EACH ROW

EXECUTE FUNCTION update\_updated\_at\_column();



\-- ============================================================================

\-- ROW LEVEL SECURITY (RLS)

\-- ============================================================================



\-- Enable RLS on all tables

ALTER TABLE identities ENABLE ROW LEVEL SECURITY;

ALTER TABLE reputations ENABLE ROW LEVEL SECURITY;

ALTER TABLE reputation\_proofs ENABLE ROW LEVEL SECURITY;

ALTER TABLE verification\_records ENABLE ROW LEVEL SECURITY;

ALTER TABLE identity\_status\_log ENABLE ROW LEVEL SECURITY;

ALTER TABLE logistics\_performance ENABLE ROW LEVEL SECURITY;



\-- Public read access to identities (public profile only)

CREATE POLICY "Public identities are viewable by everyone"

ON identities FOR SELECT

USING (true);



\-- Only authenticated users can insert identities

CREATE POLICY "Authenticated users can insert identities"

ON identities FOR INSERT

WITH CHECK (auth.role() = 'authenticated');



\-- Only identity owner or admin can update

CREATE POLICY "Identity owner or admin can update"

ON identities FOR UPDATE

USING (

&#x20; auth.uid()::text = client\_id OR

&#x20; auth.jwt() ->> 'role' = 'admin'

);



\-- Public read access to reputations

CREATE POLICY "Public reputations are viewable by everyone"

ON reputations FOR SELECT

USING (true);



\-- Only protocol can update reputations

CREATE POLICY "Only protocol can update reputations"

ON reputations FOR UPDATE

USING (auth.jwt() ->> 'role' = 'service\_role');



\-- Public read access to non-revoked proofs

CREATE POLICY "Public proofs are viewable"

ON reputation\_proofs FOR SELECT

USING (revoked = false);



\-- Only protocol can insert proofs

CREATE POLICY "Only protocol can insert proofs"

ON reputation\_proofs FOR INSERT

WITH CHECK (auth.jwt() ->> 'role' = 'service\_role');



\-- Admin-only access to verification records

CREATE POLICY "Admin can view verification records"

ON verification\_records FOR SELECT

USING (auth.jwt() ->> 'role' = 'admin');



CREATE POLICY "Admin can insert verification records"

ON verification\_records FOR INSERT

WITH CHECK (auth.jwt() ->> 'role' = 'admin');



\-- Admin-only access to status logs

CREATE POLICY "Admin can view status logs"

ON identity\_status\_log FOR SELECT

USING (auth.jwt() ->> 'role' = 'admin');



CREATE POLICY "Admin can insert status logs"

ON identity\_status\_log FOR INSERT

WITH CHECK (auth.jwt() ->> 'role' = 'admin');



\-- ============================================================================

\-- SAMPLE DATA (Optional - for testing)

\-- ============================================================================



\-- Insert a sample KYC identity

INSERT INTO identities (did, type, client\_id, verification\_status, public\_profile, metadata)

VALUES (

&#x20; 'did:rangkai:' || uuid\_generate\_v4()::text,

&#x20; 'kyc',

&#x20; 'rangkai-client',

&#x20; 'pending',

&#x20; '{

&#x20;   "displayName": "Sample Footwear Manufacturer",

&#x20;   "country": "MY",

&#x20;   "businessType": "manufacturer",

&#x20;   "verified": false

&#x20; }',

&#x20; '{

&#x20;   "kyc": {

&#x20;     "businessName": "Sample Footwear Sdn Bhd",

&#x20;     "registrationNumber": "202401234567",

&#x20;     "country": "MY",

&#x20;     "email": "contact@samplefootwear.com",

&#x20;     "phoneNumber": "+60123456789"

&#x20;   }

&#x20; }'

);



\-- Note: Reputation will be automatically initialized via the protocol service



\-- ============================================================================

\-- CLEANUP (if needed)

\-- ============================================================================



\-- To drop all tables (USE WITH CAUTION):

\-- DROP TABLE IF EXISTS logistics\_performance CASCADE;

\-- DROP TABLE IF EXISTS identity\_status\_log CASCADE;

\-- DROP TABLE IF EXISTS verification\_records CASCADE;

\-- DROP TABLE IF EXISTS reputation\_proofs CASCADE;

\-- DROP TABLE IF EXISTS reputations CASCADE;

\-- DROP TABLE IF EXISTS identities CASCADE;





**SQL 2 : Product Discovery \& Catalog Schema**

\-- ============================================================================

\-- Layer 1: Discovery \& Catalog Database Schema

\-- Supabase PostgreSQL

\-- ============================================================================



\-- ============================================================================

\-- PRODUCTS TABLE

\-- ============================================================================



CREATE TABLE products (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign keys

&#x20; vendor\_did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

&#x20; client\_id TEXT NOT NULL,

&#x20; 

&#x20; -- Category

&#x20; category JSONB NOT NULL,

&#x20; 

&#x20; -- Specifications (stored as JSONB for flexibility)

&#x20; basic JSONB NOT NULL,

&#x20; advanced JSONB NOT NULL DEFAULT '{}',

&#x20; 

&#x20; -- Pricing (supports multi-currency and tiered pricing)

&#x20; pricing JSONB NOT NULL,

&#x20; 

&#x20; -- Logistics

&#x20; logistics JSONB NOT NULL,

&#x20; 

&#x20; -- Status and visibility

&#x20; status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'inactive', 'out\_of\_stock', 'discontinued')),

&#x20; visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private', 'unlisted')),

&#x20; 

&#x20; -- Analytics

&#x20; stats JSONB DEFAULT '{

&#x20;   "views": 0,

&#x20;   "inquiries": 0,

&#x20;   "orders": 0

&#x20; }',

&#x20; 

&#x20; -- Timestamps

&#x20; created\_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

&#x20; updated\_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

&#x20; last\_synced\_at TIMESTAMPTZ

);



\-- Indexes for performance

CREATE INDEX idx\_products\_vendor\_did ON products(vendor\_did);

CREATE INDEX idx\_products\_client\_id ON products(client\_id);

CREATE INDEX idx\_products\_status ON products(status);

CREATE INDEX idx\_products\_visibility ON products(visibility);

CREATE INDEX idx\_products\_created\_at ON products(created\_at DESC);

CREATE INDEX idx\_products\_category\_primary ON products((category->>'primary'));

CREATE INDEX idx\_products\_category\_subcategory ON products((category->>'subcategory'));



\-- Full-text search index on product name and description

CREATE INDEX idx\_products\_name\_search ON products USING GIN (to\_tsvector('english', basic->>'name'));

CREATE INDEX idx\_products\_description\_search ON products USING GIN (to\_tsvector('english', basic->>'description'));



\-- ============================================================================

\-- PRODUCT INDEX TABLE (for federated search)

\-- ============================================================================



CREATE TABLE product\_index (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Product reference

&#x20; product\_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,

&#x20; 

&#x20; -- Vendor and client

&#x20; vendor\_did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

&#x20; client\_id TEXT NOT NULL,

&#x20; 

&#x20; -- Searchable fields (denormalized for fast search)

&#x20; name TEXT NOT NULL,

&#x20; short\_description TEXT,

&#x20; 

&#x20; -- Category

&#x20; category JSONB NOT NULL,

&#x20; 

&#x20; -- Keywords

&#x20; keywords TEXT\[] DEFAULT '{}',

&#x20; 

&#x20; -- Filter fields

&#x20; base\_price JSONB NOT NULL,

&#x20; origin\_country TEXT NOT NULL,

&#x20; sample\_available BOOLEAN DEFAULT FALSE,

&#x20; lead\_time INTEGER NOT NULL,

&#x20; 

&#x20; -- Status

&#x20; status TEXT NOT NULL CHECK (status IN ('draft', 'active', 'inactive', 'out\_of\_stock', 'discontinued')),

&#x20; visibility TEXT NOT NULL CHECK (visibility IN ('public', 'private', 'unlisted')),

&#x20; 

&#x20; -- Timestamps

&#x20; created\_at TIMESTAMPTZ NOT NULL,

&#x20; updated\_at TIMESTAMPTZ NOT NULL,

&#x20; indexed\_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

&#x20; 

&#x20; -- Unique constraint

&#x20; UNIQUE(product\_id)

);



\-- Indexes for federated search

CREATE INDEX idx\_product\_index\_client\_id ON product\_index(client\_id);

CREATE INDEX idx\_product\_index\_vendor\_did ON product\_index(vendor\_did);

CREATE INDEX idx\_product\_index\_status ON product\_index(status);

CREATE INDEX idx\_product\_index\_visibility ON product\_index(visibility);

CREATE INDEX idx\_product\_index\_origin\_country ON product\_index(origin\_country);

CREATE INDEX idx\_product\_index\_sample\_available ON product\_index(sample\_available);

CREATE INDEX idx\_product\_index\_category\_primary ON product\_index((category->>'primary'));

CREATE INDEX idx\_product\_index\_price\_amount ON product\_index(((base\_price->>'amount')::numeric));



\-- Full-text search on name

CREATE INDEX idx\_product\_index\_name\_search ON product\_index USING GIN (to\_tsvector('english', name));



\-- GIN index for keywords array

CREATE INDEX idx\_product\_index\_keywords ON product\_index USING GIN (keywords);



\-- ============================================================================

\-- PRODUCT VIEWS TABLE (analytics)

\-- ============================================================================



CREATE TABLE product\_views (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Product reference

&#x20; product\_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,

&#x20; 

&#x20; -- Viewer info (optional)

&#x20; viewer\_did TEXT,

&#x20; viewer\_ip TEXT,

&#x20; viewer\_country TEXT,

&#x20; 

&#x20; -- Referrer

&#x20; referrer TEXT,

&#x20; 

&#x20; -- Timestamp

&#x20; viewed\_at TIMESTAMPTZ NOT NULL DEFAULT NOW()

);



\-- Indexes

CREATE INDEX idx\_product\_views\_product\_id ON product\_views(product\_id);

CREATE INDEX idx\_product\_views\_viewed\_at ON product\_views(viewed\_at DESC);



\-- ============================================================================

\-- PRODUCT INQUIRIES TABLE

\-- ============================================================================



CREATE TABLE product\_inquiries (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Product and vendor

&#x20; product\_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,

&#x20; vendor\_did TEXT NOT NULL REFERENCES identities(did) ON DELETE CASCADE,

&#x20; 

&#x20; -- Buyer info

&#x20; buyer\_did TEXT REFERENCES identities(did) ON DELETE SET NULL,

&#x20; buyer\_email TEXT,

&#x20; buyer\_name TEXT,

&#x20; 

&#x20; -- Inquiry details

&#x20; message TEXT NOT NULL,

&#x20; quantity INTEGER,

&#x20; 

&#x20; -- Status

&#x20; status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'replied', 'converted', 'closed')),

&#x20; 

&#x20; -- Timestamps

&#x20; created\_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

&#x20; replied\_at TIMESTAMPTZ

);



\-- Indexes

CREATE INDEX idx\_inquiries\_product\_id ON product\_inquiries(product\_id);

CREATE INDEX idx\_inquiries\_vendor\_did ON product\_inquiries(vendor\_did);

CREATE INDEX idx\_inquiries\_buyer\_did ON product\_inquiries(buyer\_did);

CREATE INDEX idx\_inquiries\_status ON product\_inquiries(status);

CREATE INDEX idx\_inquiries\_created\_at ON product\_inquiries(created\_at DESC);



\-- ============================================================================

\-- FUNCTIONS

\-- ============================================================================



\-- Function to increment product stats

CREATE OR REPLACE FUNCTION increment\_product\_stat(

&#x20; p\_product\_id UUID,

&#x20; p\_stat TEXT

)

RETURNS VOID AS $$

BEGIN

&#x20; IF p\_stat = 'views' THEN

&#x20;   UPDATE products

&#x20;   SET stats = jsonb\_set(stats, '{views}', ((stats->>'views')::int + 1)::text::jsonb)

&#x20;   WHERE id = p\_product\_id;

&#x20; ELSIF p\_stat = 'inquiries' THEN

&#x20;   UPDATE products

&#x20;   SET stats = jsonb\_set(stats, '{inquiries}', ((stats->>'inquiries')::int + 1)::text::jsonb)

&#x20;   WHERE id = p\_product\_id;

&#x20; ELSIF p\_stat = 'orders' THEN

&#x20;   UPDATE products

&#x20;   SET stats = jsonb\_set(stats, '{orders}', ((stats->>'orders')::int + 1)::text::jsonb)

&#x20;   WHERE id = p\_product\_id;

&#x20; END IF;

END;

$$ LANGUAGE plpgsql;



\-- Trigger to auto-update updated\_at on products

CREATE TRIGGER update\_products\_updated\_at

BEFORE UPDATE ON products

FOR EACH ROW

EXECUTE FUNCTION update\_updated\_at\_column();



\-- Function to auto-sync product to index on changes

CREATE OR REPLACE FUNCTION sync\_product\_to\_index()

RETURNS TRIGGER AS $$

BEGIN

&#x20; -- Only sync if product is active and public

&#x20; IF NEW.status = 'active' AND NEW.visibility = 'public' THEN

&#x20;   INSERT INTO product\_index (

&#x20;     product\_id,

&#x20;     vendor\_did,

&#x20;     client\_id,

&#x20;     name,

&#x20;     short\_description,

&#x20;     category,

&#x20;     keywords,

&#x20;     base\_price,

&#x20;     origin\_country,

&#x20;     sample\_available,

&#x20;     lead\_time,

&#x20;     status,

&#x20;     visibility,

&#x20;     created\_at,

&#x20;     updated\_at,

&#x20;     indexed\_at

&#x20;   ) VALUES (

&#x20;     NEW.id,

&#x20;     NEW.vendor\_did,

&#x20;     NEW.client\_id,

&#x20;     NEW.basic->>'name',

&#x20;     NEW.basic->>'shortDescription',

&#x20;     NEW.category,

&#x20;     COALESCE(ARRAY(SELECT jsonb\_array\_elements\_text(NEW.advanced->'keywords')), '{}'),

&#x20;     NEW.pricing->'basePrice',

&#x20;     NEW.logistics->>'originCountry',

&#x20;     COALESCE((NEW.pricing->'sample'->>'available')::boolean, FALSE),

&#x20;     (NEW.logistics->>'leadTime')::integer,

&#x20;     NEW.status,

&#x20;     NEW.visibility,

&#x20;     NEW.created\_at,

&#x20;     NEW.updated\_at,

&#x20;     NOW()

&#x20;   )

&#x20;   ON CONFLICT (product\_id) DO UPDATE SET

&#x20;     name = EXCLUDED.name,

&#x20;     short\_description = EXCLUDED.short\_description,

&#x20;     category = EXCLUDED.category,

&#x20;     keywords = EXCLUDED.keywords,

&#x20;     base\_price = EXCLUDED.base\_price,

&#x20;     origin\_country = EXCLUDED.origin\_country,

&#x20;     sample\_available = EXCLUDED.sample\_available,

&#x20;     lead\_time = EXCLUDED.lead\_time,

&#x20;     status = EXCLUDED.status,

&#x20;     visibility = EXCLUDED.visibility,

&#x20;     updated\_at = EXCLUDED.updated\_at,

&#x20;     indexed\_at = NOW();

&#x20; ELSE

&#x20;   -- Remove from index if not active/public

&#x20;   DELETE FROM product\_index WHERE product\_id = NEW.id;

&#x20; END IF;

&#x20; 

&#x20; RETURN NEW;

END;

$$ LANGUAGE plpgsql;



\-- Trigger to auto-sync products

CREATE TRIGGER trigger\_sync\_product\_to\_index

AFTER INSERT OR UPDATE ON products

FOR EACH ROW

EXECUTE FUNCTION sync\_product\_to\_index();



\-- ============================================================================

\-- ROW LEVEL SECURITY (RLS)

\-- ============================================================================



\-- Enable RLS

ALTER TABLE products ENABLE ROW LEVEL SECURITY;

ALTER TABLE product\_index ENABLE ROW LEVEL SECURITY;

ALTER TABLE product\_views ENABLE ROW LEVEL SECURITY;

ALTER TABLE product\_inquiries ENABLE ROW LEVEL SECURITY;



\-- Public read access to active products

CREATE POLICY "Public products viewable by everyone"

ON products FOR SELECT

USING (status = 'active' AND visibility = 'public');



\-- Vendors can view their own products (all statuses)

CREATE POLICY "Vendors can view own products"

ON products FOR SELECT

USING (vendor\_did = auth.uid()::text);



\-- Vendors can insert their own products

CREATE POLICY "Vendors can create products"

ON products FOR INSERT

WITH CHECK (vendor\_did = auth.uid()::text);



\-- Vendors can update their own products

CREATE POLICY "Vendors can update own products"

ON products FOR UPDATE

USING (vendor\_did = auth.uid()::text);



\-- Public read access to product index

CREATE POLICY "Public index viewable by everyone"

ON product\_index FOR SELECT

USING (status = 'active' AND visibility = 'public');



\-- Anyone can record product views

CREATE POLICY "Anyone can record views"

ON product\_views FOR INSERT

WITH CHECK (true);



\-- Anyone can create inquiries

CREATE POLICY "Anyone can create inquiries"

ON product\_inquiries FOR INSERT

WITH CHECK (true);



\-- Vendors can view inquiries for their products

CREATE POLICY "Vendors can view own inquiries"

ON product\_inquiries FOR SELECT

USING (vendor\_did = auth.uid()::text);



\-- ============================================================================

\-- SAMPLE DATA (Optional - for testing)

\-- ============================================================================



\-- Insert a sample product

DO $$

DECLARE

&#x20; v\_vendor\_did TEXT;

BEGIN

&#x20; -- Get a sample vendor DID from identities table

&#x20; SELECT did INTO v\_vendor\_did FROM identities WHERE type = 'kyc' LIMIT 1;

&#x20; 

&#x20; IF v\_vendor\_did IS NOT NULL THEN

&#x20;   INSERT INTO products (

&#x20;     vendor\_did,

&#x20;     client\_id,

&#x20;     category,

&#x20;     basic,

&#x20;     advanced,

&#x20;     pricing,

&#x20;     logistics,

&#x20;     status,

&#x20;     visibility

&#x20;   ) VALUES (

&#x20;     v\_vendor\_did,

&#x20;     'rangkai-client',

&#x20;     '{"primary": "footwear", "subcategory": "leather-shoes", "tags": \["formal", "leather"]}'::jsonb,

&#x20;     '{

&#x20;       "name": "Classic Oxford Leather Shoes",

&#x20;       "description": "Premium full-grain leather Oxford shoes, handcrafted with attention to detail. Perfect for formal occasions.",

&#x20;       "shortDescription": "Premium leather Oxford shoes",

&#x20;       "images": {

&#x20;         "primary": "https://example.com/oxford-main.jpg",

&#x20;         "gallery": \["https://example.com/oxford-1.jpg", "https://example.com/oxford-2.jpg"],

&#x20;         "thumbnail": "https://example.com/oxford-thumb.jpg"

&#x20;       },

&#x20;       "condition": "new"

&#x20;     }'::jsonb,

&#x20;     '{

&#x20;       "attributes": {

&#x20;         "material": "Full Grain Leather",

&#x20;         "sizes": \["39", "40", "41", "42", "43"],

&#x20;         "colors": \["Black", "Brown"],

&#x20;         "sole\_material": "Rubber",

&#x20;         "gender": "Men",

&#x20;         "style": "Formal"

&#x20;       },

&#x20;       "keywords": \["oxford", "leather", "formal", "dress shoes", "handcrafted"]

&#x20;     }'::jsonb,

&#x20;     '{

&#x20;       "basePrice": {"amount": 89.99, "currency": "USD"},

&#x20;       "moq": 10,

&#x20;       "tiers": \[

&#x20;         {"minQuantity": 10, "maxQuantity": 49, "pricePerUnit": 89.99, "currency": "USD"},

&#x20;         {"minQuantity": 50, "maxQuantity": 99, "pricePerUnit": 79.99, "currency": "USD"},

&#x20;         {"minQuantity": 100, "pricePerUnit": 69.99, "currency": "USD"}

&#x20;       ],

&#x20;       "sample": {

&#x20;         "available": true,

&#x20;         "price": {"amount": 95.00, "currency": "USD"},

&#x20;         "leadTime": 7,

&#x20;         "maxQuantity": 2

&#x20;       }

&#x20;     }'::jsonb,

&#x20;     '{

&#x20;       "weight": {"value": 0.8, "unit": "kg"},

&#x20;       "dimensions": {"length": 30, "width": 15, "height": 12, "unit": "cm"},

&#x20;       "originCountry": "MY",

&#x20;       "leadTime": 14,

&#x20;       "shippingMethods": \["air", "sea"]

&#x20;     }'::jsonb,

&#x20;     'active',

&#x20;     'public'

&#x20;   );

&#x20; END IF;

END $$;





**SQL 3: Transaction \& Settlement Schema (Orders, Payments, Escrows)**



\-- ============================================================================

\-- Layer 2: Transaction \& Settlement Database Schema

\-- Supabase PostgreSQL

\-- ============================================================================



\-- ============================================================================

\-- ORDERS TABLE

\-- ============================================================================



CREATE TABLE orders (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; order\_number TEXT UNIQUE NOT NULL,

&#x20; 

&#x20; -- Participants

&#x20; buyer\_did TEXT NOT NULL REFERENCES identities(did) ON DELETE RESTRICT,

&#x20; vendor\_did TEXT NOT NULL REFERENCES identities(did) ON DELETE RESTRICT,

&#x20; client\_id TEXT NOT NULL,

&#x20; 

&#x20; -- Order details

&#x20; type TEXT NOT NULL CHECK (type IN ('sample', 'wholesale', 'custom')),

&#x20; items JSONB NOT NULL,

&#x20; 

&#x20; -- Pricing

&#x20; subtotal JSONB NOT NULL,

&#x20; fees JSONB NOT NULL,

&#x20; total JSONB NOT NULL,

&#x20; 

&#x20; -- Shipping

&#x20; shipping\_address JSONB NOT NULL,

&#x20; shipping\_method TEXT,

&#x20; shipping\_cost JSONB,

&#x20; 

&#x20; -- Payment

&#x20; payment\_method TEXT NOT NULL CHECK (payment\_method IN ('lightning', 'bitcoin\_onchain', 'stripe', 'paypal', 'bank\_transfer', 'other')),

&#x20; payment\_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment\_status IN ('pending', 'processing', 'completed', 'failed', 'refunded', 'partially\_refunded')),

&#x20; escrow\_status TEXT NOT NULL DEFAULT 'none' CHECK (escrow\_status IN ('none', 'held', 'released', 'refunded', 'disputed')),

&#x20; 

&#x20; -- Status

&#x20; status TEXT NOT NULL DEFAULT 'payment\_pending' CHECK (status IN ('draft', 'payment\_pending', 'payment\_failed', 'paid', 'confirmed', 'processing', 'shipped', 'delivered', 'completed', 'cancelled', 'disputed', 'refunded')),

&#x20; 

&#x20; -- Logistics

&#x20; logistics\_provider\_id TEXT,

&#x20; tracking\_number TEXT,

&#x20; estimated\_delivery\_date TIMESTAMPTZ,

&#x20; actual\_delivery\_date TIMESTAMPTZ,

&#x20; 

&#x20; -- Notes

&#x20; buyer\_notes TEXT,

&#x20; vendor\_notes TEXT,

&#x20; internal\_notes TEXT,

&#x20; 

&#x20; -- Timestamps

&#x20; created\_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

&#x20; updated\_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

&#x20; paid\_at TIMESTAMPTZ,

&#x20; shipped\_at TIMESTAMPTZ,

&#x20; delivered\_at TIMESTAMPTZ,

&#x20; completed\_at TIMESTAMPTZ

);



\-- Indexes

CREATE INDEX idx\_orders\_buyer\_did ON orders(buyer\_did);

CREATE INDEX idx\_orders\_vendor\_did ON orders(vendor\_did);

CREATE INDEX idx\_orders\_client\_id ON orders(client\_id);

CREATE INDEX idx\_orders\_status ON orders(status);

CREATE INDEX idx\_orders\_payment\_status ON orders(payment\_status);

CREATE INDEX idx\_orders\_escrow\_status ON orders(escrow\_status);

CREATE INDEX idx\_orders\_created\_at ON orders(created\_at DESC);

CREATE INDEX idx\_orders\_order\_number ON orders(order\_number);



\-- ============================================================================

\-- ORDER STATUS LOG TABLE

\-- ============================================================================



CREATE TABLE order\_status\_log (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign key

&#x20; order\_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,

&#x20; 

&#x20; -- Status change

&#x20; from\_status TEXT NOT NULL,

&#x20; to\_status TEXT NOT NULL,

&#x20; changed\_by TEXT NOT NULL,

&#x20; reason TEXT,

&#x20; 

&#x20; -- Metadata

&#x20; metadata JSONB,

&#x20; 

&#x20; -- Timestamp

&#x20; timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()

);



\-- Indexes

CREATE INDEX idx\_order\_status\_log\_order\_id ON order\_status\_log(order\_id);

CREATE INDEX idx\_order\_status\_log\_timestamp ON order\_status\_log(timestamp DESC);



\-- ============================================================================

\-- PAYMENTS TABLE

\-- ============================================================================



CREATE TABLE payments (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign key

&#x20; order\_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,

&#x20; 

&#x20; -- Amount

&#x20; amount JSONB NOT NULL,

&#x20; 

&#x20; -- Method

&#x20; method TEXT NOT NULL CHECK (method IN ('lightning', 'bitcoin\_onchain', 'stripe', 'paypal', 'bank\_transfer', 'other')),

&#x20; status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'refunded', 'partially\_refunded')),

&#x20; 

&#x20; -- Payment proof

&#x20; payment\_proof JSONB,

&#x20; 

&#x20; -- Metadata

&#x20; metadata JSONB,

&#x20; 

&#x20; -- Timestamps

&#x20; created\_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

&#x20; processed\_at TIMESTAMPTZ

);



\-- Indexes

CREATE INDEX idx\_payments\_order\_id ON payments(order\_id);

CREATE INDEX idx\_payments\_status ON payments(status);

CREATE INDEX idx\_payments\_method ON payments(method);

CREATE INDEX idx\_payments\_created\_at ON payments(created\_at DESC);



\-- ============================================================================

\-- ESCROWS TABLE

\-- ============================================================================



CREATE TABLE escrows (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign key

&#x20; order\_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,

&#x20; 

&#x20; -- Amount held

&#x20; amount JSONB NOT NULL,

&#x20; 

&#x20; -- Status

&#x20; status TEXT NOT NULL DEFAULT 'held' CHECK (status IN ('none', 'held', 'released', 'refunded', 'disputed')),

&#x20; 

&#x20; -- Rules

&#x20; rules JSONB NOT NULL,

&#x20; 

&#x20; -- Timestamps

&#x20; held\_at TIMESTAMPTZ NOT NULL,

&#x20; release\_scheduled\_at TIMESTAMPTZ,

&#x20; released\_at TIMESTAMPTZ,

&#x20; refunded\_at TIMESTAMPTZ,

&#x20; 

&#x20; -- Dispute

&#x20; dispute\_id TEXT

);



\-- Indexes

CREATE INDEX idx\_escrows\_order\_id ON escrows(order\_id);

CREATE INDEX idx\_escrows\_status ON escrows(status);

CREATE INDEX idx\_escrows\_release\_scheduled ON escrows(release\_scheduled\_at);



\-- ============================================================================

\-- ESCROW LOG TABLE

\-- ============================================================================



CREATE TABLE escrow\_log (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign key

&#x20; escrow\_id UUID NOT NULL REFERENCES escrows(id) ON DELETE CASCADE,

&#x20; 

&#x20; -- Action

&#x20; action TEXT NOT NULL,

&#x20; reason TEXT NOT NULL,

&#x20; 

&#x20; -- Timestamp

&#x20; timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()

);



\-- Indexes

CREATE INDEX idx\_escrow\_log\_escrow\_id ON escrow\_log(escrow\_id);

CREATE INDEX idx\_escrow\_log\_timestamp ON escrow\_log(timestamp DESC);



\-- ============================================================================

\-- REFUNDS TABLE

\-- ============================================================================



CREATE TABLE refunds (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign keys

&#x20; order\_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,

&#x20; payment\_id UUID REFERENCES payments(id) ON DELETE SET NULL,

&#x20; 

&#x20; -- Amounts

&#x20; original\_amount JSONB NOT NULL,

&#x20; refund\_amount JSONB NOT NULL,

&#x20; 

&#x20; -- Reason

&#x20; reason TEXT NOT NULL CHECK (reason IN ('buyer\_cancelled', 'vendor\_cancelled', 'out\_of\_stock', 'quality\_issue', 'delivery\_failed', 'dispute\_resolved', 'other')),

&#x20; notes TEXT,

&#x20; 

&#x20; -- Status

&#x20; status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),

&#x20; 

&#x20; -- Initiated by

&#x20; initiated\_by TEXT NOT NULL,

&#x20; 

&#x20; -- Timestamps

&#x20; requested\_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

&#x20; processed\_at TIMESTAMPTZ,

&#x20; completed\_at TIMESTAMPTZ

);



\-- Indexes

CREATE INDEX idx\_refunds\_order\_id ON refunds(order\_id);

CREATE INDEX idx\_refunds\_payment\_id ON refunds(payment\_id);

CREATE INDEX idx\_refunds\_status ON refunds(status);

CREATE INDEX idx\_refunds\_requested\_at ON refunds(requested\_at DESC);



\-- ============================================================================

\-- FEE DISTRIBUTIONS TABLE

\-- ============================================================================



CREATE TABLE fee\_distributions (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign key

&#x20; order\_id UUID NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,

&#x20; 

&#x20; -- Amounts

&#x20; total\_amount JSONB NOT NULL,

&#x20; protocol\_amount JSONB NOT NULL,

&#x20; client\_amount JSONB NOT NULL,

&#x20; vendor\_amount JSONB NOT NULL,

&#x20; 

&#x20; -- Status

&#x20; distributed BOOLEAN NOT NULL DEFAULT FALSE,

&#x20; distributed\_at TIMESTAMPTZ,

&#x20; 

&#x20; -- Payment records (references to actual transfers)

&#x20; vendor\_payment\_id TEXT,

&#x20; protocol\_payment\_id TEXT,

&#x20; client\_payment\_id TEXT

);



\-- Indexes

CREATE INDEX idx\_fee\_distributions\_order\_id ON fee\_distributions(order\_id);

CREATE INDEX idx\_fee\_distributions\_distributed ON fee\_distributions(distributed);



\-- ============================================================================

\-- MILESTONES TABLE (for large orders)

\-- ============================================================================



CREATE TABLE milestones (

&#x20; -- Primary key

&#x20; id UUID PRIMARY KEY DEFAULT uuid\_generate\_v4(),

&#x20; 

&#x20; -- Foreign key

&#x20; order\_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,

&#x20; 

&#x20; -- Milestone details

&#x20; name TEXT NOT NULL,

&#x20; description TEXT,

&#x20; sequence INTEGER NOT NULL,

&#x20; 

&#x20; -- Amount

&#x20; percentage DECIMAL(5,2) NOT NULL CHECK (percentage > 0 AND percentage <= 100),

&#x20; amount JSONB NOT NULL,

&#x20; 

&#x20; -- Status

&#x20; status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'due', 'paid', 'released', 'skipped')),

&#x20; 

&#x20; -- Conditions

&#x20; due\_date TIMESTAMPTZ,

&#x20; required\_proof TEXT,

&#x20; 

&#x20; -- Timestamps

&#x20; paid\_at TIMESTAMPTZ,

&#x20; released\_at TIMESTAMPTZ

);



\-- Indexes

CREATE INDEX idx\_milestones\_order\_id ON milestones(order\_id);

CREATE INDEX idx\_milestones\_status ON milestones(status);

CREATE INDEX idx\_milestones\_sequence ON milestones(order\_id, sequence);



\-- ============================================================================

\-- FUNCTIONS

\-- ============================================================================



\-- Trigger to auto-update updated\_at on orders

CREATE TRIGGER update\_orders\_updated\_at

BEFORE UPDATE ON orders

FOR EACH ROW

EXECUTE FUNCTION update\_updated\_at\_column();



\-- ============================================================================

\-- ROW LEVEL SECURITY (RLS)

\-- ============================================================================



\-- Enable RLS

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

ALTER TABLE order\_status\_log ENABLE ROW LEVEL SECURITY;

ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

ALTER TABLE escrows ENABLE ROW LEVEL SECURITY;

ALTER TABLE escrow\_log ENABLE ROW LEVEL SECURITY;

ALTER TABLE refunds ENABLE ROW LEVEL SECURITY;

ALTER TABLE fee\_distributions ENABLE ROW LEVEL SECURITY;

ALTER TABLE milestones ENABLE ROW LEVEL SECURITY;



\-- Orders: Buyers and vendors can view their own orders

CREATE POLICY "Users can view own orders"

ON orders FOR SELECT

USING (

&#x20; buyer\_did = auth.uid()::text OR 

&#x20; vendor\_did = auth.uid()::text

);



\-- Buyers can create orders

CREATE POLICY "Buyers can create orders"

ON orders FOR INSERT

WITH CHECK (buyer\_did = auth.uid()::text);



\-- Buyers and vendors can update their orders (status changes)

CREATE POLICY "Participants can update orders"

ON orders FOR UPDATE

USING (

&#x20; buyer\_did = auth.uid()::text OR 

&#x20; vendor\_did = auth.uid()::text

);



\-- Order status log: Visible to order participants

CREATE POLICY "Participants can view order history"

ON order\_status\_log FOR SELECT

USING (

&#x20; EXISTS (

&#x20;   SELECT 1 FROM orders 

&#x20;   WHERE orders.id = order\_status\_log.order\_id 

&#x20;   AND (orders.buyer\_did = auth.uid()::text OR orders.vendor\_did = auth.uid()::text)

&#x20; )

);



\-- Payments: Visible to order participants

CREATE POLICY "Participants can view payments"

ON payments FOR SELECT

USING (

&#x20; EXISTS (

&#x20;   SELECT 1 FROM orders 

&#x20;   WHERE orders.id = payments.order\_id 

&#x20;   AND (orders.buyer\_did = auth.uid()::text OR orders.vendor\_did = auth.uid()::text)

&#x20; )

);



\-- Escrows: Visible to order participants

CREATE POLICY "Participants can view escrows"

ON escrows FOR SELECT

USING (

&#x20; EXISTS (

&#x20;   SELECT 1 FROM orders 

&#x20;   WHERE orders.id = escrows.order\_id 

&#x20;   AND (orders.buyer\_did = auth.uid()::text OR orders.vendor\_did = auth.uid()::text)

&#x20; )

);



\-- Refunds: Visible to order participants

CREATE POLICY "Participants can view refunds"

ON refunds FOR SELECT

USING (

&#x20; EXISTS (

&#x20;   SELECT 1 FROM orders 

&#x20;   WHERE orders.id = refunds.order\_id 

&#x20;   AND (orders.buyer\_did = auth.uid()::text OR orders.vendor\_did = auth.uid()::text)

&#x20; )

);



\-- Fee distributions: Protocol admin only

CREATE POLICY "Admin can view fee distributions"

ON fee\_distributions FOR SELECT

USING (auth.jwt() ->> 'role' = 'admin');



\-- ============================================================================

\-- SAMPLE DATA (Optional - for testing)

\-- ============================================================================



\-- Sample data will be created by test script





**SQL 4 : Logistics Coordination Layer**

\-- Drop old tables

DROP TABLE IF EXISTS tracking\_events CASCADE;

DROP TABLE IF EXISTS shipments CASCADE;

DROP TABLE IF EXISTS shipping\_quotes CASCADE;

DROP TABLE IF EXISTS logistics\_providers CASCADE;



\-- Layer 3: Logistics Coordination

\-- Migration: 004\_layer3\_logistics.sql

\-- Path: supabase/migrations/004\_layer3\_logistics.sql



\-- ============================================================================

\-- LOGISTICS PROVIDERS

\-- Companies that offer shipping services (must be KYC-verified)

\-- ============================================================================

CREATE TABLE logistics\_providers (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; business\_name TEXT NOT NULL,

&#x20; identity\_did TEXT NOT NULL, -- DID instead of UUID reference

&#x20; service\_regions TEXT\[] NOT NULL, -- ISO country codes: \['MY', 'SG', 'ID']

&#x20; shipping\_methods TEXT\[] NOT NULL, -- \['standard', 'express', 'freight']

&#x20; insurance\_available BOOLEAN DEFAULT false,

&#x20; average\_rating DECIMAL(3,2), -- 0.00 to 5.00

&#x20; total\_deliveries INTEGER DEFAULT 0,

&#x20; created\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; 

&#x20; CONSTRAINT valid\_rating CHECK (average\_rating IS NULL OR (average\_rating >= 0 AND average\_rating <= 5))

);



CREATE INDEX idx\_providers\_identity ON logistics\_providers(identity\_did);

CREATE INDEX idx\_providers\_regions ON logistics\_providers USING GIN(service\_regions);



\-- ============================================================================

\-- SHIPPING QUOTES

\-- Providers submit competitive bids for shipping an order

\-- ============================================================================

CREATE TABLE shipping\_quotes (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; order\_id UUID REFERENCES orders(id) ON DELETE CASCADE,

&#x20; provider\_id UUID REFERENCES logistics\_providers(id) ON DELETE RESTRICT,

&#x20; 

&#x20; -- Shipping details

&#x20; method TEXT NOT NULL, -- 'standard', 'express', 'freight'

&#x20; estimated\_days INTEGER NOT NULL,

&#x20; insurance\_included BOOLEAN DEFAULT false,

&#x20; 

&#x20; -- Pricing (provider chooses bitcoin or fiat)

&#x20; price\_sats INTEGER,

&#x20; price\_fiat DECIMAL(10,2),

&#x20; currency TEXT DEFAULT 'USD',

&#x20; 

&#x20; -- Quote lifecycle

&#x20; status TEXT DEFAULT 'pending', -- pending, accepted, rejected, expired

&#x20; valid\_until TIMESTAMPTZ NOT NULL,

&#x20; created\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; 

&#x20; CONSTRAINT valid\_method CHECK (method IN ('standard', 'express', 'freight')),

&#x20; CONSTRAINT valid\_status CHECK (status IN ('pending', 'accepted', 'rejected', 'expired')),

&#x20; CONSTRAINT valid\_price CHECK (price\_sats IS NOT NULL OR price\_fiat IS NOT NULL),

&#x20; CONSTRAINT positive\_days CHECK (estimated\_days > 0)

);



CREATE INDEX idx\_quotes\_order ON shipping\_quotes(order\_id);

CREATE INDEX idx\_quotes\_provider ON shipping\_quotes(provider\_id);

CREATE INDEX idx\_quotes\_status ON shipping\_quotes(status);



\-- ============================================================================

\-- SHIPMENTS

\-- Tracking information for active shipments

\-- ============================================================================

CREATE TABLE shipments (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; order\_id UUID REFERENCES orders(id) ON DELETE CASCADE UNIQUE,

&#x20; quote\_id UUID REFERENCES shipping\_quotes(id) ON DELETE RESTRICT,

&#x20; provider\_id UUID REFERENCES logistics\_providers(id) ON DELETE RESTRICT,

&#x20; 

&#x20; -- Tracking info

&#x20; tracking\_number TEXT UNIQUE NOT NULL,

&#x20; status TEXT DEFAULT 'pending\_pickup',

&#x20; current\_location TEXT,

&#x20; estimated\_delivery TIMESTAMPTZ,

&#x20; 

&#x20; -- Proof of delivery (cryptographic hash of photo/signature)

&#x20; proof\_of\_delivery\_hash TEXT,

&#x20; 

&#x20; created\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; updated\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; 

&#x20; CONSTRAINT valid\_shipment\_status CHECK (status IN (

&#x20;   'pending\_pickup',

&#x20;   'picked\_up',

&#x20;   'in\_transit',

&#x20;   'out\_for\_delivery',

&#x20;   'delivered',

&#x20;   'failed\_delivery',

&#x20;   'returning',

&#x20;   'returned',

&#x20;   'lost',

&#x20;   'cancelled'

&#x20; ))

);



CREATE INDEX idx\_shipments\_order ON shipments(order\_id);

CREATE INDEX idx\_shipments\_tracking ON shipments(tracking\_number);

CREATE INDEX idx\_shipments\_provider ON shipments(provider\_id);

CREATE INDEX idx\_shipments\_status ON shipments(status);



\-- ============================================================================

\-- TRACKING EVENTS

\-- Audit trail of all shipment status changes

\-- ============================================================================

CREATE TABLE tracking\_events (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; shipment\_id UUID REFERENCES shipments(id) ON DELETE CASCADE,

&#x20; status TEXT NOT NULL,

&#x20; location TEXT,

&#x20; notes TEXT,

&#x20; timestamp TIMESTAMPTZ DEFAULT NOW(),

&#x20; 

&#x20; CONSTRAINT valid\_event\_status CHECK (status IN (

&#x20;   'pending\_pickup',

&#x20;   'picked\_up',

&#x20;   'in\_transit',

&#x20;   'out\_for\_delivery',

&#x20;   'delivered',

&#x20;   'failed\_delivery',

&#x20;   'returning',

&#x20;   'returned',

&#x20;   'lost',

&#x20;   'cancelled'

&#x20; ))

);



CREATE INDEX idx\_events\_shipment ON tracking\_events(shipment\_id);

CREATE INDEX idx\_events\_timestamp ON tracking\_events(timestamp);



\-- ============================================================================

\-- COMMENTS

\-- ============================================================================

COMMENT ON TABLE logistics\_providers IS 'KYC-verified shipping companies offering logistics services';

COMMENT ON TABLE shipping\_quotes IS 'Competitive bids from providers for shipping orders';

COMMENT ON TABLE shipments IS 'Active shipments with real-time tracking';

COMMENT ON TABLE tracking\_events IS 'Audit trail of all shipment status changes';



COMMENT ON COLUMN shipments.proof\_of\_delivery\_hash IS 'SHA-256 hash of delivery confirmation (photo/signature)';

COMMENT ON COLUMN shipping\_quotes.valid\_until IS 'Quote expires after this timestamp';

COMMENT ON COLUMN logistics\_providers.average\_rating IS 'Rolling average of delivery ratings (0-5 scale)';



**SQL 5 : Governance Multisig Schema**



\-- Layer 6: Governance \& Multisig

\-- Migration: 005\_layer6\_governance.sql

\-- Path: supabase/migrations/005\_layer6\_governance.sql



\-- ============================================================================

\-- GOVERNANCE SIGNERS

\-- Core team members who can approve proposals (2-of-3 multisig)

\-- ============================================================================

CREATE TABLE governance\_signers (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; signer\_id TEXT UNIQUE NOT NULL, -- e.g., 'founder', 'tech\_lead', 'treasury\_manager'

&#x20; identity\_did TEXT, -- Optional: Link to protocol identity

&#x20; public\_key TEXT, -- For signature verification (optional in MVP)

&#x20; role TEXT NOT NULL, -- 'founder', 'technical', 'treasury'

&#x20; active BOOLEAN DEFAULT true,

&#x20; added\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; removed\_at TIMESTAMPTZ,

&#x20; 

&#x20; CONSTRAINT valid\_role CHECK (role IN ('founder', 'technical', 'treasury', 'other'))

);



CREATE INDEX idx\_signers\_active ON governance\_signers(active);



\-- ============================================================================

\-- GOVERNANCE PROPOSALS

\-- Protocol-level proposals requiring multisig approval

\-- ============================================================================

CREATE TABLE governance\_proposals (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; proposal\_number TEXT UNIQUE NOT NULL, -- Human-readable: 'GOV-001'

&#x20; 

&#x20; -- Proposal details

&#x20; action TEXT NOT NULL, -- 'update\_protocol\_fee', 'treasury\_withdrawal', etc.

&#x20; params JSONB NOT NULL, -- Action-specific parameters

&#x20; rationale TEXT NOT NULL, -- Why this change is needed

&#x20; 

&#x20; -- Proposer

&#x20; proposed\_by TEXT NOT NULL, -- Signer ID who created proposal

&#x20; 

&#x20; -- Status

&#x20; status TEXT DEFAULT 'draft',

&#x20; 

&#x20; -- Voting

&#x20; required\_approvals INTEGER DEFAULT 2, -- Quorum threshold

&#x20; current\_approvals INTEGER DEFAULT 0,

&#x20; 

&#x20; -- Timing

&#x20; voting\_starts\_at TIMESTAMPTZ,

&#x20; voting\_ends\_at TIMESTAMPTZ,

&#x20; executed\_at TIMESTAMPTZ,

&#x20; 

&#x20; -- Metadata

&#x20; created\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; updated\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; 

&#x20; CONSTRAINT valid\_status CHECK (status IN ('draft', 'active', 'approved', 'executed', 'rejected', 'expired')),

&#x20; CONSTRAINT valid\_action CHECK (action IN (

&#x20;   'update\_protocol\_fee',

&#x20;   'update\_client\_fee',

&#x20;   'treasury\_withdrawal',

&#x20;   'emergency\_pause',

&#x20;   'emergency\_unpause',

&#x20;   'add\_signer',

&#x20;   'remove\_signer',

&#x20;   'update\_escrow\_duration',

&#x20;   'update\_dispute\_window',

&#x20;   'schema\_migration'

&#x20; ))

);



CREATE INDEX idx\_proposals\_status ON governance\_proposals(status);

CREATE INDEX idx\_proposals\_action ON governance\_proposals(action);



\-- ============================================================================

\-- GOVERNANCE APPROVALS

\-- Individual signer votes on proposals

\-- ============================================================================

CREATE TABLE governance\_approvals (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; proposal\_id UUID REFERENCES governance\_proposals(id) ON DELETE CASCADE,

&#x20; signer\_id TEXT NOT NULL,

&#x20; 

&#x20; -- Approval

&#x20; approved BOOLEAN NOT NULL, -- true = approve, false = reject

&#x20; signature TEXT, -- Optional: cryptographic signature (PGP, BTC-style)

&#x20; 

&#x20; -- Metadata

&#x20; comment TEXT, -- Optional signer comment

&#x20; approved\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; 

&#x20; -- Prevent double-voting

&#x20; UNIQUE(proposal\_id, signer\_id)

);



CREATE INDEX idx\_approvals\_proposal ON governance\_approvals(proposal\_id);

CREATE INDEX idx\_approvals\_signer ON governance\_approvals(signer\_id);



\-- ============================================================================

\-- GOVERNANCE ACTIONS

\-- Execution log (immutable audit trail)

\-- ============================================================================

CREATE TABLE governance\_actions (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; proposal\_id UUID REFERENCES governance\_proposals(id) ON DELETE RESTRICT,

&#x20; 

&#x20; -- Action details

&#x20; action TEXT NOT NULL,

&#x20; params JSONB NOT NULL,

&#x20; 

&#x20; -- Execution

&#x20; executed\_by TEXT, -- System or signer ID who triggered execution

&#x20; status TEXT DEFAULT 'pending',

&#x20; 

&#x20; -- Result

&#x20; result JSONB, -- Execution result or error

&#x20; error TEXT, -- Error message if failed

&#x20; 

&#x20; -- Audit

&#x20; executed\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; 

&#x20; CONSTRAINT valid\_action\_status CHECK (status IN ('pending', 'success', 'failed'))

);



CREATE INDEX idx\_actions\_proposal ON governance\_actions(proposal\_id);

CREATE INDEX idx\_actions\_status ON governance\_actions(status);



\-- ============================================================================

\-- PROTOCOL PARAMETERS

\-- Current protocol-wide settings controlled by governance

\-- ============================================================================

CREATE TABLE protocol\_parameters (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; parameter\_name TEXT UNIQUE NOT NULL,

&#x20; parameter\_value JSONB NOT NULL,

&#x20; 

&#x20; -- Governance

&#x20; last\_updated\_by TEXT, -- Proposal ID that changed this

&#x20; last\_updated\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; 

&#x20; -- History

&#x20; previous\_value JSONB,

&#x20; change\_reason TEXT

);



\-- Insert default parameters

INSERT INTO protocol\_parameters (parameter\_name, parameter\_value, change\_reason) VALUES

&#x20; ('protocol\_fee\_percentage', '3', 'Initial protocol fee'),

&#x20; ('default\_client\_fee\_percentage', '0', 'Default client fee (can be 0-5%)'),

&#x20; ('escrow\_hold\_duration\_days', '7', 'Days to hold funds in escrow after delivery'),

&#x20; ('dispute\_window\_days', '7', 'Days buyer can dispute after delivery'),

&#x20; ('emergency\_pause\_enabled', 'false', 'Circuit breaker status'),

&#x20; ('max\_order\_value\_usd', '100000', 'Maximum single order value without manual review'),

&#x20; ('min\_provider\_rating', '3.0', 'Minimum rating for logistics providers');



CREATE INDEX idx\_parameters\_name ON protocol\_parameters(parameter\_name);



\-- ============================================================================

\-- TREASURY RECORDS

\-- Track protocol treasury movements approved by governance

\-- ============================================================================

CREATE TABLE treasury\_movements (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; proposal\_id UUID REFERENCES governance\_proposals(id),

&#x20; 

&#x20; -- Transaction

&#x20; movement\_type TEXT NOT NULL, -- 'withdrawal', 'deposit', 'grant'

&#x20; amount DECIMAL(20, 8) NOT NULL,

&#x20; currency TEXT DEFAULT 'BTC',

&#x20; 

&#x20; -- Details

&#x20; recipient TEXT, -- DID or wallet address

&#x20; purpose TEXT NOT NULL,

&#x20; 

&#x20; -- Status

&#x20; status TEXT DEFAULT 'pending',

&#x20; 

&#x20; -- Transaction proof

&#x20; txid TEXT, -- Bitcoin transaction ID (if on-chain)

&#x20; 

&#x20; -- Timestamps

&#x20; approved\_at TIMESTAMPTZ,

&#x20; executed\_at TIMESTAMPTZ,

&#x20; created\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; 

&#x20; CONSTRAINT valid\_movement\_type CHECK (movement\_type IN ('withdrawal', 'deposit', 'grant', 'fee\_collection')),

&#x20; CONSTRAINT valid\_movement\_status CHECK (status IN ('pending', 'approved', 'executed', 'failed', 'cancelled'))

);



CREATE INDEX idx\_treasury\_proposal ON treasury\_movements(proposal\_id);

CREATE INDEX idx\_treasury\_status ON treasury\_movements(status);



\-- ============================================================================

\-- COMMENTS

\-- ============================================================================

COMMENT ON TABLE governance\_signers IS 'Core team members authorized to approve governance proposals (2-of-3 multisig)';

COMMENT ON TABLE governance\_proposals IS 'Protocol-level change proposals requiring multisig approval';

COMMENT ON TABLE governance\_approvals IS 'Individual signer votes on proposals (prevents double-voting)';

COMMENT ON TABLE governance\_actions IS 'Immutable audit log of executed governance actions';

COMMENT ON TABLE protocol\_parameters IS 'Live protocol configuration controlled by governance';

COMMENT ON TABLE treasury\_movements IS 'Approved protocol treasury transactions';



COMMENT ON COLUMN governance\_proposals.params IS 'JSON payload with action-specific parameters';

COMMENT ON COLUMN governance\_approvals.signature IS 'Optional cryptographic signature for verification';

COMMENT ON COLUMN protocol\_parameters.previous\_value IS 'Value before last governance change (audit trail)';



**SQL 6 - Trust \& Compliance Layer — Disputes, Ratings \& Sanctions**



\-- Layer 4: Trust \& Compliance

\-- Migration: 006\_layer4\_trust.sql

\-- Path: supabase/migrations/006\_layer4\_trust.sql



\-- ============================================================================

\-- DISPUTES

\-- Buyer-vendor disputes with evidence and automated resolution

\-- ============================================================================

CREATE TABLE disputes (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; dispute\_number TEXT UNIQUE NOT NULL, -- 'DIS-001'

&#x20; order\_id UUID REFERENCES orders(id) ON DELETE RESTRICT,

&#x20; 

&#x20; -- Parties

&#x20; buyer\_did TEXT NOT NULL,

&#x20; vendor\_did TEXT NOT NULL,

&#x20; 

&#x20; -- Dispute details

&#x20; dispute\_type TEXT NOT NULL,

&#x20; description TEXT NOT NULL,

&#x20; 

&#x20; -- Evidence

&#x20; evidence JSONB, -- Photos, videos, tracking, messages

&#x20; vendor\_response JSONB, -- Counter-evidence from vendor

&#x20; 

&#x20; -- Status

&#x20; status TEXT DEFAULT 'open',

&#x20; resolution TEXT, -- 'full\_refund', 'partial\_refund', 'no\_refund', 'vendor\_wins'

&#x20; resolution\_reason TEXT,

&#x20; 

&#x20; -- Arbitration

&#x20; requires\_arbitration BOOLEAN DEFAULT false,

&#x20; arbitrator\_id TEXT,

&#x20; arbitrator\_decision JSONB,

&#x20; 

&#x20; -- Timestamps

&#x20; opened\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; vendor\_response\_due\_at TIMESTAMPTZ,

&#x20; resolved\_at TIMESTAMPTZ,

&#x20; 

&#x20; CONSTRAINT valid\_dispute\_type CHECK (dispute\_type IN (

&#x20;   'quality', 'non\_receipt', 'logistics', 'change\_of\_mind', 'other'

&#x20; )),

&#x20; CONSTRAINT valid\_status CHECK (status IN (

&#x20;   'open', 'awaiting\_vendor', 'awaiting\_evidence', 'under\_review', 

&#x20;   'arbitration', 'resolved', 'closed'

&#x20; )),

&#x20; CONSTRAINT valid\_resolution CHECK (resolution IS NULL OR resolution IN (

&#x20;   'full\_refund', 'partial\_refund', 'no\_refund', 'vendor\_wins'

&#x20; ))

);



CREATE INDEX idx\_disputes\_order ON disputes(order\_id);

CREATE INDEX idx\_disputes\_buyer ON disputes(buyer\_did);

CREATE INDEX idx\_disputes\_vendor ON disputes(vendor\_did);

CREATE INDEX idx\_disputes\_status ON disputes(status);



\-- ============================================================================

\-- RATINGS

\-- Buyer and vendor ratings after transaction completion

\-- ============================================================================

CREATE TABLE ratings (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; order\_id UUID REFERENCES orders(id) ON DELETE RESTRICT UNIQUE,

&#x20; 

&#x20; -- Raters

&#x20; buyer\_did TEXT NOT NULL,

&#x20; vendor\_did TEXT NOT NULL,

&#x20; 

&#x20; -- Buyer rates vendor

&#x20; buyer\_rating INTEGER, -- 1-5 stars

&#x20; buyer\_comment TEXT,

&#x20; buyer\_categories JSONB, -- {quality: 5, delivery: 4, communication: 5}

&#x20; buyer\_submitted\_at TIMESTAMPTZ,

&#x20; 

&#x20; -- Vendor rates buyer

&#x20; vendor\_rating INTEGER, -- 1-5 stars

&#x20; vendor\_comment TEXT,

&#x20; vendor\_categories JSONB, -- {payment: 5, communication: 4}

&#x20; vendor\_submitted\_at TIMESTAMPTZ,

&#x20; 

&#x20; -- Visibility

&#x20; revealed\_at TIMESTAMPTZ, -- When both submitted or 7 days passed

&#x20; 

&#x20; -- Metadata

&#x20; transaction\_value\_sats INTEGER, -- For weighting

&#x20; created\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; 

&#x20; CONSTRAINT valid\_buyer\_rating CHECK (buyer\_rating IS NULL OR (buyer\_rating >= 1 AND buyer\_rating <= 5)),

&#x20; CONSTRAINT valid\_vendor\_rating CHECK (vendor\_rating IS NULL OR (vendor\_rating >= 1 AND vendor\_rating <= 5))

);



CREATE INDEX idx\_ratings\_order ON ratings(order\_id);

CREATE INDEX idx\_ratings\_buyer ON ratings(buyer\_did);

CREATE INDEX idx\_ratings\_vendor ON ratings(vendor\_did);

CREATE INDEX idx\_ratings\_revealed ON ratings(revealed\_at);



\-- ============================================================================

\-- SANCTIONS LIST

\-- Sanctioned entities (OFAC, UN, EU, etc.)

\-- ============================================================================

CREATE TABLE sanctions\_list (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; 

&#x20; -- Entity details

&#x20; entity\_name TEXT NOT NULL,

&#x20; entity\_type TEXT, -- 'individual', 'organization', 'vessel'

&#x20; aliases TEXT\[], -- Alternative names

&#x20; 

&#x20; -- Identifiers

&#x20; passport\_numbers TEXT\[],

&#x20; national\_ids TEXT\[],

&#x20; addresses TEXT\[],

&#x20; birth\_date DATE,

&#x20; 

&#x20; -- Sanction details

&#x20; list\_source TEXT NOT NULL, -- 'OFAC', 'UN', 'EU', etc.

&#x20; program TEXT, -- Sanction program name

&#x20; added\_date DATE NOT NULL,

&#x20; 

&#x20; -- Status

&#x20; active BOOLEAN DEFAULT true,

&#x20; removed\_date DATE,

&#x20; 

&#x20; -- Metadata

&#x20; notes TEXT,

&#x20; last\_updated TIMESTAMPTZ DEFAULT NOW()

);



CREATE INDEX idx\_sanctions\_name ON sanctions\_list(entity\_name);

CREATE INDEX idx\_sanctions\_active ON sanctions\_list(active);

CREATE INDEX idx\_sanctions\_source ON sanctions\_list(list\_source);



\-- ============================================================================

\-- SANCTIONS CHECKS

\-- Log of all sanctions screening checks

\-- ============================================================================

CREATE TABLE sanctions\_checks (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; 

&#x20; -- Check details

&#x20; identity\_did TEXT NOT NULL,

&#x20; check\_type TEXT NOT NULL, -- 'kyc\_onboarding', 'manual\_review'

&#x20; 

&#x20; -- Result

&#x20; match\_found BOOLEAN NOT NULL,

&#x20; matched\_entity\_id UUID REFERENCES sanctions\_list(id),

&#x20; confidence\_score DECIMAL(3,2), -- 0.00 to 1.00

&#x20; 

&#x20; -- Action taken

&#x20; action TEXT, -- 'blocked', 'flagged', 'passed'

&#x20; reviewer\_id TEXT, -- Who reviewed if manual

&#x20; 

&#x20; -- Timestamps

&#x20; checked\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; reviewed\_at TIMESTAMPTZ,

&#x20; 

&#x20; CONSTRAINT valid\_check\_type CHECK (check\_type IN ('kyc\_onboarding', 'manual\_review', 'periodic')),

&#x20; CONSTRAINT valid\_action CHECK (action IN ('blocked', 'flagged', 'passed', 'pending'))

);



CREATE INDEX idx\_sanctions\_checks\_identity ON sanctions\_checks(identity\_did);

CREATE INDEX idx\_sanctions\_checks\_match ON sanctions\_checks(match\_found);

CREATE INDEX idx\_sanctions\_checks\_action ON sanctions\_checks(action);



\-- ============================================================================

\-- TAX RATES

\-- Optional tax information by jurisdiction

\-- ============================================================================

CREATE TABLE tax\_rates (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; 

&#x20; -- Jurisdiction

&#x20; country\_code TEXT NOT NULL, -- ISO 2-letter

&#x20; region TEXT, -- State/province if applicable

&#x20; 

&#x20; -- Tax details

&#x20; tax\_type TEXT NOT NULL, -- 'VAT', 'GST', 'sales\_tax', etc.

&#x20; rate DECIMAL(5,2) NOT NULL, -- e.g., 6.00 for 6%

&#x20; 

&#x20; -- Applicability

&#x20; product\_categories TEXT\[], -- Which categories this applies to

&#x20; threshold\_amount DECIMAL(10,2), -- Minimum transaction amount

&#x20; 

&#x20; -- Status

&#x20; effective\_from DATE NOT NULL,

&#x20; effective\_until DATE,

&#x20; active BOOLEAN DEFAULT true,

&#x20; 

&#x20; -- Metadata

&#x20; description TEXT,

&#x20; source\_url TEXT, -- Link to official tax authority

&#x20; last\_updated TIMESTAMPTZ DEFAULT NOW(),

&#x20; updated\_by TEXT -- Governance proposal ID

);



CREATE INDEX idx\_tax\_rates\_country ON tax\_rates(country\_code);

CREATE INDEX idx\_tax\_rates\_active ON tax\_rates(active);



\-- ============================================================================

\-- ARBITRATORS

\-- Registered arbitrators for dispute escalation

\-- ============================================================================

CREATE TABLE arbitrators (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; 

&#x20; -- Identity

&#x20; identity\_did TEXT NOT NULL UNIQUE,

&#x20; arbitrator\_id TEXT UNIQUE NOT NULL, -- Human-readable ID

&#x20; 

&#x20; -- Qualifications

&#x20; public\_key TEXT,

&#x20; reputation\_score DECIMAL(3,2),

&#x20; total\_cases\_handled INTEGER DEFAULT 0,

&#x20; successful\_resolutions INTEGER DEFAULT 0,

&#x20; 

&#x20; -- Availability

&#x20; active BOOLEAN DEFAULT true,

&#x20; languages TEXT\[], -- Supported languages

&#x20; specializations TEXT\[], -- 'electronics', 'textiles', etc.

&#x20; 

&#x20; -- Verification

&#x20; kyc\_verified BOOLEAN DEFAULT false,

&#x20; verified\_at TIMESTAMPTZ,

&#x20; 

&#x20; -- Timestamps

&#x20; registered\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; last\_active\_at TIMESTAMPTZ,

&#x20; 

&#x20; CONSTRAINT valid\_reputation CHECK (reputation\_score IS NULL OR (reputation\_score >= 0 AND reputation\_score <= 5))

);



CREATE INDEX idx\_arbitrators\_active ON arbitrators(active);

CREATE INDEX idx\_arbitrators\_reputation ON arbitrators(reputation\_score);



\-- ============================================================================

\-- DISPUTE EVENTS

\-- Audit trail of all dispute actions

\-- ============================================================================

CREATE TABLE dispute\_events (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; dispute\_id UUID REFERENCES disputes(id) ON DELETE CASCADE,

&#x20; 

&#x20; -- Event details

&#x20; event\_type TEXT NOT NULL,

&#x20; actor\_did TEXT NOT NULL, -- Who performed this action

&#x20; description TEXT,

&#x20; metadata JSONB,

&#x20; 

&#x20; -- Timestamp

&#x20; occurred\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; 

&#x20; CONSTRAINT valid\_event\_type CHECK (event\_type IN (

&#x20;   'opened', 'vendor\_responded', 'evidence\_added', 'escalated',

&#x20;   'arbitrator\_assigned', 'decision\_made', 'resolved', 'closed'

&#x20; ))

);



CREATE INDEX idx\_dispute\_events\_dispute ON dispute\_events(dispute\_id);

CREATE INDEX idx\_dispute\_events\_type ON dispute\_events(event\_type);



\-- ============================================================================

\-- COMMENTS

\-- ============================================================================

COMMENT ON TABLE disputes IS 'Buyer-vendor disputes with evidence and automated/arbitrated resolution';

COMMENT ON TABLE ratings IS 'Mutual ratings between buyers and vendors after transaction completion';

COMMENT ON TABLE sanctions\_list IS 'Sanctioned entities from various international lists (OFAC, UN, EU)';

COMMENT ON TABLE sanctions\_checks IS 'Audit log of all sanctions screening checks';

COMMENT ON TABLE tax\_rates IS 'Tax rates by jurisdiction for informational purposes';

COMMENT ON TABLE arbitrators IS 'Registered arbitrators for dispute escalation';

COMMENT ON TABLE dispute\_events IS 'Immutable audit trail of all dispute lifecycle events';



COMMENT ON COLUMN disputes.evidence IS 'JSON containing photo URLs, video URLs, tracking data, messages';

COMMENT ON COLUMN ratings.revealed\_at IS 'Ratings revealed after both submit or 7 days pass';

COMMENT ON COLUMN sanctions\_checks.confidence\_score IS 'Match confidence from 0.00 (no match) to 1.00 (exact match)';



**SQL 7 - Developer SDK API Keys**

\-- =====================================================

\-- Layer 5: Developer SDK - API Keys Table

\-- =====================================================

\-- Stores hashed API keys for server-to-server authentication

\-- Supports both live and test (sandbox) keys



\-- Drop existing table if exists

DROP TABLE IF EXISTS api\_keys CASCADE;



\-- Create api\_keys table

CREATE TABLE api\_keys (

&#x20;   id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20;   

&#x20;   -- Key identification

&#x20;   name VARCHAR(255) NOT NULL,                    -- Human-readable name (e.g., "Production Server")

&#x20;   key\_hash VARCHAR(64) NOT NULL UNIQUE,          -- SHA-256 hash of the API key

&#x20;   key\_prefix VARCHAR(20) NOT NULL,               -- First few chars for identification (e.g., "rk\_live\_abc")

&#x20;   

&#x20;   -- Owner

&#x20;   client\_id VARCHAR(255) NOT NULL,               -- Client/organization identifier

&#x20;   created\_by VARCHAR(255),                       -- DID of user who created key

&#x20;   

&#x20;   -- Permissions

&#x20;   permissions TEXT\[] DEFAULT ARRAY\[]::TEXT\[],    -- Array of permission strings

&#x20;   

&#x20;   -- Environment

&#x20;   is\_sandbox BOOLEAN DEFAULT false,              -- true = test key, false = live key

&#x20;   

&#x20;   -- Status

&#x20;   is\_active BOOLEAN DEFAULT true,                -- Can be deactivated without deletion

&#x20;   

&#x20;   -- Usage tracking

&#x20;   last\_used\_at TIMESTAMPTZ,                      -- Last time key was used

&#x20;   usage\_count INTEGER DEFAULT 0,                 -- Total requests made with this key

&#x20;   

&#x20;   -- Expiration

&#x20;   expires\_at TIMESTAMPTZ,                        -- NULL = no expiration

&#x20;   

&#x20;   -- Metadata

&#x20;   metadata JSONB DEFAULT '{}'::JSONB,            -- Additional key-specific data

&#x20;   

&#x20;   -- Timestamps

&#x20;   created\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20;   updated\_at TIMESTAMPTZ DEFAULT NOW()

);



\-- Indexes for performance

CREATE INDEX idx\_api\_keys\_key\_hash ON api\_keys(key\_hash);

CREATE INDEX idx\_api\_keys\_client\_id ON api\_keys(client\_id);

CREATE INDEX idx\_api\_keys\_is\_active ON api\_keys(is\_active) WHERE is\_active = true;

CREATE INDEX idx\_api\_keys\_created\_by ON api\_keys(created\_by);

CREATE INDEX idx\_api\_keys\_expires\_at ON api\_keys(expires\_at) WHERE expires\_at IS NOT NULL;



\-- Updated\_at trigger

CREATE OR REPLACE FUNCTION update\_api\_keys\_updated\_at()

RETURNS TRIGGER AS $$

BEGIN

&#x20;   NEW.updated\_at = NOW();

&#x20;   RETURN NEW;

END;

$$ LANGUAGE plpgsql;



CREATE TRIGGER api\_keys\_updated\_at\_trigger

&#x20;   BEFORE UPDATE ON api\_keys

&#x20;   FOR EACH ROW

&#x20;   EXECUTE FUNCTION update\_api\_keys\_updated\_at();



\-- Comments for documentation

COMMENT ON TABLE api\_keys IS 'API keys for server-to-server authentication';

COMMENT ON COLUMN api\_keys.key\_hash IS 'SHA-256 hash of the API key (never store plaintext)';

COMMENT ON COLUMN api\_keys.key\_prefix IS 'First characters of key for identification (e.g., rk\_live\_abc)';

COMMENT ON COLUMN api\_keys.permissions IS 'Array of permission strings (e.g., \["orders:read", "catalog:write"])';

COMMENT ON COLUMN api\_keys.is\_sandbox IS 'true = sandbox/test key, false = production key';

COMMENT ON COLUMN api\_keys.expires\_at IS 'When key expires (NULL = never expires)';



\-- Sample seed data for testing

INSERT INTO api\_keys (

&#x20;   name,

&#x20;   key\_hash,

&#x20;   key\_prefix,

&#x20;   client\_id,

&#x20;   created\_by,

&#x20;   permissions,

&#x20;   is\_sandbox,

&#x20;   is\_active

) VALUES 

(

&#x20;   'Test API Key',

&#x20;   'sample\_hash\_for\_testing\_only',

&#x20;   'rk\_test\_abc',

&#x20;   'test-client-001',

&#x20;   'did:rangkai:test-user',

&#x20;   ARRAY\['identity:read', 'catalog:read', 'orders:read'],

&#x20;   true,

&#x20;   true

);



\-- Grant permissions (adjust based on your Supabase setup)

\-- ALTER TABLE api\_keys ENABLE ROW LEVEL SECURITY;



\-- Policy: Service role can do anything

\-- CREATE POLICY api\_keys\_service\_role\_all ON api\_keys

\--     FOR ALL

\--     TO service\_role

\--     USING (true)

\--     WITH CHECK (true);



\-- Policy: Users can only see their own keys

\-- CREATE POLICY api\_keys\_user\_select ON api\_keys

\--     FOR SELECT

\--     TO authenticated

\--     USING (created\_by = current\_setting('request.jwt.claims')::json->>'sub');



**SQL 8 - Provider Favorites**

\-- Layer 3: Logistics Coordination (Extension)

\-- Migration: 005\_provider\_favorites.sql

\-- Purpose: Allow users to favorite providers they trust



\-- ============================================================================

\-- PROVIDER FAVORITES

\-- Users can favorite providers for quick selection

\-- ============================================================================

CREATE TABLE provider\_favorites (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; user\_did TEXT NOT NULL, -- DID of the user (vendor or buyer)

&#x20; provider\_id UUID REFERENCES logistics\_providers(id) ON DELETE CASCADE,

&#x20; notes TEXT, -- Optional notes about why they favorited this provider

&#x20; created\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; 

&#x20; -- Prevent duplicate favorites

&#x20; UNIQUE(user\_did, provider\_id)

);



\-- Indexes for fast lookups

CREATE INDEX idx\_favorites\_user ON provider\_favorites(user\_did);

CREATE INDEX idx\_favorites\_provider ON provider\_favorites(provider\_id);

CREATE INDEX idx\_favorites\_created ON provider\_favorites(created\_at DESC);



\-- ============================================================================

\-- COMMENTS

\-- ============================================================================

COMMENT ON TABLE provider\_favorites IS 'Users favorite providers they trust for quick selection';

COMMENT ON COLUMN provider\_favorites.user\_did IS 'DID of the user who favorited the provider';

COMMENT ON COLUMN provider\_favorites.provider\_id IS 'The favorited logistics provider';

COMMENT ON COLUMN provider\_favorites.notes IS 'Optional notes (e.g., "Fast delivery", "Great communication")';



**SQL 9 - Product search by name substring**

SELECT 

&#x20; id,

&#x20; basic->>'name' as name,

&#x20; logistics

FROM products

WHERE basic->>'name' LIKE '%Boot%'

LIMIT 1;



**SQL 10 - Most Recent Shipping Quote**



\-- Check quote was created

SELECT \* FROM shipping\_quotes ORDER BY created\_at DESC LIMIT 1;



\-- Should see:

\-- - order\_id: <the order ID>

\-- - provider\_id: <your provider ID>

\-- - method: express

\-- - price\_fiat: 12

\-- - estimated\_days: 3

\-- - insurance\_included: true

\-- - status: pending

\-- - valid\_until: <24 hours from now>



**SQL 11 - Shipment Tracking Events**





SELECT \* FROM tracking\_events WHERE shipment\_id = '<shipment\_id>';





**SQL 12 - Fetch Shipment by ID**



SELECT \* FROM shipments WHERE id = '<shipment\_id>';





**SQL 13 - Recent Shipment Events**



UPDATE shipping\_quotes 

SET status = 'accepted' 

WHERE order\_id = (

&#x20; SELECT id FROM orders 

&#x20; WHERE order\_number = 'ORD-2026-550116-1NM'

);





**SQL 14 - Latest Accepted Shipping Quote**



SELECT \* FROM shipping\_quotes 

WHERE status = 'accepted' 

ORDER BY created\_at DESC 

LIMIT 1;





**SQL 15 - Bitcoin Payments \& Payouts Schema**



\-- Bitcoin payment addresses

CREATE TABLE IF NOT EXISTS bitcoin\_payment\_addresses (

&#x20; order\_id TEXT PRIMARY KEY,

&#x20; address TEXT NOT NULL UNIQUE,

&#x20; derivation\_path TEXT NOT NULL,

&#x20; derivation\_index INTEGER NOT NULL,

&#x20; expected\_amount BIGINT NOT NULL,

&#x20; usd\_amount NUMERIC NOT NULL,

&#x20; confirmed BOOLEAN DEFAULT false,

&#x20; confirmations INTEGER DEFAULT 0,

&#x20; amount\_received BIGINT,

&#x20; txid TEXT,

&#x20; block\_height INTEGER,

&#x20; expires\_at TIMESTAMP NOT NULL,

&#x20; created\_at TIMESTAMP DEFAULT NOW(),

&#x20; confirmed\_at TIMESTAMP

);



CREATE INDEX IF NOT EXISTS idx\_bitcoin\_addresses\_order 

ON bitcoin\_payment\_addresses(order\_id);



\-- Bitcoin vendor payouts

CREATE TABLE IF NOT EXISTS bitcoin\_vendor\_payouts (

&#x20; order\_id TEXT PRIMARY KEY,

&#x20; vendor\_did TEXT NOT NULL,

&#x20; payout\_method TEXT NOT NULL CHECK (payout\_method IN ('btc', 'fiat')),

&#x20; btc\_address TEXT,

&#x20; bank\_account TEXT,

&#x20; amount BIGINT NOT NULL,

&#x20; usd\_equivalent NUMERIC NOT NULL,

&#x20; status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'completed', 'failed')),

&#x20; txid TEXT,

&#x20; created\_at TIMESTAMP DEFAULT NOW(),

&#x20; completed\_at TIMESTAMP

);



\-- Historical rates

CREATE TABLE IF NOT EXISTS historical\_rates (

&#x20; id SERIAL PRIMARY KEY,

&#x20; currency TEXT NOT NULL,

&#x20; rate NUMERIC NOT NULL,

&#x20; timestamp TIMESTAMP DEFAULT NOW()

);



CREATE INDEX IF NOT EXISTS idx\_historical\_rates\_currency\_timestamp 

ON historical\_rates(currency, timestamp DESC);





**SQL 16 - Remove Bitcoin Payment Address by Order**



DELETE FROM bitcoin\_payment\_addresses 

WHERE order\_id = 'd31955c3-9c5f-4ec2-8baf-1e5a3b9a45b7';





**SQL 17 - Remove escrow record by order ID**



DELETE FROM escrow 

WHERE order\_id = 'd31955c3-9c5f-4ec2-8baf-1e5a3b9a45b7';





**SQL 18 - Mark Order As Payment Pending**



UPDATE orders 

SET status = 'payment\_pending', payment\_status = 'pending', paid\_at = NULL

WHERE id = 'd31955c3-9c5f-4ec2-8baf-1e5a3b9a45b7';



**SQL 19 - Revert Order Payment State**



DELETE FROM bitcoin\_payment\_addresses 

WHERE order\_id = 'd31955c3-9c5f-4ec2-8baf-1e5a3b9a45b7';



UPDATE orders 

SET status = 'payment\_pending', payment\_status = 'pending', paid\_at = NULL

WHERE id = 'd31955c3-9c5f-4ec2-8baf-1e5a3b9a45b7';





**SQL 20 - Recent Orders Overview**



SELECT id, status, payment\_status, paid\_at 

FROM orders 

ORDER BY created\_at DESC 

LIMIT 5;





**SQL 21 - Recent bitcoin payment addresses**



SELECT \* FROM bitcoin\_payment\_addresses 

ORDER BY created\_at DESC 

LIMIT 5;





**SQL 22 - Remove Bitcoin Payment Address by Order ID**



DELETE FROM bitcoin\_payment\_addresses 

WHERE order\_id = 'e9f779d0-074b-4caa-9d7a-830a0ce76db2';







**SQL 23 - Bitcoin Payment Addresses by Derivation Index**



SELECT \* FROM bitcoin\_payment\_addresses ORDER BY derivation\_index DESC;





**SQL 24 - Order Lookup by Order Number**



SELECT id, order\_number, status, payment\_status FROM orders WHERE order\_number = 'ORD-2026-381877-FMM';





**SQL 25 - Update Order Vendor DID**



UPDATE orders 

SET vendor\_did = 'did:rangkai:b63d1a8f-2455-44e5-84cb-a73ad4a7e6c4'

WHERE order\_number = 'ORD-2026-396800-50R';





**SQL 26 - Fetch Order by Order Number**



SELECT 

&#x20; id, 

&#x20; order\_number, 

&#x20; status, 

&#x20; payment\_status, 

&#x20; paid\_at,

&#x20; created\_at,

&#x20; total\_amount,

&#x20; total\_currency

FROM orders 

WHERE order\_number = 'ORD-2026-153612-4VX';







**SQL 27 - Retrieve Payment Address Details by Order ID**



SELECT 

&#x20; order\_id, 

&#x20; address, 

&#x20; confirmed, 

&#x20; confirmations,

&#x20; amount\_received,

&#x20; txid,

&#x20; created\_at,

&#x20; confirmed\_at

FROM bitcoin\_payment\_addresses

WHERE order\_id = '23966a4e-0eff-4754-8585-939cf52f6e08';





**SQL 28 - Fetch Escrow Order Details**



SELECT 

&#x20; order\_id, 

&#x20; status, 

&#x20; held\_at, 

&#x20; amount

FROM escrows

WHERE order\_id = '23966a4e-0eff-4754-8585-939cf52f6e08';





**SQL 29 - Fetch Order by Order Number**



SELECT id, order\_number, status, payment\_status, created\_at

FROM orders 

WHERE order\_number = 'ORD-2026-153612-4VX';





**SQL 30 - Fetch Identity Record by DID**



SELECT did, public\_profile, created\_at 

FROM identities 

WHERE did = 'did:rangkai:0f880ec3-16eb-47d6-b538-13eee8aed70d';





**SQL 31 - Fetch Latest Products**



SELECT id, vendor\_did, name, status, created\_at 

FROM products 

ORDER BY created\_at DESC 

LIMIT 20;



**SQL 32 - Fetch Latest Identity Records**



SELECT did, kyc\_status, created\_at 

FROM identities 

ORDER BY created\_at DESC 

LIMIT 20;



**SQL 33 - Find Identities Matching Display Name Patterns**



SELECT did, public\_profile->>'displayName' as name, created\_at

FROM identities

WHERE public\_profile->>'displayName' ILIKE '%testBit%'

&#x20;  OR public\_profile->>'displayName' ILIKE '%test%bit%'

ORDER BY created\_at DESC;



**SQL 34 - Top Products by Vendor**



SELECT vendor\_did, COUNT(\*) as product\_count

FROM products

GROUP BY vendor\_did

ORDER BY product\_count DESC;



**SQL 35 - Fetch Identity Record by DID**



SELECT did, public\_profile, created\_at 

FROM identities 

WHERE did = 'did:rangkai:95e49860-b740-41e7-b0ff-709d99878f77';



**SQL 36 - Inspect identities table columns**



SELECT column\_name, data\_type, is\_nullable

FROM information\_schema.columns

WHERE table\_schema = 'public' AND table\_name = 'identities'

ORDER BY ordinal\_position;



**SQL 37 - Untitled query**



ALTER TABLE identities

&#x20; ADD COLUMN password\_hash TEXT NULL,

&#x20; ADD COLUMN email TEXT NULL,

&#x20; ADD COLUMN public\_key TEXT NULL,

&#x20; ADD COLUMN signing\_strategy TEXT DEFAULT 'single\_key';



CREATE INDEX IF NOT EXISTS idx\_identities\_email ON identities(email) WHERE email IS NOT NULL;



**SQL 38 - Cascade Table Truncation**



TRUNCATE TABLE orders, escrows, bitcoin\_payment\_addresses, shipping\_quotes, products, identities CASCADE;



**SQL 39 - Identity Password Presence Check**



SELECT did, email, signing\_strategy, password\_hash IS NOT NULL as has\_password

FROM identities;



**SQL 40 - Purge Orders and Escrows Data**



TRUNCATE TABLE orders, escrows, bitcoin\_payment\_addresses CASCADE;



**SQL 41 - Fetch identity details**



SELECT did, email, public\_profile->>'displayName' as name FROM identities;



**SQL 42 - Untitled query**



SELECT table\_name FROM information\_schema.tables 

WHERE table\_schema = 'public' AND table\_name IN ('quote\_requests', 'shipping\_quotes', 'shipments', 'tracking\_events', 'provider\_favorites', 'logistics\_providers');





**SQL 43 - Untitled query**



ALTER TABLE shipping\_quotes 

ADD COLUMN product\_id UUID REFERENCES products(id) ON DELETE CASCADE,

ADD COLUMN quote\_type TEXT NOT NULL DEFAULT 'order' 

&#x20; CHECK (quote\_type IN ('product', 'order'));



CREATE INDEX idx\_shipping\_quotes\_product ON shipping\_quotes(product\_id) 

&#x20; WHERE product\_id IS NOT NULL;





**SQL 44 - Untitled query**



ALTER TABLE products 

ADD COLUMN incoterm TEXT DEFAULT 'DAP' 

&#x20; CHECK (incoterm IN ('EXW', 'FOB', 'DAP', 'DDP'));





**SQL 45 - Untitled query**



CREATE TABLE quote\_requests (

&#x20; id UUID PRIMARY KEY DEFAULT gen\_random\_uuid(),

&#x20; requester\_did TEXT NOT NULL,

&#x20; product\_id UUID REFERENCES products(id) ON DELETE CASCADE,

&#x20; origin\_country TEXT NOT NULL,

&#x20; destination\_country TEXT NOT NULL,

&#x20; weight\_kg DECIMAL(10,2) NOT NULL,

&#x20; dimensions\_cm JSONB NOT NULL,

&#x20; incoterm TEXT NOT NULL DEFAULT 'DAP',

&#x20; hs\_code TEXT,

&#x20; insurance\_required BOOLEAN DEFAULT false,

&#x20; status TEXT DEFAULT 'open' 

&#x20;   CHECK (status IN ('open', 'closed', 'expired')),

&#x20; created\_at TIMESTAMPTZ DEFAULT NOW(),

&#x20; expires\_at TIMESTAMPTZ

);



CREATE INDEX idx\_quote\_requests\_product ON quote\_requests(product\_id);

CREATE INDEX idx\_quote\_requests\_requester ON quote\_requests(requester\_did);

CREATE INDEX idx\_quote\_requests\_status ON quote\_requests(status);



**SQL 46 - Untitled query**



ALTER TABLE logistics\_providers

ADD COLUMN routes JSONB DEFAULT '\[]',

ADD COLUMN modes TEXT\[] DEFAULT '{}',

ADD COLUMN incoterms\_supported TEXT\[] DEFAULT '{}',

ADD COLUMN door\_pickup BOOLEAN DEFAULT false,

ADD COLUMN door\_delivery BOOLEAN DEFAULT false,

ADD COLUMN weight\_min\_kg DECIMAL(10,2),

ADD COLUMN weight\_max\_kg DECIMAL(10,2);



**SQL 47 - Untitled query**



ALTER TABLE quote\_requests ENABLE ROW LEVEL SECURITY;



\-- Sellers can create and view their own quote requests

CREATE POLICY "Sellers can manage their own quote requests"

ON quote\_requests

FOR ALL

USING (requester\_did = current\_setting('app.current\_user\_did', true))

WITH CHECK (requester\_did = current\_setting('app.current\_user\_did', true));



\-- Logistics providers can view open quote requests

CREATE POLICY "Providers can view open quote requests"

ON quote\_requests

FOR SELECT

USING (status = 'open');



**SQL 48 - Untitled query**



SELECT id, business\_name, identity\_did FROM logistics\_providers LIMIT 5;



**SQL 49 - Untitled query**



SELECT 

&#x20; lp.id,

&#x20; lp.business\_name,

&#x20; lp.identity\_did,

&#x20; lp.created\_at,

&#x20; i.email,

&#x20; i.type as identity\_type

FROM logistics\_providers lp

LEFT JOIN identities i ON i.did = lp.identity\_did

ORDER BY lp.created\_at ASC;





**SQL 50 - Untitled query**



SELECT id FROM products LIMIT 1;



**SQL 51 - Untitled query**



DELETE FROM logistics\_providers;



**SQL 52 - Untitled query**



SELECT id, did, email, type, client\_id, created\_at, public\_profile

FROM identities

WHERE client\_id = 'logistics-marketplace'

ORDER BY created\_at DESC

LIMIT 3;



**SQL 53 - Untitled query**



SELECT id, business\_name, identity\_did, created\_at 

FROM logistics\_providers

ORDER BY created\_at DESC

LIMIT 3;



**SQL 54 - Untitled query**



UPDATE logistics\_providers

SET 

&#x20; routes = '\[{"origin\_country": "MY", "destination\_country": "DE"}, {"origin\_country": "MY", "destination\_country": "GB"}, {"origin\_country": "MY", "destination\_country": "US"}]'::jsonb,

&#x20; modes = ARRAY\['air\_express', 'air\_freight', 'sea\_lcl'],

&#x20; incoterms\_supported = ARRAY\['DAP', 'DDP', 'FOB'],

&#x20; door\_pickup = true,

&#x20; door\_delivery = true,

&#x20; weight\_min\_kg = 0.1,

&#x20; weight\_max\_kg = 500

WHERE identity\_did = 'did:rangkai:2366113c-959c-4285-90f0-e7f71432e20e';





**SQL 55 - Untitled query**



UPDATE logistics\_providers

SET routes = '\[

&#x20; {"origin\_country": "MY", "destination\_country": "SG"},

&#x20; {"origin\_country": "MY", "destination\_country": "US"},

&#x20; {"origin\_country": "MY", "destination\_country": "CA"},

&#x20; {"origin\_country": "MY", "destination\_country": "GB"},

&#x20; {"origin\_country": "MY", "destination\_country": "DE"},

&#x20; {"origin\_country": "MY", "destination\_country": "AU"}

]'::jsonb

WHERE identity\_did = 'did:rangkai:2366113c-959c-4285-90f0-e7f71432e20e';



**SQL 56 - Untitled query**



SELECT table\_name, column\_name, data\_type

FROM information\_schema.columns

WHERE table\_name IN ('shipping\_quotes','products','logistics\_providers','quote\_requests')

AND column\_name IN (

&#x20; 'product\_id','quote\_type','incoterm','routes','modes',

&#x20; 'incoterms\_supported','door\_pickup','door\_delivery',

&#x20; 'weight\_min\_kg','weight\_max\_kg','requester\_did',

&#x20; 'origin\_country','destination\_country'

)

ORDER BY table\_name, column\_name;



**SQL 57 - Untitled query**



SELECT column\_name FROM information\_schema.columns

WHERE table\_name = 'orders'

AND column\_name IN ('logistics\_quote\_id', 'logistics\_cost');



**SQL 58 - Untitled query**



ALTER TABLE orders

ADD COLUMN logistics\_quote\_id UUID REFERENCES shipping\_quotes(id),

ADD COLUMN logistics\_cost DECIMAL(10,2) DEFAULT 0;



**SQL 59 - Untitled query**



SELECT column\_name, data\_type 

FROM information\_schema.columns

WHERE table\_name = 'orders'

AND column\_name IN ('logistics\_quote\_id', 'logistics\_cost');



**SQL 60 - Untitled query**



SELECT id, order\_number, subtotal, logistics\_cost, logistics\_quote\_id, total

FROM orders

ORDER BY created\_at DESC

LIMIT 3;



**SQL 61 - Untitled query**



SELECT column\_name, data\_type

FROM information\_schema.columns

WHERE table\_name = 'orders'

AND column\_name IN ('logistics\_quote\_id', 'logistics\_cost');



**SQL 62 - Untitled query**



SELECT column\_name, data\_type

FROM information\_schema.columns

WHERE table\_name = 'products'

AND column\_name = 'require\_logistics\_quote';



**SQL 63 - Untitled query**



ALTER TABLE products

ADD COLUMN require\_logistics\_quote BOOLEAN DEFAULT false;



ALTER TABLE orders

ADD COLUMN own\_logistics BOOLEAN DEFAULT false;



**SQL 64 - Untitled query**



SELECT column\_name, data\_type

FROM information\_schema.columns

WHERE table\_name = 'products';



**SQL 65 - Untitled query**



SELECT id FROM products

WHERE vendor\_did = (SELECT did FROM identities WHERE email = 'testBit2@test.com')

LIMIT 1;



**SQL 66 - Untitled query**



UPDATE products SET require\_logistics\_quote = true WHERE id = '<id from step 2>';



**SQL 67 - Untitled query**



UPDATE products SET require\_logistics\_quote = true WHERE id = '6652da96-3bad-4932-8a12-e56659bc0881';



**SQL 68 - Untitled query**



SELECT id, own\_logistics, logistics\_cost, logistics\_quote\_id FROM orders

ORDER BY created\_at DESC LIMIT 1;



**SQL 69 - Untitled query**



UPDATE products SET require\_logistics\_quote = false WHERE id = '<same id>';



**SQL 70 - Untitled query**



UPDATE products SET require\_logistics\_quote = false WHERE id = '6652da96-3bad-4932-8a12-e56659bc0881';





**SQL 71 - Untitled query**



UPDATE products SET require\_logistics\_quote = true WHERE id = '6652da96-3bad-4932-8a12-e56659bc0881';





**SQL 72 - Untitled query**



SELECT id, own\_logistics, logistics\_cost, logistics\_quote\_id FROM orders

ORDER BY created\_at DESC LIMIT 1;





**SQL 73 - Untitled query**



UPDATE products SET require\_logistics\_quote = false WHERE id = '6652da96-3bad-4932-8a12-e56659bc0881';



**SQL 74 - Untitled query**



ALTER TABLE products ADD COLUMN hs\_code TEXT;



**SQL 75 - Untitled query**



SELECT id, incoterm, hs\_code, require\_logistics\_quote FROM products

ORDER BY updated\_at DESC LIMIT 1;



**SQL 76 - Untitled query**



SELECT id, product\_id, origin\_country, destination\_country, incoterm, hs\_code, status

FROM quote\_requests ORDER BY created\_at DESC LIMIT 1;



**SQL 77 - Untitled query**



SELECT routes FROM logistics\_providers WHERE identity\_did = (SELECT did FROM identities WHERE email = 'BitHaul@123.com');



**SQL 78 - Untitled query**



SELECT require\_logistics\_quote FROM products WHERE id = '<product id>';



**SQL 79 - Untitled query**



SELECT id, product\_id, origin\_country, destination\_country, incoterm, hs\_code, status, created\_at

FROM quote\_requests

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

ORDER BY created\_at DESC;



**SQL 80 - Untitled query**



UPDATE logistics\_providers

SET routes = '\[{"origin\_country":"MY","destination\_country":"SG"}]'::jsonb,

&#x20;   incoterms\_supported = ARRAY\['DAP','DDP']

WHERE identity\_did = (SELECT did FROM identities WHERE email = 'BitHaul@123.com');



**SQL 81 - Untitled query**



SELECT require\_logistics\_quote FROM products WHERE id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd';



**SQL 82 - Untitled query**



SELECT id, product\_id, origin\_country, destination\_country, incoterm, hs\_code, status, created\_at

FROM quote\_requests

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

ORDER BY created\_at DESC;



**SQL 83 - Untitled query**



SELECT type FROM identities WHERE email = 'testBit2@test.com';



**SQL 84 - Untitled query**



SELECT column\_name, is\_nullable FROM information\_schema.columns

WHERE table\_name = 'quote\_requests' AND column\_name = 'destination\_country';



**SQL 85 - Untitled query**



ALTER TABLE quote\_requests ALTER COLUMN destination\_country DROP NOT NULL;



**SQL 86 - Untitled query**



SELECT id, product\_id, origin\_country, destination\_country, incoterm, hs\_code, status

FROM quote\_requests ORDER BY created\_at DESC LIMIT 1;



**SQL 87 - Untitled query**



UPDATE logistics\_providers

SET routes = '\[{"origin\_country":"MY","destination\_country":"SG"}]'::jsonb,

&#x20;   incoterms\_supported = ARRAY\['DAP','DDP']

WHERE identity\_did = (SELECT did FROM identities WHERE email = 'BitHaul@123.com');



**SQL 88 - Untitled query**



SELECT require\_logistics\_quote FROM products WHERE id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd';



**SQL 89 - Untitled query**



SELECT column\_name FROM information\_schema.columns

WHERE table\_name = 'orders' AND column\_name IN ('buyer\_did', 'vendor\_did');



**SQL 90 - Untitled query**



SELECT id, business\_name FROM logistics\_providers

WHERE identity\_did = (SELECT did FROM identities WHERE email = 'BitHaul@123.com');



**SQL 91 - Untitled query**



INSERT INTO shipping\_quotes (

&#x20; product\_id, quote\_type, provider\_id, method,

&#x20; price\_fiat, currency, estimated\_days, insurance\_included,

&#x20; status, valid\_until

) VALUES (

&#x20; 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd',

&#x20; 'product',

&#x20; '4ac9c4ca-8022-4b9d-b12e-ce5200f39af1',

&#x20; 'standard',

&#x20; 15.00,

&#x20; 'USD',

&#x20; 5,

&#x20; true,

&#x20; 'pending',

&#x20; NOW() + INTERVAL '30 days'

);



**SQL 92 - Untitled query**



SELECT id, status FROM shipping\_quotes WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd';



**SQL 93 - Untitled query**



INSERT INTO shipping\_quotes (

&#x20; product\_id, quote\_type, provider\_id, method,

&#x20; price\_fiat, currency, estimated\_days, insurance\_included,

&#x20; status, valid\_until

) VALUES (

&#x20; '6652da96-3bad-4932-8a12-e56659bc0881', -- handmade leather boots

&#x20; 'product',

&#x20; '4ac9c4ca-8022-4b9d-b12e-ce5200f39af1', -- BitHaul

&#x20; 'standard',

&#x20; 20.00, 'USD', 6, false,

&#x20; 'accepted', NOW() + INTERVAL '25 days'

);



**SQL 94 - Untitled query**



INSERT INTO shipping\_quotes (

&#x20; product\_id, quote\_type, provider\_id, method,

&#x20; price\_fiat, currency, estimated\_days, insurance\_included,

&#x20; status, valid\_until

) VALUES (

&#x20; '6652da96-3bad-4932-8a12-e56659bc0881', -- handmade leather boots

&#x20; 'product',

&#x20; '4ac9c4ca-8022-4b9d-b12e-ce5200f39af1', -- BitHaul

&#x20; 'standard',

&#x20; 20.00, 'USD', 6, false,

&#x20; 'accepted', NOW() + INTERVAL '25 days'

);



**SQL 95 - Untitled query**



SELECT id, provider\_id, price\_fiat, status, created\_at

FROM shipping\_quotes

WHERE product\_id = '6652da96-3bad-4932-8a12-e56659bc0881'

&#x20; AND status = 'accepted';



**SQL 96 - Untitled query**



UPDATE shipping\_quotes

SET status = 'rejected'

WHERE product\_id = '6652da96-3bad-4932-8a12-e56659bc0881'

&#x20; AND status = 'accepted'

&#x20; AND id NOT IN (

&#x20;   SELECT id FROM shipping\_quotes

&#x20;   WHERE product\_id = '6652da96-3bad-4932-8a12-e56659bc0881'

&#x20;     AND status = 'accepted'

&#x20;   ORDER BY created\_at DESC

&#x20;   LIMIT 1

&#x20; );



**SQL 97 - Untitled query**



SELECT id, provider\_id, price\_fiat, status, created\_at

FROM shipping\_quotes

WHERE product\_id = '6652da96-3bad-4932-8a12-e56659bc0881'

&#x20; AND status = 'accepted';



**SQL 98 - Untitled query**



INSERT INTO products (

&#x20; id, vendor\_did, client\_id, category, basic, advanced, pricing, logistics,

&#x20; status, visibility, incoterm, hs\_code, require\_logistics\_quote, stats,

&#x20; created\_at, updated\_at

) VALUES (

&#x20; 'f4e8a3d2-9c1b-4a67-8e42-3d7f91a25b60',

&#x20; 'did:rangkai:76f90715-8dfa-434f-8cec-7abd3e3a6eef',

&#x20; 'rangkai-marketplace',

&#x20; '{"primary": "footwear", "subcategory": "sandals", "tags": \["leather","handmade"]}'::jsonb,

&#x20; '{"name": "brazilian leather sandals", "description": "handmade in brazil", "images": {"primary": "https://placehold.co/600x600.png"}, "condition": "new"}'::jsonb,

&#x20; '{"attributes": {}}'::jsonb,

&#x20; '{"basePrice": {"amount": 12, "currency": "USD"}, "moq": 1}'::jsonb,

&#x20; '{"weight": {"value": 0.6, "unit": "kg"}, "dimensions": {"length": 30, "width": 20, "height": 10, "unit": "cm"}, "originCountry": "BR", "leadTime": 10}'::jsonb,

&#x20; 'active',

&#x20; 'public',

&#x20; 'DAP',

&#x20; NULL,

&#x20; true,

&#x20; '{"views":0,"inquiries":0,"orders":0}'::jsonb,

&#x20; NOW(), NOW()

);



**SQL 99 - Untitled query**



INSERT INTO shipping\_quotes (

&#x20; product\_id, quote\_type, provider\_id, method,

&#x20; price\_fiat, currency, estimated\_days, insurance\_included,

&#x20; status, valid\_until

) VALUES (

&#x20; 'f4e8a3d2-9c1b-4a67-8e42-3d7f91a25b60',

&#x20; 'product',

&#x20; '4ac9c4ca-8022-4b9d-b12e-ce5200f39af1', -- BitHaul

&#x20; 'standard',

&#x20; 18.00, 'USD', 4, false,

&#x20; 'accepted', NOW() + INTERVAL '25 days'

);



**SQL 100 - Untitled query**



UPDATE products

SET basic = jsonb\_set(

&#x20; basic,

&#x20; '{images,primary}',

&#x20; (SELECT basic->'images'->'primary' FROM products WHERE id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd')

)

WHERE id = 'f4e8a3d2-9c1b-4a67-8e42-3d7f91a25b60';



**SQL 101 - Untitled query**



SELECT 

&#x20; id,

&#x20; requester\_did,

&#x20; product\_id,

&#x20; origin\_country,

&#x20; destination\_country,

&#x20; weight\_kg,

&#x20; incoterm,

&#x20; status,

&#x20; created\_at

FROM quote\_requests

ORDER BY created\_at DESC

LIMIT 5;



**SQL 102 - Untitled query**



DELETE FROM shipping\_quotes 

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

AND status = 'pending'

AND created\_at > NOW() - INTERVAL '1 hour';



**SQL 103 - Untitled query**



\-- Remove all pending quotes on "custom" from today's testing

DELETE FROM shipping\_quotes 

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

AND status = 'pending';



\-- Remove all the duplicate quote\_requests from today's testing, keep only the oldest one

DELETE FROM quote\_requests

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

AND requester\_did = 'did:rangkai:77216b3f-48bd-4c3f-ac47-6bf8f078c599'

AND id != (

&#x20; SELECT id FROM quote\_requests

&#x20; WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

&#x20; AND requester\_did = 'did:rangkai:77216b3f-48bd-4c3f-ac47-6bf8f078c599'

&#x20; ORDER BY created\_at ASC

&#x20; LIMIT 1

);



**SQL 104 - Untitled query**



DELETE FROM shipping\_quotes 

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

AND status = 'pending';



**SQL 105 - Untitled query**



\-- Remove buyer RFQ accepted quotes (keep only the seller's original accepted quote)

\-- The seller's quote is the one where requester\_did matches the vendor

DELETE FROM shipping\_quotes

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

AND status = 'accepted'

AND provider\_id = '4ac9c4ca-8022-4b9d-b12e-ce5200f39af1'

AND id != '8a54f596-b31e-4d54-9f10-9d1ad44cfb48';



\-- Also close open buyer quote\_requests so checkout starts fresh

UPDATE quote\_requests

SET status = 'closed'

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

AND requester\_did = 'did:rangkai:77216b3f-48bd-4c3f-ac47-6bf8f078c599';





**SQL 106 - Untitled query**



\-- Remove buyer RFQ accepted quotes, restore seller's standing accepted quote

DELETE FROM shipping\_quotes

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

AND status = 'accepted'

AND provider\_id = '4ac9c4ca-8022-4b9d-b12e-ce5200f39af1'

AND id != '8a54f596-b31e-4d54-9f10-9d1ad44cfb48';



\-- Close open buyer quote\_requests so checkout starts fresh

UPDATE quote\_requests

SET status = 'closed'

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

AND requester\_did = 'did:rangkai:77216b3f-48bd-4c3f-ac47-6bf8f078c599';



**SQL 107 - Untitled query**



SELECT column\_name, data\_type, is\_nullable

FROM information\_schema.columns

WHERE table\_name = 'quote\_requests'

ORDER BY ordinal\_position;



**SQL 108 - Untitled query**



SELECT column\_name, data\_type, is\_nullable

FROM information\_schema.columns

WHERE table\_name = 'quote\_requests'

ORDER BY ordinal\_position;



**SQL 109 - Untitled query**



\-- L15d (S35): add target\_provider\_id to quote\_requests

\-- NULL = broadcast (existing behaviour), SET = direct request to one provider

ALTER TABLE quote\_requests

&#x20; ADD COLUMN target\_provider\_id uuid REFERENCES logistics\_providers(id) ON DELETE SET NULL;



COMMENT ON COLUMN quote\_requests.target\_provider\_id IS

&#x20; 'NULL = open broadcast to the pool. Set = direct request to one specific provider (L15d).';



**SQL 110 - Untitled query**



\-- L15d (S35): add target\_provider\_id to quote\_requests

\-- NULL = broadcast (existing behaviour), SET = direct request to one provider

ALTER TABLE quote\_requests

&#x20; ADD COLUMN target\_provider\_id uuid REFERENCES logistics\_providers(id) ON DELETE SET NULL;



COMMENT ON COLUMN quote\_requests.target\_provider\_id IS

&#x20; 'NULL = open broadcast to the pool. Set = direct request to one specific provider (L15d).';





**SQL 111 - Untitled query**



SELECT id, product\_id, target\_provider\_id, status, created\_at

FROM quote\_requests

WHERE requester\_did = 'did:rangkai:77216b3f-48bd-4c3f-ac47-6bf8f078c599'

ORDER BY created\_at DESC

LIMIT 10;



**SQL 112 - Untitled query**



SELECT id, target\_provider\_id, status, created\_at

FROM quote\_requests

ORDER BY created\_at DESC

LIMIT 5;



**SQL 113 - Untitled query**



SELECT id, total\_amount, logistics\_cost, logistics\_quote\_id

FROM orders

WHERE id = (SELECT id FROM orders ORDER BY created\_at DESC LIMIT 1);





**SQL 114 - Untitled query**



SELECT id, subtotal, logistics\_cost, logistics\_quote\_id, status

FROM orders

ORDER BY created\_at DESC

LIMIT 1;





**SQL 115 - Untitled query**



UPDATE quote\_requests SET status = 'closed'

WHERE requester\_did = 'did:rangkai:77216b3f-48bd-4c3f-ac47-6bf8f078c599'

AND status = 'open';





**SQL 116 - Untitled query**



SELECT column\_name, data\_type, is\_nullable, column\_default

FROM information\_schema.columns

WHERE table\_name = 'shipping\_quotes'

ORDER BY ordinal\_position;





**SQL 117 - Untitled query**



\-- D35: add context column to shipping\_quotes

\-- 'seller\_standing' = seller's accepted standing quote shown to all buyers (L13)

\-- 'buyer\_rfq'       = buyer's own RFQ accept at checkout (L15c/L15d)

ALTER TABLE shipping\_quotes

&#x20; ADD COLUMN context text NOT NULL DEFAULT 'seller\_standing'

&#x20; CHECK (context IN ('seller\_standing', 'buyer\_rfq'));



\-- Back-fill: any existing row that was accepted via a quote\_request

\-- (i.e. has a matching quote\_requests row for its product) is buyer\_rfq.

\-- Everything else stays seller\_standing.

UPDATE shipping\_quotes sq

SET context = 'buyer\_rfq'

WHERE sq.product\_id IS NOT NULL

&#x20; AND EXISTS (

&#x20;   SELECT 1 FROM quote\_requests qr

&#x20;   WHERE qr.product\_id = sq.product\_id

&#x20; );





**SQL 118 - Untitled query**



SELECT id, order\_number, status, tracking\_number, logistics\_provider\_id

FROM orders

ORDER BY created\_at DESC

LIMIT 10;





**SQL 119 - Untitled query**



SELECT table\_name 

FROM information\_schema.tables 

WHERE table\_schema = 'public' 

AND table\_name IN ('sanctions\_list', 'sanctions\_checks', 'tax\_rates');



**SQL 120 - Untitled query**



INSERT INTO sanctions\_list 

&#x20; (entity\_name, entity\_type, aliases, list\_source, program, added\_date, active, notes, last\_updated)

VALUES

&#x20; ('Kim Jong Un', 'individual', ARRAY\['Kim Jong-un', 'KIM JONG UN'], 'UN', 'DPRK', '2006-10-14', true, 'DPRK Supreme Leader. UN Security Council Resolution 1718.', NOW()),

&#x20; ('Muammar Gaddafi Estate', 'entity', ARRAY\['Qadhafi', 'Gaddafi'], 'UN', 'Libya', '2011-02-26', true, 'UN Security Council Resolution 1970.', NOW()),

&#x20; ('Al-Qaida', 'entity', ARRAY\['Al-Qaeda', 'Al Qaeda', 'Islamic Army'], 'UN', 'Taliban/Al-Qaida', '1999-10-15', true, 'UN Security Council Resolution 1267.', NOW()),

&#x20; ('Islamic State of Iraq', 'entity', ARRAY\['ISIS', 'ISIL', 'Daesh', 'Islamic State'], 'UN', 'ISIL/Da''esh', '2015-03-26', true, 'UN Security Council Resolution 2199.', NOW()),

&#x20; ('Specially Designated Nationals Test Entity', 'entity', ARRAY\['SDN Test'], 'OFAC', 'TEST', '2024-01-01', false, 'Inactive test entry for sanctions screening validation.', NOW()),

&#x20; ('Viktor Bout', 'individual', ARRAY\['Victor Bout', 'Viktor Anatoliyevich Bout'], 'OFAC', 'SDGT', '2004-04-26', true, 'Arms trafficking. OFAC Specially Designated Global Terrorist.', NOW()),

&#x20; ('Aum Shinrikyo', 'entity', ARRAY\['Aleph', 'Aum Supreme Truth'], 'EU', 'Terrorism', '2001-12-28', true, 'EU terrorist organisation designation.', NOW()),

&#x20; ('Hamas', 'entity', ARRAY\['Harakat al-Muqawama al-Islamiyya', 'Islamic Resistance Movement'], 'EU', 'Terrorism', '2003-09-02', true, 'EU Council Common Position 2003/651/CFSP.', NOW());

&#x20; 



**SQL 121 - Untitled query**



DELETE FROM identities WHERE did = 'did:rangkai:e9831baf-4990-4056-8aa3-c15d1aec02e5';

DELETE FROM sanctions\_checks WHERE identity\_did = 'did:rangkai:e9831baf-4990-4056-8aa3-c15d1aec02e5';





**SQL 122 - Untitled query**



SELECT product\_id, COUNT(\*)

FROM shipping\_quotes

WHERE status = 'accepted' AND context = 'seller\_standing' AND product\_id IS NOT NULL

GROUP BY product\_id

HAVING COUNT(\*) > 1;





**SQL 123 - Untitled query**



\-- D24: seller self-declared estimates

ALTER TABLE shipping\_quotes

&#x20; ALTER COLUMN provider\_id DROP NOT NULL;



ALTER TABLE shipping\_quotes

&#x20; ADD COLUMN is\_seller\_estimate boolean NOT NULL DEFAULT false;



\-- Safety: a quote must have a real provider unless it's a seller estimate

ALTER TABLE shipping\_quotes

&#x20; ADD CONSTRAINT quote\_has\_provider\_or\_estimate

&#x20; CHECK (provider\_id IS NOT NULL OR is\_seller\_estimate = true);



\-- D29: at most one accepted standing quote per product, enforced at schema level

CREATE UNIQUE INDEX one\_accepted\_standing\_quote\_per\_product

&#x20; ON shipping\_quotes (product\_id)

&#x20; WHERE status = 'accepted' AND context = 'seller\_standing';





**SQL 124 - Untitled query**



SELECT id, status, is\_seller\_estimate, price\_fiat

FROM shipping\_quotes

WHERE product\_id = '6652da96-3bad-4932-8a12-e56659bc0881'

ORDER BY created\_at;





**SQL 125 - Untitled query**



SELECT id, status, context, price\_fiat

FROM shipping\_quotes

WHERE product\_id = '6652da96-3bad-4932-8a12-e56659bc0881'

AND status = 'accepted';





**SQL 126 - Untitled query**



SELECT sq.id, sq.price\_fiat, sq.estimated\_days, sq.status, sq.is\_seller\_estimate, sq.context, p.basic->>'name' AS product\_name

FROM shipping\_quotes sq

JOIN products p ON p.id = sq.product\_id

WHERE p.basic->>'name' = 'estimate test boots';





**SQL 127 - Untitled query**



SELECT id, status, context, price\_fiat, is\_seller\_estimate, valid\_until

FROM shipping\_quotes

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

ORDER BY created\_at;



**SQL 128 - Untitled query**



\-- Restore BitHaul's $15 standing quote to seller\_standing (handover says this

\-- is the canonical accepted standing quote for "custom")

UPDATE shipping\_quotes

SET context = 'seller\_standing'

WHERE id = '8a54f596-b31e-4d54-9f10-9d1ad44cfb48';



\-- Handover cleanup: remove stale buyer-RFQ accepted quotes on "custom"

DELETE FROM shipping\_quotes

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

AND status = 'accepted'

AND context = 'buyer\_rfq';



\-- Handover cleanup: close Bitty Buy's open RFQs from S35/S36 testing

UPDATE quote\_requests

SET status = 'closed'

WHERE requester\_did = 'did:rangkai:77216b3f-48bd-4c3f-ac47-6bf8f078c599'

AND status = 'open';





**SQL 129 - Untitled query**



\-- Restore BitHaul's $15 standing quote to seller\_standing

UPDATE shipping\_quotes

SET context = 'seller\_standing'

WHERE id = '8a54f596-b31e-4d54-9f10-9d1ad44cfb48';



\-- Remove stale buyer-RFQ accepted quotes on "custom" — but keep any that a

\-- real order references (they're historical order data now)

DELETE FROM shipping\_quotes

WHERE product\_id = 'bad3b0e0-5b97-413a-8c5c-cfd3812a51bd'

AND status = 'accepted'

AND context = 'buyer\_rfq'

AND id NOT IN (

&#x20; SELECT logistics\_quote\_id FROM orders WHERE logistics\_quote\_id IS NOT NULL

);



\-- Close Bitty Buy's open RFQs from S35/S36 testing

UPDATE quote\_requests

SET status = 'closed'

WHERE requester\_did = 'did:rangkai:77216b3f-48bd-4c3f-ac47-6bf8f078c599'

AND status = 'open';





**SQL 130 - R21 — derive require\_logistics\_quote from incoterm**



UPDATE products

SET require\_logistics\_quote = (incoterm IN ('DAP','DDP'));



**SQL 131 - S40 — logistics_providers schema**

SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'logistics_providers'
ORDER BY ordinal_position;


**SQL 132 - S41 — products ownership/status check**

SELECT basic->>'name' AS name, id, vendor_did, status, incoterm, created_at
FROM products
ORDER BY created_at DESC;

**SQL 133 - S41 — RFQ duplicate check (D43 baseline)**

SELECT product_id, count(*) AS rfq_count,
       count(*) FILTER (WHERE status = 'open') AS open_count,
       min(created_at) AS first, max(created_at) AS last
FROM quote_requests
WHERE target_provider_id IS NULL
GROUP BY product_id
HAVING count(*) > 1
ORDER BY rfq_count DESC;

**SQL 134 - S41 — open RFQs before D43 fix**

SELECT qr.id, qr.product_id, p.basic->>'name' AS product,
       qr.target_provider_id, qr.weight_kg, qr.status,
       qr.created_at, qr.expires_at
FROM quote_requests qr
LEFT JOIN products p ON p.id = qr.product_id
WHERE qr.status = 'open'
ORDER BY qr.product_id, qr.created_at;

**SQL 135 - S41 — B24 evidence: product logistics blob**

SELECT basic->>'name' AS name,
       logistics->'weight' AS weight,
       logistics->'dimensions' AS dimensions,
       logistics->>'originCountry' AS origin
FROM products
WHERE id = '6652da96-3bad-4932-8a12-e56659bc0881';


**SQL 136 - S43 — shipping_quotes schema (T21)**

SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'shipping_quotes' ORDER BY ordinal_position;

**SQL 137 - S44 - product_index columns, T21**

select column_name, data_type
from information_schema.columns
where table_name = 'product_index'
order by ordinal_position;

select indexname, indexdef
from pg_indexes
where tablename = 'product_index';

select tgname
from pg_trigger
where tgrelid = 'public.products'::regclass and not tgisinternal;


**SQL 138 - S45 orders and order_status_log columns**

select column_name, data_type from information_schema.columns
where table_schema='public' and table_name='escrows' order by ordinal_position;


**SQL 139 - S45 latest escrows, amount check**

select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name in ('orders','order_status_log')
order by table_name, ordinal_position;


**SQL 140 - S45 escrows columns**

select id, order_id, amount, status, held_at from escrows order by held_at desc limit 20;


**SQL 141 - S45 01 columns of order, escrow and dispute tables**

select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in ('orders','escrows','order_status_log','escrow_log','disputes','dispute_events')
order by table_name, ordinal_position;


**SQL 142 - S45 02 constraints and foreign keys**

select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition
from pg_constraint where connamespace = 'public'::regnamespace;


**SQL 143 - S45 03 triggers**

select event_object_table, trigger_name, action_timing, event_manipulation, action_statement
from information_schema.triggers where trigger_schema = 'public';



**SQL 144 - S45 04 row level security on or off per table**

select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname;


**SQL 145 - S45 05 row level security policies**

select tablename, policyname, cmd, roles, qual from pg_policies where schemaname = 'public';


**SQL 146 - S45 06 existing database functions**

select proname from pg_proc where pronamespace = 'public'::regnamespace;


**SQL 147 - S45 07 row estimates per table**

select relname, n_live_tup from pg_stat_user_tables order by relname;



**SQL 148 - 0001_mark_order_paid_with_escrow**

-- 0001_mark_order_paid_with_escrow.sql
-- S45, D71 and B52. Drafted by Claude, reviewed by Pam. NOT yet run anywhere.
--
-- One transaction (Postgres runs a function as one): the order becomes paid,
-- the status history gets its row, and the escrow is created from the order's
-- own total. All of it happens or none of it does.
--
-- Column names come from Pam's read-only queries of S45 (information_schema),
-- not from application code.
--
-- The caller computes the escrow rules and the release time, so the open
-- hold-timing decision (B33) stays out of this SQL.
--
-- Errors carry a custom SQLSTATE so the code can tell them apart:
--   RK400  the order's total is missing or not a number with a currency
--   RK404  no such order
--   RK409  the order is not in a state this function may act on, or an escrow
--          already exists for an order that is still payment_pending

create or replace function public.mark_order_paid_with_escrow(
  p_order_id     uuid,
  p_payment_id   text,
  p_changed_by   text,
  p_escrow_rules jsonb,
  p_release_at   timestamptz
)
returns jsonb
language plpgsql
set search_path = public
as $$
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
$$;

comment on function public.mark_order_paid_with_escrow(uuid, text, text, jsonb, timestamptz) is
  'D71/B52: mark a payment_pending order paid, log it, and create its escrow, in one transaction. Backend (service_role) only.';

-- Security. A function created in public is executable by everyone by default.
-- Without these lines anyone holding the public key could mark an order paid.
revoke all on function public.mark_order_paid_with_escrow(uuid, text, text, jsonb, timestamptz)
  from public, anon, authenticated;
grant execute on function public.mark_order_paid_with_escrow(uuid, text, text, jsonb, timestamptz)
  to service_role;



**SQL 149 - 0001_mark_order_paid_with_escrow.test**

-- 0001_mark_order_paid_with_escrow.test.sql
-- Manual test, run by Pam in the Supabase SQL editor AFTER the migration.
-- It uses the existing test order and changes nothing for good: the whole test
-- is one DO block that ends by raising an error on purpose, which rolls back
-- everything it did. Read the PASS / FAIL lines in the error message.
-- It needs no begin / rollback of your own.

do $test$
declare
  c_order constant uuid  := 'f0215cb7-3349-40c2-aab8-1631ef0a4e25';
  c_fn    constant text  := 'public.mark_order_paid_with_escrow(uuid,text,text,jsonb,timestamptz)';
  c_rules constant jsonb := '{"holdDuration":7,"releaseCondition":"delivery_confirmed","disputeWindow":7,"autoReleaseIfNoDispute":true}';
  v_report text := '';
  v_order  public.orders%rowtype;
  v_total  jsonb;
  v_res    jsonb;
  v_esc    public.escrows%rowtype;
  v_log    public.order_status_log%rowtype;
  v_n      int;
  v_m      int;
begin
  select * into v_order from public.orders where id = c_order;
  if not found then
    raise exception 'test order % not found: nothing was tested', c_order;
  end if;
  v_total := v_order.total;
  v_report := v_report || format(E'start: status=%s escrow_status=%s total=%s\n',
                                 v_order.status, v_order.escrow_status, v_total);

  -- A. Already done: paid and an escrow exists. Nothing may change.
  if v_order.status = 'paid' and exists (select 1 from public.escrows where order_id = c_order) then
    select count(*) into v_n from public.order_status_log where order_id = c_order;
    v_res := public.mark_order_paid_with_escrow(c_order, 'manual-test', 'system:manual-test', c_rules, now() + interval '7 days');
    select count(*) into v_m from public.order_status_log where order_id = c_order;
    v_report := v_report || format(E'%s A already done: result=%s, log rows %s -> %s\n',
      case when v_res ->> 'result' = 'already_done' and v_n = v_m then 'PASS' else 'FAIL' end,
      v_res ->> 'result', v_n, v_m);
  else
    v_report := v_report || E'SKIP A: the test order is not paid with an escrow right now\n';
  end if;

  -- Reset the test order to payment_pending (inside this rolled-back test only).
  delete from public.order_status_log where order_id = c_order;
  delete from public.escrows where order_id = c_order;
  update public.orders
     set status = 'payment_pending', payment_status = 'pending',
         escrow_status = 'none', paid_at = null
   where id = c_order;

  -- B. The main path.
  v_res := public.mark_order_paid_with_escrow(c_order, 'manual-test', 'system:manual-test', c_rules, now() + interval '7 days');
  select * into v_order from public.orders where id = c_order;
  select * into v_esc   from public.escrows where order_id = c_order;
  select * into v_log   from public.order_status_log where order_id = c_order;
  v_report := v_report || format(E'%s B result=%s\n',
    case when v_res ->> 'result' = 'paid' then 'PASS' else 'FAIL' end, v_res ->> 'result');
  v_report := v_report || format(E'%s B order: status=%s payment_status=%s escrow_status=%s paid_at set=%s\n',
    case when v_order.status = 'paid' and v_order.payment_status = 'completed'
          and v_order.escrow_status = 'held' and v_order.paid_at is not null then 'PASS' else 'FAIL' end,
    v_order.status, v_order.payment_status, v_order.escrow_status, v_order.paid_at is not null);
  v_report := v_report || format(E'%s B escrow: amount=%s status=%s held_at set=%s release set=%s\n',
    case when v_esc.amount = v_total and v_esc.status = 'held'
          and v_esc.held_at is not null and v_esc.release_scheduled_at is not null then 'PASS' else 'FAIL' end,
    v_esc.amount, v_esc.status, v_esc.held_at is not null, v_esc.release_scheduled_at is not null);
  v_report := v_report || format(E'%s B history: %s -> %s by %s, paymentId=%s\n',
    case when v_log.from_status = 'payment_pending' and v_log.to_status = 'paid'
          and v_log.changed_by = 'system:manual-test'
          and v_log.metadata ->> 'paymentId' = 'manual-test' then 'PASS' else 'FAIL' end,
    v_log.from_status, v_log.to_status, v_log.changed_by, v_log.metadata ->> 'paymentId');

  -- C. A second call changes nothing and adds no rows.
  v_res := public.mark_order_paid_with_escrow(c_order, 'manual-test-2', 'system:manual-test', c_rules, now() + interval '7 days');
  select count(*) into v_n from public.escrows where order_id = c_order;
  select count(*) into v_m from public.order_status_log where order_id = c_order;
  v_report := v_report || format(E'%s C second call: result=%s, escrows=%s, log rows=%s\n',
    case when v_res ->> 'result' = 'already_done' and v_n = 1 and v_m = 1 then 'PASS' else 'FAIL' end,
    v_res ->> 'result', v_n, v_m);

  -- D. An order that is not payment_pending is refused.
  update public.orders set status = 'confirmed' where id = c_order;
  delete from public.escrows where order_id = c_order;
  begin
    perform public.mark_order_paid_with_escrow(c_order, 'manual-test-3', 'system:manual-test', c_rules, now());
    v_report := v_report || E'FAIL D confirmed order: no error\n';
  exception when sqlstate 'RK409' then
    v_report := v_report || E'PASS D confirmed order refused (RK409)\n';
  end;

  -- E. An order without a valid total never gets an escrow (the B52 failure).
  update public.orders set status = 'payment_pending', total = '{}'::jsonb where id = c_order;
  begin
    perform public.mark_order_paid_with_escrow(c_order, 'manual-test-4', 'system:manual-test', c_rules, now());
    v_report := v_report || E'FAIL E empty total: no error\n';
  exception when sqlstate 'RK400' then
    select count(*) into v_n from public.escrows where order_id = c_order;
    select * into v_order from public.orders where id = c_order;
    v_report := v_report || format(E'%s E empty total refused (RK400), escrows=%s, status still %s\n',
      case when v_n = 0 and v_order.status = 'payment_pending' then 'PASS' else 'FAIL' end,
      v_n, v_order.status);
  end;

  -- F. Atomic rollback: an escrow already exists for a payment_pending order.
  update public.orders set status = 'payment_pending', total = v_total where id = c_order;
  delete from public.escrows where order_id = c_order;
  insert into public.escrows (order_id, amount, status, rules, held_at)
    values (c_order, '{}'::jsonb, 'held', '{}'::jsonb, now());
  begin
    perform public.mark_order_paid_with_escrow(c_order, 'manual-test-5', 'system:manual-test', c_rules, now());
    v_report := v_report || E'FAIL F existing escrow: no error\n';
  exception when sqlstate 'RK409' then
    select * into v_order from public.orders where id = c_order;
    select count(*) into v_n from public.order_status_log where order_id = c_order and metadata ->> 'paymentId' = 'manual-test-5';
    v_report := v_report || format(E'%s F existing escrow refused (RK409); order status=%s, history rows from this call=%s (both must be untouched)\n',
      case when v_order.status = 'payment_pending' and v_n = 0 then 'PASS' else 'FAIL' end,
      v_order.status, v_n);
  end;

  -- G. Unknown order.
  begin
    perform public.mark_order_paid_with_escrow('00000000-0000-0000-0000-000000000000', 'x', 'system:manual-test', c_rules, now());
    v_report := v_report || E'FAIL G unknown order: no error\n';
  exception when sqlstate 'RK404' then
    v_report := v_report || E'PASS G unknown order refused (RK404)\n';
  end;

  -- H. Who may call it.
  v_report := v_report || format(E'%s H execute: anon=%s authenticated=%s PUBLIC=%s service_role=%s\n',
    case when not has_function_privilege('anon', c_fn, 'execute')
          and not has_function_privilege('authenticated', c_fn, 'execute')
          and not exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                           where p.oid = c_fn::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE')
          and has_function_privilege('service_role', c_fn, 'execute') then 'PASS' else 'FAIL' end,
    has_function_privilege('anon', c_fn, 'execute'),
    has_function_privilege('authenticated', c_fn, 'execute'),
    exists (select 1 from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
             where p.oid = c_fn::regprocedure and a.grantee = 0 and a.privilege_type = 'EXECUTE'),
    has_function_privilege('service_role', c_fn, 'execute'));

  -- I. search_path is pinned.
  v_report := v_report || format(E'%s I search_path pinned: %s\n',
    case when exists (select 1 from pg_proc where oid = c_fn::regprocedure and 'search_path=public' = any (proconfig))
         then 'PASS' else 'FAIL' end,
    (select proconfig::text from pg_proc where oid = c_fn::regprocedure));

  raise exception E'TEST FINISHED, everything rolled back on purpose. Results:\n%', v_report;
end
$test$;




**SQL 150 - S45 DB 8 grants on tables**

select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon','authenticated','service_role','PUBLIC')
group by table_name, grantee order by table_name, grantee;



**SQL 151 - S45 DB 9 indexes**

select tablename, indexname, indexdef from pg_indexes where schemaname = 'public' order by 1, 2;


**SQL 152 - S45 DB 10 exact row counts**

select table_name,
  (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text::int as exact_rows
from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1;


**SQL 153 - S45 DB 11 function grants**

select p.proname, pg_get_function_identity_arguments(p.oid) as args, p.prosecdef as security_definer, p.proacl
from pg_proc p where p.pronamespace = 'public'::regnamespace;


**SQL 154 - S45 DB 2b foreign keys**

select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid) as def
from pg_constraint
where contype = 'f' and connamespace = 'public'::regnamespace
order by 1, 2;



**SQL 155 - S45 DB 8b anon and authenticated grants, one row per table**

select table_name,
       string_agg(privilege_type, ',' order by privilege_type) filter (where grantee = 'anon') as anon,
       string_agg(privilege_type, ',' order by privilege_type) filter (where grantee = 'authenticated') as authenticated
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
group by table_name
order by table_name;


**SQL 156 - S45 DB 9b unique indexes only**

select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public' and indexdef like '%UNIQUE%'
order by 1, 2;



**SQL 157 - S45 DB 12 policies in full**

select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
order by 1, 2;

**SQL 158 - 0002_lock_down_public_schema.check**

-- 0002_lock_down_public_schema.sql   (S45, B55)
-- Closes the public Supabase API: anyone holding the anon key can no longer read or write
-- any table, or run any function, in schema public. The backend is unaffected: it connects
-- as service_role, which bypasses row-level security and keeps its own grants.
-- Safe to run twice. Changes no data, no table structure, no policy.

do $$
declare r record;
begin
  -- 1. Row-level security on for every ordinary and partitioned table in public
  --    (skips tables that belong to an extension).
  for r in
    select c.oid::regclass as tbl
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
  loop
    execute format('alter table %s enable row level security', r.tbl);
  end loop;
end $$;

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



**SQL 159 - 0002_lock_down_public_schema.check.sql**

-- 0002 check (S45). READ-ONLY: changes nothing. Run it BEFORE the migration to see FAIL lines,
-- and AFTER it: every line must say PASS.
-- Later, a table created after 0002 starts with row-level security off (but with no anon access);
-- this check will then show FAIL on the first line until that table gets 'enable row level security'.
select 'tables with row-level security off' as check_name,
       count(*) as found, 'must be 0' as expected,
       case when count(*) = 0 then 'PASS' else 'FAIL' end as result
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity
union all
select 'table privileges held by anon or authenticated', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon','authenticated')
union all
select 'functions anon, authenticated or PUBLIC can execute', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and (has_function_privilege('anon', p.oid, 'execute')
    or has_function_privilege('authenticated', p.oid, 'execute'))
union all
select 'tables service_role cannot read', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','p')
  and not has_table_privilege('service_role', c.oid, 'select, insert, update, delete')
union all
select 'functions service_role cannot execute', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and not has_function_privilege('service_role', p.oid, 'execute')
union all
select 'default privileges still granting anon or authenticated', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace,
     lateral aclexplode(d.defaclacl) a
where n.nspname = 'public'
  and a.grantee in ('anon'::regrole::oid, 'authenticated'::regrole::oid)
order by 1;



**SQL 160 - S45 B55 default privileges owners (read-only)**

select pg_get_userbyid(d.defaclrole) as creator,
       n.nspname as schema,
       d.defaclobjtype as object_type,
       pg_get_userbyid(a.grantee) as grantee,
       a.privilege_type
from pg_default_acl d
join pg_namespace n on n.oid = d.defaclnamespace,
     lateral aclexplode(d.defaclacl) a
where n.nspname = 'public'
  and a.grantee in ('anon'::regrole::oid, 'authenticated'::regrole::oid)
order by 1, 3, 4, 5;


**SQL 161 - 0002_lock_down_public_schema.check.sql**

-- 0002 check (S45). READ-ONLY: changes nothing. Run it BEFORE the migration to see FAIL lines,
-- and AFTER it: every line must say PASS.
-- Known limit (S45): Supabase does not let postgres change the default privileges of its internal
-- role supabase_admin (error 42501), so those are not counted here. They only matter for objects
-- that supabase_admin itself creates; the dashboard and SQL editor create objects as postgres.
-- Later, a table created after 0002 starts with row-level security off (but with no anon access);
-- this check will then show FAIL on the first line until that table gets 'enable row level security'.
select 'tables with row-level security off' as check_name,
       count(*) as found, 'must be 0' as expected,
       case when count(*) = 0 then 'PASS' else 'FAIL' end as result
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity
union all
select 'table privileges held by anon or authenticated', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon','authenticated')
union all
select 'functions anon, authenticated or PUBLIC can execute', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and (has_function_privilege('anon', p.oid, 'execute')
    or has_function_privilege('authenticated', p.oid, 'execute'))
union all
select 'tables service_role cannot read', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','p')
  and not has_table_privilege('service_role', c.oid, 'select, insert, update, delete')
union all
select 'functions service_role cannot execute', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and not has_function_privilege('service_role', p.oid, 'execute')
union all
select 'default privileges of role postgres still granting anon or authenticated', count(*), 'must be 0',
       case when count(*) = 0 then 'PASS' else 'FAIL' end
from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace,
     lateral aclexplode(d.defaclacl) a
where n.nspname = 'public'
  and d.defaclrole = 'postgres'::regrole::oid
  and a.grantee in ('anon'::regrole::oid, 'authenticated'::regrole::oid)
order by 1;


**SQL 162 - S45 smoke find payment_pending orders**

select id, order_number, status, buyer_did, total, created_at
from orders
where status = 'payment_pending'
order by created_at desc
limit 5;

**SQL 163 - Save it as S45 smoke check latest order**

select from_status, to_status, changed_by, reason, metadata, timestamp
from order_status_log
where order_id = 'e1016ba3-c2e5-4b5c-b4b2-855bbd229e68'
order by timestamp;


**SQL 164 - Save it as S45 smoke check latest order**

select o.order_number, o.status, o.payment_status, o.escrow_status, o.paid_at,
       e.status as escrow_row_status, e.amount, e.held_at, e.release_scheduled_at
from orders o left join escrows e on e.order_id = o.id
where o.id = 'e1016ba3-c2e5-4b5c-b4b2-855bbd229e68';


**SQL 165 - S45 D70 migration 0003 resolve_dispute (RUN)**

select o.order_number, o.status, o.payment_status, o.escrow_status, o.paid_at,
       e.status as escrow_row_status, e.amount, e.held_at, e.release_scheduled_at
from orders o left join escrows e on e.order_id = o.id
where o.id = 'e1016ba3-c2e5-4b5c-b4b2-855bbd229e68';


**SQL 166 - S45 D70 migration 0003 resolve_dispute (RUN)**

-- 0003_resolve_dispute_with_escrow.sql   (S45, D70, function 2 of 3)
-- Resolves a dispute and settles the order and its escrow in ONE transaction: either every
-- write below happens or none does. Replaces DisputeService.resolveDispute + executeResolution,
-- which wrote five tables in separate calls and ignored most errors.
--
-- Writes: disputes, dispute_events, escrows, escrow_log, orders, order_status_log.
-- Reproduces today's behaviour (D60 rebuilds disputes later): full_refund and partial_refund
-- mark the order 'refunded' and the escrow refunded; no_refund and vendor_wins mark the order
-- 'completed' and the escrow released. partial_refund still only FLAGS the split as manual
-- (the 'resolved' dispute event carries metadata manual_split_required = true); no money is moved
-- by this function or by the code. (The old code tried to write a separate 'partial_refund_pending'
-- event, but the live table's check constraint valid_event_type refuses that type, and the error was
-- ignored, so the flag was never recorded.)
--
-- Errors (SQLSTATE): RK400 bad input, RK404 no such dispute / order / escrow,
-- RK409 wrong state (order not 'disputed', dispute closed or resolved differently,
-- escrow already settled).
-- Repeat call with the same resolution on a resolved dispute: returns 'already_done', changes nothing.

create or replace function public.resolve_dispute_with_escrow(
  p_dispute_id  uuid,
  p_resolution  text,
  p_reason      text,
  p_resolved_by text)
returns jsonb
language plpgsql
set search_path = public
as $$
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
$$;

revoke all on function public.resolve_dispute_with_escrow(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.resolve_dispute_with_escrow(uuid,text,text,text) to service_role;



**SQL 167 - S45 D70 test 0003 (rolls back)**

-- Manual test for 0003_resolve_dispute_with_escrow.sql (S45, D70). Run it AFTER the migration.
-- It builds its own throw-away orders, escrows and disputes by copying the test order inside one
-- transaction, and ends with a deliberate error so EVERYTHING is rolled back: nothing is left
-- behind. The "error" message is the report: every line must start with PASS.

create or replace function pg_temp.mk_case(p_order_status text, p_with_escrow boolean,
                                           p_escrow_status text, p_dispute_status text)
returns uuid language plpgsql as $f$
declare v_order uuid := gen_random_uuid(); v_dispute uuid := gen_random_uuid(); r public.orders%rowtype;
begin
  select * into r from public.orders where id = 'f0215cb7-3349-40c2-aab8-1631ef0a4e25';
  r.id := v_order; r.order_number := 'TEST-' || v_order; r.status := p_order_status;
  r.escrow_status := 'held'; r.logistics_quote_id := null; r.completed_at := null;
  insert into public.orders select (r).*;
  if p_with_escrow then
    insert into public.escrows (order_id, amount, status, rules, held_at)
      values (v_order, r.total, p_escrow_status, '{}'::jsonb, now());
  end if;
  insert into public.disputes (id, dispute_number, order_id, buyer_did, vendor_did, dispute_type, description, status)
    values (v_dispute, 'DIS-TEST-' || v_dispute, v_order, r.buyer_did, r.vendor_did, 'non_receipt', 'test', p_dispute_status);
  return v_dispute;
end $f$;

do $$
declare
  out text := '';
  d uuid; o uuid; res jsonb; st text;
  v_state text; n int;
  ok boolean;
begin

  -- A unknown dispute
  begin perform public.resolve_dispute_with_escrow(gen_random_uuid(),'full_refund','r','arb');
    out := out || E'FAIL A unknown dispute accepted\n';
  exception when others then
    out := out || case when sqlstate='RK404' then E'PASS A unknown dispute refused (RK404)\n' else format(E'FAIL A got %s\n', sqlstate) end;
  end;

  -- B bad input
  d := pg_temp.mk_case('disputed', true, 'disputed', 'open');
  begin perform public.resolve_dispute_with_escrow(d,'give_money_back','r','arb'); out := out || E'FAIL B bad resolution accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B bad resolution refused (RK400)\n' else format(E'FAIL B resolution got %s\n', sqlstate) end; end;
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','  ','arb'); out := out || E'FAIL B blank reason accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B blank reason refused (RK400)\n' else format(E'FAIL B reason got %s\n', sqlstate) end; end;
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','r',''); out := out || E'FAIL B blank resolved_by accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B blank resolved_by refused (RK400)\n' else format(E'FAIL B resolved_by got %s\n', sqlstate) end; end;

  -- C order not disputed
  d := pg_temp.mk_case('delivered', true, 'held', 'open');
  select order_id into o from public.disputes where id = d;
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','r','arb'); out := out || E'FAIL C accepted an order that is not disputed\n';
  exception when others then
    select status into st from public.disputes where id = d;
    select count(*) into n from public.dispute_events where dispute_id = d;
    out := out || case when sqlstate='RK409' and st='open' and n=0 and (select status from public.orders where id=o)='delivered'
      then E'PASS C order not disputed refused (RK409), nothing changed\n' else format(E'FAIL C state=%s dispute=%s events=%s\n', sqlstate, st, n) end;
  end;

  -- D no escrow
  d := pg_temp.mk_case('disputed', false, null, 'open');
  select order_id into o from public.disputes where id = d;
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','r','arb'); out := out || E'FAIL D resolved with no escrow\n';
  exception when others then
    select status into st from public.disputes where id = d;
    out := out || case when sqlstate='RK404' and st='open' and (select status from public.orders where id=o)='disputed'
      then E'PASS D no escrow refused (RK404), nothing changed\n' else format(E'FAIL D state=%s dispute=%s\n', sqlstate, st) end;
  end;

  -- E escrow already released
  d := pg_temp.mk_case('disputed', true, 'released', 'open');
  select order_id into o from public.disputes where id = d;
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','r','arb'); out := out || E'FAIL E settled an already released escrow\n';
  exception when others then
    select status into st from public.disputes where id = d;
    out := out || case when sqlstate='RK409' and st='open' and (select status from public.escrows where order_id=o)='released'
      then E'PASS E settled escrow refused (RK409), nothing changed\n' else format(E'FAIL E state=%s\n', sqlstate) end;
  end;

  -- F closed dispute
  d := pg_temp.mk_case('disputed', true, 'disputed', 'closed');
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','r','arb'); out := out || E'FAIL F closed dispute accepted\n';
  exception when others then out := out || case when sqlstate='RK409' then E'PASS F closed dispute refused (RK409)\n' else format(E'FAIL F got %s\n', sqlstate) end; end;

  begin
  -- G full_refund, the happy path
  d := pg_temp.mk_case('disputed', true, 'disputed', 'open');
  select order_id into o from public.disputes where id = d;
  res := public.resolve_dispute_with_escrow(d,'full_refund','item never arrived','did:rangkai:arbiter-1');
  out := out || case when res->>'result'='resolved' then E'PASS G result=resolved\n' else format(E'FAIL G result %s\n', res) end;
  out := out || case when (select status||'/'||resolution||'/'||resolution_reason||'/'||(resolved_at is not null) from public.disputes where id=d)
      = 'resolved/full_refund/item never arrived/true' then E'PASS G dispute resolved with resolution, reason and time\n' else E'FAIL G dispute row\n' end;
  out := out || case when (select count(*) from public.dispute_events where dispute_id=d and event_type='resolved' and actor_did='did:rangkai:arbiter-1')=1
      and (select count(*) from public.dispute_events where dispute_id=d)=1 then E'PASS G one dispute event, actor = the arbiter\n' else E'FAIL G dispute events\n' end;
  out := out || case when (select status||'/'||(refunded_at is not null)||'/'||(released_at is null) from public.escrows where order_id=o)='refunded/true/true'
      then E'PASS G escrow refunded, refunded_at set\n' else E'FAIL G escrow row\n' end;
  out := out || case when (select count(*) from public.escrow_log l join public.escrows e on e.id=l.escrow_id where e.order_id=o and l.action='refunded')=1
      then E'PASS G one escrow_log row\n' else E'FAIL G escrow_log\n' end;
  out := out || case when (select status||'/'||escrow_status||'/'||(completed_at is null) from public.orders where id=o)='refunded/refunded/true'
      then E'PASS G order refunded, escrow_status refunded\n' else E'FAIL G order row\n' end;
  out := out || case when (select count(*) from public.order_status_log where order_id=o and from_status='disputed' and to_status='refunded' and changed_by='did:rangkai:arbiter-1' and metadata->>'disputeId'=d::text)=1
      and (select count(*) from public.order_status_log where order_id=o)=1 then E'PASS G one history row disputed -> refunded by the arbiter\n' else E'FAIL G history\n' end;

  -- H repeat, same resolution
  res := public.resolve_dispute_with_escrow(d,'full_refund','item never arrived','did:rangkai:arbiter-1');
  out := out || case when res->>'result'='already_done'
      and (select count(*) from public.dispute_events where dispute_id=d)=1
      and (select count(*) from public.order_status_log where order_id=o)=1
      and (select count(*) from public.escrow_log l join public.escrows e on e.id=l.escrow_id where e.order_id=o)=1
      then E'PASS H repeat = already_done, no new rows\n' else format(E'FAIL H %s\n', res) end;

  -- I repeat, different resolution
  begin perform public.resolve_dispute_with_escrow(d,'vendor_wins','r','arb'); out := out || E'FAIL I changed an existing resolution\n';
  exception when others then out := out || case when sqlstate='RK409' then E'PASS I different resolution on a resolved dispute refused (RK409)\n' else format(E'FAIL I got %s\n', sqlstate) end; end;
  exception when others then out := out || format(E'FAIL G-I stopped with %s: %s\n', sqlstate, sqlerrm); end;

  begin
  -- J vendor_wins and K no_refund: order completed, escrow released
  d := pg_temp.mk_case('disputed', true, 'disputed', 'open');
  select order_id into o from public.disputes where id = d;
  perform public.resolve_dispute_with_escrow(d,'vendor_wins','goods were delivered','did:rangkai:arbiter-1');
  out := out || case when (select status||'/'||escrow_status||'/'||(completed_at is not null) from public.orders where id=o)='completed/released/true'
      and (select status||'/'||(released_at is not null)||'/'||(refunded_at is null) from public.escrows where order_id=o)='released/true/true'
      then E'PASS J vendor_wins: order completed, escrow released\n' else E'FAIL J\n' end;
  d := pg_temp.mk_case('disputed', true, 'held', 'open');
  select order_id into o from public.disputes where id = d;
  perform public.resolve_dispute_with_escrow(d,'no_refund','no fault found','did:rangkai:arbiter-1');
  out := out || case when (select status from public.orders where id=o)='completed' and (select status from public.escrows where order_id=o)='released'
      then E'PASS K no_refund on an escrow that was still held: order completed, escrow released\n' else E'FAIL K\n' end;
  exception when others then out := out || format(E'FAIL J-K stopped with %s: %s\n', sqlstate, sqlerrm); end;

  -- L partial_refund: refunded, and the manual-split flag is recorded on the 'resolved' event
  begin
    d := pg_temp.mk_case('disputed', true, 'disputed', 'open');
    select order_id into o from public.disputes where id = d;
    perform public.resolve_dispute_with_escrow(d,'partial_refund','half damaged','system:dispute');
    out := out || case when (select status from public.orders where id=o)='refunded'
        and (select count(*) from public.dispute_events where dispute_id=d)=1
        and (select count(*) from public.dispute_events where dispute_id=d and event_type='resolved' and metadata->>'manual_split_required'='true')=1
        then E'PASS L partial_refund: refunded and flagged for a manual split\n' else E'FAIL L\n' end;
  exception when others then out := out || format(E'FAIL L stopped with %s: %s\n', sqlstate, sqlerrm); end;

  -- M all or nothing: make the LAST write fail and check that none of the earlier writes survive
  d := pg_temp.mk_case('disputed', true, 'disputed', 'open');
  select order_id into o from public.disputes where id = d;
  execute 'create function public.zz_fail() returns trigger language plpgsql as $t$ begin raise exception ''forced failure'' using errcode = ''RK999''; end $t$';
  execute 'create trigger zz_fail before insert on public.order_status_log for each row execute function public.zz_fail()';
  begin perform public.resolve_dispute_with_escrow(d,'full_refund','r','arb'); out := out || E'FAIL M forced failure was not raised\n';
  exception when others then
    out := out || case when sqlstate='RK999'
      and (select status from public.disputes where id=d)='open'
      and (select count(*) from public.dispute_events where dispute_id=d)=0
      and (select status from public.escrows where order_id=o)='disputed'
      and (select count(*) from public.escrow_log l join public.escrows e on e.id=l.escrow_id where e.order_id=o)=0
      and (select status from public.orders where id=o)='disputed'
      then E'PASS M a failure in the last write undid every earlier write\n' else format(E'FAIL M partial write survived (%s)\n', sqlstate) end;
  end;
  execute 'drop trigger zz_fail on public.order_status_log';
  execute 'drop function public.zz_fail()';

  -- N grants, O search_path
  out := out || format(E'%s N execute: anon=%s authenticated=%s service_role=%s\n',
    case when not has_function_privilege('anon','public.resolve_dispute_with_escrow(uuid,text,text,text)','execute')
          and not has_function_privilege('authenticated','public.resolve_dispute_with_escrow(uuid,text,text,text)','execute')
          and has_function_privilege('service_role','public.resolve_dispute_with_escrow(uuid,text,text,text)','execute') then 'PASS' else 'FAIL' end,
    has_function_privilege('anon','public.resolve_dispute_with_escrow(uuid,text,text,text)','execute'),
    has_function_privilege('authenticated','public.resolve_dispute_with_escrow(uuid,text,text,text)','execute'),
    has_function_privilege('service_role','public.resolve_dispute_with_escrow(uuid,text,text,text)','execute'));
  out := out || case when (select proconfig::text from pg_proc where proname='resolve_dispute_with_escrow')='{search_path=public}'
      then E'PASS O search_path pinned\n' else E'FAIL O search_path\n' end;

  raise exception E'TEST FINISHED, everything rolled back on purpose. Results:\n%', out;
end $$;



**SQL 168 - S45 DB 13 check constraints**

select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid) as def
from pg_constraint
where contype = 'c' and connamespace = 'public'::regnamespace
order by 1, 2;


**SQL 169 - S45 D70 migration 0004 open_dispute (RUN)**
-- 0004_open_dispute_with_escrow.sql   (S45, D70, function 3 of 3)
-- Opens a dispute and freezes the order and its escrow in ONE transaction: either every write
-- below happens or none does. Replaces DisputeService.openDispute + pauseEscrow, which wrote
-- five tables in separate calls and ignored most errors.
--
-- Writes: disputes, orders, order_status_log, escrows, escrow_log, dispute_events.
-- The caller passes the dispute number (keeps today's DIS-<time>-<random> format; the unique
-- index on dispute_number rejects a clash) and the window in hours (today 72; B33 will change
-- the setting, not this function).
--
-- Errors (SQLSTATE): RK400 bad input; RK403 caller is not the order's buyer;
-- RK404 no such order / no escrow; RK409 wrong state (order not 'delivered', window expired,
-- a dispute already exists for the order, escrow not 'held').
-- No idempotent "already done": a second call for the same order is refused (RK409).

create or replace function public.open_dispute_with_escrow(
  p_order_id       uuid,
  p_buyer_did      text,
  p_dispute_type   text,
  p_description    text,
  p_evidence       jsonb,
  p_dispute_number text,
  p_window_hours   integer,
  p_vendor_due_at  timestamptz)
returns jsonb
language plpgsql
set search_path = public
as $$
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
$$;

revoke all on function public.open_dispute_with_escrow(uuid,text,text,text,jsonb,text,integer,timestamptz) from public, anon, authenticated;
grant execute on function public.open_dispute_with_escrow(uuid,text,text,text,jsonb,text,integer,timestamptz) to service_role;


**SQL 170 - S45 D70 test 0004 (rolls back)**

-- Manual test for 0004_open_dispute_with_escrow.sql (S45, D70). Run it AFTER the migration
-- (and after 0003, which its last check uses). It builds throw-away orders and escrows by copying
-- the test order inside one transaction and ends with a deliberate error, so EVERYTHING is rolled
-- back: nothing is left behind. The "error" message is the report: every line must say PASS.

create or replace function pg_temp.mk_order(p_status text, p_with_escrow boolean, p_escrow_status text,
                                            p_delivered_at timestamptz)
returns uuid language plpgsql as $f$
declare v_order uuid := gen_random_uuid(); r public.orders%rowtype;
begin
  select * into r from public.orders where id = 'f0215cb7-3349-40c2-aab8-1631ef0a4e25';
  r.id := v_order; r.order_number := 'TEST-' || v_order; r.status := p_status;
  r.escrow_status := 'held'; r.logistics_quote_id := null; r.delivered_at := p_delivered_at; r.completed_at := null;
  insert into public.orders select (r).*;
  if p_with_escrow then
    insert into public.escrows (order_id, amount, status, rules, held_at)
      values (v_order, r.total, p_escrow_status, '{}'::jsonb, now());
  end if;
  return v_order;
end $f$;

do $$
declare
  out text := '';
  o uuid; res jsonb; buyer text; d uuid; cnt int;
  fn text := 'public.open_dispute_with_escrow(uuid,text,text,text,jsonb,text,integer,timestamptz)';
begin
  select buyer_did into buyer from public.orders where id = 'f0215cb7-3349-40c2-aab8-1631ef0a4e25';

  -- A unknown order
  begin perform public.open_dispute_with_escrow(gen_random_uuid(), buyer, 'quality', 'x', '{}', 'DIS-T-A', 72, now()+interval '48 hours');
    out := out || E'FAIL A unknown order accepted\n';
  exception when others then out := out || case when sqlstate='RK404' then E'PASS A unknown order refused (RK404)\n' else format(E'FAIL A got %s\n', sqlstate) end; end;

  -- B bad input
  o := pg_temp.mk_order('delivered', true, 'held', now());
  begin perform public.open_dispute_with_escrow(o, buyer, 'refund_me', 'x', '{}', 'DIS-T-B1', 72, now()+interval '48 hours'); out := out || E'FAIL B bad type accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B bad dispute type refused (RK400)\n' else format(E'FAIL B type got %s\n', sqlstate) end; end;
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', '  ', '{}', 'DIS-T-B2', 72, now()+interval '48 hours'); out := out || E'FAIL B blank description accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B blank description refused (RK400)\n' else format(E'FAIL B desc got %s\n', sqlstate) end; end;
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', '', 72, now()+interval '48 hours'); out := out || E'FAIL B blank number accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B blank dispute number refused (RK400)\n' else format(E'FAIL B number got %s\n', sqlstate) end; end;
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-B4', 0, now()+interval '48 hours'); out := out || E'FAIL B zero window accepted\n';
  exception when others then out := out || case when sqlstate='RK400' then E'PASS B zero window refused (RK400)\n' else format(E'FAIL B window got %s\n', sqlstate) end; end;

  -- C not the buyer (the vendor, and a stranger)
  begin perform public.open_dispute_with_escrow(o, (select vendor_did from public.orders where id=o), 'quality', 'x', '{}', 'DIS-T-C', 72, now()+interval '48 hours'); out := out || E'FAIL C the vendor opened a dispute\n';
  exception when others then
    out := out || case when sqlstate='RK403' and (select status from public.orders where id=o)='delivered' and (select count(*) from public.disputes where order_id=o)=0
      then E'PASS C only the buyer can open (RK403), nothing changed\n' else format(E'FAIL C got %s\n', sqlstate) end; end;

  -- D order not delivered
  o := pg_temp.mk_order('shipped', true, 'held', null);
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-D', 72, now()+interval '48 hours'); out := out || E'FAIL D disputed an order that is not delivered\n';
  exception when others then out := out || case when sqlstate='RK409' and (select status from public.orders where id=o)='shipped' then E'PASS D order not delivered refused (RK409), nothing changed\n' else format(E'FAIL D got %s\n', sqlstate) end; end;

  -- E window expired
  o := pg_temp.mk_order('delivered', true, 'held', now() - interval '73 hours');
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-E', 72, now()+interval '48 hours'); out := out || E'FAIL E expired window accepted\n';
  exception when others then out := out || case when sqlstate='RK409' and (select count(*) from public.disputes where order_id=o)=0 then E'PASS E window expired refused (RK409)\n' else format(E'FAIL E got %s\n', sqlstate) end; end;
  -- ... and the same order is fine with a longer window (the window is the caller's setting)
  begin
    res := public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-E2', 168, now()+interval '48 hours');
    out := out || case when res->>'result'='opened' then E'PASS E the same order opens with a 168-hour window\n' else E'FAIL E2\n' end;
  exception when others then out := out || format(E'FAIL E2 stopped with %s: %s\n', sqlstate, sqlerrm); end;

  -- F no escrow, G escrow not held
  o := pg_temp.mk_order('delivered', false, null, now());
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-F', 72, now()+interval '48 hours'); out := out || E'FAIL F opened with no escrow\n';
  exception when others then out := out || case when sqlstate='RK404' and (select status from public.orders where id=o)='delivered' then E'PASS F no escrow refused (RK404), nothing changed\n' else format(E'FAIL F got %s\n', sqlstate) end; end;
  o := pg_temp.mk_order('delivered', true, 'released', now());
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-G', 72, now()+interval '48 hours'); out := out || E'FAIL G opened on a released escrow\n';
  exception when others then out := out || case when sqlstate='RK409' and (select status from public.orders where id=o)='delivered' then E'PASS G escrow not held refused (RK409), nothing changed\n' else format(E'FAIL G got %s\n', sqlstate) end; end;

  -- H happy path
  begin
    o := pg_temp.mk_order('delivered', true, 'held', now() - interval '10 hours');
    res := public.open_dispute_with_escrow(o, buyer, 'non_receipt', 'box was empty', '{"photos":2}', 'DIS-T-H', 72, now()+interval '48 hours');
    d := (res->>'dispute_id')::uuid;
    out := out || case when res->>'result'='opened' then E'PASS H result=opened\n' else format(E'FAIL H result %s\n', res) end;
    out := out || case when (select status||'/'||dispute_type||'/'||buyer_did||'/'||dispute_number||'/'||(evidence->>'photos') from public.disputes where id=d)
        = 'awaiting_vendor/non_receipt/'||buyer||'/DIS-T-H/2' and (select vendor_did from public.disputes where id=d)=(select vendor_did from public.orders where id=o)
        then E'PASS H dispute row: awaiting_vendor, vendor taken from the order, evidence kept\n' else E'FAIL H dispute row\n' end;
    out := out || case when (select status||'/'||escrow_status from public.orders where id=o)='disputed/disputed' then E'PASS H order disputed, escrow_status disputed\n' else E'FAIL H order row\n' end;
    out := out || case when (select status||'/'||dispute_id from public.escrows where order_id=o)='disputed/'||d::text then E'PASS H escrow disputed and linked to the dispute\n' else E'FAIL H escrow row\n' end;
    out := out || case when (select count(*) from public.escrow_log l join public.escrows e on e.id=l.escrow_id where e.order_id=o and l.action='disputed')=1 then E'PASS H one escrow_log row\n' else E'FAIL H escrow_log\n' end;
    out := out || case when (select count(*) from public.order_status_log where order_id=o and from_status='delivered' and to_status='disputed' and changed_by=buyer)=1 and (select count(*) from public.order_status_log where order_id=o)=1 then E'PASS H one history row delivered -> disputed by the buyer\n' else E'FAIL H history\n' end;
    out := out || case when (select count(*) from public.dispute_events where dispute_id=d and event_type='opened' and actor_did=buyer)=1 and (select count(*) from public.dispute_events where dispute_id=d)=1 then E'PASS H one dispute event "opened", actor = the buyer\n' else E'FAIL H events\n' end;

    -- I a second dispute for the same order is refused
    begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'again', '{}', 'DIS-T-I', 72, now()+interval '48 hours'); out := out || E'FAIL I second dispute accepted\n';
    exception when others then out := out || case when sqlstate='RK409' and (select count(*) from public.disputes where order_id=o)=1 then E'PASS I second dispute for the same order refused (RK409)\n' else format(E'FAIL I got %s\n', sqlstate) end; end;

    -- N the full flow: the dispute just opened can be resolved by function 2
    res := public.resolve_dispute_with_escrow(d, 'full_refund', 'box was empty', 'did:rangkai:arbiter-1');
    out := out || case when res->>'result'='resolved' and (select status from public.orders where id=o)='refunded' and (select status from public.escrows where order_id=o)='refunded'
        then E'PASS N open then resolve: order refunded, escrow refunded\n' else format(E'FAIL N %s\n', res) end;
  exception when others then out := out || format(E'FAIL H-N stopped with %s: %s\n', sqlstate, sqlerrm); end;

  -- I2 an existing dispute row blocks a new one even when the order and escrow still look openable
  o := pg_temp.mk_order('delivered', true, 'held', now());
  insert into public.disputes (dispute_number, order_id, buyer_did, vendor_did, dispute_type, description, status)
    select 'DIS-T-I2', o, buyer_did, vendor_did, 'other', 'earlier', 'open' from public.orders where id = o;
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-I3', 72, now()+interval '48 hours'); out := out || E'FAIL I2 a second dispute row was created\n';
  exception when others then out := out || case when sqlstate='RK409' and (select count(*) from public.disputes where order_id=o)=1 and (select status from public.escrows where order_id=o)='held'
      then E'PASS I2 an existing dispute row blocks a new one (RK409)\n' else format(E'FAIL I2 got %s\n', sqlstate) end; end;

  -- J duplicate dispute number: refused, nothing changed
  o := pg_temp.mk_order('delivered', true, 'held', now());
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-H', 72, now()+interval '48 hours'); out := out || E'FAIL J duplicate dispute number accepted\n';
  exception when others then out := out || case when sqlstate='23505' and (select status from public.orders where id=o)='delivered' and (select status from public.escrows where order_id=o)='held'
      then E'PASS J duplicate dispute number refused (23505), nothing changed\n' else format(E'FAIL J got %s\n', sqlstate) end; end;

  -- K all or nothing: make the LAST write fail, check that no earlier write survives
  o := pg_temp.mk_order('delivered', true, 'held', now());
  execute 'create function public.zz_fail() returns trigger language plpgsql as $t$ begin raise exception ''forced failure'' using errcode = ''RK999''; end $t$';
  execute 'create trigger zz_fail before insert on public.dispute_events for each row execute function public.zz_fail()';
  begin perform public.open_dispute_with_escrow(o, buyer, 'quality', 'x', '{}', 'DIS-T-K', 72, now()+interval '48 hours'); out := out || E'FAIL K forced failure was not raised\n';
  exception when others then
    out := out || case when sqlstate='RK999'
      and (select count(*) from public.disputes where order_id=o)=0
      and (select status||'/'||escrow_status from public.orders where id=o)='delivered/held'
      and (select status from public.escrows where order_id=o)='held'
      and (select count(*) from public.escrow_log l join public.escrows e on e.id=l.escrow_id where e.order_id=o)=0
      and (select count(*) from public.order_status_log where order_id=o)=0
      then E'PASS K a failure in the last write undid every earlier write\n' else format(E'FAIL K partial write survived (%s)\n', sqlstate) end;
  end;
  execute 'drop trigger zz_fail on public.dispute_events';
  execute 'drop function public.zz_fail()';

  -- L grants, M search_path
  out := out || format(E'%s L execute: anon=%s authenticated=%s service_role=%s\n',
    case when not has_function_privilege('anon', fn, 'execute') and not has_function_privilege('authenticated', fn, 'execute')
          and has_function_privilege('service_role', fn, 'execute') then 'PASS' else 'FAIL' end,
    has_function_privilege('anon', fn, 'execute'), has_function_privilege('authenticated', fn, 'execute'), has_function_privilege('service_role', fn, 'execute'));
  out := out || case when (select proconfig::text from pg_proc where proname='open_dispute_with_escrow')='{search_path=public}'
      then E'PASS M search_path pinned\n' else E'FAIL M search_path\n' end;

  raise exception E'TEST FINISHED, everything rolled back on purpose. Results:\n%', out;
end $$;
