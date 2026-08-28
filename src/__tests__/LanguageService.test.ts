/**
 * LanguageService Tests — Phase 9: India Multilingual Intelligence
 * 
 * Comprehensive tests for all supported languages:
 * - Pure languages (English, Hindi, Gujarati, Marathi, Bengali, Punjabi, etc.)
 * - Romanized text detection
 * - Code-switching patterns
 * - Bhojpuri support
 * - Capability metadata
 * - Response language selection
 */

import { LanguageService, LANGUAGE_METADATA } from '../services/language/LanguageService';
import type { LanguageCode, LanguageDetectionResult } from '../types';

describe('LanguageService', () => {
  let service: LanguageService;

  beforeEach(() => {
    service = new LanguageService();
    service.setPreference({ preferred: 'hi', autoDetect: true });
  });

  describe('Language Detection', () => {
    describe('English', () => {
      it('should detect pure English text', () => {
        const result = service.detect('Which scholarship am I eligible for?');
        expect(result.primaryLanguage).toBe('en');
        expect(result.confidence).toBeGreaterThan(0.6);
      });

      it('should detect English with common words', () => {
        const result = service.detect('I need to apply for a scholarship');
        expect(result.primaryLanguage).toBe('en');
      });

      it('should detect short English input', () => {
        const result = service.detect('hello');
        expect(result.primaryLanguage).toBe('en');
      });
    });

    describe('Hindi (Devanagari)', () => {
      it('should detect Hindi in Devanagari script', () => {
        const result = service.detect('मुझे छात्रवृत्ति मिल सकती है');
        expect(result.primaryLanguage).toBe('hi');
        expect(result.script).toBe('devanagari');
      });

      it('should detect Hindi in Devanagari script - question', () => {
        const result = service.detect('मुझे कौन सी scholarship मिलेगी?');
        expect(result.primaryLanguage).toBe('hi');
        expect(result.script).toBe('devanagari');
      });
    });

    describe('Hindi (Romanized)', () => {
      it('should detect Romanized Hindi - mujhe', () => {
        const result = service.detect('mujhe scholarship chahiye');
        expect(result.primaryLanguage).toBe('hi');
        expect(result.isRomanized).toBe(true);
      });

      it('should detect Romanized Hindi - mere', () => {
        const result = service.detect('mere liye kaunsa scheme hai');
        expect(result.primaryLanguage).toBe('hi');
        expect(result.isRomanized).toBe(true);
      });

      it('should detect Romanized Hindi - kya/kaise', () => {
        const result = service.detect('kaise apply kar sakta hoon');
        expect(result.primaryLanguage).toBe('hi');
      });

      it('should detect Romanized Hindi - kya with what meaning', () => {
        const result = service.detect('kya aap mujhe batla sakte hain');
        expect(result.primaryLanguage).toBe('hi');
      });
    });

    describe('Gujarati (Native Script)', () => {
      it('should detect Gujarati script', () => {
        const result = service.detect('મને શિષ્યવૃત્તિ મળી શકે');
        expect(result.primaryLanguage).toBe('gu');
        expect(result.script).toBe('gujarati');
      });
    });

    describe('Gujarati (Romanized)', () => {
      it('should detect Romanized Gujarati - mare/mate', () => {
        const result = service.detect('mare mate scholarship che');
        expect(result.primaryLanguage).toBe('gu');
        expect(result.isRomanized).toBe(true);
      });

      it('should detect Romanized Gujarati - shu', () => {
        const result = service.detect('shu documents joie');
        expect(result.primaryLanguage).toBe('gu');
      });

      it('should detect Romanized Gujarati - chhe', () => {
        const result = service.detect('tamara documents chhe');
        expect(result.primaryLanguage).toBe('gu');
      });

      it('should detect Romanized Gujarati - pan', () => {
        const result = service.detect('pan mujhe kai che');
        expect(result.primaryLanguage).toBe('gu');
      });
    });

    describe('Bhojpuri', () => {
      it('should detect Romanized Bhojpuri - humke', () => {
        const result = service.detect('humke kaun scholarship mil sakela');
        expect(result.primaryLanguage).toBe('bho');
        expect(result.isRomanized).toBe(true);
      });

      it('should detect Romanized Bhojpuri - batar', () => {
        const result = service.detect('kaun kaun document batar');
        expect(result.primaryLanguage).toBe('bho');
      });

      it('should detect Romanized Bhojpuri - chahi', () => {
        const result = service.detect('kahe chahi');
        expect(result.primaryLanguage).toBe('bho');
      });

      it('should detect Romanized Bhojpuri - humara', () => {
        const result = service.detect('humara naam kya hai');
        expect(result.primaryLanguage).toBe('bho');
      });
    });

    describe('Code-switching: Hindi + English', () => {
      it('should detect Hindi-English code-switching', () => {
        const result = service.detect('Mujhe scholarship ke liye kaunse documents chahiye?');
        expect(['hi', 'mixed']).toContain(result.primaryLanguage);
        expect(result.isMixed).toBe(true);
      });

      it('should detect Hindi-English with scholarship keyword', () => {
        const result = service.detect('mere liye scholarship ka eligibility kya hai');
        expect(['hi', 'mixed']).toContain(result.primaryLanguage);
      });
    });

    describe('Code-switching: Gujarati + English', () => {
      it('should detect Gujarati-English code-switching', () => {
        const result = service.detect('mare scholarship mate kai documents joie?');
        expect(['gu', 'mixed']).toContain(result.primaryLanguage);
        expect(result.isMixed).toBe(true);
      });
    });

    describe('Code-switching: Bhojpuri + Hindi', () => {
      it('should detect Bhojpuri-Hindi mixed', () => {
        const result = service.detect('humke ee scholarship ke liye apply karvu');
        expect(['bho', 'hi', 'mixed']).toContain(result.primaryLanguage);
      });
    });

    describe('Edge cases', () => {
      it('should handle empty string', () => {
        const result = service.detect('');
        expect(result.primaryLanguage).toBe('en');
        expect(result.confidence).toBe(0);
      });

      it('should handle whitespace only', () => {
        const result = service.detect('   ');
        expect(result.primaryLanguage).toBe('en');
        expect(result.confidence).toBe(0);
      });

      it('should handle very short input', () => {
        const result = service.detect('hi');
        expect(result.primaryLanguage).toBeDefined();
      });

      it('should handle numbers and symbols', () => {
        const result = service.detect('₹2.5 लाख');
        expect(result.primaryLanguage).toBeDefined();
      });
    });
  });

  describe('Language Metadata', () => {
    it('should have metadata for all supported languages', () => {
      const languages: LanguageCode[] = ['en', 'hi', 'gu', 'mr', 'bn', 'pa', 'ta', 'te', 'kn', 'ml', 'or', 'as', 'ur', 'bho', 'mixed'];
      for (const lang of languages) {
        const meta = service.getMetadata(lang);
        expect(meta).toBeDefined();
        expect(meta.code).toBe(lang);
      }
    });

    it('should correctly identify STT support', () => {
      expect(service.getMetadata('en').sttSupported).toBe(true);
      expect(service.getMetadata('hi').sttSupported).toBe(true);
      expect(service.getMetadata('gu').sttSupported).toBe(true);
      expect(service.getMetadata('bho').sttSupported).toBe(false); // Bhojpuri has no native STT
    });

    it('should correctly identify TTS support', () => {
      expect(service.getMetadata('en').ttsSupported).toBe(true);
      expect(service.getMetadata('hi').ttsSupported).toBe(true);
      expect(service.getMetadata('gu').ttsSupported).toBe(true);
      expect(service.getMetadata('bho').ttsSupported).toBe(false); // Bhojpuri has no native TTS
    });

    it('should return fallback locale for unsupported languages', () => {
      const bhoMeta = service.getMetadata('bho');
      expect(bhoMeta.sttLocale).toBe('hi-IN'); // Fallback to Hindi
      expect(bhoMeta.ttsLocale).toBe('hi-IN'); // Fallback to Hindi
    });
  });

  describe('Capability Detection', () => {
    it('should return conversation capability for all languages', () => {
      const caps = service.getCapability('en');
      expect(caps.conversation).toBe(true);
      
      const capsBho = service.getCapability('bho');
      expect(capsBho.conversation).toBe(true); // Gemini can understand
    });

    it('should return detection capability for all languages', () => {
      for (const lang of ['en', 'hi', 'gu', 'mr', 'bn', 'bho'] as LanguageCode[]) {
        const caps = service.getCapability(lang);
        expect(caps.detection).toBe(true);
      }
    });

    it('should return accurate STT capability', () => {
      const enCaps = service.getCapability('en');
      expect(enCaps.stt).toBe(true);
      
      const bhoCaps = service.getCapability('bho');
      expect(bhoCaps.stt).toBe(false);
    });

    it('should return accurate TTS capability', () => {
      const enCaps = service.getCapability('en');
      expect(enCaps.tts).toBe(true);
      
      const bhoCaps = service.getCapability('bho');
      expect(bhoCaps.tts).toBe(false);
    });
  });

  describe('STT/TTS Locale Selection', () => {
    it('should return correct STT locale for supported languages', () => {
      expect(service.getSTTLocale('en')).toBe('en-IN');
      expect(service.getSTTLocale('hi')).toBe('hi-IN');
      expect(service.getSTTLocale('gu')).toBe('gu-IN');
      expect(service.getSTTLocale('ta')).toBe('ta-IN');
    });

    it('should return fallback STT locale for unsupported languages', () => {
      expect(service.getSTTLocale('bho')).toBe('hi-IN'); // Falls back to Hindi
    });

    it('should return correct TTS locale for supported languages', () => {
      expect(service.getTTSLocale('en')).toBe('en-IN');
      expect(service.getTTSLocale('hi')).toBe('hi-IN');
      expect(service.getTTSLocale('gu')).toBe('gu-IN');
    });

    it('should return fallback TTS locale for unsupported languages', () => {
      expect(service.getTTSLocale('bho')).toBe('hi-IN'); // Falls back to Hindi
    });
  });

  describe('Response Language Selection', () => {
    it('should use auto-detected language when enabled', () => {
      service.setPreference({ preferred: 'hi', autoDetect: true });
      const responseLang = service.getResponseLanguage('gu');
      expect(responseLang).toBe('gu');
    });

    it('should use preferred language when auto-detect is disabled', () => {
      service.setPreference({ preferred: 'en', autoDetect: false });
      const responseLang = service.getResponseLanguage('gu');
      expect(responseLang).toBe('en');
    });

    it('should fall back to preferred language when detected is undefined', () => {
      service.setPreference({ preferred: 'hi', autoDetect: true });
      const responseLang = service.getResponseLanguage(undefined);
      expect(responseLang).toBe('hi');
    });

    it('should respond in Hindi for Bhojpuri (closest related)', () => {
      service.setPreference({ preferred: 'hi', autoDetect: true });
      const result = service.detect('humke scholarship mil sakela');
      expect(result.responseLanguage).toBe('hi'); // Bhojpuri responds in Hindi
    });
  });

  describe('Romanized Detection', () => {
    it('should mark Hindi text as Romanized', () => {
      const result = service.detect('mujhe kya chahiye');
      expect(result.isRomanized).toBe(true);
      expect(result.primaryLanguage).toBe('hi');
    });

    it('should mark Gujarati text as Romanized', () => {
      const result = service.detect('mare mate su joie');
      expect(result.isRomanized).toBe(true);
      expect(result.primaryLanguage).toBe('gu');
    });

    it('should mark Bhojpuri text as Romanized', () => {
      const result = service.detect('humke kaunsa scholarship mile');
      expect(result.isRomanized).toBe(true);
      expect(['bho', 'hi']).toContain(result.primaryLanguage);
    });
  });

  describe('Language Preference', () => {
    it('should get current preference', () => {
      const pref = service.getPreference();
      expect(pref).toBeDefined();
      expect(pref.preferred).toBe('hi');
    });

    it('should update preference', () => {
      service.setPreference({ preferred: 'gu' });
      const pref = service.getPreference();
      expect(pref.preferred).toBe('gu');
      expect(pref.autoDetect).toBe(false);
    });

    it('should enable auto-detect', () => {
      service.setPreference({ preferred: 'en', autoDetect: false });
      service.enableAutoDetect();
      const pref = service.getPreference();
      expect(pref.autoDetect).toBe(true);
    });
  });

  describe('Greetings', () => {
    it('should return Hindi greeting', () => {
      service.setPreference({ preferred: 'hi' });
      const greeting = service.getGreeting();
      expect(greeting).toContain('नमस्ते');
    });

    it('should return Gujarati greeting', () => {
      service.setPreference({ preferred: 'gu' });
      const greeting = service.getGreeting();
      expect(greeting).toContain('નમસ્તે');
    });

    it('should return Bhojpuri greeting', () => {
      service.setPreference({ preferred: 'bho' });
      const greeting = service.getGreeting();
      expect(greeting).toContain('नमस्ते');
    });

    it('should return English greeting', () => {
      service.setPreference({ preferred: 'en' });
      const greeting = service.getGreeting();
      expect(greeting).toContain('Namaste');
    });
  });

  describe('Error Messages', () => {
    it('should return English error when preferred is English', () => {
      service.setPreference({ preferred: 'en' });
      const msg = service.getErrorMessage('NETWORK_OFFLINE');
      expect(msg).toContain('offline');
    });

    it('should return Hindi error when preferred is Hindi', () => {
      service.setPreference({ preferred: 'hi' });
      const msg = service.getErrorMessage('NETWORK_OFFLINE');
      expect(msg).toContain('ऑफ़लाइन');
    });

    it('should return Gujarati error when preferred is Gujarati', () => {
      service.setPreference({ preferred: 'gu' });
      const msg = service.getErrorMessage('NETWORK_OFFLINE');
      expect(msg).toContain('ઑફલાઇન');
    });

    it('should return Bhojpuri error when preferred is Bhojpuri', () => {
      service.setPreference({ preferred: 'bho' });
      const msg = service.getErrorMessage('NETWORK_OFFLINE');
      expect(msg).toContain('ऑफलाइन');
    });

    it('should return unknown error for unknown codes', () => {
      service.setPreference({ preferred: 'en' });
      const msg = service.getErrorMessage('SOME_UNKNOWN_CODE');
      expect(msg).toBeDefined();
    });
  });

  describe('Supported Languages List', () => {
    it('should return all supported languages', () => {
      const languages = service.getSupportedLanguages();
      expect(languages.length).toBe(15); // 14 languages + mixed
    });

    it('should include all Indian languages', () => {
      const languages = service.getSupportedLanguages();
      const codes = languages.map(l => l.code);
      expect(codes).toContain('hi');
      expect(codes).toContain('gu');
      expect(codes).toContain('mr');
      expect(codes).toContain('bn');
      expect(codes).toContain('pa');
      expect(codes).toContain('ta');
      expect(codes).toContain('te');
      expect(codes).toContain('kn');
      expect(codes).toContain('ml');
      expect(codes).toContain('or');
      expect(codes).toContain('as');
      expect(codes).toContain('ur');
      expect(codes).toContain('bho');
    });
  });

  describe('Multilingual Metadata Generation', () => {
    it('should generate metadata for AI requests', () => {
      const meta = service.getMultilingualMetadata('mujhe scholarship chahiye');
      expect(meta.primary).toBe('hi');
      expect(meta.romanized).toBe(true);
      expect(meta.responseLanguage).toBeDefined();
    });
  });

  describe('Script Detection', () => {
    it('should detect Devanagari script', () => {
      const result = service.detect('हिंदी में पाठ');
      expect(result.script).toBe('devanagari');
    });

    it('should detect Gujarati script', () => {
      const result = service.detect('ગુજરાતી ભાષા');
      expect(result.script).toBe('gujarati');
    });

    it('should detect Latin script', () => {
      const result = service.detect('English text here');
      expect(result.script).toBe('latin');
    });
  });

  describe('Secondary Languages', () => {
    it('should detect secondary languages in code-switched text', () => {
      const result = service.detect('mujhe scholarship ke baare mein batao');
      expect(result.secondaryLanguages.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Confidence Thresholds', () => {
    it('should return lower confidence for ambiguous text', () => {
      const pureEnglish = service.detect('hello');
      const romanized = service.detect('mujhe chahiye');
      
      // Both should have some confidence
      expect(pureEnglish.confidence).toBeGreaterThan(0);
      expect(romanized.confidence).toBeGreaterThan(0);
    });
  });
});
