/**
 * Tests for VoiceCommandService - Phase 8
 */

import { voiceCommandService } from '../services/voice/VoiceCommandService';

describe('VoiceCommandService', () => {
  describe('recognize', () => {
    it('should recognize STOP command', () => {
      const result = voiceCommandService.recognize('stop');
      expect(result?.type).toBe('STOP_SPEAKING');
      expect(result?.confidence).toBeGreaterThan(0.5);
    });

    it('should recognize GO_BACK command', () => {
      const result = voiceCommandService.recognize('go back');
      expect(result?.type).toBe('GO_BACK');
    });

    it('should recognize REPEAT command', () => {
      const result = voiceCommandService.recognize('repeat');
      expect(result?.type).toBe('REPEAT_RESPONSE');
    });

    it('should recognize OPEN_DOCUMENTS command', () => {
      const result = voiceCommandService.recognize('documents dikhao');
      expect(result?.type).toBe('OPEN_DOCUMENTS');
    });

    it('should recognize OPEN_DISCOVER command for scholarships', () => {
      const result = voiceCommandService.recognize('scholarship dikhao');
      expect(result?.type).toBe('OPEN_DISCOVER');
    });

    it('should recognize HELP command', () => {
      const result = voiceCommandService.recognize('help');
      expect(result?.type).toBe('HELP');
    });

    it('should recognize Hindi STOP command', () => {
      const result = voiceCommandService.recognize('rok');
      expect(result?.type).toBe('STOP_SPEAKING');
    });

    it('should return null for unrecognized input', () => {
      const result = voiceCommandService.recognize('what is the weather today');
      expect(result).toBeNull();
    });

    it('should return null for empty input', () => {
      const result = voiceCommandService.recognize('');
      expect(result).toBeNull();
    });
  });

  describe('getNavigationAction', () => {
    it('should return navigate action for OPEN_DOCUMENTS', () => {
      const cmd = voiceCommandService.recognize('documents');
      const action = voiceCommandService.getNavigationAction(cmd!);
      expect(action?.action).toBe('navigate');
      expect(action?.screen).toBe('documents');
    });

    it('should return goBack action for GO_BACK', () => {
      const cmd = voiceCommandService.recognize('back');
      const action = voiceCommandService.getNavigationAction(cmd!);
      expect(action?.action).toBe('goBack');
    });

    it('should return repeat action for REPEAT', () => {
      const cmd = voiceCommandService.recognize('repeat');
      const action = voiceCommandService.getNavigationAction(cmd!);
      expect(action?.action).toBe('repeat');
    });

    it('should return stop action for STOP', () => {
      const cmd = voiceCommandService.recognize('stop');
      const action = voiceCommandService.getNavigationAction(cmd!);
      expect(action?.action).toBe('stop');
    });

    it('should return null for unrecognized command', () => {
      const cmd = { type: 'UNKNOWN' as const, confidence: 0, originalText: '', language: 'en' as const };
      const action = voiceCommandService.getNavigationAction(cmd);
      expect(action).toBeNull();
    });
  });

  describe('getSuggestionForScreen', () => {
    it('should return suggestions for documents screen', () => {
      const suggestions = voiceCommandService.getSuggestionForScreen('documents');
      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions.some(s => s.toLowerCase().includes('document'))).toBe(true);
    });

    it('should return suggestions for discover screen', () => {
      const suggestions = voiceCommandService.getSuggestionForScreen('discover');
      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions.some(s => s.toLowerCase().includes('scholarship'))).toBe(true);
    });

    it('should return empty array for unknown screen', () => {
      const suggestions = voiceCommandService.getSuggestionForScreen('unknown');
      expect(suggestions).toEqual([]);
    });
  });
});
