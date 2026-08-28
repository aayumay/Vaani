/**
 * Tests for TrustedSourceRegistry - Phase 7
 */

import { TrustedSourceRegistry } from '../services/knowledge/TrustedSourceRegistry';

describe('TrustedSourceRegistry', () => {
  let registry: TrustedSourceRegistry;

  beforeEach(() => {
    registry = new TrustedSourceRegistry();
  });

  describe('isTrustedDomain', () => {
    it('should return true for known government domains', () => {
      expect(registry.isTrustedDomain('https://scholarships.gov.in')).toBe(true);
      expect(registry.isTrustedDomain('https://uidai.gov.in')).toBe(true);
      expect(registry.isTrustedDomain('https://www.scholarships.gov.in/page')).toBe(true);
    });

    it('should return true for subdomain of trusted domain', () => {
      expect(registry.isTrustedDomain('https://ahmedabad.gujarat.gov.in')).toBe(true);
    });

    it('should return false for unknown domains', () => {
      expect(registry.isTrustedDomain('https://example.com')).toBe(false);
      expect(registry.isTrustedDomain('https://random-website.org')).toBe(false);
    });

    it('should handle invalid URLs gracefully', () => {
      expect(registry.isTrustedDomain('')).toBe(false);
      expect(registry.isTrustedDomain('not-a-url')).toBe(false);
    });
  });

  describe('getSourceTrustLevel', () => {
    it('should return official for government domains', () => {
      expect(registry.getSourceTrustLevel('https://scholarships.gov.in')).toBe('official');
      expect(registry.getSourceTrustLevel('https://uidai.gov.in')).toBe('official');
    });

    it('should return verified for education board domains', () => {
      expect(registry.getSourceTrustLevel('https://gseb.gov.in')).toBe('verified');
      expect(registry.getSourceTrustLevel('https://cbse.gov.in')).toBe('verified');
    });

    it('should return community for unknown domains', () => {
      expect(registry.getSourceTrustLevel('https://example.com')).toBe('community');
    });
  });

  describe('validateSource', () => {
    it('should validate trusted HTTPS sources', () => {
      const result = registry.validateSource('https://scholarships.gov.in');
      expect(result.isValid).toBe(true);
      expect(result.trustLevel).toBe('official');
      expect(result.errors).toHaveLength(0);
    });

    it('should warn about HTTP sources', () => {
      const result = registry.validateSource('http://scholarships.gov.in');
      expect(result.isValid).toBe(true);
      expect(result.warnings.length).toBeGreaterThan(0);
    });

    it('should reject invalid URLs', () => {
      const result = registry.validateSource('');
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('should warn about untrusted domains', () => {
      const result = registry.validateSource('https://random-site.com');
      expect(result.isValid).toBe(true);
      expect(result.trustLevel).toBe('community');
      expect(result.warnings.length).toBeGreaterThan(0);
    });
  });

  describe('canIngestSource', () => {
    it('should allow ingestion of official sources', () => {
      const result = registry.canIngestSource('https://scholarships.gov.in');
      expect(result.allowed).toBe(true);
    });

    it('should allow ingestion of verified sources', () => {
      const result = registry.canIngestSource('https://gseb.gov.in');
      expect(result.allowed).toBe(true);
    });

    it('should reject ingestion of community sources', () => {
      const result = registry.canIngestSource('https://example.com');
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('not a trusted source');
    });
  });

  describe('SSRF protection', () => {
    it('should block private IP ranges', () => {
      expect(registry.isTrustedDomain('http://127.0.0.1')).toBe(false);
      expect(registry.isTrustedDomain('http://localhost')).toBe(false);
      expect(registry.isTrustedDomain('http://192.168.1.1')).toBe(false);
      expect(registry.isTrustedDomain('http://10.0.0.1')).toBe(false);
    });

    it('should block internal hostnames', () => {
      expect(registry.isTrustedDomain('http://internal.company.com')).toBe(false);
      expect(registry.isTrustedDomain('http://intranet.local')).toBe(false);
    });
  });

  describe('getTrustStatistics', () => {
    it('should return trust statistics', () => {
      const stats = registry.getTrustStatistics();
      expect(stats.official).toBeGreaterThan(0);
      expect(stats.verified).toBeGreaterThan(0);
      expect(typeof stats.community).toBe('number');
    });
  });

  describe('addDomain', () => {
    it('should add custom trusted domain', () => {
      registry.addDomain({
        domain: 'my-university.edu',
        type: 'verified_dataset',
        trustLevel: 'verified',
        organization: 'My University',
      });

      expect(registry.isTrustedDomain('https://my-university.edu')).toBe(true);
      expect(registry.getSourceTrustLevel('https://my-university.edu')).toBe('verified');
    });
  });

  describe('removeDomain', () => {
    it('should remove a domain from the registry', () => {
      // Add a trusted domain
      registry.addDomain({
        domain: 'removable-test.com',
        type: 'government_portal',
        trustLevel: 'official',
      });
      
      // Verify it's trusted
      expect(registry.isTrustedDomain('https://removable-test.com')).toBe(true);
      
      // Remove it
      registry.removeDomain('removable-test.com');
      
      // Should no longer be trusted after removal
      expect(registry.isTrustedDomain('https://removable-test.com')).toBe(false);
    });
  });
});
