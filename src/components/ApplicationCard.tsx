import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, spacing } from '../theme';
import type { ApplicationDraft } from '../features/applications';
import { getStatusLabel, getStatusColor, calculateApplicationProgress, getEligibilityStatusLabel } from '../features/applications';

interface ApplicationCardProps {
  application: ApplicationDraft;
  onPress?: () => void;
  onContinue?: () => void;
}

/**
 * ApplicationCard — shows application draft status and progress
 * Phase 11: Enhanced with canSubmit status and eligibility info
 */
export function ApplicationCard({ application, onPress, onContinue }: ApplicationCardProps) {
  const statusColor = getStatusColor(application.status);
  const statusLabel = getStatusLabel(application.status);
  const progress = calculateApplicationProgress(application);
  const percentage = `${progress.percentage}%`;

  const isCompleted = application.status === 'submitted';
  const isReadyToSubmit = application.status === 'ready_to_submit';
  const isReadyForReview = application.status === 'ready_for_review';

  // Phase 11: Eligibility status display
  const eligibilityStatus = application.eligibility?.status;
  const eligibilityLabel = eligibilityStatus ? getEligibilityStatusLabel(eligibilityStatus) : null;

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.7}
    >
      <View style={styles.header}>
        <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
          <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
        </View>
        {isReadyToSubmit && (
          <Text style={styles.readyTag}>Ready to submit</Text>
        )}
        {isReadyForReview && !isReadyToSubmit && (
          <Text style={styles.readyTag}>Ready to review</Text>
        )}
      </View>

      <Text style={styles.schemeName}>{application.schemeName}</Text>

      {/* Phase 11: Eligibility status */}
      {eligibilityLabel && (
        <View style={styles.eligibilityRow}>
          <Text style={styles.eligibilityLabel}>Eligibility:</Text>
          <Text style={styles.eligibilityValue}>{eligibilityLabel}</Text>
        </View>
      )}

      <View style={styles.progressSection}>
        <View style={styles.progressHeader}>
          <Text style={styles.progressLabel}>
            {progress.filledFields} of {progress.totalFields} fields completed
          </Text>
          <Text style={styles.progressPercent}>{percentage}</Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressBar, { width: percentage as any }]} />
        </View>
      </View>

      {progress.missingRequiredCount > 0 && (
        <Text style={styles.missingText}>
          {progress.missingRequiredCount} required field{progress.missingRequiredCount > 1 ? 's' : ''} missing
        </Text>
      )}

      <View style={styles.docsRow}>
        <Text style={styles.docsText}>
          {progress.verifiedDocs + progress.presentDocs} of {progress.totalDocs} documents
          {progress.verifiedDocs > 0 && ` (${progress.verifiedDocs} verified)`}
        </Text>
        {!progress.allDocsPresent && (
          <Text style={styles.docsWarning}>
            · {progress.totalDocs - progress.presentDocs - progress.verifiedDocs} missing
          </Text>
        )}
      </View>

      {/* Phase 11: Show what changed if there are eligibility changes */}
      {application.eligibilityChanges && application.eligibilityChanges.length > 0 && (
        <View style={styles.changesSection}>
          <Text style={styles.changesTitle}>Recent changes:</Text>
          {application.eligibilityChanges.slice(-2).map((change, idx) => (
            <Text key={idx} style={styles.changeText}>{change.description}</Text>
          ))}
        </View>
      )}

      {!isCompleted && onContinue && (
        <TouchableOpacity style={styles.continueButton} onPress={onContinue}>
          <Text style={styles.continueText}>
            {isReadyToSubmit ? 'Prepare to Submit' : isReadyForReview ? 'Review Application' : 'Continue'}
          </Text>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
      )}

      <Text style={styles.draftNote}>
        Draft only — nothing has been submitted
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 10,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  readyTag: {
    fontSize: 11,
    color: '#22C55E',
    fontWeight: '600',
  },
  schemeName: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: spacing.sm,
  },
  eligibilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  eligibilityLabel: {
    fontSize: 12,
    color: colors.muted,
    marginRight: 4,
  },
  eligibilityValue: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.forest,
  },
  progressSection: {
    marginBottom: spacing.sm,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 13,
    color: colors.muted,
  },
  progressPercent: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.forest,
  },
  progressTrack: {
    height: 6,
    backgroundColor: colors.line,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: colors.forest,
    borderRadius: 3,
  },
  missingText: {
    fontSize: 12,
    color: '#F59E0B',
    marginBottom: spacing.xs,
  },
  docsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginBottom: spacing.md,
  },
  docsText: {
    fontSize: 12,
    color: colors.muted,
  },
  docsWarning: {
    fontSize: 12,
    color: '#F59E0B',
  },
  changesSection: {
    backgroundColor: colors.paper,
    borderRadius: 8,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  changesTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.muted,
    marginBottom: 2,
  },
  changeText: {
    fontSize: 11,
    color: colors.forest,
  },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    marginTop: spacing.xs,
  },
  continueText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.forest,
  },
  chevron: {
    fontSize: 20,
    color: colors.forest,
  },
  draftNote: {
    fontSize: 11,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing.sm,
    fontStyle: 'italic',
  },
});

export default ApplicationCard;
