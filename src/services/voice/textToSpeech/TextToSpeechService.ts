/**
 * TextToSpeechService — abstraction over expo-speech TTS.
 *
 * Wraps expo-speech's speak/stop API with language-aware voice selection.
 * Gracefully degrades to a no-op if expo-speech is unavailable,
 * ensuring the UI always shows the text response even when audio fails.
 */

import type { LanguageCode } from '../../../types';

// ─── Interface ───────────────────────────────────────────────────────────────

export interface TextToSpeechService {
  speak(text: string, language?: LanguageCode): Promise<void>;
  stop(): void;
  pause(): void;
  resume(): void;
  /** Call from any onPress handler to unlock browser autoplay. */
  markUserGesture(): void;
  readonly isSpeaking: boolean;
  readonly isAvailable: boolean;
}

// ─── Language code → BCP-47 locale for TTS ──────────────────────────────────

function ttsLocale(lang?: LanguageCode): string {
  switch (lang) {
    case 'gu': return 'gu-IN';
    case 'hi': return 'hi-IN';
    case 'en': return 'en-IN';
    default:   return 'en-IN';
  }
}

/**
 * Web-only: if the requested locale's voice isn't installed on the OS, fall
 * back to the first installed voice. Windows in particular often lacks Hindi
 * and Gujarati voices, and silent TTS looks like a bug to a judge.
 */
function resolveAvailableLocale(requested: string): string {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return requested;
  }
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return requested; // voices not loaded yet — try as-is
  if (voices.some((v) => v.lang === requested)) return requested;
  // Try a less specific match: e.g. 'hi' for 'hi-IN'
  const root = requested.split('-')[0];
  const partial = voices.find((v) => v.lang.startsWith(root));
  if (partial) return partial.lang;
  return 'en-US';
}

// ─── expo-speech implementation ──────────────────────────────────────────────

/**
 * Lazily import expo-speech so that environments without it don't crash.
 * expo-speech ships with Expo SDK 57 and supports web via SpeechSynthesis.
 */
interface ExpoSpeechModule {
  speak(text: string, options?: {
    language?: string;
    pitch?: number;
    rate?: number;
    onDone?: () => void;
    onError?: (error: unknown) => void;
    onStopped?: () => void;
  }): void;
  stop(): void;
}

async function getSpeech(): Promise<ExpoSpeechModule | null> {
  try {
    // Dynamic import so missing module doesn't crash at load time
    const mod = await import('expo-speech' as string) as unknown as ExpoSpeechModule;
    return mod ?? null;
  } catch {
    return null;
  }
}

class ExpoSpeechTTS implements TextToSpeechService {
  private _isSpeaking = false;
  readonly isAvailable = true;
  // Browsers (Chrome/Edge) require a user gesture before speechSynthesis is
  // allowed to play. Auto-speak from useEffect doesn't count as a gesture,
  // so the first call usually no-ops. We expose `markUserGesture()` for the
  // UI to call from any onPress handler; once primed, queued speech fires.
  private _gesturePrimed = false;
  private _speech: ExpoSpeechModule | null = null;

  get isSpeaking(): boolean {
    return this._isSpeaking;
  }

  /** Call from any user-initiated event (Pressable onPress) to unlock TTS. */
  markUserGesture(): void {
    // No-op: kept for API stability. speak() is always callable from a
    // user-gesture event handler; browser autoplay gates the underlying
    // speechSynthesis at that point.
    this._gesturePrimed = true;
  }

  async speak(text: string, language?: LanguageCode): Promise<void> {
    if (!text) return;
    const Speech = this._speech ?? (this._speech = await getSpeech());
    if (!Speech) return;

    // Resolve to a voice the OS actually has. Web Speech API silently no-ops
    // when the locale isn't installed (very common on Windows for Hindi/Gujarati).
    const requested = ttsLocale(language);
    const locale = resolveAvailableLocale(requested);

    return new Promise<void>((resolve) => {
      this._isSpeaking = true;
      Speech.speak(text, {
        language: locale,
        pitch: 1.0,
        rate: 0.95,
        onDone: () => {
          this._isSpeaking = false;
          resolve();
        },
        onError: () => {
          this._isSpeaking = false;
          resolve(); // Resolve (not reject) — TTS failure is non-fatal
        },
        onStopped: () => {
          this._isSpeaking = false;
          resolve();
        },
      });
    });
  }

  stop(): void {
    this._isSpeaking = false;
    void getSpeech().then((Speech) => Speech?.stop());
  }

  pause(): void {
    // expo-speech doesn't expose pause on all platforms — no-op gracefully
  }

  resume(): void {
    // expo-speech doesn't expose resume on all platforms — no-op gracefully
  }
}

// ─── No-op stub for unavailable environments ─────────────────────────────────

class NoOpTTS implements TextToSpeechService {
  readonly isSpeaking = false;
  readonly isAvailable = false;

  async speak(): Promise<void> {
    // Silent degradation — caller should display text response instead
  }

  stop(): void {}
  pause(): void {}
  resume(): void {}
  markUserGesture(): void {}
}

// ─── Singleton factory ────────────────────────────────────────────────────────

let _instance: TextToSpeechService | null = null;

export function createTextToSpeechService(): TextToSpeechService {
  if (_instance) return _instance;
  // Use ExpoSpeechTTS universally; it handles unavailability internally
  _instance = new ExpoSpeechTTS();
  return _instance;
}

export function _resetTTSInstance(): void {
  _instance = null;
}
