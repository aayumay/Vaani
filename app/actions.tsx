/**
 * Actions Screen — Phase 4 Update
 * 
 * Now uses real ApplicationStore and DocumentStore state.
 */

import React, { useState, useEffect } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { colors, lavender, spacing } from '../src/theme';
import { SectionHeader, VaaniButton, styles as ui } from '../src/components/ui';
import { ApplicationCard } from '../src/components/ApplicationCard';
import { DocumentCard } from '../src/components/DocumentCard';
import { applicationStore, calculateApplicationProgress, type ApplicationDraft } from '../src/features/applications';
import { documentStore, type DocumentRecord } from '../src/features/documents';

// Mock applications for demo
const MOCK_APPLICATIONS: ApplicationDraft[] = [
  {
    id: 'app-1',
    schemeId: 'mock-1',
    schemeName: 'National Scholarship Portal - Pre-Matric',
    userId: 'current-user',
    status: 'incomplete',
    fields: [
      { fieldId: 'name', label: 'Full Name', value: 'Aayush Kumar', source: 'confirmed_document', sourceDescription: 'Confirmed document', confidence: 0.95, required: true, editable: true },
      { fieldId: 'class', label: 'Current Class', value: '10', source: 'user', sourceDescription: 'Your profile', confidence: 1.0, required: true, editable: true },
      { fieldId: 'school', label: 'School Name', value: undefined, source: 'unknown', sourceDescription: 'Not provided', confidence: 0, required: true, editable: true },
      { fieldId: 'income', label: 'Annual Family Income', value: undefined, source: 'unknown', sourceDescription: 'Not provided', confidence: 0, required: true, editable: true },
    ],
    missingFields: ['School Name', 'Annual Family Income'],
    requiredDocuments: [
      { documentType: 'income_cert', label: 'Income Certificate', status: 'missing' },
      { documentType: 'aadhaar', label: 'Aadhaar Card', status: 'verified' },
      { documentType: 'school_bonafide', label: 'School Bonafide', status: 'present' },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    warnings: ['Some required fields are missing'],
  },
];

// Mock documents needing attention
const MOCK_ATTENTION_DOCS: DocumentRecord[] = [
  {
    id: 'doc-1',
    userId: 'current-user',
    type: 'income_certificate',
    label: 'Income Certificate',
    status: 'needs_review',
    uploadedAt: new Date().toISOString(),
  },
];

export default function Actions() {
  const [applications, setApplications] = useState<ApplicationDraft[]>(MOCK_APPLICATIONS);
  const [attentionDocs, setAttentionDocs] = useState<DocumentRecord[]>(MOCK_ATTENTION_DOCS);

  useEffect(() => {
    // Subscribe to stores
    const unsubApps = applicationStore.subscribe((apps) => {
      if (apps.length > 0) setApplications(apps);
    });

    const unsubDocs = documentStore.subscribe((docs) => {
      const needsAttention = docs.filter(d =>
        d.status === 'missing' || d.status === 'rejected' || d.status === 'expired' || d.status === 'needs_review'
      );
      setAttentionDocs(needsAttention);
    });

    return () => {
      unsubApps();
      unsubDocs();
    };
  }, []);

  const needsAttention = applications.filter(a => a.status === 'incomplete' || a.status === 'draft');
  const inProgress = applications.filter(a => a.status === 'ready_for_review');
  const completed = applications.filter(a => a.status === 'submitted');

  const handleContinue = (app: ApplicationDraft) => {
    router.push(`/apply/${app.id}`);
  };

  const handleDocUpload = () => {
    router.push('/documents');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>YOUR ACTIONS</Text>
        <Text style={styles.title}>Keep moving forward</Text>
        <Text style={styles.subtitle}>
          Everything in one place, with the next step made clear.
        </Text>

        {/* Documents Needing Attention */}
        {attentionDocs.length > 0 && (
          <>
            <SectionHeader 
              title="Documents Need Attention" 
              action={`${attentionDocs.length} items`} 
            />
            {attentionDocs.map((doc) => (
              <DocumentCard
                key={doc.id}
                document={doc}
                onUpload={handleDocUpload}
              />
            ))}
          </>
        )}

        {/* Needs Attention */}
        {needsAttention.length > 0 && (
          <>
            <SectionHeader 
              title="Needs Attention" 
              action={`${needsAttention.length} items`} 
            />
            {needsAttention.map((app) => (
              <ApplicationCard
                key={app.id}
                application={app}
                onPress={() => handleContinue(app)}
                onContinue={() => handleContinue(app)}
              />
            ))}
          </>
        )}

        {/* In Progress */}
        {inProgress.length > 0 && (
          <>
            <SectionHeader 
              title="In Progress" 
              action={`${inProgress.length} items`} 
            />
            {inProgress.map((app) => (
              <ApplicationCard
                key={app.id}
                application={app}
                onPress={() => handleContinue(app)}
                onContinue={() => handleContinue(app)}
              />
            ))}
          </>
        )}

        {/* Completed */}
        {completed.length > 0 && (
          <>
            <SectionHeader 
              title="Completed" 
              action={`${completed.length} items`} 
            />
            {completed.map((app) => (
              <ApplicationCard
                key={app.id}
                application={app}
                onPress={() => handleContinue(app)}
              />
            ))}
          </>
        )}

        {/* Empty State */}
        {applications.length === 0 && attentionDocs.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>All caught up!</Text>
            <Text style={styles.emptyText}>
              No pending actions. Explore scholarships to get started.
            </Text>
            <View style={styles.emptyAction}>
              <VaaniButton 
                label="Explore Scholarships" 
                onPress={() => router.push('/discover')} 
              />
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  eyebrow: { color: lavender.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '700', marginTop: 7 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: spacing.xl },
  emptyState: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: colors.ink, marginBottom: spacing.sm },
  emptyText: { fontSize: 14, color: colors.muted, textAlign: 'center', marginBottom: spacing.lg },
  emptyAction: { width: '100%' },
});
