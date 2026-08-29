/**
 * useVoice — Phase 2 upgrade with Phase 8 + Phase 14 enhancements.
 *
 * Phase 2 additions:
 *   - Classifies intent before sending to backend
 *   - Builds minimal context via ContextBuilder
 *   - Sends conversation history for multi-turn awareness
 *   - Stores SourceCard data from AI response
 *
 * Phase 8 additions:
 *   - Language detection and code-switching
 *   - Voice command recognition for navigation
 *   - Offline mode support with graceful degradation
 *   - Error recovery patterns
 *   - Request caching integration
 *
 * Phase 14 additions:
 *   - ConversationService for real/mock API routing
 *   - Backend availability detection
 *   - Automatic fallback to mock when backend unavailable
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { MOCK_AI } from '../../../config/env';
import { postConversation as realPostConversation } from '../../../services/api/conversationApi';
import { postMockConversation } from '../../../services/api/mockConversationApi';
import { conversationService } from '../../../services/api/conversationService';
import { ContextBuilder } from '../../../services/context/ContextBuilder';
import { classifyIntent } from '../../../services/context/intentClassifier';
import { languageService } from '../../../services/language/LanguageService';
import { offlineManager } from '../../../services/network/OfflineManager';
import { requestCache } from '../../../services/storage/RequestCache';
import { errorRecovery } from '../../../services/errors/ErrorRecovery';
import { voiceCommandService } from '../../../services/voice/VoiceCommandService';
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
  errorInfo: ReturnType<typeof errorRecovery.getErrorInfo> | null;
  networkStatus: NetworkStatus;
  isOffline: boolean;

  startListening: () => Promise<void>;
  stopListening: () => void;
  cancelListening: () => void;
  sendTranscript: () => Promise<void>;
  retryListening: () => Promise<void>;
  resetError: () => void;
  dismissError: () => void;
}

// ─── Singleton services ────────────────────────────────────────────────────────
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
  const [errorInfo, setErrorInfo] = useState<ReturnType<typeof errorRecovery.getErrorInfo> | null>(null);
  const [networkStatus, setNetworkStatus] = useState<NetworkStatus>(networkService.status);
  const [isOffline, setIsOffline] = useState(false);

  const abortRef = useRef(false);
  const sessionIdRef = useRef<string>(getSession().id);

  // ─── Subscribe to machine state ──────────────────────────────────────────

  useEffect(() => {
    const unsub = machine.subscribe((ctx) => {
      setVoiceState(ctx.state);
      setTranscript(ctx.transcript);
      setTranscriptLanguage(ctx.transcriptLanguage as LanguageCode);
      setTranscriptConfidence(ctx.transcriptConfidence);
      setPendingTranscript(ctx.pendingTranscript);
      if (ctx.error) {
        setError(ctx.error);
        const info = errorRecovery.getErrorInfo(ctx.error.code);
        setErrorInfo(info);
      } else {
        setError(null);
        setErrorInfo(null);
      }
    });
    return unsub;
  }, []);

  // ─── Subscribe to network status ────────────────────────────────────────

  useEffect(() => {
    const unsub = networkService.subscribe((status) => {
      setNetworkStatus(status);
      setIsOffline(status === 'offline');
      
      // Update offline manager
      if (status === 'online') {
        offlineManager.recordRequest(true);
      } else {
        offlineManager.recordRequest(false);
      }
    });
    networkService.startMonitoring();
    offlineManager.startMonitoring();
    
    return () => {
      unsub();
      networkService.stopMonitoring();
      offlineManager.stopMonitoring();
    };
  }, []);

  // ─── Initialize services ─────────────────────────────────────────────────

  useEffect(() => {
    void requestCache.initialize();
  }, []);

  // ─── Cleanup on unmount ──────────────────────────────────────────────────

  useEffect(() => {
    abortRef.current = false;
    return () => {
      abortRef.current = true;
      stt.cancelListening();
      tts.stop();
    };
  }, []);

  // ─── Detect language from transcript ────────────────────────────────────

  const detectLanguage = useCallback((text: string): LanguageCode => {
    const detection = languageService.detect(text);
    return detection.primaryLanguage;
  }, []);

  // ─── Check for voice commands ───────────────────────────────────────────

  const checkVoiceCommand = useCallback((text: string): ReturnType<typeof voiceCommandService.recognize> | null => {
    const command = voiceCommandService.recognize(text);
    return command;
  }, []);

  // ─── startListening ─────────────────────────────────────────────────────

  const startListening = useCallback(async () => {
    // Clear any previous errors
    setError(null);
    setErrorInfo(null);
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
      const normalizedError = errorRecovery.normalizeError(e);
      errorRecovery.recordError(normalizedError.code);
      machine.send({ type: 'ERROR', error: normalizedError });
    }
  }, [transcriptLanguage]);

  // ─── stopListening ──────────────────────────────────────────────────────

  const stopListening = useCallback(() => {
    stt.stopListening();
  }, []);

  // ─── cancelListening ─────────────────────────────────────────────────────

  const cancelListening = useCallback(() => {
    stt.cancelListening();
    machine.send({ type: 'CANCEL' });
    setError(null);
    setErrorInfo(null);
  }, []);

  // ─── dismissError ───────────────────────────────────────────────────────

  const dismissError = useCallback(() => {
    machine.send({ type: 'RESET' });
    setError(null);
    setErrorInfo(null);
  }, []);

  // ─── sendTranscript — Phase 2+8: with context + offline support ─────────

  const sendTranscript = useCallback(async () => {
    const ctx = machine.getContext();
    if (!ctx.transcript.trim()) return;

    // Check for voice commands first
    const command = checkVoiceCommand(ctx.transcript);
    if (command) {
      // Voice command detected - handled by navigation layer
      // For now, just acknowledge it
      const greeting = "Voice command received. Use navigation buttons or say 'help' for assistance.";
      addMessage({
        text: greeting,
        author: 'vaani',
        kind: 'text',
        language: transcriptLanguage,
      });
      await tts.speak(greeting, transcriptLanguage);
      return;
    }

    machine.send({ type: 'SEND_TO_AI' });

    const session = getSession();
    const detectedIntent = classifyIntent(ctx.transcript);

    // Build minimal privacy-respecting context
    const requestContext = ContextBuilder.needsContext(detectedIntent)
      ? ContextBuilder.build(detectedIntent)
      : undefined;

    // Include recent conversation history
    const history = getRecentHistory(10);

    // ─── Check offline state ─────────────────────────────────────────────
    
    const offlineState = offlineManager.getState();
    const capabilities = offlineManager.getCapabilities();
    
    if (!capabilities.canUseAI && !MOCK_AI) {
      // Offline and not using mock - provide offline message
      const offlineMessage = offlineManager.getOfflineMessage(ctx.transcript);
      
      addMessage({
        text: offlineMessage,
        author: 'vaani',
        kind: 'text',
        language: transcriptLanguage,
        intent: detectedIntent,
      });
      
      machine.send({ type: 'RESPONSE_READY' });
      await tts.speak(offlineMessage, transcriptLanguage);
      machine.send({ type: 'SPEAKING_DONE' });
      return;
    }

    const req: AIRequest = {
      message: ctx.transcript,
      language: ctx.transcriptLanguage as LanguageCode,
      conversationId: session.id,
      userId: session.userId,
      context: requestContext,
      history,
    };

    try {
      // Use ConversationService for automatic backend/mock routing (Phase 14)
      const startTime = Date.now();
      const conversationResult = await conversationService.sendMessage(req);
      const response = conversationResult.response;
      const duration = Date.now() - startTime;

      // Log source for debugging (not sensitive data)
      if (__DEV__) {
        console.log(`[useVoice] Response from: ${conversationResult.source}, Backend: ${conversationResult.backendAvailable}`);
      }

      // Record successful request
      offlineManager.recordRequest(true, duration);

      if (abortRef.current) return;

      setAiResponse(response);
      machine.send({ type: 'RESPONSE_READY' });

      // Store Vaani's response
      addMessage({
        text: response.message,
        author: 'vaani',
        kind: 'text',
        language: response.language,
        intent: response.intent,
        sources: response.sources,
        isGrounded: response.isGrounded,
      });

      // Check if TTS should speak
      const prefs = userPreferences.getPreferences();
      if (prefs.speakResponses && prefs.autoPlayVoice) {
        await tts.speak(response.message, response.language);
      }
      
      if (abortRef.current) return;
      machine.send({ type: 'SPEAKING_DONE' });
    } catch (e) {
      if (abortRef.current) return;
      
      // Record failed request
      offlineManager.recordRequest(false);
      const normalizedError = errorRecovery.normalizeError(e);
      errorRecovery.recordError(normalizedError.code);
      machine.send({ type: 'ERROR', error: normalizedError });
    }
  }, [transcriptLanguage, checkVoiceCommand]);

  // ─── retryListening ──────────────────────────────────────────────────────

  const retryListening = useCallback(async () => {
    setError(null);
    setErrorInfo(null);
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
      const normalizedError = errorRecovery.normalizeError(e);
      errorRecovery.recordError(normalizedError.code);
      machine.send({ type: 'ERROR', error: normalizedError });
    }
  }, [transcriptLanguage]);

  // ─── resetError ─────────────────────────────────────────────────────────

  const resetError = useCallback(() => {
    machine.send({ type: 'RESET' });
    setError(null);
    setErrorInfo(null);
  }, []);

  return {
    voiceState,
    transcript,
    transcriptLanguage,
    transcriptConfidence,
    pendingTranscript,
    aiResponse,
    error,
    errorInfo,
    networkStatus,
    isOffline,
    startListening,
    stopListening,
    cancelListening,
    sendTranscript,
    retryListening,
    resetError,
    dismissError,
  };
}

// Import this at the bottom to avoid circular dependency
import { userPreferences } from '../../../services/accessibility/AccessibilityService';
