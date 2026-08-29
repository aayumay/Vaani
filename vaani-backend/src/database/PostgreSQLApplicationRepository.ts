/**
 * PostgreSQL Application Repository - Phase 13
 * 
 * Persists application drafts and submission status.
 */

import { getPool, isDatabaseConnected } from './index';
import { v4 as uuidv4 } from 'uuid';

export interface ApplicationRecord {
  id: string;
  userId: string;
  schemeId: string;
  schemeVersion: number;
  status: 'draft' | 'incomplete' | 'ready_for_review' | 'ready_to_submit' | 'submitted';
  fields: Record<string, any>;
  fieldSources: Record<string, { source: string; documentId?: string; confidence?: number }>;
  eligibilityTrace: any[];
  documents: Array<{ documentId: string; status: string }>;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  completedAt?: string;
  metadata?: any;
}

export interface IApplicationRepository {
  initialize(): Promise<void>;
  createApplication(userId: string, schemeId: string): Promise<string>;
  getApplication(id: string): Promise<ApplicationRecord | null>;
  getApplicationsByUser(userId: string): Promise<ApplicationRecord[]>;
  getApplicationsByScheme(userId: string, schemeId: string): Promise<ApplicationRecord[]>;
  updateApplication(id: string, updates: Partial<ApplicationRecord>): Promise<void>;
  updateField(id: string, fieldName: string, value: any, source: { source: string; documentId?: string; confidence?: number }): Promise<void>;
  updateStatus(id: string, status: ApplicationRecord['status']): Promise<void>;
  addDocument(id: string, documentId: string, status: string): Promise<void>;
  setEligibilityTrace(id: string, trace: any[]): Promise<void>;
  submitApplication(id: string): Promise<void>;
  deleteApplication(id: string): Promise<void>;
}

export class PostgreSQLApplicationRepository implements IApplicationRepository {
  private pool: any = null;
  private initialized = false;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    this.pool = getPool();
    if (!this.pool || !isDatabaseConnected()) {
      console.log('⚠️  PostgreSQL not available for ApplicationRepository');
      return;
    }

    try {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS applications (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          user_id UUID NOT NULL,
          scheme_id UUID NOT NULL,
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
        )
      `);

      await this.pool.query(`
        CREATE INDEX IF NOT EXISTS idx_applications_user_id ON applications(user_id)
      `);
      await this.pool.query(`
        CREATE INDEX IF NOT EXISTS idx_applications_scheme_id ON applications(scheme_id)
      `);
      await this.pool.query(`
        CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status)
      `);

      this.initialized = true;
      console.log('✅ PostgreSQLApplicationRepository initialized');
    } catch (error) {
      console.error('Failed to initialize ApplicationRepository:', error);
    }
  }

  async createApplication(userId: string, schemeId: string): Promise<string> {
    if (!this.pool || !this.initialized) {
      const id = uuidv4();
      console.log(`[ApplicationRepo] Would create application: ${id}`);
      return id;
    }

    const sql = `
      INSERT INTO applications (id, user_id, scheme_id)
      VALUES (uuid_generate_v4(), $1, $2)
      RETURNING id
    `;

    const result = await this.pool.query(sql, [userId, schemeId]);
    return result.rows[0].id;
  }

  async getApplication(id: string): Promise<ApplicationRecord | null> {
    if (!this.pool || !this.initialized) {
      return null;
    }

    const sql = 'SELECT * FROM applications WHERE id = $1';
    const result = await this.pool.query(sql, [id]);

    if (result.rows.length === 0) return null;

    return this.rowToRecord(result.rows[0]);
  }

  async getApplicationsByUser(userId: string): Promise<ApplicationRecord[]> {
    if (!this.pool || !this.initialized) {
      return [];
    }

    const sql = `
      SELECT * FROM applications 
      WHERE user_id = $1
      ORDER BY updated_at DESC
    `;
    const result = await this.pool.query(sql, [userId]);

    return result.rows.map(row => this.rowToRecord(row));
  }

  async getApplicationsByScheme(userId: string, schemeId: string): Promise<ApplicationRecord[]> {
    if (!this.pool || !this.initialized) {
      return [];
    }

    const sql = `
      SELECT * FROM applications 
      WHERE user_id = $1 AND scheme_id = $2
      ORDER BY updated_at DESC
    `;
    const result = await this.pool.query(sql, [userId, schemeId]);

    return result.rows.map(row => this.rowToRecord(row));
  }

  async updateApplication(id: string, updates: Partial<ApplicationRecord>): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[ApplicationRepo] Would update application: ${id}`);
      return;
    }

    const fields: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (updates.status !== undefined) {
      fields.push(`status = $${paramIndex++}`);
      values.push(updates.status);
    }
    if (updates.fields !== undefined) {
      fields.push(`fields = $${paramIndex++}`);
      values.push(JSON.stringify(updates.fields));
    }
    if (updates.fieldSources !== undefined) {
      fields.push(`field_sources = $${paramIndex++}`);
      values.push(JSON.stringify(updates.fieldSources));
    }
    if (updates.eligibilityTrace !== undefined) {
      fields.push(`eligibility_trace = $${paramIndex++}`);
      values.push(JSON.stringify(updates.eligibilityTrace));
    }
    if (updates.documents !== undefined) {
      fields.push(`documents = $${paramIndex++}`);
      values.push(JSON.stringify(updates.documents));
    }

    if (fields.length === 0) return;

    fields.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(id);

    const sql = `
      UPDATE applications 
      SET ${fields.join(', ')}
      WHERE id = $${paramIndex}
    `;

    await this.pool.query(sql, values);
  }

  async updateField(
    id: string,
    fieldName: string,
    value: any,
    source: { source: string; documentId?: string; confidence?: number }
  ): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[ApplicationRepo] Would update field: ${id}.${fieldName}`);
      return;
    }

    // Get current fields and field_sources
    const app = await this.getApplication(id);
    if (!app) return;

    const fields = { ...app.fields, [fieldName]: value };
    const fieldSources = { ...app.fieldSources, [fieldName]: source };

    const sql = `
      UPDATE applications 
      SET fields = $2, field_sources = $3, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `;

    await this.pool.query(sql, [id, JSON.stringify(fields), JSON.stringify(fieldSources)]);
  }

  async updateStatus(id: string, status: ApplicationRecord['status']): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[ApplicationRepo] Would update status: ${id} -> ${status}`);
      return;
    }

    const updates: string[] = ['status = $2', 'updated_at = CURRENT_TIMESTAMP'];
    const params: any[] = [id, status];

    if (status === 'submitted') {
      updates.push('submitted_at = CURRENT_TIMESTAMP');
    } else if (status === 'ready_to_submit' || status === 'ready_for_review') {
      updates.push('completed_at = CURRENT_TIMESTAMP');
    }

    const sql = `UPDATE applications SET ${updates.join(', ')} WHERE id = $1`;
    await this.pool.query(sql, params);
  }

  async addDocument(id: string, documentId: string, status: string): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[ApplicationRepo] Would add document: ${id} -> ${documentId}`);
      return;
    }

    const app = await this.getApplication(id);
    if (!app) return;

    const documents = [...(app.documents || []), { documentId, status }];

    const sql = `
      UPDATE applications 
      SET documents = $2, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `;

    await this.pool.query(sql, [id, JSON.stringify(documents)]);
  }

  async setEligibilityTrace(id: string, trace: any[]): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[ApplicationRepo] Would set eligibility trace: ${id}`);
      return;
    }

    const sql = `
      UPDATE applications 
      SET eligibility_trace = $2, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `;

    await this.pool.query(sql, [id, JSON.stringify(trace)]);
  }

  async submitApplication(id: string): Promise<void> {
    await this.updateStatus(id, 'submitted');
  }

  async deleteApplication(id: string): Promise<void> {
    if (!this.pool || !this.initialized) {
      console.log(`[ApplicationRepo] Would delete application: ${id}`);
      return;
    }

    const sql = 'DELETE FROM applications WHERE id = $1';
    await this.pool.query(sql, [id]);
  }

  private rowToRecord(row: any): ApplicationRecord {
    return {
      id: row.id,
      userId: row.user_id,
      schemeId: row.scheme_id,
      schemeVersion: row.scheme_version,
      status: row.status,
      fields: typeof row.fields === 'string' ? JSON.parse(row.fields) : row.fields,
      fieldSources: typeof row.field_sources === 'string' ? JSON.parse(row.field_sources) : row.field_sources,
      eligibilityTrace: typeof row.eligibility_trace === 'string' ? JSON.parse(row.eligibility_trace) : row.eligibility_trace,
      documents: typeof row.documents === 'string' ? JSON.parse(row.documents) : row.documents,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      submittedAt: row.submitted_at,
      completedAt: row.completed_at,
      metadata: row.metadata,
    };
  }
}

/**
 * Singleton instance
 */
let repository: IApplicationRepository | null = null;

export async function getApplicationRepository(): Promise<IApplicationRepository> {
  if (!repository) {
    repository = new PostgreSQLApplicationRepository();
    await repository.initialize();
  }
  return repository;
}
