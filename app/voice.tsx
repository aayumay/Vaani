/**
 * Voice screen — Phase 24 real-time voice translation.
 *
 * This is Vaani's PRIMARY experience: a two-way language bridge.
 *
 *   Person A speaks (source language)
 *     → recognize → translate → speak (target language)
 *   → listen again
 *   Person B speaks (target language)
 *     → translate back → speak (source language)
 *   → listen again
 *
 * Reuses the existing STT/TTS singletons and voiceMachine. Translation is
 * provided by the demo dictionary (translationService); when a phrase has
 * no demo translation, the screen reports that honestly instead of
 * fabricating a translation.
 */

import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native';
import { VoiceOrb, type VoiceOrbState } from '../src/components/VoiceOrb';
import { useVoiceTranslation } from '../src/features/voice/hooks/useVoiceTranslation';
import { languageLabel, TRANSLATION_LANGUAGES } from '../src/services/translation/translationService';
import type { LanguageCode } from '../src/types';
import {
  colors,
  fontSize,
  fontWeight,
  lavender,
  lineHeight,
  radii,
  shadowAccent,
  spacing,
} from '../src/theme';

function toOrbState(state: string): VoiceOrbState {
  switch (state) {
    case 'listening':
      return 'listening';
    case 'processing':
    case 'thinking':
      return 'thinking';
    case 'speaking':
      return 'speaking';
    case 'error':
      return 'interrupted';
    default:
      return 'idle';
  }
}

function stateTitle(state: string): string {
  switch (state) {
    case 'listening':
      return 'Listening...';
    case 'processing':
    case 'thinking':
      return 'Translating...';
    case 'speaking':
      return 'Speaking...';
    default:
      return 'Tap to speak';
  }
}

function stateSub(state: string, errorMessage: string | null): string {
  if (state === 'listening') return 'Speak naturally in your language';
  if (state === 'processing' || state === 'thinking') return 'Converting your words';
  if (state === 'speaking') return 'Playing the translation';
  if (errorMessage) return errorMessage;
  return 'Real-time voice translation';
}

export default function VoiceScreen() {
  const router = useRouter();
  const {
    voiceState,
    sourceLanguage,
    targetLanguage,
    setSourceLanguage,
    setTargetLanguage,
    swapLanguages,
    turns,
    errorMessage,
    startListening,
    cancelListening,
    interrupt,
  } = useVoiceTranslation();

  const [showTranscript, setShowTranscript] = useState(true);

  const orbState = toOrbState(voiceState);

  const handleMicPress = useCallback(() => {
    if (voiceState === 'speaking') {
      interrupt();
      return;
    }
    if (voiceState === 'listening') {
      // Allow cancel; the transcript commits when speech ends.
      cancelListening();
      return;
    }
    if (voiceState === 'processing' || voiceState === 'thinking') return;
    void startListening();
  }, [voiceState, interrupt, cancelListening, startListening]);

  const selectLanguage = useCallback(
    (which: 'source' | 'target', lang: LanguageCode) => {
      if (which === 'source') setSourceLanguage(lang);
      else setTargetLanguage(lang);
    },
    [setSourceLanguage, setTargetLanguage]
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close voice screen"
          onPress={() => router.back()}
          style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.iconBtnText}>←</Text>
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Vaani</Text>
          <Text style={styles.headerSub}>Real-time voice translation</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voice settings"
          onPress={() => router.push('/profile')}
          style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.iconBtnText}>⚙</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        {/* Language selector */}
        <View style={styles.langRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Source language: ${languageLabel(sourceLanguage)}`}
            onPress={() => selectLanguage('source', sourceLanguage === 'hi' ? 'en' : 'hi')}
            style={({ pressed }) => [styles.langPill, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.langPillText}>{languageLabel(sourceLanguage)}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Swap languages"
            onPress={swapLanguages}
            style={({ pressed }) => [styles.swapBtn, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.swapIcon}>↔</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Target language: ${languageLabel(targetLanguage)}`}
            onPress={() => selectLanguage('target', targetLanguage === 'en' ? 'hi' : 'en')}
            style={({ pressed }) => [styles.langPill, styles.langPillTarget, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.langPillText}>{languageLabel(targetLanguage)}</Text>
          </Pressable>
        </View>

        {/* Animated orb */}
        <View style={styles.orbWrap}>
          <VoiceOrb state={orbState} size={150} />
        </View>

        <Text style={styles.stateTitle} accessibilityLiveRegion="polite">
          {stateTitle(voiceState)}
        </Text>
        <Text style={styles.stateSub}>{stateSub(voiceState, errorMessage)}</Text>

        {/* Translation transcript */}
        {showTranscript && turns.length > 0 && (
          <ScrollView style={styles.transcriptBox} contentContainerStyle={styles.transcriptContent}>
            {turns.map((t, i) => (
              <View key={i} style={styles.turn}>
                <Text style={styles.turnLabel}>
                  {languageLabel(t.sourceLanguage)} → {languageLabel(t.targetLanguage)}
                </Text>
                <View style={styles.sourceLine}>
                  <Text style={styles.sourceText}>{t.sourceText}</Text>
                </View>
                <View style={styles.targetLine}>
                  <Text style={styles.targetText}>{t.targetText}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
        )}
      </View>

      <View style={styles.footer}>
        {voiceState === 'processing' || voiceState === 'thinking' ? (
          <View style={styles.thinkingRow}>
            <ActivityIndicator size="small" color={lavender.accent} />
            <Text style={styles.thinkingText}>Translating…</Text>
          </View>
        ) : null}

        {/* Large central mic button — interruptible */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            voiceState === 'speaking'
              ? 'Tap to interrupt'
              : voiceState === 'listening'
                ? 'Tap to cancel'
                : 'Tap to speak'
          }
          accessibilityHint={voiceState === 'speaking' ? 'Interrupts playback' : undefined}
          onPress={handleMicPress}
          style={({ pressed }) => [
            styles.mic,
            orbState === 'listening' && styles.micListening,
            orbState === 'speaking' && styles.micSpeaking,
            pressed && styles.micPressed,
          ]}
        >
          {voiceState === 'processing' || voiceState === 'thinking' ? (
            <ActivityIndicator size="large" color={colors.white} />
          ) : (
            <Text style={styles.micIcon}>{voiceState === 'speaking' ? '⏸' : '🎙'}</Text>
          )}
        </Pressable>

        <Text style={styles.footerHint}>
          {voiceState === 'speaking'
            ? 'Tap to interrupt — then the other person can speak'
            : voiceState === 'listening'
              ? 'Listening… speak now'
              : 'Speak, and Vaani will translate it out loud'}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.white },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { color: colors.ink, fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  headerSub: { color: colors.muted, fontSize: 12, marginTop: 1 },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
  iconBtnText: { color: colors.ink, fontSize: 22 },

  // Body
  body: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },

  // Language selector
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  langPill: {
    backgroundColor: lavender.soft,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    borderRadius: radii.pill,
    minWidth: 96,
    alignItems: 'center',
  },
  langPillTarget: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: lavender[200],
  },
  langPillText: {
    color: colors.ink,
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
  },
  swapBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: lavender.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadowAccent,
  },
  swapIcon: { color: colors.white, fontSize: 20, fontWeight: fontWeight.bold },

  // Orb
  orbWrap: { marginTop: spacing.sm, marginBottom: spacing.sm },
  stateTitle: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: fontWeight.bold,
    textAlign: 'center',
  },
  stateSub: {
    color: colors.muted,
    fontSize: fontSize.md,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: lineHeight.md,
    paddingHorizontal: spacing.md,
  },

  // Transcript
  transcriptBox: {
    width: '100%',
    maxHeight: 220,
    marginTop: spacing.lg,
    backgroundColor: colors.paper,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
  },
  transcriptContent: { paddingVertical: spacing.sm, gap: spacing.sm },
  turn: { marginBottom: spacing.xs },
  turnLabel: {
    color: lavender.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.extrabold,
    letterSpacing: 1,
    marginBottom: 4,
  },
  sourceLine: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    marginBottom: 4,
  },
  sourceText: { color: colors.muted, fontSize: fontSize.md, lineHeight: lineHeight.md },
  targetLine: {
    backgroundColor: lavender.accent,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  targetText: { color: colors.white, fontSize: fontSize.lg, lineHeight: lineHeight.lg, fontWeight: fontWeight.semibold },

  // Thinking
  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  thinkingText: { color: colors.muted, fontSize: fontSize.md },

  // Footer
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    alignItems: 'center',
  },
  mic: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: lavender.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadowAccent,
  },
  micListening: { backgroundColor: lavender.accentDark },
  micSpeaking: { backgroundColor: lavender.accent },
  micPressed: { transform: [{ scale: 0.96 }], opacity: 0.95 },
  micIcon: { fontSize: 36, color: colors.white },
  footerHint: {
    color: colors.muted,
    fontSize: fontSize.sm,
    textAlign: 'center',
    marginTop: spacing.md,
    lineHeight: lineHeight.sm,
  },
});
