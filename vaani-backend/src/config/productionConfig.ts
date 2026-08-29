/**
 * Production Configuration Validation - Phase 19
 * 
 * Validates production configuration at startup.
 * Fails fast for security-critical missing configuration.
 * Never logs secret values.
 */

import { getDatabaseConfig, getStorageConfig, getEmbeddingConfig, getAuthConfig } from '../config.database';

export interface ProductionValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  isProduction: boolean;
}

/**
 * Validate production configuration
 */
export function validateProductionConfiguration(): ProductionValidationResult {
  const isProduction = process.env.NODE_ENV === 'production';
  const errors: string[] = [];
  const warnings: string[] = [];

  // Critical validation for production
  if (isProduction) {
    validateDatabase(errors);
    validateAuthentication(errors, warnings);
    validateStorage(errors, warnings);
    validateAI(errors, warnings);
    validateSecurity(errors, warnings);
  } else {
    // Development mode warnings
    warnings.push('Development mode - production validation skipped');
    
    // Still check for common misconfigurations
    if (process.env.JWT_SECRET?.includes('development')) {
      warnings.push('JWT_SECRET contains "development" - change in production');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    isProduction,
  };
}

/**
 * Validate database configuration
 */
function validateDatabase(errors: string[]): void {
  const config = getDatabaseConfig();
  
  if (!config.host) {
    errors.push('DB_HOST is required in production');
  }
  if (!config.database) {
    errors.push('DB_NAME is required in production');
  }
  if (!config.user) {
    errors.push('DB_USER is required in production');
  }
  if (!config.password) {
    errors.push('DB_PASSWORD is required in production');
  }
  if (config.password === 'change-this-to-a-secure-password') {
    errors.push('DB_PASSWORD must be changed from default value');
  }
}

/**
 * Validate authentication configuration
 */
function validateAuthentication(errors: string[], warnings: string[]): void {
  const config = getAuthConfig();
  
  if (!config.jwtSecret) {
    errors.push('JWT_SECRET is required in production');
  } else {
    if (config.jwtSecret.length < 32) {
      errors.push('JWT_SECRET must be at least 32 characters');
    }
    if (config.jwtSecret.includes('development')) {
      errors.push('JWT_SECRET cannot contain "development" in production');
    }
    // Check for common weak secrets
    const weakSecrets = ['password', 'secret', 'changeme', 'changethis'];
    if (weakSecrets.some(weak => config.jwtSecret.toLowerCase().includes(weak))) {
      warnings.push('JWT_SECRET appears weak - use a cryptographically random value');
    }
  }
}

/**
 * Validate storage configuration
 */
function validateStorage(_errors: string[], warnings: string[]): void {
  const config = getStorageConfig();
  
  if (config.provider === 's3') {
    if (!config.s3Bucket) {
      warnings.push('S3_BUCKET not set - document storage may not work');
    }
    if (!config.s3AccessKey) {
      warnings.push('S3_ACCESS_KEY not set - S3 storage may not work');
    }
    if (!config.s3SecretKey) {
      warnings.push('S3_SECRET_KEY not set - S3 storage may not work');
    }
  } else if (config.provider === 'local') {
    warnings.push('Using local storage - not suitable for multi-instance deployment');
  }
}

/**
 * Validate AI configuration
 */
function validateAI(errors: string[], warnings: string[]): void {
  const geminiApiKey = process.env.GEMINI_API_KEY;
  
  if (!geminiApiKey || geminiApiKey === 'your_gemini_api_key_here') {
    warnings.push('GEMINI_API_KEY not set - AI responses will use mock');
  }
  
  const embeddingConfig = getEmbeddingConfig();
  if (embeddingConfig.provider === 'gemini' && !geminiApiKey) {
    warnings.push('Embedding provider is Gemini but GEMINI_API_KEY not set');
  }
  if (embeddingConfig.provider === 'mock') {
    warnings.push('Using mock embeddings - semantic search may be less accurate');
  }
}

/**
 * Validate security configuration
 */
function validateSecurity(errors: string[], warnings: string[]): void {
  const corsOrigin = process.env.CORS_ORIGIN;
  
  if (!corsOrigin) {
    errors.push('CORS_ORIGIN is required in production');
  } else if (corsOrigin === '*') {
    errors.push('CORS_ORIGIN cannot be "*" in production - set specific origins');
  }
  
  const rateLimitEnabled = process.env.RATE_LIMITING_ENABLED;
  if (rateLimitEnabled !== 'true') {
    warnings.push('RATE_LIMITING_ENABLED is not true - API may be vulnerable to abuse');
  }
}

/**
 * Check if production mode can run
 */
export function canRunInProduction(): boolean {
  const result = validateProductionConfiguration();
  
  // In production, we require:
  // 1. Database configuration
  // 2. JWT_SECRET
  // 3. CORS_ORIGIN
  if (result.isProduction) {
    const hasDbConfig = process.env.DB_HOST && process.env.DB_NAME && process.env.DB_USER;
    const hasJwtSecret = process.env.JWT_SECRET && 
                        !process.env.JWT_SECRET.includes('development') &&
                        process.env.JWT_SECRET.length >= 32;
    const hasCorsOrigin = process.env.CORS_ORIGIN && process.env.CORS_ORIGIN !== '*';
    
    return hasDbConfig && hasJwtSecret && hasCorsOrigin;
  }
  
  // In development, always allowed
  return true;
}

/**
 * Get safe configuration summary for health endpoint
 */
export function getSafeConfigSummary(): {
  environment: string;
  database: { configured: boolean; provider: string };
  storage: { configured: boolean; provider: string };
  ai: { configured: boolean; provider: string };
  embeddings: { configured: boolean; provider: string };
  security: { corsConfigured: boolean; rateLimitingEnabled: boolean };
} {
  const isProduction = process.env.NODE_ENV === 'production';
  const dbConfig = getDatabaseConfig();
  const storageConfig = getStorageConfig();
  const embeddingConfig = getEmbeddingConfig();
  const aiConfigured = !!(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here');
  const corsConfigured = !!(process.env.CORS_ORIGIN && process.env.CORS_ORIGIN !== '*');
  
  return {
    environment: process.env.NODE_ENV || 'development',
    database: {
      configured: !!(dbConfig.host && dbConfig.database),
      provider: 'postgres',
    },
    storage: {
      configured: storageConfig.provider === 's3' || storageConfig.provider === 'local',
      provider: storageConfig.provider,
    },
    ai: {
      configured: aiConfigured,
      provider: aiConfigured ? 'gemini' : 'mock',
    },
    embeddings: {
      configured: embeddingConfig.provider !== 'mock' && aiConfigured,
      provider: embeddingConfig.provider,
    },
    security: {
      corsConfigured,
      rateLimitingEnabled: process.env.RATE_LIMITING_ENABLED === 'true',
    },
  };
}
