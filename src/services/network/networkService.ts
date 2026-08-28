/**
 * NetworkService — checks and reports the app's network connectivity status.
 *
 * Uses a lightweight health-check ping against the backend.
 * Designed to be swapped for a proper NetInfo implementation in Phase 2.
 */

import { API_BASE_URL } from '../../config/env';
import type { NetworkStatus } from '../../types';

class NetworkService {
  private _status: NetworkStatus = 'unknown';
  private _listeners: Array<(status: NetworkStatus) => void> = [];
  private _intervalId: ReturnType<typeof setInterval> | null = null;

  get status(): NetworkStatus {
    return this._status;
  }

  /** Start periodic connectivity checks (every 15 seconds) */
  startMonitoring(): void {
    void this._check();
    this._intervalId = setInterval(() => { void this._check(); }, 15_000);
  }

  stopMonitoring(): void {
    if (this._intervalId !== null) {
      clearInterval(this._intervalId);
      this._intervalId = null;
    }
  }

  /** Manually trigger a single check and return the result */
  async check(): Promise<NetworkStatus> {
    return this._check();
  }

  subscribe(listener: (status: NetworkStatus) => void): () => void {
    this._listeners.push(listener);
    // Immediately emit current status
    listener(this._status);
    return () => {
      this._listeners = this._listeners.filter((l) => l !== listener);
    };
  }

  private async _check(): Promise<NetworkStatus> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4_000);
      const res = await fetch(`${API_BASE_URL}/health`, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const next: NetworkStatus = res.ok ? 'online' : 'offline';
      this._emit(next);
      return next;
    } catch {
      this._emit('offline');
      return 'offline';
    }
  }

  private _emit(status: NetworkStatus): void {
    if (status !== this._status) {
      this._status = status;
      this._listeners.forEach((l) => l(status));
    }
  }
}

/** Singleton network service instance */
export const networkService = new NetworkService();
