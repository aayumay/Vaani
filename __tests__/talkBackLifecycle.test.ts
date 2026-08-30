/**
 * Unit tests — two-way talk-back lifecycle (state-machine layer)
 *
 * These tests exercise the voiceMachine and MockSTT queue together to verify
 * the direction-alternation and echo-guard contracts without mounting React.
 *
 * Run with: npx jest __tests__/talkBackLifecycle.test.ts
 */

import { createVoiceMachine } from '../src/features/voice/state/voiceMachine';
import {
  setMockTranscriptQueue,
  clearMockTranscriptQueue,
  _resetSTTInstance,
} from '../src/services/voice/speechToText/SpeechToTextService';
import { translateText } from '../src/services/translation/translationService';

afterEach(() => {
  clearMockTranscriptQueue();
  _resetSTTInstance();
});

// ── voiceMachine state transitions ───────────────────────────────────────────

describe('voiceMachine — talk-back state transitions', () => {
  test('full happy-path: idle → listening → processing → speaking → idle', () => {
    const machine = createVoiceMachine();
    const states: string[] = [];
    machine.subscribe((ctx) => states.push(ctx.state));

    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'TRANSCRIPT_READY', transcript: 'Hello', language: 'en', confidence: 0.9 });
    machine.send({ type: 'SEND_TO_AI' });
    machine.send({ type: 'RESPONSE_READY' });
    machine.send({ type: 'SPEAKING_DONE' });

    expect(states).toContain('listening');
    expect(states).toContain('processing');
    expect(states).toContain('speaking');
    expect(states[states.length - 1]).toBe('idle');
  });

  test('SPEAKING_DONE returns to idle (not speaking)', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'TRANSCRIPT_READY', transcript: 'Hi', language: 'hi', confidence: 1 });
    machine.send({ type: 'RESPONSE_READY' });
    machine.send({ type: 'SPEAKING_DONE' });
    expect(machine.getContext().state).toBe('idle');
  });

  test('interrupt: speaking → listening via START_LISTENING', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'TRANSCRIPT_READY', transcript: 'Hi', language: 'hi', confidence: 1 });
    machine.send({ type: 'RESPONSE_READY' });
    expect(machine.getContext().state).toBe('speaking');
    machine.send({ type: 'START_LISTENING' });
    expect(machine.getContext().state).toBe('listening');
  });

  test('CANCEL from speaking → idle', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'TRANSCRIPT_READY', transcript: 'Hi', language: 'hi', confidence: 1 });
    machine.send({ type: 'RESPONSE_READY' });
    machine.send({ type: 'CANCEL' });
    expect(machine.getContext().state).toBe('idle');
  });

  test('error followed by RESET returns to idle', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'ERROR', error: { code: 'STT_FAILED', userMessage: 'fail' } });
    expect(machine.getContext().state).toBe('error');
    machine.send({ type: 'RESET' });
    expect(machine.getContext().state).toBe('idle');
  });

  test('two consecutive turns cycle correctly', () => {
    const machine = createVoiceMachine();
    const states: string[] = [];
    machine.subscribe((ctx) => states.push(ctx.state));

    // Turn 1
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'TRANSCRIPT_READY', transcript: 'Hi', language: 'hi', confidence: 1 });
    machine.send({ type: 'SEND_TO_AI' });
    machine.send({ type: 'RESPONSE_READY' });
    machine.send({ type: 'SPEAKING_DONE' });

    // Turn 2 — auto-restart from idle
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'TRANSCRIPT_READY', transcript: 'Hello', language: 'en', confidence: 0.9 });
    machine.send({ type: 'SEND_TO_AI' });
    machine.send({ type: 'RESPONSE_READY' });
    machine.send({ type: 'SPEAKING_DONE' });

    expect(states.filter((s) => s === 'listening')).toHaveLength(2);
    expect(states.filter((s) => s === 'speaking')).toHaveLength(2);
    expect(states[states.length - 1]).toBe('idle');
  });
});

// ── MockSTT queue ─────────────────────────────────────────────────────────────

describe('MockSTT — turn queue', () => {
  beforeEach(() => {
    // Force mock mode so createSpeechToTextService() returns MockSTT
    process.env.EXPO_PUBLIC_MOCK_AI = 'true';
    jest.resetModules();
  });

  afterEach(() => {
    delete process.env.EXPO_PUBLIC_MOCK_AI;
    jest.resetModules();
  });

  test('queue pops in order', async () => {
    const { createSpeechToTextService, setMockTranscriptQueue: setQueue, _resetSTTInstance: reset } =
      require('../src/services/voice/speechToText/SpeechToTextService');
    reset();
    setQueue([
      { transcript: 'Mere liye koi scholarship hai?', language: 'hi' },
      { transcript: 'What can you help me with?', language: 'en' },
    ]);
    const stt = createSpeechToTextService();
    const r1 = await stt.startListening('hi');
    expect(r1.transcript).toBe('Mere liye koi scholarship hai?');
    expect(r1.language).toBe('hi');
    const r2 = await stt.startListening('en');
    expect(r2.transcript).toBe('What can you help me with?');
    expect(r2.language).toBe('en');
  }, 10_000);

  test('falls back to language default when queue is empty', async () => {
    const { createSpeechToTextService, _resetSTTInstance: reset } =
      require('../src/services/voice/speechToText/SpeechToTextService');
    reset();
    const stt = createSpeechToTextService();
    const r = await stt.startListening('hi');
    expect(r.transcript).toBe('Mere liye koi scholarship hai?'); // MockSTT hi default
  }, 10_000);
});

// ── Translation direction alternation ────────────────────────────────────────

describe('translation direction alternation', () => {
  test('turn 1: hi→en resolves', () => {
    const r = translateText('Mere liye koi scholarship hai?', 'hi', 'en');
    expect(r).not.toBeNull();
    expect(r!.targetLanguage).toBe('en');
  });

  test('turn 2: en→hi resolves (direction swapped)', () => {
    const r = translateText('What can you help me with?', 'en', 'hi');
    expect(r).not.toBeNull();
    expect(r!.targetLanguage).toBe('hi');
  });

  test('unknown phrase does not produce a translation (no fabrication)', () => {
    const r = translateText('this is a completely unknown phrase xyz', 'hi', 'en');
    expect(r).toBeNull();
  });
});

// ── Echo prevention contract ──────────────────────────────────────────────────

describe('echo prevention contract', () => {
  /**
   * The echo guard is implemented as isSpeakingRef in useVoiceTranslation.
   * We verify the state-machine contract:
   *   - While in 'speaking' state, STT must NOT be initiated (START_LISTENING is
   *     the only event that moves to 'listening', and it now also works from
   *     'speaking' for interrupts — but the hook's loop only calls it AFTER
   *     speak() resolves).
   * This test documents the invariant:
   *   machine.state === 'speaking' → startListening() has NOT been called yet.
   */
  test('machine is in speaking state before STT restart', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'TRANSCRIPT_READY', transcript: 'test', language: 'hi', confidence: 1 });
    machine.send({ type: 'RESPONSE_READY' });
    // At this point the loop is blocked inside await tts.speak().
    // STT has NOT been re-started — machine is 'speaking', not 'listening'.
    expect(machine.getContext().state).toBe('speaking');
    // Only after SPEAKING_DONE does the loop restart STT
    machine.send({ type: 'SPEAKING_DONE' });
    expect(machine.getContext().state).toBe('idle');
    // Loop would then call START_LISTENING → 'listening'
    machine.send({ type: 'START_LISTENING' });
    expect(machine.getContext().state).toBe('listening');
  });
});
