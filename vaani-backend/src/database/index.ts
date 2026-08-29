/**
 * Database Connection Pool - Phase 13
 * 
 * PostgreSQL connection pool with graceful degradation.
 * Falls back to in-memory implementations when database is unavailable.
 */

import { getDatabaseConfig, getAppConfig } from '../config.database';

let pool: any = null;
let isConnected = false;
let connectionError: string | null = null;

/**
 * Create PostgreSQL connection pool
 */
export async function createPool(): Promise<any> {
  try {
    // Dynamic import to avoid requiring pg when not configured
    const { Pool } = await import('pg');
    const config = getDatabaseConfig();
    
    pool = new Pool({
      host: config.host,
      port: config.port,
      database: config.database,
      user: config.user,
      password: config.password,
      ssl: config.ssl ? { rejectUnauthorized: false } : false,
      max: config.maxConnections,
      idleTimeoutMillis: config.idleTimeout,
      connectionTimeoutMillis: config.connectionTimeout,
    });

    // Test connection
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    
    isConnected = true;
    connectionError = null;
    console.log(`✅ PostgreSQL connected: ${config.host}:${config.port}/${config.database}`);
    
    // Handle pool errors
    pool.on('error', (err: Error) => {
      console.error('Unexpected PostgreSQL error:', err.message);
      isConnected = false;
      connectionError = err.message;
    });

    return pool;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.warn(`⚠️  PostgreSQL connection failed: ${message}`);
    console.warn('   Falling back to in-memory storage. Set DB_* env vars for production.');
    isConnected = false;
    connectionError = message;
    return null;
  }
}

/**
 * Get pool instance
 */
export function getPool(): any {
  return pool;
}

/**
 * Check if connected
 */
export function isDatabaseConnected(): boolean {
  return isConnected;
}

/**
 * Get connection error if any
 */
export function getConnectionError(): string | null {
  return connectionError;
}

/**
 * Close pool
 */
export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    isConnected = false;
    connectionError = null;
    console.log('PostgreSQL connection closed');
  }
}

/**
 * Execute query with error handling
 */
export async function query<T = any>(
  sql: string,
  params?: any[]
): Promise<{ rows: T[]; rowCount?: number }> {
  if (!pool || !isConnected) {
    throw new Error('Database not connected. Set DB_HOST, DB_NAME, DB_USER, DB_PASSWORD.');
  }
  
  try {
    const result = await pool.query(sql, params);
    return { rows: result.rows, rowCount: result.rowCount };
  } catch (error) {
    console.error('Database query error:', error instanceof Error ? error.message : error);
    throw error;
  }
}

/**
 * Execute transaction
 */
export async function transaction<T>(
  callback: (client: any) => Promise<T>
): Promise<T> {
  if (!pool || !isConnected) {
    throw new Error('Database not connected. Set DB_HOST, DB_NAME, DB_USER, DB_PASSWORD.');
  }
  
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Health check for database
 */
export async function getDatabaseHealth(): Promise<{
  connected: boolean;
  error?: string;
  latencyMs?: number;
  version?: string;
}> {
  if (!pool || !isConnected) {
    return {
      connected: false,
      error: connectionError || 'Not connected',
    };
  }

  try {
    const start = Date.now();
    const result = await pool.query('SELECT version()');
    const latencyMs = Date.now() - start;
    
    return {
      connected: true,
      latencyMs,
      version: result.rows[0]?.version,
    };
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
