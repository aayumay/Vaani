/**
 * Tests for ErrorRecovery - Phase 8
 */

import { errorRecovery } from '../services/errors/ErrorRecovery';

describe('ErrorRecovery', () => {
  beforeEach(() => {
    // Clear error history
    errorRecovery.getErrorHistory();
  });

  describe('getErrorInfo', () => {
    it('should return error info for STT_FAILED', () => {
      const info = errorRecovery.getErrorInfo('STT_FAILED', 'en');
      expect(info.code).toBe('STT_FAILED');
      expect(info.retryable).toBe(true);
      expect(info.userMessage).toBeDefined();
    });

    it('should return error info in Hindi', () => {
      const info = errorRecovery.getErrorInfo('NETWORK_OFFLINE', 'hi');
      expect(info.userMessage).toContain('ऑफ़लाइन');
    });

    it('should return error info in Gujarati', () => {
      const info = errorRecovery.getErrorInfo('STT_FAILED', 'gu');
      expect(info.userMessage).toContain('samjhi');
    });

    it('should return severity level', () => {
      const info = errorRecovery.getErrorInfo('STT_FAILED');
      expect(['info', 'warning', 'error', 'critical']).toContain(info.severity);
    });

    it('should have alternative action for retryable errors', () => {
      const info = errorRecovery.getErrorInfo('STT_FAILED');
      expect(info.retryable).toBe(true);
      expect(info.alternativeAction).toBeDefined();
    });
  });

  describe('createError', () => {
    it('should create error with code', () => {
      const error = errorRecovery.createError('STT_FAILED');
      expect(error.code).toBe('STT_FAILED');
      expect(error.userMessage).toBeDefined();
    });

    it('should create error with custom message', () => {
      const error = errorRecovery.createError('STT_FAILED', {
        userMessage: 'Custom message',
      });
      expect(error.userMessage).toBe('Custom message');
    });

    it('should include technical details', () => {
      const error = errorRecovery.createError('STT_FAILED', {
        technical: 'Network timeout',
      });
      expect(error.technical).toBe('Network timeout');
    });
  });

  describe('normalizeError', () => {
    it('should return existing error with code', () => {
      const existingError = { code: 'STT_FAILED' as const, userMessage: 'Test' };
      const result = errorRecovery.normalizeError(existingError);
      expect(result.code).toBe('STT_FAILED');
    });

    it('should normalize Error objects', () => {
      const error = new Error('network error');
      const result = errorRecovery.normalizeError(error);
      expect(result.code).toBe('NETWORK_OFFLINE');
    });

    it('should handle timeout errors', () => {
      const error = new Error('timeout occurred');
      const result = errorRecovery.normalizeError(error);
      expect(result.code).toBe('AI_TIMEOUT');
    });

    it('should handle permission errors', () => {
      const error = new Error('permission denied');
      const result = errorRecovery.normalizeError(error);
      expect(result.code).toBe('MIC_PERMISSION_DENIED');
    });

    it('should return UNKNOWN for unrecognized errors', () => {
      const error = new Error('something else');
      const result = errorRecovery.normalizeError(error);
      expect(result.code).toBe('UNKNOWN');
    });
  });

  describe('shouldRetry', () => {
    it('should return true for retryable errors', () => {
      expect(errorRecovery.shouldRetry('STT_FAILED')).toBe(true);
    });

    it('should return false for non-retryable errors', () => {
      expect(errorRecovery.shouldRetry('MIC_PERMISSION_DENIED')).toBe(false);
    });
  });

  describe('recordError', () => {
    it('should record error in history', () => {
      errorRecovery.recordError('STT_FAILED');
      const history = errorRecovery.getErrorHistory();
      expect(history.some(e => e.code === 'STT_FAILED')).toBe(true);
    });

    it('should limit history size', () => {
      // Record many errors
      for (let i = 0; i < 60; i++) {
        errorRecovery.recordError('UNKNOWN');
      }
      const history = errorRecovery.getErrorHistory();
      expect(history.length).toBeLessThanOrEqual(50);
    });
  });

  describe('isRecurring', () => {
    it('should detect recurring errors', () => {
      errorRecovery.recordError('STT_FAILED');
      errorRecovery.recordError('STT_FAILED');
      expect(errorRecovery.isRecurring('STT_FAILED')).toBe(true);
    });

    it('should not detect non-recurring errors', () => {
      errorRecovery.recordError('STT_FAILED');
      expect(errorRecovery.isRecurring('STT_FAILED')).toBe(false);
    });

    it('should respect time window', () => {
      errorRecovery.recordError('STT_FAILED');
      expect(errorRecovery.isRecurring('STT_FAILED', 100)).toBe(false);
    });
  });
});
