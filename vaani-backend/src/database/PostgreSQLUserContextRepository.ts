/**
 * PostgreSQL User Context Repository - Phase 13
 * 
 * Persists user context data with source tracking and verification status.
 */

import { query, transaction, getPool, isDatabaseConnected } from './index';
import { v4 as uuidv4 } from 'uuid';

export interface UserContextRecord {
  id: string;
  userId: string;
  contextType: string;
  fieldName: string;
  fieldValue: string;
  source: 'user' | 'document';
  sourceDocumentId?: string;
  confidence?: number;
  isVerified: boolean;
  isSensitive: boolean;
  verifiedAt?: string;
  verifiedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IUserContextRepository {
  initialize(): Promise<void>;
  getUserContext(userId: string): Promise<Record<string, any>>;
  getUserContextByType(userId: string, contextType: string): Promise<Record<string, any>>;
  setContextField(
    userId: string,
    contextType: string,
    fieldName: string,
    value: any,
    options?: {
      source?: 'user' | 'document';
      sourceDocumentId?: string;
      confidence?: number;
      isVerified?: boolean;
    }
  ): Promise<void>;
  verifyField(userId: string, contextType: string, fieldName: string, verifiedBy: string): Promise<void>;
  deleteField(userId: string, contextType: string, fieldName: string): Promise<void>;
  getFieldSource(userId: string, contextType: string, fieldName: string): Promise<{
    source: 'user' | 'document';
    confidence?: number;
    isVerified: boolean;
    documentId?: string;
  } | null>;
}

export class PostgreSQLUserContextRepository implements IUserContextRepository {
  private initialized = false;
  private pool: any = null;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    this.pool = getPool();
    if (!this.pool || !isDatabaseConnected()) {
      console.log('⚠️  PostgreSQL not available for UserContextRepository');
      return;
    }

    try {
      // Ensure table exists
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS user_context (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          user_id UUID NOT NULL,
          context_type VARCHAR(50) NOT NULL,
          field_name VARCHAR(100) NOT NULL,
          field_value TEXT,
          source VARCHAR(20) DEFAULT 'user',
          source_document_id UUID,
          confidence DECIMAL(3,2),
          is_verified BOOLEAN DEFAULT false,
          is_sensitive BOOLEAN DEFAULT false,
          verified_at TIMESTAMP WITH TIME ZONE,
          verified_by UUID,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(user_id, context_type, field_name)
        )
      `);

      await this.pool.query(`
        CREATE INDEX IF NOT EXISTS idx_user_context_user_id ON user_context(user_id)
      `);

      this.initialized = true;
      console.log('✅ PostgreSQLUserContextRepository initialized');
    } catch (error) {
      console.error('Failed to initialize UserContextRepository:', error);
    }
  }

  async getUserContext(userId: string): Promise<Record<string, any>> {
    if (!this.pool || !this.initialized) {
      return this.getMockContext();
    }

    const sql = `
      SELECT context_type, field_name, field_value, source, confidence, is_verified, source_document_id
      FROM user_context
      WHERE user_id = $1
    `;

    const result = await this.pool.query(sql, [userId]);
    
    const context: Record<string, any> = {};
    for (const row of result.rows) {
      const type = row.context_type;
      const field = row.field_name;
      const value = row.field_value;

      if (!context[type]) {
        context[type] = {};
      }

      // Parse JSON values
      try {
        context[type][field] = JSON.parse(value);
      } catch {
        context[type][field] = value;
      }
    }

    return context;
  }

  async getUserContextByType(userId: string, contextType: string): Promise<Record<string, any>> {
    if (!this.pool || !this.initialized) {
      return {};
    }

    const sql = `
      SELECT field_name, field_value, source, confidence, is_verified, source_document_id
      FROM user_context
      WHERE user_id = $1 AND context_type = $2
    `;

    const result = await this.pool.query(sql, [userId, contextType]);
    
    const context: Record<string, any> = {};
    for (const row of result.rows) {
      try {
        context[row.field_name] = JSON.parse(row.field_value);
      } catch {
        context[row.field_name] = row.field_value;
      }
    }

    return context;
  }

  async setContextField(
    userId: string,
    contextType: string,
    fieldName: string,
    value: any,
    options?: {
      source?: 'user' | 'document';
      sourceDocumentId?: string;
      confidence?: number;
      isVerified?: boolean;
    }
  ): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[UserContext] Would set ${contextType}.${fieldName} for ${userId}`);
      return;
    }

    const sql = `
      INSERT INTO user_context (
        id, user_id, context_type, field_name, field_value,
        source, source_document_id, confidence, is_verified
      ) VALUES (
        uuid_generate_v4(), $1, $2, $3, $4, $5, $6, $7, $8
      )
      ON CONFLICT (user_id, context_type, field_name)
      DO UPDATE SET
        field_value = EXCLUDED.field_value,
        source = EXCLUDED.source,
        source_document_id = EXCLUDED.source_document_id,
        confidence = EXCLUDED.confidence,
        updated_at = CURRENT_TIMESTAMP
    `;

    const stringValue = typeof value === 'string' ? value : JSON.stringify(value);

    await this.pool.query(sql, [
      userId,
      contextType,
      fieldName,
      stringValue,
      options?.source || 'user',
      options?.sourceDocumentId || null,
      options?.confidence || null,
      options?.isVerified || false,
    ]);
  }

  async verifyField(userId: string, contextType: string, fieldName: string, verifiedBy: string): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[UserContext] Would verify ${contextType}.${fieldName}`);
      return;
    }

    const sql = `
      UPDATE user_context
      SET is_verified = true, verified_at = CURRENT_TIMESTAMP, verified_by = $4
      WHERE user_id = $1 AND context_type = $2 AND field_name = $3
    `;

    await this.pool.query(sql, [userId, contextType, fieldName, verifiedBy]);
  }

  async deleteField(userId: string, contextType: string, fieldName: string): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[UserContext] Would delete ${contextType}.${fieldName}`);
      return;
    }

    const sql = `
      DELETE FROM user_context
      WHERE user_id = $1 AND context_type = $2 AND field_name = $3
    `;

    await this.pool.query(sql, [userId, contextType, fieldName]);
  }

  async getFieldSource(
    userId: string,
    contextType: string,
    fieldName: string
  ): Promise<{
    source: 'user' | 'document';
    confidence?: number;
    isVerified: boolean;
    documentId?: string;
  } | null> {
    if (!this.pool || !this.initialized) {
      return null;
    }

    const sql = `
      SELECT source, confidence, is_verified, source_document_id
      FROM user_context
      WHERE user_id = $1 AND context_type = $2 AND field_name = $3
    `;

    const result = await this.pool.query(sql, [userId, contextType, fieldName]);
    
    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      source: row.source,
      confidence: row.confidence ? parseFloat(row.confidence) : undefined,
      isVerified: row.is_verified,
      documentId: row.source_document_id,
    };
  }

  // Mock context for development/fallback
  private getMockContext(): Record<string, any> {
    return {
      personal: {
        name: 'Demo User',
      },
      education: {
        level: 'higher_secondary',
        institution: 'Demo High School',
        currentClass: '12th',
        percentage: '85',
      },
      family: [
        {
          relation: 'parent',
          occupation: 'Farmer',
          annualIncome: '100000',
        },
      ],
      location: {
        state: 'Gujarat',
        district: 'Ahmedabad',
      },
    };
  }
}

/**
 * Singleton instance
 */
let repository: IUserContextRepository | null = null;

export async function getUserContextRepository(): Promise<IUserContextRepository> {
  if (!repository) {
    repository = new PostgreSQLUserContextRepository();
    await repository.initialize();
  }
  return repository;
}
