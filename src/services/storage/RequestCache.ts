/**
 * RequestCache — Phase 8: Request Caching
 * 
 * Lightweight cache for read-heavy data.
 * Uses TTL for automatic invalidation.
 * Does NOT cache sensitive information indefinitely.
 */

// AsyncStorage is available via expo - use dynamic import to handle web
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const AsyncStorage = (globalThis as any).AsyncStorage || {
  getItem: async () => null,
  setItem: async () => {},
  removeItem: async () => {},
  getAllKeys: async () => [] as string[],
  multiRemove: async () => {},
};

// ─── Types ─────────────────────────────────────────────────────────────────

export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number; // milliseconds
  key: string;
}

export interface CacheConfig {
  maxSize?: number;
  defaultTTL?: number;
}

export type CacheKey = 
  | 'schemes'
  | 'scheme_details'
  | 'sources'
  | 'eligibility_results'
  | 'document_types'
  | 'user_profile'
  | string;

interface StoredCache {
  entries: Record<string, CacheEntry<unknown>>;
  lastCleanup: number;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const CACHE_PREFIX = '@vaani_cache:';
const MAX_CACHE_SIZE = 50;
const DEFAULT_TTL = 5 * 60 * 1000; // 5 minutes
const CLEANUP_INTERVAL = 60 * 1000; // 1 minute
const MAX_AGE_BEFORE_CLEANUP = 10 * 60 * 1000; // 10 minutes

// TTL configurations by cache type
const TTL_CONFIG: Record<CacheKey, number> = {
  schemes: 5 * 60 * 1000, // 5 minutes
  scheme_details: 10 * 60 * 1000, // 10 minutes
  sources: 30 * 60 * 1000, // 30 minutes
  eligibility_results: 15 * 60 * 1000, // 15 minutes
  document_types: 60 * 60 * 1000, // 1 hour
  user_profile: 5 * 60 * 1000, // 5 minutes
};

// ─── Service ─────────────────────────────────────────────────────────────────

export class RequestCache {
  private _memoryCache: Map<string, CacheEntry<unknown>> = new Map();
  private _config: Required<CacheConfig>;
  private _cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor(config: CacheConfig = {}) {
    this._config = {
      maxSize: config.maxSize ?? MAX_CACHE_SIZE,
      defaultTTL: config.defaultTTL ?? DEFAULT_TTL,
    };
  }

  /**
   * Initialize cache - load from AsyncStorage
   */
  async initialize(): Promise<void> {
    await this._loadFromStorage();
    this._startCleanupInterval();
  }

  /**
   * Get a cached value
   */
  async get<T>(key: string): Promise<T | null> {
    // Check memory first
    const memEntry = this._memoryCache.get(key);
    if (memEntry && !this._isExpired(memEntry)) {
      return memEntry.data as T;
    }

    // Check AsyncStorage
    try {
      const raw = await AsyncStorage.getItem(CACHE_PREFIX + key);
      if (raw) {
        const entry = JSON.parse(raw) as CacheEntry<T>;
        if (!this._isExpired(entry)) {
          // Promote to memory
          this._memoryCache.set(key, entry);
          return entry.data;
        } else {
          // Remove expired
          await AsyncStorage.removeItem(CACHE_PREFIX + key);
        }
      }
    } catch {
      // Ignore storage errors
    }

    return null;
  }

  /**
   * Set a cached value
   */
  async set<T>(key: string, data: T, ttl?: number): Promise<void> {
    const entryTtl = ttl ?? TTL_CONFIG[key as CacheKey] ?? this._config.defaultTTL;
    
    const entry: CacheEntry<T> = {
      data,
      timestamp: Date.now(),
      ttl: entryTtl,
      key,
    };

    // Update memory cache
    this._memoryCache.set(key, entry as CacheEntry<unknown>);

    // Enforce max size - evict oldest if needed
    if (this._memoryCache.size > this._config.maxSize) {
      await this._evictOldest();
    }

    // Persist to AsyncStorage
    try {
      await AsyncStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry));
    } catch {
      // Ignore storage errors
    }
  }

  /**
   * Check if a key exists and is valid
   */
  async has(key: string): Promise<boolean> {
    const entry = this._memoryCache.get(key);
    if (entry && !this._isExpired(entry)) {
      return true;
    }

    try {
      const raw = await AsyncStorage.getItem(CACHE_PREFIX + key);
      if (raw) {
        const entry = JSON.parse(raw);
        return !this._isExpired(entry);
      }
    } catch {
      // Ignore
    }

    return false;
  }

  /**
   * Remove a specific cache entry
   */
  async remove(key: string): Promise<void> {
    this._memoryCache.delete(key);
    try {
      await AsyncStorage.removeItem(CACHE_PREFIX + key);
    } catch {
      // Ignore
    }
  }

  /**
   * Invalidate entries matching a pattern
   */
  async invalidatePattern(pattern: string): Promise<void> {
    const regex = new RegExp(pattern);
    
    // Memory cache
    for (const key of this._memoryCache.keys()) {
      if (regex.test(key)) {
        this._memoryCache.delete(key);
      }
    }

    // AsyncStorage - get all keys and filter
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const cacheKeys = allKeys.filter((k: string) => k.startsWith(CACHE_PREFIX) && regex.test(k.replace(CACHE_PREFIX, '')));
      
      for (const key of cacheKeys) {
        await AsyncStorage.removeItem(key);
      }
    } catch {
      // Ignore
    }
  }

  /**
   * Clear all cache
   */
  async clear(): Promise<void> {
    this._memoryCache.clear();
    
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const cacheKeys = allKeys.filter((k: string) => k.startsWith(CACHE_PREFIX));
      await AsyncStorage.multiRemove(cacheKeys);
    } catch {
      // Ignore
    }
  }

  /**
   * Get cache statistics
   */
  async getStats(): Promise<{
    memoryCount: number;
    storageCount: number;
    totalSize: number;
    oldestEntry: number | null;
  }> {
    let storageCount = 0;
    let totalSize = 0;
    let oldestEntry: number | null = null;

    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const cacheKeys = allKeys.filter((k: string) => k.startsWith(CACHE_PREFIX));
      storageCount = cacheKeys.length;

      for (const key of cacheKeys) {
        const raw = await AsyncStorage.getItem(key);
        if (raw) {
          totalSize += raw.length;
          const entry = JSON.parse(raw);
          if (!oldestEntry || entry.timestamp < oldestEntry) {
            oldestEntry = entry.timestamp;
          }
        }
      }
    } catch {
      // Ignore
    }

    return {
      memoryCount: this._memoryCache.size,
      storageCount,
      totalSize,
      oldestEntry,
    };
  }

  /**
   * Stop cleanup interval
   */
  stop(): void {
    if (this._cleanupInterval !== null) {
      clearInterval(this._cleanupInterval);
      this._cleanupInterval = null;
    }
  }

  // ─── Private methods ────────────────────────────────────────────────────────

  private _isExpired(entry: CacheEntry<unknown>): boolean {
    return Date.now() - entry.timestamp > entry.ttl;
  }

  private async _evictOldest(): Promise<void> {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;

    for (const [key, entry] of this._memoryCache.entries()) {
      if (entry.timestamp < oldestTime) {
        oldestTime = entry.timestamp;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this._memoryCache.delete(oldestKey);
      try {
        await AsyncStorage.removeItem(CACHE_PREFIX + oldestKey);
      } catch {
        // Ignore
      }
    }
  }

  private async _loadFromStorage(): Promise<void> {
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const cacheKeys = allKeys.filter((k: string) => k.startsWith(CACHE_PREFIX));

      for (const key of cacheKeys) {
        const raw = await AsyncStorage.getItem(key);
        if (raw) {
          const entry = JSON.parse(raw) as CacheEntry<unknown>;
          if (!this._isExpired(entry)) {
            this._memoryCache.set(entry.key, entry);
          } else {
            await AsyncStorage.removeItem(key);
          }
        }
      }
    } catch {
      // Ignore storage errors
    }
  }

  private _startCleanupInterval(): void {
    this._cleanupInterval = setInterval(() => {
      void this._cleanup();
    }, CLEANUP_INTERVAL);
  }

  private async _cleanup(): Promise<void> {
    // Remove expired entries from memory
    for (const [key, entry] of this._memoryCache.entries()) {
      if (this._isExpired(entry)) {
        this._memoryCache.delete(key);
      }
    }

    // AsyncStorage cleanup
    try {
      const allKeys = await AsyncStorage.getAllKeys();
      const cacheKeys = allKeys.filter((k: string) => k.startsWith(CACHE_PREFIX));

      for (const key of cacheKeys) {
        const raw = await AsyncStorage.getItem(key);
        if (raw) {
          const entry = JSON.parse(raw);
          if (this._isExpired(entry)) {
            await AsyncStorage.removeItem(key);
          }
        }
      }
    } catch {
      // Ignore
    }
  }
}

// ─── Singleton ───────────────────────────────────────────────────────────────

export const requestCache = new RequestCache();

export default requestCache;
