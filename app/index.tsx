/**
 * Home Screen — Phase 23 final productization.
 *
 * Conversational-first layout: a clear hero greeting, a visible text-input
 * alongside the voice button, a concise "what Vaani can do" panel, and
 * the existing next-action / matched-scheme cards. The screen is now
 * organized into a single vertical narrative instead of stacked modules.
 *
 * Visual hierarchy:
 *   1. Hero greeting + DEMO/LIVE/CACHED indicator
 *   2. Text input + Voice mic (primary CTA)
 *   3. Conversation thread (compact preview of recent turns)
 *   4. Next best action card
 *   5. Matched scheme card
 *   6. Suggested prompts
 *
 * All existing functionality is preserved. No architecture changes.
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
import { SectionHeader, StatusBadge, styles as ui } from '../src/components/ui';
import { NetworkBanner } from '../src/features/voice/components/NetworkBanner';
import { VoicePanel } from '../src/features/voice/components/VoicePanel';
import { useVoice } from '../src/features/voice/hooks/useVoice';
import { colors, shadow, spacing } from '../src/theme';
import { demoJourneyService, type JourneyContext } from '../src/services/demo/DemoJourneyService';
import { languageService } from '../src/services/language/LanguageService';
import { offlineManager } from '../src/services/network/OfflineManager';
import { userContextService } from '../src/services/context/UserContextService';
import { getMessages, addMessage, getSession } from '../src/features/conversation/conversationStore';
import { conversationService } from '../src/services/api/conversationService';
import type { AIRequest, ConversationMessage, LanguageCode } from '../src/types';
import type { RankedScheme } from '../src/types/eligibility';

// Mock data for demo state
const DEMO_APPLICATIONS = [
  {
    id: 'demo-1',
    schemeName: 'National Scholarship Portal - Pre-Matric',
    next: 'Upload Income Certificate',
    status: 'needs_document',
  },
];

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

// Capability list shown to first-time users.
const CAPABILITIES = [
  { icon: '◌', title: 'Discover schemes', body: 'Find central and state schemes you may qualify for.' },
  { icon: '✓', title: 'Check eligibility', body: 'We compare your profile against the rules — no guessing.' },
  { icon: '◡', title: 'Identify missing documents', body: 'Tell you exactly which certificate to upload next.' },
  { icon: '☷', title: 'Explain in your language', body: 'Hindi · Gujarati · English · 11 more.' },
];

export default function Home() {
  const router = useRouter();
  const { networkStatus, voiceState } = useVoice();

  const isListening = voiceState === 'listening';
  const isProcessing = voiceState === 'processing' || voiceState === 'thinking';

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

  // Greeting
  const greeting = languageService.getGreeting();
  const userContext = userContextService.getUserContext();
  const userName = userContext.name || '';
  const userLocation = userContext.location?.state || 'Gujarat';

  // Derived: most recent Vaani message is the "current answer" for the hero preview
  const lastVaaniMessage = [...liveMessages].reverse().find((m) => m.author === 'vaani');
  const previewMessages = liveMessages.slice(-3);

  // ─── Send text message ─────────────────────────────────────────────────────
  const sendDraft = useCallback(async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setDraft('');
    Keyboard.dismiss();

    // Add the user message optimistically so the UI reflects it immediately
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

  // ─── Suggested prompt tap → fill the input ─────────────────────────────────
  const handlePrompt = useCallback((prompt: string) => {
    setDraft(prompt);
    setTimeout(() => inputRef.current?.focus(), 50);
  }, []);

  // ─── Action navigation ────────────────────────────────────────────────────
  const handleActionPress = useCallback(() => {
    if (recommendedAction?.route) {
      router.push(recommendedAction.route as any);
    }
  }, [recommendedAction, router]);

  const handleConversationPress = useCallback(() => {
    router.push('/chat');
  }, [router]);

  const handleSchemePress = useCallback((scheme: RankedScheme) => {
    demoJourneyService.onEligibilityShown(DEMO_SCHEMES, scheme);
    router.push(`/eligibility/${scheme.id}` as any);
  }, [router]);

  // Data state colors
  const dataStateInfo = (() => {
    switch (dataState) {
      case 'live': return { color: '#59A873', label: 'LIVE', bgColor: '#E8F5EC' };
      case 'demo': return { color: colors.gold, label: 'DEMO', bgColor: '#FEF9E7' };
      case 'cached': return { color: colors.muted, label: 'CACHED', bgColor: '#F5F5F5' };
    }
  })();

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
        {/* ── Hero ─────────────────────────────────────────────────────────── */}
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>VAANI</Text>
              <Text style={styles.heroGreeting} accessibilityRole="header">
                {userName ? `${greeting.split('।')[0] || greeting.split('.')[0]}, ${userName}` : (greeting.split('।')[0] || greeting.split('.')[0])}
              </Text>
              <Text style={styles.heroSub}>
                Government schemes, eligibility, and documents — explained in your language.
              </Text>
            </View>
            <View style={styles.avatar} accessibilityLabel="Vaani avatar">
              <Text style={styles.avatarText}>V</Text>
            </View>
          </View>

          {/* Live / Demo / Cached pill */}
          <View
            style={[styles.dataState, { backgroundColor: dataStateInfo.bgColor }]}
            accessibilityLabel={`Data state: ${dataStateInfo.label}`}
          >
            <View style={[styles.dataStateDot, { backgroundColor: dataStateInfo.color }]} />
            <Text style={[styles.dataStateText, { color: dataStateInfo.color }]}>
              {dataStateInfo.label}
            </Text>
            {dataState === 'demo' && (
              <Text style={styles.dataStateNote}>· Example data only</Text>
            )}
            {dataState === 'cached' && (
              <Text style={styles.dataStateNote}>· May be outdated</Text>
            )}
          </View>
        </View>

        {/* ── Primary CTA: text input + voice ─────────────────────────────── */}
        <View style={styles.composerWrap}>
          <View style={styles.composer}>
            <TextInput
              ref={inputRef}
              style={styles.composerInput}
              placeholder="Ask Vaani anything…"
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
              accessibilityLabel="Send message"
              accessibilityState={{ disabled: !draft.trim() || sending }}
              onPress={sendDraft}
              disabled={!draft.trim() || sending}
              style={[styles.sendBtn, (!draft.trim() || sending) && styles.sendBtnDisabled]}
            >
              {sending
                ? <ActivityIndicator size="small" color={colors.white} />
                : <Text style={styles.sendBtnText}>↑</Text>}
            </Pressable>
          </View>

          {/* Voice mic — kept because the existing voice pipeline is the
              primary input model and we are not removing it. */}
          <VoicePanel
            onConversationUpdated={() => setLiveMessages(getMessages())}
            disabled={!demoJourneyService.canProceed()}
          />
        </View>

        {/* ── Loading indicator (above-fold feedback) ─────────────────────── */}
        {isProcessing && (
          <View style={styles.processingBanner} accessibilityLiveRegion="polite">
            <ActivityIndicator size="small" color={colors.coral} />
            <Text style={styles.processingText}>Understanding your request…</Text>
          </View>
        )}

        {/* ── Conversation preview ─────────────────────────────────────────── */}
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
        ) : (
          <View style={styles.capabilitiesCard}>
            <Text style={styles.capabilitiesTitle}>What can Vaani help with?</Text>
            {CAPABILITIES.map((c) => (
              <View key={c.title} style={styles.capabilityRow}>
                <Text style={styles.capabilityIcon}>{c.icon}</Text>
                <View style={styles.capabilityBody}>
                  <Text style={styles.capabilityHeading}>{c.title}</Text>
                  <Text style={styles.capabilityText}>{c.body}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* ── Next best action ────────────────────────────────────────────── */}
        {currentAction && (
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
              {currentScheme?.eligibilityResult?.missingDocuments?.[0] && (
                <Text style={styles.nextDetail}>
                  {currentScheme.eligibilityResult.missingDocuments[0].document.label} needed
                </Text>
              )}
              <View style={styles.nextCTA}>
                <Text style={styles.ctaText}>Take action  →</Text>
              </View>
            </Pressable>
          </>
        )}

        {/* ── Suggested prompts ──────────────────────────────────────────── */}
        <SectionHeader title="Try asking" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.promptsRow}
        >
          {[
            'mera naam Aayush hai',
            'scholarship ke liye check karo',
            'mere paas income certificate nahi hai',
            'ab kya karna hai?',
            'Gujarat ki scholarship dikhao',
          ].map((p) => (
            <Pressable
              key={p}
              style={styles.prompt}
              onPress={() => handlePrompt(p)}
              accessibilityRole="button"
              accessibilityLabel={`Suggested prompt: ${p}`}
            >
              <Text style={styles.promptText}>{p}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* ── Matched scheme ──────────────────────────────────────────────── */}
        {currentScheme && (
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
                {currentScheme.missingSummary && (
                  <Text style={styles.missingText}>
                    Missing: {currentScheme.missingSummary}
                  </Text>
                )}
              </View>
            </Pressable>
          </>
        )}

        {/* ── Connection footer ─────────────────────────────────────────── */}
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

  // Hero
  hero: { marginBottom: spacing.md },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  eyebrow: { color: colors.forest, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  heroGreeting: { color: colors.ink, fontSize: 26, fontWeight: '700', marginTop: 4, lineHeight: 32 },
  heroSub: { color: colors.muted, fontSize: 14, marginTop: 6, lineHeight: 20 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.white, fontSize: 18, fontWeight: '800' },

  // Data state pill
  dataState: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, marginTop: spacing.md, alignSelf: 'flex-start' },
  dataStateDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  dataStateText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  dataStateNote: { fontSize: 11, color: colors.muted, marginLeft: 4 },

  // Composer
  composerWrap: { marginTop: spacing.lg, marginBottom: spacing.sm },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 28,
    paddingLeft: spacing.md,
    paddingRight: 6,
    paddingVertical: 6,
    ...shadow,
  },
  composerInput: {
    flex: 1,
    fontSize: 16,
    color: colors.ink,
    minHeight: 44,
    paddingHorizontal: 4,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: colors.muted, opacity: 0.6 },
  sendBtnText: { color: colors.white, fontSize: 20, fontWeight: '800', lineHeight: 22 },

  // Processing banner
  processingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF5E1',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 12,
    marginTop: spacing.sm,
  },
  processingText: { color: '#9A7A00', fontSize: 13, fontWeight: '500' },

  // Capabilities
  capabilitiesCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    ...shadow,
  },
  capabilitiesTitle: { color: colors.ink, fontSize: 18, fontWeight: '700', marginBottom: spacing.md },
  capabilityRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.md, gap: spacing.md },
  capabilityIcon: { fontSize: 22, color: colors.forest, width: 28, textAlign: 'center', marginTop: 2 },
  capabilityBody: { flex: 1 },
  capabilityHeading: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  capabilityText: { color: colors.muted, fontSize: 13, marginTop: 2, lineHeight: 18 },

  // Recent messages
  msg: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.line, gap: spacing.sm },
  msgUser: { opacity: 0.85 },
  msgMark: { color: colors.forest, fontSize: 12, fontWeight: '800', width: 32, marginTop: 1 },
  msgText: { color: colors.ink, fontSize: 14, flex: 1, lineHeight: 20 },

  // Next action
  nextCard: { marginBottom: spacing.lg },
  nextCardUrgent: { borderLeftWidth: 3, borderLeftColor: colors.coral },
  nextTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nextMeta: { color: colors.muted, fontSize: 12 },
  nextTitle: { color: colors.ink, fontSize: 17, fontWeight: '700', marginTop: 10 },
  nextDetail: { color: colors.muted, fontSize: 13, marginTop: 4 },
  nextCTA: { marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.line },
  ctaText: { color: colors.forest, fontWeight: '700', fontSize: 13 },

  // Prompts
  promptsRow: { paddingRight: spacing.lg, paddingBottom: spacing.lg },
  prompt: { backgroundColor: colors.white, borderRadius: 18, padding: 14, marginRight: 10, maxWidth: 220, ...shadow },
  promptText: { color: colors.ink, fontSize: 13, lineHeight: 19 },

  // Scheme card
  schemeCard: { marginTop: 0 },
  schemeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  category: { color: colors.coral, fontSize: 12, fontWeight: '700' },
  matchBadge: { backgroundColor: colors.sage, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  matchText: { color: colors.forest, fontSize: 11, fontWeight: '700' },
  schemeTitle: { color: colors.ink, fontSize: 16, fontWeight: '700', marginTop: 10 },
  schemeFooter: { marginTop: spacing.sm },
  schemeDetail: { color: colors.forest, fontSize: 13, fontWeight: '600', textTransform: 'capitalize' },
  missingText: { color: colors.coral, fontSize: 12, marginTop: 4 },

  // Footer
  footer: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.line },
  dot: { width: 7, height: 7, borderRadius: 4, marginRight: 7 },
  dotOnline: { backgroundColor: '#59A873' },
  dotOffline: { backgroundColor: colors.error },
  footerText: { color: colors.muted, fontSize: 12, flex: 1 },
});
