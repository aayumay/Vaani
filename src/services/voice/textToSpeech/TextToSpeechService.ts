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

  get isSpeaking(): boolean {
    return this._isSpeaking;
  }

  async speak(text: string, language?: LanguageCode): Promise<void> {
    const Speech = await getSpeech();
    if (!Speech) return;

    return new Promise<void>((resolve) => {
      this._isSpeaking = true;
      Speech.speak(text, {
        language: ttsLocale(language),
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
