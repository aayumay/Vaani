/**
 * useVoiceTranslation — Phase 24 real-time language bridge.
 *
 * Reuses the existing voice pipeline (STT singleton, TTS singleton,
 * voiceMachine) but routes the recognized transcript through the
 * translation service instead of the generic conversation service.
 *
 * Loop:
 *   listen → recognize → translate(source → target) → speak(target) → listen
 *
 * When no demo translation exists for the phrase, the result is an honest
 * "no demo translation" state — never a fabricated translation.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { languageService } from '../../../services/language/LanguageService';
import { translateText } from '../../../services/translation/translationService';
import { createSpeechToTextService } from '../../../services/voice/speechToText/SpeechToTextService';
import { createTextToSpeechService } from '../../../services/voice/textToSpeech/TextToSpeechService';
import { createVoiceMachine } from '../state/voiceMachine';
import type { LanguageCode, VoiceState } from '../../../types';

export interface TranslationTurn {
  sourceText: string;
  sourceLanguage: LanguageCode;
  targetText: string;
  targetLanguage: LanguageCode;
  isDemo: boolean;
}

const stt = createSpeechToTextService();
const tts = createTextToSpeechService();
const machine = createVoiceMachine();

export function useVoiceTranslation() {
  const [voiceState, setVoiceState] = useState<VoiceState>(machine.getContext().state);
  const [sourceLanguage, setSourceLanguageState] = useState<LanguageCode>('hi');
  const [targetLanguage, setTargetLanguageState] = useState<LanguageCode>('en');
  const [lastTurn, setLastTurn] = useState<TranslationTurn | null>(null);
  const [turns, setTurns] = useState<TranslationTurn[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortRef = useRef(false);

  useEffect(() => {
    const unsub = machine.subscribe((ctx) => setVoiceState(ctx.state));
    return unsub;
  }, []);

  useEffect(() => {
    abortRef.current = false;
    return () => {
      abortRef.current = true;
      stt.cancelListening();
      tts.stop();
    };
  }, []);

  const setSourceLanguage = useCallback((lang: LanguageCode) => setSourceLanguageState(lang), []);
  const setTargetLanguage = useCallback((lang: LanguageCode) => setTargetLanguageState(lang), []);

  const swapLanguages = useCallback(() => {
    setSourceLanguageState(targetLanguage);
    setTargetLanguageState(sourceLanguage);
  }, [sourceLanguage, targetLanguage]);

  const startListening = useCallback(async () => {
    setErrorMessage(null);
    machine.send({ type: 'START_LISTENING' });

    try {
      const result = await stt.startListening(sourceLanguage);
      if (abortRef.current) return;

      const detected = languageService.detect(result.transcript).primaryLanguage;
      machine.send({
        type: 'TRANSCRIPT_READY',
        transcript: result.transcript,
        language: detected,
        confidence: result.confidence,
      });
      machine.send({ type: 'SEND_TO_AI' });

      const translation = translateText(result.transcript, detected, targetLanguage);

      if (!translation) {
        machine.send({ type: 'ERROR', error: { code: 'AI_ERROR', userMessage: '' } });
        setErrorMessage(
          languageService.getErrorMessage('UNKNOWN') // honest: no fabricated translation
        );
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
      await tts.speak(translation.targetText, translation.targetLanguage);
      if (abortRef.current) return;
      machine.send({ type: 'SPEAKING_DONE' });
    } catch (e) {
      if (abortRef.current) return;
      setErrorMessage(languageService.getErrorMessage('STT_FAILED'));
      machine.send({ type: 'ERROR', error: { code: 'STT_FAILED', userMessage: 'Could not understand.' } });
      machine.send({ type: 'RESET' });
    }
  }, [sourceLanguage, targetLanguage]);

  const stopListening = useCallback(() => {
    stt.stopListening();
  }, []);

  const cancelListening = useCallback(() => {
    stt.cancelListening();
    tts.stop();
    machine.send({ type: 'CANCEL' });
    machine.send({ type: 'RESET' });
    setErrorMessage(null);
  }, []);

  const interrupt = useCallback(() => {
    tts.stop();
    machine.send({ type: 'CANCEL' });
    machine.send({ type: 'RESET' });
  }, []);

  const reset = useCallback(() => {
    tts.stop();
    machine.send({ type: 'RESET' });
    setLastTurn(null);
    setTurns([]);
    setErrorMessage(null);
  }, []);

  return {
    voiceState,
    sourceLanguage,
    targetLanguage,
    setSourceLanguage,
    setTargetLanguage,
    swapLanguages,
    lastTurn,
    turns,
    errorMessage,
    startListening,
    stopListening,
    cancelListening,
    interrupt,
    reset,
  };
}
