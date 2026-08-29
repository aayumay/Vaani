import React from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, shadow, spacing } from '../theme';

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  if (onAction && action) {
    return (
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <TouchableOpacity onPress={onAction}>
          <Text style={styles.sectionAction}>{action}</Text>
        </TouchableOpacity>
      </View>
    );
  }
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action && <Text style={styles.sectionAction}>{action}</Text>}
    </View>
  );
}

export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'success' | 'warning' | 'info' }) {
  const toneStyles = {
    success: styles.success,
    warning: styles.warning,
    info: styles.info,
    neutral: styles.neutral,
  };
  const toneTextColors = {
    success: '#065F46',
    warning: '#92400E',
    info: '#1E40AF',
    neutral: colors.forest,
  };
  return (
    <View style={[styles.badge, toneStyles[tone] || styles.neutral]}>
      <Text style={[styles.badgeText, { color: toneTextColors[tone] || toneTextColors.neutral }]}>{label}</Text>
    </View>
  );
}
export function VaaniButton({ label, onPress, secondary = false, disabled = false }: { label: string; onPress?: () => void; secondary?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={disabled ? undefined : onPress} disabled={disabled} style={[styles.button, secondary && styles.secondaryButton, disabled && styles.disabledButton]}><Text style={[styles.buttonText, secondary && styles.secondaryText, disabled && styles.disabledText]}>{label}</Text><Text style={[styles.buttonArrow, secondary && styles.secondaryText, disabled && styles.disabledText]}>›</Text></Pressable>;
}
export const styles = StyleSheet.create({
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md }, sectionTitle: { color: colors.ink, fontSize: 19, fontWeight: '700' }, sectionAction: { color: colors.forest, fontSize: 14, fontWeight: '600' },
  badge: { alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 }, neutral: { backgroundColor: colors.sage }, success: { backgroundColor: '#D9EFE0' }, warning: { backgroundColor: '#F6E8C9' }, info: { backgroundColor: '#DBEAFE' }, badgeText: { color: colors.forest, fontSize: 12, fontWeight: '700' },
  button: { minHeight: 48, borderRadius: 16, backgroundColor: colors.forest, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, secondaryButton: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line }, buttonText: { color: colors.white, fontSize: 14, fontWeight: '700' }, secondaryText: { color: colors.forest }, buttonArrow: { color: colors.white, fontSize: 24, lineHeight: 24 }, disabledButton: { backgroundColor: colors.muted }, disabledText: { color: colors.paper },
  card: { backgroundColor: colors.white, borderRadius: 22, padding: spacing.md, ...shadow },
});