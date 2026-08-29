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
  hitSlop,
  letterSpacing,
  lavender,
  lineHeight,
  radii,
  semantic,
  shadow,
  shadowAccent,
  shadowSubtle,
  spacing,
} from '../theme';

/**
 * Section header used between content blocks (e.g. "Conversation starters").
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
        <TouchableOpacity onPress={onAction} hitSlop={hitSlop}>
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
 * eyebrow / title / subtitle / optional right slot.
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
 * Pill-shaped status indicator.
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
 * Primary action button.
 * Now uses the lavender accent for `primary` and offers a `ghost`
 * variant. Sizes map to consistent heights (sm=40, md=48, lg=56).
 */
export function VaaniButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  icon,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  icon?: string;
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
      {icon ? <Text style={[styles.buttonIcon, textVariantStyle]}>{icon}</Text> : null}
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
 * Shared empty-state block.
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
 * Shared loading block.
 */
export function Loading({ label }: { label?: string }) {
  return (
    <View style={styles.loadingContainer} accessibilityLiveRegion="polite">
      <ActivityIndicator size="small" color={lavender.accent} />
      {label ? <Text style={styles.loadingText}>{label}</Text> : null}
    </View>
  );
}

/**
 * Data-state pill (LIVE / DEMO / CACHED).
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

// ─── Voice Companion concept components ──────────────────────────────────────

/**
 * Large hero card for the home screen. Soft lavender gradient,
 * large display text, and a primary CTA.
 */
export function HeroVoiceCard({
  ctaLabel = 'Start a Conversation',
  onPress,
}: {
  ctaLabel?: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.heroCard}>
      <View style={styles.heroOrb}>
        <View style={styles.heroOrbInner} />
      </View>
      <Text style={styles.heroEyebrow}>REAL-TIME TRANSLATION</Text>
      <Text style={styles.heroTitle}>Speak. Vaani{'\n'}translates.</Text>
      <Text style={styles.heroSubtitle}>
        Talk in your language.{'\n'}Vaani speaks theirs —{'\n'}back and forth.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={ctaLabel}
        onPress={onPress}
        style={({ pressed }) => [styles.heroCTA, pressed && styles.buttonPressed]}
      >
        <Text style={styles.heroCTAText}>{ctaLabel}</Text>
        <Text style={styles.heroCTAIcon}>→</Text>
      </Pressable>
    </View>
  );
}

/**
 * Single conversation starter card.
 * Rounded white surface, small colored icon container, title +
 * supporting text, and a chevron affordance.
 */
export function ConversationStarter({
  icon,
  iconColor = lavender.accent,
  iconBg = lavender.soft,
  title,
  subtitle,
  onPress,
}: {
  icon: string;
  iconColor?: string;
  iconBg?: string;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [styles.starter, pressed && styles.starterPressed]}
    >
      <View style={[styles.starterIcon, { backgroundColor: iconBg }]}>
        <Text style={[styles.starterIconText, { color: iconColor }]}>{icon}</Text>
      </View>
      <View style={styles.starterBody}>
        <Text style={styles.starterTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.starterSubtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Text style={styles.starterChevron}>›</Text>
    </Pressable>
  );
}

/**
 * Small motivational card. Subtle and visually calm.
 */
export function TodayNote({ quote, author }: { quote: string; author?: string }) {
  return (
    <View style={styles.noteCard}>
      <View style={styles.noteHeader}>
        <Text style={styles.noteEyebrow}>TODAY'S NOTE</Text>
        <Text style={styles.noteHeart}>♡</Text>
      </View>
      <Text style={styles.noteQuote}>"{quote}"</Text>
      {author ? <Text style={styles.noteAuthor}>— {author}</Text> : null}
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

export const styles = StyleSheet.create({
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
    color: lavender.accent,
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
    color: lavender.accent,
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
  primaryButton: { backgroundColor: lavender.accent },
  secondaryButton: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
  ghostButton: { backgroundColor: 'transparent' },
  primaryText: { color: colors.white },
  secondaryText: { color: lavender.accent },
  ghostText: { color: lavender.accent },
  buttonIcon: { fontSize: fontSize.lg, marginRight: 6 },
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
  emptyIcon: { fontSize: 28, color: lavender.accent, marginBottom: spacing.sm },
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

  // Hero voice card
  heroCard: {
    backgroundColor: lavender.soft,
    borderRadius: radii.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: lavender.soft,
  },
  heroOrb: {
    position: 'absolute',
    right: -30,
    top: -30,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: lavender.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroOrbInner: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: lavender.accent,
    opacity: 0.85,
  },
  heroEyebrow: {
    color: lavender.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.extrabold,
    letterSpacing: letterSpacing.eyebrowStrong,
  },
  heroTitle: {
    color: colors.ink,
    fontSize: 30,
    lineHeight: 34,
    fontWeight: fontWeight.bold,
    marginTop: spacing.xs,
  },
  heroSubtitle: {
    color: colors.muted,
    fontSize: fontSize.md,
    lineHeight: lineHeight.lg,
    marginTop: spacing.sm,
  },
  heroCTA: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: lavender.accent,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    marginTop: spacing.md,
    ...shadowAccent,
  },
  heroCTAText: {
    color: colors.white,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
  },
  heroCTAIcon: {
    color: colors.white,
    fontSize: 20,
    fontWeight: fontWeight.bold,
    marginLeft: spacing.sm,
  },

  // Conversation starter
  starter: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadowSubtle,
  },
  starterPressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  starterIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  starterIconText: { fontSize: 20, fontWeight: fontWeight.semibold },
  starterBody: { flex: 1 },
  starterTitle: {
    color: colors.ink,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.semibold,
  },
  starterSubtitle: {
    color: colors.muted,
    fontSize: fontSize.sm,
    marginTop: 2,
  },
  starterChevron: {
    color: colors.muted,
    fontSize: 26,
    fontWeight: fontWeight.regular,
    marginLeft: spacing.sm,
  },

  // Today's note
  noteCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: spacing.lg,
    marginTop: spacing.lg,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadowSubtle,
  },
  noteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  noteEyebrow: {
    color: lavender.accent,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.extrabold,
    letterSpacing: letterSpacing.eyebrowStrong,
  },
  noteHeart: {
    color: lavender.accent,
    fontSize: 18,
  },
  noteQuote: {
    color: colors.ink,
    fontSize: fontSize.lg,
    lineHeight: 24,
    fontWeight: fontWeight.medium,
    fontStyle: 'italic',
  },
  noteAuthor: {
    color: colors.muted,
    fontSize: fontSize.sm,
    marginTop: spacing.sm,
  },
});
