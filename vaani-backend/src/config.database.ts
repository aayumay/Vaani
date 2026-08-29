/**
 * Database Configuration - Phase 13
 * 
 * PostgreSQL + pgvector configuration for production.
 * All credentials from environment variables only.
 */

import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '..', '.env') });

export interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl?: boolean;
  maxConnections: number;
  idleTimeout: number;
  connectionTimeout: number;
}

export interface VectorConfig {
  dimensions: number;
  similarityFunction: 'cosine' | 'euclidean' | 'dot_product';
}

export interface StorageConfig {
  provider: 'local' | 's3';
  localPath: string;
  s3Endpoint?: string;
  s3Bucket: string;
  s3AccessKey?: string;
  s3SecretKey?: string;
  s3Region: string;
  signedUrlExpiry: number; // minutes
}

export interface EmbeddingConfig {
  provider: 'mock' | 'gemini' | 'openai';
  model: string;
  batchSize: number;
  retryAttempts: number;
  retryDelay: number;
  timeout: number; // ms
}

export interface AppConfig {
  database: DatabaseConfig;
  vector: VectorConfig;
  storage: StorageConfig;
  embedding: EmbeddingConfig;
  auth: {
    jwtSecret: string;
    sessionTtlMinutes: number;
    refreshTokenTtlDays: number;
  };
}

/**
 * Read database config from environment
 */
export function getDatabaseConfig(): DatabaseConfig {
  return {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'vaani',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    ssl: process.env.DB_SSL === 'true',
    maxConnections: parseInt(process.env.DB_MAX_CONNECTIONS || '10', 10),
    idleTimeout: parseInt(process.env.DB_IDLE_TIMEOUT || '30000', 10),
    connectionTimeout: parseInt(process.env.DB_CONNECTION_TIMEOUT || '5000', 10),
  };
}

/**
 * Read vector config from environment
 */
export function getVectorConfig(): VectorConfig {
  return {
    dimensions: parseInt(process.env.VECTOR_DIMENSIONS || '768', 10),
    similarityFunction: (process.env.VECTOR_SIMILARITY as VectorConfig['similarityFunction']) || 'cosine',
  };
}

/**
 * Read storage config from environment
 */
export function getStorageConfig(): StorageConfig {
  return {
    provider: (process.env.STORAGE_PROVIDER as 'local' | 's3') || 'local',
    localPath: process.env.STORAGE_LOCAL_PATH || './storage',
    s3Endpoint: process.env.S3_ENDPOINT,
    s3Bucket: process.env.S3_BUCKET || 'vaani-documents',
    s3AccessKey: process.env.S3_ACCESS_KEY,
    s3SecretKey: process.env.S3_SECRET_KEY,
    s3Region: process.env.S3_REGION || 'us-east-1',
    signedUrlExpiry: parseInt(process.env.STORAGE_SIGNED_URL_EXPIRY || '60', 10),
  };
}

/**
 * Read embedding config from environment
 */
export function getEmbeddingConfig(): EmbeddingConfig {
  return {
    provider: (process.env.EMBEDDING_PROVIDER as 'mock' | 'gemini' | 'openai') || 'mock',
    model: process.env.EMBEDDING_MODEL || 'text-embedding-004',
    batchSize: parseInt(process.env.EMBEDDING_BATCH_SIZE || '10', 10),
    retryAttempts: parseInt(process.env.EMBEDDING_RETRY_ATTEMPTS || '3', 10),
    retryDelay: parseInt(process.env.EMBEDDING_RETRY_DELAY || '1000', 10),
    timeout: parseInt(process.env.EMBEDDING_TIMEOUT || '30000', 10),
  };
}

/**
 * Read auth config from environment
 */
export function getAuthConfig(): AppConfig['auth'] {
  return {
    jwtSecret: process.env.JWT_SECRET || 'development-secret-change-in-production',
    sessionTtlMinutes: parseInt(process.env.SESSION_TTL_MINUTES || '30', 10),
    refreshTokenTtlDays: parseInt(process.env.REFRESH_TOKEN_TTL_DAYS || '7', 10),
  };
}

/**
 * Full app config
 */
export function getAppConfig(): AppConfig {
  return {
    database: getDatabaseConfig(),
    vector: getVectorConfig(),
    storage: getStorageConfig(),
    embedding: getEmbeddingConfig(),
    auth: getAuthConfig(),
  };
}

/**
 * Validate production config
 */
export function validateProductionConfig(): void {
  const errors: string[] = [];
  
  if (process.env.NODE_ENV === 'production') {
    // Database required
    if (!process.env.DB_HOST) errors.push('DB_HOST required in production');
    if (!process.env.DB_NAME) errors.push('DB_NAME required in production');
    if (!process.env.DB_USER) errors.push('DB_USER required in production');
    
    // JWT secret must be changed
    const jwtSecret = process.env.JWT_SECRET || '';
    if (jwtSecret.includes('development') || jwtSecret.length < 32) {
      errors.push('JWT_SECRET must be set to a secure value in production');
    }
    
    // Storage required
    if (!process.env.S3_BUCKET) {
      // Local storage might be okay
      console.warn('⚠️  S3_BUCKET not set. Using local storage.');
    }
  }
  
  if (errors.length > 0) {
    throw new Error(`Configuration errors:\n${errors.join('\n')}`);
  }
}
