/**
 * ConversationRepository — persistence abstraction for conversation history.
 *
 * Interface is provider-independent.
 * Phase 2 implementation: AsyncStorage-backed (survives app restarts).
 * Phase 3 can swap to backend API without changing any consumer code.
 *
 * ARCHITECTURE NOTE:
 *   Components and hooks never call AsyncStorage directly.
 *   All persistence flows through this repository.
 */

import type { ConversationMessage, ConversationSession } from '../../types';

// ─── Interface ────────────────────────────────────────────────────────────────

export interface IConversationRepository {
  /** Persist a new message to the current session */
  saveMessage(message: ConversationMessage): Promise<void>;

  /** Get all messages for a session */
  getConversation(sessionId: string): Promise<ConversationMessage[]>;

  /** Get or create the active session for a user */
  getActiveSession(userId: string): Promise<ConversationSession>;

  /** List all stored session summaries (id + timestamps) */
  listConversations(userId: string): Promise<ConversationSession[]>;

  /** Clear all messages in a session */
  clearConversation(sessionId: string): Promise<void>;

  /** Delete an entire session */
  deleteSession(sessionId: string): Promise<void>;
}

// ─── AsyncStorage implementation ──────────────────────────────────────────────

const STORAGE_PREFIX = '@vaani:conversation:';
const ACTIVE_SESSION_KEY = (userId: string) => `@vaani:active_session:${userId}`;
const SESSION_LIST_KEY = (userId: string) => `@vaani:session_list:${userId}`;

/**
 * Lazily import AsyncStorage so web builds don't crash.
 * On web, falls back to localStorage via the async-storage web adapter.
 */
async function getStorage() {
  try {
    const mod = await import('@react-native-async-storage/async-storage' as string) as {
      default: {
        getItem(key: string): Promise<string | null>;
        setItem(key: string, value: string): Promise<void>;
        removeItem(key: string): Promise<void>;
        getAllKeys(): Promise<string[]>;
      };
    };
    return mod.default;
  } catch {
    // Fallback for environments without AsyncStorage — in-memory only
    return null;
  }
}

class AsyncStorageRepository implements IConversationRepository {
  private _sessionsCache: Map<string, ConversationSession> = new Map();
  private _loaded = false;

  async saveMessage(message: ConversationMessage): Promise<void> {
    try {
      const session = await this.getActiveSession(message.author === 'user' ? 'current' : 'current');
      const updated = {
        ...session,
        messages: [...session.messages, message],
        updatedAt: Date.now(),
      };
      this._sessionsCache.set(session.id, updated);
      await this._persist(session.id, updated);
    } catch {
      // Non-fatal — message already lives in memory store
    }
  }

  async getConversation(sessionId: string): Promise<ConversationMessage[]> {
    const session = await this._load(sessionId);
    return session?.messages ?? [];
  }

  async getActiveSession(userId: string): Promise<ConversationSession> {
    try {
      const storage = await getStorage();
      if (storage) {
        const activeId = await storage.getItem(ACTIVE_SESSION_KEY(userId));
        if (activeId) {
          const session = await this._load(activeId);
          if (session) {
            this._sessionsCache.set(activeId, session);
            return session;
          }
        }
      }
    } catch {
      // Fall through to create new session
    }

    // Create new session
    const session: ConversationSession = {
      id: _uuid(),
      userId,
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    this._sessionsCache.set(session.id, session);

    try {
      const storage = await getStorage();
      if (storage) {
        await storage.setItem(ACTIVE_SESSION_KEY(userId), session.id);
        await this._persist(session.id, session);
        await this._addToSessionList(userId, session.id);
      }
    } catch {
      // In-memory fallback
    }

    return session;
  }

  async listConversations(userId: string): Promise<ConversationSession[]> {
    try {
      const storage = await getStorage();
      if (!storage) return [];
      const listJson = await storage.getItem(SESSION_LIST_KEY(userId));
      if (!listJson) return [];
      const ids = JSON.parse(listJson) as string[];
      const sessions = await Promise.all(ids.map((id) => this._load(id)));
      return sessions.filter((s): s is ConversationSession => s !== null);
    } catch {
      return Array.from(this._sessionsCache.values());
    }
  }

  async clearConversation(sessionId: string): Promise<void> {
    const session = this._sessionsCache.get(sessionId);
    if (session) {
      const cleared = { ...session, messages: [], updatedAt: Date.now() };
      this._sessionsCache.set(sessionId, cleared);
      await this._persist(sessionId, cleared);
    }
  }

  async deleteSession(sessionId: string): Promise<void> {
    this._sessionsCache.delete(sessionId);
    try {
      const storage = await getStorage();
      await storage?.removeItem(`${STORAGE_PREFIX}${sessionId}`);
    } catch {
      // Non-fatal
    }
  }

  private async _persist(sessionId: string, session: ConversationSession): Promise<void> {
    try {
      const storage = await getStorage();
      if (storage) {
        await storage.setItem(`${STORAGE_PREFIX}${sessionId}`, JSON.stringify(session));
      }
    } catch {
      // Non-fatal — data lives in memory cache
    }
  }

  private async _load(sessionId: string): Promise<ConversationSession | null> {
    if (this._sessionsCache.has(sessionId)) {
      return this._sessionsCache.get(sessionId)!;
    }
    try {
      const storage = await getStorage();
      if (!storage) return null;
      const json = await storage.getItem(`${STORAGE_PREFIX}${sessionId}`);
      if (!json) return null;
      const session = JSON.parse(json) as ConversationSession;
      this._sessionsCache.set(sessionId, session);
      return session;
    } catch {
      return null;
    }
  }

  private async _addToSessionList(userId: string, sessionId: string): Promise<void> {
    try {
      const storage = await getStorage();
      if (!storage) return;
      const key = SESSION_LIST_KEY(userId);
      const existing = await storage.getItem(key);
      const list: string[] = existing ? (JSON.parse(existing) as string[]) : [];
      if (!list.includes(sessionId)) {
        list.push(sessionId);
        await storage.setItem(key, JSON.stringify(list));
      }
    } catch {
      // Non-fatal
    }
  }
}

function _uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Singleton repository instance */
export const conversationRepository = new AsyncStorageRepository();
