/**
 * SpeechToTextService — abstraction over the STT provider.
 *
 * Implementations:
 *   WebSpeechSTT   — uses the browser's SpeechRecognition API (Expo Web / Chrome)
 *   MockSTT        — returns configurable mock transcripts (dev / test / Expo Go)
 *
 * The factory function `createSpeechToTextService()` auto-selects the right
 * implementation based on environment availability and the MOCK_AI flag.
 */

import { MOCK_AI } from '../../../config/env';
import type { LanguageCode, SpeechResult, VaaniError } from '../../../types';

// ─── Interface ───────────────────────────────────────────────────────────────

export interface SpeechToTextService {
  startListening(language?: LanguageCode): Promise<SpeechResult>;
  stopListening(): void;
  cancelListening(): void;
  readonly isAvailable: boolean;
}

// ─── Language code → BCP-47 tag mapping ─────────────────────────────────────

function toBcp47(lang?: LanguageCode): string {
  switch (lang) {
    case 'gu': return 'gu-IN';
    case 'hi': return 'hi-IN';
    case 'en': return 'en-IN';
    default:   return 'hi-IN'; // broad South-Asian default
  }
}

// ─── Web Speech API implementation ──────────────────────────────────────────

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognition;
    webkitSpeechRecognition?: new () => SpeechRecognition;
  }
}

interface SpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onnomatch: (() => void) | null;
}

interface SpeechRecognitionEvent {
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

interface SpeechRecognitionErrorEvent {
  error: string;
  message: string;
}

function isBrowserSTTAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  return !!(window.SpeechRecognition ?? window.webkitSpeechRecognition);
}

class WebSpeechSTT implements SpeechToTextService {
  private _recognition: SpeechRecognition | null = null;
  private _cancelled = false;

  readonly isAvailable = true;

  startListening(language?: LanguageCode): Promise<SpeechResult> {
    this._cancelled = false;

    return new Promise<SpeechResult>((resolve, reject) => {
      const SpeechRecognitionCtor =
        window.SpeechRecognition ?? window.webkitSpeechRecognition;

      if (!SpeechRecognitionCtor) {
        const err: VaaniError = {
          code: 'MIC_UNAVAILABLE',
          userMessage: "Speech recognition isn't available in this browser.",
        };
        reject(err);
        return;
      }

      const recognition = new SpeechRecognitionCtor();
      this._recognition = recognition;
      recognition.lang = toBcp47(language);
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        if (this._cancelled) return;
        const result = event.results[0];
        if (result) {
          const alt = result[0];
          resolve({
            transcript: alt?.transcript ?? '',
            language: language ?? 'en',
            confidence: alt?.confidence ?? 1,
          });
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        if (this._cancelled) return;
        if (event.error === 'not-allowed' || event.error === 'permission-denied') {
          const err: VaaniError = {
            code: 'MIC_PERMISSION_DENIED',
            userMessage: "I couldn't access your microphone.",
            technical: event.error,
          };
          reject(err);
        } else {
          const err: VaaniError = {
            code: 'STT_FAILED',
            userMessage: "I couldn't understand that. Try again?",
            technical: event.error,
          };
          reject(err);
        }
      };

      recognition.onnomatch = () => {
        if (this._cancelled) return;
        const err: VaaniError = {
          code: 'STT_FAILED',
          userMessage: "I couldn't understand that. Try again?",
        };
        reject(err);
      };

      recognition.onend = () => {
        // If no result or error fired yet, the recognition ended without speech
        // This is handled by onerror/onnomatch — onend is informational only
      };

      try {
        recognition.start();
      } catch (e) {
        const err: VaaniError = {
          code: 'MIC_UNAVAILABLE',
          userMessage: "I couldn't access your microphone.",
          technical: String(e),
        };
        reject(err);
      }
    });
  }

  stopListening(): void {
    this._recognition?.stop();
  }

  cancelListening(): void {
    this._cancelled = true;
    this._recognition?.abort();
    this._recognition = null;
  }
}

// ─── Mock STT implementation ─────────────────────────────────────────────────

const MOCK_TRANSCRIPTS: Record<string, { transcript: string; language: LanguageCode }> = {
  // Defaults MUST be dictionary entries — otherwise the loop shows
  // "Translation unavailable" forever. Each default translates cleanly
  // both directions.
  default: { transcript: 'mujhe station jaana hai', language: 'hi' },
  en:      { transcript: 'i need a scholarship',    language: 'en' },
  hi:      { transcript: 'mujhe station jaana hai', language: 'hi' },
  gu:      { transcript: 'aabhar',                  language: 'gu' },
};

let _mockTranscriptOverride: string | null = null;

/**
 * Queue of {text, language} entries for deterministic two-way testing.
 * Each call to startListening() pops the first entry.
 * When empty, falls back to _mockTranscriptOverride or the language default.
 */
let _mockTranscriptQueue: Array<{ transcript: string; language: LanguageCode }> = [];

/** Override the next mock transcript (single-shot, useful in unit tests). */
export function setMockTranscript(text: string): void {
  _mockTranscriptOverride = text;
}

/**
 * Set an ordered queue of transcripts for two-way conversation testing.
 * Each call to startListening() consumes the next entry.
 *
 * Example — alternating hi/en turns:
 *   setMockTranscriptQueue([
 *     { transcript: 'Mere liye koi scholarship hai?', language: 'hi' },
 *     { transcript: 'What can you help me with?',    language: 'en' },
 *     { transcript: 'Mujhe doctor ke paas jaana hai', language: 'hi' },
 *     { transcript: 'Can you help me?',              language: 'en' },
 *   ]);
 *
 * Does NOT affect production code paths (only used when MOCK_AI is true).
 */
export function setMockTranscriptQueue(
  queue: Array<{ transcript: string; language: LanguageCode }>
): void {
  _mockTranscriptQueue = [...queue];
}

/** Clear the mock queue and any single-shot override. */
export function clearMockTranscriptQueue(): void {
  _mockTranscriptQueue = [];
  _mockTranscriptOverride = null;
}

/** Returns true if a queue or single-shot override is currently pending. */
export function hasPendingMockTranscript(): boolean {
  return _mockTranscriptQueue.length > 0 || _mockTranscriptOverride !== null;
}

class MockSTT implements SpeechToTextService {
  private _cancelled = false;
  private _timer: ReturnType<typeof setTimeout> | null = null;

  readonly isAvailable = true;

  startListening(language?: LanguageCode): Promise<SpeechResult> {
    this._cancelled = false;
    return new Promise<SpeechResult>((resolve, reject) => {
      this._timer = setTimeout(() => {
        if (this._cancelled) {
          const err: VaaniError = {
            code: 'STT_FAILED',
            userMessage: 'Listening was cancelled.',
          };
          reject(err);
          return;
        }

        // 1. Pop from queue if available (two-way testing support)
        if (_mockTranscriptQueue.length > 0) {
          const entry = _mockTranscriptQueue.shift()!;
          resolve({ transcript: entry.transcript, language: entry.language, confidence: 0.95 });
          return;
        }

        // 2. Single-shot override
        if (_mockTranscriptOverride !== null) {
          const override = _mockTranscriptOverride;
          _mockTranscriptOverride = null; // consume
          resolve({ transcript: override, language: language ?? 'hi', confidence: 0.95 });
          return;
        }

        // 3. Default language-keyed transcript
        const key = language ?? 'default';
        const entry = MOCK_TRANSCRIPTS[key] ?? MOCK_TRANSCRIPTS.default!;
        resolve({
          transcript: entry.transcript,
          language: entry.language,
          confidence: 0.95,
        });
      }, 2_000); // Simulate ~2 s of listening
    });
  }

  stopListening(): void {
    // No-op for mock — let the timer fire
  }

  cancelListening(): void {
    this._cancelled = true;
    if (this._timer !== null) {
      clearTimeout(this._timer);
      this._timer = null;
    }
  }
}

// ─── Unavailable stub (fails gracefully) ────────────────────────────────────

class UnavailableSTT implements SpeechToTextService {
  readonly isAvailable = false;

  startListening(): Promise<SpeechResult> {
    const err: VaaniError = {
      code: 'MIC_UNAVAILABLE',
      userMessage: "Speech recognition isn't available on this device.",
    };
    return Promise.reject(err);
  }

  stopListening(): void {}
  cancelListening(): void {}
}

// ─── Factory ─────────────────────────────────────────────────────────────────

let _instance: SpeechToTextService | null = null;
let _forceMock = false;

/** Force the MockSTT implementation regardless of MOCK_AI env. The voice
 *  screen calls this on mount so the auto-started demo loop never hangs on
 *  the browser's user-gesture gate. */
export function forceMockSpeechToText(): void {
  _forceMock = true;
  _instance = new MockSTT();
}

/** Returns the appropriate STT implementation for the current environment */
export function createSpeechToTextService(): SpeechToTextService {
  if (_instance) return _instance;

  if (_forceMock || MOCK_AI) {
    _instance = new MockSTT();
  } else if (isBrowserSTTAvailable()) {
    _instance = new WebSpeechSTT();
  } else {
    // React Native bare / Expo Go without Web Speech — graceful degradation
    _instance = new UnavailableSTT();
  }

  return _instance;
}

/** Reset the singleton (for testing) */
export function _resetSTTInstance(): void {
  _instance = null;
}
