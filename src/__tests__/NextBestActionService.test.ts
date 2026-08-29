/**
 * NextBestActionService Tests - Phase 16
 */

import { NextBestActionService } from '../services/intelligence/NextBestActionService';

describe('NextBestActionService', () => {
  let service: NextBestActionService;

  beforeEach(() => {
    service = new NextBestActionService();
  });

  describe('getNextAction', () => {
    it('should recommend upload document when missing documents exist', () => {
      const context = {
        userState: {
          hasDocuments: [],
          missingDocuments: [{
            document: { type: 'income_certificate', label: 'Income Certificate', mandatory: true },
            userHas: false,
            verified: false,
            status: 'missing',
          }],
          missingInformation: [],
          hasProfile: true,
        },
        schemes: [],
        language: 'hi',
      };

      const action = service.getNextAction(context);

      expect(action.action).toBe('UPLOAD_DOCUMENT');
      expect(action.priority).toBe('high');
      expect(action.requiredDocument?.type).toBe('income_certificate');
      expect(action.navigationTarget).toBe('/documents');
    });

    it('should recommend ask for information when missing info has high priority', () => {
      const context = {
        userState: {
          hasDocuments: [],
          missingDocuments: [],
          missingInformation: [{
            field: 'annual_income',
            description: 'Annual Family Income',
            priority: 'high',
          }],
          hasProfile: true,
        },
        schemes: [],
        language: 'en',
      };

      const action = service.getNextAction(context);

      expect(action.action).toBe('ASK_FOR_INFORMATION');
      expect(action.requiredInformation?.field).toBe('annual_income');
      expect(action.navigationTarget).toBe('/chat');
    });

    it('should recommend complete profile when hasProfile is false', () => {
      const context = {
        userState: {
          hasDocuments: [],
          missingDocuments: [],
          missingInformation: [],
          hasProfile: false,
        },
        schemes: [],
        language: 'gu',
      };

      const action = service.getNextAction(context);

      expect(action.action).toBe('COMPLETE_PROFILE');
      expect(action.priority).toBe('high');
      expect(action.navigationTarget).toBe('/profile');
    });

    it('should recommend review document when pendingDocumentId exists', () => {
      const context = {
        userState: {
          hasDocuments: [],
          missingDocuments: [],
          missingInformation: [],
          hasProfile: true,
        },
        schemes: [],
        pendingDocumentId: 'doc-123',
        language: 'hi',
      };

      const action = service.getNextAction(context);

      expect(action.action).toBe('REVIEW_DOCUMENT');
      expect(action.priority).toBe('high');
      expect(action.navigationTarget).toBe('/documents/doc-123');
    });

    it('should recommend prepare application when scheme is eligible', () => {
      const context = {
        userState: {
          hasDocuments: [],
          missingDocuments: [],
          missingInformation: [],
          hasProfile: true,
        },
        schemes: [{
          id: 'scheme-1',
          name: 'Test Scholarship',
          status: 'eligible' as const,
          matchedCount: 5,
          totalCriteria: 5,
          missingSummary: '',
          primaryAction: { type: 'prepare_application' as const, label: 'Apply', priority: 'high' as const },
        }],
        language: 'en',
      };

      const action = service.getNextAction(context);

      expect(action.action).toBe('PREPARE_APPLICATION');
      expect(action.priority).toBe('high');
      expect(action.relatedScheme?.name).toBe('Test Scholarship');
    });

    it('should recommend view eligibility when scheme is incomplete', () => {
      const context = {
        userState: {
          hasDocuments: [],
          missingDocuments: [],
          missingInformation: [],
          hasProfile: true,
        },
        schemes: [{
          id: 'scheme-1',
          name: 'Test Scholarship',
          status: 'incomplete' as const,
          matchedCount: 2,
          totalCriteria: 5,
          missingSummary: 'Missing income information',
          primaryAction: { type: 'provide_information' as const, label: 'Provide Info', priority: 'high' as const },
        }],
        currentScheme: {
          id: 'scheme-1',
          name: 'Test Scholarship',
          status: 'incomplete' as const,
          matchedCount: 2,
          totalCriteria: 5,
          missingSummary: 'Missing income information',
          primaryAction: { type: 'provide_information' as const, label: 'Provide Info', priority: 'high' as const },
        },
        language: 'hi',
      };

      const action = service.getNextAction(context);

      expect(action.action).toBe('VIEW_ELIGIBILITY');
      expect(action.navigationTarget).toBe('/eligibility/scheme-1');
    });

    it('should recommend review application when draft exists but cannot submit', () => {
      const context = {
        userState: {
          hasDocuments: [],
          missingDocuments: [],
          missingInformation: [],
          hasProfile: true,
        },
        schemes: [],
        applicationState: {
          hasDraft: true,
          draftId: 'app-123',
          draftStatus: 'incomplete',
          missingFields: 3,
          missingDocuments: 1,
          canSubmit: false,
        },
        language: 'en',
      };

      const action = service.getNextAction(context);

      expect(action.action).toBe('REVIEW_APPLICATION');
      expect(action.priority).toBe('high');
      expect(action.navigationTarget).toBe('/apply/app-123');
    });

    it('should recommend refresh stale information when flagged', () => {
      const context = {
        userState: {
          hasDocuments: [],
          missingDocuments: [],
          missingInformation: [],
          hasProfile: true,
        },
        schemes: [],
        hasStaleInformation: true,
        language: 'gu',
      };

      const action = service.getNextAction(context);

      expect(action.action).toBe('REFRESH_STALE_INFORMATION');
      expect(action.navigationTarget).toBe('/discover');
    });

    it('should return no action when everything is complete', () => {
      const context = {
        userState: {
          hasDocuments: ['income_certificate', 'caste_certificate'],
          missingDocuments: [],
          missingInformation: [],
          hasProfile: true,
        },
        schemes: [],
        language: 'en',
      };

      const action = service.getNextAction(context);

      expect(action.action).toBe('NO_ACTION');
      expect(action.priority).toBe('low');
    });
  });

  describe('getLocalizedAction', () => {
    it('should return Hindi label for UPLOAD_DOCUMENT in Hindi', () => {
      const label = service.getLocalizedAction('UPLOAD_DOCUMENT', 'hi');
      expect(label).toBe('दस्तावेज़ अपलोड करें');
    });

    it('should return Gujarati label for UPLOAD_DOCUMENT in Gujarati', () => {
      const label = service.getLocalizedAction('UPLOAD_DOCUMENT', 'gu');
      expect(label).toBe('દસ્તાવેજ અપલોડ કરો');
    });

    it('should return English label as fallback', () => {
      const label = service.getLocalizedAction('UPLOAD_DOCUMENT', 'en');
      expect(label).toBe('Upload Document');
    });
  });

  describe('getActionIcon', () => {
    it('should return correct icon for UPLOAD_DOCUMENT', () => {
      const icon = service.getActionIcon('UPLOAD_DOCUMENT');
      expect(icon).toBe('document-attach');
    });

    it('should return correct icon for REVIEW_DOCUMENT', () => {
      const icon = service.getActionIcon('REVIEW_DOCUMENT');
      expect(icon).toBe('eye');
    });

    it('should return correct icon for PREPARE_APPLICATION', () => {
      const icon = service.getActionIcon('PREPARE_APPLICATION');
      expect(icon).toBe('create');
    });
  });

  describe('getActionColor', () => {
    it('should return red for high priority', () => {
      const color = service.getActionColor('high');
      expect(color).toBe('#E53935');
    });

    it('should return orange for medium priority', () => {
      const color = service.getActionColor('medium');
      expect(color).toBe('#FB8C00');
    });

    it('should return green for low priority', () => {
      const color = service.getActionColor('low');
      expect(color).toBe('#43A047');
    });
  });
});
