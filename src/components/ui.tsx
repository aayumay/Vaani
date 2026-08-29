import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  colors,
  fontSize,
  fontWeight,
  letterSpacing,
  lineHeight,
  radii,
  semantic,
  shadow,
  shadowSubtle,
  spacing,
} from '../theme';

/**
 * Section header used between content blocks (e.g. "Recent with Vaani").
 * Kept from previous phases; lightly refined typography for consistency.
 */
export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  if (onAction && action) {
    return (
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <TouchableOpacity onPress={onAction} hitSlop={8}>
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

/**
 * Standard top-of-screen header pattern.
 * Was previously inlined on every screen as eyebrow / title / subtitle.
 * Pulling it into a shared component gives the same visual identity on
 * every tab and saves a lot of repeated StyleSheet code.
 */
export function ScreenHeader({
  eyebrow,
  title,
  subtitle,
  right,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.screenHeader}>
      <View style={styles.screenHeaderText}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.screenTitle} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.screenSubtitle}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.screenHeaderRight}>{right}</View> : null}
    </View>
  );
}

/**
 * Pill-shaped status indicator. Previously a single shared component
 * with four tones; we now use semantic colors so all "success" pills
 * match the rest of the app.
 */
export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'info' | 'danger';
}) {
  const toneBg: Record<string, string> = {
    success: semantic.successSoft,
    warning: semantic.warningSoft,
    info: semantic.infoSoft,
    danger: semantic.dangerSoft,
    neutral: colors.sage,
  };
  const toneText: Record<string, string> = {
    success: semantic.success,
    warning: '#9A3412',
    info: semantic.info,
    danger: semantic.danger,
    neutral: colors.forest,
  };
  return (
    <View style={[styles.badge, { backgroundColor: toneBg[tone] ?? colors.sage }]}>
      <Text style={[styles.badgeText, { color: toneText[tone] ?? colors.forest }]}>
        {label}
      </Text>
    </View>
  );
}

/**
 * Primary action button used across the app.
 * Now has a `variant` (primary/secondary/ghost) and a `size` so we
 * stop reinventing button styles per screen.
 */
export function VaaniButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
}) {
  const sizeStyle =
    size === 'sm'
      ? styles.buttonSm
      : size === 'lg'
        ? styles.buttonLg
        : styles.buttonMd;
  const variantStyle =
    variant === 'secondary'
      ? styles.secondaryButton
      : variant === 'ghost'
        ? styles.ghostButton
        : styles.primaryButton;
  const textVariantStyle =
    variant === 'secondary'
      ? styles.secondaryText
      : variant === 'ghost'
        ? styles.ghostText
        : styles.primaryText;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        sizeStyle,
        variantStyle,
        disabled && styles.disabledButton,
        pressed && styles.buttonPressed,
      ]}
    >
      <Text style={[styles.buttonText, textVariantStyle, disabled && styles.disabledText]}>
        {label}
      </Text>
      <Text style={[styles.buttonArrow, textVariantStyle, disabled && styles.disabledText]}>
        ›
      </Text>
    </Pressable>
  );
}

/**
 * Shared empty-state block. Was previously inlined as ad-hoc
 * `emptyState` styles on different screens.
 */
export function EmptyState({
  title,
  body,
  actionLabel,
  onAction,
  icon,
}: {
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: string;
}) {
  return (
    <View style={styles.emptyState}>
      {icon ? <Text style={styles.emptyIcon}>{icon}</Text> : null}
      <Text style={styles.emptyTitle}>{title}</Text>
      {body ? <Text style={styles.emptyBody}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <View style={styles.emptyAction}>
          <VaaniButton label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Shared loading block. Replaces the ad-hoc `loadingContainer` row
 * that was inlined on Discover and elsewhere.
 */
export function Loading({ label }: { label?: string }) {
  return (
    <View style={styles.loadingContainer} accessibilityLiveRegion="polite">
      <ActivityIndicator size="small" color={colors.forest} />
      {label ? <Text style={styles.loadingText}>{label}</Text> : null}
    </View>
  );
}

/**
 * Data-state pill (LIVE / DEMO / CACHED). Was duplicated in the
 * Home and Discover screens. Kept its visual identity.
 */
export function DataStatePill({
  state,
  note,
}: {
  state: 'live' | 'demo' | 'cached';
  note?: string;
}) {
  const info = (() => {
    switch (state) {
      case 'live':
        return { color: semantic.online, label: 'LIVE', bg: semantic.onlineSoft };
      case 'demo':
        return { color: colors.gold, label: 'DEMO', bg: '#FEF9E7' };
      case 'cached':
        return { color: colors.muted, label: 'CACHED', bg: '#F5F5F5' };
    }
  })();
  return (
    <View
      style={[styles.dataState, { backgroundColor: info.bg }]}
      accessibilityLabel={`Data state: ${info.label}`}
    >
      <View style={[styles.dataStateDot, { backgroundColor: info.color }]} />
      <Text style={[styles.dataStateText, { color: info.color }]}>{info.label}</Text>
      {note ? <Text style={styles.dataStateNote}>· {note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Section header
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    color: colors.ink,
    fontSize: fontSize.h3,
    fontWeight: fontWeight.bold,
    letterSpacing: letterSpacing.tight,
  },
  sectionAction: {
    color: colors.forest,
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
  },

  // Screen header
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  screenHeaderText: { flex: 1, paddingRight: spacing.md },
  screenHeaderRight: { alignItems: 'flex-end' },
  eyebrow: {
    color: colors.forest,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.extrabold,
    letterSpacing: letterSpacing.eyebrowStrong,
  },
  screenTitle: {
    color: colors.ink,
    fontSize: fontSize.h1,
    fontWeight: fontWeight.bold,
    marginTop: spacing.xs,
    lineHeight: lineHeight.h1,
  },
  screenSubtitle: {
    color: colors.muted,
    fontSize: fontSize.md,
    marginTop: spacing.xs,
    lineHeight: lineHeight.md,
  },

  // Data state pill
  dataState: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.pill,
    alignSelf: 'flex-start',
  },
  dataStateDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  dataStateText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.extrabold,
    letterSpacing: letterSpacing.wide,
  },
  dataStateNote: { fontSize: fontSize.xs, color: colors.muted, marginLeft: 4 },

  // Status badge
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
    letterSpacing: letterSpacing.tight,
  },

  // Button
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radii.md,
  },
  buttonSm: { minHeight: 40, paddingHorizontal: spacing.md },
  buttonMd: { minHeight: 48, paddingHorizontal: spacing.md },
  buttonLg: { minHeight: 56, paddingHorizontal: spacing.lg },
  primaryButton: { backgroundColor: colors.forest },
  secondaryButton: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  ghostButton: { backgroundColor: 'transparent' },
  primaryText: { color: colors.white },
  secondaryText: { color: colors.forest },
  ghostText: { color: colors.forest },
  buttonText: { fontSize: fontSize.md, fontWeight: fontWeight.bold },
  buttonArrow: { fontSize: 22, lineHeight: 22, marginLeft: spacing.sm },
  buttonPressed: { opacity: 0.85 },
  disabledButton: { backgroundColor: colors.muted, borderColor: 'transparent' },
  disabledText: { color: colors.paper },

  // Card
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadow,
  },
  cardSubtle: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadowSubtle,
  },

  // Empty state
  emptyState: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  emptyIcon: {
    fontSize: 28,
    color: colors.forest,
    marginBottom: spacing.sm,
  },
  emptyTitle: {
    fontSize: fontSize.h3,
    fontWeight: fontWeight.bold,
    color: colors.ink,
    textAlign: 'center',
  },
  emptyBody: {
    fontSize: fontSize.md,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.xs,
    lineHeight: lineHeight.md,
  },
  emptyAction: { width: '100%', marginTop: spacing.lg },

  // Loading
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  loadingText: { color: colors.muted, fontSize: fontSize.md },
});
