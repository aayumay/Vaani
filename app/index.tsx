import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SectionHeader, StatusBadge, styles as ui } from '../src/components/ui';
import { applications, recentMessages, schemes, user } from '../src/data/mock';
import { getMessages } from '../src/features/conversation/conversationStore';
import { NetworkBanner } from '../src/features/voice/components/NetworkBanner';
import { VoicePanel } from '../src/features/voice/components/VoicePanel';
import { useVoice } from '../src/features/voice/hooks/useVoice';
import { colors, shadow, spacing } from '../src/theme';
import type { ConversationMessage } from '../src/types';

export default function Home() {
  const router = useRouter();
  const { networkStatus } = useVoice();

  // Live conversation messages (from store, updated after each voice exchange)
  const [liveMessages, setLiveMessages] = useState<ConversationMessage[]>(() => getMessages());

  function refreshMessages() {
    setLiveMessages(getMessages());
  }

  // Show either live messages or fallback to mock for first-run feel
  const displayMessages =
    liveMessages.length > 0 ? liveMessages.slice(-4) : recentMessages;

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
            <Text style={styles.eyebrow}>VAANI / {user.language.toUpperCase()}</Text>
            <Text style={styles.greeting}>Good morning, {user.name}</Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>A</Text>
          </View>
        </View>

        {/* ── Connection indicator ────────────────────────────────────────── */}
        <View style={styles.connection}>
          <View
            style={[
              styles.dot,
              networkStatus === 'offline' ? styles.dotOffline : styles.dotOnline,
            ]}
          />
          <Text style={styles.connectionText}>
            {networkStatus === 'online'
              ? 'Good connection'
              : networkStatus === 'offline'
              ? 'No connection'
              : 'Checking connection...'}
          </Text>
          <Text style={styles.location}>{user.location}</Text>
        </View>

        {/* ── Voice Panel ─────────────────────────────────────────────────── */}
        <VoicePanel onConversationUpdated={refreshMessages} />

        {/* ── Try saying ──────────────────────────────────────────────────── */}
        <SectionHeader title="Try saying" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.horizontal}
        >
          {[
            'Mere liye koi scholarship hai?',
            'Aa document check karo.',
            'Mara mate koi scholarship che?',
          ].map((item) => (
            <View style={styles.prompt} key={item}>
              <Text style={styles.promptText}>{item}</Text>
            </View>
          ))}
        </ScrollView>

        {/* ── Your next step ──────────────────────────────────────────────── */}
        <SectionHeader title="Your next step" action="View all" />
        <View style={[ui.card, styles.nextCard]}>
          <View style={styles.nextTop}>
            <StatusBadge label="Needs attention" tone="warning" />
            <Text style={styles.nextMeta}>2 min</Text>
          </View>
          <Text style={styles.nextTitle}>{applications[1]!.next}</Text>
          <Text style={styles.nextDetail}>
            Your document verification is waiting for a clearer scan.
          </Text>
          <Text style={styles.link}>Open Actions  ›</Text>
        </View>

        {/* ── Recent with Vaani ───────────────────────────────────────────── */}
        <SectionHeader title="Recent with Vaani" action="See history" />
        {displayMessages.map((message) => (
          <Pressable
            key={message.id}
            onPress={() => router.push('/chat')}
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

        {/* ── Picked for you ──────────────────────────────────────────────── */}
        <SectionHeader title="Picked for you" />
        <View style={[ui.card, styles.schemeCard]}>
          <View style={styles.schemeRow}>
            <Text style={styles.category}>{schemes[0]!.category}</Text>
            <Text style={styles.match}>{schemes[0]!.match}% match</Text>
          </View>
          <Text style={styles.schemeTitle}>{schemes[0]!.title}</Text>
          <Text style={styles.schemeDetail}>
            {schemes[0]!.deadline} · Missing {schemes[0]!.missing}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  eyebrow: { color: colors.forest, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  greeting: { color: colors.ink, fontSize: 27, fontWeight: '700', marginTop: 6 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.coral, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.white, fontSize: 17, fontWeight: '800' },
  connection: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  dot: { width: 7, height: 7, borderRadius: 4, marginRight: 7 },
  dotOnline: { backgroundColor: '#59A873' },
  dotOffline: { backgroundColor: colors.error },
  connectionText: { color: colors.muted, fontSize: 12 },
  location: { color: colors.muted, fontSize: 12, marginLeft: 'auto' },
  horizontal: { marginBottom: spacing.xl },
  prompt: { backgroundColor: colors.white, borderRadius: 18, padding: 14, marginRight: 10, maxWidth: 220, ...shadow },
  promptText: { color: colors.ink, fontSize: 13, lineHeight: 19 },
  nextCard: { marginBottom: spacing.xl },
  nextTop: { flexDirection: 'row', justifyContent: 'space-between' },
  nextMeta: { color: colors.muted, fontSize: 12 },
  nextTitle: { color: colors.ink, fontSize: 17, fontWeight: '700', marginTop: 12 },
  nextDetail: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  link: { color: colors.forest, fontWeight: '700', fontSize: 13, marginTop: 16 },
  message: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.line },
  userMessage: { opacity: 0.72 },
  messageMark: { color: colors.forest, fontSize: 12, fontWeight: '800', width: 35 },
  messageText: { color: colors.ink, fontSize: 14, flex: 1 },
  schemeCard: { marginTop: 0 },
  schemeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  category: { color: colors.coral, fontSize: 12, fontWeight: '700' },
  match: { color: colors.forest, fontSize: 12, fontWeight: '800' },
  schemeTitle: { color: colors.ink, fontSize: 18, fontWeight: '700', marginTop: 14 },
  schemeDetail: { color: colors.muted, fontSize: 13, marginTop: 7 },
});