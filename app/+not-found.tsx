/**
 * Custom not-found screen. Replaces expo-router's default "Unmatched Route"
 * page with a friendlier "Go home" CTA. Reached when a `router.push(...)` or
 * a deep link targets a path that doesn't exist in the file tree.
 */
import { Link, Stack } from 'expo-router';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, fontWeight, lavender, spacing } from '../src/theme';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Page not found' }} />
      <SafeAreaView style={styles.safe}>
        <View style={styles.body}>
          <Text style={styles.icon}>🧭</Text>
          <Text style={styles.title}>Page not found</Text>
          <Text style={styles.subtitle}>
            That route isn't part of Vaani. Head back home and try a different
            action.
          </Text>
          <Link href="/" asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go to home"
              style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.ctaText}>← Go to home</Text>
            </Pressable>
          </Link>
        </View>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  icon: { fontSize: 64, marginBottom: spacing.md },
  title: {
    color: colors.ink,
    fontSize: 24,
    fontWeight: fontWeight.bold,
    marginBottom: spacing.sm,
  },
  subtitle: {
    color: colors.muted,
    fontSize: fontSize.md,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing.xl,
    maxWidth: 320,
  },
  cta: {
    backgroundColor: lavender.accent,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    borderRadius: 999,
  },
  ctaText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: fontWeight.bold,
  },
});
