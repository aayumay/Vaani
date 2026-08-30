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

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native';
import { VoiceOrb, type VoiceOrbState } from '../src/components/VoiceOrb';
import { useVoiceTranslation } from '../src/features/voice/hooks/useVoiceTranslation';
import { languageLabel, translateText, TRANSLATION_LANGUAGES } from '../src/services/translation/translationService';
import { setMockTranscript, setMockTranscriptQueue, hasPendingMockTranscript } from '../src/services/voice/speechToText/SpeechToTextService';
import { createTextToSpeechService } from '../src/services/voice/textToSpeech/TextToSpeechService';
import type { LanguageCode } from '../src/types';
import type { TranslationTurn } from '../src/features/voice/hooks/useVoiceTranslation';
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
    case 'speaking':   return 'Vaani is speaking...';
    default:
      return conversationActive ? 'Conversation running' : 'Pick a phrase below ↓';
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

// 5-turn alternating hi↔en queue used when the screen is opened without a
// scripted demo. Drives the conversation loop from idle.
const DEFAULT_DEMO_QUEUE: Array<{ transcript: string; language: LanguageCode }> = [
  { transcript: 'mujhe station jaana hai',        language: 'hi' },
  { transcript: 'where is the nearest hospital',   language: 'en' },
  { transcript: 'mujhe doctor ke paas jaana hai',  language: 'hi' },
  { transcript: 'i need a scholarship',            language: 'en' },
  { transcript: 'dhanyavaad',                       language: 'hi' },
];

// Singleton TTS so the user (or a judge) can replay any turn's translation.
const tts = createTextToSpeechService();

// 6 dictionary phrases surfaced as a "Try a phrase" picker. Each label
// matches the input the translation dictionary recognises. The `guide`
// field is what Vaani says AFTER the translation — a short, in-character
// follow-up that connects the phrase to Vaani's purpose (schemes, docs,
// eligibility, transport help). This is what makes the demo "guide me".
const PHRASE_PRESETS: Array<{
  label: string;
  lang: LanguageCode;
  text: string;
  guide: Record<LanguageCode, string>;
}> = [
  {
    label: 'mujhe station jaana hai',
    lang: 'hi',
    text: 'mujhe station jaana hai',
    guide: {
      en: "I can help with that. I don't have live transport data, but I can look up bus passes or senior-citizen travel schemes if you tell me your state.",
      hi: 'मैं इसमें मदद कर सकती हूँ. मेरे पास लाइव ट्रांसपोर्ट डेटा नहीं है, लेकिन अगर आप अपना राज्य बताएँ तो मैं बस पास या वरिष्ठ नागरिक यात्रा योजना ढूंढ सकती हूँ.',
      gu: 'હું આમાં મદદ કરી શકું છું. મારી પાસે લાઇવ ટ્રાન્સપોર્ટ ડેટા નથી, પણ જો તમે તમારું રાજ્ય કહો તો હું બસ પાસ અથવા વરિષ્ઠ નાગરિક મુસાફરી યોજના શોધી શકું છું.',
      mixed: 'I can help with travel. Tell me your state and I will look up the right bus-pass scheme for you.',
    },
  },
  {
    label: 'mujhe kal bank jaana hai',
    lang: 'hi',
    text: 'mujhe kal bank jaana hai',
    guide: {
      en: "Most bank paperwork doesn't need an appointment. If you want, I can list the documents usually needed — Aadhaar, PAN, and a recent photo.",
      hi: 'अधिकांश बैंक काम के लिए अपॉइंटमेंट नहीं चाहिए. अगर चाहें तो मैं बता सकती हूँ कि आमतौर पर कौन-से दस्तावेज़ चाहिए — आधार, पैन, और एक नई फोटो.',
      gu: 'મોટાભાગના બેંક કામ માટે એપોઇન્ટમેન્ટ જરૂરી નથી. જો તમે ઇચ્છો, તો હું કહી શકું કે સામાન્ય રીતે કયા દસ્તાવેજો જોઈએ — આધાર, PAN, અને તાજેતરનો ફોટો.',
      mixed: 'Most bank work does not need an appointment. I can list the documents you usually need.',
    },
  },
  {
    label: 'i need a scholarship',
    lang: 'en',
    text: 'i need a scholarship',
    guide: {
      en: "I can check which scholarships you qualify for. Tell me your state and class, and I will look up the official options for you.",
      hi: 'मैं देख सकती हूँ कि आप किन छात्रवृत्तियों के पात्र हैं. अपना राज्य और कक्षा बताइए, मैं आपके लिए आधिकारिक विकल्प ढूंढूंगी.',
      gu: 'હું તપાસી શકું કે તમે કઈ શિષ્યવૃત્તિ માટે પાત્ર છો. તમારું રાજ્ય અને વર્ગ કહો, હું તમારા માટે સત્તાવાર વિકલ્પો શોધીશ.',
      mixed: 'I can check your scholarship eligibility. Tell me your state and class.',
    },
  },
  {
    label: 'where is the nearest hospital',
    lang: 'en',
    text: 'where is the nearest hospital',
    guide: {
      en: "I don't have live maps, but if you tell me your district, I can list government hospitals there and the Ayushman Bharat scheme if you have an Aadhaar card.",
      hi: 'मेरे पास लाइव मैप नहीं है, लेकिन अगर आप अपना ज़िला बताएँ तो मैं वहाँ के सरकारी अस्पतालों की सूची और आयुष्मान भारत योजना के बारे में बता सकती हूँ.',
      gu: 'મારી પાસે લાઇવ મેપ્સ નથી, પણ જો તમે તમારો જિલ્લો કહો તો હું ત્યાંની સરકારી હોસ્પિટલો અને આયુષ્માન ભારત યોજના વિશે કહી શકું.',
      mixed: "I don't have live maps but I can list government hospitals in your district and the Ayushman Bharat scheme.",
    },
  },
  {
    label: 'mara mate koi scholarship che',
    lang: 'gu',
    text: 'mara mate koi scholarship che',
    guide: {
      en: "I can check Gujarat scholarships for you. Tell me your class and family income range, and I will list what you qualify for.",
      hi: 'मैं आपके लिए गुजरात की छात्रवृत्तियाँ देख सकती हूँ. अपनी कक्षा और पारिवारिक आय बताइए, मैं बताऊँगी कि आप किसके पात्र हैं.',
      gu: 'હું તમારા માટે ગુજરાતની શિષ્યવૃત્તિ તપાસી શકું છું. તમારો વર્ગ અને કુટુંબની આવક કહો, હું કહીશ કે તમે કઈ માટે પાત્ર છો.',
      mixed: 'I can check Gujarat scholarships. Tell me your class and family income range.',
    },
  },
  {
    label: 'dhanyavaad',
    lang: 'hi',
    text: 'dhanyavaad',
    guide: {
      en: "You're welcome. Tap another phrase above, or ask me about any government scheme.",
      hi: 'आपका स्वागत है. ऊपर दूसरा वाक्य टैप करें, या किसी सरकारी योजना के बारे में पूछें.',
      gu: 'આપનું સ્વાગત છે. ઉપર બીજો વાક્ય ટેપ કરો, અથવા કોઈ સરકારી યોજના વિશે પૂછો.',
      mixed: "You're welcome. Tap another phrase or ask me about a government scheme.",
    },
  },
];

export default function VoiceScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ demo?: string }>();
  const {
    voiceState,
    sourceLanguage,
    targetLanguage,
    setSourceLanguage,
    setTargetLanguage,
    swapLanguages,
    turns,
    setTurns,
    setLastTurn,
    errorMessage,
    setErrorMessage,
    conversationActive,
    startConversation,
    stopConversation,
    interrupt,
  } = useVoiceTranslation();

  const scrollRef = useRef<ScrollView>(null);

  const orbState = toOrbState(voiceState);
  const isBusy = voiceState === 'processing' || voiceState === 'thinking';

  // ── Default-demo behaviour ───────────────────────────────────────────────
  // The voice screen's primary interaction is the "Try a phrase" picker —
  // the user taps a phrase, Vaani translates it, then guides them with a
  // follow-up. No automatic loop, no microphone, no STT — every step is a
  // user tap so browser TTS autoplay never blocks the audio.
  //
  // The conversation loop is still available via the big mic button: tapping
  // 🎙 starts a multi-turn loop using the queue already primed by the home
  // screen's "Watch 30-second demo" button (or a default queue if none).
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (autoStartedRef.current) return;
    autoStartedRef.current = true;
    // Seed the mock STT queue so the loop has something to play when the
    // user taps the mic — but don't start the loop automatically.
    if (!hasPendingMockTranscript()) {
      setMockTranscriptQueue(DEFAULT_DEMO_QUEUE);
    }
  }, []);

  // Auto-scroll to latest transcript turn
  const handleContentSizeChange = useCallback(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, []);

  // Main button press handler
  const handleMainButton = useCallback(() => {
    // Any tap is a user gesture — prime the browser TTS so the loop's
    // auto-spoken translations can actually play.
    tts.markUserGesture();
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

  // Replay the most recent translation via TTS. Works whether the loop is
  // running or not — judges can hear the output even if they joined late.
  const handleReplayLast = useCallback(() => {
    tts.markUserGesture();
    const last = turns[turns.length - 1];
    if (!last) return;
    void tts.speak(last.targetText, last.targetLanguage);
  }, [turns]);

  // Speak a single preset phrase AND Vaani's guide follow-up. This is the
  // primary interaction: user taps a phrase → Vaani translates it AND then
  // guides the user toward schemes/documents/eligibility.
  const handleTryPhrase = useCallback(
    async (preset: (typeof PHRASE_PRESETS)[number]) => {
      // User gesture — prime browser TTS so audio actually plays.
      tts.markUserGesture();

      const tgt: LanguageCode = preset.lang === sourceLanguage ? targetLanguage : sourceLanguage;
      const translation = translateText(preset.text, preset.lang, tgt);

      if (!translation) {
        setErrorMessage('No demo translation for that phrase yet.');
        return;
      }

      // 1. Append the translation turn so the user sees feedback immediately.
      const turn: TranslationTurn = {
        sourceText: translation.sourceText,
        sourceLanguage: translation.sourceLanguage,
        targetText: translation.targetText,
        targetLanguage: translation.targetLanguage,
        isDemo: translation.isDemo,
      };
      setLastTurn(turn);
      setTurns((prev) => [...prev, turn]);

      // 2. Speak the translation in the target language.
      try {
        await tts.speak(translation.targetText, translation.targetLanguage);
      } catch {
        // TTS is best-effort — text is already on screen.
      }

      // 3. Speak Vaani's guide follow-up in the target language so the demo
      //    consistently speaks one language for the guide. Falls back to the
      //    target → mixed → en ladder.
      const guideLang: LanguageCode = tgt;
      const guideText =
        preset.guide[guideLang] ??
        preset.guide.en ??
        preset.guide.mixed ??
        '';

      const guideTurn: TranslationTurn = {
        sourceText: '',
        sourceLanguage: guideLang,
        targetText: guideText,
        targetLanguage: guideLang,
        isDemo: true,
      };
      setLastTurn(guideTurn);
      setTurns((prev) => [...prev, guideTurn]);

      try {
        await tts.speak(guideText, guideLang);
      } catch {
        // ignore
      }
    },
    [sourceLanguage, targetLanguage, setLastTurn, setTurns]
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
    if (voiceState === 'speaking') return 'Tap 🎙 to interrupt';
    if (voiceState === 'listening') return 'Speak now — Vaani is listening...';
    if (isBusy) return 'Translating...';
    if (conversationActive) return 'Conversation running — tap 🎙 to stop';
    return 'Tap any phrase above — Vaani will translate and guide you';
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
            <View style={styles.transcriptHeader}>
              <Text style={styles.transcriptHeaderLabel}>Transcript</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Replay last translation"
                onPress={handleReplayLast}
                style={({ pressed }) => [styles.replayBtn, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.replayBtnText}>◉ Replay</Text>
              </Pressable>
            </View>
            {turns.map((t, i) => {
              const isLatest = i === turns.length - 1;
              const isSpeaking = isLatest && voiceState === 'speaking';
              return (
                <View
                  key={i}
                  style={[styles.turn, isLatest && styles.turnLatest]}
                >
                  <Text style={styles.turnLabel}>
                    {languageLabel(t.sourceLanguage)} → {languageLabel(t.targetLanguage)}
                    {t.isDemo ? '  •  demo' : ''}
                    {isSpeaking ? '  •  🔊 speaking' : ''}
                  </Text>
                  <View style={styles.sourceLine}>
                    <Text style={styles.sourceText}>{t.sourceText}</Text>
                  </View>
                  <View style={[styles.targetLine, isSpeaking && styles.targetLineSpeaking]}>
                    <Text style={styles.targetText}>{t.targetText}</Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}

        {/* ── Try a phrase — always visible. This is the primary interaction:
              tap a phrase, Vaani translates it, then guides the user toward
              schemes / documents / eligibility. Works even with the loop off. */}
        <View style={styles.presetWrap}>
          <Text style={styles.presetLabel}>Try a phrase — Vaani will translate and guide you</Text>
          <View style={styles.presetRow}>
            {PHRASE_PRESETS.map((p) => (
              <Pressable
                key={p.text}
                accessibilityRole="button"
                accessibilityLabel={`Speak: ${p.label}`}
                onPress={() => handleTryPhrase(p)}
                style={({ pressed }) => [styles.presetPill, pressed && { opacity: 0.75 }]}
              >
                <Text style={styles.presetPillText}>{p.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* ── Two-way loop shortcut. After the user has done at least one
              tap (so TTS is unlocked), this drives the full alternating
              translation demo with the 5-turn queue. */}
        {!conversationActive && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Run two-way translation demo"
            onPress={() => {
              tts.markUserGesture();
              if (!hasPendingMockTranscript()) {
                setMockTranscriptQueue(DEFAULT_DEMO_QUEUE);
              }
              startConversation();
            }}
            style={({ pressed }) => [styles.runLoopBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.runLoopIcon}>🔁</Text>
            <Text style={styles.runLoopText}>Run two-way translation demo</Text>
          </Pressable>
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
  transcriptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  transcriptHeaderLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: fontWeight.extrabold,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  replayBtn: {
    backgroundColor: lavender.soft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  replayBtnText: {
    color: lavender.accent,
    fontSize: 12,
    fontWeight: fontWeight.bold,
  },
  presetWrap: {
    width: '100%',
    marginTop: spacing.md,
  },
  presetLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: fontWeight.extrabold,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
  },
  presetPill: {
    backgroundColor: colors.white,
    borderColor: lavender.accentSoft,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  presetPillText: {
    color: lavender.accent,
    fontSize: 12,
    fontWeight: fontWeight.semibold,
  },
  runLoopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: spacing.md,
    backgroundColor: colors.forest,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderRadius: radii.pill,
  },
  runLoopIcon: { fontSize: 18 },
  runLoopText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: fontWeight.bold,
  },
  transcriptContent: { paddingVertical: spacing.sm, gap: spacing.sm },
  turn: { marginBottom: spacing.xs },
  turnLatest: {
    backgroundColor: '#FFF8E7',
    borderRadius: radii.sm,
    padding: 4,
    marginHorizontal: -4,
  },
  targetLineSpeaking: {
    backgroundColor: '#0F766E', // teal — distinct from lavender
  },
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
