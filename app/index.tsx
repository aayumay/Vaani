/**
 * Home Screen — Phase 24 voice-companion concept.
 *
 * Visual hierarchy (top to bottom):
 *   1. App header: hamburger, Vaani wordmark, bell
 *   2. Personalized greeting: "Namaste, [name]! 👋 — How can I support you today?"
 *   3. Hero voice card: "Your AI / Voice Companion" with primary CTA
 *   4. Conversation starters (3 cards: stress, confidence, focus)
 *   5. Today's note
 *   6. Live / Demo / Cached data state pill
 *   7. Text composer (kept for parity with existing functionality)
 *   8. Recent preview, NextBestAction, Matched-scheme (preserved as
 *      deep-linkable surfaces, reachable via Discover/Actions tabs)
 */

import { useRouter } from 'expo-router';
import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import {
  SectionHeader,
  StatusBadge,
  DataStatePill,
  HeroVoiceCard,
  ConversationStarter,
  TodayNote,
  styles as ui,
} from '../src/components/ui';
import { NetworkBanner } from '../src/features/voice/components/NetworkBanner';
import { useVoice } from '../src/features/voice/hooks/useVoice';
import {
  colors,
  fontSize,
  fontWeight,
  lavender,
  lineHeight,
  radii,
  shadow,
  spacing,
} from '../src/theme';
import { demoJourneyService, type JourneyContext } from '../src/services/demo/DemoJourneyService';
import { languageService } from '../src/services/language/LanguageService';
import { offlineManager } from '../src/services/network/OfflineManager';
import { userContextService } from '../src/services/context/UserContextService';
import { getMessages, addMessage, getSession } from '../src/features/conversation/conversationStore';
import { conversationService } from '../src/services/api/conversationService';
import type { AIRequest, ConversationMessage, LanguageCode } from '../src/types';
import type { RankedScheme } from '../src/types/eligibility';

// Mock data for demo state
const DEMO_SCHEMES: RankedScheme[] = [
  {
    id: 'demo-scheme-1',
    name: 'National Scholarship Portal - Pre-Matric',
    status: 'likely_eligible',
    matchedCount: 2,
    totalCriteria: 3,
    missingSummary: 'Income Certificate',
    primaryAction: { type: 'upload_document', label: 'Upload Document', priority: 'high' },
    eligibilityResult: {
      schemeId: 'demo-scheme-1',
      schemeName: 'National Scholarship Portal - Pre-Matric',
      status: 'likely_eligible',
      score: 0.75,
      matchedCriteria: [],
      failedCriteria: [],
      missingInformation: [],
      missingDocuments: [
        { document: { type: 'income_certificate', label: 'Income Certificate', mandatory: true }, userHas: false, verified: false, status: 'missing' },
      ],
      sourceTrust: 'official',
      freshnessStatus: 'verified',
      evaluatedAt: new Date().toISOString(),
    },
  },
];

const STARTERS: Array<{
  icon: string;
  iconColor: string;
  iconBg: string;
  title: string;
  subtitle: string;
  prompt: string;
}> = [
  {
    icon: '🎙',
    iconColor: lavender.accent,
    iconBg: lavender.soft,
    title: 'Start a voice conversation',
    subtitle: 'Hindi ↔ English · Gujarati ↔ English',
    prompt: 'mujhe station jaana hai',
  },
  {
    icon: '↔',
    iconColor: '#0F766E',
    iconBg: '#D8F3F0',
    title: 'Translate in real time',
    subtitle: 'Speak once — hear it in another language',
    prompt: 'mujhe kal bank jaana hai',
  },
  {
    icon: '🔁',
    iconColor: '#B45309',
    iconBg: '#FEF3C7',
    title: 'Two-way conversation',
    subtitle: 'Each person speaks their own language',
    prompt: 'najdiki hospital kahan hai',
  },
];

const TODAY_NOTE = {
  quote: 'Language should never be a wall between people.',
  author: 'Vaani',
};

export default function Home() {
  const router = useRouter();
  const { networkStatus } = useVoice();

  // Conversation state
  const [liveMessages, setLiveMessages] = useState<ConversationMessage[]>(() => getMessages());
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const inputRef = useRef<TextInput>(null);

  // Journey state
  const [journeyContext, setJourneyContext] = useState<JourneyContext>(() => demoJourneyService.getContext());

  // Recommended action
  const [recommendedAction, setRecommendedAction] = useState<{
    label: string;
    urgency: 'high' | 'medium' | 'low';
    route?: string;
  } | null>(null);

  // Data state (live / demo / cached)
  const [dataState, setDataState] = useState<'live' | 'demo' | 'cached'>('demo');

  useEffect(() => {
    const unsubscribe = demoJourneyService.subscribe((ctx) => {
      setJourneyContext(ctx);
      const action = demoJourneyService.getRecommendedAction();
      if (action) {
        setRecommendedAction({ label: action.label, urgency: action.urgency, route: action.route });
      } else {
        setRecommendedAction(null);
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const unsubscribe = demoJourneyService.subscribe(() => {
      setLiveMessages(getMessages());
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!offlineManager.isOnline()) {
      setDataState('cached');
    } else if (journeyContext.currentState === 'idle' ||
               journeyContext.selectedScheme?.id?.startsWith('demo')) {
      setDataState('demo');
    } else {
      setDataState('live');
    }
  }, [journeyContext, networkStatus]);

  // Greeting — localized via the existing language service.
  const greeting = languageService.getGreeting();
  const greetingName = greeting.split('।')[0] || greeting.split('.')[0] || 'Namaste';
  const userContext = userContextService.getUserContext();
  const userName = userContext.name || '';
  const userLocation = userContext.location?.state || 'Gujarat';

  const previewMessages = liveMessages.slice(-3);

  // ─── Send text message ───────────────────────────────────────────────
  const sendDraft = useCallback(async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setDraft('');
    Keyboard.dismiss();

    addMessage({ text, author: 'user', kind: 'text' });
    setLiveMessages(getMessages());
    setSending(true);

    try {
      const lang = (userContext.preference?.preferredLanguage || 'hi') as LanguageCode;
      const ctx = userContextService.getUserContext();
      const req: AIRequest = {
        message: text,
        language: lang,
        context: ctx.location?.state ? { location: ctx.location.state } : undefined,
        userId: ctx.userId,
        conversationId: getSession().id,
        history: getMessages()
          .slice(-10)
          .map((m) => ({ role: m.author as 'user' | 'vaani', text: m.text })),
      };
      const result = await conversationService.sendMessage(req);
      addMessage({
        text: result.response.message,
        author: 'vaani',
        kind: 'text',
        language: result.response.language,
        intent: result.response.intent,
      });
      setLiveMessages(getMessages());
    } catch (e) {
      addMessage({
        text: 'Sorry, I had trouble responding. Please try again.',
        author: 'vaani',
        kind: 'text',
        language: 'en',
      });
      setLiveMessages(getMessages());
    } finally {
      setSending(false);
    }
  }, [draft, sending, userContext]);

  const handlePrompt = useCallback((prompt: string) => {
    setDraft(prompt);
    setTimeout(() => inputRef.current?.focus(), 50);
  }, []);

  const handleStartVoice = useCallback(() => {
    router.push('/voice' as any);
  }, [router]);

  const handleConversationPress = useCallback(() => {
    router.push('/chat');
  }, [router]);

  const handleActionPress = useCallback(() => {
    if (recommendedAction?.route) {
      router.push(recommendedAction.route as any);
    }
  }, [recommendedAction, router]);

  const handleSchemePress = useCallback((scheme: RankedScheme) => {
    demoJourneyService.onEligibilityShown(DEMO_SCHEMES, scheme);
    router.push(`/eligibility/${scheme.id}` as any);
  }, [router]);

  const currentScheme = journeyContext.selectedScheme || DEMO_SCHEMES[0];
  const currentAction = recommendedAction || (demoJourneyService.getRecommendedAction() as any);

  return (
    <SafeAreaView style={styles.safe}>
      <NetworkBanner status={networkStatus} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── App header ─────────────────────────────────────────── */}
        <View style={styles.appHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            onPress={() => router.push('/profile' as any)}
            style={({ pressed }) => [styles.headerIcon, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.headerIconText}>☰</Text>
          </Pressable>
          <Text style={styles.brand}>Vaani</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            onPress={() => router.push('/history' as any)}
            style={({ pressed }) => [styles.headerIcon, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.headerIconText}>🔔</Text>
          </Pressable>
        </View>

        {/* ── Greeting ──────────────────────────────────────────── */}
        <View style={styles.greetingBlock}>
          <Text style={styles.greetingText} accessibilityRole="header">
            {userName ? `${greetingName}, ${userName}! 👋` : `${greetingName}! 👋`}
          </Text>
          <Text style={styles.greetingSub}>Talk in your language. Vaani speaks theirs.</Text>
        </View>

        {/* ── Hero voice card ───────────────────────────────────── */}
        <HeroVoiceCard
          ctaLabel="Start Conversation"
          onPress={handleStartVoice}
        />

        {/* ── Live / Demo / Cached pill ─────────────────────────── */}
        <View style={styles.dataStateWrap}>
          <DataStatePill
            state={dataState}
            note={dataState === 'demo' ? 'Example data only' : dataState === 'cached' ? 'May be outdated' : undefined}
          />
        </View>

        {/* ── Conversation starters ────────────────────────────── */}
        <SectionHeader title="Try these" action="See all" onAction={handleConversationPress} />
        {STARTERS.map((s) => (
          <ConversationStarter
            key={s.title}
            icon={s.icon}
            iconColor={s.iconColor}
            iconBg={s.iconBg}
            title={s.title}
            subtitle={s.subtitle}
            onPress={() => handlePrompt(s.prompt)}
          />
        ))}

        {/* ── Today's note ──────────────────────────────────────── */}
        <TodayNote quote={TODAY_NOTE.quote} author={TODAY_NOTE.author} />

        {/* ── Text composer (kept for parity) ──────────────────── */}
        <View style={styles.composerWrap}>
          <View style={styles.composer}>
            <TextInput
              ref={inputRef}
              style={styles.composerInput}
              placeholder="Type a message…"
              placeholderTextColor={colors.muted}
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={sendDraft}
              returnKeyType="send"
              editable={!sending}
              accessibilityLabel="Message Vaani"
              accessibilityHint="Type a question and press send"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Start voice conversation"
              onPress={handleStartVoice}
              style={styles.composerMic}
            >
              <Text style={styles.composerMicIcon}>🎙</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              accessibilityState={{ disabled: !draft.trim() || sending }}
              onPress={sendDraft}
              disabled={!draft.trim() || sending}
              style={[styles.sendBtn, (!draft.trim() || sending) && styles.sendBtnDisabled]}
            >
              {sending
                ? <ActivityIndicator size="small" color={colors.white} />
                : <Text style={styles.sendBtnText}>➤</Text>}
            </Pressable>
          </View>
        </View>

        {/* ── Recent conversation preview (when there is history) ── */}
        {previewMessages.length > 0 ? (
          <>
            <SectionHeader title="Recent with Vaani" action="See all" onAction={handleConversationPress} />
            {previewMessages.map((m) => (
              <Pressable
                key={m.id}
                style={[styles.msg, m.author === 'user' && styles.msgUser]}
                onPress={handleConversationPress}
                accessibilityRole="button"
                accessibilityLabel={m.author === 'user' ? `You said: ${m.text}` : `Vaani said: ${m.text}`}
              >
                <Text style={styles.msgMark}>{m.author === 'user' ? 'You' : 'V'}</Text>
                <Text style={styles.msgText} numberOfLines={3}>{m.text}</Text>
              </Pressable>
            ))}
          </>
        ) : null}

        {/* ── Next best action (preserved) ──────────────────────── */}
        {currentAction ? (
          <>
            <SectionHeader title="Your next step" />
            <Pressable
              style={[
                ui.card,
                styles.nextCard,
                (currentAction as any).urgency === 'high' && styles.nextCardUrgent,
              ]}
              onPress={handleActionPress}
              accessibilityRole="button"
              accessibilityLabel={(currentAction as any).label}
            >
              <View style={styles.nextTop}>
                <StatusBadge
                  label={(currentAction as any).urgency === 'high' ? 'Important' : 'Next'}
                  tone={(currentAction as any).urgency === 'high' ? 'warning' : 'info'}
                />
                <Text style={styles.nextMeta}>
                  {currentScheme?.name?.split(' - ')[0] || 'Scholarship'}
                </Text>
              </View>
              <Text style={styles.nextTitle}>{(currentAction as any).label}</Text>
              {currentScheme?.eligibilityResult?.missingDocuments?.[0] ? (
                <Text style={styles.nextDetail}>
                  {currentScheme.eligibilityResult.missingDocuments[0].document.label} needed
                </Text>
              ) : null}
              <View style={styles.nextCTA}>
                <Text style={styles.ctaText}>Take action  →</Text>
              </View>
            </Pressable>
          </>
        ) : null}

        {/* ── Matched scheme (preserved) ────────────────────────── */}
        {currentScheme ? (
          <>
            <SectionHeader title="Matched for you" />
            <Pressable
              style={[ui.card, styles.schemeCard]}
              onPress={() => handleSchemePress(currentScheme)}
              accessibilityRole="button"
              accessibilityLabel={`${currentScheme.name}, ${currentScheme.matchedCount} of ${currentScheme.totalCriteria} matched`}
            >
              <View style={styles.schemeRow}>
                <Text style={styles.category}>
                  {currentScheme.eligibilityResult?.sourceTrust === 'official' ? '📋 Official' : '📄 Source'}
                </Text>
                <View style={styles.matchBadge}>
                  <Text style={styles.matchText}>
                    {currentScheme.matchedCount}/{currentScheme.totalCriteria} matched
                  </Text>
                </View>
              </View>
              <Text style={styles.schemeTitle}>{currentScheme.name}</Text>
              <View style={styles.schemeFooter}>
                <Text style={styles.schemeDetail}>
                  {currentScheme.eligibilityResult?.status?.replace(/_/g, ' ') || 'Status unknown'}
                </Text>
                {currentScheme.missingSummary ? (
                  <Text style={styles.missingText}>
                    Missing: {currentScheme.missingSummary}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          </>
        ) : null}

        {/* ── Connection footer ──────────────────────────────────── */}
        <View style={styles.footer}>
          <View
            style={[
              styles.dot,
              networkStatus === 'offline' ? styles.dotOffline : styles.dotOnline,
            ]}
          />
          <Text style={styles.footerText}>
            {networkStatus === 'online'
              ? `Connected · ${userLocation}`
              : networkStatus === 'offline'
                ? 'No connection · Using cached data'
                : 'Checking connection…'}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },

  // App header
  appHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  headerIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  headerIconText: {
    fontSize: 20,
    color: colors.ink,
  },
  brand: {
    color: lavender.accent,
    fontSize: 20,
    fontWeight: fontWeight.extrabold,
    letterSpacing: 0.5,
  },

  // Greeting
  greetingBlock: { marginBottom: spacing.lg },
  greetingText: {
    color: colors.ink,
    fontSize: 26,
    fontWeight: fontWeight.bold,
    lineHeight: lineHeight.h1,
  },
  greetingSub: {
    color: colors.muted,
    fontSize: fontSize.md,
    marginTop: 6,
  },

  dataStateWrap: { marginTop: spacing.md },

  // Composer (text + voice + send)
  composerWrap: { marginTop: spacing.lg, marginBottom: spacing.sm },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radii.pill,
    paddingLeft: spacing.md,
    paddingRight: 6,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadow,
  },
  composerInput: {
    flex: 1,
    fontSize: fontSize.lg,
    color: colors.ink,
    minHeight: 44,
    paddingHorizontal: 4,
  },
  composerMic: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 4,
  },
  composerMicIcon: { fontSize: 20 },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: lavender.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: colors.muted, opacity: 0.6 },
  sendBtnText: { color: colors.white, fontSize: 18, fontWeight: fontWeight.bold, lineHeight: 20 },

  // Recent messages
  msg: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: spacing.sm,
  },
  msgUser: { opacity: 0.85 },
  msgMark: {
    color: lavender.accent,
    fontSize: 12,
    fontWeight: fontWeight.extrabold,
    width: 32,
    marginTop: 1,
  },
  msgText: { color: colors.ink, fontSize: fontSize.md, flex: 1, lineHeight: lineHeight.md },

  // Next action
  nextCard: { marginBottom: spacing.lg },
  nextCardUrgent: { borderLeftWidth: 3, borderLeftColor: colors.coral },
  nextTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nextMeta: { color: colors.muted, fontSize: 12 },
  nextTitle: { color: colors.ink, fontSize: fontSize.h4, fontWeight: fontWeight.bold, marginTop: 10 },
  nextDetail: { color: colors.muted, fontSize: fontSize.sm, marginTop: 4 },
  nextCTA: { marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.line },
  ctaText: { color: lavender.accent, fontWeight: fontWeight.bold, fontSize: fontSize.sm },

  // Scheme card
  schemeCard: { marginTop: 0 },
  schemeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  category: { color: colors.coral, fontSize: 12, fontWeight: fontWeight.bold },
  matchBadge: { backgroundColor: colors.sage, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  matchText: { color: colors.forest, fontSize: 11, fontWeight: fontWeight.bold },
  schemeTitle: { color: colors.ink, fontSize: fontSize.xl, fontWeight: fontWeight.bold, marginTop: 10 },
  schemeFooter: { marginTop: spacing.sm },
  schemeDetail: { color: colors.forest, fontSize: fontSize.sm, fontWeight: fontWeight.semibold, textTransform: 'capitalize' },
  missingText: { color: colors.coral, fontSize: 12, marginTop: 4 },

  // Footer
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  dot: { width: 7, height: 7, borderRadius: 4, marginRight: 7 },
  dotOnline: { backgroundColor: '#1F7A4D' },
  dotOffline: { backgroundColor: colors.error },
  footerText: { color: colors.muted, fontSize: 12, flex: 1 },
});
