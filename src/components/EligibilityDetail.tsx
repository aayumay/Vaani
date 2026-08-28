import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Linking } from 'react-native';
import { colors, spacing } from '../theme';
import {
  EligibilityResult,
  EligibilityStatus,
  RankedScheme,
  getStatusLabel,
  getStatusColor,
  getActionLabel,
} from '../types/eligibility';

interface EligibilityDetailProps {
  scheme: RankedScheme | EligibilityResult;
  onClose?: () => void;
  onProvideInfo?: () => void;
  onUploadDocs?: () => void;
}

/**
 * EligibilityDetail - Shows structured eligibility breakdown for a scheme
 * 
 * Displays:
 * - Status with color coding
 * - Matched/failed criteria with checkmarks
 * - Missing information
 * - Document status
 * - Source attribution
 * - Actions to take
 */
export function EligibilityDetail({
  scheme,
  onClose,
  onProvideInfo,
  onUploadDocs,
}: EligibilityDetailProps) {
  const isRanked = 'primaryAction' in scheme;
  const eligibilityResult = isRanked ? (scheme as RankedScheme).eligibilityResult : scheme as EligibilityResult;
  const schemeName = isRanked ? (scheme as RankedScheme).name : eligibilityResult.schemeName;
  const status = eligibilityResult.status;
  const statusColor = getStatusColor(status);
  const statusLabel = getStatusLabel(status);

  const matchedCount = eligibilityResult.matchedCriteria.length;
  const failedCount = eligibilityResult.failedCriteria.length;
  const totalCount = matchedCount + failedCount;

  const missingDocs = eligibilityResult.missingDocuments.filter(d => !d.userHas && d.document.mandatory);
  const missingInfo = eligibilityResult.missingInformation;

  const handleVisitPortal = () => {
    // Placeholder for portal navigation
    console.log('Navigate to portal');
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.schemeName}>{schemeName}</Text>
        <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
          <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
        </View>
      </View>

      {/* Match Summary */}
      <View style={styles.summaryCard}>
        {totalCount > 0 ? (
          <Text style={styles.summaryText}>
            <Text style={styles.summaryHighlight}>
              {matchedCount} of {totalCount} requirements matched
            </Text>
            {status === 'likely_eligible' && (
              <Text style={styles.summaryNote}> — Some information may be needed</Text>
            )}
          </Text>
        ) : (
          <Text style={styles.summaryText}>
            Evaluation based on available profile information
          </Text>
        )}
      </View>

      {/* Matched Criteria */}
      {matchedCount > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Requirements Met</Text>
          {eligibilityResult.matchedCriteria.map((criteria, index) => (
            <View key={index} style={styles.criteriaRow}>
              <Text style={styles.checkmark}>✓</Text>
              <Text style={styles.criteriaText}>
                {criteria.description || formatFieldName(criteria.field)}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Failed Criteria */}
      {failedCount > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Requirements Not Met</Text>
          {eligibilityResult.failedCriteria.map((criteria, index) => (
            <View key={index} style={styles.criteriaRow}>
              <Text style={styles.crossmark}>✗</Text>
              <Text style={styles.criteriaTextFailed}>
                {criteria.description || formatFieldName(criteria.field)}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Missing Information */}
      {missingInfo.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Still Needed</Text>
          {missingInfo.map((info, index) => (
            <View key={index} style={styles.criteriaRow}>
              <Text style={styles.warningIcon}>⚠</Text>
              <Text style={styles.criteriaText}>{info.description}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Document Status */}
      {eligibilityResult.missingDocuments.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Documents</Text>
          {eligibilityResult.missingDocuments.map((doc, index) => (
            <View key={index} style={styles.criteriaRow}>
              <Text style={doc.userHas ? styles.checkmark : styles.warningIcon}>
                {doc.userHas ? '✓' : '⚠'}
              </Text>
              <View style={styles.docInfo}>
                <Text style={[
                  styles.criteriaText,
                  doc.userHas ? null : styles.criteriaTextPending,
                ]}>
                  {doc.document.label}
                </Text>
                {!doc.userHas && doc.document.mandatory && (
                  <Text style={styles.mandatoryTag}>Required</Text>
                )}
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Source Information */}
      <View style={styles.sourceSection}>
        <Text style={styles.sourceTitle}>Source</Text>
        <Text style={styles.sourceText}>Official scheme information</Text>
        <Text style={styles.verifiedText}>
          Last verified: {formatDate(eligibilityResult.evaluatedAt)}
        </Text>
        {eligibilityResult.freshnessStatus === 'stale' && (
          <Text style={styles.staleWarning}>
            ⚠ Information may need verification
          </Text>
        )}
      </View>

      {/* Actions */}
      <View style={styles.actions}>
        {missingInfo.length > 0 && (
          <TouchableOpacity style={styles.primaryButton} onPress={onProvideInfo}>
            <Text style={styles.primaryButtonText}>Provide Information</Text>
          </TouchableOpacity>
        )}
        
        {missingDocs.length > 0 && (
          <TouchableOpacity style={styles.secondaryButton} onPress={onUploadDocs}>
            <Text style={styles.secondaryButtonText}>Upload Documents</Text>
          </TouchableOpacity>
        )}
        
        {(status === 'eligible' || status === 'likely_eligible') && (
          <TouchableOpacity style={styles.primaryButton} onPress={handleVisitPortal}>
            <Text style={styles.primaryButtonText}>Prepare Application</Text>
          </TouchableOpacity>
        )}
        
        <TouchableOpacity style={styles.ghostButton} onPress={onClose}>
          <Text style={styles.ghostButtonText}>Close</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

// Helper functions
function formatFieldName(field: string): string {
  return field
    .split('.')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'Unknown';
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  header: {
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  schemeName: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: spacing.md,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 16,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '700',
  },
  summaryCard: {
    backgroundColor: colors.white,
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  summaryText: {
    fontSize: 14,
    color: colors.muted,
    lineHeight: 20,
  },
  summaryHighlight: {
    fontWeight: '700',
    color: colors.forest,
  },
  summaryNote: {
    color: colors.muted,
  },
  section: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.muted,
    letterSpacing: 0.5,
    marginBottom: spacing.md,
    textTransform: 'uppercase',
  },
  criteriaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
    paddingRight: spacing.md,
  },
  checkmark: {
    fontSize: 16,
    color: '#22C55E',
    marginRight: spacing.sm,
    marginTop: 2,
  },
  crossmark: {
    fontSize: 16,
    color: '#EF4444',
    marginRight: spacing.sm,
    marginTop: 2,
  },
  warningIcon: {
    fontSize: 16,
    color: '#F59E0B',
    marginRight: spacing.sm,
    marginTop: 2,
  },
  criteriaText: {
    fontSize: 15,
    color: colors.ink,
    flex: 1,
    lineHeight: 22,
  },
  criteriaTextFailed: {
    fontSize: 15,
    color: '#EF4444',
    flex: 1,
    lineHeight: 22,
  },
  criteriaTextPending: {
    color: '#F59E0B',
  },
  docInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  mandatoryTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#EF4444',
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  sourceSection: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    marginTop: spacing.lg,
  },
  sourceTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.muted,
    letterSpacing: 0.5,
    marginBottom: spacing.xs,
    textTransform: 'uppercase',
  },
  sourceText: {
    fontSize: 14,
    color: colors.ink,
  },
  verifiedText: {
    fontSize: 12,
    color: colors.muted,
    marginTop: spacing.xs,
  },
  staleWarning: {
    fontSize: 13,
    color: '#F59E0B',
    marginTop: spacing.sm,
    fontWeight: '500',
  },
  actions: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  primaryButton: {
    backgroundColor: colors.forest,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    backgroundColor: colors.white,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.forest,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: colors.forest,
    fontSize: 16,
    fontWeight: '700',
  },
  ghostButton: {
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  ghostButtonText: {
    color: colors.muted,
    fontSize: 15,
    fontWeight: '500',
  },
});

export default EligibilityDetail;
