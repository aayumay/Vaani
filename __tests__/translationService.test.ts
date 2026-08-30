/**
 * Unit tests — translationService
 *
 * Run with: npx jest __tests__/translationService.test.ts
 */

import { translateText } from '../src/services/translation/translationService';

describe('translateText — demo dictionary', () => {
  // ── Known phrases resolve correctly ────────────────────────────────────────

  test('hi→en: "dhanyavaad" → "Thank you."', () => {
    const result = translateText('dhanyavaad', 'hi', 'en');
    expect(result).not.toBeNull();
    expect(result!.targetText).toBe('Thank you.');
    expect(result!.sourceLanguage).toBe('hi');
    expect(result!.targetLanguage).toBe('en');
    expect(result!.isDemo).toBe(true);
  });

  test('en→hi: "thank you" → "धन्यवाद।"', () => {
    const result = translateText('thank you', 'en', 'hi');
    expect(result).not.toBeNull();
    expect(result!.targetText).toBe('धन्यवाद।');
  });

  test('hi→en: MockSTT default phrase resolves', () => {
    const result = translateText('Mere liye koi scholarship hai?', 'hi', 'en');
    expect(result).not.toBeNull();
    expect(result!.targetText).toBe('Is there any scholarship for me?');
  });

  test('en→hi: MockSTT default phrase resolves', () => {
    const result = translateText('What can you help me with?', 'en', 'hi');
    expect(result).not.toBeNull();
    expect(result!.targetText).toBe('आप मेरी किस तरह मदद कर सकते हैं?');
  });

  test('gu→en: MockSTT default Gujarati phrase resolves', () => {
    const result = translateText('Mara mate koi scholarship che?', 'gu', 'en');
    expect(result).not.toBeNull();
    expect(result!.targetText).toBe('Is there any scholarship for me?');
  });

  // ── Normalisation — case, trailing punctuation ─────────────────────────────

  test('normalises case: "THANK YOU" → same as "thank you"', () => {
    const result = translateText('THANK YOU', 'en', 'hi');
    expect(result).not.toBeNull();
    expect(result!.targetText).toBe('धन्यवाद।');
  });

  test('normalises trailing punctuation: "thank you." → same as "thank you"', () => {
    const result = translateText('thank you.', 'en', 'hi');
    expect(result).not.toBeNull();
    expect(result!.targetText).toBe('धन्यवाद।');
  });

  // ── Same-language → null ───────────────────────────────────────────────────

  test('same source and target language returns null', () => {
    const result = translateText('hello', 'en', 'en');
    expect(result).toBeNull();
  });

  // ── Unknown phrase → null (no fabrication) ────────────────────────────────

  test('unknown phrase returns null — no fabricated translation', () => {
    const result = translateText('a completely unknown phrase xyz123', 'hi', 'en');
    expect(result).toBeNull();
  });

  test('null for unknown reverse direction', () => {
    const result = translateText('dhanyavaad', 'en', 'hi'); // exists only as hi→en
    expect(result).toBeNull();
  });

  // ── Two-way round-trip ────────────────────────────────────────────────────

  test('two-way round-trip: en→hi then hi→en both resolve', () => {
    const forward = translateText('please help me', 'en', 'hi');
    expect(forward).not.toBeNull();

    // The Hindi text won't round-trip via the English normaliser, but
    // the reverse entry should exist independently
    const reverse = translateText('kripya madad karein', 'hi', 'en');
    expect(reverse).not.toBeNull();
    expect(reverse!.targetText).toBe('Please help me.');
  });
});
