-- DO NOT RUN. This script starts with DROP TABLE IF EXISTS ... CASCADE and wipes tables.
-- It is kept only as a record of how the schema was first built. The live schema is
-- the source of truth, not this file (see D73).
-- Title:    Developer SDK API keys schema  (DO NOT RUN without a backup)
-- Purpose:  Creates the API keys table. Starts with DROP TABLE IF EXISTS ... CASCADE, so re-running wipes it.
-- Origin:   unknown
-- In repo:  supabase/history/schema_7_developer_sdk_api_keys_DO_NOT_RUN.sql
-- Kind:     destructive
-- Verdict:  add to repo

-- =====================================================
-- Layer 5: Developer SDK - API Keys Table
-- =====================================================
-- Stores hashed API keys for server-to-server authentication
-- Supports both live and test (sandbox) keys

-- Drop existing table if exists
DROP TABLE IF EXISTS api_keys CASCADE;

-- Create api_keys table
CREATE TABLE api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Key identification
    name VARCHAR(255) NOT NULL,                    -- Human-readable name (e.g., "Production Server")
    key_hash VARCHAR(64) NOT NULL UNIQUE,          -- SHA-256 hash of the API key
    key_prefix VARCHAR(20) NOT NULL,               -- First few chars for identification (e.g., "rk_live_abc")

    -- Owner
    client_id VARCHAR(255) NOT NULL,               -- Client/organization identifier
    created_by VARCHAR(255),                       -- DID of user who created key

    -- Permissions
    permissions TEXT[] DEFAULT ARRAY[]::TEXT[],    -- Array of permission strings

    -- Environment
    is_sandbox BOOLEAN DEFAULT false,              -- true = test key, false = live key

    -- Status
    is_active BOOLEAN DEFAULT true,                -- Can be deactivated without deletion

    -- Usage tracking
    last_used_at TIMESTAMPTZ,                      -- Last time key was used
    usage_count INTEGER DEFAULT 0,                 -- Total requests made with this key

    -- Expiration
    expires_at TIMESTAMPTZ,                        -- NULL = no expiration

    -- Metadata
    metadata JSONB DEFAULT '{}'::JSONB,            -- Additional key-specific data

    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_api_keys_key_hash ON api_keys(key_hash);
CREATE INDEX idx_api_keys_client_id ON api_keys(client_id);
CREATE INDEX idx_api_keys_is_active ON api_keys(is_active) WHERE is_active = true;
CREATE INDEX idx_api_keys_created_by ON api_keys(created_by);
CREATE INDEX idx_api_keys_expires_at ON api_keys(expires_at) WHERE expires_at IS NOT NULL;

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_api_keys_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER api_keys_updated_at_trigger
    BEFORE UPDATE ON api_keys
    FOR EACH ROW
    EXECUTE FUNCTION update_api_keys_updated_at();

-- Comments for documentation
COMMENT ON TABLE api_keys IS 'API keys for server-to-server authentication';
COMMENT ON COLUMN api_keys.key_hash IS 'SHA-256 hash of the API key (never store plaintext)';
COMMENT ON COLUMN api_keys.key_prefix IS 'First characters of key for identification (e.g., rk_live_abc)';
COMMENT ON COLUMN api_keys.permissions IS 'Array of permission strings (e.g., ["orders:read", "catalog:write"])';
COMMENT ON COLUMN api_keys.is_sandbox IS 'true = sandbox/test key, false = production key';
COMMENT ON COLUMN api_keys.expires_at IS 'When key expires (NULL = never expires)';

-- Sample seed data for testing
INSERT INTO api_keys (
    name,
    key_hash,
    key_prefix,
    client_id,
    created_by,
    permissions,
    is_sandbox,
    is_active
) VALUES
(
    'Test API Key',
    'sample_hash_for_testing_only',
    'rk_test_abc',
    'test-client-001',
    'did:rangkai:test-user',
    ARRAY['identity:read', 'catalog:read', 'orders:read'],
    true,
    true
);

-- Grant permissions (adjust based on your Supabase setup)
-- ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;

-- Policy: Service role can do anything
-- CREATE POLICY api_keys_service_role_all ON api_keys
--     FOR ALL
--     TO service_role
--     USING (true)
--     WITH CHECK (true);

-- Policy: Users can only see their own keys
-- CREATE POLICY api_keys_user_select ON api_keys
--     FOR SELECT
--     TO authenticated
--     USING (created_by = current_setting('request.jwt.claims')::json->>'sub');
