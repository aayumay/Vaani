/**
 * PostgreSQL Conversation Repository - Phase 13
 * 
 * Persists conversation sessions and messages.
 */

import { getPool, isDatabaseConnected } from './index';
import { v4 as uuidv4 } from 'uuid';

export interface ConversationSessionRecord {
  id: string;
  userId: string;
  language: string;
  createdAt: string;
  lastActivityAt: string;
  endedAt?: string;
  metadata?: any;
}

export interface ConversationMessageRecord {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  language?: string;
  intent?: string;
  confidence?: number;
  sources?: any[];
  createdAt: string;
}

export interface IConversationRepository {
  initialize(): Promise<void>;
  createSession(userId: string, language?: string): Promise<string>;
  getSession(sessionId: string): Promise<ConversationSessionRecord | null>;
  updateSessionActivity(sessionId: string): Promise<void>;
  endSession(sessionId: string): Promise<void>;
  getUserSessions(userId: string, limit?: number): Promise<ConversationSessionRecord[]>;
  
  addMessage(sessionId: string, message: Omit<ConversationMessageRecord, 'id' | 'sessionId' | 'createdAt'>): Promise<string>;
  getMessages(sessionId: string, limit?: number): Promise<ConversationMessageRecord[]>;
  getRecentMessages(sessionId: string, count: number): Promise<ConversationMessageRecord[]>;
}

export class PostgreSQLConversationRepository implements IConversationRepository {
  private pool: any = null;
  private initialized = false;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    this.pool = getPool();
    if (!this.pool || !isDatabaseConnected()) {
      console.log('⚠️  PostgreSQL not available for ConversationRepository');
      return;
    }

    try {
      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS conversation_sessions (
          id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
          user_id UUID NOT NULL,
          language VARCHAR(10) DEFAULT 'en',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          ended_at TIMESTAMP WITH TIME ZONE,
          metadata JSONB DEFAULT '{}'
        )
      `);

      await this.pool.query(`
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
        )
      `);

      await this.pool.query(`
        CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON conversation_sessions(user_id)
      `);
      await this.pool.query(`
        CREATE INDEX IF NOT EXISTS idx_messages_session_id ON conversation_messages(session_id)
      `);

      this.initialized = true;
      console.log('✅ PostgreSQLConversationRepository initialized');
    } catch (error) {
      console.error('Failed to initialize ConversationRepository:', error);
    }
  }

  async createSession(userId: string, language: string = 'en'): Promise<string> {
    if (!this.pool || !this.initialized) {
      const id = uuidv4();
      console.log(`[ConversationRepo] Would create session: ${id}`);
      return id;
    }

    const sql = `
      INSERT INTO conversation_sessions (id, user_id, language)
      VALUES (uuid_generate_v4(), $1, $2)
      RETURNING id
    `;

    const result = await this.pool.query(sql, [userId, language]);
    return result.rows[0].id;
  }

  async getSession(sessionId: string): Promise<ConversationSessionRecord | null> {
    if (!this.pool || !this.initialized) {
      return null;
    }

    const sql = 'SELECT * FROM conversation_sessions WHERE id = $1';
    const result = await this.pool.query(sql, [sessionId]);

    if (result.rows.length === 0) return null;

    return this.rowToSession(result.rows[0]);
  }

  async updateSessionActivity(sessionId: string): Promise<void> {
    if (!this.pool || !this.initialized) return;

    const sql = `
      UPDATE conversation_sessions 
      SET last_activity_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `;
    await this.pool.query(sql, [sessionId]);
  }

  async endSession(sessionId: string): Promise<void> {
    if (!this.pool || !this.initialized) return;

    const sql = `
      UPDATE conversation_sessions 
      SET ended_at = CURRENT_TIMESTAMP, last_activity_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `;
    await this.pool.query(sql, [sessionId]);
  }

  async getUserSessions(userId: string, limit: number = 10): Promise<ConversationSessionRecord[]> {
    if (!this.pool || !this.initialized) {
      return [];
    }

    const sql = `
      SELECT * FROM conversation_sessions 
      WHERE user_id = $1
      ORDER BY last_activity_at DESC
      LIMIT $2
    `;
    const result = await this.pool.query(sql, [userId, limit]);

    return result.rows.map(row => this.rowToSession(row));
  }

  async addMessage(
    sessionId: string,
    message: Omit<ConversationMessageRecord, 'id' | 'sessionId' | 'createdAt'>
  ): Promise<string> {
    if (!this.pool || !this.initialized) {
      const id = uuidv4();
      console.log(`[ConversationRepo] Would add message to session ${sessionId}: ${id}`);
      return id;
    }

    const sql = `
      INSERT INTO conversation_messages (
        id, session_id, role, content, language, intent, confidence, sources
      ) VALUES (
        uuid_generate_v4(), $1, $2, $3, $4, $5, $6, $7
      )
      RETURNING id
    `;

    const result = await this.pool.query(sql, [
      sessionId,
      message.role,
      message.content,
      message.language || null,
      message.intent || null,
      message.confidence || null,
      JSON.stringify(message.sources || []),
    ]);

    // Update session activity
    await this.updateSessionActivity(sessionId);

    return result.rows[0].id;
  }

  async getMessages(sessionId: string, limit: number = 100): Promise<ConversationMessageRecord[]> {
    if (!this.pool || !this.initialized) {
      return [];
    }

    const sql = `
      SELECT * FROM conversation_messages 
      WHERE session_id = $1
      ORDER BY created_at ASC
      LIMIT $2
    `;
    const result = await this.pool.query(sql, [sessionId, limit]);

    return result.rows.map(row => this.rowToMessage(row));
  }

  async getRecentMessages(sessionId: string, count: number): Promise<ConversationMessageRecord[]> {
    if (!this.pool || !this.initialized) {
      return [];
    }

    const sql = `
      SELECT * FROM conversation_messages 
      WHERE session_id = $1
      ORDER BY created_at DESC
      LIMIT $2
    `;
    const result = await this.pool.query(sql, [sessionId, count]);

    return result.rows.map(row => this.rowToMessage(row)).reverse();
  }

  private rowToSession(row: any): ConversationSessionRecord {
    return {
      id: row.id,
      userId: row.user_id,
      language: row.language,
      createdAt: row.created_at,
      lastActivityAt: row.last_activity_at,
      endedAt: row.ended_at,
      metadata: row.metadata,
    };
  }

  private rowToMessage(row: any): ConversationMessageRecord {
    return {
      id: row.id,
      sessionId: row.session_id,
      role: row.role,
      content: row.content,
      language: row.language,
      intent: row.intent,
      confidence: row.confidence ? parseFloat(row.confidence) : undefined,
      sources: row.sources,
      createdAt: row.created_at,
    };
  }
}

/**
 * Singleton instance
 */
let repository: IConversationRepository | null = null;

export async function getConversationRepository(): Promise<IConversationRepository> {
  if (!repository) {
    repository = new PostgreSQLConversationRepository();
    await repository.initialize();
  }
  return repository;
}
