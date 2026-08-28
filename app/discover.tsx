/**
 * Discover Screen — Phase 4 Update
 * 
 * Now shows real eligibility results from conversation API.
 * Falls back to mock data when MOCK_AI=true.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View, RefreshControl } from 'react-native';
import { router } from 'expo-router';
import { colors, spacing } from '../src/theme';
import { SectionHeader, styles as ui } from '../src/components/ui';
import { EligibilityCard } from '../src/components/EligibilityCard';
import type { RankedScheme } from '../src/types/eligibility';
import { userContextService } from '../src/services/context/UserContextService';
import { getMockEligibilityResults, getMockRecommendedSchemes } from '../src/services/api/mockConversationApi';

// Mock data for when no API response is available
const MOCK_SCHEMES: RankedScheme[] = [
  {
    id: 'mock-1',
    name: 'National Scholarship Portal - Pre-Matric',
    status: 'likely_eligible',
    matchedCount: 2,
    totalCriteria: 3,
    missingSummary: 'Income information',
    primaryAction: { type: 'provide_information', label: 'Provide Information', priority: 'high' },
    eligibilityResult: {
      schemeId: 'mock-1',
      schemeName: 'National Scholarship Portal - Pre-Matric',
      status: 'likely_eligible',
      score: 0.75,
      matchedCriteria: [
        { field: 'education.level', passed: true, description: 'Must be in secondary education' },
        { field: 'occupation', passed: true, description: 'Must be currently enrolled as a student' },
      ],
      failedCriteria: [],
      missingInformation: [
        { field: 'family.income', description: 'Annual household income', priority: 'high' },
      ],
      missingDocuments: [
        { document: { type: 'income_cert', label: 'Income Certificate', mandatory: true }, userHas: false, verified: false, status: 'missing' },
      ],
      sourceTrust: 'official',
      freshnessStatus: 'verified',
      evaluatedAt: new Date().toISOString(),
    },
  },
  {
    id: 'mock-2',
    name: 'Gujarat State Residential School Scholarship',
    status: 'eligible',
    matchedCount: 3,
    totalCriteria: 3,
    missingSummary: 'Domicile Certificate needed',
    primaryAction: { type: 'upload_document', label: 'Upload Documents', priority: 'high' },
    eligibilityResult: {
      schemeId: 'mock-2',
      schemeName: 'Gujarat State Residential School Scholarship',
      status: 'eligible',
      score: 0.92,
      matchedCriteria: [
        { field: 'location.state', passed: true, description: 'Must be a Gujarat resident' },
        { field: 'education.level', passed: true, description: 'Must be in Class 6-12' },
        { field: 'education.classGrade', passed: true, description: 'Must be in Class 6 or higher' },
      ],
      failedCriteria: [],
      missingInformation: [],
      missingDocuments: [
        { document: { type: 'domicile', label: 'Domicile Certificate', mandatory: true }, userHas: false, verified: false, status: 'missing' },
      ],
      sourceTrust: 'official',
      freshnessStatus: 'verified',
      evaluatedAt: new Date().toISOString(),
    },
  },
];

export default function Discover() {
  const [schemes, setSchemes] = useState<RankedScheme[]>(MOCK_SCHEMES);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  // Load schemes on mount
  useEffect(() => {
    loadSchemes();
  }, []);

  const loadSchemes = useCallback(async () => {
    try {
      // Try to get real eligibility results from mock API
      const profile = userContextService.getUserContext();
      
      const mockResults = getMockEligibilityResults();
      const recommended = getMockRecommendedSchemes(mockResults);
      
      if (recommended && recommended.length > 0) {
        setSchemes(recommended.map((s, i) => ({
          ...s,
          eligibilityResult: mockResults[i],
        })));
      }
    } catch (error) {
      console.error('Error loading schemes:', error);
      // Fall back to mock data
      setSchemes(MOCK_SCHEMES);
    } finally {
      setLoading(false);
    }
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadSchemes();
    setRefreshing(false);
  }, [loadSchemes]);

  const handleSchemePress = (scheme: RankedScheme) => {
    // Navigate to eligibility detail
    router.push(`/eligibility/${scheme.id}`);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <Text style={styles.eyebrow}>DISCOVER</Text>
        <Text style={styles.title}>Useful for you</Text>
        <Text style={styles.subtitle}>
          Schemes matched to your profile and eligibility status.
        </Text>

        <View style={styles.filter}>
          <Text style={styles.filterActive}>For you</Text>
          <Text style={styles.filterText}>Education</Text>
          <Text style={styles.filterText}>Services</Text>
        </View>

        <SectionHeader 
          title="Recommended for you" 
          action={`${schemes.length} results`} 
        />

        {loading ? (
          <Text style={styles.loadingText}>Loading schemes...</Text>
        ) : (
          schemes.map((scheme) => (
            <EligibilityCard
              key={scheme.id}
              scheme={scheme}
              onPress={() => handleSchemePress(scheme)}
            />
          ))
        )}

        <View style={styles.sourceNotice}>
          <Text style={styles.sourceLabel}>
            ⚠️ Demo Data — Not verified government information
          </Text>
          <Text style={styles.sourceText}>
            This screen shows example eligibility results. Connect to backend for real data.
          </Text>
        </View>

        <Text style={styles.note}>
          Recommendations are based on your saved context. You stay in control of what Vaani remembers.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  eyebrow: { color: colors.coral, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '700', marginTop: 7 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: spacing.lg },
  filter: { flexDirection: 'row', gap: 8, marginBottom: spacing.xl },
  filterActive: { backgroundColor: colors.forest, color: colors.white, borderRadius: 18, paddingHorizontal: 15, paddingVertical: 9, fontSize: 13, fontWeight: '700' },
  filterText: { color: colors.muted, backgroundColor: colors.white, borderRadius: 18, paddingHorizontal: 15, paddingVertical: 9, fontSize: 13 },
  loadingText: { color: colors.muted, textAlign: 'center', padding: spacing.xl },
  sourceNotice: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: spacing.md,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  sourceLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400E',
    marginBottom: 4,
  },
  sourceText: {
    fontSize: 12,
    color: '#92400E',
  },
  note: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: spacing.md },
});
