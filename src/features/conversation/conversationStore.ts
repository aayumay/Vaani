/**
 * conversationStore — Phase 2 upgrade.
 *
 * Keeps the same external API (addMessage, getMessages, getSession, subscribe,
 * clearConversation) so no components need to change.
 *
 * NEW in Phase 2:
 *   - Writes to ConversationRepository (AsyncStorage-backed)
 *   - Loads persisted messages on first access
 *   - Maintains recent history slice for multi-turn AI requests
 */

import { conversationRepository } from './ConversationRepository';
import type { ConversationMessage, ConversationSession } from '../../types';

let _session: ConversationSession = _freshSession();
let _listeners: Array<(messages: ConversationMessage[]) => void> = [];
let _initialized = false;

function _freshSession(): ConversationSession {
  return {
    id: _uuid(),
    userId: 'dev-aayush-001', // Phase 2: comes from UserContextService in Phase 3
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/** Initialize from persistent storage — call once at app start */
export async function initConversationStore(): Promise<void> {
  if (_initialized) return;
  _initialized = true;
  try {
    const persistedSession = await conversationRepository.getActiveSession('dev-aayush-001');
    if (persistedSession.messages.length > 0) {
      _session = persistedSession;
      _notify();
    } else {
      // Use the fresh session but record its ID for persistence
      _session.id = persistedSession.id;
    }
  } catch {
    // Non-fatal — continue with in-memory session
  }
}

/** Add a message to the current session */
export function addMessage(
  msg: Omit<ConversationMessage, 'id' | 'timestamp'>
): ConversationMessage {
  const full: ConversationMessage = {
    ...msg,
    id: _uuid(),
    timestamp: Date.now(),
  };
  _session.messages = [..._session.messages, full];
  _session.updatedAt = Date.now();
  _notify();
  // Persist asynchronously — non-blocking
  void conversationRepository.saveMessage(full).catch(() => {
    // Non-fatal persistence error
  });
  return full;
}

/** Get a snapshot of current messages */
export function getMessages(): ConversationMessage[] {
  return _session.messages;
}

/** Get the current session (read-only snapshot) */
export function getSession(): Readonly<ConversationSession> {
  return _session;
}

/**
 * Get the last N turns as history for multi-turn AI requests.
 * Returns alternating user/vaani messages, most recent last.
 */
export function getRecentHistory(
  maxTurns = 10
): Array<{ role: 'user' | 'vaani'; text: string }> {
  return _session.messages
    .slice(-maxTurns)
    .map((m) => ({ role: m.author, text: m.text }));
}

/** Subscribe to message changes. Returns an unsubscribe function. */
export function subscribe(
  listener: (messages: ConversationMessage[]) => void
): () => void {
  _listeners.push(listener);
  listener(_session.messages);
  return () => {
    _listeners = _listeners.filter((l) => l !== listener);
  };
}

/** Clear all messages and start a new session */
export async function clearConversation(): Promise<void> {
  try {
    await conversationRepository.clearConversation(_session.id);
  } catch {
    // Non-fatal
  }
  _session = _freshSession();
  _initialized = false;
  _notify();
}

function _notify(): void {
  _listeners.forEach((l) => l(_session.messages));
}

function _uuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
