/**
 * DemoScenarioService Tests - Phase 16
 */

import { DemoScenarioService } from '../services/demo/DemoScenarioService';

describe('DemoScenarioService', () => {
  let service: DemoScenarioService;

  beforeEach(() => {
    service = new DemoScenarioService();
  });

  describe('start and reset', () => {
    it('should start demo mode', () => {
      service.start('hi');
      expect(service.isActive()).toBe(true);
    });

    it('should reset demo state', () => {
      service.start('hi');
      service.reset();
      expect(service.isActive()).toBe(false);
    });
  });

  describe('demo scenario flow', () => {
    it('should transition through scholarship asked step', () => {
      service.start('hi');
      service.onScholarshipAsked('en');

      const state = service.getState();
      expect(state.currentStep).toBe('SCHOLARSHIP_ASKED');
      expect(state.selectedScheme).toBeDefined();
    });

    it('should transition through eligibility explained step', () => {
      service.start('hi');
      service.onScholarshipAsked('en');

      const mockEligibility = {
        schemeId: 'demo-1',
        schemeName: 'Test Scheme',
        status: 'incomplete' as const,
        score: 0.5,
        matchedCriteria: [],
        failedCriteria: [],
        missingInformation: [],
        missingDocuments: [],
        sourceTrust: 'demo' as const,
        freshnessStatus: 'demo' as const,
        evaluatedAt: new Date().toISOString(),
      };

      service.onEligibilityExplained(mockEligibility);

      const state = service.getState();
      expect(state.currentStep).toBe('ELIGIBILITY_EXPLAINED');
      expect(state.eligibilityBefore).toBeDefined();
    });

    it('should transition through document upload steps', () => {
      service.start('hi');
      service.onScholarshipAsked('en');

      service.onIncomeDocumentUploaded('doc-123');

      const state = service.getState();
      expect(state.currentStep).toBe('INCOME_DOCUMENT_UPLOADED');
      expect(state.pendingDocumentId).toBe('doc-123');
    });

    it('should handle income extraction and confirmation', () => {
      service.start('hi');
      service.onIncomeExtracted(150000);

      let state = service.getState();
      expect(state.extractedIncome).toBe(150000);

      service.onIncomeConfirmed(150000);
      state = service.getState();
      expect(state.confirmedIncome).toBe(150000);
    });

    it('should track eligibility re-evaluation', () => {
      service.start('hi');

      const beforeEligibility = {
        schemeId: 'demo-1',
        schemeName: 'Test Scheme',
        status: 'incomplete' as const,
        score: 0.5,
        matchedCriteria: [{ field: 'edu', passed: false, description: 'Education' }],
        failedCriteria: [{ field: 'income', passed: false, description: 'Income' }],
        missingInformation: [],
        missingDocuments: [],
        sourceTrust: 'demo' as const,
        freshnessStatus: 'demo' as const,
        evaluatedAt: new Date().toISOString(),
      };

      const afterEligibility = {
        ...beforeEligibility,
        status: 'likely_eligible' as const,
        score: 0.8,
        matchedCriteria: [
          { field: 'edu', passed: true, description: 'Education' },
          { field: 'income', passed: true, description: 'Income' },
        ],
        failedCriteria: [],
      };

      service.onEligibilityReevaluated(afterEligibility);

      const state = service.getState();
      expect(state.eligibilityAfter?.status).toBe('likely_eligible');
      expect(state.eligibilityAfter?.matchedCriteria.length).toBe(2);
    });
  });

  describe('step labels', () => {
    it('should return Hindi labels for Hindi language', () => {
      service.start('hi');
      const label = service.getStepLabel('INITIAL', 'hi');
      expect(label).toBe('डेमो शुरू हो रहा है');
    });

    it('should return Gujarati labels for Gujarati language', () => {
      service.start('gu');
      const label = service.getStepLabel('SCHOLARSHIP_ASKED', 'gu');
      expect(label).toBe('શિષ્યવૃત્તિ પૂછપરછ');
    });

    it('should return English labels as fallback', () => {
      service.start('en');
      const label = service.getStepLabel('ELIGIBILITY_EXPLAINED', 'fr');
      expect(label).toBe('Eligibility Check');
    });
  });

  describe('loading messages', () => {
    it('should return appropriate loading messages', () => {
      service.start('hi');
      
      expect(service.getLoadingMessage('INCOME_DOCUMENT_UPLOADED', 'en')).toBe('Document received...');
      expect(service.getLoadingMessage('INCOME_EXTRACTED', 'hi')).toBe('दस्तावेज़ पढ़ रहे हैं...');
      expect(service.getLoadingMessage('ELIGIBILITY_REEVALUATED', 'gu')).toBe('પાત્રતા અપડેટ થઈ રહી છે...');
    });
  });

  describe('eligibility change summary', () => {
    it('should return null when no eligibility data', () => {
      service.start('hi');
      expect(service.getEligibilityChangeSummary()).toBeNull();
    });

    it('should calculate newly matched criteria correctly', () => {
      service.start('hi');

      const beforeEligibility = {
        schemeId: 'demo-1',
        schemeName: 'Test',
        status: 'incomplete' as const,
        score: 0.5,
        matchedCriteria: [],
        failedCriteria: [
          { field: 'income', passed: false, description: 'Income requirement' },
        ],
        missingInformation: [],
        missingDocuments: [],
        sourceTrust: 'demo' as const,
        freshnessStatus: 'demo' as const,
        evaluatedAt: new Date().toISOString(),
      };

      const afterEligibility = {
        ...beforeEligibility,
        status: 'eligible' as const,
        score: 1.0,
        matchedCriteria: [
          { field: 'income', passed: true, description: 'Income requirement' },
        ],
        failedCriteria: [],
      };

      service.onEligibilityReevaluated(afterEligibility);

      const summary = service.getEligibilityChangeSummary();
      expect(summary).not.toBeNull();
      expect(summary!.newlyMatched).toContain('Income requirement');
      expect(summary!.after.status).toBe('eligible');
    });
  });

  describe('navigation targets', () => {
    it('should return correct navigation targets for each step', () => {
      service.start('hi');

      expect(service.getNavigationTarget()).toBe('/');

      service.onScholarshipAsked('en');
      expect(service.getNavigationTarget()).toBe('/discover');

      service.onIncomeMissing();
      expect(service.getNavigationTarget()).toBe('/chat');
    });
  });

  describe('scenario config', () => {
    it('should return valid scenario config', () => {
      const config = service.getScenarioConfig();

      expect(config.scenarioId).toBe('demo-income-scholarship');
      expect(config.description).toBeDefined();
      expect(config.estimatedDuration).toBeDefined();
      expect(config.steps.length).toBeGreaterThan(0);
      expect(typeof config.resetState).toBe('function');
    });
  });
});
