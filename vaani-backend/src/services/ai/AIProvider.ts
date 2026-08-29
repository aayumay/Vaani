/**
 * AIProvider - Abstraction for AI model providers
 * 
 * Mobile app NEVER knows which provider is being used.
 * API key stays server-side only.
 * 
 * Phase 10: Enhanced with multilingual context support
 */

import { LanguageCode } from '../../types';

// ─── Multilingual Context (Phase 10) ─────────────────────────────────────────

export interface MultilingualContext {
  /** Primary detected language */
  primary: LanguageCode;
  /** Secondary detected languages (code-switching) */
  secondary?: LanguageCode[];
  /** Whether the input contains mixed languages */
  mixed?: boolean;
  /** Whether the input is in Romanized script */
  romanized?: boolean;
  /** User's preferred response language */
  responseLanguage?: LanguageCode;
  /** Backend language detection confidence (0-1) */
  confidence?: number;
}

// ─── Extended User Context ──────────────────────────────────────────────────────

export interface UserContext {
  location?: {
    state?: string;
    district?: string;
    pincode?: string;
  };
  educationLevel?: string;
  educationClass?: number;
  isStudent?: boolean;
  occupation?: string;
  hasDocuments?: string[];
  /**
   * The user's name if the route captured it from prior turns. This is
   * session memory, NOT sensitive identity data.
   */
  name?: string;
  /**
   * The user's explicit preferred language. If set, the provider should
   * answer in this language even if the request body specifies a
   * different one.
   */
  preferredLanguage?: LanguageCode;
}

// ─── AI Request/Response ───────────────────────────────────────────────────────

/**
 * A single recommended scheme (from the SchemeMatcher) passed through to the
 * AI provider so it can produce a contextual, intent-aware response.
 */
export interface AIRequestScheme {
  id: string;
  name: string;
  status: string;
  matchedCount: number;
  totalCriteria: number;
  missingSummary?: string;
}

/**
 * A single eligibility result (from the SchemeMatcher) passed through to the
 * AI provider. Mirrors EligibilityResult but stays decoupled from the
 * eligibility module to avoid a circular import.
 */
export interface AIRequestEligibility {
  schemeId: string;
  schemeName: string;
  status: string;
  score?: number;
  matchedCriteria?: Array<{ field: string; passed: boolean; description?: string }>;
  missingInformation?: Array<{ field: string; description: string; priority?: string }>;
}

export interface AIRequest {
  message: string;
  language: LanguageCode;
  /** Phase 10: Extended multilingual context */
  multilingual?: MultilingualContext;
  history?: Array<{ role: 'user' | 'vaani'; text: string }>;
  context?: UserContext;
  knowledgeContext?: string;
  eligibilityContext?: string;
  intent: string;
  /** Schemes recommended for the user (from SchemeMatcher). */
  recommendedSchemes?: AIRequestScheme[];
  /** Detailed eligibility results (from SchemeMatcher). */
  eligibilityResults?: AIRequestEligibility[];
  /** Detected language of the user message (may differ from preferredLanguage). */
  detectedLanguage?: LanguageCode;
  /**
   * Phase 22: deterministic next best action to surface in the prompt
   * so the model phrases it naturally without deciding the action.
   */
  nextBestAction?: {
    type: string;
    label: string;
    route?: string;
    priority?: 'high' | 'medium' | 'low';
  };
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
  /** Phase 10: Response language */
  responseLanguage?: LanguageCode;
  /** Structured next best action for the user (from NextBestActionService). */
  nextBestAction?: {
    type: string;
    label: string;
    labelHi?: string;
    labelGu?: string;
    route?: string;
    priority?: 'high' | 'medium' | 'low';
  };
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
