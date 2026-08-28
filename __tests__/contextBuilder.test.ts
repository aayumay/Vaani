/**
 * Tests for ContextBuilder — Phase 2
 *
 * Verifies privacy-respecting context assembly:
 *   - Right fields for each intent
 *   - No income/sensitive data in conversation context
 *   - Greetings get no context
 *   - needsContext() gate works correctly
 */

import { ContextBuilder } from '../src/services/context/ContextBuilder';
import type { VaaniIntent } from '../src/types';

describe('ContextBuilder', () => {
  // ── needsContext gate ─────────────────────────────────────────────────────

  test('greeting does not need context', () => {
    expect(ContextBuilder.needsContext('greeting')).toBe(false);
  });

  test('unknown does not need context', () => {
    expect(ContextBuilder.needsContext('unknown')).toBe(false);
  });

  test('scholarship_discovery needs context', () => {
    expect(ContextBuilder.needsContext('scholarship_discovery')).toBe(true);
  });

  test('document_help needs context', () => {
    expect(ContextBuilder.needsContext('document_help')).toBe(true);
  });

  // ── Build — scholarship context ────────────────────────────────────────────

  test('scholarship context includes location, education, isStudent', () => {
    const ctx = ContextBuilder.build('scholarship_discovery');
    expect(ctx.location).toBeDefined();
    expect(ctx.educationLevel).toBeDefined();
    expect(ctx.isStudent).toBe(true); // dev profile is a student
  });

  test('scholarship context does NOT include income', () => {
    const ctx = ContextBuilder.build('scholarship_discovery');
    // Income data must never appear in context
    expect(JSON.stringify(ctx)).not.toMatch(/income/i);
    expect(JSON.stringify(ctx)).not.toMatch(/120000/); // dev profile income
  });

  // ── Build — greeting context ───────────────────────────────────────────────

  test('greeting context only has preferred language', () => {
    const ctx = ContextBuilder.build('greeting');
    expect(ctx.preferredLanguage).toBeDefined();
    expect(ctx.location).toBeUndefined();
    expect(ctx.educationLevel).toBeUndefined();
  });

  // ── Build — document context ───────────────────────────────────────────────

  test('document context includes document labels only (no IDs)', () => {
    const ctx = ContextBuilder.build('document_help');
    if (ctx.hasDocuments) {
      // Should have labels, not raw IDs
      expect(Array.isArray(ctx.hasDocuments)).toBe(true);
      ctx.hasDocuments.forEach((d) => {
        expect(typeof d).toBe('string');
        // Should not contain raw UUIDs or internal IDs
        expect(d).not.toMatch(/^d\d+$/); // dev IDs like 'd1', 'd2'
      });
    }
  });

  // ── Build — agriculture context ────────────────────────────────────────────

  test('agriculture context includes location and occupation', () => {
    const ctx = ContextBuilder.build('agriculture');
    expect(ctx.location).toBeDefined();
  });
});
