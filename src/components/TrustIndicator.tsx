/**
 * TrustIndicator - Phase 7
 * 
 * Shows trust level and freshness for knowledge sources.
 * User-friendly states that don't overwhelm with technical jargon.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, spacing } from '../theme';

export type TrustIndicatorState = 
  | 'verified_official'
  | 'official_uncertain'
  | 'verified_source'
  | 'community_source'
  | 'demo_information'
  | 'conflicting'
  | 'unverified';

interface TrustIndicatorProps {
  state: TrustIndicatorState;
  freshness?: {
    level: 'fresh' | 'aging' | 'stale' | 'expired';
    daysAgo?: number;
  };
  showDetails?: boolean;
  compact?: boolean;
  onPress?: () => void;
}

const STATE_CONFIG: Record<TrustIndicatorState, {
  icon: string;
  label: string;
  color: string;
  bgColor: string;
  description: string;
}> = {
  verified_official: {
    icon: '🏛️',
    label: 'Verified Official',
    color: '#16A34A',
    bgColor: '#DCFCE7',
    description: 'Official government source',
  },
  official_uncertain: {
    icon: '🏛️',
    label: 'Official Source',
    color: '#D97706',
    bgColor: '#FEF3C7',
    description: 'Freshness not confirmed',
  },
  verified_source: {
    icon: '✓',
    label: 'Verified Source',
    color: '#2563EB',
    bgColor: '#DBEAFE',
    description: 'Trusted institution',
  },
  community_source: {
    icon: '📢',
    label: 'Community',
    color: '#6B7280',
    bgColor: '#F3F4F6',
    description: 'Community verified',
  },
  demo_information: {
    icon: '📋',
    label: 'Demo',
    color: '#8B5CF6',
    bgColor: '#EDE9FE',
    description: 'For demonstration only',
  },
  conflicting: {
    icon: '⚠️',
    label: 'Review Needed',
    color: '#DC2626',
    bgColor: '#FEE2E2',
    description: 'Conflicting information found',
  },
  unverified: {
    icon: '❓',
    label: 'Unverified',
    color: '#6B7280',
    bgColor: '#F3F4F6',
    description: 'Could not verify',
  },
};

const FRESHNESS_CONFIG = {
  fresh: { label: 'Verified recently', color: '#16A34A' },
  aging: { label: 'May need re-verification', color: '#D97706' },
  stale: { label: 'Needs verification', color: '#DC2626' },
  expired: { label: 'Information may be outdated', color: '#DC2626' },
};

export function TrustIndicator({ 
  state, 
  freshness,
  showDetails = false,
  compact = false,
  onPress 
}: TrustIndicatorProps) {
  const config = STATE_CONFIG[state];
  
  const content = (
    <View style={styles.container}>
      {/* Main indicator */}
      <View style={[
        styles.badge,
        { backgroundColor: config.bgColor },
        compact && styles.badgeCompact,
      ]}>
        <Text style={styles.icon}>{config.icon}</Text>
        <Text style={[
          styles.label,
          { color: config.color },
          compact && styles.labelCompact,
        ]}>
          {config.label}
        </Text>
      </View>

      {/* Freshness indicator */}
      {freshness && !compact && (
        <View style={styles.freshnessContainer}>
          <View style={[
            styles.freshnessDot,
            { backgroundColor: FRESHNESS_CONFIG[freshness.level].color }
          ]} />
          <Text style={[
            styles.freshnessText,
            { color: FRESHNESS_CONFIG[freshness.level].color }
          ]}>
            {freshness.daysAgo !== undefined 
              ? `${freshness.daysAgo}d ago · ${FRESHNESS_CONFIG[freshness.level].label}`
              : FRESHNESS_CONFIG[freshness.level].label
            }
          </Text>
        </View>
      )}

      {/* Expandable details */}
      {showDetails && (
        <View style={styles.detailsContainer}>
          <Text style={styles.description}>{config.description}</Text>
        </View>
      )}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}

/**
 * Create trust indicator state from source data
 */
export function createTrustIndicatorState(params: {
  trustLevel: 'official' | 'verified' | 'community' | 'demo';
  isVerified: boolean;
  hasConflict?: boolean;
  freshnessLevel?: 'fresh' | 'aging' | 'stale' | 'expired';
}): TrustIndicatorState {
  const { trustLevel, isVerified, hasConflict, freshnessLevel } = params;

  // Conflict overrides everything
  if (hasConflict) {
    return 'conflicting';
  }

  // Demo is always demo
  if (trustLevel === 'demo') {
    return 'demo_information';
  }

  // Official sources
  if (trustLevel === 'official') {
    if (isVerified && freshnessLevel === 'fresh') {
      return 'verified_official';
    }
    return 'official_uncertain';
  }

  // Verified sources
  if (trustLevel === 'verified') {
    return 'verified_source';
  }

  // Community
  return 'community_source';
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'flex-start',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  badgeCompact: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  icon: {
    fontSize: 12,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
  },
  labelCompact: {
    fontSize: 10,
  },
  freshnessContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  freshnessDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  freshnessText: {
    fontSize: 10,
    fontWeight: '500',
  },
  detailsContainer: {
    marginTop: spacing.xs,
    padding: spacing.sm,
    backgroundColor: colors.paper,
    borderRadius: 8,
  },
  description: {
    fontSize: 11,
    color: colors.muted,
    lineHeight: 14,
  },
});

export default TrustIndicator;
