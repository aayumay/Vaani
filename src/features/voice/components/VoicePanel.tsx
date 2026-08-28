/**
 * VoicePanel — the main voice interaction widget.
 *
 * Consumes useVoice() and renders all voice states:
 *   idle        → mic button, hint text
 *   listening   → animated waveform, "Listening..." label, cancel
 *   processing  → "Understanding..." with animated dots
 *   speaking    → "Vaani is responding..."
 *   error       → error message + retry
 *   offline     → offline message
 *   cancelled   → reset to idle
 *
 * TranscriptReview is overlaid when pendingTranscript is true.
 * This component has zero business logic — it only renders state.
 */

import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, shadow, spacing } from '../../../theme';
import { useVoice } from '../hooks/useVoice';
import { TranscriptReview } from './TranscriptReview';

interface Props {
  onConversationUpdated?: () => void;
}

export function VoicePanel({ onConversationUpdated }: Props) {
  const {
    voiceState,
    transcript,
    transcriptLanguage,
    transcriptConfidence,
    pendingTranscript,
    error,
    networkStatus,
    startListening,
    stopListening,
    cancelListening,
    sendTranscript,
    retryListening,
    resetError,
  } = useVoice();

  const listening = voiceState === 'listening';
  const processing = voiceState === 'processing';
  const speaking = voiceState === 'speaking';
  const isError = voiceState === 'error';
  const isOffline = voiceState === 'offline' || networkStatus === 'offline';
  const isActive = listening || processing || speaking;

  // ─── Pulse animation for listening state ───────────────────────────────────
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (listening) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, {
            toValue: 1.08,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulse, {
            toValue: 1,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      pulse.stopAnimation();
      pulse.setValue(1);
    }
  }, [listening, pulse]);

  // ─── Notify parent when conversation updates ───────────────────────────────
  useEffect(() => {
    if (voiceState === 'idle' && onConversationUpdated) {
      onConversationUpdated();
    }
  }, [voiceState, onConversationUpdated]);

  // ─── Label ─────────────────────────────────────────────────────────────────
  let promptLabel = 'Tap to speak';
  if (listening) promptLabel = 'Listening...';
  else if (processing) promptLabel = 'Understanding...';
  else if (speaking) promptLabel = 'Vaani is responding...';
  else if (isError) promptLabel = error?.userMessage ?? 'Something went wrong.';
  else if (isOffline) promptLabel = "You're offline.";

  // ─── Mic button handler ────────────────────────────────────────────────────
  function handleMicPress() {
    if (isOffline) return;
    if (isError) { resetError(); return; }
    if (listening) { stopListening(); return; }
    if (processing || speaking) return;
    void startListening();
  }

  return (
    <View style={styles.panel}>
      <Text style={styles.question}>What can I help you with?</Text>

      <Text style={[styles.hint, isError && styles.hintError]}>
        {promptLabel}
      </Text>

      {/* Mic button */}
      <Animated.View style={{ transform: [{ scale: pulse }] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={promptLabel}
          onPress={handleMicPress}
          disabled={processing || speaking}
          style={[
            styles.mic,
            listening && styles.micListening,
            speaking && styles.micSpeaking,
            (processing || isOffline) && styles.micDisabled,
          ]}
        >
          {processing ? (
            <ProcessingDots />
          ) : (
            <Text style={styles.micGlyph}>
              {listening ? '●' : speaking ? '◉' : '⌁'}
            </Text>
          )}
        </Pressable>
      </Animated.View>

      {/* Waveform while listening */}
      {listening && (
        <View style={styles.wave}>
          <Text style={styles.waveText}>▁ ▃ ▆ ▃ ▇ ▃ ▁</Text>
        </View>
      )}

      {/* Transcript review overlay */}
      {pendingTranscript && transcript ? (
        <TranscriptReview
          transcript={transcript}
          language={transcriptLanguage}
          confidence={transcriptConfidence}
          onSend={() => { void sendTranscript(); }}
          onRetry={() => { void retryListening(); }}
          onCancel={cancelListening}
        />
      ) : null}

      {/* Cancel while listening */}
      {listening && !pendingTranscript && (
        <Pressable
          accessibilityRole="button"
          onPress={cancelListening}
          style={styles.cancelBtn}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      )}

      {/* Footer hint */}
      {!isError && !pendingTranscript && (
        <Text style={styles.foot}>
          {isOffline
            ? 'Connect to the internet to use Vaani.'
            : voiceState === 'idle'
            ? 'Speak naturally in Gujarati, Hindi, or English'
            : isActive
            ? 'Tap the mic to stop'
            : ''}
        </Text>
      )}

      {/* Error retry */}
      {isError && (
        <Pressable
          accessibilityRole="button"
          onPress={resetError}
          style={styles.retryBtn}
        >
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      )}
    </View>
  );
}

// ─── Processing dots sub-component ──────────────────────────────────────────

function ProcessingDots() {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    function animate(dot: Animated.Value, delay: number) {
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(dot, { toValue: 0, duration: 300, useNativeDriver: true }),
          Animated.delay(600),
        ])
      ).start();
    }
    animate(dot1, 0);
    animate(dot2, 200);
    animate(dot3, 400);
  }, [dot1, dot2, dot3]);

  const dotStyle = (anim: Animated.Value) => ({
    opacity: anim,
    transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }],
  });

  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
      {[dot1, dot2, dot3].map((d, i) => (
        <Animated.View key={i} style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.white }, dotStyle(d)]} />
      ))}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  panel: {
    alignItems: 'center',
    backgroundColor: colors.sage,
    borderRadius: 28,
    padding: spacing.xl,
    marginBottom: spacing.xl,
    ...shadow,
  },
  question: {
    color: colors.ink,
    fontSize: 21,
    fontWeight: '700',
  },
  hint: {
    color: colors.forest,
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
  hintError: {
    color: colors.error,
  },
  mic: {
    width: 116,
    height: 116,
    borderRadius: 58,
    backgroundColor: colors.forest,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.lg,
    shadowColor: colors.forest,
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  micListening: {
    backgroundColor: colors.coral,
  },
  micSpeaking: {
    backgroundColor: colors.gold,
  },
  micDisabled: {
    opacity: 0.6,
  },
  micGlyph: {
    color: colors.white,
    fontSize: 43,
    fontWeight: '300',
  },
  wave: {
    marginTop: 12,
  },
  waveText: {
    color: colors.coral,
    fontSize: 16,
    letterSpacing: 2,
  },
  cancelBtn: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  cancelText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '600',
  },
  foot: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 14,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: spacing.md,
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  retryText: {
    color: colors.forest,
    fontSize: 14,
    fontWeight: '700',
  },
});
