/**
 * Chat Screen — Phase 14
 * 
 * Improved conversation experience with:
 * - Multilingual support
 * - Source cards with trust indicators
 * - Freshness indicators
 * - Eligibility results display
 * - Recommended actions
 * - Code-switching support
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
  ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import { colors, shadow, spacing } from '../src/theme';
import {
  clearConversation,
  getMessages,
  subscribe,
} from '../src/features/conversation/conversationStore';
import { createTextToSpeechService } from '../src/services/voice/textToSpeech/TextToSpeechService';
import { languageService } from '../src/services/language/LanguageService';
import { demoJourneyService } from '../src/services/demo/DemoJourneyService';
import { SectionHeader } from '../src/components/ui';
import type { ConversationMessage, SourceCard } from '../src/types';

const tts = createTextToSpeechService();

export default function Chat() {
  const [messages, setMessages] = useState<ConversationMessage[]>(() => getMessages());
  const listRef = useRef<FlatList<ConversationMessage>>(null);

  useEffect(() => {
    const unsub = subscribe((msgs) => {
      setMessages(msgs);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    });
    return unsub;
  }, []);

  const handleSpeak = useCallback((msg: ConversationMessage) => {
    void tts.speak(msg.text, msg.language);
  }, []);

  const handleClear = useCallback(() => {
    Alert.alert(
      'Clear conversation?',
      'This will remove all messages from this conversation.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => {
            clearConversation();
            demoJourneyService.reset();
          },
        },
      ]
    );
  }, []);

  if (messages.length === 0) {
    return <EmptyConversation />;
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.eyebrow}>CONVERSATION</Text>
            <Text style={styles.title}>With Vaani</Text>
          </View>
          <Pressable
            onPress={handleClear}
            accessibilityRole="button"
            accessibilityLabel="Clear conversation"
            style={styles.clearBtn}
          >
            <Text style={styles.clearBtnText}>Clear</Text>
          </Pressable>
        </View>
        
        {/* Language indicator */}
        <View style={styles.langIndicator}>
          <Text style={styles.langText}>
            {languageService.getMetadata().nativeName}
          </Text>
        </View>
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        renderItem={({ item }) =>
          item.author === 'user' ? (
            <UserBubble message={item} />
          ) : (
            <VaaniBubble message={item} onSpeak={handleSpeak} />
          )
        }
      />
    </SafeAreaView>
  );
}

// ─── User bubble ──────────────────────────────────────────────────────────────

function UserBubble({ message }: { message: ConversationMessage }) {
  // Detect language
  const detection = languageService.detect(message.text);
  
  return (
    <View style={styles.userRow}>
      <View style={styles.userBubble}>
        <Text style={styles.userText}>{message.text}</Text>
        {detection.isMixed && (
          <Text style={styles.mixedIndicator}>Mixed language</Text>
        )}
        {message.confidence !== undefined && message.confidence < 0.8 && (
          <Text style={styles.lowConfidence}>Low confidence - please verify</Text>
        )}
      </View>
    </View>
  );
}

// ─── Vaani bubble with source cards ──────────────────────────────────────────

function VaaniBubble({
  message,
  onSpeak,
}: {
  message: ConversationMessage;
  onSpeak: (msg: ConversationMessage) => void;
}) {
  const hasSources = message.sources && message.sources.length > 0;
  const hasEligibility = message.eligibilityResult;
  const hasRecommendedAction = message.recommendedAction;
  const detection = languageService.detect(message.text);

  return (
    <View style={styles.vaaniRow}>
      <View style={styles.vaaniHeader}>
        <Text style={styles.vaaniLabel}>VAANI</Text>
        {message.isGrounded && (
          <View style={styles.groundedBadge}>
            <Text style={styles.groundedText}>● Sourced</Text>
          </View>
        )}
        {detection.isMixed && (
          <View style={styles.mixedBadge}>
            <Text style={styles.mixedText}>↔ Mixed</Text>
          </View>
        )}
      </View>

      <Text style={styles.vaaniText}>{message.text}</Text>

      {message.intent && (
        <Text style={styles.intentTag}>
          Intent: {message.intent.replace(/_/g, ' ')}
        </Text>
      )}

      {/* Eligibility Result Card */}
      {hasEligibility && (
        <EligibilityResultCard result={message.eligibilityResult!} />
      )}

      {/* Source cards */}
      {hasSources && (
        <View style={styles.sourcesSection}>
          <Text style={styles.sourcesLabel}>Sources</Text>
          {message.sources!.map((src, i) => (
            <SourceCardView key={i} source={src} />
          ))}
        </View>
      )}

      {/* Recommended Actions */}
      {hasRecommendedAction && (
        <View style={styles.actionsSection}>
          <Text style={styles.actionsLabel}>Next Steps</Text>
          {message.recommendedAction!.map((action, i) => (
            <ActionChip key={i} action={action} />
          ))}
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hear this response again"
        onPress={() => onSpeak(message)}
        style={styles.speakBtn}
      >
        <Text style={styles.speakBtnText}>◉ Hear again</Text>
      </Pressable>
    </View>
  );
}

// ─── Eligibility Result Card ─────────────────────────────────────────────────

function EligibilityResultCard({ result }: { result: any }) {
  const getStatusColor = () => {
    switch (result.status) {
      case 'eligible':
        return '#59A873';
      case 'likely_eligible':
        return '#F59E0B';
      case 'not_eligible':
        return colors.error;
      default:
        return colors.muted;
    }
  };

  const statusColor = getStatusColor();

  return (
    <View style={[styles.eligibilityCard, { borderLeftColor: statusColor }]}>
      <View style={styles.eligibilityHeader}>
        <Text style={[styles.eligibilityTitle, { color: statusColor }]}>
          {result.schemeName || 'Scheme Eligibility'}
        </Text>
        <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
          <Text style={styles.statusText}>
            {result.status?.replace(/_/g, ' ') || 'unknown'}
          </Text>
        </View>
      </View>

      {/* Matched/Failed Criteria Summary */}
      <View style={styles.criteriaSummary}>
        <View style={styles.criteriaItem}>
          <Text style={styles.criteriaNumber}>
            {result.matchedCriteria?.length || 0}
          </Text>
          <Text style={styles.criteriaLabel}>Matched</Text>
        </View>
        <View style={styles.criteriaDivider} />
        <View style={styles.criteriaItem}>
          <Text style={[styles.criteriaNumber, { color: colors.error }]}>
            {result.failedCriteria?.length || 0}
          </Text>
          <Text style={styles.criteriaLabel}>Not Met</Text>
        </View>
        <View style={styles.criteriaDivider} />
        <View style={styles.criteriaItem}>
          <Text style={[styles.criteriaNumber, { color: colors.muted }]}>
            {result.missingDocuments?.length || 0}
          </Text>
          <Text style={styles.criteriaLabel}>Missing Docs</Text>
        </View>
      </View>

      {/* Missing Documents */}
      {result.missingDocuments && result.missingDocuments.length > 0 && (
        <View style={styles.missingDocs}>
          <Text style={styles.missingDocsTitle}>Documents needed:</Text>
          {result.missingDocuments.slice(0, 3).map((doc: any, i: number) => (
            <Text key={i} style={styles.missingDocItem}>
              • {doc.document?.label || doc.document?.type || 'Document'}
            </Text>
          ))}
          {result.missingDocuments.length > 3 && (
            <Text style={styles.moreItems}>
              +{result.missingDocuments.length - 3} more
            </Text>
          )}
        </View>
      )}

      {/* Source Trust */}
      {result.sourceTrust && (
        <View style={styles.trustIndicator}>
          <Text style={styles.trustLabel}>
            {result.sourceTrust === 'official' ? '📋 Official' : '📄 Source'}: 
          </Text>
          <Text style={styles.trustValue}>
            {result.sourceTrust}
          </Text>
          {result.freshnessStatus && (
            <Text style={styles.freshnessValue}>
              · {result.freshnessStatus}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

// ─── Action Chip ─────────────────────────────────────────────────────────────

function ActionChip({ action }: { action: any }) {
  const handlePress = () => {
    if (action.route) {
      router.push(action.route);
    }
  };

  return (
    <Pressable
      style={styles.actionChip}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={action.label}
    >
      <Text style={styles.actionChipText}>{action.label}</Text>
      <Text style={styles.actionArrow}>→</Text>
    </Pressable>
  );
}

// ─── Source card ──────────────────────────────────────────────────────────────

function SourceCardView({ source }: { source: SourceCard }) {
  const getTrustColor = () => {
    switch (source.trustLevel) {
      case 'official':
        return '#59A873';
      case 'verified':
        return colors.forest;
      case 'community':
        return colors.gold;
      default:
        return colors.muted;
    }
  };

  const trustColor = getTrustColor();

  return (
    <View style={[
      styles.sourceCard, 
      source.isDemo && styles.sourceCardDemo,
      { borderLeftColor: trustColor }
    ]}>
      <View style={styles.sourceCardHeader}>
        <Text style={styles.sourceTitle}>{source.title}</Text>
        {source.isDemo && (
          <View style={styles.demoBadge}>
            <Text style={styles.demoText}>DEMO</Text>
          </View>
        )}
        {!source.isDemo && (
          <View style={[styles.trustBadge, { backgroundColor: trustColor }]}>
            <Text style={styles.trustBadgeText}>
              {source.trustLevel || 'source'}
            </Text>
          </View>
        )}
      </View>
      
      {source.publisher && (
        <Text style={styles.sourcePublisher}>{source.publisher}</Text>
      )}
      
      {source.lastUpdated && (
        <Text style={styles.sourceUpdated}>
          Updated: {source.lastUpdated}
        </Text>
      )}
      
      {source.freshness && (
        <Text style={styles.freshness}>
          Freshness: {source.freshness}
        </Text>
      )}
      
      {source.isDemo && (
        <Text style={styles.demoDisclaimer}>
          ⚠️ Example data only - verify on official portals
        </Text>
      )}
      
      {source.trustLevel === 'community' && !source.isDemo && (
        <Text style={styles.communityWarning}>
          ⚠️ Community source - verify independently
        </Text>
      )}
    </View>
  );
}

// ─── Empty / demo state ───────────────────────────────────────────────────────

function EmptyConversation() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.emptyContent}>
        <Text style={styles.eyebrow}>CONVERSATION</Text>
        <Text style={styles.title}>With Vaani</Text>

        {/* Demo conversation */}
        <View style={styles.userRow}>
          <View style={styles.userBubble}>
            <Text style={styles.userText}>Scholarship ke liye eligible hoon?</Text>
          </View>
        </View>

        <View style={styles.vaaniRow}>
          <View style={styles.vaaniHeader}>
            <Text style={styles.vaaniLabel}>VAANI</Text>
            <View style={styles.groundedBadge}>
              <Text style={styles.groundedText}>● Sourced</Text>
            </View>
          </View>
          <Text style={styles.vaaniText}>
            Based on your profile in Gujarat, I found scholarships you may qualify for. Let me check your eligibility in detail.
          </Text>
          
          {/* Demo Eligibility Card */}
          <View style={[styles.eligibilityCard, { borderLeftColor: '#F59E0B' }]}>
            <View style={styles.eligibilityHeader}>
              <Text style={[styles.eligibilityTitle, { color: '#F59E0B' }]}>
                National Scholarship Portal
              </Text>
              <View style={[styles.statusBadge, { backgroundColor: '#F59E0B' }]}>
                <Text style={styles.statusText}>Likely Eligible</Text>
              </View>
            </View>
            <View style={styles.criteriaSummary}>
              <View style={styles.criteriaItem}>
                <Text style={styles.criteriaNumber}>2</Text>
                <Text style={styles.criteriaLabel}>Matched</Text>
              </View>
              <View style={styles.criteriaDivider} />
              <View style={styles.criteriaItem}>
                <Text style={[styles.criteriaNumber, { color: colors.error }]}>0</Text>
                <Text style={styles.criteriaLabel}>Not Met</Text>
              </View>
              <View style={styles.criteriaDivider} />
              <View style={styles.criteriaItem}>
                <Text style={[styles.criteriaNumber, { color: colors.muted }]}>1</Text>
                <Text style={styles.criteriaLabel}>Missing Docs</Text>
              </View>
            </View>
          </View>
          
          <View style={[styles.sourceCard, styles.sourceCardDemo]}>
            <View style={styles.sourceCardHeader}>
              <Text style={styles.sourceTitle}>Demo Scholarship</Text>
              <View style={styles.demoBadge}>
                <Text style={styles.demoText}>DEMO</Text>
              </View>
            </View>
            <Text style={styles.demoDisclaimer}>
              ⚠️ Example data - not verified government information
            </Text>
          </View>
        </View>

        <View style={styles.disclaimer}>
          <Text style={styles.disclaimerText}>
            Tap the microphone on Home to start a real conversation.
          </Text>
          <Text style={styles.langDisclaimer}>
            Supports: English · हिंदी · ગુજરાતી · and more
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: { padding: spacing.lg, paddingBottom: spacing.sm },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  eyebrow: { color: colors.coral, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '700', marginTop: 7 },
  langIndicator: { marginTop: spacing.xs },
  langText: { color: colors.forest, fontSize: 12, fontWeight: '600' },
  clearBtn: {
    backgroundColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginTop: spacing.xs,
  },
  clearBtnText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  list: { padding: spacing.lg, paddingBottom: spacing.xxl },
  emptyContent: { padding: spacing.lg },

  // User Bubble
  userRow: { alignItems: 'flex-end', marginBottom: spacing.md },
  userBubble: {
    backgroundColor: colors.forest,
    borderRadius: 20,
    borderBottomRightRadius: 5,
    padding: 16,
    maxWidth: '82%',
  },
  userText: { color: colors.white, fontSize: 15 },
  mixedIndicator: { color: '#FFB74D', fontSize: 11, marginTop: 4 },
  lowConfidence: { color: '#FFCB9A', fontSize: 11, marginTop: 4, fontStyle: 'italic' },

  // Vaani Bubble
  vaaniRow: { maxWidth: '94%', marginBottom: spacing.lg },
  vaaniHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  vaaniLabel: { color: colors.forest, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  groundedBadge: {
    backgroundColor: colors.sage,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  groundedText: { color: colors.forest, fontSize: 10, fontWeight: '700' },
  mixedBadge: {
    backgroundColor: '#FFF3E0',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  mixedText: { color: '#E65100', fontSize: 10, fontWeight: '600' },
  vaaniText: { color: colors.ink, fontSize: 16, lineHeight: 24 },
  intentTag: { color: colors.muted, fontSize: 11, marginTop: 6, fontStyle: 'italic' },

  // Eligibility Card
  eligibilityCard: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 14,
    marginTop: spacing.md,
    borderLeftWidth: 3,
    ...shadow,
  },
  eligibilityHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  eligibilityTitle: { fontSize: 14, fontWeight: '700', flex: 1 },
  statusBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  statusText: { color: colors.white, fontSize: 10, fontWeight: '700', textTransform: 'capitalize' },
  criteriaSummary: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', marginTop: spacing.sm },
  criteriaItem: { alignItems: 'center' },
  criteriaNumber: { fontSize: 20, fontWeight: '700', color: '#59A873' },
  criteriaLabel: { fontSize: 10, color: colors.muted, marginTop: 2 },
  criteriaDivider: { width: 1, height: 30, backgroundColor: colors.line },
  missingDocs: { marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.line },
  missingDocsTitle: { fontSize: 11, fontWeight: '700', color: colors.ink, marginBottom: 4 },
  missingDocItem: { fontSize: 12, color: colors.muted },
  moreItems: { fontSize: 11, color: colors.coral, marginTop: 4 },
  trustIndicator: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
  trustLabel: { fontSize: 10, color: colors.muted },
  trustValue: { fontSize: 10, fontWeight: '600', color: colors.ink, marginLeft: 4 },
  freshnessValue: { fontSize: 10, color: colors.muted, marginLeft: 4 },

  // Actions
  actionsSection: { marginTop: spacing.md },
  actionsLabel: { fontSize: 11, fontWeight: '800', color: colors.muted, marginBottom: spacing.xs, letterSpacing: 1 },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.forest,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: spacing.xs,
  },
  actionChipText: { color: colors.white, fontSize: 13, fontWeight: '600' },
  actionArrow: { color: colors.white, fontSize: 14 },

  // Sources
  sourcesSection: { marginTop: spacing.md },
  sourcesLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: spacing.xs,
    textTransform: 'uppercase',
  },
  sourceCard: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 12,
    marginBottom: spacing.xs,
    borderLeftWidth: 3,
    borderLeftColor: colors.forest,
    ...shadow,
  },
  sourceCardDemo: {
    backgroundColor: '#FFFDF0',
    borderLeftColor: colors.gold,
  },
  sourceCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  sourceTitle: { color: colors.ink, fontSize: 13, fontWeight: '700', flex: 1 },
  trustBadge: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  trustBadgeText: { color: colors.white, fontSize: 9, fontWeight: '800', textTransform: 'capitalize' },
  demoBadge: {
    backgroundColor: colors.gold,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  demoText: { color: colors.ink, fontSize: 9, fontWeight: '800' },
  sourcePublisher: { color: colors.muted, fontSize: 11, marginTop: 4 },
  sourceUpdated: { color: colors.muted, fontSize: 10, marginTop: 2 },
  freshness: { color: colors.muted, fontSize: 10, marginTop: 2 },
  demoDisclaimer: { color: '#9A7A00', fontSize: 11, marginTop: 6, fontStyle: 'italic' },
  communityWarning: { color: '#B45309', fontSize: 11, marginTop: 6 },

  speakBtn: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    backgroundColor: colors.sage,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  speakBtnText: { color: colors.forest, fontSize: 12, fontWeight: '700' },

  disclaimer: { marginTop: spacing.xl, alignItems: 'center' },
  disclaimerText: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  langDisclaimer: { color: colors.forest, fontSize: 11, marginTop: spacing.sm },
});
