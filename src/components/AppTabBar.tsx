import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, lavender, shadowAccent } from '../theme';

/**
 * Custom bottom tab bar with a center-floating microphone FAB.
 *
 * Mirrors the AI Voice Companion concept:
 *
 *   Home     Chat      🎙      History    Profile
 *
 * The mic button is rendered as an elevated circle that visually
 * sits above the tab bar. Tapping it routes to /voice.
 *
 * The component is registered with `Tabs.tabBar` in app/_layout.tsx
 * so the rest of the app continues to use Expo Router's typed
 * `router.push('/...')` API.
 */

type TabKey = '/(tabs)' | '/chat' | '/history' | '/profile';

const TABS: Array<{ key: TabKey; label: string; icon: string; match: (p: string) => boolean }> = [
  { key: '/(tabs)', label: 'Home', icon: '⌂', match: (p) => p === '/' || p.startsWith('/(tabs)') || p === '/index' },
  { key: '/chat', label: 'Chat', icon: '◌', match: (p) => p.startsWith('/chat') },
  { key: '/history', label: 'History', icon: '☰', match: (p) => p.startsWith('/history') },
  { key: '/profile', label: 'Profile', icon: '◡', match: (p) => p.startsWith('/profile') },
];

export function AppTabBar() {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.wrap}>
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        {TABS.slice(0, 2).map((t) => (
          <TabButton
            key={t.key}
            label={t.label}
            icon={t.icon}
            active={t.match(pathname)}
            onPress={() => router.push(t.key as any)}
          />
        ))}

        {/* Spacer for the floating mic button */}
        <View style={styles.micSlot} />

        {TABS.slice(2).map((t) => (
          <TabButton
            key={t.key}
            label={t.label}
            icon={t.icon}
            active={t.match(pathname)}
            onPress={() => router.push(t.key as any)}
          />
        ))}
      </View>

      {/* Floating microphone button — visually elevated above the bar */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Start voice conversation"
        onPress={() => router.push('/voice' as any)}
        style={({ pressed }) => [styles.mic, pressed && styles.micPressed]}
      >
        <Text style={styles.micIcon}>🎙</Text>
      </Pressable>
    </View>
  );
}

function TabButton({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
    >
      <Text style={[styles.tabIcon, active && styles.tabIconActive]}>{icon}</Text>
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: 'transparent',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 10,
    paddingHorizontal: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    minHeight: 48,
  },
  tabPressed: { opacity: 0.7 },
  tabIcon: {
    fontSize: 22,
    color: colors.muted,
    lineHeight: 26,
  },
  tabIconActive: { color: lavender.accent },
  tabLabel: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: '600',
    marginTop: 2,
  },
  tabLabelActive: { color: lavender.accent },
  micSlot: {
    width: 76,
  },
  mic: {
    position: 'absolute',
    alignSelf: 'center',
    top: -28,
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: lavender.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadowAccent,
  },
  micPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.97 }],
  },
  micIcon: {
    fontSize: 28,
    color: colors.white,
  },
});
