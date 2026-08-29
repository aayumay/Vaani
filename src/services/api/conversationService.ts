/**
 * Conversation Service — Phase 14 Mobile ↔ Backend Integration
 * 
 * Automatically chooses between real backend API and mock:
 * - If backend is configured and available → use real API
 * - Otherwise → use mock for development/demo
 * 
 * Preserves all Phase 2-13 functionality:
 * - Language detection
 * - Intent classification
 * - Privacy-safe context
 * - Multi-turn awareness
 */

import { MOCK_AI, API_BASE_URL } from '../../config/env';
import { offlineManager } from '../network/OfflineManager';
import { postConversation as realPostConversation } from './conversationApi';
import { postMockConversation as mockApiFn } from './mockConversationApi';
import type { AIRequest, AIResponse } from '../../types';

// ─── Types ─────────────────────────────────────────────────────────────────────

export interface ConversationOptions {
  /** Force use of mock API (for demo mode) */
  forceMock?: boolean;
  /** Timeout in ms */
  timeout?: number;
}

export interface ConversationResult {
  response: AIResponse;
  source: 'backend' | 'mock';
  backendAvailable: boolean;
}

// ─── Conversation Service ───────────────────────────────────────────────────────

class ConversationService {
  private backendAvailable: boolean | null = null;
  private lastHealthCheck: number = 0;
  private healthCheckInterval = 30000; // 30 seconds

  /**
   * Check if backend is available
   */
  async checkBackendAvailability(): Promise<boolean> {
    // Cache the result for a short time
    const now = Date.now();
    if (this.backendAvailable !== null && (now - this.lastHealthCheck) < this.healthCheckInterval) {
      return this.backendAvailable;
    }

    try {
      // Quick health check
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);

      const response = await fetch(`${API_BASE_URL}/api/v1/health`, {
        method: 'GET',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      this.backendAvailable = response.ok;
    } catch {
      this.backendAvailable = false;
    }

    this.lastHealthCheck = now;
    return this.backendAvailable;
  }

  /**
   * Send a conversation message
   * Automatically routes to real backend or mock
   */
  async sendMessage(
    request: AIRequest,
    options: ConversationOptions = {}
  ): Promise<ConversationResult> {
    const { forceMock = false, timeout = 30000 } = options;

    // Determine which API to use
    const useMock = forceMock || MOCK_AI || !offlineManager.isOnline();

    if (useMock) {
      // Use mock API
      try {
        const response = await this.withTimeout(
          mockApiFn(request),
          timeout
        );
        return {
          response,
          source: 'mock',
          backendAvailable: false,
        };
      } catch (error) {
        // If mock fails, try backend
        console.warn('[ConversationService] Mock failed, trying backend...');
      }
    }

    // Try backend API
    try {
      const response = await this.withTimeout(
        realPostConversation(request),
        timeout
      );
      return {
        response,
        source: 'backend',
        backendAvailable: true,
      };
    } catch (error) {
      // Backend failed, fall back to mock
      console.warn('[ConversationService] Backend failed, falling back to mock...');
      
      try {
        const response = await this.withTimeout(
          mockApiFn(request),
          timeout
        );
        return {
          response,
          source: 'mock',
          backendAvailable: false,
        };
      } catch {
        throw error;
      }
    }
  }

  /**
   * Send message with explicit backend requirement
   * (no fallback to mock)
   */
  async sendMessageToBackend(request: AIRequest): Promise<AIResponse> {
    return realPostConversation(request);
  }

  /**
   * Send message to mock only
   * (for demo mode)
   */
  async sendMessageToMock(request: AIRequest): Promise<AIResponse> {
    return mockApiFn(request);
  }

  /**
   * Get current backend availability status
   */
  getBackendStatus(): { available: boolean; lastChecked: number } {
    return {
      available: this.backendAvailable ?? false,
      lastChecked: this.lastHealthCheck,
    };
  }

  /**
   * Force refresh backend availability check
   */
  async refreshBackendStatus(): Promise<boolean> {
    this.backendAvailable = null;
    return this.checkBackendAvailability();
  }

  /**
   * Helper: wrap promise with timeout
   */
  private withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error('Request timed out'));
      }, ms);

      promise
        .then((result) => {
          clearTimeout(timeoutId);
          resolve(result);
        })
        .catch((error) => {
          clearTimeout(timeoutId);
          reject(error);
        });
    });
  }
}

// ─── Singleton ─────────────────────────────────────────────────────────────────

export const conversationService = new ConversationService();

export default conversationService;
