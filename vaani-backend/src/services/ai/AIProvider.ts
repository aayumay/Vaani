/**
 * AIProvider - Abstraction for AI model providers
 * 
 * Mobile app NEVER knows which provider is being used.
 * API key stays server-side only.
 */

import { LanguageCode } from '../../types';

export interface AIRequest {
  message: string;
  language: LanguageCode;
  history?: Array<{ role: 'user' | 'vaani'; text: string }>;
  context?: {
    location?: string;
    educationLevel?: string;
    educationClass?: number;
    isStudent?: boolean;
    occupation?: string;
    hasDocuments?: string[];
  };
  knowledgeContext?: string;
  eligibilityContext?: string;
  intent: string;
}

export interface AIResponse {
  message: string;
  intent?: string;
  sources?: Array<{
    title: string;
    publisher: string;
    url?: string;
    lastUpdated?: string;
  }>;
  isGrounded?: boolean;
}

export interface AIProvider {
  /**
   * Generate a response from the AI model
   */
  generate(request: AIRequest): Promise<AIResponse>;
  
  /**
   * Check if the provider is available
   */
  isAvailable(): Promise<boolean>;
}

/**
 * Provider configuration error
 */
export class ProviderConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProviderConfigurationError';
  }
}
