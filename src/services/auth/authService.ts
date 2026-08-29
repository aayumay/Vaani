/**
 * Auth Service — Phase 14 Mobile ↔ Backend Integration
 * 
 * Handles authentication:
 * - Login/session initialization
 * - Access token storage
 * - Refresh token handling
 * - Logout
 * - Session restoration
 * - Authenticated API requests
 */

import { apiClient } from '../api/apiClient';
import { offlineManager } from '../network/OfflineManager';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface LoginCredentials {
  userId?: string;  // Optional for development
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface User {
  userId: string;
  name?: string;
  language?: string;
  createdAt?: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  isLoading: boolean;
  error: string | null;
}

export interface LoginResult {
  success: boolean;
  user?: User;
  error?: string;
}

// ─── Auth Service ─────────────────────────────────────────────────────────────

class AuthService {
  private currentUser: User | null = null;
  private listeners: Set<(state: AuthState) => void> = new Set();
  private _isAuthenticated = false;

  /**
   * Subscribe to auth state changes
   */
  subscribe(listener: (state: AuthState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Notify all listeners of state change
   */
  private notify(): void {
    const state = this.getState();
    this.listeners.forEach(listener => listener(state));
  }

  /**
   * Get current auth state
   */
  getState(): AuthState {
    return {
      isAuthenticated: this._isAuthenticated,
      user: this.currentUser,
      isLoading: false,
      error: null,
    };
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    return this._isAuthenticated;
  }

  /**
   * Get current user
   */
  getUser(): User | null {
    return this.currentUser;
  }

  /**
   * Initialize auth state from stored tokens
   * Call this on app startup
   */
  async initialize(): Promise<void> {
    // Check if we have stored tokens
    if (apiClient.isAuthenticated()) {
      // Verify token is still valid
      const healthCheck = await apiClient.get<{ authenticated: boolean }>('/api/v1/auth/verify');
      if (healthCheck.success && healthCheck.data?.authenticated) {
        this._isAuthenticated = true;
        this.notify();
        return;
      }
      // Token invalid, clear it
      apiClient.clearTokens();
    }
    this._isAuthenticated = false;
    this.notify();
  }

  /**
   * Login with optional user ID
   * Development mode: auto-creates a dev user
   */
  async login(credentials?: LoginCredentials): Promise<LoginResult> {
    try {
      // Check network first
      if (!offlineManager.isOnline()) {
        // For development, allow offline login
        if (process.env.NODE_ENV === 'development') {
          return this.devLogin(credentials);
        }
        return {
          success: false,
          error: 'You appear to be offline. Please check your connection.',
        };
      }

      // Call backend auth endpoint
      const response = await apiClient.post<{
        success: boolean;
        user?: User;
        accessToken?: string;
        refreshToken?: string;
        error?: string;
      }>('/api/v1/auth/login', {
        body: credentials || {},
      });

      if (response.success && response.data) {
        const { user, accessToken, refreshToken } = response.data;

        if (accessToken) {
          apiClient.setAccessToken(accessToken);
        }
        if (refreshToken) {
          apiClient.setRefreshToken(refreshToken);
        }

        this.currentUser = user || null;
        this._isAuthenticated = true;
        this.notify();

        return { success: true, user: this.currentUser || undefined };
      }

      return {
        success: false,
        error: response.error?.userMessage || 'Login failed. Please try again.',
      };
    } catch (error) {
      // Development fallback
      if (process.env.NODE_ENV === 'development') {
        return this.devLogin(credentials);
      }
      return {
        success: false,
        error: 'Login failed. Please try again.',
      };
    }
  }

  /**
   * Development-only login (no real backend required)
   */
  private devLogin(credentials?: LoginCredentials): LoginResult {
    // Create a development user
    const devUser: User = {
      userId: credentials?.userId || `dev-user-${Date.now()}`,
      name: 'Demo User',
      language: 'hi',
      createdAt: new Date().toISOString(),
    };

    // Set mock tokens
    apiClient.setAccessToken(`dev-access-${Date.now()}`);
    apiClient.setRefreshToken(`dev-refresh-${Date.now()}`);

    this.currentUser = devUser;
    this._isAuthenticated = true;
    this.notify();

    return { success: true, user: devUser };
  }

  /**
   * Logout and clear session
   */
  async logout(): Promise<void> {
    try {
      // Call backend logout endpoint (fire and forget)
      apiClient.post('/api/v1/auth/logout', {
        body: {},
      }).catch(() => {
        // Ignore errors on logout
      });
    } finally {
      // Clear local state regardless
      apiClient.clearTokens();
      this.currentUser = null;
      this._isAuthenticated = false;
      this.notify();
    }
  }

  /**
   * Refresh the access token
   */
  async refreshToken(): Promise<boolean> {
    try {
      const response = await apiClient.post<{
        success: boolean;
        accessToken?: string;
        refreshToken?: string;
      }>('/api/v1/auth/refresh', {
        body: {},
      });

      if (response.success && response.data?.accessToken) {
        apiClient.setAccessToken(response.data.accessToken);
        if (response.data.refreshToken) {
          apiClient.setRefreshToken(response.data.refreshToken);
        }
        return true;
      }
    } catch {
      // Refresh failed
    }

    // Clear tokens on failure
    apiClient.clearTokens();
    this._isAuthenticated = false;
    this.notify();
    return false;
  }

  /**
   * Update user profile
   */
  async updateProfile(updates: Partial<User>): Promise<LoginResult> {
    if (!this._isAuthenticated) {
      return { success: false, error: 'Not authenticated' };
    }

    try {
      const response = await apiClient.patch<{
        success: boolean;
        user?: User;
      }>('/api/v1/auth/profile', {
        body: updates,
      });

      if (response.success && response.data?.user) {
        this.currentUser = response.data.user;
        this.notify();
        return { success: true, user: this.currentUser };
      }

      return {
        success: false,
        error: response.error?.userMessage || 'Update failed',
      };
    } catch {
      return { success: false, error: 'Update failed' };
    }
  }

  /**
   * Get auth header for API requests
   */
  getAuthHeader(): Record<string, string> {
    if (apiClient.isAuthenticated()) {
      return { Authorization: 'Bearer token' };
    }
    return {};
  }
}

// ─── Singleton ─────────────────────────────────────────────────────────────

export const authService = new AuthService();

export default authService;
