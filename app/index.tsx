/**
 * Home Screen — Phase 14
 * 
 * Voice-first experience with clear LIVE/DEMO/CACHED indicators.
 * Shows the complete user journey: Voice → Understanding → Eligibility → Documents → Confirmation → Application
 */

import { useRouter } from 'expo-router';
import { useEffect, useState, useCallback } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ActivityIndicator,
} from 'react-native';
import { SectionHeader, StatusBadge, VaaniButton, styles as ui } from '../src/components/ui';
import { NetworkBanner } from '../src/features/voice/components/NetworkBanner';
import { VoicePanel } from '../src/features/voice/components/VoicePanel';
import { useVoice } from '../src/features/voice/hooks/useVoice';
import { colors, shadow, spacing } from '../src/theme';
import { demoJourneyService, type JourneyContext } from '../src/services/demo/DemoJourneyService';
import { languageService } from '../src/services/language/LanguageService';
import { offlineManager } from '../src/services/network/OfflineManager';
import { userContextService } from '../src/services/context/UserContextService';
import { getMessages } from '../src/features/conversation/conversationStore';
import type { ConversationMessage } from '../src/types';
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

export default function Home() {
  const router = useRouter();
  const { networkStatus, voiceState } = useVoice();
  
  // Derive states from voiceState
  const isListening = voiceState === 'listening';
  const isProcessing = voiceState === 'processing' || voiceState === 'thinking';
  
  // Journey context from DemoJourneyService
  const [journeyContext, setJourneyContext] = useState<JourneyContext>(() => demoJourneyService.getContext());
  
  // Live conversation messages
  const [liveMessages, setLiveMessages] = useState<ConversationMessage[]>(() => getMessages());
  
  // Current state
  const [recommendedAction, setRecommendedAction] = useState<{
    label: string;
    urgency: 'high' | 'medium' | 'low';
    route?: string;
  } | null>(null);
  
  // Demo/Live/Cached indicator
  const [dataState, setDataState] = useState<'live' | 'demo' | 'cached'>('demo');

  // Subscribe to journey changes
  useEffect(() => {
    const unsubscribe = demoJourneyService.subscribe((ctx) => {
      setJourneyContext(ctx);
      
      // Update recommended action
      const action = demoJourneyService.getRecommendedAction();
      if (action) {
        setRecommendedAction({
          label: action.label,
          urgency: action.urgency,
          route: action.route,
        });
      } else {
        setRecommendedAction(null);
      }
    });

    return unsubscribe;
  }, []);

  // Subscribe to conversation changes
  useEffect(() => {
    const unsubscribe = demoJourneyService.subscribe(() => {
      setLiveMessages(getMessages());
    });

    return unsubscribe;
  }, []);

  // Update data state based on network and journey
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

  function refreshMessages() {
    setLiveMessages(getMessages());
  }

  // Show either live messages or fallback to demo for first-run feel
  const displayMessages =
    liveMessages.length > 0 ? liveMessages.slice(-4) : [];

  // Get greeting in user's language
  const greeting = languageService.getGreeting();
  
  // Get user context
  const userContext = userContextService.getUserContext();
  const userName = userContext.name || 'User';
  const userLanguage = userContext.preference?.preferredLanguage || 'hi';
  const userLocation = userContext.location?.state || 'Gujarat';

  // Handle action press
  const handleActionPress = useCallback(() => {
    if (recommendedAction?.route) {
      router.push(recommendedAction.route);
    }
  }, [recommendedAction, router]);

  // Handle conversation press
  const handleConversationPress = useCallback(() => {
    router.push('/chat');
  }, [router]);

  // Handle scheme press
  const handleSchemePress = useCallback((scheme: RankedScheme) => {
    demoJourneyService.onEligibilityShown(DEMO_SCHEMES, scheme);
    router.push(`/eligibility/${scheme.id}`);
  }, [router]);

  // Determine data state color and label
  const getDataStateInfo = () => {
    switch (dataState) {
      case 'live':
        return { color: '#59A873', label: 'LIVE', bgColor: '#E8F5EC' };
      case 'demo':
        return { color: colors.gold, label: 'DEMO', bgColor: '#FEF9E7' };
      case 'cached':
        return { color: colors.muted, label: 'CACHED', bgColor: '#F5F5F5' };
    }
  };

  const dataStateInfo = getDataStateInfo();

  // State-based prompts
  const getPromptsForState = () => {
    const basePrompts = [
      'Scholarship ke liye eligible hoon?',
      'Mera document check karo',
      'Gujarat ki scholarship dikhao',
    ];

    if (journeyContext.currentState === 'document_needed') {
      return [
        'Income certificate upload karoon?',
        'Document kaise submit karna hai?',
        'Konsa document chahiye?',
      ];
    }

    if (journeyContext.currentState === 'complete') {
      return [
        'Application kaise bharun?',
        'Next step kya hai?',
        'Aur schemes dikhao',
      ];
    }

    return basePrompts;
  };

  const prompts = getPromptsForState();

  // Get current scheme for "Your next step"
  const currentScheme = journeyContext.selectedScheme || DEMO_SCHEMES[0];
  const currentAction = demoJourneyService.getRecommendedAction();

  return (
    <SafeAreaView style={styles.safe}>
      <NetworkBanner status={networkStatus} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ─────────────────────────────────────────────────────── */}
        <View style={styles.top}>
          <View>
            <Text style={styles.eyebrow}>VAANI</Text>
            <Text style={styles.greeting} numberOfLines={2}>
              {greeting.split('।')[0] || greeting.split('.')[0]}
            </Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>V</Text>
          </View>
        </View>

        {/* ── Data State Indicator ─────────────────────────────────────────── */}
        <View style={[styles.dataState, { backgroundColor: dataStateInfo.bgColor }]}>
          <View style={[styles.dataStateDot, { backgroundColor: dataStateInfo.color }]} />
          <Text style={[styles.dataStateText, { color: dataStateInfo.color }]}>
            {dataStateInfo.label}
          </Text>
          {dataState === 'demo' && (
            <Text style={styles.dataStateNote}>
              {' '}· Example data only
            </Text>
          )}
          {dataState === 'cached' && (
            <Text style={styles.dataStateNote}>
              {' '}· May be outdated
            </Text>
          )}
        </View>

        {/* ── Connection Status ───────────────────────────────────────────── */}
        <View style={styles.connection}>
          <View
            style={[
              styles.dot,
              networkStatus === 'offline' ? styles.dotOffline : styles.dotOnline,
            ]}
          />
          <Text style={styles.connectionText}>
            {networkStatus === 'online'
              ? 'Connected'
              : networkStatus === 'offline'
              ? 'No connection'
              : 'Checking...'}
          </Text>
          {userLocation && (
            <Text style={styles.location}>{userLocation}</Text>
          )}
        </View>

        {/* ── Voice Panel ─────────────────────────────────────────────────── */}
        <VoicePanel 
          onConversationUpdated={refreshMessages}
          disabled={!demoJourneyService.canProceed()}
        />

        {/* ── Listening/Processing State ──────────────────────────────────── */}
        {(isListening || isProcessing) && (
          <View style={styles.stateIndicator}>
            {isListening && (
              <View style={styles.listeningState}>
                <ActivityIndicator size="small" color={colors.forest} />
                <Text style={styles.stateText}>Listening...</Text>
              </View>
            )}
            {isProcessing && (
              <View style={styles.processingState}>
                <ActivityIndicator size="small" color={colors.coral} />
                <Text style={styles.stateText}>Understanding...</Text>
              </View>
            )}
          </View>
        )}

        {/* ── Your Next Step ──────────────────────────────────────────────── */}
        {currentAction && (
          <>
            <SectionHeader title="Your next step" />
            <Pressable 
              style={[
                ui.card, 
                styles.nextCard,
                currentAction.urgency === 'high' && styles.nextCardUrgent,
              ]}
              onPress={handleActionPress}
              accessibilityRole="button"
              accessibilityLabel={currentAction.label}
            >
              <View style={styles.nextTop}>
                <StatusBadge 
                  label={currentAction.urgency === 'high' ? 'Important' : 'Next'} 
                  tone={currentAction.urgency === 'high' ? 'warning' : 'info'} 
                />
                <Text style={styles.nextMeta}>
                  {currentScheme?.name?.split(' - ')[0] || 'Scholarship'}
                </Text>
              </View>
              <Text style={styles.nextTitle}>{currentAction.label}</Text>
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

        {/* ── Try saying ──────────────────────────────────────────────────── */}
        <SectionHeader title="Try saying" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.horizontal}
        >
          {prompts.map((prompt, index) => (
            <View style={styles.prompt} key={index}>
              <Text style={styles.promptText}>{prompt}</Text>
            </View>
          ))}
        </ScrollView>

        {/* ── Scheme Card ─────────────────────────────────────────────────── */}
        {currentScheme && (
          <>
            <SectionHeader title="Matched for you" />
            <Pressable
              style={[ui.card, styles.schemeCard]}
              onPress={() => handleSchemePress(currentScheme)}
              accessibilityRole="button"
              accessibilityLabel={`${currentScheme.name}, ${currentScheme.matchedCount} of ${currentScheme.totalCriteria} requirements matched`}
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

        {/* ── Recent Conversation ──────────────────────────────────────────── */}
        {displayMessages.length > 0 && (
          <>
            <SectionHeader 
              title="Recent with Vaani" 
              action="See all" 
              onAction={handleConversationPress}
            />
            {displayMessages.map((message) => (
              <Pressable
                key={message.id}
                onPress={handleConversationPress}
                style={[styles.message, message.author === 'user' && styles.userMessage]}
              >
                <Text style={styles.messageMark}>
                  {message.author === 'user' ? 'You' : 'V'}
                </Text>
                <Text style={styles.messageText} numberOfLines={2}>
                  {message.text}
                </Text>
              </Pressable>
            ))}
          </>
        )}

        {/* ── Empty State ────────────────────────────────────────────────── */}
        {displayMessages.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>Welcome to Vaani!</Text>
            <Text style={styles.emptyText}>
              Tap the microphone to ask about scholarships, documents, eligibility, and more.
            </Text>
            <Text style={styles.emptyLang}>
              English · हिंदी · ગુજરાતી · and 11 more languages
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  
  // Header
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.md },
  eyebrow: { color: colors.forest, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  greeting: { color: colors.ink, fontSize: 22, fontWeight: '700', marginTop: 6 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.forest, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.white, fontSize: 17, fontWeight: '800' },
  
  // Data State
  dataState: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, marginBottom: spacing.sm },
  dataStateDot: { width: 6, height: 6, borderRadius: 3 },
  dataStateText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  dataStateNote: { fontSize: 11, color: colors.muted },
  
  // Connection
  connection: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  dot: { width: 7, height: 7, borderRadius: 4, marginRight: 7 },
  dotOnline: { backgroundColor: '#59A873' },
  dotOffline: { backgroundColor: colors.error },
  connectionText: { color: colors.muted, fontSize: 12 },
  location: { color: colors.muted, fontSize: 12, marginLeft: 'auto' },
  
  // State Indicator
  stateIndicator: { alignItems: 'center', marginBottom: spacing.md },
  listeningState: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  processingState: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stateText: { color: colors.muted, fontSize: 13, fontWeight: '500' },
  
  // Next Action Card
  nextCard: { marginBottom: spacing.lg },
  nextCardUrgent: { borderLeftWidth: 3, borderLeftColor: colors.coral },
  nextTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nextMeta: { color: colors.muted, fontSize: 12 },
  nextTitle: { color: colors.ink, fontSize: 17, fontWeight: '700', marginTop: 10 },
  nextDetail: { color: colors.muted, fontSize: 13, marginTop: 4 },
  nextCTA: { marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.line },
  ctaText: { color: colors.forest, fontWeight: '700', fontSize: 13 },
  
  // Prompts
  horizontal: { marginBottom: spacing.xl },
  prompt: { backgroundColor: colors.white, borderRadius: 18, padding: 14, marginRight: 10, maxWidth: 220, ...shadow },
  promptText: { color: colors.ink, fontSize: 13, lineHeight: 19 },
  
  // Scheme Card
  schemeCard: { marginTop: 0 },
  schemeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  category: { color: colors.coral, fontSize: 12, fontWeight: '700' },
  matchBadge: { backgroundColor: colors.sage, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  matchText: { color: colors.forest, fontSize: 11, fontWeight: '700' },
  schemeTitle: { color: colors.ink, fontSize: 16, fontWeight: '700', marginTop: 10 },
  schemeFooter: { marginTop: spacing.sm },
  schemeDetail: { color: colors.forest, fontSize: 13, fontWeight: '600', textTransform: 'capitalize' },
  missingText: { color: colors.coral, fontSize: 12, marginTop: 4 },
  
  // Messages
  message: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.line },
  userMessage: { opacity: 0.72 },
  messageMark: { color: colors.forest, fontSize: 12, fontWeight: '800', width: 35 },
  messageText: { color: colors.ink, fontSize: 14, flex: 1 },
  
  // Empty State
  emptyState: { backgroundColor: colors.white, borderRadius: 20, padding: spacing.xl, alignItems: 'center', marginTop: spacing.xl, ...shadow },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: colors.ink, marginBottom: spacing.sm },
  emptyText: { color: colors.muted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  emptyLang: { color: colors.forest, fontSize: 12, fontWeight: '600', marginTop: spacing.md },
});
