/**
 * ProgressiveDisclosureService Tests - Phase 16
 */

import { ProgressiveDisclosureService } from '../services/intelligence/ProgressiveDisclosureService';

describe('ProgressiveDisclosureService', () => {
  let service: ProgressiveDisclosureService;

  beforeEach(() => {
    service = new ProgressiveDisclosureService();
  });

  const mockEligibility = {
    schemeId: 'test-scheme',
    schemeName: 'Test Scholarship',
    status: 'incomplete' as const,
    score: 0.6,
    matchedCriteria: [
      { field: 'education', passed: true, description: 'Currently enrolled in Class 10' },
      { field: 'nationality', passed: true, description: 'Indian Citizen' },
    ],
    failedCriteria: [
      { field: 'income', passed: false, description: 'Family income below threshold' },
    ],
    missingInformation: [],
    missingDocuments: [
      { document: { type: 'income_cert', label: 'Income Certificate', mandatory: true }, userHas: false, verified: false, status: 'missing' as const },
    ],
    sourceTrust: 'official' as const,
    freshnessStatus: 'verified' as const,
    evaluatedAt: new Date().toISOString(),
  };

  describe('discloseEligibility', () => {
    it('should return level 1 simple status message in Hindi', () => {
      const result = service.discloseEligibility(mockEligibility, 1, 'hi');

      expect(result.currentLevel).toBe(1);
      expect(result.content).toContain('अधूरी');
      expect(result.hasMoreLevels).toBe(true);
      expect(result.nextLevel).toBe(2);
    });

    it('should return level 1 simple status message in Gujarati', () => {
      const result = service.discloseEligibility(mockEligibility, 1, 'gu');

      expect(result.currentLevel).toBe(1);
      expect(result.content).toContain('અધૂરી');
    });

    it('should return level 2 with matched count in English', () => {
      const result = service.discloseEligibility(mockEligibility, 2, 'en');

      expect(result.currentLevel).toBe(2);
      expect(result.content).toContain('2');
      expect(result.content).toContain('3');
    });

    it('should return level 3 with missing documents', () => {
      const result = service.discloseEligibility(mockEligibility, 3, 'en');

      expect(result.currentLevel).toBe(3);
      expect(result.content).toContain('Income Certificate');
    });

    it('should return level 4 with source information', () => {
      const result = service.discloseEligibility(mockEligibility, 4, 'en');

      expect(result.currentLevel).toBe(4);
      expect(result.content).toContain('Official');
      expect(result.content).toContain('verified');
    });

    it('should return level 5 same as level 4', () => {
      const level4 = service.discloseEligibility(mockEligibility, 4, 'en');
      const level5 = service.discloseEligibility(mockEligibility, 5, 'en');

      expect(level5.content).toBe(level4.content);
    });

    it('should show eligible message when status is eligible', () => {
      const eligibleEligibility = { ...mockEligibility, status: 'eligible' as const };
      const result = service.discloseEligibility(eligibleEligibility, 1, 'en');

      expect(result.content).toContain('eligible');
    });

    it('should show likely eligible message when status is likely_eligible', () => {
      const likelyEligibility = { ...mockEligibility, status: 'likely_eligible' as const };
      const result = service.discloseEligibility(likelyEligibility, 1, 'en');

      expect(result.content).toContain('likely');
    });
  });

  describe('getContentAtLevel', () => {
    it('should return level 1 content', () => {
      const content = {
        level1: 'Simple answer',
        level2: 'Why answer',
        level3: 'Requirements',
      };

      const result = service.getContentAtLevel(content, 1);
      expect(result).toBe('Simple answer');
    });

    it('should fall back to level 1 when higher level is missing', () => {
      const content = {
        level1: 'Simple answer',
      };

      const result = service.getContentAtLevel(content, 3);
      expect(result).toBe('Simple answer');
    });

    it('should return highest available level', () => {
      const content = {
        level1: 'L1',
        level2: 'L2',
        level3: 'L3',
      };

      expect(service.getContentAtLevel(content, 3)).toBe('L3');
      expect(service.getContentAtLevel(content, 4)).toBe('L3');
      expect(service.getContentAtLevel(content, 5)).toBe('L3');
    });
  });

  describe('getNextLevel', () => {
    it('should return next level', () => {
      expect(service.getNextLevel(1)).toBe(2);
      expect(service.getNextLevel(2)).toBe(3);
      expect(service.getNextLevel(4)).toBe(5);
    });

    it('should return undefined for level 5', () => {
      expect(service.getNextLevel(5)).toBeUndefined();
    });
  });

  describe('getNextLevelLabel', () => {
    it('should return correct labels for each level transition', () => {
      const label1 = service.getNextLevelLabel(1, 'en');
      expect(label1?.label).toBe('Why?');

      const label2 = service.getNextLevelLabel(2, 'en');
      expect(label2?.label).toBe('Requirements');

      const label3 = service.getNextLevelLabel(3, 'en');
      expect(label3?.label).toBe('View Sources');
    });

    it('should return Hindi labels for Hindi language', () => {
      const label = service.getNextLevelLabel(1, 'hi');
      expect(label?.labelHi).toBe('क्यों?');
    });

    it('should return Gujarati labels for Gujarati language', () => {
      const label = service.getNextLevelLabel(1, 'gu');
      expect(label?.labelGu).toBe('શું છે?');
    });

    it('should return undefined for level 5', () => {
      const label = service.getNextLevelLabel(5, 'en');
      expect(label).toBeUndefined();
    });
  });

  describe('discloseScheme', () => {
    const mockScheme = {
      id: 'scheme-1',
      name: 'Test Scholarship',
      status: 'incomplete' as const,
      matchedCount: 2,
      totalCriteria: 4,
      missingSummary: 'Missing income certificate',
      primaryAction: { type: 'provide_information' as const, label: 'Provide Info', priority: 'high' as const },
      eligibilityResult: mockEligibility,
    };

    it('should return scheme name at level 1', () => {
      const result = service.discloseScheme(mockScheme, 1, 'en');

      expect(result.currentLevel).toBe(1);
      expect(result.content).toBe('Test Scholarship');
    });

    it('should return scheme name and summary at level 2', () => {
      const result = service.discloseScheme(mockScheme, 2, 'en');

      expect(result.currentLevel).toBe(2);
      expect(result.content).toContain('Test Scholarship');
      expect(result.content).toContain('Missing income certificate');
    });

    it('should return full details at level 3', () => {
      const result = service.discloseScheme(mockScheme, 3, 'en');

      expect(result.content).toContain('2 of 4');
      expect(result.content).toContain('Missing income certificate');
    });
  });

  describe('getSimplifiedLabel', () => {
    it('should simplify eligibility criteria', () => {
      const result = service.getSimplifiedLabel('eligibility criteria', 'en');
      expect(result).toBe('Who can get this?');
    });

    it('should simplify required documents', () => {
      const result = service.getSimplifiedLabel('required documents', 'hi');
      expect(result).toBe('कौन से कागज चाहिए');
    });

    it('should simplify in Gujarati', () => {
      const result = service.getSimplifiedLabel('deadline', 'gu');
      expect(result).toBe('છેલ્લી તારીખ');
    });

    it('should return original term if not in map', () => {
      const result = service.getSimplifiedLabel('some random term', 'en');
      expect(result).toBe('some random term');
    });
  });

  describe('getEligibilitySummary', () => {
    it('should return complete summary in English', () => {
      const summary = service.getEligibilitySummary(mockEligibility, 'en');

      expect(summary.summary).toContain('Incomplete');
      expect(summary.requirements?.matched).toContain('Currently enrolled in Class 10');
      expect(summary.requirements?.total).toBe(3);
      expect(summary.nextDocument).toBe('Income Certificate');
    });

    it('should return complete summary in Hindi', () => {
      const summary = service.getEligibilitySummary(mockEligibility, 'hi');

      expect(summary.summaryHi).toBeDefined();
      expect(summary.nextDocumentHi).toBe('Income Certificate');
    });

    it('should include technical score', () => {
      const summary = service.getEligibilitySummary(mockEligibility, 'en');

      expect(summary.technicalScore).toBe(0.6);
    });
  });
});
