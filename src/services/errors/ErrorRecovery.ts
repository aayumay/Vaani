/**
 * ErrorRecovery — Phase 8: Error Recovery Patterns
 * 
 * Centralized error handling with typed errors and recovery strategies.
 * Each error has:
 * - Human-friendly message
 * - Retry action where useful
 * - Alternative action
 */

import type { LanguageCode, VaaniErrorCode as ExistingErrorCode, VaaniError } from '../../types';
import { languageService } from '../language/LanguageService';

// ─── Error Types ─────────────────────────────────────────────────────────────

// Extended error codes for Phase 8 (maps to existing codes when possible)
export type VaaniErrorCode =
  | ExistingErrorCode
  | 'STT_UNAVAILABLE'
  | 'TTS_UNAVAILABLE'
  | 'NETWORK_OFFLINE'
  | 'NETWORK_SLOW'
  | 'AI_UNAVAILABLE'
  | 'AI_TIMEOUT'
  | 'RAG_UNAVAILABLE'
  | 'DOCUMENT_PROCESSING_FAILED'
  | 'DOCUMENT_UPLOAD_FAILED'
  | 'OCR_FAILED'
  | 'GEMINI_FAILED'
  | 'CACHE_FAILED'
  | 'STORAGE_FAILED'
  | 'RATE_LIMITED'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR';

export interface VaaniErrorInfo {
  code: VaaniErrorCode;
  userMessage: string;
  retryable: boolean;
  alternativeAction?: string;
  alternativeLabel?: string;
  severity: 'info' | 'warning' | 'error' | 'critical';
}

export interface RecoveryAction {
  type: 'retry' | 'alternative' | 'fallback' | 'dismiss';
  label: string;
  action: () => void;
}

// ─── Map extended codes to existing codes ──────────────────────────────────

const CODE_MAP: Partial<Record<VaaniErrorCode, ExistingErrorCode>> = {
  STT_UNAVAILABLE: 'STT_FAILED',
  TTS_UNAVAILABLE: 'TTS_FAILED',
  NETWORK_OFFLINE: 'NETWORK_ERROR',
  NETWORK_SLOW: 'NETWORK_ERROR',
  AI_UNAVAILABLE: 'AI_ERROR',
  AI_TIMEOUT: 'AI_ERROR',
  RAG_UNAVAILABLE: 'KNOWLEDGE_ERROR',
  DOCUMENT_PROCESSING_FAILED: 'AI_ERROR',
  DOCUMENT_UPLOAD_FAILED: 'NETWORK_ERROR',
  OCR_FAILED: 'AI_ERROR',
  GEMINI_FAILED: 'AI_ERROR',
  CACHE_FAILED: 'PERSISTENCE_ERROR',
  STORAGE_FAILED: 'PERSISTENCE_ERROR',
  RATE_LIMITED: 'NETWORK_ERROR',
  UNAUTHORIZED: 'NETWORK_ERROR',
  NOT_FOUND: 'UNKNOWN',
  VALIDATION_ERROR: 'UNKNOWN',
};

// ─── Error Registry ──────────────────────────────────────────────────────────

const ERROR_REGISTRY: Record<VaaniErrorCode, Omit<VaaniErrorInfo, 'userMessage' | 'alternativeLabel'>> = {
  MIC_PERMISSION_DENIED: {
    code: 'MIC_PERMISSION_DENIED',
    retryable: false,
    alternativeAction: 'type',
    severity: 'warning',
  },
  MIC_UNAVAILABLE: {
    code: 'MIC_UNAVAILABLE',
    retryable: false,
    alternativeAction: 'type',
    severity: 'warning',
  },
  STT_FAILED: {
    code: 'STT_FAILED',
    retryable: true,
    alternativeAction: 'type',
    severity: 'warning',
  },
  STT_UNAVAILABLE: {
    code: 'STT_UNAVAILABLE',
    retryable: true,
    alternativeAction: 'type',
    severity: 'warning',
  },
  NETWORK_ERROR: {
    code: 'NETWORK_ERROR',
    retryable: true,
    alternativeAction: 'offline',
    severity: 'warning',
  },
  NETWORK_OFFLINE: {
    code: 'NETWORK_OFFLINE',
    retryable: true,
    alternativeAction: 'offline',
    severity: 'warning',
  },
  NETWORK_SLOW: {
    code: 'NETWORK_SLOW',
    retryable: true,
    alternativeAction: 'wait',
    severity: 'info',
  },
  BACKEND_UNAVAILABLE: {
    code: 'BACKEND_UNAVAILABLE',
    retryable: true,
    alternativeAction: 'offline',
    severity: 'error',
  },
  AI_ERROR: {
    code: 'AI_ERROR',
    retryable: true,
    alternativeAction: 'mock',
    severity: 'error',
  },
  AI_UNAVAILABLE: {
    code: 'AI_UNAVAILABLE',
    retryable: true,
    alternativeAction: 'mock',
    severity: 'error',
  },
  AI_TIMEOUT: {
    code: 'AI_TIMEOUT',
    retryable: true,
    alternativeAction: 'mock',
    severity: 'warning',
  },
  TTS_FAILED: {
    code: 'TTS_FAILED',
    retryable: true,
    alternativeAction: 'read',
    severity: 'info',
  },
  TTS_UNAVAILABLE: {
    code: 'TTS_UNAVAILABLE',
    retryable: false,
    alternativeAction: 'read',
    severity: 'info',
  },
  RAG_UNAVAILABLE: {
    code: 'RAG_UNAVAILABLE',
    retryable: true,
    alternativeAction: 'basic',
    severity: 'warning',
  },
  DOCUMENT_PROCESSING_FAILED: {
    code: 'DOCUMENT_PROCESSING_FAILED',
    retryable: true,
    alternativeAction: 'retry_document',
    severity: 'error',
  },
  DOCUMENT_UPLOAD_FAILED: {
    code: 'DOCUMENT_UPLOAD_FAILED',
    retryable: true,
    alternativeAction: 'retry_upload',
    severity: 'error',
  },
  OCR_FAILED: {
    code: 'OCR_FAILED',
    retryable: true,
    alternativeAction: 'manual',
    severity: 'error',
  },
  GEMINI_FAILED: {
    code: 'GEMINI_FAILED',
    retryable: true,
    alternativeAction: 'mock',
    severity: 'warning',
  },
  CACHE_FAILED: {
    code: 'CACHE_FAILED',
    retryable: false,
    alternativeAction: 'clear',
    severity: 'info',
  },
  STORAGE_FAILED: {
    code: 'STORAGE_FAILED',
    retryable: false,
    alternativeAction: 'clear',
    severity: 'error',
  },
  PERSISTENCE_ERROR: {
    code: 'PERSISTENCE_ERROR',
    retryable: false,
    alternativeAction: 'clear',
    severity: 'error',
  },
  RATE_LIMITED: {
    code: 'RATE_LIMITED',
    retryable: true,
    alternativeAction: 'wait',
    severity: 'warning',
  },
  UNAUTHORIZED: {
    code: 'UNAUTHORIZED',
    retryable: false,
    alternativeAction: 'login',
    severity: 'critical',
  },
  NOT_FOUND: {
    code: 'NOT_FOUND',
    retryable: false,
    alternativeAction: 'search',
    severity: 'info',
  },
  VALIDATION_ERROR: {
    code: 'VALIDATION_ERROR',
    retryable: false,
    alternativeAction: 'fix',
    severity: 'warning',
  },
  CONTEXT_ERROR: {
    code: 'CONTEXT_ERROR',
    retryable: true,
    alternativeAction: 'retry',
    severity: 'warning',
  },
  KNOWLEDGE_ERROR: {
    code: 'KNOWLEDGE_ERROR',
    retryable: true,
    alternativeAction: 'basic',
    severity: 'warning',
  },
  UNKNOWN: {
    code: 'UNKNOWN',
    retryable: true,
    alternativeAction: 'retry',
    severity: 'error',
  },
};

// ─── Alternative Labels ──────────────────────────────────────────────────────

type SupportedLang = 'en' | 'hi' | 'gu' | 'mr' | 'bn' | 'pa' | 'ta' | 'te' | 'kn' | 'ml' | 'or' | 'as' | 'ur' | 'bho';

const ALTERNATIVE_LABELS: Record<string, Partial<Record<SupportedLang, string>>> = {
  type: { en: 'Type instead', hi: 'टाइप करें', gu: 'Type करो', mr: 'टाइप करा', bho: 'टाइप करीं' },
  read: { en: 'Read text', hi: 'टेक्स्ट पढ़ें', gu: 'Text वांचो', mr: 'मजकूर वाचा' },
  offline: { en: 'Use offline mode', hi: 'ऑफ़लाइन मोड', gu: 'Offline mode उपयोग करो', mr: 'ऑफलाइन मोड वापरा' },
  wait: { en: 'Wait', hi: 'प्रतीक्षा करें', gu: 'राहु करो', mr: 'प्रतीक्षा करा' },
  mock: { en: 'Continue with demo', hi: 'डेमो के साथ जारी रखें', gu: 'Demo साथे जारी राखो', mr: 'डेमो सोबत सुरू ठेवा' },
  basic: { en: 'Use basic mode', hi: 'बेसिक मोड', gu: 'Basic mode', mr: 'बेसिक मोड वापरा' },
  retry_document: { en: 'Try another document', hi: 'दूसरा डॉक्यूमेंट', gu: 'अन्य document', mr: 'दुसरे डॉक्युमेंट घ्या' },
  retry_upload: { en: 'Try uploading again', hi: 'फिर से अपलोड', gu: 'पुना upload', mr: 'पुन्हा अपलोड करा' },
  manual: { en: 'Enter manually', hi: 'मैन्युअल भरें', gu: 'हाथे भरो', mr: 'हाताने भरा' },
  clear: { en: 'Clear data', hi: 'डेटा साफ़ करें', gu: 'Data साफ़ करो', mr: 'डेटा साफ़ करा' },
  login: { en: 'Login', hi: 'लॉगिन करें', gu: 'Login करो', mr: 'लॉगिन करा' },
  search: { en: 'Search', hi: 'खोजें', gu: 'शोध करो', mr: 'शोध करा' },
  fix: { en: 'Fix errors', hi: 'त्रुटियां ठीक करें', gu: 'Errors ઠીક કરો', mr: 'त्रुटी दूर करा' },
  retry: { en: 'Try again', hi: 'फिर से कोशिश', gu: 'પુના try કરો', mr: 'पुन्हा प्रयास करा' },
};

// ─── Service ─────────────────────────────────────────────────────────────────

export class ErrorRecovery {
  private _errorHistory: Array<{ code: VaaniErrorCode; timestamp: number }> = [];

  /**
   * Get error information with user-friendly message
   */
  getErrorInfo(code: VaaniErrorCode, language: LanguageCode = 'en'): VaaniErrorInfo {
    const registry = ERROR_REGISTRY[code] || ERROR_REGISTRY.UNKNOWN;
    const lang: SupportedLang = language === 'mixed' ? 'en' : language;
    
    return {
      ...registry,
      userMessage: languageService.getErrorMessage(code),
      alternativeLabel: registry.alternativeAction 
        ? ALTERNATIVE_LABELS[registry.alternativeAction]?.[lang] || registry.alternativeAction
        : undefined,
    };
  }

  /**
   * Get recovery actions for an error
   */
  getRecoveryActions(
    code: VaaniErrorCode,
    actions: {
      retry?: () => void;
      useOffline?: () => void;
      useMock?: () => void;
      useType?: () => void;
      dismiss?: () => void;
    }
  ): RecoveryAction[] {
    const errorInfo = this.getErrorInfo(code);
    const recoveryActions: RecoveryAction[] = [];

    // Retry action if retryable
    if (errorInfo.retryable && actions.retry) {
      recoveryActions.push({
        type: 'retry',
        label: `Try Again`,
        action: actions.retry,
      });
    }

    // Alternative action
    if (errorInfo.alternativeAction && actions.useOffline) {
      switch (errorInfo.alternativeAction) {
        case 'offline':
          if (actions.useOffline) {
            recoveryActions.push({
              type: 'alternative',
              label: errorInfo.alternativeLabel || 'Use offline mode',
              action: actions.useOffline,
            });
          }
          break;
        case 'mock':
          if (actions.useMock) {
            recoveryActions.push({
              type: 'fallback',
              label: 'Continue with demo',
              action: actions.useMock,
            });
          }
          break;
        case 'type':
          if (actions.useType) {
            recoveryActions.push({
              type: 'alternative',
              label: errorInfo.alternativeLabel || 'Type instead',
              action: actions.useType,
            });
          }
          break;
      }
    }

    // Dismiss action
    if (actions.dismiss) {
      recoveryActions.push({
        type: 'dismiss',
        label: 'Dismiss',
        action: actions.dismiss,
      });
    }

    return recoveryActions;
  }

  /**
   * Check if an error should be retried
   */
  shouldRetry(code: VaaniErrorCode): boolean {
    return ERROR_REGISTRY[code]?.retryable ?? false;
  }

  /**
   * Get error severity
   */
  getSeverity(code: VaaniErrorCode): VaaniErrorInfo['severity'] {
    return ERROR_REGISTRY[code]?.severity ?? 'error';
  }

  /**
   * Record error for analytics/debugging
   */
  recordError(code: VaaniErrorCode): void {
    this._errorHistory.push({
      code,
      timestamp: Date.now(),
    });
    
    // Keep only last 50 errors
    if (this._errorHistory.length > 50) {
      this._errorHistory.shift();
    }
  }

  /**
   * Get recent error history
   */
  getErrorHistory(): Array<{ code: VaaniErrorCode; timestamp: number }> {
    return [...this._errorHistory];
  }

  /**
   * Check if same error is recurring
   */
  isRecurring(code: VaaniErrorCode, withinMs = 30000): boolean {
    const recentErrors = this._errorHistory.filter(
      e => e.code === code && Date.now() - e.timestamp < withinMs
    );
    return recentErrors.length >= 2;
  }

  /**
   * Create VaaniError object
   */
  createError(
    code: VaaniErrorCode,
    details?: { userMessage?: string; technical?: string }
  ): VaaniError {
    // Map to existing error code if needed
    const mappedCode = CODE_MAP[code] || code;
    return {
      code: mappedCode as ExistingErrorCode,
      userMessage: details?.userMessage || languageService.getErrorMessage(code),
      technical: details?.technical,
    };
  }

  /**
   * Convert generic error to VaaniError
   */
  normalizeError(error: unknown): VaaniError {
    if (error && typeof error === 'object' && 'code' in error) {
      return error as VaaniError;
    }

    if (error instanceof Error) {
      // Try to map common errors
      const message = error.message.toLowerCase();
      
      if (message.includes('network') || message.includes('fetch')) {
        return this.createError('NETWORK_OFFLINE');
      }
      if (message.includes('timeout')) {
        return this.createError('AI_TIMEOUT');
      }
      if (message.includes('permission') || message.includes('microphone')) {
        return this.createError('MIC_PERMISSION_DENIED');
      }
    }

    return this.createError('UNKNOWN');
  }
}

// ─── Singleton ───────────────────────────────────────────────────────────────

export const errorRecovery = new ErrorRecovery();

export default errorRecovery;
