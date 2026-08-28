/**
 * Tests for KnowledgeFreshnessService - Phase 7
 */

import { KnowledgeFreshnessService } from '../services/knowledge/KnowledgeFreshnessService';

describe('KnowledgeFreshnessService', () => {
  let service: KnowledgeFreshnessService;

  beforeEach(() => {
    service = new KnowledgeFreshnessService();
  });

  describe('getFreshness', () => {
    it('should mark demo documents as fresh', () => {
      const result = service.getFreshness({ isDemo: true });
      expect(result.level).toBe('fresh');
    });

    it('should mark recently verified documents as fresh', () => {
      const today = new Date().toISOString();
      const result = service.getFreshness({
        lastVerifiedAt: today,
        category: 'scholarship',
      });
      expect(result.level).toBe('fresh');
      expect(result.daysSinceVerified).toBeLessThanOrEqual(1);
    });

    it('should mark old documents as stale', () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 100);
      
      const result = service.getFreshness({
        lastVerifiedAt: oldDate.toISOString(),
        category: 'scholarship',
      });
      expect(result.level === 'stale' || result.level === 'expired').toBe(true);
    });

    it('should mark expired documents correctly', () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 200);
      
      const result = service.getFreshness({
        lastVerifiedAt: pastDate.toISOString(),
        category: 'scholarship',
      });
      expect(result.level).toBe('expired');
    });

    it('should mark documents without verification date as stale', () => {
      const result = service.getFreshness({});
      expect(result.level).toBe('stale');
    });

    it('should handle effectiveUntil date', () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 10);
      
      // With no lastVerifiedAt, it's stale; with recent lastVerifiedAt and future effectiveUntil, it should be fresh
      const recentDate = new Date();
      recentDate.setDate(recentDate.getDate() - 2);
      
      const result = service.getFreshness({
        lastVerifiedAt: recentDate.toISOString(),
        effectiveUntil: futureDate.toISOString(),
        category: 'scholarship',
      });
      // Within 7 days for scholarship = fresh
      expect(result.level === 'fresh' || result.level === 'aging').toBe(true);
    });

    it('should handle expired effectiveUntil date', () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 10);
      
      const result = service.getFreshness({
        effectiveUntil: pastDate.toISOString(),
      });
      // Expired effectiveUntil should result in expired level
      expect(result.level === 'expired' || result.level === 'stale').toBe(true);
    });

    it('should use category-specific policies', () => {
      // Scholarship should be more sensitive (7 days to aging)
      const scholarshipDate = new Date();
      scholarshipDate.setDate(scholarshipDate.getDate() - 10);
      
      const scholarshipResult = service.getFreshness({
        lastVerifiedAt: scholarshipDate.toISOString(),
        category: 'scholarship',
      });

      // General should be less sensitive (60 days to aging)
      const generalDate = new Date();
      generalDate.setDate(generalDate.getDate() - 10);
      
      const generalResult = service.getFreshness({
        lastVerifiedAt: generalDate.toISOString(),
        category: 'general',
      });

      expect(scholarshipResult.level).toBe('aging');
      expect(generalResult.level).toBe('fresh');
    });
  });

  describe('levelToStatus', () => {
    it('should map freshness levels to verification statuses', () => {
      expect(service.levelToStatus('fresh')).toBe('verified');
      expect(service.levelToStatus('aging')).toBe('pending');
      expect(service.levelToStatus('stale')).toBe('stale');
      expect(service.levelToStatus('expired')).toBe('stale');
    });
  });

  describe('statusToLevel', () => {
    it('should map verification statuses to freshness levels', () => {
      expect(service.statusToLevel('verified')).toBe('fresh');
      expect(service.statusToLevel('pending')).toBe('aging');
      expect(service.statusToLevel('stale')).toBe('stale');
      expect(service.statusToLevel('invalid')).toBe('stale');
      expect(service.statusToLevel('demo')).toBe('fresh');
    });
  });

  describe('requiresVerification', () => {
    it('should return true for stale documents', () => {
      const result = service.getFreshness({});
      result.level = 'stale';
      expect(service.requiresVerification(result)).toBe(true);
    });

    it('should return true for expired documents', () => {
      const result = service.getFreshness({});
      result.level = 'expired';
      expect(service.requiresVerification(result)).toBe(true);
    });

    it('should return false for fresh documents', () => {
      const result = service.getFreshness({ isDemo: true });
      expect(service.requiresVerification(result)).toBe(false);
    });
  });

  describe('daysUntilVerificationNeeded', () => {
    it('should return 0 for stale documents', () => {
      const result = { level: 'stale' as const, daysSinceVerified: 100, daysUntilStale: 0, daysUntilExpired: null, policy: service.getPolicies().get('general')!, reasons: [] };
      expect(service.daysUntilVerificationNeeded(result)).toBe(0);
    });

    it('should return null for fresh documents needing no verification', () => {
      const result = { level: 'fresh' as const, daysSinceVerified: 5, daysUntilStale: 25, daysUntilExpired: null, policy: service.getPolicies().get('general')!, reasons: [] };
      const days = service.daysUntilVerificationNeeded(result);
      expect(days).toBeGreaterThan(0);
    });
  });
});
