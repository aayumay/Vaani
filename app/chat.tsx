import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, shadow, spacing } from '../src/theme';
import {
  clearConversation,
  getMessages,
  subscribe,
} from '../src/features/conversation/conversationStore';
import { createTextToSpeechService } from '../src/services/voice/textToSpeech/TextToSpeechService';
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
          onPress: () => void clearConversation(),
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
  return (
    <View style={styles.userRow}>
      <View style={styles.userBubble}>
        <Text style={styles.userText}>{message.text}</Text>
        {message.confidence !== undefined && message.confidence < 0.8 && (
          <Text style={styles.lowConfidence}>Low confidence</Text>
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

  return (
    <View style={styles.vaaniRow}>
      <View style={styles.vaaniHeader}>
        <Text style={styles.vaaniLabel}>VAANI</Text>
        {message.isGrounded && (
          <View style={styles.groundedBadge}>
            <Text style={styles.groundedText}>● Sourced</Text>
          </View>
        )}
      </View>

      <Text style={styles.vaaniText}>{message.text}</Text>

      {message.intent && (
        <Text style={styles.intentTag}>{message.intent.replace(/_/g, ' ')}</Text>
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

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hear this response again"
        onPress={() => onSpeak(message)}
        style={styles.speakBtn}
      >
        <Text style={styles.speakBtnText}>◉  Hear again</Text>
      </Pressable>
    </View>
  );
}

// ─── Source card ──────────────────────────────────────────────────────────────

function SourceCardView({ source }: { source: SourceCard }) {
  return (
    <View style={[styles.sourceCard, source.isDemo && styles.sourceCardDemo]}>
      <View style={styles.sourceCardHeader}>
        <Text style={styles.sourceTitle}>{source.title}</Text>
        {source.isDemo && (
          <View style={styles.demoBadge}>
            <Text style={styles.demoText}>DEMO</Text>
          </View>
        )}
      </View>
      <Text style={styles.sourcePublisher}>{source.publisher}</Text>
      {source.lastUpdated && (
        <Text style={styles.sourceUpdated}>Updated {source.lastUpdated}</Text>
      )}
      {source.isDemo && (
        <Text style={styles.demoDisclaimer}>
          This is example data. Verify on official portals.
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

        <View style={styles.userRow}>
          <View style={styles.userBubble}>
            <Text style={styles.userText}>Mare scholarship joiye.</Text>
          </View>
        </View>

        <View style={styles.vaaniRow}>
          <Text style={styles.vaaniLabel}>VAANI</Text>
          <Text style={styles.vaaniText}>
            Based on your student profile in Gujarat, I found a demo scholarship that may match.
          </Text>
          <View style={[styles.sourceCard, styles.sourceCardDemo]}>
            <View style={styles.sourceCardHeader}>
              <Text style={styles.sourceTitle}>Demo Student Scholarship</Text>
              <View style={styles.demoBadge}>
                <Text style={styles.demoText}>DEMO</Text>
              </View>
            </View>
            <Text style={styles.demoDisclaimer}>This is example data.</Text>
          </View>
        </View>

        <Text style={styles.disclaimer}>
          Tap the microphone on the Home screen to start a real conversation.
        </Text>
      </View>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: { padding: spacing.lg, paddingBottom: 0 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  eyebrow: { color: colors.coral, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '700', marginTop: 7, marginBottom: spacing.md },
  clearBtn: {
    backgroundColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginBottom: spacing.md,
  },
  clearBtnText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  list: { padding: spacing.lg, paddingBottom: spacing.xxl },
  emptyContent: { padding: spacing.lg },

  userRow: { alignItems: 'flex-end', marginBottom: spacing.md },
  userBubble: {
    backgroundColor: colors.forest,
    borderRadius: 20,
    borderBottomRightRadius: 5,
    padding: 16,
    maxWidth: '82%',
  },
  userText: { color: colors.white, fontSize: 15 },
  lowConfidence: { color: '#FFCB9A', fontSize: 11, marginTop: 4 },

  vaaniRow: { maxWidth: '94%', marginBottom: spacing.lg },
  vaaniHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  vaaniLabel: { color: colors.forest, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  groundedBadge: {
    backgroundColor: colors.sage,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  groundedText: { color: colors.forest, fontSize: 10, fontWeight: '700' },
  vaaniText: { color: colors.ink, fontSize: 16, lineHeight: 24 },
  intentTag: { color: colors.muted, fontSize: 11, marginTop: 6, fontStyle: 'italic' },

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
    borderLeftColor: colors.gold,
    backgroundColor: '#FFFDF0',
  },
  sourceCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  sourceTitle: { color: colors.ink, fontSize: 13, fontWeight: '700', flex: 1 },
  sourcePublisher: { color: colors.muted, fontSize: 11, marginTop: 2 },
  sourceUpdated: { color: colors.muted, fontSize: 10, marginTop: 2 },
  demoBadge: {
    backgroundColor: colors.gold,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  demoText: { color: colors.ink, fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  demoDisclaimer: { color: '#9A7A00', fontSize: 11, marginTop: 6, fontStyle: 'italic' },

  speakBtn: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    backgroundColor: colors.sage,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  speakBtnText: { color: colors.forest, fontSize: 12, fontWeight: '700' },

  disclaimer: { color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: spacing.xl },
});