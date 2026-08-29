/**
 * Rate Limiter - Phase 15
 * 
 * Production rate limiting for API endpoints.
 * In-memory implementation with sliding window.
 */

export interface RateLimitConfig {
  windowMs: number;       // Time window in milliseconds
  maxRequests: number;    // Max requests per window
  keyPrefix: string;      // Prefix for Redis/storage keys
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;       // Timestamp when limit resets
  retryAfterMs?: number; // If not allowed, when to retry
}

/**
 * Rate limiter using sliding window algorithm
 */
export class RateLimiter {
  private limits: Map<string, { count: number; resetAt: number }> = new Map();
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor(private configs: Record<string, RateLimitConfig>) {
    // Cleanup expired entries periodically
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 60000); // Every minute
  }

  /**
   * Check rate limit for a key
   */
  check(key: string, limitName: string = 'default'): RateLimitResult {
    const config = this.configs[limitName] || this.configs['default'];
    if (!config) {
      return { allowed: true, limit: 0, remaining: 0, resetAt: Date.now() };
    }

    const fullKey = `${config.keyPrefix}:${key}`;
    const now = Date.now();
    const windowStart = now - config.windowMs;

    let entry = this.limits.get(fullKey);

    // Reset if window has expired
    if (!entry || entry.resetAt < now) {
      entry = { count: 0, resetAt: now + config.windowMs };
      this.limits.set(fullKey, entry);
    }

    // Check limit
    const allowed = entry.count < config.maxRequests;
    const remaining = Math.max(0, config.maxRequests - entry.count);

    if (allowed) {
      entry.count++;
    }

    const resetAt = entry.resetAt;
    const retryAfterMs = allowed ? undefined : resetAt - now;

    return {
      allowed,
      limit: config.maxRequests,
      remaining,
      resetAt,
      retryAfterMs,
    };
  }

  /**
   * Reset rate limit for a key
   */
  reset(key: string, limitName: string = 'default'): void {
    const config = this.configs[limitName] || this.configs['default'];
    if (!config) return;

    const fullKey = `${config.keyPrefix}:${key}`;
    this.limits.delete(fullKey);
  }

  /**
   * Get current usage for a key
   */
  getUsage(key: string, limitName: string = 'default'): { count: number; limit: number } {
    const config = this.configs[limitName] || this.configs['default'];
    if (!config) return { count: 0, limit: 0 };

    const fullKey = `${config.keyPrefix}:${key}`;
    const entry = this.limits.get(fullKey);
    const now = Date.now();

    if (!entry || entry.resetAt < now) {
      return { count: 0, limit: config.maxRequests };
    }

    return { count: entry.count, limit: config.maxRequests };
  }

  /**
   * Cleanup expired entries
   */
  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.limits.entries()) {
      if (entry.resetAt < now) {
        this.limits.delete(key);
      }
    }
  }

  /**
   * Shutdown the rate limiter
   */
  shutdown(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.limits.clear();
  }
}

// ─── Default rate limit configurations ─────────────────────────────────────────

export const DEFAULT_RATE_LIMITS: Record<string, RateLimitConfig> = {
  // Strict limits for expensive operations
  conversation: {
    windowMs: 60 * 1000,     // 1 minute
    maxRequests: 20,          // 20 requests per minute
    keyPrefix: 'rl:conversation',
  },
  documentUpload: {
    windowMs: 60 * 1000,     // 1 minute
    maxRequests: 5,           // 5 uploads per minute
    keyPrefix: 'rl:document',
  },
  documentProcess: {
    windowMs: 60 * 1000,     // 1 minute
    maxRequests: 3,           // 3 processing requests per minute
    keyPrefix: 'rl:process',
  },
  aiInference: {
    windowMs: 60 * 1000,     // 1 minute
    maxRequests: 10,          // 10 AI requests per minute
    keyPrefix: 'rl:ai',
  },
  embedding: {
    windowMs: 60 * 1000,     // 1 minute
    maxRequests: 30,          // 30 embedding requests per minute
    keyPrefix: 'rl:embedding',
  },
  auth: {
    windowMs: 60 * 1000,     // 1 minute
    maxRequests: 10,          // 10 auth requests per minute
    keyPrefix: 'rl:auth',
  },
  admin: {
    windowMs: 60 * 1000,     // 1 minute
    maxRequests: 30,          // 30 admin requests per minute
    keyPrefix: 'rl:admin',
  },
  knowledgeIngestion: {
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 10,           // 10 ingestion requests per hour
    keyPrefix: 'rl:ingestion',
  },
  sourceFetch: {
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 100,           // 100 fetches per hour
    keyPrefix: 'rl:fetch',
  },
  // Default fallback
  default: {
    windowMs: 60 * 1000,     // 1 minute
    maxRequests: 100,          // 100 requests per minute
    keyPrefix: 'rl:default',
  },
};

// ─── Rate limiter singleton ────────────────────────────────────────────────────

let rateLimiter: RateLimiter | null = null;

export function getRateLimiter(): RateLimiter {
  if (!rateLimiter) {
    rateLimiter = new RateLimiter(DEFAULT_RATE_LIMITS);
  }
  return rateLimiter;
}

// ─── Express middleware helper ────────────────────────────────────────────────

export function createRateLimitMiddleware(limitName: string) {
  return (req: any, res: any, next: any) => {
    // Use IP address as key (in production, use proper user identification)
    const key = req.ip || req.connection.remoteAddress || 'unknown';
    
    // Check if admin endpoint (should have admin user ID)
    if (limitName === 'admin' && req.user?.id) {
      // Use user ID for authenticated admin requests
      return checkAndRespond(`admin:${req.user.id}`, limitName, res, next);
    }
    
    return checkAndRespond(key, limitName, res, next);
  };
}

function checkAndRespond(key: string, limitName: string, res: any, next: any) {
  const limiter = getRateLimiter();
  const result = limiter.check(key, limitName);

  // Set rate limit headers
  res.set({
    'X-RateLimit-Limit': result.limit.toString(),
    'X-RateLimit-Remaining': result.remaining.toString(),
    'X-RateLimit-Reset': result.resetAt.toString(),
  });

  if (!result.allowed) {
    res.set('Retry-After', Math.ceil((result.retryAfterMs || 0) / 1000).toString());
    return res.status(429).json({
      error: 'Too Many Requests',
      message: 'Rate limit exceeded. Please wait before trying again.',
      retryAfterMs: result.retryAfterMs,
      limit: result.limit,
      windowMs: DEFAULT_RATE_LIMITS[limitName]?.windowMs || 60000,
    });
  }

  next();
}

// ─── Specific endpoint rate limiters ─────────────────────────────────────────

export const conversationRateLimit = createRateLimitMiddleware('conversation');
export const documentUploadRateLimit = createRateLimitMiddleware('documentUpload');
export const documentProcessRateLimit = createRateLimitMiddleware('documentProcess');
export const aiInferenceRateLimit = createRateLimitMiddleware('aiInference');
export const embeddingRateLimit = createRateLimitMiddleware('embedding');
export const authRateLimit = createRateLimitMiddleware('auth');
export const adminRateLimit = createRateLimitMiddleware('admin');
export const knowledgeIngestionRateLimit = createRateLimitMiddleware('knowledgeIngestion');
export const sourceFetchRateLimit = createRateLimitMiddleware('sourceFetch');
