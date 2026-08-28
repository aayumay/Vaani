/**
 * useVoice — Phase 2 upgrade.
 *
 * New in Phase 2:
 *   - Classifies intent before sending to backend
 *   - Builds minimal context via ContextBuilder (privacy-respecting)
 *   - Sends conversation history for multi-turn awareness
 *   - Stores SourceCard data from AI response in ConversationMessage
 *
 * Everything from Phase 1 preserved:
 *   - Voice state machine
 *   - STT / TTS services
 *   - Network monitoring
 *   - Error handling
 *   - Abort on unmount
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { MOCK_AI } from '../../../config/env';
import { postConversation } from '../../../services/api/conversationApi';
import { postMockConversation } from '../../../services/api/mockConversationApi';
import { ContextBuilder } from '../../../services/context/ContextBuilder';
import { classifyIntent } from '../../../services/context/intentClassifier';
import { networkService } from '../../../services/network/networkService';
import { createSpeechToTextService } from '../../../services/voice/speechToText/SpeechToTextService';
import { createTextToSpeechService } from '../../../services/voice/textToSpeech/TextToSpeechService';
import {
  addMessage,
  getRecentHistory,
  getSession,
} from '../../conversation/conversationStore';
import { createVoiceMachine } from '../state/voiceMachine';
import type {
  AIRequest,
  AIResponse,
  LanguageCode,
  NetworkStatus,
  VaaniError,
  VoiceState,
} from '../../../types';

export interface UseVoiceResult {
  voiceState: VoiceState;
  transcript: string;
  transcriptLanguage: LanguageCode;
  transcriptConfidence: number;
  pendingTranscript: boolean;
  aiResponse: AIResponse | null;
  error: VaaniError | null;
  networkStatus: NetworkStatus;

  startListening: () => Promise<void>;
  stopListening: () => void;
  cancelListening: () => void;
  sendTranscript: () => Promise<void>;
  retryListening: () => Promise<void>;
  resetError: () => void;
}

// ─── Singleton services (created once per app session) ────────────────────────
const stt = createSpeechToTextService();
const tts = createTextToSpeechService();
const machine = createVoiceMachine();

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useVoice(): UseVoiceResult {
  const machineCtx = machine.getContext();

  const [voiceState, setVoiceState] = useState<VoiceState>(machineCtx.state);
  const [transcript, setTranscript] = useState(machineCtx.transcript);
  const [transcriptLanguage, setTranscriptLanguage] = useState<LanguageCode>(
    machineCtx.transcriptLanguage as LanguageCode
  );
  const [transcriptConfidence, setTranscriptConfidence] = useState(machineCtx.transcriptConfidence);
  const [pendingTranscript, setPendingTranscript] = useState(machineCtx.pendingTranscript);
  const [aiResponse, setAiResponse] = useState<AIResponse | null>(null);
  const [error, setError] = useState<VaaniError | null>(null);
  const [networkStatus, setNetworkStatus] = useState<NetworkStatus>(networkService.status);

  const abortRef = useRef(false);

  // Subscribe to machine state changes
  useEffect(() => {
    const unsub = machine.subscribe((ctx) => {
      setVoiceState(ctx.state);
      setTranscript(ctx.transcript);
      setTranscriptLanguage(ctx.transcriptLanguage as LanguageCode);
      setTranscriptConfidence(ctx.transcriptConfidence);
      setPendingTranscript(ctx.pendingTranscript);
      setError(ctx.error);
    });
    return unsub;
  }, []);

  // Subscribe to network status changes
  useEffect(() => {
    const unsub = networkService.subscribe(setNetworkStatus);
    networkService.startMonitoring();
    return () => {
      unsub();
      networkService.stopMonitoring();
    };
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    abortRef.current = false;
    return () => {
      abortRef.current = true;
      stt.cancelListening();
      tts.stop();
    };
  }, []);

  // ─── startListening ──────────────────────────────────────────────────────

  const startListening = useCallback(async () => {
    machine.send({ type: 'START_LISTENING' });

    try {
      const result = await stt.startListening(transcriptLanguage);
      if (abortRef.current) return;

      machine.send({
        type: 'TRANSCRIPT_READY',
        transcript: result.transcript,
        language: result.language,
        confidence: result.confidence,
      });

      addMessage({
        text: result.transcript,
        author: 'user',
        kind: 'voice',
        language: result.language,
        confidence: result.confidence,
      });
    } catch (e) {
      if (abortRef.current) return;
      machine.send({ type: 'ERROR', error: e as VaaniError });
    }
  }, [transcriptLanguage]);

  // ─── stopListening ───────────────────────────────────────────────────────

  const stopListening = useCallback(() => {
    stt.stopListening();
  }, []);

  // ─── cancelListening ─────────────────────────────────────────────────────

  const cancelListening = useCallback(() => {
    stt.cancelListening();
    machine.send({ type: 'CANCEL' });
  }, []);

  // ─── sendTranscript — Phase 2: with context + history ────────────────────

  const sendTranscript = useCallback(async () => {
    const ctx = machine.getContext();
    if (!ctx.transcript.trim()) return;

    machine.send({ type: 'SEND_TO_AI' });

    const session = getSession();
    const detectedIntent = classifyIntent(ctx.transcript);

    // Build minimal privacy-respecting context
    const requestContext = ContextBuilder.needsContext(detectedIntent)
      ? ContextBuilder.build(detectedIntent)
      : undefined;

    // Include recent conversation history for multi-turn awareness
    const history = getRecentHistory(10);

    const req: AIRequest = {
      message: ctx.transcript,
      language: ctx.transcriptLanguage as LanguageCode,
      conversationId: session.id,
      userId: session.userId,
      context: requestContext,
      history,
    };

    try {
      const callApi = MOCK_AI ? postMockConversation : postConversation;
      const response = await callApi(req);

      if (abortRef.current) return;

      setAiResponse(response);
      machine.send({ type: 'RESPONSE_READY' });

      // Store Vaani's response with sources and grounding info
      addMessage({
        text: response.message,
        author: 'vaani',
        kind: 'text',
        language: response.language,
        intent: response.intent,
        sources: response.sources,
        isGrounded: response.isGrounded,
      });

      await tts.speak(response.message, response.language);
      if (abortRef.current) return;

      machine.send({ type: 'SPEAKING_DONE' });
    } catch (e) {
      if (abortRef.current) return;
      machine.send({ type: 'ERROR', error: e as VaaniError });
    }
  }, []);

  // ─── retryListening ──────────────────────────────────────────────────────

  const retryListening = useCallback(async () => {
    machine.send({ type: 'START_LISTENING' });

    try {
      const result = await stt.startListening(transcriptLanguage);
      if (abortRef.current) return;

      machine.send({
        type: 'TRANSCRIPT_READY',
        transcript: result.transcript,
        language: result.language,
        confidence: result.confidence,
      });

      addMessage({
        text: result.transcript,
        author: 'user',
        kind: 'voice',
        language: result.language,
        confidence: result.confidence,
      });
    } catch (e) {
      if (abortRef.current) return;
      machine.send({ type: 'ERROR', error: e as VaaniError });
    }
  }, [transcriptLanguage]);

  // ─── resetError ──────────────────────────────────────────────────────────

  const resetError = useCallback(() => {
    machine.send({ type: 'RESET' });
  }, []);

  return {
    voiceState,
    transcript,
    transcriptLanguage,
    transcriptConfidence,
    pendingTranscript,
    aiResponse,
    error,
    networkStatus,
    startListening,
    stopListening,
    cancelListening,
    sendTranscript,
    retryListening,
    resetError,
  };
}
