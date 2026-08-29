/**
 * Database Schema / Migrations - Phase 13
 * 
 * PostgreSQL schema definitions for Vaani production data.
 * Includes pgvector extension for semantic search.
 */

/**
 * SQL migration script
 */
export const MIGRATIONS = [
  {
    id: '001_enable_extensions',
    name: 'Enable required extensions',
    up: `
      -- Enable UUID generation
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
      
      -- Enable pgvector for semantic search
      CREATE EXTENSION IF NOT EXISTS "vector";
    `,
    down: `
      DROP EXTENSION IF EXISTS "vector";
      DROP EXTENSION IF EXISTS "uuid-ossp";
    `,
  },
  {
    id: '002_create_users_table',
    name: 'Create users table',
    up: `
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        external_id VARCHAR(255) UNIQUE,
        name VARCHAR(255),
        email VARCHAR(255) UNIQUE,
        phone VARCHAR(20),
        preferred_language VARCHAR(10) DEFAULT 'en',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        last_seen_at TIMESTAMP WITH TIME ZONE,
        is_active BOOLEAN DEFAULT true,
        metadata JSONB DEFAULT '{}'
      );
      
      CREATE INDEX idx_users_external_id ON users(external_id);
      CREATE INDEX idx_users_email ON users(email);
      CREATE INDEX idx_users_phone ON users(phone);
    `,
    down: `DROP TABLE IF EXISTS users;`,
  },
  {
    id: '003_create_user_context_table',
    name: 'Create user context table',
    up: `
      CREATE TABLE IF NOT EXISTS user_context (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        context_type VARCHAR(50) NOT NULL,
        field_name VARCHAR(100) NOT NULL,
        field_value TEXT,
        source VARCHAR(20) DEFAULT 'user',
        source_document_id UUID,
        confidence DECIMAL(3,2),
        is_verified BOOLEAN DEFAULT false,
        is_sensitive BOOLEAN DEFAULT false,
        verified_at TIMESTAMP WITH TIME ZONE,
        verified_by UUID REFERENCES users(id),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, context_type, field_name)
      );
      
      CREATE INDEX idx_user_context_user_id ON user_context(user_id);
      CREATE INDEX idx_user_context_type ON user_context(context_type);
      CREATE INDEX idx_user_context_verified ON user_context(is_verified);
    `,
    down: `DROP TABLE IF EXISTS user_context;`,
  },
  {
    id: '004_create_knowledge_documents_table',
    name: 'Create knowledge documents table',
    up: `
      CREATE TABLE IF NOT EXISTS knowledge_documents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        title VARCHAR(500) NOT NULL,
        content TEXT NOT NULL,
        source_url VARCHAR(2000),
        source_publisher VARCHAR(255),
        source_type VARCHAR(50),
        source_language VARCHAR(20),
        region VARCHAR(100),
        category VARCHAR(50) NOT NULL,
        trust_level VARCHAR(20) NOT NULL DEFAULT 'community',
        is_demo BOOLEAN DEFAULT false,
        effective_from DATE,
        effective_until DATE,
        verification_status VARCHAR(20) DEFAULT 'pending',
        last_verified_at TIMESTAMP WITH TIME ZONE,
        retrieved_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        checksum VARCHAR(64),
        version INTEGER DEFAULT 1,
        is_latest BOOLEAN DEFAULT true,
        previous_version_id UUID REFERENCES knowledge_documents(id),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        created_by UUID REFERENCES users(id),
        metadata JSONB DEFAULT '{}'
      );
      
      CREATE INDEX idx_knowledge_docs_category ON knowledge_documents(category);
      CREATE INDEX idx_knowledge_docs_trust ON knowledge_documents(trust_level);
      CREATE INDEX idx_knowledge_docs_demo ON knowledge_documents(is_demo);
      CREATE INDEX idx_knowledge_docs_latest ON knowledge_documents(is_latest);
      CREATE INDEX idx_knowledge_docs_checksum ON knowledge_documents(checksum);
      CREATE INDEX idx_knowledge_docs_effective ON knowledge_documents(effective_from, effective_until);
    `,
    down: `DROP TABLE IF EXISTS knowledge_documents;`,
  },
  {
    id: '005_create_knowledge_chunks_table',
    name: 'Create knowledge chunks table',
    up: `
      CREATE TABLE IF NOT EXISTS knowledge_chunks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        document_id UUID NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        chunk_index INTEGER NOT NULL,
        total_chunks INTEGER NOT NULL,
        start_char INTEGER,
        end_char INTEGER,
        page_number INTEGER,
        section VARCHAR(255),
        embedding_id UUID,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE INDEX idx_chunks_document_id ON knowledge_chunks(document_id);
      CREATE INDEX idx_chunks_embedding_id ON knowledge_chunks(embedding_id);
    `,
    down: `DROP TABLE IF EXISTS knowledge_chunks;`,
  },
  {
    id: '006_create_embeddings_table',
    name: 'Create embeddings table with pgvector',
    up: `
      CREATE TABLE IF NOT EXISTS embeddings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        chunk_id UUID NOT NULL REFERENCES knowledge_chunks(id) ON DELETE CASCADE,
        document_id UUID NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
        model VARCHAR(100) NOT NULL,
        vector vector(768),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE INDEX idx_embeddings_chunk_id ON embeddings(chunk_id);
      CREATE INDEX idx_embeddings_document_id ON embeddings(document_id);
      CREATE INDEX idx_embeddings_vector ON embeddings USING ivfflat (vector vector_cosine_ops) WITH (lists = 100);
    `,
    down: `DROP TABLE IF EXISTS embeddings;`,
  },
  {
    id: '007_create_schemes_table',
    name: 'Create schemes table',
    up: `
      CREATE TABLE IF NOT EXISTS schemes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(500) NOT NULL,
        description TEXT,
        category VARCHAR(50) NOT NULL,
        state VARCHAR(100),
        region_type VARCHAR(20) DEFAULT 'all',
        region_value VARCHAR(100),
        status VARCHAR(20) DEFAULT 'active',
        application_method VARCHAR(20) DEFAULT 'online',
        benefits JSONB DEFAULT '[]',
        eligibility_criteria JSONB DEFAULT '[]',
        required_documents JSONB DEFAULT '[]',
        deadlines JSONB DEFAULT '[]',
        source_url VARCHAR(2000),
        source_publisher VARCHAR(255),
        source_type VARCHAR(50),
        source_trust_level VARCHAR(20),
        source_last_verified TIMESTAMP WITH TIME ZONE,
        effective_from DATE,
        effective_until DATE,
        is_demo BOOLEAN DEFAULT false,
        version INTEGER DEFAULT 1,
        is_latest BOOLEAN DEFAULT true,
        previous_version_id UUID REFERENCES schemes(id),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        created_by UUID REFERENCES users(id),
        metadata JSONB DEFAULT '{}'
      );
      
      CREATE INDEX idx_schemes_category ON schemes(category);
      CREATE INDEX idx_schemes_state ON schemes(state);
      CREATE INDEX idx_schemes_status ON schemes(status);
      CREATE INDEX idx_schemes_demo ON schemes(is_demo);
      CREATE INDEX idx_schemes_latest ON schemes(is_latest);
    `,
    down: `DROP TABLE IF EXISTS schemes;`,
  },
  {
    id: '008_create_documents_table',
    name: 'Create user documents table',
    up: `
      CREATE TABLE IF NOT EXISTS documents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        document_type VARCHAR(50) NOT NULL,
        original_filename VARCHAR(255),
        stored_filename VARCHAR(255),
        storage_path VARCHAR(1000),
        mime_type VARCHAR(100),
        file_size INTEGER,
        checksum VARCHAR(64),
        status VARCHAR(30) DEFAULT 'uploaded',
        extraction_result JSONB,
        confirmed_fields JSONB DEFAULT '[]',
        verified_at TIMESTAMP WITH TIME ZONE,
        verified_by UUID REFERENCES users(id),
        uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        processed_at TIMESTAMP WITH TIME ZONE,
        confirmed_at TIMESTAMP WITH TIME ZONE,
        metadata JSONB DEFAULT '{}'
      );
      
      CREATE INDEX idx_documents_user_id ON documents(user_id);
      CREATE INDEX idx_documents_type ON documents(document_type);
      CREATE INDEX idx_documents_status ON documents(status);
    `,
    down: `DROP TABLE IF EXISTS documents;`,
  },
  {
    id: '009_create_conversation_sessions_table',
    name: 'Create conversation sessions table',
    up: `
      CREATE TABLE IF NOT EXISTS conversation_sessions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        language VARCHAR(10) DEFAULT 'en',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        ended_at TIMESTAMP WITH TIME ZONE,
        metadata JSONB DEFAULT '{}'
      );
      
      CREATE TABLE IF NOT EXISTS conversation_messages (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        session_id UUID NOT NULL REFERENCES conversation_sessions(id) ON DELETE CASCADE,
        role VARCHAR(20) NOT NULL,
        content TEXT NOT NULL,
        language VARCHAR(10),
        intent VARCHAR(50),
        confidence DECIMAL(3,2),
        sources JSONB DEFAULT '[]',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE INDEX idx_sessions_user_id ON conversation_sessions(user_id);
      CREATE INDEX idx_sessions_last_activity ON conversation_sessions(last_activity_at);
      CREATE INDEX idx_messages_session_id ON conversation_messages(session_id);
    `,
    down: `DROP TABLE IF EXISTS conversation_messages; DROP TABLE IF EXISTS conversation_sessions;`,
  },
  {
    id: '010_create_applications_table',
    name: 'Create applications table',
    up: `
      CREATE TABLE IF NOT EXISTS applications (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        scheme_id UUID NOT NULL REFERENCES schemes(id),
        scheme_version INTEGER DEFAULT 1,
        status VARCHAR(30) DEFAULT 'draft',
        fields JSONB DEFAULT '{}',
        field_sources JSONB DEFAULT '{}',
        eligibility_trace JSONB DEFAULT '[]',
        documents JSONB DEFAULT '[]',
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        submitted_at TIMESTAMP WITH TIME ZONE,
        completed_at TIMESTAMP WITH TIME ZONE,
        metadata JSONB DEFAULT '{}'
      );
      
      CREATE INDEX idx_applications_user_id ON applications(user_id);
      CREATE INDEX idx_applications_scheme_id ON applications(scheme_id);
      CREATE INDEX idx_applications_status ON applications(status);
    `,
    down: `DROP TABLE IF EXISTS applications;`,
  },
];

/**
 * Run migrations
 */
export async function runMigrations(client: any): Promise<void> {
  // Create migrations tracking table
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id VARCHAR(255) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      applied_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Get applied migrations
  const appliedResult = await client.query('SELECT id FROM schema_migrations');
  const appliedIds = new Set(appliedResult.rows.map((r: any) => r.id));

  // Apply pending migrations
  for (const migration of MIGRATIONS) {
    if (!appliedIds.has(migration.id)) {
      console.log(`Applying migration: ${migration.id} - ${migration.name}`);
      try {
        await client.query('BEGIN');
        await client.query(migration.up);
        await client.query(
          'INSERT INTO schema_migrations (id, name) VALUES ($1, $2)',
          [migration.id, migration.name]
        );
        await client.query('COMMIT');
        console.log(`✓ Migration ${migration.id} applied`);
      } catch (error) {
        await client.query('ROLLBACK');
        console.error(`✗ Migration ${migration.id} failed:`, error);
        throw error;
      }
    }
  }
}

/**
 * Rollback last migration
 */
export async function rollbackMigration(client: any): Promise<void> {
  const lastMigration = MIGRATIONS[MIGRATIONS.length - 1];
  console.log(`Rolling back: ${lastMigration.id} - ${lastMigration.name}`);
  
  await client.query('BEGIN');
  await client.query(lastMigration.down);
  await client.query('DELETE FROM schema_migrations WHERE id = $1', [lastMigration.id]);
  await client.query('COMMIT');
  
  console.log(`✓ Rolled back: ${lastMigration.id}`);
}
