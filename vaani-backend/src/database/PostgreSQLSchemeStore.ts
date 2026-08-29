/**
 * PostgreSQL Scheme Store - Phase 13
 * 
 * Production implementation of ISchemeStore using PostgreSQL.
 */

import { getPool, isDatabaseConnected } from './index';
import { v4 as uuidv4 } from 'uuid';
import {
  Scheme,
  KnowledgeCategory,
  LanguageCode,
  SchemeRegion,
  EligibilityCriteria,
  RequiredDocument,
  SchemeBenefit,
  SchemeStatus,
} from '../types';

export interface ISchemeStore {
  initialize(): Promise<void>;
  addScheme(scheme: Scheme): Promise<string>;
  getScheme(id: string): Promise<Scheme | null>;
  updateScheme(id: string, updates: Partial<Scheme>): Promise<boolean>;
  deleteScheme(id: string): Promise<boolean>;
  listSchemes(options?: {
    category?: KnowledgeCategory;
    region?: string;
    status?: SchemeStatus;
    language?: LanguageCode;
    limit?: number;
  }): Promise<Scheme[]>;
  searchSchemes(query: string, limit?: number): Promise<Scheme[]>;
  getSchemeCount(): Promise<number>;
}

export class PostgreSQLSchemeStore implements ISchemeStore {
  private pool: any = null;
  private initialized = false;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    this.pool = getPool();
    if (!this.pool || !isDatabaseConnected()) {
      console.log('⚠️  PostgreSQL not available for SchemeStore');
      return;
    }

    try {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS schemes (
          id UUID PRIMARY KEY,
          name VARCHAR(500) NOT NULL,
          description TEXT,
          short_description VARCHAR(500),
          category VARCHAR(50) NOT NULL,
          subcategory VARCHAR(100),
          region_type VARCHAR(20) DEFAULT 'all',
          region_value VARCHAR(100),
          status VARCHAR(20) DEFAULT 'active',
          application_method VARCHAR(20) DEFAULT 'online',
          application_url VARCHAR(2000),
          deadline DATE,
          benefits JSONB DEFAULT '[]',
          eligibility_criteria JSONB DEFAULT '[]',
          required_documents JSONB DEFAULT '[]',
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
          previous_version_id UUID,
          language VARCHAR(10)[] DEFAULT ARRAY['en'],
          tags TEXT[] DEFAULT ARRAY[]::TEXT[],
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          created_by UUID,
          metadata JSONB DEFAULT '{}'
        )
      `);

      await this.pool.query(`CREATE INDEX IF NOT EXISTS idx_schemes_category ON schemes(category)`);
      await this.pool.query(`CREATE INDEX IF NOT EXISTS idx_schemes_state ON schemes(region_value)`);
      await this.pool.query(`CREATE INDEX IF NOT EXISTS idx_schemes_status ON schemes(status)`);
      await this.pool.query(`CREATE INDEX IF NOT EXISTS idx_schemes_demo ON schemes(is_demo)`);
      await this.pool.query(`CREATE INDEX IF NOT EXISTS idx_schemes_latest ON schemes(is_latest)`);

      this.initialized = true;
      console.log('✅ PostgreSQLSchemeStore initialized');
    } catch (error) {
      console.error('Failed to initialize SchemeStore:', error);
    }
  }

  async addScheme(scheme: Scheme): Promise<string> {
    if (!this.pool || !this.initialized) {
      const id = scheme.id || uuidv4();
      console.log(`[SchemeStore] Would add scheme: ${id}`);
      return id;
    }

    const id = scheme.id || uuidv4();
    const sql = `
      INSERT INTO schemes (
        id, name, description, short_description, category, subcategory,
        region_type, region_value, status, application_method, application_url,
        deadline, benefits, eligibility_criteria, required_documents,
        source_url, source_publisher, source_type, source_trust_level,
        source_last_verified, effective_from, effective_until,
        is_demo, version, is_latest, language, tags, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28)
    `;

    await this.pool.query(sql, [
      id,
      scheme.name,
      scheme.description,
      scheme.shortDescription,
      scheme.category,
      scheme.subcategory,
      scheme.region?.type || 'all',
      scheme.region?.value || null,
      scheme.status,
      scheme.applicationMethod,
      scheme.applicationUrl,
      scheme.deadline || null,
      JSON.stringify(scheme.benefits || []),
      JSON.stringify(scheme.eligibilityCriteria || []),
      JSON.stringify(scheme.requiredDocuments || []),
      scheme.officialSource?.url || null,
      scheme.officialSource?.publisher || null,
      scheme.officialSource?.sourceType || null,
      null, // trustLevel - not in SchemeSource
      scheme.officialSource?.lastVerified || null,
      scheme.effectiveFrom || null,
      scheme.effectiveUntil || null,
      scheme.isDemo || false,
      parseInt(scheme.version?.toString() || '1', 10),
      true,
      scheme.language || ['en'],
      scheme.tags || [],
      JSON.stringify({}), // metadata placeholder
    ]);

    return id;
  }

  async getScheme(id: string): Promise<Scheme | null> {
    if (!this.pool || !this.initialized) {
      return null;
    }

    const sql = 'SELECT * FROM schemes WHERE id = $1 AND is_latest = true';
    const result = await this.pool.query(sql, [id]);

    if (result.rows.length === 0) return null;

    return this.rowToScheme(result.rows[0]);
  }

  async updateScheme(id: string, updates: Partial<Scheme>): Promise<boolean> {
    if (!this.pool || !this.initialized) {
      console.log(`[SchemeStore] Would update scheme: ${id}`);
      return true;
    }

    const fields: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (updates.name) { fields.push(`name = $${paramIndex++}`); values.push(updates.name); }
    if (updates.description) { fields.push(`description = $${paramIndex++}`); values.push(updates.description); }
    if (updates.status) { fields.push(`status = $${paramIndex++}`); values.push(updates.status); }
    if (updates.deadline) { fields.push(`deadline = $${paramIndex++}`); values.push(updates.deadline); }
    if (updates.benefits) { fields.push(`benefits = $${paramIndex++}`); values.push(JSON.stringify(updates.benefits)); }
    if (updates.eligibilityCriteria) { fields.push(`eligibility_criteria = $${paramIndex++}`); values.push(JSON.stringify(updates.eligibilityCriteria)); }
    if (updates.requiredDocuments) { fields.push(`required_documents = $${paramIndex++}`); values.push(JSON.stringify(updates.requiredDocuments)); }

    if (fields.length === 0) return false;

    fields.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(id);

    const sql = `UPDATE schemes SET ${fields.join(', ')} WHERE id = $${paramIndex} AND is_latest = true`;
    const result = await this.pool.query(sql, values);

    return result.rowCount > 0;
  }

  async deleteScheme(id: string): Promise<boolean> {
    if (!this.pool || !this.initialized) {
      console.log(`[SchemeStore] Would delete scheme: ${id}`);
      return true;
    }

    const sql = `
      UPDATE schemes SET is_latest = false, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `;
    const result = await this.pool.query(sql, [id]);

    return result.rowCount > 0;
  }

  async listSchemes(options?: {
    category?: KnowledgeCategory;
    region?: string;
    status?: SchemeStatus;
    language?: LanguageCode;
    limit?: number;
  }): Promise<Scheme[]> {
    if (!this.pool || !this.initialized) {
      return [];
    }

    const conditions: string[] = ['is_latest = true'];
    const values: any[] = [];
    let paramIndex = 1;

    if (options?.category) {
      conditions.push(`category = $${paramIndex++}`);
      values.push(options.category);
    }
    if (options?.region) {
      conditions.push(`(region_type = 'all' OR region_value = $${paramIndex++})`);
      values.push(options.region);
    }
    if (options?.status) {
      conditions.push(`status = $${paramIndex++}`);
      values.push(options.status);
    }

    const limit = options?.limit || 100;
    values.push(limit);

    const sql = `
      SELECT * FROM schemes 
      WHERE ${conditions.join(' AND ')}
      ORDER BY updated_at DESC
      LIMIT $${paramIndex}
    `;

    const result = await this.pool.query(sql, values);
    return result.rows.map(row => this.rowToScheme(row));
  }

  async searchSchemes(query: string, limit: number = 10): Promise<Scheme[]> {
    if (!this.pool || !this.initialized) {
      return [];
    }

    const searchPattern = `%${query}%`;
    const sql = `
      SELECT * FROM schemes 
      WHERE is_latest = true 
        AND (name ILIKE $1 OR description ILIKE $1 OR $2 = ANY(tags))
      ORDER BY 
        CASE WHEN name ILIKE $1 THEN 1 ELSE 2 END,
        updated_at DESC
      LIMIT $3
    `;

    const result = await this.pool.query(sql, [searchPattern, query.toLowerCase(), limit]);
    return result.rows.map(row => this.rowToScheme(row));
  }

  async getSchemeCount(): Promise<number> {
    if (!this.pool || !this.initialized) {
      return 0;
    }

    const sql = 'SELECT COUNT(*) as count FROM schemes WHERE is_latest = true';
    const result = await this.pool.query(sql);
    return parseInt(result.rows[0].count, 10);
  }

  private rowToScheme(row: any): Scheme {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      shortDescription: row.short_description,
      category: row.category as KnowledgeCategory,
      subcategory: row.subcategory,
      region: {
        type: row.region_type as SchemeRegion['type'],
        value: row.region_value,
      } as SchemeRegion,
      officialSource: {
        url: row.source_url || '',
        publisher: row.source_publisher || '',
        sourceType: row.source_type as any || 'government',
        lastVerified: row.source_last_verified,
      },
      eligibilityCriteria: typeof row.eligibility_criteria === 'string' 
        ? JSON.parse(row.eligibility_criteria) 
        : row.eligibility_criteria || [],
      requiredDocuments: typeof row.required_documents === 'string'
        ? JSON.parse(row.required_documents)
        : row.required_documents || [],
      benefits: typeof row.benefits === 'string'
        ? JSON.parse(row.benefits)
        : row.benefits || [],
      applicationMethod: row.application_method as any || 'online',
      applicationUrl: row.application_url,
      deadline: row.deadline,
      status: row.status as SchemeStatus,
      lastVerified: row.source_last_verified,
      language: row.language || ['en'],
      tags: row.tags || [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      isDemo: row.is_demo,
      version: row.version?.toString() || '1',
    };
  }
}

/**
 * Singleton instance
 */
let store: ISchemeStore | null = null;

export async function getSchemeStore(): Promise<ISchemeStore> {
  if (!store) {
    store = new PostgreSQLSchemeStore();
    await store.initialize();
  }
  return store;
}
