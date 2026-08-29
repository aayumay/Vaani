/**
 * Type declarations for modules without bundled types
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

declare module 'pg' {
  export interface PoolConfig {
    host?: string;
    port?: number;
    database?: string;
    user?: string;
    password?: string;
    ssl?: boolean | object;
    max?: number;
    idleTimeoutMillis?: number;
    connectionTimeoutMillis?: number;
  }

  export class Pool {
    constructor(config?: PoolConfig);
    connect(): Promise<PoolClient>;
    query(sql: string, params?: any[]): Promise<QueryResult>;
    end(): Promise<void>;
    on(event: string, listener: (...args: any[]) => void): this;
  }

  export interface PoolClient {
    query(sql: string, params?: any[]): Promise<QueryResult>;
    release(): void;
  }

  export interface QueryResult {
    rows: any[];
    rowCount?: number;
  }
}

declare module 'uuid' {
  export function v4(): string;
  export function validate(uuid: string): boolean;
  export function version(uuid: string): number;
}
