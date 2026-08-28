/**
 * EligibilityChangeSummary — Phase 6
 * 
 * Shows "What changed?" after document confirmation.
 * One of Vaani's strongest demo moments.
 * 
 * Displays:
 * - Before/After eligibility status
 * - What requirements were satisfied
 * - What's still needed
 * - Recommended next action
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { colors, spacing } from '../theme';

interface EligibilityChange {
  field: string;
  description: string;
  satisfiedRequirements: string[];
}

interface EligibilityChangeSummaryProps {
  previousStatus: 'eligible' | 'likely_eligible' | 'incomplete' | 'not_eligible' | 'unknown';
  newStatus: 'eligible' | 'likely_eligible' | 'incomplete' | 'not_eligible' | 'unknown';
  changes: EligibilityChange[];
  satisfiedRequirements: string[];
  stillNeeded: string[];
  recommendedAction?: {
    type: 'upload_document' | 'provide_information' | 'prepare_application' | 'none';
    label: string;
    description: string;
  };
  onDismiss?: () => void;
}

/**
 * Get status display info
 */
function getStatusInfo(status: string): { label: string; color: string; bgColor: string } {
  const statusMap: Record<string, { label: string; color: string; bgColor: string }> = {
    eligible: { label: 'Eligible', color: '#22C55E', bgColor: '#DCFCE7' },
    likely_eligible: { label: 'Likely Eligible', color: '#3B82F6', bgColor: '#DBEAFE' },
    incomplete: { label: 'Incomplete', color: '#F59E0B', bgColor: '#FEF3C7' },
    not_eligible: { label: 'Not Eligible', color: '#EF4444', bgColor: '#FEE2E2' },
    unknown: { label: 'Unknown', color: '#6B7280', bgColor: '#F3F4F6' },
  };
  return statusMap[status] || statusMap.unknown;
}

/**
 * Get action button config
 */
function getActionButton(type: string): { bgColor: string; textColor: string; route?: string } {
  const actionMap: Record<string, { bgColor: string; textColor: string; route?: string }> = {
    upload_document: { bgColor: colors.forest, textColor: colors.white, route: '/documents' },
    provide_information: { bgColor: colors.forest, textColor: colors.white, route: '/profile' },
    prepare_application: { bgColor: colors.forest, textColor: colors.white, route: '/discover' },
    none: { bgColor: colors.muted, textColor: colors.white },
  };
  return actionMap[type] || actionMap.none;
}

export function EligibilityChangeSummary({
  previousStatus,
  newStatus,
  changes,
  satisfiedRequirements,
  stillNeeded,
  recommendedAction,
  onDismiss,
}: EligibilityChangeSummaryProps) {
  const prevStatusInfo = getStatusInfo(previousStatus);
  const newStatusInfo = getStatusInfo(newStatus);
  const statusChanged = previousStatus !== newStatus;
  const hasSatisfiedRequirements = satisfiedRequirements.length > 0;
  const hasStillNeeded = stillNeeded.length > 0;

  const handleAction = () => {
    if (recommendedAction?.type && recommendedAction.type !== 'none') {
      const actionConfig = getActionButton(recommendedAction.type);
      if (actionConfig.route) {
        router.push(actionConfig.route);
      }
    }
    onDismiss?.();
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Your eligibility changed</Text>
        <Text style={styles.subtitle}>
          Here's what happened after confirming your document
        </Text>
      </View>

      {/* Status Comparison */}
      {statusChanged && (
        <View style={styles.statusComparison}>
          <View style={styles.statusBox}>
            <Text style={styles.statusLabel}>Before</Text>
            <View style={[styles.statusBadge, { backgroundColor: prevStatusInfo.bgColor }]}>
              <Text style={[styles.statusText, { color: prevStatusInfo.color }]}>
                {prevStatusInfo.label}
              </Text>
            </View>
          </View>

          <View style={styles.arrow}>
            <Text style={styles.arrowText}>→</Text>
          </View>

          <View style={styles.statusBox}>
            <Text style={styles.statusLabel}>After</Text>
            <View style={[styles.statusBadge, { backgroundColor: newStatusInfo.bgColor }]}>
              <Text style={[styles.statusText, { color: newStatusInfo.color }]}>
                {newStatusInfo.label}
              </Text>
            </View>
          </View>
        </View>
      )}

      {/* Status Not Changed */}
      {!statusChanged && (
        <View style={styles.noChangeBox}>
          <Text style={styles.noChangeText}>
            Your eligibility status remains the same. Here's what was confirmed:
          </Text>
        </View>
      )}

      {/* Changes Made */}
      {changes.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Changes confirmed</Text>
          {changes.map((change, index) => (
            <View key={index} style={styles.changeItem}>
              <Text style={styles.changeIcon}>✓</Text>
              <Text style={styles.changeText}>{change.description}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Satisfied Requirements */}
      {hasSatisfiedRequirements && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Requirements satisfied</Text>
          {satisfiedRequirements.map((req, index) => (
            <View key={index} style={styles.satisfiedItem}>
              <Text style={styles.satisfiedIcon}>✓</Text>
              <Text style={styles.satisfiedText}>{req}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Still Needed */}
      {hasStillNeeded && (
        <View style={[styles.section, styles.stillNeededSection]}>
          <Text style={styles.sectionTitle}>Still needed</Text>
          {stillNeeded.map((item, index) => (
            <View key={index} style={styles.stillNeededItem}>
              <Text style={styles.stillNeededIcon}>•</Text>
              <Text style={styles.stillNeededText}>{item}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Recommended Action */}
      {recommendedAction && recommendedAction.type !== 'none' && (
        <View style={styles.actionSection}>
          <Text style={styles.actionTitle}>Next best action</Text>
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: getActionButton(recommendedAction.type).bgColor }]}
            onPress={handleAction}
          >
            <Text style={[styles.actionButtonText, { color: getActionButton(recommendedAction.type).textColor }]}>
              {recommendedAction.label}
            </Text>
          </TouchableOpacity>
          {recommendedAction.description && (
            <Text style={styles.actionDescription}>{recommendedAction.description}</Text>
          )}
        </View>
      )}

      {/* Dismiss Button */}
      {onDismiss && (
        <TouchableOpacity style={styles.dismissButton} onPress={onDismiss}>
          <Text style={styles.dismissText}>Close</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: spacing.lg,
    marginHorizontal: spacing.md,
    maxHeight: 500,
  },
  header: {
    marginBottom: spacing.lg,
    alignItems: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
  },
  
  // Status Comparison
  statusComparison: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.paper,
    borderRadius: 12,
  },
  statusBox: {
    alignItems: 'center',
    flex: 1,
  },
  statusLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '700',
  },
  arrow: {
    paddingHorizontal: spacing.md,
  },
  arrowText: {
    fontSize: 20,
    color: colors.muted,
  },
  
  // No Change
  noChangeBox: {
    backgroundColor: colors.paper,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  noChangeText: {
    fontSize: 14,
    color: colors.ink,
    textAlign: 'center',
  },
  
  // Sections
  section: {
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  
  // Change Items
  changeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  changeIcon: {
    fontSize: 14,
    color: '#22C55E',
    marginRight: 8,
  },
  changeText: {
    fontSize: 14,
    color: colors.ink,
    flex: 1,
  },
  
  // Satisfied
  satisfiedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
    paddingLeft: 4,
  },
  satisfiedIcon: {
    fontSize: 14,
    color: '#22C55E',
    marginRight: 8,
    fontWeight: '700',
  },
  satisfiedText: {
    fontSize: 14,
    color: '#065F46',
    flex: 1,
  },
  
  // Still Needed
  stillNeededSection: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  stillNeededItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  stillNeededIcon: {
    fontSize: 16,
    color: '#92400E',
    marginRight: 8,
  },
  stillNeededText: {
    fontSize: 14,
    color: '#92400E',
    flex: 1,
  },
  
  // Action Section
  actionSection: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  actionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  actionButton: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: 12,
    minWidth: 200,
    alignItems: 'center',
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
  actionDescription: {
    fontSize: 13,
    color: colors.muted,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  
  // Dismiss
  dismissButton: {
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  dismissText: {
    fontSize: 14,
    color: colors.muted,
    fontWeight: '500',
  },
});

export default EligibilityChangeSummary;
