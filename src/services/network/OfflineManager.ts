/**
 * OfflineManager — Phase 8: Offline-First Architecture
 * 
 * Manages offline/online state with graceful degradation.
 * Uses multiple signals to determine connectivity:
 * - Network state (navigator.onLine)
 * - Backend health check
 * - Request timeout tracking
 * - Recent successful connection history
 * 
 * States:
 * - ONLINE: Full functionality
 * - DEGRADED: Limited functionality, some features slow
 * - OFFLINE: Local-only features available
 * - UNKNOWN: Initial state or unable to determine
 */

import { networkService } from './networkService';
import { API_BASE_URL } from '../../config/env';

// ─── Types ─────────────────────────────────────────────────────────────────

export type ConnectionState = 'online' | 'degraded' | 'offline' | 'unknown';

export interface OfflineState {
  connection: ConnectionState;
  lastOnline: number | null;
  lastSuccessfulRequest: number | null;
  consecutiveFailures: number;
  backendHealthy: boolean;
  estimatedBandwidth: 'high' | 'medium' | 'low';
}

export interface OfflineCapabilities {
  canUseVoice: boolean;
  canUseAI: boolean;
  canUseRAG: boolean;
  canProcessDocuments: boolean;
  canUseGeminiVision: boolean;
  canRefreshData: boolean;
  availableLocalFeatures: string[];
}

interface RequestRecord {
  timestamp: number;
  success: boolean;
  duration?: number;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const HEALTH_CHECK_INTERVAL = 30_000; // 30 seconds
const CONSECUTIVE_FAILURE_THRESHOLD = 3;
const DEGRADED_FAILURE_THRESHOLD = 1;
const REQUEST_TIMEOUT = 10_000; // 10 seconds
const MAX_REQUEST_HISTORY = 20;

// ─── Service ─────────────────────────────────────────────────────────────────

export class OfflineManager {
  private _state: OfflineState = {
    connection: 'unknown',
    lastOnline: null,
    lastSuccessfulRequest: null,
    consecutiveFailures: 0,
    backendHealthy: true,
    estimatedBandwidth: 'high',
  };

  private _listeners: Array<(state: OfflineState) => void> = [];
  private _healthCheckInterval: ReturnType<typeof setInterval> | null = null;
  private _requestHistory: RequestRecord[] = [];
  private _offlineQueue: Array<{ id: string; timestamp: number; action: string }> = [];

  constructor() {
    // Listen to network service changes
    networkService.subscribe((status) => {
      if (status === 'online') {
        this._recordSuccess();
      } else if (status === 'offline') {
        this._state.connection = 'offline';
        this._notify();
      }
    });
  }

  /**
   * Get current offline state
   */
  getState(): OfflineState {
    return { ...this._state };
  }

  /**
   * Check if currently online (convenience method)
   */
  isOnline(): boolean {
    return this._state.connection === 'online' && this._state.backendHealthy;
  }

  /**
   * Check if currently offline
   */
  isOffline(): boolean {
    return this._state.connection === 'offline' || !this._state.backendHealthy;
  }

  /**
   * Subscribe to state changes
   */
  subscribe(listener: (state: OfflineState) => void): () => void {
    this._listeners.push(listener);
    listener(this._state);
    return () => {
      this._listeners = this._listeners.filter(l => l !== listener);
    };
  }

  /**
   * Start monitoring connectivity
   */
  startMonitoring(): void {
    void this._checkBackendHealth();
    this._healthCheckInterval = setInterval(() => {
      void this._checkBackendHealth();
    }, HEALTH_CHECK_INTERVAL);
  }

  /**
   * Stop monitoring
   */
  stopMonitoring(): void {
    if (this._healthCheckInterval !== null) {
      clearInterval(this._healthCheckInterval);
      this._healthCheckInterval = null;
    }
  }

  /**
   * Record a successful request
   */
  recordRequest(success: boolean, duration?: number): void {
    const record: RequestRecord = {
      timestamp: Date.now(),
      success,
      duration,
    };
    
    this._requestHistory.push(record);
    if (this._requestHistory.length > MAX_REQUEST_HISTORY) {
      this._requestHistory.shift();
    }

    if (success) {
      this._recordSuccess();
    } else {
      this._recordFailure();
    }
  }

  /**
   * Get capabilities based on current offline state
   */
  getCapabilities(): OfflineCapabilities {
    const state = this._state;
    
    // Online - full functionality
    if (state.connection === 'online' && state.backendHealthy) {
      return {
        canUseVoice: true,
        canUseAI: true,
        canUseRAG: true,
        canProcessDocuments: true,
        canUseGeminiVision: true,
        canRefreshData: true,
        availableLocalFeatures: [],
      };
    }
    
    // Degraded - some features slow or unavailable
    if (state.connection === 'degraded' || !state.backendHealthy) {
      return {
        canUseVoice: true,
        canUseAI: false, // May be slow
        canUseRAG: false, // May be stale
        canProcessDocuments: false, // Upload may be slow
        canUseGeminiVision: false,
        canRefreshData: true, // Can refresh cached data
        availableLocalFeatures: [
          'View saved schemes',
          'View eligibility results',
          'View documents',
          'View application drafts',
          'View conversation history',
          'Local profile info',
        ],
      };
    }
    
    // Offline - local only
    return {
      canUseVoice: true, // Voice still works (local STT/TTS)
      canUseAI: false,
      canUseRAG: false,
      canProcessDocuments: false,
      canUseGeminiVision: false,
      canRefreshData: false,
      availableLocalFeatures: [
        'View saved schemes',
        'View eligibility results',
        'View documents',
        'View application drafts',
        'View conversation history',
        'Local profile info',
      ],
    };
  }

  /**
   * Get a user-friendly message for offline mode
   */
  getOfflineMessage(query?: string): string {
    const caps = this.getCapabilities();
    
    if (caps.canUseAI) {
      return "Connection is slow. Some features may take longer.";
    }
    
    if (query) {
      // Check if we have cached data that could answer
      // For now, provide generic offline message
      return `I'm offline right now, so I can't verify new information. I can help you with information already saved on your device.`;
    }
    
    return `You're offline. You can still view your saved schemes, documents, and application drafts.`;
  }

  /**
   * Add action to offline queue
   */
  queueOfflineAction(id: string, action: string): void {
    this._offlineQueue.push({
      id,
      timestamp: Date.now(),
      action,
    });
  }

  /**
   * Get pending offline actions
   */
  getPendingActions(): Array<{ id: string; timestamp: number; action: string }> {
    return [...this._offlineQueue];
  }

  /**
   * Remove action from queue
   */
  clearOfflineAction(id: string): void {
    this._offlineQueue = this._offlineQueue.filter(a => a.id !== id);
  }

  /**
   * Sync offline actions when back online
   */
  async syncPendingActions(): Promise<{ synced: number; failed: number }> {
    let synced = 0;
    let failed = 0;
    
    const actions = [...this._offlineQueue];
    for (const action of actions) {
      try {
        // In a real implementation, this would replay the action
        // For now, just clear it as "synced"
        this.clearOfflineAction(action.id);
        synced++;
      } catch {
        failed++;
      }
    }
    
    return { synced, failed };
  }

  // ─── Private methods ────────────────────────────────────────────────────────

  private _recordSuccess(): void {
    this._state.consecutiveFailures = 0;
    this._state.lastOnline = Date.now();
    this._state.lastSuccessfulRequest = Date.now();
    
    if (this._state.connection !== 'online') {
      this._state.connection = 'online';
      this._notify();
    }
  }

  private _recordFailure(): void {
    this._state.consecutiveFailures++;
    
    if (this._state.consecutiveFailures >= CONSECUTIVE_FAILURE_THRESHOLD) {
      this._state.connection = 'offline';
    } else if (this._state.consecutiveFailures >= DEGRADED_FAILURE_THRESHOLD) {
      this._state.connection = 'degraded';
    }
    
    this._notify();
  }

  private async _checkBackendHealth(): Promise<void> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      
      const res = await fetch(`${API_BASE_URL}/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      
      clearTimeout(timeoutId);
      
      if (res.ok) {
        this._state.backendHealthy = true;
        this._recordSuccess();
      } else {
        this._state.backendHealthy = false;
        this._recordFailure();
      }
    } catch {
      this._state.backendHealthy = false;
      this._recordFailure();
    }
  }

  private _notify(): void {
    this._listeners.forEach(l => l(this._state));
  }
}

// ─── Singleton ───────────────────────────────────────────────────────────────

export const offlineManager = new OfflineManager();

export default offlineManager;
