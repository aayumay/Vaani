/**
 * Document Review Screen — Phase 6
 * 
 * Shows extracted information from document for user review.
 * User must explicitly confirm before data is used.
 * 
 * IMPORTANT:
 * - "Vaani found this information" not "Vaani verified"
 * - Confidence indicators for each field
 * - Conflict resolution UI
 * - User controls confirmation
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  SafeAreaView, 
  ScrollView, 
  StyleSheet, 
  Text, 
  View, 
  TouchableOpacity, 
  Alert,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { colors, lavender, spacing } from '../../src/theme';
import { VaaniButton } from '../../src/components/ui';
import { documentStore, type DocumentRecord, type DocumentExtraction, type ExtractedField } from '../../src/features/documents';
import { userContextService } from '../../src/services/context/UserContextService';

interface FieldEdit {
  fieldId: string;
  value: string;
  edited: boolean;
}

interface ConflictResolution {
  fieldId: string;
  fieldLabel: string;
  existingValue: string;
  extractedValue: string;
  resolved: boolean;
  chosenValue: 'existing' | 'extracted' | 'manual';
  manualValue?: string;
}

export default function DocumentReviewScreen() {
  const { documentId } = useLocalSearchParams<{ documentId: string }>();
  const router = useRouter();
  
  const [document, setDocument] = useState<DocumentRecord | null>(null);
  const [extraction, setExtraction] = useState<DocumentExtraction | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  
  // Editable fields
  const [fieldEdits, setFieldEdits] = useState<Map<string, FieldEdit>>(new Map());
  
  // Conflict resolutions
  const [conflicts, setConflicts] = useState<ConflictResolution[]>([]);
  
  // Low confidence warning acknowledged
  const [lowConfidenceAcknowledged, setLowConfidenceAcknowledged] = useState(false);

  useEffect(() => {
    if (!documentId) {
      router.back();
      return;
    }

    const doc = documentStore.getDocument(documentId);
    if (!doc) {
      Alert.alert('Error', 'Document not found', [
        { text: 'OK', onPress: () => router.back() }
      ]);
      return;
    }

    setDocument(doc);
    const ext = documentStore.getExtraction(documentId);
    setExtraction(ext || null);

    if (ext) {
      // Initialize field edits from extraction
      const edits = new Map<string, FieldEdit>();
      for (const field of ext.fields) {
        edits.set(field.name, {
          fieldId: field.name,
          value: field.value,
          edited: false,
        });
      }
      setFieldEdits(edits);

      // Check for conflicts with existing user context
      checkForConflicts(ext.fields);
    }

    setLoading(false);
  }, [documentId]);

  /**
   * Check for conflicts between extracted and existing data
   */
  const checkForConflicts = useCallback((fields: ExtractedField[]) => {
    const userContext = userContextService.getUserContext();
    const conflictResolutions: ConflictResolution[] = [];

    for (const field of fields) {
      const existingValue = getExistingValueForField(field.name);
      
      if (existingValue && existingValue !== field.value) {
        // Check similarity
        const similarity = calculateSimilarity(existingValue.toLowerCase(), field.value.toLowerCase());
        
        if (similarity < 0.7) {
          // Strong mismatch - needs resolution
          conflictResolutions.push({
            fieldId: field.name,
            fieldLabel: field.label,
            existingValue,
            extractedValue: field.value,
            resolved: false,
            chosenValue: 'extracted',
          });
        }
      }
    }

    setConflicts(conflictResolutions);
  }, []);

  /**
   * Get existing value from user context
   */
  const getExistingValueForField = (fieldId: string): string | null => {
    const ctx = userContextService.getUserContext();
    
    switch (fieldId) {
      case 'name':
        return ctx.name || null;
      case 'guardian_name':
        const parent = ctx.family.find(m => m.relation === 'parent' || m.relation === 'guardian');
        return parent?.occupation || null;
      case 'state':
        return ctx.location?.state || null;
      case 'district':
        return ctx.location?.district || null;
      case 'institution':
        return ctx.education?.institution || null;
      default:
        return null;
    }
  };

  /**
   * Calculate string similarity (0-1)
   */
  const calculateSimilarity = (a: string, b: string): number => {
    if (a === b) return 1;
    if (a.length === 0 || b.length === 0) return 0;

    const wordsA = new Set(a.split(' ').filter(w => w.length > 2));
    const wordsB = new Set(b.split(' ').filter(w => w.length > 2));
    
    const intersection = new Set([...wordsA].filter(x => wordsB.has(x)));
    const union = new Set([...wordsA, ...wordsB]);
    
    return union.size > 0 ? intersection.size / union.size : 0;
  };

  /**
   * Handle field edit
   */
  const handleFieldEdit = useCallback((fieldId: string, newValue: string) => {
    const updated = new Map(fieldEdits);
    updated.set(fieldId, {
      fieldId,
      value: newValue,
      edited: true,
    });
    setFieldEdits(updated);

    // Mark conflict as resolved with manual value
    setConflicts(prev => prev.map(c => 
      c.fieldId === fieldId 
        ? { ...c, resolved: true, chosenValue: 'manual', manualValue: newValue }
        : c
    ));
  }, [fieldEdits]);

  /**
   * Resolve conflict
   */
  const resolveConflict = useCallback((fieldId: string, choice: 'existing' | 'extracted') => {
    setConflicts(prev => prev.map(c => 
      c.fieldId === fieldId 
        ? { ...c, resolved: true, chosenValue: choice }
        : c
    ));

    // Update field edit
    const conflict = conflicts.find(c => c.fieldId === fieldId);
    if (conflict) {
      const newValue = choice === 'existing' ? conflict.existingValue : conflict.extractedValue;
      handleFieldEdit(fieldId, newValue);
    }
  }, [conflicts, handleFieldEdit]);

  /**
   * Get confidence level label and color
   */
  const getConfidenceInfo = (confidence: number) => {
    if (confidence >= 0.90) {
      return { label: 'High', color: '#22C55E' };
    } else if (confidence >= 0.70) {
      return { label: 'Review', color: '#F59E0B' };
    } else {
      return { label: 'Low', color: '#EF4444' };
    }
  };

  /**
   * Check if all required confirmations are complete
   */
  const canConfirm = useCallback((): boolean => {
    // All conflicts must be resolved
    if (conflicts.some(c => !c.resolved)) return false;
    
    // All fields must have values
    for (const [, edit] of fieldEdits) {
      if (!edit.value || edit.value.trim() === '') return false;
    }
    
    return true;
  }, [conflicts, fieldEdits]);

  /**
   * Handle confirm button press
   */
  const handleConfirmAction = useCallback(async () => {
    if (!canConfirm() || !document || !documentId) return;

    setConfirming(true);

    try {
      // Build confirmed fields
      const confirmedFields: Array<{ fieldId: string; value: string }> = [];
      
      for (const [fieldId, edit] of fieldEdits) {
        confirmedFields.push({
          fieldId,
          value: edit.value,
        });
      }

      // Update user context service with confirmed values
      for (const field of confirmedFields) {
        updateUserContext(field.fieldId, field.value);
      }

      // Update document store - mark as extracted with user confirmation
      documentStore.updateDocumentStatus(documentId, 'extracted', {
        processedAt: new Date().toISOString(),
      });

      // Show success and navigate back
      Alert.alert(
        'Information Confirmed',
        'Your information has been saved. Eligibility will be re-evaluated.',
        [
          {
            text: 'OK',
            onPress: () => router.push('/documents'),
          }
        ]
      );
    } catch (error) {
      console.error('Confirmation error:', error);
      Alert.alert('Error', 'Failed to confirm information. Please try again.');
    } finally {
      setConfirming(false);
    }
  }, [fieldEdits, conflicts, documentId, document, canConfirm, router]);

  /**
   * Update user context with confirmed field
   */
  const updateUserContext = (fieldId: string, value: string) => {
    switch (fieldId) {
      case 'name':
        userContextService.updateUserContext({ name: value });
        break;
      case 'state':
        userContextService.setLocation({ state: value });
        break;
      case 'district':
        userContextService.setLocation({ district: value });
        break;
    }
  };

  /**
   * Handle reject document
   */
  const handleReject = useCallback(() => {
    Alert.alert(
      'Reject Document',
      'Are you sure you want to reject this document? You can upload a new one.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: () => {
            if (documentId) {
              documentStore.rejectDocument(documentId);
            }
            router.push('/documents');
          }
        }
      ]
    );
  }, [documentId, router]);

  /**
   * Handle upload different document
   */
  const handleUploadDifferent = useCallback(() => {
    Alert.alert(
      'Upload Different Document',
      'Do you want to upload a different document?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Upload New',
          onPress: () => {
            if (documentId) {
              documentStore.removeDocument(documentId);
            }
            router.push('/documents');
          }
        }
      ]
    );
  }, [documentId, router]);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <Stack.Screen options={{ title: 'Document Review' }} />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.forest} />
          <Text style={styles.loadingText}>Loading document...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!document || !extraction) {
    return (
      <SafeAreaView style={styles.safe}>
        <Stack.Screen options={{ title: 'Document Review' }} />
        <View style={styles.centered}>
          <Text style={styles.loadingText}>Document not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  const hasLowConfidence = extraction.lowConfidenceFields && extraction.lowConfidenceFields.length > 0;
  const hasConflicts = conflicts.length > 0;
  const unresolvedConflicts = conflicts.filter(c => !c.resolved);

  return (
    <SafeAreaView style={styles.safe}>
      <Stack.Screen 
        options={{ 
          title: 'Review Document',
          headerStyle: { backgroundColor: colors.paper },
          headerTintColor: colors.ink,
        }} 
      />
      
      <ScrollView contentContainerStyle={styles.content}>
        {/* Document Info */}
        <View style={styles.header}>
          <Text style={styles.eyebrow}>DOCUMENT REVIEW</Text>
          <Text style={styles.title}>Vaani found this information</Text>
          <Text style={styles.subtitle}>
            Please review and confirm the extracted information.
          </Text>
        </View>

        {/* Document Type Badge */}
        <View style={styles.documentBadge}>
          <Text style={styles.documentBadgeText}>{document.label}</Text>
          <Text style={styles.extractorBadge}>
            {extraction.extractor === 'gemini' ? 'AI Extracted' : 'Extracted'}
          </Text>
        </View>

        {/* Low Confidence Warning */}
        {hasLowConfidence && !lowConfidenceAcknowledged && (
          <View style={styles.warningBanner}>
            <Text style={styles.warningBannerTitle}>⚠️ Some fields need attention</Text>
            <Text style={styles.warningBannerText}>
              Fields marked in orange have lower confidence. Please verify these values carefully.
            </Text>
            <TouchableOpacity 
              style={styles.warningBannerButton}
              onPress={() => setLowConfidenceAcknowledged(true)}
            >
              <Text style={styles.warningBannerButtonText}>I Understand</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Conflict Warnings */}
        {hasConflicts && (
          <View style={styles.conflictSection}>
            <Text style={styles.conflictSectionTitle}>Information Differences</Text>
            <Text style={styles.conflictSectionSubtitle}>
              Your saved information differs from the document. Choose which to use:
            </Text>
            
            {conflicts.map((conflict) => (
              <View key={conflict.fieldId} style={styles.conflictCard}>
                <Text style={styles.conflictFieldLabel}>{conflict.fieldLabel}</Text>
                
                <View style={styles.conflictOptions}>
                  <TouchableOpacity
                    style={[
                      styles.conflictOption,
                      conflict.chosenValue === 'existing' && styles.conflictOptionSelected
                    ]}
                    onPress={() => resolveConflict(conflict.fieldId, 'existing')}
                  >
                    <Text style={styles.conflictOptionLabel}>Keep Saved</Text>
                    <Text style={styles.conflictOptionValue} numberOfLines={1}>
                      {conflict.existingValue}
                    </Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity
                    style={[
                      styles.conflictOption,
                      conflict.chosenValue === 'extracted' && styles.conflictOptionSelected
                    ]}
                    onPress={() => resolveConflict(conflict.fieldId, 'extracted')}
                  >
                    <Text style={styles.conflictOptionLabel}>Use Document</Text>
                    <Text style={styles.conflictOptionValue} numberOfLines={1}>
                      {conflict.extractedValue}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Extracted Fields */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Extracted Information</Text>
          
          {extraction.fields.map((field) => {
            const edit = fieldEdits.get(field.name);
            const confidenceInfo = getConfidenceInfo(field.confidence);
            const needsReview = field.requiresReview || (extraction.lowConfidenceFields?.includes(field.name));
            
            return (
              <View 
                key={field.name} 
                style={[
                  styles.fieldContainer,
                  needsReview && styles.fieldContainerNeedsReview
                ]}
              >
                <View style={styles.fieldHeader}>
                  <Text style={styles.fieldLabel}>{field.label}</Text>
                  <View style={[styles.confidenceBadge, { backgroundColor: confidenceInfo.color + '20' }]}>
                    <Text style={[styles.confidenceText, { color: confidenceInfo.color }]}>
                      {confidenceInfo.label} ({Math.round(field.confidence * 100)}%)
                    </Text>
                  </View>
                </View>
                
                <TextInput
                  style={styles.fieldInput}
                  value={edit?.value || field.value}
                  onChangeText={(text) => handleFieldEdit(field.name, text)}
                  placeholder={`Enter ${field.label}`}
                  placeholderTextColor={colors.muted}
                />
                
                {needsReview && (
                  <Text style={styles.reviewHint}>
                    ⚠️ Low confidence - please verify this value
                  </Text>
                )}
              </View>
            );
          })}
        </View>

        {/* Warnings */}
        {extraction.warnings && extraction.warnings.length > 0 && (
          <View style={styles.warningBox}>
            <Text style={styles.warningTitle}>⚠️ Notes</Text>
            {extraction.warnings.map((warning, i) => (
              <Text key={i} style={styles.warningItem}>• {warning}</Text>
            ))}
          </View>
        )}

        {/* Privacy Notice */}
        <View style={styles.privacyNotice}>
          <Text style={styles.privacyTitle}>Your Privacy</Text>
          <Text style={styles.privacyText}>
            Only you can approve this information. Vaani will never share your data without permission.
          </Text>
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <VaaniButton
            label={confirming ? "Confirming..." : "Confirm Information"}
            onPress={handleConfirmAction}
            disabled={!canConfirm() || confirming}
          />
          
          <TouchableOpacity 
            style={styles.uploadDifferentButton}
            onPress={handleUploadDifferent}
          >
            <Text style={styles.uploadDifferentText}>Upload Different Document</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.rejectButton}
            onPress={handleReject}
          >
            <Text style={styles.rejectButtonText}>Reject This Document</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: colors.muted, fontSize: 14 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  
  header: { marginBottom: spacing.lg },
  eyebrow: { color: lavender.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { fontSize: 24, fontWeight: '700', color: colors.ink, marginTop: 7 },
  subtitle: { fontSize: 14, color: colors.muted, marginTop: 8 },
  
  documentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.lg,
  },
  documentBadgeText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  extractorBadge: { fontSize: 12, color: colors.forest, fontWeight: '500' },
  
  warningBanner: {
    backgroundColor: '#FEF3C7',
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.lg,
  },
  warningBannerTitle: { fontSize: 14, fontWeight: '700', color: '#92400E', marginBottom: 4 },
  warningBannerText: { fontSize: 13, color: '#92400E', lineHeight: 18, marginBottom: spacing.md },
  warningBannerButton: {
    backgroundColor: '#92400E',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  warningBannerButtonText: { color: colors.white, fontSize: 13, fontWeight: '600' },
  
  conflictSection: { marginBottom: spacing.lg },
  conflictSectionTitle: { fontSize: 16, fontWeight: '700', color: colors.ink, marginBottom: 4 },
  conflictSectionSubtitle: { fontSize: 13, color: colors.muted, marginBottom: spacing.md },
  
  conflictCard: {
    backgroundColor: colors.white,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  conflictFieldLabel: { fontSize: 14, fontWeight: '600', color: colors.ink, marginBottom: spacing.sm },
  
  conflictOptions: { flexDirection: 'row', gap: spacing.sm },
  conflictOption: {
    flex: 1,
    padding: spacing.sm,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  conflictOptionSelected: { borderColor: colors.forest, backgroundColor: colors.forest + '10' },
  conflictOptionLabel: { fontSize: 11, fontWeight: '600', color: colors.muted, marginBottom: 2 },
  conflictOptionValue: { fontSize: 13, color: colors.ink },
  
  section: { marginBottom: spacing.lg },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.ink, marginBottom: spacing.md },
  
  fieldContainer: {
    backgroundColor: colors.white,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.sm,
  },
  fieldContainerNeedsReview: { borderWidth: 1, borderColor: '#F59E0B' },
  
  fieldHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: colors.ink },
  
  confidenceBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  confidenceText: { fontSize: 11, fontWeight: '600' },
  
  fieldInput: {
    backgroundColor: colors.paper,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.line,
  },
  
  reviewHint: { fontSize: 11, color: '#F59E0B', marginTop: spacing.xs },
  
  warningBox: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  warningTitle: { fontSize: 13, fontWeight: '700', color: '#92400E', marginBottom: 4 },
  warningItem: { fontSize: 12, color: '#B45309', marginTop: 2, lineHeight: 18 },
  
  privacyNotice: {
    backgroundColor: '#ECFDF5',
    padding: spacing.md,
    borderRadius: 12,
    marginTop: spacing.md,
  },
  privacyTitle: { fontSize: 13, fontWeight: '700', color: '#065F46', marginBottom: 4 },
  privacyText: { fontSize: 12, color: '#065F46', lineHeight: 18 },
  
  actions: { marginTop: spacing.xl, gap: spacing.md },
  uploadDifferentButton: { paddingVertical: spacing.md, alignItems: 'center' },
  uploadDifferentText: { fontSize: 14, color: colors.forest, fontWeight: '500' },
  rejectButton: { paddingVertical: spacing.sm, alignItems: 'center' },
  rejectButtonText: { fontSize: 13, color: '#EF4444', fontWeight: '500' },
});
