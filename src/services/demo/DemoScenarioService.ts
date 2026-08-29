/**
 * Demo Scenario Service - Phase 16
 * 
 * Orchestrates the complete hackathon demo journey with deterministic state.
 * Demo mode is clearly isolated from production behavior.
 */

import { router } from 'expo-router';
import type { LanguageCode, RankedScheme, EligibilityResult } from '../../types';
import type { ApplicationDraft } from '../../features/applications';

// Demo scenario steps
export type DemoStep = 
  | 'INITIAL'
  | 'SCHOLARSHIP_ASKED'
  | 'ELIGIBILITY_EXPLAINED'
  | 'INCOME_MISSING'
  | 'INCOME_DOCUMENT_UPLOADED'
  | 'INCOME_EXTRACTED'
  | 'INCOME_CONFIRMED'
  | 'ELIGIBILITY_REEVALUATED'
  | 'NEXT_DOCUMENT_RECOMMENDED'
  | 'APPLICATION_PREPARING'
  | 'APPLICATION_PREPARED'
  | 'COMPLETE';

export interface DemoScenarioState {
  currentStep: DemoStep;
  language: LanguageCode;
  selectedScheme?: RankedScheme;
  eligibilityBefore?: EligibilityResult;
  eligibilityAfter?: EligibilityResult;
  extractedIncome?: number;
  confirmedIncome?: number;
  pendingDocumentId?: string;
  applicationDraftId?: string;
  startedAt: Date;
  lastUpdatedAt: Date;
}

export interface DemoScenarioConfig {
  scenarioId: string;
  description: string;
  estimatedDuration: string;
  steps: DemoStep[];
  resetState: () => void;
}

// Demo user context (clearly labeled as DEMO)
const DEMO_USER_CONTEXT = {
  name: 'Demo User',
  hasProfile: true,
  documents: ['aadhar_card'],
  missingDocuments: ['income_certificate', 'caste_certificate'],
  location: 'Gujarat',
  occupation: 'Student',
};

// Demo scheme data
const DEMO_SCHEME: RankedScheme = {
  id: 'demo-scholarship-2024',
  name: 'National Scholarship Portal - Pre-Matric',
  status: 'incomplete',
  matchedCount: 3,
  totalCriteria: 5,
  missingSummary: 'Missing income and caste information',
  primaryAction: {
    type: 'provide_information',
    label: 'Provide Income Information',
    priority: 'high',
  },
  eligibilityResult: {
    schemeId: 'demo-scholarship-2024',
    schemeName: 'National Scholarship Portal - Pre-Matric',
    status: 'incomplete',
    score: 0.6,
    matchedCriteria: [
      { field: 'education_level', passed: true, description: 'Currently enrolled in Class 10' },
      { field: 'nationality', passed: true, description: 'Indian Citizen' },
      { field: 'institution', passed: true, description: 'Government/Local body school' },
    ],
    failedCriteria: [],
    missingInformation: [
      { field: 'annual_income', description: 'Annual Family Income', priority: 'high' },
      { field: 'caste', description: 'Caste Category', priority: 'high' },
    ],
    missingDocuments: [
      { document: { type: 'income_certificate', label: 'Income Certificate', mandatory: true }, userHas: false, verified: false, status: 'missing' },
      { document: { type: 'caste_certificate', label: 'Caste Certificate', mandatory: true }, userHas: false, verified: false, status: 'missing' },
    ],
    sourceTrust: 'demo',
    freshnessStatus: 'demo',
    evaluatedAt: new Date().toISOString(),
  },
};

class DemoScenarioService {
  private state: DemoScenarioState = {
    currentStep: 'INITIAL',
    language: 'hi',
    startedAt: new Date(),
    lastUpdatedAt: new Date(),
  };

  private listeners: Set<(state: DemoScenarioState) => void> = new Set();
  private isDemoMode = false;

  /**
   * Subscribe to state changes
   */
  subscribe(listener: (state: DemoScenarioState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Notify listeners of state change
   */
  private notify(): void {
    this.state.lastUpdatedAt = new Date();
    this.listeners.forEach(listener => listener({ ...this.state }));
  }

  /**
   * Check if demo mode is active
   */
  isActive(): boolean {
    return this.isDemoMode;
  }

  /**
   * Start demo mode
   */
  start(language: LanguageCode = 'hi'): void {
    this.isDemoMode = true;
    this.state = {
      currentStep: 'INITIAL',
      language,
      startedAt: new Date(),
      lastUpdatedAt: new Date(),
    };
    this.notify();
  }

  /**
   * Get current state
   */
  getState(): DemoScenarioState {
    return { ...this.state };
  }

  /**
   * Get demo user context (clearly labeled as DEMO)
   */
  getDemoUserContext(): typeof DEMO_USER_CONTEXT {
    return { ...DEMO_USER_CONTEXT };
  }

  /**
   * Get demo scheme data (clearly labeled as DEMO)
   */
  getDemoScheme(): RankedScheme {
    return { 
      ...DEMO_SCHEME,
      eligibilityResult: DEMO_SCHEME.eligibilityResult ? { ...DEMO_SCHEME.eligibilityResult } : undefined,
    };
  }

  /**
   * Step 1: User asks about scholarship
   */
  onScholarshipAsked(language: LanguageCode): void {
    this.state = {
      ...this.state,
      currentStep: 'SCHOLARSHIP_ASKED',
      language,
      selectedScheme: this.getDemoScheme(),
    };
    this.notify();
  }

  /**
   * Step 2: Eligibility explained
   */
  onEligibilityExplained(eligibility: EligibilityResult): void {
    this.state = {
      ...this.state,
      currentStep: 'ELIGIBILITY_EXPLAINED',
      eligibilityBefore: eligibility,
      selectedScheme: {
        ...this.state.selectedScheme!,
        eligibilityResult: eligibility,
        status: eligibility.status as 'eligible' | 'likely_eligible' | 'not_eligible' | 'incomplete' | 'unknown',
      },
    };
    this.notify();
  }

  /**
   * Step 3: Show missing income information
   */
  onIncomeMissing(): void {
    this.state = {
      ...this.state,
      currentStep: 'INCOME_MISSING',
    };
    this.notify();
  }

  /**
   * Step 4: Income document uploaded
   */
  onIncomeDocumentUploaded(documentId: string): void {
    this.state = {
      ...this.state,
      currentStep: 'INCOME_DOCUMENT_UPLOADED',
      pendingDocumentId: documentId,
    };
    this.notify();
  }

  /**
   * Step 5: Income extracted (mock OCR)
   */
  onIncomeExtracted(income: number): void {
    this.state = {
      ...this.state,
      currentStep: 'INCOME_EXTRACTED',
      extractedIncome: income,
    };
    this.notify();
  }

  /**
   * Step 6: User confirms extracted income
   */
  onIncomeConfirmed(income: number): void {
    this.state = {
      ...this.state,
      currentStep: 'INCOME_CONFIRMED',
      confirmedIncome: income,
    };
    this.notify();
  }

  /**
   * Step 7: Eligibility re-evaluated with new data
   */
  onEligibilityReevaluated(eligibilityAfter: EligibilityResult): void {
    // Create before state from current eligibility
    const eligibilityBefore = this.state.eligibilityBefore || DEMO_SCHEME.eligibilityResult!;

    this.state = {
      ...this.state,
      currentStep: 'ELIGIBILITY_REEVALUATED',
      eligibilityBefore,
      eligibilityAfter,
      selectedScheme: {
        ...this.state.selectedScheme!,
        eligibilityResult: eligibilityAfter,
        status: eligibilityAfter.status as 'eligible' | 'likely_eligible' | 'not_eligible' | 'incomplete' | 'unknown',
        matchedCount: eligibilityAfter.matchedCriteria.length,
        totalCriteria: eligibilityAfter.matchedCriteria.length + eligibilityAfter.failedCriteria.length,
      },
    };
    this.notify();
  }

  /**
   * Step 8: Next document recommended
   */
  onNextDocumentRecommended(): void {
    this.state = {
      ...this.state,
      currentStep: 'NEXT_DOCUMENT_RECOMMENDED',
    };
    this.notify();
  }

  /**
   * Step 9: Application preparing
   */
  onApplicationPreparing(): void {
    this.state = {
      ...this.state,
      currentStep: 'APPLICATION_PREPARING',
    };
    this.notify();
  }

  /**
   * Step 10: Application prepared
   */
  onApplicationPrepared(draftId: string): void {
    this.state = {
      ...this.state,
      currentStep: 'APPLICATION_PREPARED',
      applicationDraftId: draftId,
    };
    this.notify();
  }

  /**
   * Complete the demo
   */
  complete(): void {
    this.state = {
      ...this.state,
      currentStep: 'COMPLETE',
    };
    this.notify();
  }

  /**
   * Reset demo to initial state
   */
  reset(): void {
    this.state = {
      currentStep: 'INITIAL',
      language: this.state.language,
      startedAt: new Date(),
      lastUpdatedAt: new Date(),
    };
    this.isDemoMode = false;
    this.notify();
  }

  /**
   * Get demo scenario config
   */
  getScenarioConfig(): DemoScenarioConfig {
    return {
      scenarioId: 'demo-income-scholarship',
      description: 'Complete income document → eligibility change → application preparation journey',
      estimatedDuration: '5-7 minutes',
      steps: ['INITIAL', 'SCHOLARSHIP_ASKED', 'ELIGIBILITY_EXPLAINED', 'INCOME_MISSING', 'INCOME_DOCUMENT_UPLOADED', 'INCOME_EXTRACTED', 'INCOME_CONFIRMED', 'ELIGIBILITY_REEVALUATED', 'NEXT_DOCUMENT_RECOMMENDED', 'APPLICATION_PREPARING', 'APPLICATION_PREPARED', 'COMPLETE'],
      resetState: () => this.reset(),
    };
  }

  /**
   * Get step label for current step
   */
  getStepLabel(step: DemoStep, lang: LanguageCode): string {
    const labels: Record<DemoStep, Partial<Record<LanguageCode, string>>> = {
      'INITIAL': { en: 'Starting Demo', hi: 'डेमो शुरू हो रहा है', gu: 'ડેમો શરૂ થઈ રહ્યો છે' },
      'SCHOLARSHIP_ASKED': { en: 'Scholarship Request', hi: 'छात्रवृत्ति पूछताछ', gu: 'શિષ્યવૃત્તિ પૂછપરછ' },
      'ELIGIBILITY_EXPLAINED': { en: 'Eligibility Check', hi: 'पात्रता जांच', gu: 'પાત્રતા તપાસ' },
      'INCOME_MISSING': { en: 'Income Missing', hi: 'आय जानकारी अधूरी', gu: 'આવક માહિતી અધૂરી' },
      'INCOME_DOCUMENT_UPLOADED': { en: 'Document Uploaded', hi: 'दस्तावेज़ अपलोड', gu: 'દસ્તાવેજ અપલોડ' },
      'INCOME_EXTRACTED': { en: 'Information Extracted', hi: 'जानकारी निकाली', gu: 'માહિતી કાઢવામાં આવી' },
      'INCOME_CONFIRMED': { en: 'Information Confirmed', hi: 'जानकारी की पुष्टि', gu: 'માહિતીની પુષ્ટિ' },
      'ELIGIBILITY_REEVALUATED': { en: 'Eligibility Updated', hi: 'पात्रता अपडेट', gu: 'પાત્રતા અપડેટ' },
      'NEXT_DOCUMENT_RECOMMENDED': { en: 'Next Step Shown', hi: 'अगला कदम दिखाया', gu: 'આગામી પગલું બતાવ્યું' },
      'APPLICATION_PREPARING': { en: 'Application Preparing', hi: 'आवेदन तैयार', gu: 'અરજી તૈયાર' },
      'APPLICATION_PREPARED': { en: 'Application Ready', hi: 'आवेदन तैयार', gu: 'અરજી તૈયાર' },
      'COMPLETE': { en: 'Demo Complete', hi: 'डेमो पूर्ण', gu: 'ડેમો પૂર્ણ' },
    };

    return labels[step]?.[lang] || labels[step]?.en || step;
  }

  /**
   * Get demo loading messages
   */
  getLoadingMessage(step: DemoStep, lang: LanguageCode): string {
    const messages: Record<DemoStep, Partial<Record<LanguageCode, string>>> = {
      'INITIAL': { en: 'Starting demo...', hi: 'डेमो शुरू हो रहा है...', gu: 'ડેમો શરૂ થઈ રહ્યો છે...' },
      'SCHOLARSHIP_ASKED': { en: 'Finding scholarships...', hi: 'छात्रवृत्ति खोज रहे हैं...', gu: 'શિષ્યવૃત્તિ શોધી રહ્યા છીએ...' },
      'ELIGIBILITY_EXPLAINED': { en: 'Checking eligibility...', hi: 'पात्रता जांच रहे हैं...', gu: 'પાત્રતા તપાસી રહ્યા છીએ...' },
      'INCOME_MISSING': { en: 'Finding missing information...', hi: 'अधूरी जानकारी ढूंढ रहे हैं...', gu: 'અધૂરી માહિતી શોધી રહ્યા છીએ...' },
      'INCOME_DOCUMENT_UPLOADED': { en: 'Document received...', hi: 'दस्तावेज़ मिल गया...', gu: 'દસ્તાવેજ મળ્યો...' },
      'INCOME_EXTRACTED': { en: 'Reading document...', hi: 'दस्तावेज़ पढ़ रहे हैं...', gu: 'દસ્તાવેજ વાંચી રહ્યા છીએ...' },
      'INCOME_CONFIRMED': { en: 'Information saved...', hi: 'जानकारी सेव हो रही है...', gu: 'માહિતી સંગ્રહાઈ રહી છે...' },
      'ELIGIBILITY_REEVALUATED': { en: 'Updating eligibility...', hi: 'पात्रता अपडेट हो रही है...', gu: 'પાત્રતા અપડેટ થઈ રહી છે...' },
      'NEXT_DOCUMENT_RECOMMENDED': { en: 'Finding next steps...', hi: 'अगले कदम ढूंढ रहे हैं...', gu: 'આગામી પગલાં શોધી રહ્યા છીએ...' },
      'APPLICATION_PREPARING': { en: 'Preparing application...', hi: 'आवेदन तैयार हो रहा है...', gu: 'અરજી તૈયાર થઈ રહી છે...' },
      'APPLICATION_PREPARED': { en: 'Application ready!', hi: 'आवेदन तैयार है!', gu: 'અરજી તૈયાર છે!' },
      'COMPLETE': { en: 'Done!', hi: 'हो गया!', gu: 'થઈ ગયું!' },
    };

    return messages[step]?.[lang] || messages[step]?.en || 'Loading...';
  }

  /**
   * Get eligibility change summary for "What Changed?" moment
   */
  getEligibilityChangeSummary(): {
    before: { status: string; matchedCount: number; totalCriteria: number };
    after: { status: string; matchedCount: number; totalCriteria: number };
    newlyMatched: string[];
    newlyUnmatched: string[];
    nextDocument?: string;
    nextDocumentHi?: string;
    nextDocumentGu?: string;
  } | null {
    const { eligibilityBefore, eligibilityAfter } = this.state;

    if (!eligibilityBefore || !eligibilityAfter) {
      return null;
    }

    // Find newly matched criteria
    const beforeFields = new Set(eligibilityBefore.matchedCriteria.map(c => c.field));
    const afterFields = new Set(eligibilityAfter.matchedCriteria.map(c => c.field));
    const newlyMatched = eligibilityAfter.matchedCriteria
      .filter(c => !beforeFields.has(c.field))
      .map(c => c.description || c.field);

    // Find newly unmatched criteria
    const newlyUnmatched = eligibilityBefore.matchedCriteria
      .filter(c => !afterFields.has(c.field))
      .map(c => c.description || c.field);

    // Find next document
    const nextDoc = eligibilityAfter.missingDocuments.find(d => d.document.mandatory);

    return {
      before: {
        status: eligibilityBefore.status,
        matchedCount: eligibilityBefore.matchedCriteria.length,
        totalCriteria: eligibilityBefore.matchedCriteria.length + eligibilityBefore.failedCriteria.length,
      },
      after: {
        status: eligibilityAfter.status,
        matchedCount: eligibilityAfter.matchedCriteria.length,
        totalCriteria: eligibilityAfter.matchedCriteria.length + eligibilityAfter.failedCriteria.length,
      },
      newlyMatched,
      newlyUnmatched,
      nextDocument: nextDoc?.document.label,
      nextDocumentHi: nextDoc?.document.label,
      nextDocumentGu: nextDoc?.document.label,
    };
  }

  /**
   * Get navigation target for current step
   */
  getNavigationTarget(): string | null {
    switch (this.state.currentStep) {
      case 'INITIAL':
        return '/';
      case 'SCHOLARSHIP_ASKED':
      case 'ELIGIBILITY_EXPLAINED':
        return '/discover';
      case 'INCOME_MISSING':
        return '/chat';
      case 'INCOME_DOCUMENT_UPLOADED':
      case 'INCOME_EXTRACTED':
      case 'INCOME_CONFIRMED':
        return '/documents';
      case 'ELIGIBILITY_REEVALUATED':
        return '/chat';
      case 'NEXT_DOCUMENT_RECOMMENDED':
        return '/discover';
      case 'APPLICATION_PREPARING':
      case 'APPLICATION_PREPARED':
        return '/actions';
      case 'COMPLETE':
        return '/';
      default:
        return null;
    }
  }

  /**
   * Navigate to the appropriate screen for current step
   */
  navigateToCurrentScreen(): void {
    const target = this.getNavigationTarget();
    if (target) {
      router.push(target);
    }
  }
}

// Singleton instance
export const demoScenarioService = new DemoScenarioService();

export default demoScenarioService;
