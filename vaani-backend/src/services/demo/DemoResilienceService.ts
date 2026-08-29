/**
 * Demo Resilience Service - Phase 20
 * 
 * Provides safe fallbacks for demo mode.
 * Ensures demo never fails because of external dependencies.
 * 
 * IMPORTANT: Fallbacks must be honest - never pretend mock data is real.
 */

export type ResilienceStatus = 'LIVE' | 'DEMO' | 'CACHED' | 'UNAVAILABLE';

export interface ResilienceResult<T> {
  status: ResilienceStatus;
  data: T | null;
  source: string;
  message: string;
  timestamp: string;
}

export interface FallbackOptions {
  enableCache?: boolean;
  enableOffline?: boolean;
  maxRetries?: number;
  retryDelay?: number;
}

/**
 * Demo Resilience Service
 * 
 * Wraps external dependencies with safe fallbacks.
 * Every method must return honest status about the data source.
 */
export class DemoResilienceService {
  
  /**
   * Execute with AI resilience
   */
  async withAI<T>(
    realCall: () => Promise<T>,
    fallback: () => T,
    options: FallbackOptions = {}
  ): Promise<ResilienceResult<T>> {
    const startTime = Date.now();
    
    try {
      const data = await this.withTimeout(realCall(), 5000); // 5 second timeout
      
      return {
        status: 'LIVE',
        data,
        source: 'gemini',
        message: 'Response from Gemini AI',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.warn('[DemoResilience] AI call failed, using fallback:', error instanceof Error ? error.message : 'Unknown');
      
      return {
        status: 'DEMO',
        data: fallback(),
        source: 'mock',
        message: 'Demo information — live AI unavailable',
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Execute with database resilience
   */
  async withDatabase<T>(
    realCall: () => Promise<T>,
    fallback: T,
    options: FallbackOptions = {}
  ): Promise<ResilienceResult<T>> {
    try {
      const data = await realCall();
      
      return {
        status: 'LIVE',
        data,
        source: 'postgresql',
        message: 'Data from PostgreSQL database',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.warn('[DemoResilience] Database call failed, using fallback:', error instanceof Error ? error.message : 'Unknown');
      
      return {
        status: 'DEMO',
        data: fallback,
        source: 'memory',
        message: 'Demo information — live database unavailable',
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Execute with OCR resilience
   */
  async withOCR<T>(
    realCall: () => Promise<T>,
    fallback: () => T,
    options: FallbackOptions = {}
  ): Promise<ResilienceResult<T>> {
    try {
      const data = await this.withTimeout(realCall(), 15000); // 15 second timeout
      
      return {
        status: 'LIVE',
        data,
        source: 'gemini-vision',
        message: 'Extraction from Gemini Vision OCR',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.warn('[DemoResilience] OCR call failed, using fallback:', error instanceof Error ? error.message : 'Unknown');
      
      return {
        status: 'DEMO',
        data: fallback(),
        source: 'mock',
        message: 'Demo extraction — live OCR unavailable',
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Execute with storage resilience
   */
  async withStorage<T>(
    realCall: () => Promise<T>,
    fallback: () => T,
    options: FallbackOptions = {}
  ): Promise<ResilienceResult<T>> {
    try {
      const data = await realCall();
      
      return {
        status: 'LIVE',
        data,
        source: 's3',
        message: 'Document from S3 storage',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.warn('[DemoResilience] Storage call failed, using fallback:', error instanceof Error ? error.message : 'Unknown');
      
      return {
        status: 'DEMO',
        data: fallback(),
        source: 'local',
        message: 'Document from local storage — live S3 unavailable',
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Execute with embedding resilience
   */
  async withEmbeddings<T>(
    realCall: () => Promise<T>,
    fallback: () => T,
    options: FallbackOptions = {}
  ): Promise<ResilienceResult<T>> {
    try {
      const data = await realCall();
      
      return {
        status: 'LIVE',
        data,
        source: 'gemini-embedding',
        message: 'Embeddings from Gemini',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.warn('[DemoResilience] Embedding call failed, using fallback:', error instanceof Error ? error.message : 'Unknown');
      
      return {
        status: 'DEMO',
        data: fallback(),
        source: 'mock',
        message: 'Demo embeddings — semantic search limited',
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Execute with network resilience
   */
  async withNetwork<T>(
    realCall: () => Promise<T>,
    fallback: () => T,
    options: FallbackOptions = {}
  ): Promise<ResilienceResult<T>> {
    const maxRetries = options.maxRetries || 3;
    const retryDelay = options.retryDelay || 1000;
    
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const data = await realCall();
        
        return {
          status: 'LIVE',
          data,
          source: 'network',
          message: 'Data from network',
          timestamp: new Date().toISOString(),
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error('Unknown error');
        
        if (attempt < maxRetries - 1) {
          await this.sleep(retryDelay * Math.pow(2, attempt)); // Exponential backoff
        }
      }
    }
    
    console.warn('[DemoResilience] Network call failed after retries, using fallback:', lastError?.message);
    
    return {
      status: 'UNAVAILABLE',
      data: fallback(),
      source: 'fallback',
      message: 'Network unavailable — using cached data',
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Get cached data with resilience
   */
  async getCached<T>(
    cacheKey: string,
    realCall: () => Promise<T>,
    fallback: T,
    maxAgeMs: number = 3600000 // 1 hour default
  ): Promise<ResilienceResult<T>> {
    const cached = this.getFromCache<T>(cacheKey);
    
    if (cached && !this.isCacheExpired(cached.timestamp, maxAgeMs)) {
      return {
        status: 'CACHED',
        data: cached.data,
        source: 'cache',
        message: 'Cached data (fresh)',
        timestamp: cached.timestamp,
      };
    }
    
    if (cached) {
      return {
        status: 'CACHED',
        data: cached.data,
        source: 'cache',
        message: 'Cached data (may be stale)',
        timestamp: cached.timestamp,
      };
    }
    
    try {
      const data = await realCall();
      this.setCache(cacheKey, data);
      
      return {
        status: 'LIVE',
        data,
        source: 'network',
        message: 'Fresh data from network',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.warn('[DemoResilience] Network call failed, using fallback:', error instanceof Error ? error.message : 'Unknown');
      
      return {
        status: 'DEMO',
        data: fallback,
        source: 'fallback',
        message: 'Demo information — network unavailable',
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Check if service is available
   */
  isAvailable(service: 'ai' | 'database' | 'storage' | 'ocr' | 'embeddings'): boolean {
    switch (service) {
      case 'ai':
      case 'ocr':
      case 'embeddings':
        return !!(process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.includes('demo'));
      case 'database':
        return !!process.env.DB_HOST;
      case 'storage':
        return true; // Always available with local fallback
      default:
        return false;
    }
  }

  /**
   * Get resilience status for all services
   */
  getAllStatuses(): Record<string, ResilienceStatus> {
    return {
      ai: this.isAvailable('ai') ? 'LIVE' : 'DEMO',
      database: this.isAvailable('database') ? 'LIVE' : 'DEMO',
      storage: this.isAvailable('storage') ? 'LIVE' : 'CACHED',
      ocr: this.isAvailable('ocr') ? 'LIVE' : 'DEMO',
      embeddings: this.isAvailable('embeddings') ? 'LIVE' : 'DEMO',
    };
  }

  // Private helpers
  
  private async withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    const timeout = new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error('Operation timed out')), ms);
    });
    return Promise.race([promise, timeout]);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private cache: Map<string, { data: any; timestamp: string }> = new Map();

  private getFromCache<T>(key: string): { data: T; timestamp: string } | null {
    const cached = this.cache.get(key);
    if (!cached) return null;
    return cached as { data: T; timestamp: string };
  }

  private setCache(key: string, data: any): void {
    this.cache.set(key, {
      data,
      timestamp: new Date().toISOString(),
    });
  }

  private isCacheExpired(timestamp: string, maxAgeMs: number): boolean {
    const age = Date.now() - new Date(timestamp).getTime();
    return age > maxAgeMs;
  }
}

// Singleton instance
export const demoResilience = new DemoResilienceService();
