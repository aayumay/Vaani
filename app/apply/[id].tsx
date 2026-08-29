/**
 * Apply Draft Screen — Phase 23.
 *
 * Demo screen reached from the NextBestActionService (PREPARE_APPLICATION,
 * REVIEW_APPLICATION). Shows the current application draft state and
 * supports continuing or starting a fresh application.
 *
 * IMPORTANT:
 *  - No real submission. This is a demo flow.
 *  - Uses the existing applicationStore / documentStore.
 *  - "Submit" is disabled and clearly labeled as demo.
 */

import React, { useEffect, useState, useCallback } from 'react';
import {
  Alert,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { colors, lavender, spacing } from '../../src/theme';
import { SectionHeader, StatusBadge, VaaniButton, styles as ui } from '../../src/components/ui';
import { applicationStore, type ApplicationDraft } from '../../src/features/applications';
import { documentStore, type DocumentRecord } from '../../src/features/documents';

export default function ApplyDraftScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [draft, setDraft] = useState<ApplicationDraft | null>(null);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);

  useEffect(() => {
    if (!id) return;
    const d = applicationStore.getApplication(id);
    setDraft(d ?? null);
    setDocuments(documentStore.getDocuments());
  }, [id]);

  const handleBack = useCallback(() => {
    router.back();
  }, [router]);

  const handleContinue = useCallback(() => {
    if (!draft) return;
    Alert.alert(
      'Continue Application',
      'This is a demo flow. The real application submission would now go to the official portal.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'OK', onPress: () => router.push('/chat') },
      ]
    );
  }, [draft, router]);

  const handleUploadMissing = useCallback(() => {
    router.push('/documents');
  }, [router]);

  // If no draft id is provided (or the draft is missing), render a friendly
  // empty state rather than a blank screen.
  if (!id) {
    return (
      <SafeAreaView style={styles.safe}>
        <Stack.Screen options={{ title: 'Application' }} />
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>No application selected</Text>
          <Text style={styles.emptyText}>
            Start by asking Vaani about a scheme. Vaani will create a draft for you.
          </Text>
          <View style={{ height: spacing.md }} />
          <VaaniButton label="Talk to Vaani" onPress={() => router.push('/chat')} />
        </View>
      </SafeAreaView>
    );
  }

  if (!draft) {
    return (
      <SafeAreaView style={styles.safe}>
        <Stack.Screen options={{ title: 'Application' }} />
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Application not found</Text>
          <Text style={styles.emptyText}>
            The application draft "{id}" could not be located.
          </Text>
          <View style={{ height: spacing.md }} />
          <Pressable
            onPress={handleBack}
            accessibilityRole="button"
            style={[ui.button, { alignSelf: 'stretch' }]}
          >
            <Text style={ui.buttonText}>Go Back</Text>
            <Text style={ui.buttonArrow}>›</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const completed = draft.fields.filter((f) => !!f.value).length;
  const required = draft.fields.filter((f) => f.required).length;
  const completedRequired = draft.fields.filter((f) => f.required && !!f.value).length;
  const progress = required > 0 ? Math.round((completedRequired / required) * 100) : 100;
  const missingRequiredDocs = draft.requiredDocuments.filter((d) => d.status === 'missing').length;
  const readyToSubmit = draft.missingFields.length === 0 && missingRequiredDocs === 0;

  return (
    <SafeAreaView style={styles.safe}>
      <Stack.Screen
        options={{
          title: 'Application',
          headerStyle: { backgroundColor: colors.paper },
          headerTintColor: colors.ink,
        }}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>APPLICATION</Text>
          <Text style={styles.title}>{draft.schemeName}</Text>
          <Text style={styles.subtitle}>
            Review the details below. In a real flow this would submit to the official portal.
          </Text>
        </View>

        <View style={[ui.card, styles.progressCard]}>
          <View style={styles.progressTop}>
            <Text style={styles.progressLabel}>Progress</Text>
            <Text style={styles.progressPercent}>{progress}%</Text>
          </View>
          <View style={styles.progressBar} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress }}>
            <View style={[styles.progressFill, { width: `${progress}%` }]} />
          </View>
          <Text style={styles.progressMeta}>
            {completed} of {draft.fields.length} fields · {documents.length} documents on file
          </Text>
        </View>

        <SectionHeader title="Required fields" />
        {draft.fields.map((field) => (
          <View key={field.fieldId} style={[ui.card, styles.fieldRow]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>{field.label}</Text>
              <Text style={styles.fieldValue}>
                {field.value || '— not provided —'}
              </Text>
              <Text style={styles.fieldSource}>
                {field.sourceDescription}
                {field.confidence < 1 ? ` · ${Math.round(field.confidence * 100)}% confidence` : ''}
              </Text>
            </View>
            <StatusBadge
              label={field.value ? 'Filled' : 'Missing'}
              tone={field.value ? 'success' : 'warning'}
            />
          </View>
        ))}

        {missingRequiredDocs > 0 && (
          <>
            <SectionHeader title="Missing documents" />
            <View style={[ui.card, styles.missingCard]}>
              <Text style={styles.missingTitle}>{missingRequiredDocs} document(s) needed</Text>
              <Text style={styles.missingText}>
                Upload the remaining documents to complete your application.
              </Text>
              <View style={{ height: spacing.sm }} />
              <VaaniButton label="Upload Documents" onPress={handleUploadMissing} />
            </View>
          </>
        )}

        <SectionHeader title="Continue" />
        <View style={{ gap: spacing.md }}>
          <VaaniButton
            label={readyToSubmit ? 'Review for Submission' : 'Continue Application'}
            onPress={handleContinue}
          />
          <Pressable
            onPress={handleBack}
            accessibilityRole="button"
            style={[styles.secondaryBtn]}
          >
            <Text style={styles.secondaryBtnText}>Back</Text>
          </Pressable>
        </View>

        <View style={styles.disclaimer}>
          <Text style={styles.disclaimerText}>
            Demo flow · No real submission is made
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  empty: { flex: 1, padding: spacing.xl, justifyContent: 'center', alignItems: 'center' },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: colors.ink, marginBottom: spacing.sm },
  emptyText: { color: colors.muted, fontSize: 14, textAlign: 'center', lineHeight: 20 },

  header: { marginBottom: spacing.lg },
  eyebrow: { color: lavender.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { fontSize: 22, fontWeight: '700', color: colors.ink, marginTop: 6 },
  subtitle: { fontSize: 14, color: colors.muted, marginTop: 6, lineHeight: 20 },

  progressCard: { marginBottom: spacing.lg },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  progressLabel: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  progressPercent: { color: colors.forest, fontSize: 18, fontWeight: '800' },
  progressBar: { height: 8, borderRadius: 4, backgroundColor: colors.sage, overflow: 'hidden' },
  progressFill: { height: 8, backgroundColor: colors.forest, borderRadius: 4 },
  progressMeta: { color: colors.muted, fontSize: 12, marginTop: spacing.sm },

  fieldRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.sm, gap: spacing.md },
  fieldLabel: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  fieldValue: { color: colors.ink, fontSize: 14, marginTop: 4 },
  fieldSource: { color: colors.muted, fontSize: 11, marginTop: 4 },

  missingCard: { marginBottom: spacing.lg, borderLeftWidth: 3, borderLeftColor: colors.coral },
  missingTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  missingText: { color: colors.muted, fontSize: 13, marginTop: 4, lineHeight: 18 },

  secondaryBtn: { minHeight: 48, borderRadius: 16, backgroundColor: colors.white, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  secondaryBtnText: { color: colors.forest, fontSize: 14, fontWeight: '700' },

  disclaimer: { marginTop: spacing.lg, alignItems: 'center' },
  disclaimerText: { color: colors.muted, fontSize: 12, fontStyle: 'italic' },
});
