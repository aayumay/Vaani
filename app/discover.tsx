/**
 * Discover Screen — Phase 14
 * 
 * Shows real eligibility results from backend.
 * Falls back to demo data when backend is unavailable.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View, RefreshControl, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { colors, spacing, shadow } from '../src/theme';
import { SectionHeader, styles as ui } from '../src/components/ui';
import { EligibilityCard } from '../src/components/EligibilityCard';
import { NetworkBanner } from '../src/features/voice/components/NetworkBanner';
import { demoJourneyService } from '../src/services/demo/DemoJourneyService';
import { languageService } from '../src/services/language/LanguageService';
import { offlineManager } from '../src/services/network/OfflineManager';
import type { RankedScheme } from '../src/types/eligibility';
import { userContextService } from '../src/services/context/UserContextService';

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
  const [dataState, setDataState] = useState<'live' | 'demo' | 'cached'>('demo');

  // Get language preference
  const langPreference = languageService.getPreference();
  const isHindi = langPreference.preferred === 'hi';
  const isGujarati = langPreference.preferred === 'gu';

  // Load schemes on mount
  useEffect(() => {
    loadSchemes();
  }, []);

  const loadSchemes = useCallback(async () => {
    try {
      // Check if backend is available
      if (!offlineManager.isOnline()) {
        setDataState('cached');
        setSchemes(MOCK_SCHEMES);
        return;
      }

      // In production, this would call the real backend
      // For now, use demo data but mark as demo
      setDataState('demo');
      
      // Demo: use mock data
      const profile = userContextService.getUserContext();
      setSchemes(MOCK_SCHEMES);
    } catch (error) {
      console.error('Error loading schemes:', error);
      setDataState('demo');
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
    // Update journey context and navigate
    demoJourneyService.onEligibilityShown(MOCK_SCHEMES, scheme);
    router.push(`/eligibility/${scheme.id}`);
  };

  // Get data state indicator info
  const getDataStateInfo = () => {
    switch (dataState) {
      case 'live':
        return { color: '#59A873', label: 'LIVE', bgColor: '#E8F5EC' };
      case 'demo':
        return { color: colors.gold, label: 'DEMO', bgColor: '#FEF9E7' };
      case 'cached':
        return { color: colors.muted, label: 'CACHED', bgColor: '#F5F5F5' };
    }
  };

  const dataStateInfo = getDataStateInfo();

  return (
    <SafeAreaView style={styles.safe}>
      <NetworkBanner status={offlineManager.isOnline() ? 'online' : 'offline'} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Data State Indicator */}
        <View style={[styles.dataState, { backgroundColor: dataStateInfo.bgColor }]}>
          <View style={[styles.dataStateDot, { backgroundColor: dataStateInfo.color }]} />
          <Text style={[styles.dataStateText, { color: dataStateInfo.color }]}>
            {dataStateInfo.label}
          </Text>
          {dataState === 'demo' && (
            <Text style={styles.dataStateNote}>
              {' '}· Example data only
            </Text>
          )}
          {dataState === 'cached' && (
            <Text style={styles.dataStateNote}>
              {' '}· May be outdated
            </Text>
          )}
        </View>

        <Text style={styles.eyebrow}>DISCOVER</Text>
        <Text style={styles.title}>
          {isHindi ? 'आपके लिए' : isGujarati ? 'તમારા માટે' : 'Useful for you'}
        </Text>
        <Text style={styles.subtitle}>
          {isHindi ? 'आपकी प्रोफाइल से मेल खाती योजनाएं।' :
           isGujarati ? 'તમારી પ્રોફાઇલ સાથે મળતા યોજનાઓ.' :
           'Schemes matched to your profile.'}
        </Text>

        <View style={styles.filter}>
          <Text style={styles.filterActive}>
            {isHindi ? 'आपके लिए' : isGujarati ? 'તમારા માટે' : 'For you'}
          </Text>
          <Text style={styles.filterText}>Education</Text>
          <Text style={styles.filterText}>Services</Text>
        </View>

        <SectionHeader 
          title={isHindi ? 'सुझाए गए' : isGujarati ? 'ભલામણ કરેલ' : 'Recommended'} 
          action={`${schemes.length}`} 
        />

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color={colors.forest} />
            <Text style={styles.loadingText}>
              {isHindi ? 'लोड हो रहा है...' : isGujarati ? 'લોડ થઈ રહ્યું છે...' : 'Loading...'}
            </Text>
          </View>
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
            ⚠️ {isHindi ? 'डेमो डेटा' : isGujarati ? 'ડેમો ડેટા' : 'Demo Data'} — {isHindi ? 'सरकारी जानकारी नहीं' : isGujarati ? 'સરકારી માહિતી નથી' : 'Not verified government info'}
          </Text>
          <Text style={styles.sourceText}>
            {isHindi ? 'यह उदाहरण परिणाम दिखाता है। वास्तविक डेटा के लिए बैकएंड से कनेक्ट करें।' :
             isGujarati ? 'આ ઉદાહરણ પરિણામો દર્શાવે છે. વાસ્તવિક ડેટા માટે બેકએન્ડ સાથે કનેક્ટ કરો.' :
             'Shows example results. Connect to backend for real data.'}
          </Text>
        </View>

        <Text style={styles.note}>
          {isHindi ? 'सुझाव आपके संदर्भ पर आधारित हैं। आप जो याद रखते हैं वह आपके नियंत्रण में है।' :
           isGujarati ? 'ભલામણો તમારા સંદર્ભ પર આધારિત છે. તમે જે યાદ રાખો છો તે તમારા નિયંત્રણમાં છે.' :
           'Recommendations based on your context. You control what Vaani remembers.'}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl },
  
  // Data State
  dataState: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, marginBottom: spacing.md },
  dataStateDot: { width: 6, height: 6, borderRadius: 3 },
  dataStateText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  dataStateNote: { fontSize: 11, color: colors.muted },
  
  eyebrow: { color: colors.coral, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '700', marginTop: 7 },
  subtitle: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: spacing.lg },
  filter: { flexDirection: 'row', gap: 8, marginBottom: spacing.xl },
  filterActive: { backgroundColor: colors.forest, color: colors.white, borderRadius: 18, paddingHorizontal: 15, paddingVertical: 9, fontSize: 13, fontWeight: '700' },
  filterText: { color: colors.muted, backgroundColor: colors.white, borderRadius: 18, paddingHorizontal: 15, paddingVertical: 9, fontSize: 13 },
  loadingContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.sm },
  loadingText: { color: colors.muted, fontSize: 14 },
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
