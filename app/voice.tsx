/**
 * Voice screen — Phase 24 real-time voice translation (FIXED).
 *
 * Two-way talk-back loop:
 *   Person A speaks (source language)
 *     → STT → translate → TTS (target language)
 *   → automatically listens again
 *   Person B speaks (target language)
 *     → STT → translate → TTS (source language)
 *   → automatically listens again
 *   → repeat until "Stop" is pressed
 *
 * The mic button / Start Conversation button drives startConversation().
 * No additional button press is needed between turns.
 *
 * UI state (Listening / Translating / Speaking) is derived from the real
 * voiceMachine state — never from timers or fake flags.
 */

import React, { useCallback, useRef, useState } from 'react';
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

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toOrbState(state: string): VoiceOrbState {
  switch (state) {
    case 'listening':  return 'listening';
    case 'processing':
    case 'thinking':   return 'thinking';
    case 'speaking':   return 'speaking';
    case 'error':      return 'interrupted';
    default:           return 'idle';
  }
}

function stateTitle(state: string, conversationActive: boolean): string {
  switch (state) {
    case 'listening':  return 'Listening...';
    case 'processing':
    case 'thinking':   return 'Translating...';
    case 'speaking':   return 'Speaking...';
    default:
      return conversationActive ? 'Starting...' : 'Tap to start';
  }
}

function stateSub(
  state: string,
  errorMessage: string | null,
  sourceLanguage: LanguageCode,
  targetLanguage: LanguageCode,
  conversationActive: boolean
): string {
  if (errorMessage && state !== 'listening') return errorMessage;
  if (state === 'listening') return `Speak in ${languageLabel(sourceLanguage)} or ${languageLabel(targetLanguage)}`;
  if (state === 'processing' || state === 'thinking') return 'Converting your words...';
  if (state === 'speaking') return 'Playing the translation — mic is off';
  if (conversationActive) return 'Starting conversation...';
  return 'Real-time two-way voice translation';
}

// ─── Component ────────────────────────────────────────────────────────────────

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
    conversationActive,
    startConversation,
    stopConversation,
    interrupt,
  } = useVoiceTranslation();

  const scrollRef = useRef<ScrollView>(null);

  const orbState = toOrbState(voiceState);
  const isBusy = voiceState === 'processing' || voiceState === 'thinking';

  // Auto-scroll to latest transcript turn
  const handleContentSizeChange = useCallback(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, []);

  // Main button press handler
  const handleMainButton = useCallback(() => {
    if (voiceState === 'speaking') {
      // Interrupt TTS — conversation loop will auto-resume listening
      interrupt();
      return;
    }
    if (conversationActive) {
      // Stop the conversation
      stopConversation();
      return;
    }
    // Start the two-way conversation loop
    startConversation();
  }, [voiceState, conversationActive, interrupt, stopConversation, startConversation]);

  const selectLanguage = useCallback(
    (which: 'source' | 'target', lang: LanguageCode) => {
      if (which === 'source') setSourceLanguage(lang);
      else setTargetLanguage(lang);
    },
    [setSourceLanguage, setTargetLanguage]
  );

  // Label for the main action button
  const mainButtonLabel = (() => {
    if (voiceState === 'speaking') return '⏸';
    if (conversationActive) return '⏹';
    return '🎙';
  })();

  const mainButtonA11y = (() => {
    if (voiceState === 'speaking') return 'Tap to interrupt — other person can speak';
    if (conversationActive) return 'Tap to stop conversation';
    return 'Tap to start two-way conversation';
  })();

  const footerHint = (() => {
    if (voiceState === 'speaking') return 'Tap ⏸ to interrupt — then the other person can speak';
    if (voiceState === 'listening') return 'Speak now — Vaani is listening...';
    if (isBusy) return 'Translating your words...';
    if (conversationActive) return 'Starting...';
    return 'Tap 🎙 to begin • No button needed between turns';
  })();

  return (
    <SafeAreaView style={styles.safe}>
      {/* ── Header ── */}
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
          <Text style={styles.headerSub}>Two-way real-time translation</Text>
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
        {/* ── Language selector ── */}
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

        {/* ── Direction indicator ── */}
        {conversationActive && (
          <View style={styles.directionBadge}>
            <Text style={styles.directionText}>
              {voiceState === 'speaking'
                ? '🔊 Speaking — mic off'
                : voiceState === 'listening'
                  ? '🎙 Listening...'
                  : '⟳ Two-way loop active'}
            </Text>
          </View>
        )}

        {/* ── Animated orb ── */}
        <View style={styles.orbWrap}>
          <VoiceOrb state={orbState} size={150} />
        </View>

        <Text style={styles.stateTitle} accessibilityLiveRegion="polite">
          {stateTitle(voiceState, conversationActive)}
        </Text>
        <Text style={styles.stateSub}>
          {stateSub(voiceState, errorMessage, sourceLanguage, targetLanguage, conversationActive)}
        </Text>

        {/* ── Translation transcript ── */}
        {turns.length > 0 && (
          <ScrollView
            ref={scrollRef}
            style={styles.transcriptBox}
            contentContainerStyle={styles.transcriptContent}
            onContentSizeChange={handleContentSizeChange}
          >
            {turns.map((t, i) => (
              <View key={i} style={styles.turn}>
                <Text style={styles.turnLabel}>
                  {languageLabel(t.sourceLanguage)} → {languageLabel(t.targetLanguage)}
                  {t.isDemo ? '  •  demo' : ''}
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

      {/* ── Footer ── */}
      <View style={styles.footer}>
        {isBusy && (
          <View style={styles.thinkingRow}>
            <ActivityIndicator size="small" color={lavender.accent} />
            <Text style={styles.thinkingText}>Translating…</Text>
          </View>
        )}

        {/* Main action button */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={mainButtonA11y}
          onPress={handleMainButton}
          disabled={isBusy}
          style={({ pressed }) => [
            styles.mic,
            conversationActive && styles.micActive,
            voiceState === 'listening' && styles.micListening,
            voiceState === 'speaking' && styles.micSpeaking,
            isBusy && styles.micBusy,
            pressed && !isBusy && styles.micPressed,
          ]}
        >
          {isBusy ? (
            <ActivityIndicator size="large" color={colors.white} />
          ) : (
            <Text style={styles.micIcon}>{mainButtonLabel}</Text>
          )}
        </Pressable>

        <Text style={styles.footerHint}>{footerHint}</Text>
      </View>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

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
    borderColor: lavender.accentSoft,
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

  // Direction badge
  directionBadge: {
    backgroundColor: lavender.soft,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginBottom: spacing.xs,
  },
  directionText: {
    color: lavender.accent,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
  },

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
    textTransform: 'uppercase',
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
  micActive:    { backgroundColor: '#5C3DB0' },          // deep purple = conversation running
  micListening: { backgroundColor: lavender.accentDark }, // darker while listening
  micSpeaking:  { backgroundColor: lavender.accent },
  micBusy:      { opacity: 0.7 },
  micPressed:   { transform: [{ scale: 0.96 }], opacity: 0.95 },
  micIcon:      { fontSize: 36, color: colors.white },
  footerHint: {
    color: colors.muted,
    fontSize: fontSize.sm,
    textAlign: 'center',
    marginTop: spacing.md,
    lineHeight: lineHeight.sm,
  },
});
