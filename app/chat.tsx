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
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ScrollView,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { colors, fontSize, fontWeight, lavender, lineHeight, shadow, spacing } from '../src/theme';
import {
  addMessage,
  clearConversation,
  getMessages,
  getSession,
  subscribe,
} from '../src/features/conversation/conversationStore';
import { createTextToSpeechService } from '../src/services/voice/textToSpeech/TextToSpeechService';
import { languageService } from '../src/services/language/LanguageService';
import { demoJourneyService } from '../src/services/demo/DemoJourneyService';
import { conversationService } from '../src/services/api/conversationService';
import { userContextService } from '../src/services/context/UserContextService';
import type { AIRequest, ConversationMessage, LanguageCode, SourceCard } from '../src/types';

const tts = createTextToSpeechService();

// Output languages surfaced in the chat header. The backend will respond in
// the chosen language; TTS will speak the reply in the matching voice.
const OUTPUT_LANGUAGES: Array<{ code: LanguageCode; label: string; native: string }> = [
  { code: 'hi', label: 'Hindi',    native: 'हिंदी' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'en', label: 'English',  native: 'English' },
];

export default function Chat() {
  const [messages, setMessages] = useState<ConversationMessage[]>(() => getMessages());
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [outputLanguage, setOutputLanguage] = useState<LanguageCode>(
    (userContextService.getUserContext().preference?.preferredLanguage as LanguageCode) || 'hi'
  );
  const listRef = useRef<FlatList<ConversationMessage>>(null);
  const inputRef = useRef<TextInput>(null);
  const params = useLocalSearchParams<{ seed?: string }>();

  useEffect(() => {
    const unsub = subscribe((msgs) => {
      setMessages(msgs);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    });
    return unsub;
  }, []);

  // When opened from the home "Translate in real time" card, the URL has a
  // `seed` query param. The effect below (after runSend is defined) auto-sends
  // it once. We track that we've consumed the seed with a ref so re-renders
  // don't re-send it.
  const seededRef = useRef(false);

  const handleSpeak = useCallback((msg: ConversationMessage) => {
    void tts.speak(msg.text, msg.language);
  }, []);

  // Auto-speak the most recent Vaani reply (one-shot per message id).
  // TTS voices in the user's language so the demo lands with audio output.
  // Tracked via state so "Clear" can reset it and re-speak the next message.
  const [spokenRef, setSpokenRef] = useState<Set<string>>(new Set());
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last || last.author !== 'vaani') return;
    if (spokenRef.has(last.id)) return;
    const next = new Set(spokenRef);
    next.add(last.id);
    setSpokenRef(next);
    void tts.speak(last.text, last.language);
  }, [messages, spokenRef]);

  const handleClear = useCallback(async () => {
    // On web Alert.alert is unreliable — clear directly. On native, confirm
    // first to avoid accidental data loss.
    const isWeb = typeof window !== 'undefined';
    const confirmed = isWeb
      ? true
      : await new Promise<boolean>((resolve) => {
          Alert.alert(
            'Clear conversation?',
            'This will remove all messages from this conversation.',
            [
              { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
              { text: 'Clear', style: 'destructive', onPress: () => resolve(true) },
            ]
          );
        });
    if (!confirmed) return;
    await clearConversation();
    demoJourneyService.reset();
    setMessages(getMessages());
    setSpokenRef(new Set());
  }, []);

  const runSend = useCallback(async (text: string) => {
    // User gesture — unlock browser TTS so Vaani's auto-spoken reply is heard.
    tts.markUserGesture();
    setDraft('');
    Keyboard.dismiss();
    addMessage({ text, author: 'user', kind: 'text' });
    setMessages(getMessages());
    setSending(true);
    try {
      const ctx = userContextService.getUserContext();
      // Use the user's selected output language if set, otherwise fall back
      // to their profile preference. This drives both the backend response
      // language and TTS voice.
      const lang: LanguageCode = outputLanguage
        || (ctx.preference?.preferredLanguage as LanguageCode)
        || 'hi';
      const req: AIRequest = {
        message: text,
        language: lang,
        context: ctx.location?.state ? { location: ctx.location.state } : undefined,
        userId: ctx.userId,
        conversationId: getSession().id,
        // Pass recent history so the server can reason about follow-ups like
        // "ab kya karna hai?" instead of starting from scratch.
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
      setMessages(getMessages());
    } catch (err) {
      // Surface the real error to the console so we can debug. Judges who
      // see "Sorry, I had trouble responding" deserve a real reason.
      // eslint-disable-next-line no-console
      console.error('[Vaani] Conversation error:', err);
      addMessage({
        text: `Sorry, I had trouble responding (${err instanceof Error ? err.message : 'unknown error'}). Please try again.`,
        author: 'vaani',
        kind: 'text',
        language: 'en',
      });
      setMessages(getMessages());
    } finally {
      setSending(false);
    }
  }, [outputLanguage]);

  const handleSend = useCallback(async () => {
    const text = draft.trim();
    if (!text || sending) return;
    await runSend(text);
  }, [draft, sending, runSend]);

  // Auto-send when arrived via a "seed" param (one-shot).
  useEffect(() => {
    if (!params.seed || seededRef.current) return;
    const seed = params.seed;
    seededRef.current = true;
    void runSend(seed);
  }, [params.seed, runSend]);

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.eyebrow}>TRANSLATE BY TEXT</Text>
            <Text style={styles.title}>Type · Translate</Text>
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

        {/* Output language selector — drives both backend response and TTS */}
        <View style={styles.langPickerRow}>
          <Text style={styles.langPickerLabel}>Reply in</Text>
          {OUTPUT_LANGUAGES.map((opt) => {
            const active = outputLanguage === opt.code;
            return (
              <Pressable
                key={opt.code}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Reply in ${opt.label}`}
                onPress={() => setOutputLanguage(opt.code)}
                style={({ pressed }) => [
                  styles.langPill,
                  active && styles.langPillActive,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={[styles.langPillText, active && styles.langPillTextActive]}>
                  {opt.native}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.list,
          messages.length === 0 && styles.listEmpty,
        ]}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        ListEmptyComponent={<EmptyChat onPrompt={(p) => { setDraft(p); setTimeout(() => inputRef.current?.focus(), 50); }} />}
        renderItem={({ item }) =>
          item.author === 'user' ? (
            <UserBubble message={item} />
          ) : (
            <VaaniBubble message={item} onSpeak={handleSpeak} />
          )
        }
      />

      {/* Composer */}
      <View style={styles.composer}>
        <TextInput
          ref={inputRef}
          style={styles.composerInput}
          placeholder="Type your message…"
          placeholderTextColor={colors.muted}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={handleSend}
          returnKeyType="send"
          editable={!sending}
          accessibilityLabel="Type a message to Vaani"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send message"
          accessibilityState={{ disabled: !draft.trim() || sending }}
          onPress={handleSend}
          disabled={!draft.trim() || sending}
          style={[styles.sendBtn, (!draft.trim() || sending) && styles.sendBtnDisabled]}
        >
          {sending
            ? <ActivityIndicator size="small" color={colors.white} />
            : <Text style={styles.sendBtnText}>↑</Text>}
        </Pressable>
      </View>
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
        {message.validation?.wasRewritten && (
          <View style={styles.refinedBadge}>
            <Text style={styles.refinedText}>✓ Refined</Text>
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

/**
 * Empty chat placeholder shown inside the chat screen when there are
 * no messages yet. Provides a few starter prompts the user can tap.
 */
function EmptyChat({ onPrompt }: { onPrompt: (prompt: string) => void }) {
  return (
    <View style={styles.emptyChat}>
      <Text style={styles.emptyChatTitle}>Translate by text</Text>
      <Text style={styles.emptyChatSub}>
        Type a sentence, then ask Vaani to convert it — or use the mic for voice.
      </Text>
      <View style={styles.emptyPrompts}>
        {[
          'mujhe station jaana hai',
          'mujhe kal bank jaana hai',
          'najdiki hospital kahan hai',
          'where is the nearest hospital',
        ].map((p) => (
          <Pressable
            key={p}
            style={styles.emptyPrompt}
            onPress={() => onPrompt(p)}
            accessibilityRole="button"
            accessibilityLabel={`Send: ${p}`}
          >
            <Text style={styles.emptyPromptText}>{p}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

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
  eyebrow: { color: lavender.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '700', marginTop: 7 },
  langIndicator: { marginTop: spacing.xs },
  langText: { color: colors.forest, fontSize: 12, fontWeight: '600' },
  langPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: spacing.sm,
  },
  langPickerLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: fontWeight.extrabold,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginRight: 4,
  },
  langPill: {
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  langPillActive: {
    backgroundColor: lavender.accent,
    borderColor: lavender.accent,
  },
  langPillText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: fontWeight.semibold,
  },
  langPillTextActive: {
    color: colors.white,
    fontWeight: fontWeight.bold,
  },
  clearBtn: {
    backgroundColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginTop: spacing.xs,
  },
  clearBtnText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  list: { padding: spacing.lg, paddingBottom: spacing.xxl },
  listEmpty: { flexGrow: 1, justifyContent: 'center' },
  emptyContent: { padding: spacing.lg },

  // Empty chat (in-list)
  emptyChat: { padding: spacing.lg, alignItems: 'center' },
  emptyChatTitle: { fontSize: 20, fontWeight: '700', color: colors.ink, marginBottom: spacing.sm },
  emptyChatSub: { color: colors.muted, fontSize: 14, textAlign: 'center', marginBottom: spacing.lg },
  emptyPrompts: { width: '100%', gap: spacing.sm },
  emptyPrompt: { backgroundColor: colors.white, borderRadius: 14, paddingHorizontal: spacing.md, paddingVertical: 12, ...shadow },
  emptyPromptText: { color: colors.ink, fontSize: 14 },

  // User Bubble
  userRow: { alignItems: 'flex-end', marginBottom: spacing.md },
  userBubble: {
    backgroundColor: lavender.accent,
    borderRadius: 20,
    borderBottomRightRadius: 5,
    padding: 16,
    maxWidth: '82%',
  },
  userText: { color: colors.white, fontSize: fontSize.lg, lineHeight: lineHeight.lg },
  mixedIndicator: { color: '#FFB74D', fontSize: 11, marginTop: 4 },
  lowConfidence: { color: '#FFCB9A', fontSize: 11, marginTop: 4, fontStyle: 'italic' },

  // Vaani Bubble
  vaaniRow: { maxWidth: '94%', marginBottom: spacing.lg },
  vaaniHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  vaaniLabel: { color: lavender.accent, fontSize: 11, fontWeight: fontWeight.extrabold, letterSpacing: 1.2 },
  groundedBadge: {
    backgroundColor: lavender.soft,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  groundedText: { color: lavender.accent, fontSize: 10, fontWeight: fontWeight.bold },
  mixedBadge: {
    backgroundColor: '#FFF3E0',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  mixedText: { color: '#E65100', fontSize: 10, fontWeight: fontWeight.semibold },
  refinedBadge: {
    backgroundColor: '#E0F2F1',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  refinedText: { color: '#00695C', fontSize: 10, fontWeight: fontWeight.bold },
  vaaniText: { color: colors.ink, fontSize: fontSize.lg, lineHeight: lineHeight.lg },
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
    backgroundColor: lavender.accent,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: spacing.xs,
  },
  actionChipText: { color: colors.white, fontSize: 13, fontWeight: fontWeight.semibold },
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
    borderLeftColor: lavender.accent,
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
    backgroundColor: lavender.soft,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  speakBtnText: { color: lavender.accent, fontSize: 12, fontWeight: fontWeight.bold },

  // Composer
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  composerInput: {
    flex: 1,
    backgroundColor: colors.paper,
    borderRadius: 20,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: fontSize.lg,
    color: colors.ink,
    minHeight: 40,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: lavender.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: colors.muted, opacity: 0.6 },
  sendBtnText: { color: colors.white, fontSize: 20, fontWeight: fontWeight.extrabold, lineHeight: 22 },

  disclaimer: { marginTop: spacing.xl, alignItems: 'center' },
  disclaimerText: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  langDisclaimer: { color: colors.forest, fontSize: 11, marginTop: spacing.sm },
});
