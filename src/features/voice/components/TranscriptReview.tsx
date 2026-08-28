/**
 * TranscriptReview — shown after STT completes.
 *
 * Displays the recognized text and asks the user to confirm or retry.
 * This transparency step helps users catch recognition errors before
 * they are sent to the AI.
 */

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, shadow, spacing } from '../../../theme';

interface Props {
  transcript: string;
  language: string;
  confidence: number;
  onSend: () => void;
  onRetry: () => void;
  onCancel: () => void;
}

export function TranscriptReview({
  transcript,
  language,
  confidence,
  onSend,
  onRetry,
  onCancel,
}: Props) {
  const showConfidence = confidence > 0 && confidence < 0.8;

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.label}>You said:</Text>
        <Text style={styles.transcript}>&ldquo;{transcript}&rdquo;</Text>

        {showConfidence && (
          <Text style={styles.lowConfidence}>
            Recognition confidence is low — check if this looks right.
          </Text>
        )}

        <View style={styles.meta}>
          <Text style={styles.metaText}>
            Language: {language.toUpperCase()}
          </Text>
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send this message to Vaani"
            style={[styles.btn, styles.primary]}
            onPress={onSend}
          >
            <Text style={styles.primaryText}>Send</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try recording again"
            style={[styles.btn, styles.secondary]}
            onPress={onRetry}
          >
            <Text style={styles.secondaryText}>Try again</Text>
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          style={styles.cancelRow}
          onPress={onCancel}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: spacing.md,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 22,
    padding: spacing.lg,
    borderLeftWidth: 4,
    borderLeftColor: colors.forest,
    ...shadow,
  },
  label: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
  },
  transcript: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '600',
    lineHeight: 26,
    marginBottom: spacing.sm,
  },
  lowConfidence: {
    color: colors.gold,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: spacing.sm,
  },
  meta: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: spacing.sm,
    marginBottom: spacing.md,
  },
  metaText: {
    color: colors.muted,
    fontSize: 11,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  btn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    backgroundColor: colors.forest,
  },
  primaryText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  secondary: {
    backgroundColor: colors.sage,
  },
  secondaryText: {
    color: colors.forest,
    fontSize: 15,
    fontWeight: '600',
  },
  cancelRow: {
    alignItems: 'center',
    paddingTop: spacing.md,
  },
  cancelText: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '600',
  },
});
