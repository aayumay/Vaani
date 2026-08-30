/**
 * Unit tests — voice state machine transitions
 *
 * Run with: npx jest __tests__/voiceMachine.test.ts
 */

import { createVoiceMachine } from '../src/features/voice/state/voiceMachine';
import type { VaaniError } from '../src/types';

const mockError: VaaniError = {
  code: 'STT_FAILED',
  userMessage: "I couldn't understand that.",
};

describe('VoiceMachine — state transitions', () => {
  test('initial state is idle', () => {
    const machine = createVoiceMachine();
    expect(machine.getContext().state).toBe('idle');
  });

  test('idle → listening on START_LISTENING', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    expect(machine.getContext().state).toBe('listening');
  });

  test('listening → processing on TRANSCRIPT_READY', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'TRANSCRIPT_READY', transcript: 'Hello', language: 'en', confidence: 0.9 });
    const ctx = machine.getContext();
    expect(ctx.state).toBe('processing');
    expect(ctx.transcript).toBe('Hello');
    expect(ctx.pendingTranscript).toBe(true);
  });

  test('processing → speaking on RESPONSE_READY', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'TRANSCRIPT_READY', transcript: 'Hi', language: 'hi', confidence: 1 });
    machine.send({ type: 'RESPONSE_READY' });
    expect(machine.getContext().state).toBe('speaking');
  });

  test('speaking → idle on SPEAKING_DONE', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'TRANSCRIPT_READY', transcript: 'Hi', language: 'hi', confidence: 1 });
    machine.send({ type: 'RESPONSE_READY' });
    machine.send({ type: 'SPEAKING_DONE' });
    expect(machine.getContext().state).toBe('idle');
  });

  test('listening → cancelled on CANCEL', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'CANCEL' });
    expect(machine.getContext().state).toBe('cancelled');
  });

  test('cancelled → idle on RESET', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'CANCEL' });
    machine.send({ type: 'RESET' });
    expect(machine.getContext().state).toBe('idle');
  });

  test('listening → error on ERROR', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'ERROR', error: mockError });
    const ctx = machine.getContext();
    expect(ctx.state).toBe('error');
    expect(ctx.error).toEqual(mockError);
  });

  test('error → idle on RESET', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'ERROR', error: mockError });
    machine.send({ type: 'RESET' });
    expect(machine.getContext().state).toBe('idle');
    expect(machine.getContext().error).toBeNull();
  });

  test('any state → offline on GO_OFFLINE', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'GO_OFFLINE' });
    expect(machine.getContext().state).toBe('offline');
  });

  test('offline → idle on COME_ONLINE', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'GO_OFFLINE' });
    machine.send({ type: 'COME_ONLINE' });
    expect(machine.getContext().state).toBe('idle');
  });

  test('illegal transitions are ignored', () => {
    const machine = createVoiceMachine();
    // SPEAKING_DONE from idle is illegal — state should stay idle
    machine.send({ type: 'SPEAKING_DONE' });
    expect(machine.getContext().state).toBe('idle');
  });

  test('subscription fires on state change', () => {
    const machine = createVoiceMachine();
    const states: string[] = [];
    machine.subscribe((ctx) => states.push(ctx.state));
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'CANCEL' });
    expect(states).toContain('listening');
    expect(states).toContain('cancelled');
  });

  test('START_LISTENING resets transcript and error', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'ERROR', error: mockError });
    machine.send({ type: 'RESET' });
    machine.send({ type: 'START_LISTENING' });
    const ctx = machine.getContext();
    expect(ctx.transcript).toBe('');
    expect(ctx.error).toBeNull();
  });

  test('speaking → listening on START_LISTENING (interrupt flow)', () => {
    const machine = createVoiceMachine();
    machine.send({ type: 'START_LISTENING' });
    machine.send({ type: 'TRANSCRIPT_READY', transcript: 'Hi', language: 'hi', confidence: 1 });
    machine.send({ type: 'RESPONSE_READY' });
    expect(machine.getContext().state).toBe('speaking');
    // Interrupt: start listening directly from speaking state
    machine.send({ type: 'START_LISTENING' });
    expect(machine.getContext().state).toBe('listening');
  });
});
