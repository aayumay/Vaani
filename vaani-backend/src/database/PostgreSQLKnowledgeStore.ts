/**
 * PostgreSQL Knowledge Store - Phase 13
 * 
 * Production implementation of IKnowledgeStore using PostgreSQL + pgvector.
 * Falls back gracefully when database is unavailable.
 */

import { getPool, isDatabaseConnected } from './index';
import { runMigrations } from './migrations';
import {
  IKnowledgeStore,
  KnowledgeHealth,
  TrustStatistics,
  FreshnessStatistics,
} from '../services/knowledge/interfaces';
import {
  KnowledgeDocument,
  KnowledgeChunk,
  KnowledgeEmbedding,
  KnowledgeCategory,
  LanguageCode,
  SourceMetadata,
  SourceType,
  VerificationStatus,
  TrustLevel,
} from '../types';
import { v4 as uuidv4 } from 'uuid';

/**
 * PostgreSQL Knowledge Store Implementation
 */
export class PostgreSQLKnowledgeStore implements IKnowledgeStore {
  private initialized = false;
  private pool: any = null;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    try {
      this.pool = getPool();
    } catch {
      this.pool = null;
    }

    if (!this.pool) {
      console.log('⚠️  PostgreSQL not available - using in-memory fallback');
      return;
    }

    if (!isDatabaseConnected()) {
      console.log('⚠️  PostgreSQL not connected - using in-memory fallback');
      this.pool = null;
      return;
    }

    try {
      // Run migrations
      await runMigrations(this.pool);
      this.initialized = true;
      console.log('✅ PostgreSQLKnowledgeStore initialized');
    } catch (error) {
      console.error('Failed to initialize PostgreSQLKnowledgeStore:', error);
      this.pool = null;
    }
  }

  private ensureConnected(): void {
    if (!this.pool) {
      throw new Error('Database not connected');
    }
  }

  async addDocument(doc: KnowledgeDocument): Promise<string> {
    this.ensureConnected();

    const id = doc.id || uuidv4();
    const sql = `
      INSERT INTO knowledge_documents (
        id, title, content, source_url, source_publisher, source_type,
        source_language, region, category, trust_level, is_demo,
        effective_from, effective_until, verification_status,
        last_verified_at, checksum, version, is_latest, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
      RETURNING id
    `;

    const params = [
      id,
      doc.title,
      doc.content,
      doc.source?.url || null,
      doc.source?.publisher || '',
      doc.source?.sourceType || 'unknown' as SourceType,
      Array.isArray(doc.source?.language) ? doc.source.language[0] : (doc.source?.language || 'en'),
      doc.source?.region || null,
      doc.category,
      doc.source?.trustLevel || 'community' as TrustLevel,
      doc.source?.isDemo || false,
      doc.source?.effectiveDate || null,
      doc.source?.expiryDate || null,
      doc.source?.verificationStatus || 'pending' as VerificationStatus,
      doc.source?.lastUpdated || new Date().toISOString(),
      doc.checksum || null,
      doc.version || 1,
      true,
      JSON.stringify({}),
    ];

    const result = await this.pool.query(sql, params);
    return result.rows[0].id;
  }

  async getDocument(id: string): Promise<KnowledgeDocument | null> {
    this.ensureConnected();

    const sql = 'SELECT * FROM knowledge_documents WHERE id = $1 AND is_latest = true';
    const result = await this.pool.query(sql, [id]);

    if (result.rows.length === 0) return null;

    return this.rowToDocument(result.rows[0]);
  }

  async updateDocument(id: string, updates: Partial<KnowledgeDocument>): Promise<boolean> {
    this.ensureConnected();

    const fields: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (updates.title) {
      fields.push(`title = $${paramIndex++}`);
      values.push(updates.title);
    }
    if (updates.content) {
      fields.push(`content = $${paramIndex++}`);
      values.push(updates.content);
    }
    if (updates.source) {
      if (updates.source.trustLevel) {
        fields.push(`trust_level = $${paramIndex++}`);
        values.push(updates.source.trustLevel);
      }
      if (updates.source.verificationStatus) {
        fields.push(`verification_status = $${paramIndex++}`);
        values.push(updates.source.verificationStatus);
      }
      if (updates.source.lastUpdated) {
        fields.push(`last_verified_at = $${paramIndex++}`);
        values.push(updates.source.lastUpdated);
      }
    }

    if (fields.length === 0) return false;

    fields.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(id);

    const sql = `
      UPDATE knowledge_documents 
      SET ${fields.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING id
    `;

    const result = await this.pool.query(sql, values);
    return result.rowCount > 0;
  }

  async deleteDocument(id: string): Promise<boolean> {
    this.ensureConnected();

    const sql = `
      UPDATE knowledge_documents 
      SET is_latest = false, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING id
    `;

    const result = await this.pool.query(sql, [id]);
    return result.rowCount > 0;
  }

  async listDocuments(options?: {
    category?: KnowledgeCategory;
    language?: LanguageCode;
    limit?: number;
    offset?: number;
    isDemo?: boolean;
    trustLevel?: string;
  }): Promise<KnowledgeDocument[]> {
    this.ensureConnected();

    const conditions: string[] = ['is_latest = true'];
    const values: any[] = [];
    let paramIndex = 1;

    if (options?.category) {
      conditions.push(`category = $${paramIndex++}`);
      values.push(options.category);
    }
    if (options?.language) {
      conditions.push(`source_language = $${paramIndex++}`);
      values.push(options.language);
    }
    if (options?.isDemo !== undefined) {
      conditions.push(`is_demo = $${paramIndex++}`);
      values.push(options.isDemo);
    }
    if (options?.trustLevel) {
      conditions.push(`trust_level = $${paramIndex++}`);
      values.push(options.trustLevel);
    }

    const limit = options?.limit || 100;
    const offset = options?.offset || 0;

    values.push(limit, offset);

    const sql = `
      SELECT * FROM knowledge_documents 
      WHERE ${conditions.join(' AND ')}
      ORDER BY updated_at DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;

    const result = await this.pool.query(sql, values);
    return result.rows.map((row: any) => this.rowToDocument(row));
  }

  async addChunk(chunk: KnowledgeChunk): Promise<string> {
    this.ensureConnected();

    const id = chunk.id || uuidv4();
    const sql = `
      INSERT INTO knowledge_chunks (
        id, document_id, content, chunk_index, total_chunks,
        start_char, end_char, page_number, section
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id
    `;

    const params = [
      id,
      chunk.documentId,
      chunk.content,
      chunk.chunkIndex,
      chunk.totalChunks,
      chunk.metadata?.startChar || 0,
      chunk.metadata?.endChar || 0,
      null,
      null,
    ];

    const result = await this.pool.query(sql, params);
    return result.rows[0].id;
  }

  async getChunksForDocument(documentId: string): Promise<KnowledgeChunk[]> {
    this.ensureConnected();

    const sql = `
      SELECT * FROM knowledge_chunks 
      WHERE document_id = $1 
      ORDER BY chunk_index
    `;

    const result = await this.pool.query(sql, [documentId]);
    return result.rows.map((row: any) => this.rowToChunk(row));
  }

  async addEmbedding(embedding: KnowledgeEmbedding): Promise<string> {
    this.ensureConnected();

    const id = embedding.id || uuidv4();
    const sql = `
      INSERT INTO embeddings (
        id, chunk_id, document_id, model, vector
      ) VALUES ($1, $2, $3, $4, $5)
      RETURNING id
    `;

    // Convert array to pgvector format
    const vectorStr = `[${embedding.embedding.join(',')}]`;

    const params = [
      id,
      embedding.chunkId,
      embedding.documentId,
      embedding.model,
      vectorStr,
    ];

    const result = await this.pool.query(sql, params);
    return result.rows[0].id;
  }

  async searchByEmbedding(
    queryEmbedding: number[],
    topK: number
  ): Promise<Array<{ chunkId: string; documentId: string; similarity: number }>> {
    this.ensureConnected();

    const vectorStr = `[${queryEmbedding.join(',')}]`;

    const sql = `
      SELECT 
        e.chunk_id, 
        e.document_id,
        1 - (e.vector <=> $1::vector) AS similarity
      FROM embeddings e
      ORDER BY e.vector <=> $1::vector
      LIMIT $2
    `;

    const result = await this.pool.query(sql, [vectorStr, topK]);

    return result.rows.map((row: any) => ({
      chunkId: row.chunk_id,
      documentId: row.document_id,
      similarity: parseFloat(row.similarity) || 0,
    }));
  }

  async getDocumentCount(): Promise<number> {
    this.ensureConnected();

    const sql = 'SELECT COUNT(*) as count FROM knowledge_documents WHERE is_latest = true';
    const result = await this.pool.query(sql);
    return parseInt(result.rows[0].count, 10);
  }

  async getChunkCount(): Promise<number> {
    this.ensureConnected();

    const sql = 'SELECT COUNT(*) as count FROM knowledge_chunks';
    const result = await this.pool.query(sql);
    return parseInt(result.rows[0].count, 10);
  }

  async getTrustStatistics(): Promise<TrustStatistics> {
    this.ensureConnected();

    const sql = `
      SELECT trust_level, COUNT(*) as count 
      FROM knowledge_documents 
      WHERE is_latest = true
      GROUP BY trust_level
    `;

    const result = await this.pool.query(sql);
    const stats: TrustStatistics = {
      official: 0,
      verified: 0,
      community: 0,
      demo: 0,
    };

    for (const row of result.rows) {
      const level = row.trust_level as keyof TrustStatistics;
      if (level in stats) {
        stats[level] = parseInt(row.count, 10);
      }
    }

    return stats;
  }

  async getFreshnessStatistics(): Promise<FreshnessStatistics> {
    this.ensureConnected();

    const sql = `
      SELECT 
        COUNT(*) FILTER (WHERE last_verified_at > NOW() - INTERVAL '7 days') as fresh,
        COUNT(*) FILTER (WHERE last_verified_at > NOW() - INTERVAL '30 days' AND last_verified_at <= NOW() - INTERVAL '7 days') as aging,
        COUNT(*) FILTER (WHERE last_verified_at > NOW() - INTERVAL '180 days' AND last_verified_at <= NOW() - INTERVAL '30 days') as stale,
        COUNT(*) FILTER (WHERE last_verified_at <= NOW() - INTERVAL '180 days' OR last_verified_at IS NULL) as expired
      FROM knowledge_documents
      WHERE is_latest = true
    `;

    const result = await this.pool.query(sql);
    const row = result.rows[0];

    return {
      fresh: parseInt(row.fresh, 10),
      aging: parseInt(row.aging, 10),
      stale: parseInt(row.stale, 10),
      expired: parseInt(row.expired, 10),
    };
  }

  async getHealth(): Promise<KnowledgeHealth> {
    this.ensureConnected();

    const [docCount, chunkCount, trustStats, freshnessStats] = await Promise.all([
      this.getDocumentCount(),
      this.getChunkCount(),
      this.getTrustStatistics(),
      this.getFreshnessStatistics(),
    ]);

    const conflictSql = `
      SELECT COUNT(*) as count FROM knowledge_documents 
      WHERE is_latest = true AND metadata->>'hasConflict' = 'true'
    `;
    const conflictResult = await this.pool.query(conflictSql);

    return {
      totalDocuments: docCount,
      totalChunks: chunkCount,
      trustStats,
      freshnessStats,
      conflicts: parseInt(conflictResult.rows[0].count, 10),
    };
  }

  async clear(): Promise<void> {
    this.ensureConnected();
    await this.pool.query('DELETE FROM embeddings');
    await this.pool.query('DELETE FROM knowledge_chunks');
    await this.pool.query('DELETE FROM knowledge_documents');
  }

  private rowToDocument(row: any): KnowledgeDocument {
    const source: SourceMetadata = {
      url: row.source_url,
      publisher: row.source_publisher || '',
      sourceType: (row.source_type || 'unknown') as SourceType,
      language: (row.source_language || 'en') as LanguageCode,
      region: row.region,
      effectiveDate: row.effective_from,
      expiryDate: row.effective_until,
      lastUpdated: row.last_verified_at,
      retrievedAt: row.retrieved_at || row.created_at,
      verificationStatus: (row.verification_status || 'pending') as VerificationStatus,
      trustLevel: (row.trust_level || 'community') as TrustLevel,
      isDemo: row.is_demo || false,
    };

    return {
      id: row.id,
      title: row.title,
      content: row.content,
      source,
      category: row.category as KnowledgeCategory,
      language: (row.source_language || 'en') as LanguageCode,
      tags: [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      checksum: row.checksum || '',
      version: row.version || 1,
    };
  }

  private rowToChunk(row: any): KnowledgeChunk {
    return {
      id: row.id,
      documentId: row.document_id,
      content: row.content,
      chunkIndex: row.chunk_index,
      totalChunks: row.total_chunks,
      metadata: {
        startChar: row.start_char || 0,
        endChar: row.end_char || 0,
      },
    };
  }
}

/**
 * Factory function to create the appropriate knowledge store
 */
export async function createKnowledgeStore(): Promise<IKnowledgeStore> {
  const store = new PostgreSQLKnowledgeStore();
  await store.initialize();
  
  // If database is not connected, fall back to in-memory
  if (!(store as any).initialized) {
    console.log('⚠️  Falling back to InMemoryKnowledgeStore');
    const { InMemoryKnowledgeStore } = await import('../services/knowledge/InMemoryKnowledgeStore');
    return new InMemoryKnowledgeStore();
  }
  
  return store;
}
