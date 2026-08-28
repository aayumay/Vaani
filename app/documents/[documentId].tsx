/**
 * Document Review Screen — Phase 5
 * 
 * Shows extracted document information for user review and confirmation.
 * User must explicitly confirm before data is used.
 */

import React, { useState, useEffect } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View, TouchableOpacity, Alert } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { colors, spacing } from '../../src/theme';
import { documentStore, type DocumentRecord, type DocumentExtraction } from '../../src/features/documents';
import { userContextService } from '../../src/services/context/UserContextService';

export default function DocumentReviewScreen() {
  const { documentId } = useLocalSearchParams<{ documentId: string }>();
  const router = useRouter();
  const [document, setDocument] = useState<DocumentRecord | null>(null);
  const [extraction, setExtraction] = useState<DocumentExtraction | null>(null);
  const [editedValues, setEditedValues] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!documentId) return;

    const doc = documentStore.getDocument(documentId);
    if (doc) {
      setDocument(doc);
      setDocument(doc);

      const ext = documentStore.getExtraction(documentId);
      if (ext) {
        setExtraction(ext);
        // Initialize edited values with extracted values
        const initialValues: Record<string, string> = {};
        ext.fields.forEach(field => {
          initialValues[field.name] = field.value;
        });
        setEditedValues(initialValues);
      }
    }
  }, [documentId]);

  const handleFieldChange = (fieldName: string, value: string) => {
    setEditedValues(prev => ({ ...prev, [fieldName]: value }));
  };

  const handleConfirm = () => {
    setConfirming(true);
    
    // Show confirmation dialog
    Alert.alert(
      'Confirm Information',
      'This information will be used for your applications. Make sure everything looks correct.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => setConfirming(false) },
        { 
          text: 'Confirm', 
          onPress: () => {
            applyConfirmedValues();
            setConfirming(false);
          }
        },
      ]
    );
  };

  const applyConfirmedValues = () => {
    if (!extraction) return;

    // Update user context with confirmed values
    // This would update specific fields based on document type
    const updates: Record<string, any> = {};
    
    // Example: If income certificate, update family income
    if (extraction.documentType === 'income_certificate') {
      const incomeField = extraction.fields.find(f => f.name === 'annual_income');
      if (incomeField) {
        // Parse income value
        const incomeValue = editedValues[incomeField.name]?.replace(/[^0-9]/g, '');
        if (incomeValue) {
          updates['family'] = userContextService.getUserContext().family.map(m => {
            if (m.relation === 'parent') {
              return { ...m, annualIncomeINR: parseInt(incomeValue, 10) };
            }
            return m;
          });
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      userContextService.updateUserContext(updates);
    }

    // Mark document as verified
    documentStore.verifyDocument(documentId!);

    Alert.alert(
      'Confirmed!',
      'Your information has been confirmed and will be used for your applications.',
      [{ text: 'OK', onPress: () => router.back() }]
    );
  };

  const handleReject = () => {
    Alert.alert(
      'Reject Document',
      'Are you sure you want to reject this document? You can upload a new one.',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Reject', 
          style: 'destructive',
          onPress: () => {
            documentStore.rejectDocument(documentId!);
            router.back();
          }
        },
      ]
    );
  };

  if (!document || !extraction) {
    return (
      <SafeAreaView style={styles.safe}>
        <Stack.Screen options={{ title: 'Document Review' }} />
        <View style={styles.centered}>
          <Text style={styles.loadingText}>Loading document...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const lowConfidenceFields = extraction.lowConfidenceFields || [];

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
          <Text style={styles.docType}>{document.label}</Text>
          <View style={styles.statusBadge}>
            <Text style={styles.statusText}>
              {document.status === 'needs_review' ? 'Needs Review' : 'Extracted'}
            </Text>
          </View>
        </View>

        {/* Processing Notice */}
        <View style={styles.noticeBox}>
          <Text style={styles.noticeTitle}>Vaani found this information</Text>
          <Text style={styles.noticeText}>
            Please review each field. Low confidence fields are highlighted.
          </Text>
        </View>

        {/* Extracted Fields */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Extracted Information</Text>
          
          {extraction.fields.map((field) => {
            const isLowConfidence = lowConfidenceFields.includes(field.name);
            const confidencePercent = Math.round(field.confidence * 100);
            
            return (
              <View key={field.name} style={styles.fieldContainer}>
                <View style={styles.fieldHeader}>
                  <Text style={styles.fieldLabel}>{field.label}</Text>
                  <Text style={[
                    styles.confidence,
                    isLowConfidence && styles.lowConfidence
                  ]}>
                    {confidencePercent}% confidence
                  </Text>
                </View>
                
                <View style={[
                  styles.inputContainer,
                  isLowConfidence && styles.inputWarning
                ]}>
                  <Text style={styles.inputText}>
                    {editedValues[field.name] || field.value}
                  </Text>
                </View>
                
                {isLowConfidence && (
                  <Text style={styles.warningText}>
                    This value has low confidence. Please verify.
                  </Text>
                )}
              </View>
            );
          })}
        </View>

        {/* Warnings */}
        {extraction.warnings && extraction.warnings.length > 0 && (
          <View style={styles.warningBox}>
            <Text style={styles.warningTitle}>⚠️ Please Note</Text>
            {extraction.warnings.map((warning, i) => (
              <Text key={i} style={styles.warningItem}>{warning}</Text>
            ))}
          </View>
        )}

        {/* Source Attribution */}
        <View style={styles.sourceBox}>
          <Text style={styles.sourceLabel}>Source</Text>
          <Text style={styles.sourceText}>
            Extracted from: {document.label}
          </Text>
          <Text style={styles.sourceText}>
            Extracted at: {new Date(extraction.extractedAt).toLocaleString()}
          </Text>
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <TouchableOpacity 
            style={styles.confirmButton}
            onPress={handleConfirm}
            disabled={confirming}
          >
            <Text style={styles.confirmButtonText}>
              {confirming ? 'Confirming...' : 'Confirm & Use'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.rejectButton}
            onPress={handleReject}
          >
            <Text style={styles.rejectButtonText}>Reject Document</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Text style={styles.backButtonText}>Upload Different Document</Text>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  docType: { fontSize: 20, fontWeight: '700', color: colors.ink },
  statusBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: { fontSize: 12, fontWeight: '600', color: '#92400E' },
  noticeBox: {
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  noticeTitle: { fontSize: 14, fontWeight: '700', color: '#1E40AF', marginBottom: 4 },
  noticeText: { fontSize: 13, color: '#3B82F6' },
  section: { marginBottom: spacing.lg },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.ink, marginBottom: spacing.md },
  fieldContainer: { marginBottom: spacing.md },
  fieldHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: colors.ink },
  confidence: { fontSize: 12, color: '#22C55E' },
  lowConfidence: { color: '#F59E0B' },
  inputContainer: {
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.sm,
  },
  inputWarning: { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' },
  inputText: { fontSize: 15, color: colors.ink },
  warningText: { fontSize: 11, color: '#F59E0B', marginTop: 4 },
  warningBox: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  warningTitle: { fontSize: 13, fontWeight: '700', color: '#92400E', marginBottom: 4 },
  warningItem: { fontSize: 12, color: '#B45309', marginTop: 2 },
  sourceBox: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  sourceLabel: { fontSize: 11, fontWeight: '600', color: colors.muted, marginBottom: 4 },
  sourceText: { fontSize: 12, color: colors.muted },
  actions: { gap: spacing.sm },
  confirmButton: {
    backgroundColor: colors.forest,
    borderRadius: 12,
    padding: spacing.md,
    alignItems: 'center',
  },
  confirmButtonText: { fontSize: 16, fontWeight: '700', color: colors.white },
  rejectButton: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EF4444',
  },
  rejectButtonText: { fontSize: 14, fontWeight: '600', color: '#EF4444' },
  backButton: {
    padding: spacing.md,
    alignItems: 'center',
  },
  backButtonText: { fontSize: 14, fontWeight: '600', color: colors.muted },
});
