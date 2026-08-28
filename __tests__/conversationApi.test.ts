/**
 * Tests for mockConversationApi — Phase 2
 *
 * Verifies:
 *   - Multi-turn context awareness (follow-up grade detection)
 *   - Source cards returned for scholarship/form queries
 *   - isGrounded flag set correctly
 *   - Joke / off-topic does NOT trigger sources
 *   - Language detection works for Gujarati/Hindi
 */

import { postMockConversation } from '../src/services/api/mockConversationApi';
import type { AIRequest } from '../src/types';

function makeReq(overrides: Partial<AIRequest> = {}): AIRequest {
  return {
    message: 'What can you help me with?',
    language: 'en',
    conversationId: 'test-session-001',
    userId: 'test-user',
    ...overrides,
  };
}

describe('mockConversationApi — Phase 2', () => {
  test('returns a valid AIResponse shape', async () => {
    const res = await postMockConversation(makeReq());
    expect(typeof res.message).toBe('string');
    expect(res.message.length).toBeGreaterThan(0);
    expect(typeof res.conversationId).toBe('string');
    expect(Array.isArray(res.sources)).toBe(true);
    expect(typeof res.isGrounded).toBe('boolean');
  });

  test('scholarship query returns sources', async () => {
    const res = await postMockConversation(
      makeReq({ message: 'Mare scholarship joiye', language: 'gu' })
    );
    expect(res.intent).toBe('scholarship');
    expect(res.sources!.length).toBeGreaterThan(0);
    expect(res.isGrounded).toBe(true);
  });

  test('scholarship source is labelled as demo', async () => {
    const res = await postMockConversation(
      makeReq({ message: 'What scholarship can I get?', language: 'en' })
    );
    expect(res.sources![0]!.isDemo).toBe(true);
    expect(res.sources![0]!.trustLevel).toBe('demo');
  });

  test('greeting returns no sources', async () => {
    const res = await postMockConversation(
      makeReq({ message: 'Hello', language: 'en' })
    );
    expect(res.sources).toHaveLength(0);
    expect(res.isGrounded).toBe(false);
  });

  test('joke does not return scholarship sources', async () => {
    const res = await postMockConversation(
      makeReq({ message: 'Tell me a joke', language: 'en' })
    );
    // Should fall through to default — no sources
    expect(res.sources).toHaveLength(0);
  });

  test('multi-turn: grade follow-up recognized after scholarship context', async () => {
    const history = [
      { role: 'user' as const, text: 'Mare scholarship joiye' },
      { role: 'vaani' as const, text: 'Scholarship ke liye education level batao.' },
    ];
    const res = await postMockConversation(
      makeReq({ message: 'Hu 9th ma chu', language: 'gu', history })
    );
    expect(res.intent).toBe('followup_grade');
    expect(res.sources!.length).toBeGreaterThan(0);
  });

  test('Gujarati response for gu language', async () => {
    const res = await postMockConversation(
      makeReq({ message: 'Mare scholarship joiye', language: 'gu' })
    );
    expect(res.language).toBe('gu');
    // Gujarati response should contain Gujarati words
    expect(res.message).toMatch(/che|tamara|joie|rite/i);
  });

  test('conversationId is preserved in response', async () => {
    const res = await postMockConversation(
      makeReq({ conversationId: 'test-preserve-id' })
    );
    expect(res.conversationId).toBe('test-preserve-id');
  });
});
