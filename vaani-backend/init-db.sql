-- Vaani Database Initialization - Phase 18
-- PostgreSQL with pgvector extension

-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Create schema for Vaani application
CREATE SCHEMA IF NOT EXISTS vaani;

-- =============================================================================
-- USERS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE,
    phone VARCHAR(20) UNIQUE,
    password_hash VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_login_at TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN DEFAULT true,
    is_verified BOOLEAN DEFAULT false,
    metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_users_email ON vaani.users(email);
CREATE INDEX idx_users_phone ON vaani.users(phone);

-- =============================================================================
-- USER CONTEXT TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.user_context (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES vaani.users(id) ON DELETE CASCADE,
    name VARCHAR(255),
    date_of_birth DATE,
    gender VARCHAR(20),
    aadhaar_hash VARCHAR(64), -- Never store actual Aadhaar
    education JSONB DEFAULT '{}',
    family JSONB DEFAULT '[]',
    location JSONB DEFAULT '{}',
    occupation VARCHAR(100),
    category VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    version INTEGER DEFAULT 1
);

CREATE INDEX idx_user_context_user_id ON vaani.user_context(user_id);
CREATE UNIQUE INDEX idx_user_context_single_per_user ON vaani.users(id) INCLUDE (id);

-- =============================================================================
-- SESSIONS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES vaani.users(id) ON DELETE CASCADE,
    refresh_token_hash VARCHAR(64),
    refresh_token_expires_at TIMESTAMP WITH TIME ZONE,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_used_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    is_revoked BOOLEAN DEFAULT false
);

CREATE INDEX idx_sessions_user_id ON vaani.sessions(user_id);
CREATE INDEX idx_sessions_refresh_token ON vaani.sessions(refresh_token_hash);

-- =============================================================================
-- DOCUMENTS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.documents (
    id VARCHAR(50) PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES vaani.users(id) ON DELETE CASCADE,
    filename VARCHAR(255) NOT NULL,
    original_filename VARCHAR(255),
    mime_type VARCHAR(100) NOT NULL,
    size_bytes INTEGER NOT NULL,
    checksum VARCHAR(64) NOT NULL,
    storage_provider VARCHAR(20) DEFAULT 'local',
    storage_path VARCHAR(500),
    storage_bucket VARCHAR(100),
    storage_key VARCHAR(255),
    status VARCHAR(20) DEFAULT 'uploaded', -- uploaded, processing, extracted, confirmed, verified, rejected
    classification VARCHAR(50),
    extraction_result JSONB,
    extraction_confidence FLOAT,
    conflicts JSONB DEFAULT '[]',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    processed_at TIMESTAMP WITH TIME ZONE,
    confirmed_at TIMESTAMP WITH TIME ZONE,
    verified_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_documents_user_id ON vaani.documents(user_id);
CREATE INDEX idx_documents_status ON vaani.documents(status);
CREATE INDEX idx_documents_created_at ON vaani.documents(created_at DESC);

-- =============================================================================
-- CONVERSATIONS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES vaani.users(id) ON DELETE CASCADE,
    language VARCHAR(20) DEFAULT 'en',
    context_summary JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_message_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_conversations_user_id ON vaani.conversations(user_id);
CREATE INDEX idx_conversations_updated_at ON vaani.conversations(updated_at DESC);

-- =============================================================================
-- MESSAGES TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES vaani.conversations(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL, -- user, assistant, system
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}', -- language, intent, sources, etc.
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_messages_conversation_id ON vaani.messages(conversation_id);
CREATE INDEX idx_messages_created_at ON vaani.messages(created_at);

-- =============================================================================
-- SCHEMES TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.schemes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    external_id VARCHAR(100) UNIQUE,
    name VARCHAR(255) NOT NULL,
    name_hi VARCHAR(255),
    name_gu VARCHAR(255),
    description TEXT,
    description_hi TEXT,
    description_gu TEXT,
    provider VARCHAR(255),
    provider_type VARCHAR(50), -- central, state, central_sponsored
    category VARCHAR(50),
    eligibility_criteria JSONB NOT NULL DEFAULT '{}',
    required_documents JSONB DEFAULT '[]',
    application_process TEXT,
    benefits TEXT,
    source_url VARCHAR(500),
    is_active BOOLEAN DEFAULT true,
    is_verified BOOLEAN DEFAULT false,
    version INTEGER DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_schemes_external_id ON vaani.schemes(external_id);
CREATE INDEX idx_schemes_category ON vaani.schemes(category);
CREATE INDEX idx_schemes_provider_type ON vaani.schemes(provider_type);
CREATE INDEX idx_schemes_is_active ON vaani.schemes(is_active);

-- =============================================================================
-- APPLICATIONS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.applications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES vaani.users(id) ON DELETE CASCADE,
    scheme_id UUID NOT NULL REFERENCES vaani.schemes(id) ON DELETE RESTRICT,
    status VARCHAR(30) DEFAULT 'draft', -- draft, submitted, under_review, approved, rejected, withdrawn
    form_data JSONB DEFAULT '{}',
    submitted_at TIMESTAMP WITH TIME ZONE,
    reviewed_at TIMESTAMP WITH TIME ZONE,
    outcome TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_applications_user_id ON vaani.applications(user_id);
CREATE INDEX idx_applications_scheme_id ON vaani.applications(scheme_id);
CREATE INDEX idx_applications_status ON vaani.applications(status);

-- =============================================================================
-- KNOWLEDGE DOCUMENTS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.knowledge_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_url VARCHAR(500) NOT NULL,
    source_name VARCHAR(255),
    source_type VARCHAR(50) DEFAULT 'web', -- web, pdf, api, manual
    domain VARCHAR(100), -- scholarship, welfare, employment, etc.
    title VARCHAR(500) NOT NULL,
    content TEXT,
    checksum VARCHAR(64),
    trust_level VARCHAR(20) DEFAULT 'verified', -- official, verified, unverified
    is_government_source BOOLEAN DEFAULT false,
    last_fetched_at TIMESTAMP WITH TIME ZONE,
    last_verified_at TIMESTAMP WITH TIME ZONE,
    refresh_interval_hours INTEGER DEFAULT 24,
    status VARCHAR(20) DEFAULT 'active', -- active, stale, error, archived
    version INTEGER DEFAULT 1,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_knowledge_source_url ON vaani.knowledge_documents(source_url);
CREATE INDEX idx_knowledge_domain ON vaani.knowledge_documents(domain);
CREATE INDEX idx_knowledge_status ON vaani.knowledge_documents(status);
CREATE INDEX idx_knowledge_last_fetched ON vaani.knowledge_documents(last_fetched_at);

-- =============================================================================
-- KNOWLEDGE CHUNKS TABLE (for vector search)
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.knowledge_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    knowledge_doc_id UUID NOT NULL REFERENCES vaani.knowledge_documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    content_hash VARCHAR(64),
    language VARCHAR(20) DEFAULT 'en',
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_chunks_knowledge_doc_id ON vaani.knowledge_chunks(knowledge_doc_id);

-- =============================================================================
-- EMBEDDINGS TABLE (pgvector)
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.embeddings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chunk_id UUID NOT NULL REFERENCES vaani.knowledge_chunks(id) ON DELETE CASCADE,
    provider VARCHAR(50) DEFAULT 'gemini', -- gemini, openai, mock
    model VARCHAR(100),
    dimensions INTEGER,
    embedding VECTOR(768), -- Adjust based on model
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_embeddings_chunk_id ON vaani.embeddings(chunk_id);
CREATE INDEX idx_embeddings_vector ON vaani.embeddings USING ivfflat (embedding vector_cosine_ops);

-- =============================================================================
-- AUDIT LOG TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50),
    resource_id VARCHAR(100),
    ip_address INET,
    user_agent TEXT,
    correlation_id VARCHAR(100),
    outcome VARCHAR(20) DEFAULT 'success', -- success, failure, partial
    details JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_audit_user_id ON vaani.audit_log(user_id);
CREATE INDEX idx_audit_action ON vaani.audit_log(action);
CREATE INDEX idx_audit_created_at ON vaani.audit_log(created_at DESC);
CREATE INDEX idx_audit_correlation_id ON vaani.audit_log(correlation_id);

-- =============================================================================
-- INGESTION JOBS TABLE
-- =============================================================================
CREATE TABLE IF NOT EXISTS vaani.ingestion_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    type VARCHAR(50) NOT NULL, -- manual_refresh, scheduled, initial
    status VARCHAR(20) DEFAULT 'queued', -- queued, processing, completed, failed, cancelled
    source_url VARCHAR(500),
    created_by UUID REFERENCES vaani.users(id),
    total_sources INTEGER DEFAULT 0,
    processed_sources INTEGER DEFAULT 0,
    documents_added INTEGER DEFAULT 0,
    documents_updated INTEGER DEFAULT 0,
    documents_failed INTEGER DEFAULT 0,
    chunks_created INTEGER DEFAULT 0,
    embeddings_created INTEGER DEFAULT 0,
    errors JSONB DEFAULT '[]',
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_ingestion_status ON vaani.ingestion_jobs(status);
CREATE INDEX idx_ingestion_created_at ON vaani.ingestion_jobs(created_at DESC);

-- =============================================================================
-- TRIGGER: Update timestamps
-- =============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply update triggers
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON vaani.users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_context_updated_at BEFORE UPDATE ON vaani.user_context
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_documents_updated_at BEFORE UPDATE ON vaani.documents
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_conversations_updated_at BEFORE UPDATE ON vaani.conversations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_schemes_updated_at BEFORE UPDATE ON vaani.schemes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_applications_updated_at BEFORE UPDATE ON vaani.applications
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_knowledge_updated_at BEFORE UPDATE ON vaani.knowledge_documents
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- GRANT PERMISSIONS
-- =============================================================================
-- Grant usage on schema
GRANT USAGE ON SCHEMA vaani TO vaani_app;

-- Grant table permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA vaani TO vaani_app;

-- Grant sequence permissions
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA vaani TO vaani_app;

-- =============================================================================
-- COMMENTS
-- =============================================================================
COMMENT ON TABLE vaani.users IS 'User accounts with authentication';
COMMENT ON TABLE vaani.user_context IS 'Privacy-safe user profile data';
COMMENT ON TABLE vaani.sessions IS 'User session management with refresh tokens';
COMMENT ON TABLE vaani.documents IS 'Uploaded documents with extraction status';
COMMENT ON TABLE vaani.conversations IS 'User conversation threads';
COMMENT ON TABLE vaani.messages IS 'Individual messages in conversations';
COMMENT ON TABLE vaani.schemes IS 'Government welfare schemes';
COMMENT ON TABLE vaani.applications IS 'User applications for schemes';
COMMENT ON TABLE vaani.knowledge_documents IS 'Ingested knowledge from official sources';
COMMENT ON TABLE vaani.knowledge_chunks IS 'Chunked knowledge content for retrieval';
COMMENT ON TABLE vaani.embeddings IS 'Vector embeddings for semantic search';
COMMENT ON TABLE vaani.audit_log IS 'Security and compliance audit trail';
COMMENT ON TABLE vaani.ingestion_jobs IS 'Background knowledge ingestion jobs';

COMMENT ON COLUMN vaani.users.aadhaar_hash IS 'SHA-256 hash of Aadhaar - never store actual Aadhaar';
COMMENT ON COLUMN vaani.documents.status IS 'Document lifecycle: uploaded -> processing -> extracted -> confirmed -> verified';
COMMENT ON COLUMN vaani.documents.extraction_confidence IS 'AI extraction confidence 0-1, user confirmation required';
