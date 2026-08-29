/**
 * History screen — Phase 24.
 *
 * Surfaces the persisted conversation history from conversationStore.
 * Each card is grouped by recency (Today / Yesterday / This week /
 * Older). Tapping a card opens the existing chat screen.
 *
 * If there are no persisted conversations, an EmptyState explains
 * that Vaani remembers once a conversation starts.
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenHeader, EmptyState } from '../src/components/ui';
import { getMessages, subscribe, clearConversation } from '../src/features/conversation/conversationStore';
import type { ConversationMessage } from '../src/types';
import {
  colors,
  fontSize,
  fontWeight,
  lavender,
  lineHeight,
  radii,
  shadowSubtle,
  spacing,
} from '../src/theme';

function formatRelative(ts: number): string {
  const now = Date.now();
  const diff = now - ts;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(ts).toLocaleDateString();
}

export default function History() {
  const router = useRouter();
  const [messages, setMessages] = useState<ConversationMessage[]>(() => getMessages());
  const [query, setQuery] = useState('');

  useEffect(() => {
    const unsub = subscribe((m) => setMessages(m));
    return unsub;
  }, []);

  // Build conversation "threads" — every consecutive block starting
  // with a user message is one conversation. We use the messages
  // themselves; a more elaborate thread abstraction isn't needed
  // for the current single-session store.
  const threads = React.useMemo(() => {
    const result: ConversationMessage[][] = [];
    let current: ConversationMessage[] = [];
    for (const m of messages) {
      if (m.author === 'user' && current.length > 0) {
        result.push(current);
        current = [];
      }
      current.push(m);
    }
    if (current.length > 0) result.push(current);
    return result.reverse();
  }, [messages]);

  const filteredThreads = React.useMemo(() => {
    if (!query.trim()) return threads;
    const q = query.toLowerCase();
    return threads.filter((t) =>
      t.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [threads, query]);

  const groups = React.useMemo(() => {
    // Group by the user-message timestamp of each thread
    const bucket: Record<string, ConversationMessage[][]> = {};
    for (const t of filteredThreads) {
      const userMsg = t.find((m) => m.author === 'user') ?? t[0];
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
      const startOfWeek = startOfToday - 7 * 24 * 60 * 60 * 1000;
      let label: string;
      if (userMsg.timestamp >= startOfToday) label = 'Today';
      else if (userMsg.timestamp >= startOfYesterday) label = 'Yesterday';
      else if (userMsg.timestamp >= startOfWeek) label = 'This week';
      else label = 'Older';
      (bucket[label] ||= []).push(t);
    }
    return bucket;
  }, [filteredThreads]);

  const orderedLabels: string[] = ['Today', 'Yesterday', 'This week', 'Older'];

  const handleContinue = useCallback(() => {
    router.push('/chat');
  }, [router]);

  const handleClear = useCallback(() => {
    void clearConversation();
  }, []);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ScreenHeader title="History" subtitle="Pick up where you left off with Vaani." />

        {/* Search */}
        <View style={styles.searchRow}>
          <View style={styles.searchInputWrap}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search conversations"
              placeholderTextColor={colors.muted}
              value={query}
              onChangeText={setQuery}
              accessibilityLabel="Search conversations"
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter"
            onPress={() => { /* future: category filter */ }}
            style={({ pressed }) => [styles.filterBtn, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.filterBtnText}>Filter</Text>
          </Pressable>
        </View>

        {filteredThreads.length === 0 ? (
          <EmptyState
            icon="◌"
            title="No conversations yet"
            body="Once you talk with Vaani, your past sessions will show up here so you can pick up where you left off."
            actionLabel="Start a conversation"
            onAction={handleContinue}
          />
        ) : (
          orderedLabels.map((label) => {
            const group = groups[label];
            if (!group || group.length === 0) return null;
            return (
              <View key={label} style={styles.group}>
                <Text style={styles.groupTitle}>{label}</Text>
                {group.map((thread, idx) => {
                  const userMsg = thread.find((m) => m.author === 'user') ?? thread[0];
                  const vaaniMsg = [...thread].reverse().find((m) => m.author === 'vaani');
                  const lastTs = thread[thread.length - 1]?.timestamp ?? Date.now();
                  return (
                    <Pressable
                      key={`${label}-${idx}`}
                      accessibilityRole="button"
                      accessibilityLabel={`${userMsg.text}. ${formatRelative(lastTs)}`}
                      onPress={handleContinue}
                      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
                    >
                      <View style={styles.cardRow}>
                        <View style={styles.cardIcon}>
                          <Text style={styles.cardIconText}>🎙</Text>
                        </View>
                        <View style={styles.cardBody}>
                          <Text style={styles.cardTitle} numberOfLines={1}>
                            {userMsg.text}
                          </Text>
                          {vaaniMsg ? (
                            <Text style={styles.cardSub} numberOfLines={1}>
                              {vaaniMsg.text}
                            </Text>
                          ) : null}
                          <Text style={styles.cardMeta}>
                            {thread.length > 1 ? 'Voice & text' : 'Voice conversation'} · {formatRelative(lastTs)}
                          </Text>
                        </View>
                        <Text style={styles.cardChevron}>›</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            );
          })
        )}

        {filteredThreads.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear all history"
            onPress={handleClear}
            style={({ pressed }) => [styles.clearBtn, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.clearBtnText}>Clear conversation history</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },

  // Search
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadowSubtle,
  },
  searchIcon: { fontSize: 14, marginRight: 6 },
  searchInput: {
    flex: 1,
    fontSize: fontSize.md,
    color: colors.ink,
    paddingVertical: 10,
  },
  filterBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  filterBtnText: {
    color: lavender.accent,
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
  },

  // Group
  group: { marginTop: spacing.md },
  groupTitle: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: fontWeight.extrabold,
    letterSpacing: 1.2,
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
  },

  // Card
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadowSubtle,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cardIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: lavender.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardIconText: { fontSize: 18 },
  cardBody: { flex: 1 },
  cardTitle: {
    color: colors.ink,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.semibold,
  },
  cardSub: {
    color: colors.muted,
    fontSize: fontSize.sm,
    marginTop: 2,
  },
  cardMeta: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 4,
  },
  cardChevron: {
    color: colors.muted,
    fontSize: 24,
    fontWeight: fontWeight.regular,
  },

  // Clear
  clearBtn: {
    alignSelf: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
  },
  clearBtnText: {
    color: colors.error,
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
  },
});
