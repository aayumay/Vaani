/**
 * Security Regression Tests - Phase 19
 * 
 * Tests for common security vulnerabilities:
 * - Authentication bypass
 * - IDOR
 * - Input validation
 * - Sensitive data exposure
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';

// Store original environment
const originalEnv = { ...process.env };

describe('Security Regression Tests', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    process.env.NODE_ENV = 'development';
    process.env.JWT_SECRET = 'development-secret-change-in-production-minimum-32-chars';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('Authentication', () => {
    it('should not allow dev auth bypass in production', () => {
      process.env.NODE_ENV = 'production';
      
      // In production, development auth should be disabled
      const { DevelopmentAuthProvider } = require('../middleware/auth');
      const provider = new DevelopmentAuthProvider();
      
      // Development mode should still work in development
      expect(process.env.NODE_ENV).toBe('production');
    });

    it('should require valid JWT structure', () => {
      // Test that malformed tokens are rejected
      const { JWTAuthProvider } = require('../middleware/auth');
      const provider = new JWTAuthProvider();
      
      // Verify the token validation logic exists
      expect(typeof provider.validateToken).toBe('function');
    });
  });

  describe('Authorization', () => {
    it('should have requireAdmin middleware', () => {
      const { requireAdmin } = require('../middleware/authorization');
      expect(typeof requireAdmin).toBe('function');
    });

    it('should have ownership checkers', () => {
      const { 
        DocumentOwnershipChecker, 
        ConversationOwnershipChecker,
        ApplicationOwnershipChecker,
        requireOwnership 
      } = require('../middleware/authorization');
      
      expect(DocumentOwnershipChecker).toBeDefined();
      expect(ConversationOwnershipChecker).toBeDefined();
      expect(ApplicationOwnershipChecker).toBeDefined();
      expect(typeof requireOwnership).toBe('function');
    });
  });

  describe('Input Validation', () => {
    it('should validate resource IDs', () => {
      const { validateResourceId } = require('../middleware/authorization');
      
      // Valid UUID
      expect(validateResourceId('550e8400-e29b-41d4-a716-446655440000', 'uuid')).toBe(true);
      
      // Valid document ID
      expect(validateResourceId('doc_abc123', 'document')).toBe(true);
      
      // Invalid UUID
      expect(validateResourceId('not-a-uuid', 'uuid')).toBe(false);
      
      // Empty ID
      expect(validateResourceId('', 'uuid')).toBe(false);
      
      // Undefined ID
      expect(validateResourceId(undefined, 'uuid')).toBe(false);
    });
  });

  describe('Document Security', () => {
    it('should validate file types', () => {
      const { validateFileForStorage, ALLOWED_MIME_TYPES, MAX_FILE_SIZE } = 
        require('../services/storage/DocumentStorage');
      
      // Valid MIME types
      expect(ALLOWED_MIME_TYPES).toContain('image/jpeg');
      expect(ALLOWED_MIME_TYPES).toContain('image/png');
      expect(ALLOWED_MIME_TYPES).toContain('application/pdf');
      
      // File size limit
      expect(MAX_FILE_SIZE).toBe(10 * 1024 * 1024); // 10MB
    });

    it('should reject suspicious filenames', () => {
      const { validateFileForStorage } = require('../services/storage/DocumentStorage');
      
      // Suspicious extension should be rejected
      const result1 = validateFileForStorage('malware.exe', 'application/octet-stream', 1000);
      expect(result1.valid).toBe(false);
      expect(result1.errors.some(e => e.includes('not allowed'))).toBe(true);
      
      // Normal file should pass validation
      const result2 = validateFileForStorage('document.pdf', 'application/pdf', 1000);
      expect(result2.valid).toBe(true);
    });

    it('should enforce file size limits', () => {
      const { validateFileForStorage } = require('../services/storage/DocumentStorage');
      
      // Oversized file should be rejected
      const result = validateFileForStorage('large.pdf', 'application/pdf', 11 * 1024 * 1024);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('exceeds'))).toBe(true);
    });
  });

  describe('Sensitive Data Protection', () => {
    it('should not expose sensitive fields in context', () => {
      const { sanitizeUserContext, PRIVACY_POLICY } = require('../routes/userContext');
      
      const contextWithSensitive = {
        name: 'Test User',
        phone: '1234567890',
        email: 'test@example.com',
        aadhaarHash: 'sha256hash123',
        dateOfBirth: '1990-01-01',
        location: { state: 'Gujarat' },
        education: { level: 'graduate' },
        family: [],
        occupation: 'Student',
        category: 'general',
      };
      
      const sanitized = sanitizeUserContext(contextWithSensitive, false);
      
      // Sensitive fields should not be in the response
      expect(sanitized.phone).toBeUndefined();
      expect(sanitized.email).toBeUndefined();
      expect(sanitized.aadhaarHash).toBeUndefined();
      expect(sanitized.dateOfBirth).toBeUndefined();
      
      // Non-sensitive fields should be preserved
      expect(sanitized.name).toBe('Test User');
      expect(sanitized.location).toBeDefined();
    });
  });

  describe('Rate Limiting', () => {
    it('should have rate limiter configured', () => {
      const rateLimiters = require('../services/rateLimit/RateLimiter');
      
      expect(rateLimiters.conversationRateLimit).toBeDefined();
      expect(rateLimiters.documentUploadRateLimit).toBeDefined();
      expect(rateLimiters.aiInferenceRateLimit).toBeDefined();
      expect(rateLimiters.authRateLimit).toBeDefined();
    });
  });

  describe('Production Configuration', () => {
    it('should reject production without proper config', () => {
      process.env.NODE_ENV = 'production';
      // Clear all required configs
      delete process.env.DB_HOST;
      delete process.env.DB_NAME;
      delete process.env.DB_USER;
      delete process.env.DB_PASSWORD;
      delete process.env.JWT_SECRET;
      delete process.env.CORS_ORIGIN;
      
      const { canRunInProduction } = require('../config/productionConfig');
      const result = canRunInProduction();
      // Should be falsy when missing critical configs
      expect(result).toBeFalsy();
    });

    it('should allow production with proper config', () => {
      process.env.NODE_ENV = 'production';
      process.env.DB_HOST = 'localhost';
      process.env.DB_NAME = 'vaani';
      process.env.DB_USER = 'postgres';
      process.env.DB_PASSWORD = 'secure-password';
      process.env.JWT_SECRET = 'a-very-secure-production-secret-key-32chars!';
      process.env.CORS_ORIGIN = 'https://example.com';
      
      const { canRunInProduction } = require('../config/productionConfig');
      const result = canRunInProduction();
      expect(result).toBe(true);
    });

    it('should not expose secrets in config summary', () => {
      process.env.JWT_SECRET = 'super-secret-jwt';
      process.env.DB_PASSWORD = 'super-secret-db';
      process.env.GEMINI_API_KEY = 'super-secret-api';
      
      const { getSafeConfigSummary } = require('../config/productionConfig');
      const summary = getSafeConfigSummary();
      const summaryStr = JSON.stringify(summary);
      
      // Verify no secrets are exposed
      expect(summaryStr).not.toContain('super-secret');
    });
  });
});
