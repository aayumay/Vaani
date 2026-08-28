/**
 * Tests for intentClassifier — Phase 2
 *
 * Covers: English, Hindi, Gujarati, mixed code-switching,
 *         greetings, unknowns, and all intent categories.
 */

import { classifyIntent } from '../src/services/context/intentClassifier';

describe('intentClassifier', () => {
  // ── Greetings ─────────────────────────────────────────────────────────────

  test('classifies English greeting', () => {
    expect(classifyIntent('Hello')).toBe('greeting');
    expect(classifyIntent('Hi there')).toBe('greeting');
  });

  test('classifies Hindi greeting', () => {
    expect(classifyIntent('Namaste')).toBe('greeting');
  });

  test('classifies Gujarati greeting', () => {
    expect(classifyIntent('Kem cho')).toBe('greeting');
  });

  // ── Scholarship discovery ─────────────────────────────────────────────────

  test('classifies Gujarati scholarship query', () => {
    const intent = classifyIntent('Mare scholarship joiye');
    expect(intent).toBe('scholarship_discovery');
  });

  test('classifies Hindi scholarship query', () => {
    const intent = classifyIntent('Mere liye koi scholarship hai?');
    expect(intent).toBe('scholarship_discovery');
  });

  test('classifies English scholarship query', () => {
    const intent = classifyIntent('What scholarships are available?');
    expect(intent).toBe('scholarship_discovery');
  });

  // ── Document help ─────────────────────────────────────────────────────────

  test('classifies document query', () => {
    expect(classifyIntent('Which documents do I need?')).toBe('document_help');
    expect(classifyIntent('Mara documents check karavo')).toBe('document_help');
  });

  // ── Application help ──────────────────────────────────────────────────────

  test('classifies application query', () => {
    expect(classifyIntent('How do I apply for this?')).toBe('application_help');
    expect(classifyIntent('Form kevi rite bharvu?')).toBe('application_help');
  });

  // ── Education ────────────────────────────────────────────────────────────

  test('classifies education query', () => {
    expect(classifyIntent('What happens after class 10 exams?')).toBe('education');
  });

  // ── Agriculture ──────────────────────────────────────────────────────────

  test('classifies agriculture query', () => {
    expect(classifyIntent('Kheti mate koi yojana che?')).toBe('agriculture');
  });

  // ── General question ─────────────────────────────────────────────────────

  test('classifies general question', () => {
    expect(classifyIntent('What can you help me with?')).toBe('general_question');
  });

  // ── Joke / off-topic — should NOT trigger RAG intents ────────────────────

  test('joke does not classify as scholarship', () => {
    const intent = classifyIntent('Tell me a joke');
    expect(intent).not.toBe('scholarship_discovery');
    expect(intent).not.toBe('document_help');
    expect(intent).not.toBe('application_help');
  });

  test('empty string returns general_question or unknown', () => {
    const intent = classifyIntent('');
    expect(['general_question', 'unknown']).toContain(intent);
  });
});
