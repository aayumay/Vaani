import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, spacing } from '../theme';
import {
  RankedScheme,
  EligibilityStatus,
  getStatusLabel,
  getStatusColor,
} from '../types/eligibility';

interface EligibilityCardProps {
  scheme: RankedScheme;
  onPress?: () => void;
}

/**
 * EligibilityCard - Compact card for displaying scheme eligibility in Discover
 * 
 * Shows:
 * - Scheme name
 * - Eligibility status (not a percentage)
 * - Matched/failed criteria summary
 * - Missing items summary
 * - Action hint
 */
export function EligibilityCard({ scheme, onPress }: EligibilityCardProps) {
  const statusColor = getStatusColor(scheme.status);
  const statusLabel = getStatusLabel(scheme.status);
  
  const matchedCount = scheme.eligibilityResult.matchedCriteria.length;
  const failedCount = scheme.eligibilityResult.failedCriteria.length;
  const totalCount = matchedCount + failedCount;
  
  const missingCount = 
    scheme.eligibilityResult.missingInformation.length +
    scheme.eligibilityResult.missingDocuments.filter(d => d.document.mandatory && !d.userHas).length;

  const isHighPriority = scheme.status === 'eligible' || scheme.status === 'likely_eligible';
  const isNotEligible = scheme.status === 'not_eligible';

  return (
    <TouchableOpacity
      style={[
        styles.container,
        isNotEligible && styles.containerDimmed,
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      {/* Header Row */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.category}>
            {scheme.eligibilityResult.sourceTrust === 'official' ? '🏛️' : '📋'} {' '}
            {formatCategory(scheme.eligibilityResult.sourceTrust)}
          </Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
          <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
        </View>
      </View>

      {/* Scheme Name */}
      <Text style={styles.name} numberOfLines={2}>{scheme.name}</Text>

      {/* Match Summary - NOT percentage */}
      <View style={styles.matchRow}>
        {totalCount > 0 ? (
          <>
            <Text style={styles.matchText}>
              {matchedCount} of {totalCount} requirements matched
            </Text>
            {missingCount > 0 && (
              <Text style={styles.missingText}>
                · {missingCount} need{missingCount === 1 ? 's' : ''} attention
              </Text>
            )}
          </>
        ) : (
          <Text style={styles.matchText}>Evaluation in progress</Text>
        )}
      </View>

      {/* Quick Status Indicators */}
      {totalCount > 0 && (
        <View style={styles.indicators}>
          {matchedCount > 0 && (
            <View style={styles.indicator}>
              <Text style={styles.indicatorPassed}>✓ {matchedCount} met</Text>
            </View>
          )}
          {failedCount > 0 && (
            <View style={styles.indicator}>
              <Text style={styles.indicatorFailed}>✗ {failedCount} not met</Text>
            </View>
          )}
          {/* Trust Indicator */}
          <View style={[styles.indicator, styles.trustIndicator]}>
            <Text style={styles.trustText}>{getTrustIcon(scheme.eligibilityResult.sourceTrust)} {getTrustLabel(scheme.eligibilityResult.sourceTrust)}</Text>
          </View>
          {/* Freshness Indicator */}
          <View style={[styles.indicator, styles.freshnessIndicator]}>
            <Text style={styles.freshnessText}>{getFreshnessIcon(scheme.eligibilityResult.freshnessStatus)} {getFreshnessLabel(scheme.eligibilityResult.freshnessStatus)}</Text>
          </View>
        </View>
      )}

      {/* Missing Summary */}
      {missingCount > 0 && (
        <Text style={styles.missingSummary} numberOfLines={1}>
          {scheme.missingSummary}
        </Text>
      )}

      {/* Action Hint */}
      <View style={styles.actionRow}>
        <Text style={[
          styles.actionHint,
          isHighPriority && styles.actionHintPositive,
        ]}>
          {scheme.primaryAction.label}
        </Text>
        <Text style={styles.chevron}>›</Text>
      </View>
    </TouchableOpacity>
  );
}

function formatCategory(trustLevel: string): string {
  switch (trustLevel) {
    case 'official':
      return 'Government';
    case 'verified':
      return 'Verified';
    case 'community':
      return 'Community';
    default:
      return 'Demo';
  }
}

function getTrustIcon(trustLevel: string): string {
  switch (trustLevel) {
    case 'official':
      return '🏛️';
    case 'verified':
      return '✓';
    case 'community':
      return '👥';
    default:
      return '📋';
  }
}

function getTrustLabel(trustLevel: string): string {
  switch (trustLevel) {
    case 'official':
      return 'Official';
    case 'verified':
      return 'Verified';
    case 'community':
      return 'Community';
    default:
      return 'Demo';
  }
}

function getFreshnessIcon(freshnessStatus: string): string {
  switch (freshnessStatus) {
    case 'verified':
      return '✓';
    case 'pending':
      return '◐';
    case 'stale':
      return '⚠️';
    case 'invalid':
      return '⚠️';
    default:
      return '📅';
  }
}

function getFreshnessLabel(freshnessStatus: string): string {
  switch (freshnessStatus) {
    case 'verified':
      return 'Verified';
    case 'pending':
      return 'Pending';
    case 'stale':
      return 'May be old';
    case 'invalid':
      return 'Expired';
    default:
      return 'Demo';
  }
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  containerDimmed: {
    opacity: 0.6,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  category: {
    fontSize: 11,
    color: colors.muted,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  name: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: spacing.xs,
    lineHeight: 22,
  },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  matchText: {
    fontSize: 13,
    color: colors.forest,
    fontWeight: '600',
  },
  missingText: {
    fontSize: 13,
    color: colors.muted,
  },
  indicators: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.sm,
    flexWrap: 'wrap',
  },
  indicator: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: colors.paper,
  },
  indicatorPassed: {
    fontSize: 12,
    color: '#22C55E',
    fontWeight: '600',
  },
  indicatorFailed: {
    fontSize: 12,
    color: '#EF4444',
    fontWeight: '600',
  },
  trustIndicator: {
    backgroundColor: '#E8F5EC',
  },
  trustText: {
    fontSize: 11,
    color: colors.forest,
    fontWeight: '500',
  },
  freshnessIndicator: {
    backgroundColor: '#FEF9E7',
  },
  freshnessText: {
    fontSize: 11,
    color: colors.gold,
    fontWeight: '500',
  },
  missingSummary: {
    fontSize: 12,
    color: colors.muted,
    marginTop: spacing.sm,
    fontStyle: 'italic',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  actionHint: {
    fontSize: 13,
    color: colors.muted,
    fontWeight: '500',
  },
  actionHintPositive: {
    color: colors.forest,
  },
  chevron: {
    fontSize: 20,
    color: colors.muted,
  },
});

export default EligibilityCard;
