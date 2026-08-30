/**
 * useVoiceTranslation — Phase 24 real-time language bridge.
 *
 * TWO-WAY TALK-BACK LOOP — FIXED
 * ================================
 * The loop that was originally broken has been replaced with a proper
 * conversation-active state machine:
 *
 *   startConversation()
 *     → listen(sourceDir)
 *     → STT result
 *     → translate(sourceDir → targetDir)
 *     → speak(translation)          ← mic DISABLED during speech
 *     → TTS finishes
 *     → swap direction
 *     → listen(targetDir)           ← auto-restart, no button press needed
 *     → repeat
 *
 * ECHO PREVENTION
 * ---------------
 * isSpeakingRef is set true before tts.speak() and cleared only once the
 * returned Promise resolves. The microphone (STT) is only re-enabled after
 * that Promise resolves, so Vaani can never hear its own output.
 *
 * DIRECTION ALTERNATION
 * ----------------------
 * currentSourceRef tracks which language is the speaker's this turn.
 * After each successful turn it is toggled to the other language.
 *
 * INTERRUPTION
 * ------------
 * interrupt() calls tts.stop() which triggers the onStopped callback
 * inside expo-speech, causing the speak() Promise to resolve early.
 * The hook then sees conversationActive=false or abortRef and stops cleanly.
 *
 * HONEST ERRORS
 * -------------
 * When the translation dictionary has no entry, the hook shows an error
 * message for 3 seconds then automatically returns to listening (if the
 * conversation is still active). It never fabricates a translation.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { languageService } from '../../../services/language/LanguageService';
import { translateText } from '../../../services/translation/translationService';
import { createSpeechToTextService, forceMockSpeechToText } from '../../../services/voice/speechToText/SpeechToTextService';
import { createTextToSpeechService } from '../../../services/voice/textToSpeech/TextToSpeechService';
import { createVoiceMachine } from '../state/voiceMachine';
import type { LanguageCode, VoiceState } from '../../../types';

// ─── Public types ─────────────────────────────────────────────────────────────

export interface TranslationTurn {
  sourceText: string;
  sourceLanguage: LanguageCode;
  targetText: string;
  targetLanguage: LanguageCode;
  isDemo: boolean;
}

// ─── Singleton services (module-level so they persist across re-renders) ──────

// The voice screen is always a demo — force MockSTT so the auto-started loop
// doesn't hang on the browser's user-gesture gate. Real STT requires a click
// before WebSpeech will start; the demo must work on first paint.
forceMockSpeechToText();
const stt = createSpeechToTextService();
const tts = createTextToSpeechService();
const machine = createVoiceMachine();

// ─── Error-retry delay (ms) — time to show "Translation unavailable" before
//     automatically resuming listening ─────────────────────────────────────────
const ERROR_RETRY_DELAY_MS = 3_000;

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useVoiceTranslation() {
  // ── React state ─────────────────────────────────────────────────────────────
  const [voiceState, setVoiceState] = useState<VoiceState>(machine.getContext().state);
  const [sourceLanguage, setSourceLanguageState] = useState<LanguageCode>('hi');
  const [targetLanguage, setTargetLanguageState] = useState<LanguageCode>('en');
  const [lastTurn, setLastTurn] = useState<TranslationTurn | null>(null);
  const [turns, setTurns] = useState<TranslationTurn[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conversationActive, setConversationActive] = useState(false);

  // ── Refs (survive re-renders, no stale-closure issues) ──────────────────────

  /** Hard-stop flag — set on unmount or stopConversation() */
  const abortRef = useRef(false);

  /** True while TTS audio is playing — gates microphone re-enable */
  const isSpeakingRef = useRef(false);

  /**
   * The language the CURRENT TURN's speaker is using (what we listen for).
   * Alternates after each successful turn.
   */
  const currentSourceRef = useRef<LanguageCode>('hi');

  /** Mirror of sourceLanguage/targetLanguage for use inside async callbacks */
  const sourceLangRef = useRef<LanguageCode>('hi');
  const targetLangRef = useRef<LanguageCode>('en');

  /** Whether the conversation loop is running (ref copy so callbacks see it) */
  const conversationActiveRef = useRef(false);

  // Keep refs in sync with state
  useEffect(() => { sourceLangRef.current = sourceLanguage; }, [sourceLanguage]);
  useEffect(() => { targetLangRef.current = targetLanguage; }, [targetLanguage]);

  // ── Subscribe to machine state ───────────────────────────────────────────────
  useEffect(() => {
    const unsub = machine.subscribe((ctx) => setVoiceState(ctx.state));
    return unsub;
  }, []);

  // ── Cleanup on unmount ───────────────────────────────────────────────────────
  useEffect(() => {
    abortRef.current = false;
    return () => {
      abortRef.current = true;
      conversationActiveRef.current = false;
      stt.cancelListening();
      tts.stop();
    };
  }, []);

  // ── Language setters ────────────────────────────────────────────────────────

  const setSourceLanguage = useCallback((lang: LanguageCode) => {
    setSourceLanguageState(lang);
    sourceLangRef.current = lang;
    // Reset direction to start from source when user changes language
    currentSourceRef.current = lang;
  }, []);

  const setTargetLanguage = useCallback((lang: LanguageCode) => {
    setTargetLanguageState(lang);
    targetLangRef.current = lang;
  }, []);

  const swapLanguages = useCallback(() => {
    const prev = sourceLangRef.current;
    const next = targetLangRef.current;
    setSourceLanguageState(next);
    setTargetLanguageState(prev);
    sourceLangRef.current = next;
    targetLangRef.current = prev;
    // Reset direction to the new source language
    currentSourceRef.current = next;
  }, []);

  // ── Core one-turn function ──────────────────────────────────────────────────
  /**
   * Execute one full translation turn:
   *   listen(listenLang) → translate → speak → return next listen language
   *
   * Returns the language to listen in next (i.e. the language of the OTHER
   * person), or null if the conversation should stop.
   */
  const runOneTurn = useCallback(
    async (listenLang: LanguageCode): Promise<LanguageCode | null> => {
      if (abortRef.current || !conversationActiveRef.current) return null;

      setErrorMessage(null);
      machine.send({ type: 'START_LISTENING' });

      // ── STT ─────────────────────────────────────────────────────────────────
      let transcript: string;
      let detectedLang: LanguageCode;
      try {
        const result = await stt.startListening(listenLang);
        if (abortRef.current || !conversationActiveRef.current) return null;
        transcript = result.transcript;
        detectedLang = languageService.detect(transcript).primaryLanguage;
      } catch {
        if (abortRef.current || !conversationActiveRef.current) return null;
        setErrorMessage(languageService.getErrorMessage('STT_FAILED'));
        machine.send({ type: 'ERROR', error: { code: 'STT_FAILED', userMessage: 'Could not understand.' } });
        machine.send({ type: 'RESET' });

        // Auto-resume after delay (keep same direction — same person tries again)
        if (conversationActiveRef.current) {
          await new Promise<void>((resolve) => setTimeout(resolve, ERROR_RETRY_DELAY_MS));
        }
        return conversationActiveRef.current ? listenLang : null;
      }

      // ── Translation ──────────────────────────────────────────────────────────
      machine.send({ type: 'TRANSCRIPT_READY', transcript, language: detectedLang, confidence: 0.95 });
      machine.send({ type: 'SEND_TO_AI' });

      // Determine source→target for this turn
      const src = sourceLangRef.current;
      const tgt = targetLangRef.current;
      // The listener is speaking in listenLang; the other person understands the opposite
      const translateFrom = listenLang === src ? src : tgt;
      const translateTo   = listenLang === src ? tgt : src;

      // Try selected source lang first, then detected lang as fallback
      let translation = translateText(transcript, translateFrom, translateTo);
      if (!translation && detectedLang !== translateFrom) {
        translation = translateText(transcript, detectedLang, translateTo);
      }

      if (!translation) {
        machine.send({ type: 'ERROR', error: { code: 'AI_ERROR', userMessage: '' } });
        setErrorMessage(languageService.getErrorMessage('UNKNOWN'));
        machine.send({ type: 'RESET' });

        // Honest: no fabrication. Show error, then auto-resume listening same direction.
        if (conversationActiveRef.current) {
          await new Promise<void>((resolve) => setTimeout(resolve, ERROR_RETRY_DELAY_MS));
        }
        // Same person tries again (don't alternate direction on failure)
        return conversationActiveRef.current ? listenLang : null;
      }

      // ── Append to transcript ─────────────────────────────────────────────────
      const turn: TranslationTurn = {
        sourceText: translation.sourceText,
        sourceLanguage: translation.sourceLanguage,
        targetText: translation.targetText,
        targetLanguage: translation.targetLanguage,
        isDemo: translation.isDemo,
      };
      setLastTurn(turn);
      setTurns((prev) => [...prev, turn]);

      // ── TTS ─────────────────────────────────────────────────────────────────
      // ECHO GUARD: mark speaking before starting TTS.
      // Microphone will NOT be re-enabled until this is cleared.
      isSpeakingRef.current = true;
      machine.send({ type: 'RESPONSE_READY' }); // → speaking state

      try {
        await tts.speak(translation.targetText, translation.targetLanguage);
      } finally {
        // Always clear speaking flag, even if tts.stop() was called (interrupt)
        isSpeakingRef.current = false;
      }

      if (abortRef.current || !conversationActiveRef.current) {
        machine.send({ type: 'CANCEL' });
        machine.send({ type: 'RESET' });
        return null;
      }

      machine.send({ type: 'SPEAKING_DONE' }); // → idle

      // ── Return the OTHER language for the next turn ───────────────────────
      return translateTo;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [] // intentionally empty — all state accessed via refs
  );

  // ── Conversation loop ────────────────────────────────────────────────────────
  /**
   * Drive the indefinite two-way conversation loop.
   * Alternates the listening language each turn automatically.
   */
  const runConversationLoop = useCallback(async () => {
    let nextListenLang: LanguageCode | null = currentSourceRef.current;

    while (nextListenLang !== null && conversationActiveRef.current && !abortRef.current) {
      // eslint-disable-next-line no-await-in-loop
      nextListenLang = await runOneTurn(nextListenLang);
    }

    // Loop exited naturally — clean up state
    if (!abortRef.current) {
      machine.send({ type: 'RESET' });
      setConversationActive(false);
      conversationActiveRef.current = false;
    }
  }, [runOneTurn]);

  // ── Public actions ───────────────────────────────────────────────────────────

  /**
   * Start the two-way conversation loop.
   * STT immediately begins listening in sourceLanguage.
   * After each TTS, the loop automatically starts listening in the opposite direction.
   */
  const startConversation = useCallback(() => {
    if (conversationActiveRef.current) return; // already running
    abortRef.current = false;
    conversationActiveRef.current = true;
    currentSourceRef.current = sourceLangRef.current;
    setConversationActive(true);
    setTurns([]);
    setLastTurn(null);
    setErrorMessage(null);
    void runConversationLoop();
  }, [runConversationLoop]);

  /**
   * Stop the conversation loop gracefully.
   * Cancels STT and TTS, resets state.
   */
  const stopConversation = useCallback(() => {
    conversationActiveRef.current = false;
    setConversationActive(false);
    stt.cancelListening();
    tts.stop();
    machine.send({ type: 'CANCEL' });
    machine.send({ type: 'RESET' });
    setErrorMessage(null);
  }, []);

  /**
   * Legacy single-turn listen (for the manual mic button).
   * Does NOT loop — deprecated in favour of startConversation().
   */
  const startListening = useCallback(async () => {
    if (conversationActiveRef.current) return; // conversation loop owns the mic
    setErrorMessage(null);
    machine.send({ type: 'START_LISTENING' });
    try {
      const result = await stt.startListening(sourceLangRef.current);
      if (abortRef.current) return;
      const detected = languageService.detect(result.transcript).primaryLanguage;
      machine.send({ type: 'TRANSCRIPT_READY', transcript: result.transcript, language: detected, confidence: result.confidence });
      machine.send({ type: 'SEND_TO_AI' });

      const src = sourceLangRef.current;
      const tgt = targetLangRef.current;
      let translation = translateText(result.transcript, src, tgt);
      if (!translation && detected !== src) {
        translation = translateText(result.transcript, detected, tgt);
      }

      if (!translation) {
        machine.send({ type: 'ERROR', error: { code: 'AI_ERROR', userMessage: '' } });
        setErrorMessage(languageService.getErrorMessage('UNKNOWN'));
        machine.send({ type: 'RESET' });
        return;
      }

      const turn: TranslationTurn = {
        sourceText: translation.sourceText,
        sourceLanguage: translation.sourceLanguage,
        targetText: translation.targetText,
        targetLanguage: translation.targetLanguage,
        isDemo: translation.isDemo,
      };
      setLastTurn(turn);
      setTurns((prev) => [...prev, turn]);

      machine.send({ type: 'RESPONSE_READY' });
      isSpeakingRef.current = true;
      try {
        await tts.speak(translation.targetText, translation.targetLanguage);
      } finally {
        isSpeakingRef.current = false;
      }
      if (abortRef.current) return;
      machine.send({ type: 'SPEAKING_DONE' });
    } catch {
      if (abortRef.current) return;
      setErrorMessage(languageService.getErrorMessage('STT_FAILED'));
      machine.send({ type: 'ERROR', error: { code: 'STT_FAILED', userMessage: 'Could not understand.' } });
      machine.send({ type: 'RESET' });
    }
  }, []);

  /** Cancel current STT (during manual single-turn). */
  const cancelListening = useCallback(() => {
    stt.cancelListening();
    tts.stop();
    machine.send({ type: 'CANCEL' });
    machine.send({ type: 'RESET' });
    setErrorMessage(null);
  }, []);

  /**
   * Interrupt TTS while speaking.
   * If conversation is active the loop will automatically resume listening
   * once tts.stop() causes the speak() Promise to resolve.
   * If conversation is NOT active, just stop.
   */
  const interrupt = useCallback(() => {
    tts.stop(); // causes speak() Promise to resolve via onStopped
    if (!conversationActiveRef.current) {
      machine.send({ type: 'CANCEL' });
      machine.send({ type: 'RESET' });
    }
    // If conversation is active: the loop's finally block clears isSpeakingRef
    // and conversationActiveRef.current is still true → loop continues to next turn.
  }, []);

  /** Reset everything. */
  const reset = useCallback(() => {
    conversationActiveRef.current = false;
    setConversationActive(false);
    tts.stop();
    stt.cancelListening();
    machine.send({ type: 'RESET' });
    setLastTurn(null);
    setTurns([]);
    setErrorMessage(null);
  }, []);

  // ── Exposed values ───────────────────────────────────────────────────────────
  return {
    voiceState,
    sourceLanguage,
    targetLanguage,
    setSourceLanguage,
    setTargetLanguage,
    swapLanguages,
    lastTurn,
    setLastTurn,
    turns,
    setTurns,
    errorMessage,
    setErrorMessage,
    conversationActive,
    // Conversation-loop actions
    startConversation,
    stopConversation,
    // Legacy / manual-turn actions (kept for compatibility)
    startListening,
    cancelListening,
    interrupt,
    reset,
  };
}
