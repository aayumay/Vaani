/**
 * Production Configuration Validation Tests - Phase 19
 */

import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';

// Store original environment
const originalEnv = { ...process.env };

describe('Production Configuration Validation', () => {
  beforeEach(() => {
    // Reset to clean state
    process.env = { ...originalEnv };
    delete process.env.NODE_ENV;
    delete process.env.DB_HOST;
    delete process.env.DB_NAME;
    delete process.env.DB_USER;
    delete process.env.DB_PASSWORD;
    delete process.env.JWT_SECRET;
    delete process.env.CORS_ORIGIN;
    delete process.env.GEMINI_API_KEY;
    delete process.env.STORAGE_PROVIDER;
    delete process.env.RATE_LIMITING_ENABLED;
  });

  afterEach(() => {
    // Restore original environment
    process.env = { ...originalEnv };
  });

  describe('Development Mode Validation', () => {
    it('should allow development mode without full configuration', () => {
      // In development mode, many things are optional
      process.env.NODE_ENV = 'development';
      process.env.JWT_SECRET = 'development-secret';
      
      // Dynamic import to avoid caching issues
      const { validateProductionConfiguration } = require('../config/productionConfig');
      const result = validateProductionConfiguration();
      
      expect(result.isProduction).toBe(false);
      expect(result.valid).toBe(true);
      expect(result.warnings.length).toBeGreaterThan(0);
    });
  });

  describe('Production Mode Validation', () => {
    beforeEach(() => {
      process.env.NODE_ENV = 'production';
      // Clear all database env vars
      delete process.env.DB_HOST;
      delete process.env.DB_NAME;
      delete process.env.DB_USER;
      delete process.env.DB_PASSWORD;
    });

    it('should reject production without database configuration', () => {
      process.env.JWT_SECRET = 'a-very-secure-production-secret-key-32chars!';
      process.env.CORS_ORIGIN = 'https://example.com';
      
      const { validateProductionConfiguration } = require('../config/productionConfig');
      const result = validateProductionConfiguration();
      
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('DB_HOST') || e.includes('DB_PASSWORD'))).toBe(true);
    });

    it('should reject production without JWT_SECRET', () => {
      process.env.DB_HOST = 'localhost';
      process.env.DB_NAME = 'vaani';
      process.env.DB_USER = 'postgres';
      process.env.DB_PASSWORD = 'secure-password';
      process.env.CORS_ORIGIN = 'https://example.com';
      
      const { validateProductionConfiguration } = require('../config/productionConfig');
      const result = validateProductionConfiguration();
      
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('JWT_SECRET'))).toBe(true);
    });

    it('should reject production with weak JWT_SECRET', () => {
      process.env.DB_HOST = 'localhost';
      process.env.DB_NAME = 'vaani';
      process.env.DB_USER = 'postgres';
      process.env.DB_PASSWORD = 'secure-password';
      process.env.JWT_SECRET = 'short';
      process.env.CORS_ORIGIN = 'https://example.com';
      
      const { validateProductionConfiguration } = require('../config/productionConfig');
      const result = validateProductionConfiguration();
      
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('32 characters'))).toBe(true);
    });

    it('should reject production with development JWT_SECRET', () => {
      process.env.DB_HOST = 'localhost';
      process.env.DB_NAME = 'vaani';
      process.env.DB_USER = 'postgres';
      process.env.DB_PASSWORD = 'secure-password';
      process.env.JWT_SECRET = 'development-secret-key-minimum-32-chars';
      process.env.CORS_ORIGIN = 'https://example.com';
      
      const { validateProductionConfiguration } = require('../config/productionConfig');
      const result = validateProductionConfiguration();
      
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('development'))).toBe(true);
    });

    it('should reject production without CORS_ORIGIN', () => {
      process.env.DB_HOST = 'localhost';
      process.env.DB_NAME = 'vaani';
      process.env.DB_USER = 'postgres';
      process.env.DB_PASSWORD = 'secure-password';
      process.env.JWT_SECRET = 'a-very-secure-production-secret-key-32chars!';
      
      const { validateProductionConfiguration } = require('../config/productionConfig');
      const result = validateProductionConfiguration();
      
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('CORS_ORIGIN is required in production');
    });

    it('should reject production with wildcard CORS_ORIGIN', () => {
      process.env.DB_HOST = 'localhost';
      process.env.DB_NAME = 'vaani';
      process.env.DB_USER = 'postgres';
      process.env.DB_PASSWORD = 'secure-password';
      process.env.JWT_SECRET = 'a-very-secure-production-secret-key-32chars!';
      process.env.CORS_ORIGIN = '*';
      
      const { validateProductionConfiguration } = require('../config/productionConfig');
      const result = validateProductionConfiguration();
      
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('"*"'))).toBe(true);
    });

    it('should accept valid production configuration', () => {
      process.env.DB_HOST = 'localhost';
      process.env.DB_NAME = 'vaani';
      process.env.DB_USER = 'postgres';
      process.env.DB_PASSWORD = 'secure-password';
      process.env.JWT_SECRET = 'a-very-secure-production-secret-key-32chars!';
      process.env.CORS_ORIGIN = 'https://example.com';
      process.env.GEMINI_API_KEY = 'real-api-key';
      
      const { validateProductionConfiguration } = require('../config/productionConfig');
      const result = validateProductionConfiguration();
      
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should warn about mock embeddings in production', () => {
      process.env.DB_HOST = 'localhost';
      process.env.DB_NAME = 'vaani';
      process.env.DB_USER = 'postgres';
      process.env.DB_PASSWORD = 'secure-password';
      process.env.JWT_SECRET = 'a-very-secure-production-secret-key-32chars!';
      process.env.CORS_ORIGIN = 'https://example.com';
      process.env.EMBEDDING_PROVIDER = 'mock';
      
      const { validateProductionConfiguration } = require('../config/productionConfig');
      const result = validateProductionConfiguration();
      
      expect(result.valid).toBe(true);
      expect(result.warnings.some(w => w.includes('mock embeddings'))).toBe(true);
    });
  });

  describe('canRunInProduction', () => {
    beforeEach(() => {
      // Reset environment to clean state
      process.env.NODE_ENV = 'test';
      delete process.env.DB_HOST;
      delete process.env.DB_NAME;
      delete process.env.DB_USER;
      delete process.env.DB_PASSWORD;
      delete process.env.JWT_SECRET;
      delete process.env.CORS_ORIGIN;
      delete process.env.GEMINI_API_KEY;
    });

    it('should return true for development mode', () => {
      process.env.NODE_ENV = 'development';
      
      const { canRunInProduction } = require('../config/productionConfig');
      const result = canRunInProduction();
      expect(result).toBe(true);
    });

    it('should return false without full production config', () => {
      process.env.NODE_ENV = 'production';
      // No JWT_SECRET set - should fail
      
      const { canRunInProduction } = require('../config/productionConfig');
      const result = canRunInProduction();
      // Should be falsy (false or undefined) when missing critical configs
      expect(result).toBeFalsy();
    });

    it('should return true with full production config', () => {
      process.env.NODE_ENV = 'production';
      process.env.DB_HOST = 'localhost';
      process.env.DB_NAME = 'vaani';
      process.env.DB_USER = 'postgres';
      process.env.DB_PASSWORD = 'secure-password';
      process.env.JWT_SECRET = 'a-very-secure-production-secret-key-32chars!';
      process.env.CORS_ORIGIN = 'https://example.com';
      
      const { canRunInProduction } = require('../config/productionConfig');
      expect(canRunInProduction()).toBe(true);
    });
  });

  describe('getSafeConfigSummary', () => {
    it('should not expose sensitive configuration', () => {
      process.env.NODE_ENV = 'production';
      process.env.DB_HOST = 'localhost';
      process.env.DB_NAME = 'vaani';
      process.env.DB_USER = 'postgres';
      process.env.DB_PASSWORD = 'super-secret-password';
      process.env.JWT_SECRET = 'super-secret-jwt';
      process.env.GEMINI_API_KEY = 'super-secret-api-key';
      process.env.CORS_ORIGIN = 'https://example.com';
      
      const { getSafeConfigSummary } = require('../config/productionConfig');
      const summary = getSafeConfigSummary();
      
      // Verify sensitive values are not exposed
      const summaryStr = JSON.stringify(summary);
      expect(summaryStr).not.toContain('super-secret');
      // Note: The word "postgres" might appear in provider names, so we just check for secrets
    });

    it('should show correct configuration status', () => {
      process.env.NODE_ENV = 'production';
      process.env.DB_HOST = 'localhost';
      process.env.DB_NAME = 'vaani';
      process.env.DB_USER = 'postgres';
      process.env.DB_PASSWORD = 'secure-password';
      process.env.JWT_SECRET = 'a-very-secure-production-secret-key-32chars!';
      process.env.GEMINI_API_KEY = 'real-api-key';
      process.env.CORS_ORIGIN = 'https://example.com';
      process.env.RATE_LIMITING_ENABLED = 'true';
      
      const { getSafeConfigSummary } = require('../config/productionConfig');
      const summary = getSafeConfigSummary();
      
      expect(summary.environment).toBe('production');
      expect(summary.database.configured).toBe(true);
      expect(summary.ai.configured).toBe(true);
      expect(summary.security.corsConfigured).toBe(true);
      expect(summary.security.rateLimitingEnabled).toBe(true);
    });
  });
});
