import {
  EligibilityEngine
} from '../../vaani-backend/src/services/eligibility/EligibilityEngine';
import {
  Scheme,
  UserContext,
  EligibilityStatus,
} from '../../vaani-backend/src/types';

describe('EligibilityEngine', () => {
  let engine: EligibilityEngine;

  beforeEach(() => {
    engine = new EligibilityEngine();
  });

  // ─── CASE 1: All requirements match ────────────────────────────────────────
  describe('CASE 1: All requirements match → eligible', () => {
    it('should return eligible when all criteria pass', () => {
      const scheme = createScheme([
        {
          id: 'test-1',
          description: 'Must be in Class 9 or higher',
          priority: 1,
          rules: [
            {
              type: 'AND',
              conditions: [
                { field: 'education.level', operator: 'eq', value: 'secondary', description: 'Must be in secondary education' },
                { field: 'education.classGrade', operator: 'gte', value: 9, description: 'Must be in Class 9 or higher' },
              ],
            },
          ],
        },
      ]);

      const user: UserContext = {
        userId: 'test-user',
        education: { level: 'secondary', classGrade: 10 },
        family: [{ relation: 'self' }],
        documents: [],
      };

      const result = engine.evaluate(scheme, user);

      expect(result.status).toBe('eligible');
      expect(result.score).toBeGreaterThan(0.9);
      expect(result.matchedCriteria.length).toBe(1);
      expect(result.failedCriteria.length).toBe(0);
      expect(result.missingInformation.length).toBe(0);
    });

    it('should handle OR groups correctly', () => {
      const scheme = createScheme([
        {
          id: 'test-or',
          description: 'Must be a student OR from Gujarat',
          priority: 1,
          rules: [
            {
              type: 'OR',
              conditions: [
                { field: 'occupation', operator: 'eq', value: 'student', description: 'Must be a student' },
                { field: 'location.state', operator: 'eq', value: 'Gujarat', description: 'Must be from Gujarat' },
              ],
            },
          ],
        },
      ]);

      const user: UserContext = {
        userId: 'test-user',
        occupation: 'student',
        family: [{ relation: 'self' }],
        documents: [],
      };

      const result = engine.evaluate(scheme, user);

      expect(result.status).toBe('eligible');
      expect(result.matchedCriteria.length).toBe(1);
    });
  });

  // ─── CASE 2: One required document missing ────────────────────────────────
  describe('CASE 2: Required document missing → incomplete', () => {
    it('should return incomplete when required document is missing', () => {
      const scheme = createSchemeWithDocs([
        {
          type: 'income_cert',
          label: 'Income Certificate',
          mandatory: true,
        },
        {
          type: 'aadhaar',
          label: 'Aadhaar Card',
          mandatory: true,
        },
      ]);

      const user: UserContext = {
        userId: 'test-user',
        family: [{ relation: 'self' }],
        documents: [
          { type: 'aadhaar', label: 'Aadhaar', status: 'present', verified: false },
          // income_cert is missing
        ],
      };

      const result = engine.evaluate(scheme, user);

      expect(result.status).toBe('incomplete');
      expect(result.missingDocuments.some(d => d.document.type === 'income_cert')).toBe(true);
      expect(result.missingDocuments.find(d => d.document.type === 'income_cert')?.userHas).toBe(false);
    });

    it('should not penalize for optional documents', () => {
      const scheme = createSchemeWithDocs([
        {
          type: 'optional_cert',
          label: 'Optional Certificate',
          mandatory: false,
        },
      ]);

      const user: UserContext = {
        userId: 'test-user',
        family: [{ relation: 'self' }],
        documents: [],
      };

      const result = engine.evaluate(scheme, user);

      expect(result.status).toBe('eligible');
      expect(result.missingDocuments.length).toBe(0);
    });
  });

  // ─── CASE 3: Required condition fails ─────────────────────────────────────
  describe('CASE 3: Required condition fails → not_eligible', () => {
    it('should return not_eligible when education grade is insufficient', () => {
      const scheme = createScheme([
        {
          id: 'test-grade',
          description: 'Must be in Class 8 or higher',
          priority: 1,
          rules: [
            {
              type: 'AND',
              conditions: [
                { field: 'education.classGrade', operator: 'gte', value: 8, description: 'Must be in Class 8 or higher' },
              ],
            },
          ],
        },
      ]);

      const user: UserContext = {
        userId: 'test-user',
        education: { level: 'upper_primary', classGrade: 7 },
        family: [{ relation: 'self' }],
        documents: [],
      };

      const result = engine.evaluate(scheme, user);

      expect(result.status).toBe('not_eligible');
      expect(result.failedCriteria.length).toBe(1);
      expect(result.failedCriteria[0].passed).toBe(false);
    });

    it('should return not_eligible when location does not match', () => {
      const scheme = createScheme([
        {
          id: 'test-state',
          description: 'Must be from Gujarat',
          priority: 1,
          rules: [
            {
              type: 'AND',
              conditions: [
                { field: 'location.state', operator: 'eq', value: 'Gujarat', description: 'Must be Gujarat resident' },
              ],
            },
          ],
        },
      ]);

      const user: UserContext = {
        userId: 'test-user',
        location: { state: 'Maharashtra' },
        family: [{ relation: 'self' }],
        documents: [],
      };

      const result = engine.evaluate(scheme, user);

      expect(result.status).toBe('not_eligible');
      expect(result.failedCriteria[0].rule.field).toBe('location.state');
    });
  });

  // ─── CASE 4: Insufficient information ─────────────────────────────────────
  describe('CASE 4: Insufficient information → unknown/incomplete', () => {
    it('should return incomplete when required information is missing', () => {
      const scheme = createScheme([
        {
          id: 'test-income',
          description: 'Family income must be below ₹2.5 lakhs',
          priority: 1,
          rules: [
            {
              type: 'AND',
              conditions: [
                { field: 'family.income', operator: 'exists', value: true, description: 'Income information must be provided' },
              ],
            },
          ],
        },
      ]);

      const user: UserContext = {
        userId: 'test-user',
        // No family income provided
        family: [{ relation: 'self' }], // but no annualIncomeINR
        documents: [],
      };

      const result = engine.evaluate(scheme, user);

      expect(result.status).toBe('incomplete');
      expect(result.missingInformation.length).toBeGreaterThan(0);
      expect(result.missingInformation[0].field).toBe('family.income');
    });

    it('should return likely_eligible when only optional info is missing', () => {
      const scheme = createScheme([
        {
          id: 'test-optional',
          description: 'Optional institution name',
          priority: 1,
          rules: [
            {
              type: 'AND',
              conditions: [
                { field: 'occupation', operator: 'eq', value: 'student', description: 'Must be student' },
              ],
            },
          ],
        },
      ]);

      const user: UserContext = {
        userId: 'test-user',
        occupation: 'student',
        family: [{ relation: 'self' }],
        documents: [],
      };

      const result = engine.evaluate(scheme, user);

      expect(result.status).toBe('eligible');
    });
  });

  // ─── CASE 5: Multiple schemes with deterministic ranking ────────────────────
  describe('CASE 5: Multiple schemes → deterministic ranking', () => {
    it('should rank eligible schemes higher than ineligible', () => {
      const eligibleScheme = createScheme([
        {
          id: 'eligible',
          description: 'Basic criteria',
          priority: 1,
          rules: [
            {
              type: 'AND',
              conditions: [
                { field: 'occupation', operator: 'eq', value: 'student', description: 'Must be student' },
              ],
            },
          ],
        },
      ]);

      const ineligibleScheme = createScheme([
        {
          id: 'ineligible',
          description: 'Must be from Gujarat',
          priority: 1,
          rules: [
            {
              type: 'AND',
              conditions: [
                { field: 'location.state', operator: 'eq', value: 'Gujarat', description: 'Must be Gujarat' },
              ],
            },
          ],
        },
      ]);

      const user: UserContext = {
        userId: 'test-user',
        occupation: 'student',
        location: { state: 'Maharashtra' },
        family: [{ relation: 'self' }],
        documents: [],
      };

      const eligibleResult = engine.evaluate(eligibleScheme, user);
      const ineligibleResult = engine.evaluate(ineligibleScheme, user);

      expect(eligibleResult.status).toBe('eligible');
      expect(ineligibleResult.status).toBe('not_eligible');
      expect(eligibleResult.score).toBeGreaterThan(ineligibleResult.score);
    });

    it('should give higher score to schemes with more matched criteria', () => {
      const partialScheme = createScheme([
        {
          id: 'partial',
          description: 'Two criteria',
          priority: 1,
          rules: [
            {
              type: 'AND',
              conditions: [
                { field: 'occupation', operator: 'eq', value: 'student', description: 'Must be student' },
              ],
            },
          ],
        },
        {
          id: 'partial2',
          description: 'Another criteria',
          priority: 2,
          rules: [
            {
              type: 'AND',
              conditions: [
                { field: 'education.level', operator: 'exists', value: true, description: 'Education required' },
              ],
            },
          ],
        },
      ]);

      const fullScheme = createScheme([
        {
          id: 'full1',
          description: 'First criteria',
          priority: 1,
          rules: [
            {
              type: 'AND',
              conditions: [
                { field: 'occupation', operator: 'eq', value: 'student', description: 'Must be student' },
              ],
            },
          ],
        },
        {
          id: 'full2',
          description: 'Second criteria',
          priority: 2,
          rules: [
            {
              type: 'AND',
              conditions: [
                { field: 'education.level', operator: 'exists', value: true, description: 'Education required' },
              ],
            },
          ],
        },
      ]);

      const user: UserContext = {
        userId: 'test-user',
        occupation: 'student',
        education: { level: 'secondary' },
        family: [{ relation: 'self' }],
        documents: [],
      };

      const partialResult = engine.evaluate(partialScheme, user);
      const fullResult = engine.evaluate(fullScheme, user);

      expect(partialResult.score).toBeLessThan(fullResult.score);
      expect(fullResult.matchedCriteria.length).toBeGreaterThanOrEqual(partialResult.matchedCriteria.length);
    });
  });

  // ─── Source Trust Tests ────────────────────────────────────────────────────
  describe('Source trust handling', () => {
    it('should identify government sources as official', () => {
      const scheme = createScheme([]);
      scheme.officialSource.sourceType = 'government';

      const user: UserContext = {
        userId: 'test-user',
        family: [{ relation: 'self' }],
        documents: [],
      };

      const result = engine.evaluate(scheme, user);

      expect(result.sourceTrust).toBe('official');
    });

    it('should identify demo sources as demo', () => {
      const scheme = createScheme([]);
      scheme.officialSource.sourceType = 'demo';

      const user: UserContext = {
        userId: 'test-user',
        family: [{ relation: 'self' }],
        documents: [],
      };

      const result = engine.evaluate(scheme, user);

      expect(result.sourceTrust).toBe('demo');
    });
  });

  // ─── Freshness Tests ───────────────────────────────────────────────────────
  describe('Freshness handling', () => {
    it('should mark recent verification as verified', () => {
      const scheme = createScheme([]);
      scheme.lastVerified = new Date().toISOString();

      const user: UserContext = {
        userId: 'test-user',
        family: [{ relation: 'self' }],
        documents: [],
      };

      const result = engine.evaluate(scheme, user);

      expect(result.freshnessStatus).toBe('verified');
    });

    it('should mark old verification as stale', () => {
      const scheme = createScheme([]);
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 200);
      scheme.lastVerified = oldDate.toISOString();

      const user: UserContext = {
        userId: 'test-user',
        family: [{ relation: 'self' }],
        documents: [],
      };

      const result = engine.evaluate(scheme, user);

      expect(result.freshnessStatus).toBe('stale');
    });
  });
});

// ─── Helper Functions ─────────────────────────────────────────────────────────

function createScheme(criteria: any[]): Scheme {
  return {
    id: 'test-scheme',
    name: 'Test Scheme',
    description: 'A test scheme',
    category: 'scholarship',
    region: { type: 'all' },
    officialSource: {
      url: 'https://example.com',
      publisher: 'Test Publisher',
      sourceType: 'government',
    },
    eligibilityCriteria: criteria,
    requiredDocuments: [],
    benefits: [],
    applicationMethod: 'online',
    status: 'active',
    lastVerified: new Date().toISOString(),
    language: 'en',
    tags: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    isDemo: true,
  };
}

function createSchemeWithDocs(docs: any[]): Scheme {
  return {
    id: 'test-scheme-docs',
    name: 'Test Scheme with Documents',
    description: 'A test scheme with document requirements',
    category: 'scholarship',
    region: { type: 'all' },
    officialSource: {
      url: 'https://example.com',
      publisher: 'Test Publisher',
      sourceType: 'government',
    },
    eligibilityCriteria: [],
    requiredDocuments: docs,
    benefits: [],
    applicationMethod: 'online',
    status: 'active',
    lastVerified: new Date().toISOString(),
    language: 'en',
    tags: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    isDemo: true,
  };
}
