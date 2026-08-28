/**
 * EligibilityEngine Tests - Phase 6
 * 
 * Tests that eligibility evaluation is deterministic.
 * Same UserContext + same Scheme → same EligibilityResult
 */

import { EligibilityEngine } from '../services/eligibility/EligibilityEngine';
import { Scheme, UserContext } from '../types';

describe('EligibilityEngine Determinism', () => {
  let engine: EligibilityEngine;

  beforeEach(() => {
    engine = new EligibilityEngine();
  });

  it('should produce deterministic results', () => {
    const scheme = createMockScheme();
    const user = createMockUser();

    // Run multiple times
    const results = Array.from({ length: 5 }, () => engine.evaluate(scheme, user));

    // All results should be identical
    results.forEach((result, index) => {
      if (index === 0) return;
      expect(result.status).toBe(results[0].status);
      expect(result.score).toBe(results[0].score);
      expect(result.matchedCriteria.length).toBe(results[0].matchedCriteria.length);
    });
  });

  it('should handle missing user data gracefully', () => {
    const scheme = createMockScheme();
    const emptyUser: UserContext = {
      userId: 'test',
      family: [],
      documents: [],
    };

    const result = engine.evaluate(scheme, emptyUser);
    
    expect(result.status).toBeDefined();
    expect(result.score).toBeDefined();
    expect(result.missingInformation).toBeDefined();
  });
});

describe('EligibilityEngine Criteria Evaluation', () => {
  let engine: EligibilityEngine;

  beforeEach(() => {
    engine = new EligibilityEngine();
  });

  it('should match education level criteria', () => {
    const scheme = createMockScheme();
    const user = createMockUser();

    const result = engine.evaluate(scheme, user);
    
    // Should have matched some criteria
    expect(result.matchedCriteria.length).toBeGreaterThan(0);
  });

  it('should detect missing mandatory documents', () => {
    const scheme = createMockScheme();
    const user: UserContext = {
      ...createMockUser(),
      documents: [], // No documents
    };

    const result = engine.evaluate(scheme, user);
    
    // Should have missing documents
    expect(result.missingDocuments.some(d => !d.userHas)).toBe(true);
  });
});

/**
 * Create a mock scheme for testing
 */
function createMockScheme(): Scheme {
  return {
    id: 'test-scheme-1',
    name: 'Test Scholarship',
    description: 'A test scholarship for students',
    shortDescription: 'Test scholarship',
    category: 'scholarship',
    region: { type: 'all' },
    officialSource: {
      url: 'https://example.gov.in',
      publisher: 'Test Government',
      sourceType: 'government',
    },
    eligibilityCriteria: [
      {
        id: 'edu-criteria',
        description: 'Must be a student',
        priority: 1,
        rules: [
          {
            field: 'occupation',
            operator: 'eq',
            value: 'student',
            description: 'Must be currently enrolled as a student',
          },
        ],
      },
      {
        id: 'location-criteria',
        description: 'Location requirements',
        priority: 2,
        rules: [
          {
            field: 'location.state',
            operator: 'eq',
            value: 'Gujarat',
            description: 'Must be a Gujarat resident',
          },
        ],
      },
    ],
    requiredDocuments: [
      {
        type: 'aadhaar',
        label: 'Aadhaar Card',
        mandatory: true,
      },
      {
        type: 'income_certificate',
        label: 'Income Certificate',
        mandatory: true,
      },
    ],
    benefits: [],
    applicationMethod: 'online',
    deadline: '2025-12-31',
    status: 'active',
    lastVerified: '2024-01-01',
    language: 'en',
    tags: ['test', 'scholarship'],
    createdAt: '2024-01-01',
    updatedAt: '2024-01-01',
    isDemo: true,
    version: '1.0.0',
  };
}

/**
 * Create a mock user for testing
 */
function createMockUser(): UserContext {
  return {
    userId: 'test-user-1',
    name: 'Aayush Kumar',
    education: {
      level: 'secondary',
      classGrade: 10,
      institution: 'Test School',
      board: 'GSEB',
    },
    location: {
      state: 'Gujarat',
      district: 'Ahmedabad',
      areaType: 'urban',
    },
    family: [
      {
        relation: 'self',
        occupation: 'student',
      },
      {
        relation: 'parent',
        occupation: 'daily_wage_worker',
        annualIncomeINR: 120000,
      },
    ],
    documents: [
      {
        type: 'aadhaar',
        label: 'Aadhaar Card',
        status: 'present',
        verified: true,
      },
    ],
    age: 16,
    occupation: 'student',
  };
}
