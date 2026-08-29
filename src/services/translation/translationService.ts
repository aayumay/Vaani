/**
 * translationService — Phase 24: real-time language bridge.
 *
 * Provides deterministic demo translation between regional languages and
 * English. This is NOT a full machine-translation engine; it is a small,
 * clearly-labelled phrase dictionary that keeps the voice-translation UX
 * functional without a backend translation endpoint or an external MT SDK.
 *
 * The existing architecture already ships honest mock/demo providers
 * (MockSTT, MockAIProvider, mockConversationApi), and this service follows
 * that same pattern: real deterministic behavior for the phrases it knows,
 * and an explicit "no demo translation" result for everything else — never
 * a fabricated translation.
 */

import type { LanguageCode } from '../../types';
import { LANGUAGE_METADATA } from '../language/LanguageService';

export interface TranslationResult {
  sourceText: string;
  sourceLanguage: LanguageCode;
  targetText: string;
  targetLanguage: LanguageCode;
  /** Always true in the current demo implementation. */
  isDemo: boolean;
}

/** A translation that maps a normalized source phrase to its target text. */
type DemoEntry = { from: LanguageCode; to: LanguageCode; source: string; target: string };

const DEMO_ENTRIES: DemoEntry[] = [
  // Hindi → English
  { from: 'hi', to: 'en', source: 'mujhe kal bank jaana hai', target: 'I need to go to the bank tomorrow.' },
  { from: 'hi', to: 'en', source: 'mujhe station jaana hai', target: 'I need to go to the station.' },
  { from: 'hi', to: 'en', source: 'najdiki hospital kahan hai', target: 'Where is the nearest hospital?' },
  { from: 'hi', to: 'en', source: 'kripya madad karein', target: 'Please help me.' },
  { from: 'hi', to: 'en', source: 'dhanyavaad', target: 'Thank you.' },
  { from: 'hi', to: 'en', source: 'aap kaise hain', target: 'How are you?' },

  // Gujarati → English
  { from: 'gu', to: 'en', source: 'mare station javu che', target: 'I need to go to the station.' },
  { from: 'gu', to: 'en', source: 'najiki hospital kya che', target: 'Where is the nearest hospital?' },
  { from: 'gu', to: 'en', source: 'krupaya madad karo', target: 'Please help me.' },
  { from: 'gu', to: 'en', source: 'aabhar', target: 'Thank you.' },
  { from: 'gu', to: 'en', source: 'tame kem cho', target: 'How are you?' },

  // English → Hindi
  { from: 'en', to: 'hi', source: 'i need to go to the bank tomorrow', target: 'मुझे कल बैंक जाना है।' },
  { from: 'en', to: 'hi', source: 'i need to go to the station', target: 'मुझे स्टेशन जाना है।' },
  { from: 'en', to: 'hi', source: 'where is the nearest hospital', target: 'सबसे नज़दीकी अस्पताल कहाँ है?' },
  { from: 'en', to: 'hi', source: 'please help me', target: 'कृपया मेरी मदद करें।' },
  { from: 'en', to: 'hi', source: 'thank you', target: 'धन्यवाद।' },
  { from: 'en', to: 'hi', source: 'how are you', target: 'आप कैसे हैं?' },

  // English → Gujarati
  { from: 'en', to: 'gu', source: 'i need to go to the station', target: 'મારે સ્ટેશન જવું છે.' },
  { from: 'en', to: 'gu', source: 'where is the nearest hospital', target: 'સૌથી નજીકની હોસ્પિટલ ક્યાં છે?' },
  { from: 'en', to: 'gu', source: 'please help me', target: 'કૃપા કરીને મને મદદ કરો.' },
  { from: 'en', to: 'gu', source: 'thank you', target: 'આભાર.' },
  { from: 'en', to: 'gu', source: 'how are you', target: 'તમે કેમ છો?' },
];

function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/[।.?!,]+$/g, '');
}

/**
 * Translate text between two languages using the demo dictionary.
 * Returns null when no demo translation exists — the caller must NOT
 * fabricate a result.
 */
export function translateText(
  text: string,
  sourceLanguage: LanguageCode,
  targetLanguage: LanguageCode
): TranslationResult | null {
  if (sourceLanguage === targetLanguage) return null;

  const needle = normalize(text);
  const match = DEMO_ENTRIES.find(
    (e) => e.from === sourceLanguage && e.to === targetLanguage && normalize(e.source) === needle
  );

  if (!match) return null;

  return {
    sourceText: text.trim(),
    sourceLanguage,
    targetText: match.target,
    targetLanguage,
    isDemo: true,
  };
}

/**
 * Human-readable language label for the translation selector.
 */
export function languageLabel(lang: LanguageCode): string {
  return LANGUAGE_METADATA[lang]?.nativeName || LANGUAGE_METADATA[lang]?.name || lang;
}

export const TRANSLATION_LANGUAGES: LanguageCode[] = ['hi', 'gu', 'en', 'mr', 'bn', 'ta', 'te', 'kn', 'ml', 'pa', 'or', 'ur'];
