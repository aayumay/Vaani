/**
 * voiceMachine — centralized finite state machine for the voice pipeline.
 *
 * All voice state transitions are defined here.
 * UI components and hooks import from this module — state is never scattered.
 *
 * States:
 *   idle → listening → processing → speaking → idle
 *   Any state → error | cancelled
 *   Any state → offline
 *
 * Pure TypeScript — no React, no side-effects.
 */

import type { VoiceState, VaaniError } from '../../../types';

// ─── Event types ─────────────────────────────────────────────────────────────

export type VoiceEvent =
  | { type: 'START_LISTENING' }
  | { type: 'STOP_LISTENING' }
  | { type: 'CANCEL' }
  | { type: 'TRANSCRIPT_READY'; transcript: string; language: string; confidence: number }
  | { type: 'SEND_TO_AI' }
  | { type: 'RESPONSE_READY' }
  | { type: 'SPEAKING_DONE' }
  | { type: 'ERROR'; error: VaaniError }
  | { type: 'GO_OFFLINE' }
  | { type: 'COME_ONLINE' }
  | { type: 'RESET' };

// ─── Machine context ──────────────────────────────────────────────────────────

export interface VoiceMachineContext {
  state: VoiceState;
  transcript: string;
  transcriptLanguage: string;
  transcriptConfidence: number;
  error: VaaniError | null;
  pendingTranscript: boolean; // true while transcript review is shown
}

export type StateChangeListener = (ctx: VoiceMachineContext) => void;

// ─── Legal transitions ────────────────────────────────────────────────────────

type TransitionMap = Partial<Record<VoiceState, Partial<Record<VoiceEvent['type'], VoiceState>>>>;

const transitions: TransitionMap = {
  idle: {
    START_LISTENING: 'listening',
    GO_OFFLINE: 'offline',
  },
  listening: {
    STOP_LISTENING: 'processing',  // speech captured, now show transcript review
    CANCEL: 'cancelled',
    ERROR: 'error',
    GO_OFFLINE: 'offline',
    TRANSCRIPT_READY: 'processing', // STT finished naturally
  },
  processing: {
    SEND_TO_AI: 'processing',      // stays processing while awaiting backend
    RESPONSE_READY: 'speaking',
    CANCEL: 'cancelled',
    ERROR: 'error',
    GO_OFFLINE: 'offline',
    START_LISTENING: 'listening',  // "try again" from transcript review
  },
  speaking: {
    SPEAKING_DONE: 'idle',
    CANCEL: 'idle',
    START_LISTENING: 'listening', // interrupt TTS → immediately start next turn
    ERROR: 'error',
  },
  error: {
    RESET: 'idle',
    START_LISTENING: 'listening',
    GO_OFFLINE: 'offline',
  },
  cancelled: {
    RESET: 'idle',
    START_LISTENING: 'listening',
  },
  offline: {
    COME_ONLINE: 'idle',
    RESET: 'idle',
  },
};

// ─── Machine factory ──────────────────────────────────────────────────────────

export interface VoiceMachine {
  getContext(): VoiceMachineContext;
  send(event: VoiceEvent): VoiceMachineContext;
  subscribe(listener: StateChangeListener): () => void;
  reset(): void;
}

export function createVoiceMachine(): VoiceMachine {
  let ctx: VoiceMachineContext = {
    state: 'idle',
    transcript: '',
    transcriptLanguage: 'en',
    transcriptConfidence: 0,
    error: null,
    pendingTranscript: false,
  };

  let listeners: StateChangeListener[] = [];

  function notify() {
    listeners.forEach((l) => l(ctx));
  }

  function send(event: VoiceEvent): VoiceMachineContext {
    const allowed = transitions[ctx.state];
    const nextState = allowed?.[event.type];

    if (!nextState) {
      // Ignore illegal transitions (idempotent)
      return ctx;
    }

    // Build updated context based on event type
    let patch: Partial<VoiceMachineContext> = { state: nextState, error: null };

    if (event.type === 'TRANSCRIPT_READY' || event.type === 'STOP_LISTENING') {
      if (event.type === 'TRANSCRIPT_READY') {
        patch = {
          ...patch,
          transcript: event.transcript,
          transcriptLanguage: event.language,
          transcriptConfidence: event.confidence,
          pendingTranscript: true,
        };
      } else {
        // STOP_LISTENING — transcript will arrive via TRANSCRIPT_READY
        patch = { ...patch, pendingTranscript: false };
      }
    }

    if (event.type === 'SEND_TO_AI') {
      patch = { ...patch, pendingTranscript: false };
    }

    if (event.type === 'START_LISTENING') {
      patch = {
        ...patch,
        transcript: '',
        error: null,
        pendingTranscript: false,
      };
    }

    if (event.type === 'ERROR') {
      patch = { ...patch, error: event.error };
    }

    if (event.type === 'SPEAKING_DONE' || event.type === 'RESET' || event.type === 'CANCEL') {
      patch = { ...patch, pendingTranscript: false };
    }

    ctx = { ...ctx, ...patch };
    notify();
    return ctx;
  }

  function subscribe(listener: StateChangeListener): () => void {
    listeners.push(listener);
    listener(ctx);
    return () => {
      listeners = listeners.filter((l) => l !== listener);
    };
  }

  function reset(): void {
    send({ type: 'RESET' });
  }

  return { getContext, send, subscribe, reset };

  function getContext(): VoiceMachineContext {
    return ctx;
  }
}
