/**
 * Eligibility Detail Screen — Phase 4
 * 
 * Shows detailed eligibility breakdown for a specific scheme.
 * Accessed via /eligibility/[schemeId]
 */

import React from 'react';
import { SafeAreaView, StyleSheet, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { colors, spacing } from '../../src/theme';
import { EligibilityDetail } from '../../src/components/EligibilityDetail';
import type { RankedScheme } from '../../src/types/eligibility';

// Mock data - in production this would be loaded from API
const MOCK_SCHEMES: Record<string, RankedScheme> = {
  'mock-1': {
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
        { document: { type: 'school_id', label: 'School ID / Bonafide Certificate', mandatory: true }, userHas: true, verified: false, status: 'unverified' },
      ],
      sourceTrust: 'official',
      freshnessStatus: 'verified',
      evaluatedAt: new Date().toISOString(),
    },
  },
  'mock-2': {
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
};

export default function EligibilityDetailScreen() {
  const { schemeId } = useLocalSearchParams<{ schemeId: string }>();
  const router = useRouter();

  // Get scheme from mock data
  const scheme = schemeId ? MOCK_SCHEMES[schemeId] : undefined;

  const handleClose = () => {
    router.back();
  };

  const handleProvideInfo = () => {
    // Navigate to profile to provide information
    router.push('/profile');
  };

  const handleUploadDocs = () => {
    // Navigate to documents screen
    router.push('/documents');
  };

  if (!scheme) {
    return (
      <SafeAreaView style={styles.safe}>
        <Stack.Screen options={{ title: 'Scheme Details' }} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <Stack.Screen 
        options={{ 
          title: 'Eligibility Details',
          headerShown: true,
          headerStyle: { backgroundColor: colors.paper },
          headerTintColor: colors.ink,
        }} 
      />
      <EligibilityDetail
        scheme={scheme}
        onClose={handleClose}
        onProvideInfo={handleProvideInfo}
        onUploadDocs={handleUploadDocs}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
});
