/**
 * LanguageService — Phase 9: India Multilingual Intelligence
 * 
 * Centralized language handling for Vaani.
 * Supports all major Indian languages including Bhojpuri.
 * 
 * Key responsibilities:
 * - Detect language of user input (14 languages + mixed)
 * - Detect code-switching patterns
 * - Handle Romanized Indian text
 * - Select appropriate STT/TTS locales with capability awareness
 * - Choose response language following user preference
 * - Persist user preferences
 */

import type { LanguageCode, LanguageMetadata, LanguageDetectionResult, LanguagePreference, MultilingualMetadata } from '../../types';

// ─── Script Detection Ranges ──────────────────────────────────────────────────

const SCRIPT_RANGES = {
  devanagari: /[\u0900-\u097F]/,
  gujarati: /[\u0A80-\u0AFF]/,
  tamil: /[\u0B80-\u0BFF]/,
  telugu: /[\u0C00-\u0C7F]/,
  kannada: /[\u0C80-\u0CFF]/,
  malayalam: /[\u0D00-\u0D7F]/,
  bengali: /[\u0980-\u09FF]/,
  oriya: /[\u0B00-\u0B7F]/,
  punjabi: /[\u0A00-\u0A7F]/,
  arabic: /[\u0600-\u06FF]/,
  latin: /[a-zA-Z]/,
};

// ─── Language Metadata ────────────────────────────────────────────────────────

export const LANGUAGE_METADATA: Record<LanguageCode, LanguageMetadata> = {
  en: {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    script: 'latin',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'en-IN',
    ttsLocale: 'en-IN',
    fallbackLanguage: 'en',
    isIndic: false,
    romanizedSupported: false,
  },
  hi: {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    script: 'devanagari',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'hi-IN',
    ttsLocale: 'hi-IN',
    fallbackLanguage: 'en',
    isIndic: true,
    romanizedSupported: true,
  },
  gu: {
    code: 'gu',
    name: 'Gujarati',
    nativeName: 'ગુજરાતી',
    script: 'gujarati',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'gu-IN',
    ttsLocale: 'gu-IN',
    fallbackLanguage: 'hi',
    isIndic: true,
    romanizedSupported: true,
  },
  mr: {
    code: 'mr',
    name: 'Marathi',
    nativeName: 'मराठी',
    script: 'devanagari',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'mr-IN',
    ttsLocale: 'mr-IN',
    fallbackLanguage: 'hi',
    isIndic: true,
    romanizedSupported: true,
  },
  bn: {
    code: 'bn',
    name: 'Bengali',
    nativeName: 'বাংলা',
    script: 'bengali',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'bn-IN',
    ttsLocale: 'bn-IN',
    fallbackLanguage: 'en',
    isIndic: true,
    romanizedSupported: true,
  },
  pa: {
    code: 'pa',
    name: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    script: 'punjabi',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'pa-IN',
    ttsLocale: 'pa-IN',
    fallbackLanguage: 'hi',
    isIndic: true,
    romanizedSupported: true,
  },
  ta: {
    code: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    script: 'tamil',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'ta-IN',
    ttsLocale: 'ta-IN',
    fallbackLanguage: 'en',
    isIndic: true,
    romanizedSupported: true,
  },
  te: {
    code: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    script: 'telugu',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'te-IN',
    ttsLocale: 'te-IN',
    fallbackLanguage: 'hi',
    isIndic: true,
    romanizedSupported: true,
  },
  kn: {
    code: 'kn',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    script: 'kannada',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'kn-IN',
    ttsLocale: 'kn-IN',
    fallbackLanguage: 'en',
    isIndic: true,
    romanizedSupported: true,
  },
  ml: {
    code: 'ml',
    name: 'Malayalam',
    nativeName: 'മലയാളം',
    script: 'malayalam',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'ml-IN',
    ttsLocale: 'ml-IN',
    fallbackLanguage: 'en',
    isIndic: true,
    romanizedSupported: true,
  },
  or: {
    code: 'or',
    name: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    script: 'oriya',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'or-IN',
    ttsLocale: 'or-IN',
    fallbackLanguage: 'hi',
    isIndic: true,
    romanizedSupported: true,
  },
  as: {
    code: 'as',
    name: 'Assamese',
    nativeName: 'অসমীয়া',
    script: 'bengali',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'as-IN',
    ttsLocale: 'as-IN',
    fallbackLanguage: 'bn',
    isIndic: true,
    romanizedSupported: true,
  },
  ur: {
    code: 'ur',
    name: 'Urdu',
    nativeName: 'اردو',
    script: 'arabic',
    sttSupported: true,
    ttsSupported: true,
    sttLocale: 'ur-IN',
    ttsLocale: 'ur-IN',
    fallbackLanguage: 'hi',
    isIndic: true,
    romanizedSupported: true,
  },
  bho: {
    code: 'bho',
    name: 'Bhojpuri',
    nativeName: 'भोजपुरी',
    script: 'devanagari',
    sttSupported: false,  // No native Bhojpuri STT
    ttsSupported: false,  // No native Bhojpuri TTS
    sttLocale: 'hi-IN',  // Fallback to Hindi
    ttsLocale: 'hi-IN',  // Fallback to Hindi
    fallbackLanguage: 'hi',
    isIndic: true,
    romanizedSupported: true,
  },
  ne: {
    code: 'ne',
    name: 'Nepali',
    nativeName: 'नेपाली',
    script: 'devanagari',
    sttSupported: false,
    ttsSupported: false,
    sttLocale: 'ne-NP',
    ttsLocale: 'ne-NP',
    fallbackLanguage: 'hi',
    isIndic: true,
    romanizedSupported: true,
  },
  sd: {
    code: 'sd',
    name: 'Sindhi',
    nativeName: 'سنڌي',
    script: 'arabic',
    sttSupported: false,
    ttsSupported: false,
    sttLocale: 'sd-PK',
    ttsLocale: 'sd-PK',
    fallbackLanguage: 'ur',
    isIndic: true,
    romanizedSupported: true,
  },
  ks: {
    code: 'ks',
    name: 'Kashmiri',
    nativeName: 'کٲشُر',
    script: 'arabic',
    sttSupported: false,
    ttsSupported: false,
    sttLocale: 'ks-IN',
    ttsLocale: 'ks-IN',
    fallbackLanguage: 'ur',
    isIndic: true,
    romanizedSupported: true,
  },
  mai: {
    code: 'mai',
    name: 'Maithili',
    nativeName: 'मैथिली',
    script: 'devanagari',
    sttSupported: false,
    ttsSupported: false,
    sttLocale: 'mai-IN',
    ttsLocale: 'mai-IN',
    fallbackLanguage: 'hi',
    isIndic: true,
    romanizedSupported: true,
  },
  doi: {
    code: 'doi',
    name: 'Dogri',
    nativeName: 'डोगरी',
    script: 'devanagari',
    sttSupported: false,
    ttsSupported: false,
    sttLocale: 'doi-IN',
    ttsLocale: 'doi-IN',
    fallbackLanguage: 'pa',
    isIndic: true,
    romanizedSupported: true,
  },
  sat: {
    code: 'sat',
    name: 'Santali',
    nativeName: 'ᱥᱟᱱᱛᱟᱞᱤ',
    script: 'latin',
    sttSupported: false,
    ttsSupported: false,
    sttLocale: 'sat-IN',
    ttsLocale: 'sat-IN',
    fallbackLanguage: 'bn',
    isIndic: true,
    romanizedSupported: true,
  },
  brx: {
    code: 'brx',
    name: 'Bodo',
    nativeName: 'बड़ो',
    script: 'latin',
    sttSupported: false,
    ttsSupported: false,
    sttLocale: 'brx-IN',
    ttsLocale: 'brx-IN',
    fallbackLanguage: 'as',
    isIndic: true,
    romanizedSupported: true,
  },
  kon: {
    code: 'kon',
    name: 'Konkani',
    nativeName: 'कोंकणी',
    script: 'devanagari',
    sttSupported: false,
    ttsSupported: false,
    sttLocale: 'kok-IN',
    ttsLocale: 'kok-IN',
    fallbackLanguage: 'mr',
    isIndic: true,
    romanizedSupported: true,
  },
  lus: {
    code: 'lus',
    name: 'Mizo',
    nativeName: 'Mizo',
    script: 'latin',
    sttSupported: false,
    ttsSupported: false,
    sttLocale: 'lus-IN',
    ttsLocale: 'lus-IN',
    fallbackLanguage: 'en',
    isIndic: true,
    romanizedSupported: true,
  },
  mixed: {
    code: 'mixed',
    name: 'Mixed/Code-switched',
    nativeName: 'मिश्रित',
    script: 'latin',
    sttSupported: false,
    ttsSupported: false,
    sttLocale: 'en-IN',
    ttsLocale: 'en-IN',
    fallbackLanguage: 'en',
    isIndic: true,
    romanizedSupported: true,
  },
};

// ─── Romanized Language Patterns ──────────────────────────────────────────────

// Romanized Hindi patterns (critical words)
const ROMANIZED_HINDI = new Set([
  'mujhe', 'maine', 'mere', 'meri', 'meraa', 'mera', 'apna', 'apne', 'apni', 'aapka',
  'kya', 'kaun', 'kaunsa', 'kaise', 'kyun', 'kyuki', 'kahaan', 'kahan', 'kab', 'kitna', 'kitne',
  'hai', 'hein', 'hain', 'ho', 'tha', 'thi', 'the', 'chahiye', 'chahiye', 'chahiyee',
  'nahi', 'nahee', 'haan', 'ji', 'jaldi', 'abhi', 'phir', 'aur', 'bhi', 'to', 'hi', 
  'matlab', 'woh', 'yeh', 'koi', 'sab', 'theek', 'thik', 'achha', 'achhi',
  'batao', 'bataye', 'batana', 'dijiye', 'dekhho', 'dekhna', 'milna', 'milta', 'mili',
  'ke', 'ka', 'ki', 'ko', 'se', 'me', 'mai', 'par', 'p', 'pe', 'wale', 'wali', 'wale',
]);

// Romanized Gujarati patterns (critical words)
const ROMANIZED_GUJARATI = new Set([
  'mare', 'mari', 'mara', 'mate', 'muj', 'pan', 'chhe', 'che', 'che', 'che',
  'shu', 'su', 'ke', 'ne', 'na', 'no', 'ni', 'nun', 'em', 'ema', 'athi', 'e',
  'teno', 'teni', 'tene', 'te', 'pachi', 'karan', 'je', 'jevu', 'joye', 'jova',
  'koi', 'badhu', 'sab', 'thik', 'haan', 'nahi', 'khabar', 'batavo',
  'ane', 'anu', 'aa', 'ai', 'au', 'jee', 'karvu', 'karish', 'thay', 'chh', 'ju',
  'amara', 'amari', 'tame', 'tamari', 'tamare', 'haze', 'hajaar',
]);

// Romanized Marathi patterns
const ROMANIZED_MARATHI = new Set([
  'mi', 'maajha', 'majha', 'me', 'aapan', 'apan', 'aplyaa', 'aplya',
  'kay', 'kay', 'ka', 'kon', 'kasa', 'kay', 'kuthali', 'kuthal',
  'aahe', 'aahet', 'aika', 'ho', 'hota', 'hot', 'hoti', 'hote',
  'nahi', 'na', 'ahe', 'ho', 'pa', 'pe', 'madhe', 'madhye', 'var',
  'bol', 'bolu', 'bolta', 'bolte', 'sanga', 'sang', 'kaay', 'kay',
]);

// Romanized Bhojpuri patterns (critical words)
const ROMANIZED_BHOJPURI = new Set([
  'humke', 'hum', 'aapna', 'apna', 'ka', 'ke', 'ki', 'kaun', 'ka', 'ke',
  'kaise', 'kai', 'ka', 'ke', 'bhatar', 'ba', 'b', 'chahi', 'chahila', 'chahile',
  'mil', 'mili', 'mile', 'milawa', 'milat', 'sakela', 'sakeli', 'sakel',
  'ba', 'b', 'ka', 'ke', 'ki', 'ko', 'se', 'ka', 'ke', 'ki', 'humar', 'humara',
  'tumar', 'tumara', 'kaha', 'kahe', 'ka', 'ke', 'b', 'bata', 'batai', 'batahi',
  'ho', 'hai', 'he', 'na', 'nahi', 'n', 'ji', 'ka', 'ke', 'b',
  'rahi', 'raha', 'rahe', 'ja', 'jai', 'jae', 'u', 'ke', 'ka',
]);

// Romanized Punjabi patterns
const ROMANIZED_PUNJABI = new Set([
  'main', 'me', 'mera', 'meri', 'tere', 'tussi', 'tus',
  'ki', 'k', 'ke', 'kon', 'kithon', 'kiv',
  'eh', 'ae', 'o', 'haan', 'ji', 'na', 'nahi', 'ni',
  'nu', 'ne', 'no', 'na', 'nun', 'de', 'di', 'da',
  'lagg', 'lagi', 'lage', 'hunda', 'hundi', 'hunde',
  'bol', 'bolde', 'bolna', 'kaha', 'kehde', 'kehnda',
]);

// Romanized Bengali patterns
const ROMANIZED_BENGALI = new Set([
  'ami', 'amra', 'amake', 'amar', 'amader',
  'ki', 'ke', 'kon', 'kake', 'kotha', 'koto',
  'ache', 'ache', 'hobe', 'hoite', 'hay',
  'na', 'nei', 'naki', 'kena', 'ebong', 'ar',
  'theke', 'theke', 'e', 'o', 'e', 'b', 'e',
  'bol', 'bolte', 'bhabi', 'bujhi', 'bujhate',
]);

// Common English words that appear in code-switched text
const COMMON_ENGLISH = new Set([
  'scholarship', 'scholarships', 'eligible', 'eligibility', 'eligibility',
  'scheme', 'schemes', 'government', 'govt', 'india', 'indian',
  'document', 'documents', 'apply', 'application', 'apply',
  'check', 'status', 'form', 'forms', 'online', 'offline',
  'deadline', 'last', 'date', 'important', 'required', 'needed',
  'percentage', 'percent', 'income', 'category', 'cast', 'caste',
  'bank', 'account', 'passbook', 'marksheet', 'certificate',
  'download', 'upload', 'submit', 'verification', 'verified',
  'english', 'hindi', 'gujarati', 'help', 'please', 'thank',
  'can', 'could', 'would', 'should', 'what', 'which', 'who', 'how',
  'show', 'tell', 'explain', 'explain', 'information', 'info',
]);

// ─── Script to Language Mapping ──────────────────────────────────────────────

const SCRIPT_TO_LANGUAGE: Record<string, LanguageCode> = {
  devanagari: 'hi',  // Hindi/Marathi/Bhojpuri/Nepali/Maithili/Dogri/Konkani
  gujarati: 'gu',
  tamil: 'ta',
  telugu: 'te',
  kannada: 'kn',
  malayalam: 'ml',
  bengali: 'bn',  // Bengali/Assamese/Santali
  oriya: 'or',
  punjabi: 'pa',
  arabic: 'ur',  // Urdu/Sindhi/Kashmiri
};

// ─── Language Service ────────────────────────────────────────────────────────

export class LanguageService {
  private _preference: LanguagePreference = {
    preferred: 'hi',  // Default to Hindi for India
    fallback: 'en',
    autoDetect: true,
    speakResponses: true,
    uiLanguage: 'hi',
  };

  private _lastDetected: LanguageCode = 'hi';

  /**
   * Detect the language of a given text with full metadata.
   * Handles mixed/code-switched text, Romanized Indic text.
   */
  detect(text: string): LanguageDetectionResult {
    if (!text || !text.trim()) {
      return this.emptyResult();
    }

    const normalized = text.trim().toLowerCase();
    const words = normalized.split(/\s+/).filter(w => w.length > 1);

    // Detect scripts present
    const scripts = this.detectScripts(normalized);

    // Calculate language scores
    const scores = this.calculateLanguageScores(normalized, words, scripts);

    // Determine if Romanized
    const isRomanized = !scripts.has('devanagari') && 
                        !scripts.has('gujarati') && 
                        !scripts.has('tamil') &&
                        !scripts.has('telugu') &&
                        !scripts.has('kannada') &&
                        !scripts.has('malayala') &&
                        !scripts.has('bengali') &&
                        !scripts.has('oriya') &&
                        !scripts.has('punjabi') &&
                        !scripts.has('arabic') &&
                        scripts.has('latin');

    // Determine if mixed
    const isMixed = this.detectMixedLanguage(words);

    // Determine dominant language
    const primaryLanguage = this.getDominantLanguage(scores, scripts, isRomanized);

    // Calculate secondary languages
    const secondaryLanguages = this.getSecondaryLanguages(scores, primaryLanguage);

    // Determine response language
    const responseLanguage = this.determineResponseLanguage(primaryLanguage, isMixed);

    // Store for conversation continuity
    this._lastDetected = primaryLanguage;

    return {
      primaryLanguage,
      detectedLanguages: [primaryLanguage, ...secondaryLanguages].filter((l, i, a) => a.indexOf(l) === i),
      secondaryLanguages,
      confidence: scores[primaryLanguage] || 0,
      isMixed,
      isRomanized,
      script: this.getPrimaryScript(scripts),
      responseLanguage,
      detectionReason: this.getDetectionReason(primaryLanguage, scripts, isRomanized, isMixed),
      breakdown: scores,
    };
  }

  /**
   * Detect scripts present in text
   */
  private detectScripts(text: string): Set<string> {
    const scripts = new Set<string>();
    
    if (SCRIPT_RANGES.devanagari.test(text)) scripts.add('devanagari');
    if (SCRIPT_RANGES.gujarati.test(text)) scripts.add('gujarati');
    if (SCRIPT_RANGES.tamil.test(text)) scripts.add('tamil');
    if (SCRIPT_RANGES.telugu.test(text)) scripts.add('telugu');
    if (SCRIPT_RANGES.kannada.test(text)) scripts.add('kannada');
    if (SCRIPT_RANGES.malayalam.test(text)) scripts.add('malayalam');
    if (SCRIPT_RANGES.bengali.test(text)) scripts.add('bengali');
    if (SCRIPT_RANGES.oriya.test(text)) scripts.add('oriya');
    if (SCRIPT_RANGES.punjabi.test(text)) scripts.add('punjabi');
    if (SCRIPT_RANGES.arabic.test(text)) scripts.add('arabic');
    if (SCRIPT_RANGES.latin.test(text)) scripts.add('latin');
    
    return scripts;
  }

  /**
   * Calculate language scores based on word matching
   */
  private calculateLanguageScores(
    text: string,
    words: string[],
    scripts: Set<string>
  ): Partial<Record<LanguageCode, number>> {
    const scores: Partial<Record<LanguageCode, number>> = {};

    // Script-based scoring (high confidence)
    if (scripts.has('devanagari')) {
      // Distinguish Hindi vs Marathi vs Bhojpuri
      const hindiIndic = words.filter(w => ROMANIZED_HINDI.has(w)).length;
      const marathiIndic = words.filter(w => ROMANIZED_MARATHI.has(w)).length;
      const bhojpuriIndic = words.filter(w => ROMANIZED_BHOJPURI.has(w)).length;
      
      if (hindiIndic >= marathiIndic && hindiIndic >= bhojpuriIndic) {
        scores.hi = 0.9;
      } else if (bhojpuriIndic > marathiIndic) {
        scores.bho = 0.85;
        scores.hi = 0.7; // Bhojpuri is close to Hindi
      } else {
        scores.mr = 0.85;
        scores.hi = 0.6;
      }
    }
    
    if (scripts.has('gujarati')) {
      scores.gu = 0.95;
    }
    
    if (scripts.has('tamil')) {
      scores.ta = 0.95;
    }
    
    if (scripts.has('telugu')) {
      scores.te = 0.95;
    }
    
    if (scripts.has('kannada')) {
      scores.kn = 0.95;
    }
    
    if (scripts.has('malayalam')) {
      scores.ml = 0.95;
    }
    
    if (scripts.has('bengali')) {
      scores.bn = 0.9;
      scores.as = 0.7;
    }
    
    if (scripts.has('oriya')) {
      scores.or = 0.9;
    }
    
    if (scripts.has('punjabi')) {
      scores.pa = 0.9;
    }
    
    if (scripts.has('arabic')) {
      scores.ur = 0.9;
    }

    // Romanized text detection
    if (!scores.en && !scores.hi && !scores.gu && scripts.has('latin') && words.length > 0) {
      const hindiMatches = words.filter(w => ROMANIZED_HINDI.has(w)).length;
      const gujaratiMatches = words.filter(w => ROMANIZED_GUJARATI.has(w)).length;
      const bhojpuriMatches = words.filter(w => ROMANIZED_BHOJPURI.has(w)).length;
      const marathiMatches = words.filter(w => ROMANIZED_MARATHI.has(w)).length;
      const punjabiMatches = words.filter(w => ROMANIZED_PUNJABI.has(w)).length;
      const bengaliMatches = words.filter(w => ROMANIZED_BENGALI.has(w)).length;
      const englishMatches = words.filter(w => COMMON_ENGLISH.has(w)).length;

      const total = words.length;
      const threshold = 0.2; // 20% match threshold

      // Calculate relative scores
      if (hindiMatches / total > threshold) {
        scores.hi = Math.min(0.85, 0.4 + hindiMatches / total);
      }
      if (gujaratiMatches / total > threshold) {
        scores.gu = Math.min(0.85, 0.4 + gujaratiMatches / total);
      }
      if (bhojpuriMatches / total > threshold) {
        scores.bho = Math.min(0.8, 0.35 + bhojpuriMatches / total);
      }
      if (marathiMatches / total > threshold) {
        scores.mr = Math.min(0.8, 0.35 + marathiMatches / total);
      }
      if (punjabiMatches / total > threshold) {
        scores.pa = Math.min(0.8, 0.35 + punjabiMatches / total);
      }
      if (bengaliMatches / total > threshold) {
        scores.bn = Math.min(0.8, 0.35 + bengaliMatches / total);
      }
      
      // English fallback
      if (englishMatches / total > 0.5) {
        scores.en = 0.7;
      }
    }

    // Default to English for pure Latin without Indic markers
    if (Object.keys(scores).length === 0) {
      scores.en = 0.7;
    }

    return scores;
  }

  /**
   * Detect if text is code-switched
   */
  private detectMixedLanguage(words: string[]): boolean {
    let indicCount = 0;
    let englishCount = 0;

    for (const word of words) {
      if (ROMANIZED_HINDI.has(word) || ROMANIZED_GUJARATI.has(word) || 
          ROMANIZED_BHOJPURI.has(word) || ROMANIZED_MARATHI.has(word) ||
          ROMANIZED_PUNJABI.has(word) || ROMANIZED_BENGALI.has(word)) {
        indicCount++;
      }
      if (COMMON_ENGLISH.has(word)) {
        englishCount++;
      }
    }

    // Mixed if both are present in significant quantities
    const total = words.length;
    return indicCount > 0 && englishCount > 0 && 
           (indicCount / total > 0.15 && englishCount / total > 0.15);
  }

  /**
   * Determine dominant language from scores
   */
  private getDominantLanguage(
    scores: Partial<Record<LanguageCode, number>>,
    scripts: Set<string>,
    isRomanized: boolean
  ): LanguageCode {
    let maxScore = 0;
    let dominant: LanguageCode = 'en';

    for (const [lang, score] of Object.entries(scores)) {
      if (score > maxScore) {
        maxScore = score;
        dominant = lang as LanguageCode;
      }
    }

    // Script-based override (native script is more reliable)
    if (scripts.has('gujarati')) dominant = 'gu';
    if (scripts.has('tamil')) dominant = 'ta';
    if (scripts.has('telugu')) dominant = 'te';
    if (scripts.has('kannada')) dominant = 'kn';
    if (scripts.has('malayalam')) dominant = 'ml';
    if (scripts.has('bengali')) dominant = 'bn';
    if (scripts.has('oriya')) dominant = 'or';
    if (scripts.has('punjabi')) dominant = 'pa';
    if (scripts.has('arabic')) dominant = 'ur';

    // Special case: Bhojpuri vs Hindi in Devanagari
    if (scripts.has('devanagari')) {
      // If score for Hindi is much higher than Bhojpuri, use Hindi
      // Otherwise use the higher one
      if (scores.hi && scores.bho) {
        dominant = scores.hi > scores.bho * 1.2 ? 'hi' : 'bho';
      } else if (scores.hi) {
        dominant = 'hi';
      } else if (scores.bho) {
        dominant = 'bho';
      }
    }

    return dominant;
  }

  /**
   * Get secondary languages
   */
  private getSecondaryLanguages(
    scores: Partial<Record<LanguageCode, number>>,
    primary: LanguageCode
  ): LanguageCode[] {
    const secondaries: LanguageCode[] = [];

    for (const [lang, score] of Object.entries(scores)) {
      if (lang !== primary && lang !== 'mixed' && score && score > 0.2) {
        secondaries.push(lang as LanguageCode);
      }
    }

    return secondaries.slice(0, 3); // Max 3 secondary languages
  }

  /**
   * Get primary script from detected scripts
   */
  private getPrimaryScript(scripts: Set<string>): LanguageDetectionResult['script'] {
    const scriptMap: Record<string, LanguageDetectionResult['script']> = {
      'devanagari': 'devanagari',
      'gujarati': 'gujarati',
      'tamil': 'tamil',
      'telugu': 'telugu',
      'kannada': 'kannada',
      'malayalam': 'malayalam',
      'bengali': 'bengali',
      'oriya': 'oriya',
      'punjabi': 'punjabi',
      'arabic': 'arabic',
      'latin': 'latin',
    };

    for (const script of scripts) {
      if (script !== 'latin' && scriptMap[script]) {
        return scriptMap[script];
      }
    }

    return scripts.has('latin') ? 'latin' : 'unknown';
  }

  /**
   * Determine response language
   */
  private determineResponseLanguage(primary: LanguageCode, isMixed: boolean): LanguageCode {
    // If auto-detect is on, use detected language
    if (this._preference.autoDetect) {
      // For Bhojpuri, respond in Hindi (closest related language)
      if (primary === 'bho') {
        return 'hi';
      }
      return primary;
    }

    // Use user preference
    return this._preference.preferred;
  }

  /**
   * Get human-readable detection reason
   */
  private getDetectionReason(
    primary: LanguageCode,
    scripts: Set<string>,
    isRomanized: boolean,
    isMixed: boolean
  ): string {
    const langName = LANGUAGE_METADATA[primary]?.name || primary;
    
    if (scripts.has('devanagari') && primary === 'bho') {
      return 'Devanagari script detected with Bhojpuri linguistic patterns';
    }
    if (scripts.has('devanagari')) {
      return 'Devanagari script detected';
    }
    if (scripts.has('gujarati')) {
      return 'Gujarati script detected';
    }
    if (isRomanized && isMixed) {
      return 'Romanized text with multiple language patterns';
    }
    if (isRomanized) {
      return `Romanized ${langName} text detected`;
    }
    if (isMixed) {
      return 'Code-switched text detected';
    }
    
    return `${langName} text detected`;
  }

  /**
   * Return empty detection result
   */
  private emptyResult(): LanguageDetectionResult {
    return {
      primaryLanguage: 'en',
      detectedLanguages: ['en'],
      secondaryLanguages: [],
      confidence: 0,
      isMixed: false,
      isRomanized: false,
      script: 'latin',
      responseLanguage: this._preference.preferred,
      detectionReason: 'Empty input',
      breakdown: { en: 1 },
    };
  }

  /**
   * Get language metadata for a language code
   */
  getMetadata(lang?: LanguageCode): LanguageMetadata {
    return LANGUAGE_METADATA[lang || this._preference.preferred] || LANGUAGE_METADATA.en;
  }

  /**
   * Get all supported languages
   */
  getSupportedLanguages(): LanguageMetadata[] {
    return Object.values(LANGUAGE_METADATA);
  }

  /**
   * Get capability for a language
   */
  getCapability(lang?: LanguageCode): { conversation: boolean; detection: boolean; stt: boolean; tts: boolean } {
    const meta = this.getMetadata(lang);
    return {
      conversation: true, // Gemini can handle all
      detection: true,
      stt: meta.sttSupported,
      tts: meta.ttsSupported,
    };
  }

  /**
   * Get STT locale with fallback
   */
  getSTTLocale(lang?: LanguageCode): string {
    const meta = this.getMetadata(lang);
    if (meta.sttSupported) {
      return meta.sttLocale;
    }
    // Fallback to Hindi or English
    return LANGUAGE_METADATA[meta.fallbackLanguage]?.sttLocale || 'en-IN';
  }

  /**
   * Get TTS locale with fallback
   */
  getTTSLocale(lang?: LanguageCode): string {
    const meta = this.getMetadata(lang);
    if (meta.ttsSupported) {
      return meta.ttsLocale;
    }
    // Fallback to Hindi or English
    return LANGUAGE_METADATA[meta.fallbackLanguage]?.ttsLocale || 'en-IN';
  }

  /**
   * Get user's language preference
   */
  getPreference(): LanguagePreference {
    return { ...this._preference };
  }

  /**
   * Update user's language preference
   */
  setPreference(pref: Partial<LanguagePreference>): void {
    this._preference = { ...this._preference, ...pref };
  }

  /**
   * Set preferred language
   */
  setPreferredLanguage(lang: LanguageCode): void {
    this._preference.preferred = lang;
    this._preference.autoDetect = false;
  }

  /**
   * Enable auto-detect
   */
  enableAutoDetect(): void {
    this._preference.autoDetect = true;
  }

  /**
   * Get response language based on user preference and detected language
   */
  getResponseLanguage(detected?: LanguageCode): LanguageCode {
    if (!this._preference.autoDetect && this._preference.preferred) {
      return this._preference.preferred;
    }
    return detected || this._preference.preferred;
  }

  /**
   * Generate multilingual metadata for AI request
   */
  getMultilingualMetadata(detected?: LanguageCode): MultilingualMetadata {
    const detection = this.detect(detected ? detected.toString() : '');
    return {
      primary: this._lastDetected,
      secondary: detection.secondaryLanguages,
      mixed: detection.isMixed,
      romanized: detection.isRomanized,
      responseLanguage: this.determineResponseLanguage(this._lastDetected, detection.isMixed),
    };
  }

  /**
   * Generate a greeting in the user's preferred language
   */
  getGreeting(): string {
    switch (this._preference.preferred) {
      case 'hi':
        return 'नमस्ते! मैं वाणी हूं। आप हिंदी, गुजराती या अंग्रेज़ी में बात कर सकते हैं।';
      case 'gu':
        return 'નમસ્તે! હું વાણી છું। તમે હિન્દી, ગુજરાતી કે અંગ્રેજીમાં વાત કરી શકો છો।';
      case 'bho':
        return 'नमस्ते! हम वाणी बानी। राउर हिंदी, गुजराती भा अंग्रेजी में बात कर सकेला।';
      case 'mr':
        return 'नमस्ते! मी वाणी आहे। तुम्ही हिंदी, गुजराती किंवा इंग्रजीमध्ये बोलू शकता।';
      case 'bn':
        return 'নমস্কার! আমি বাণী। আপনি হিন্দি, গুজরাটি বা ইংরেজিতে কথা বলতে পারেন।';
      case 'ta':
        return 'வணக்கம்! நான் வாணி। நீங்கள் தமிழ், குஜராத்தி அல்லது ஆங்கிலத்தில் பேசலாம்।';
      case 'te':
        return 'నమస్కారం! నేను వాణిని। మీరు తెలుగు, గుజరాతీ లేదా ఆంగ్లంలో మాట్లాడవచ్చు।';
      case 'kn':
        return 'ನಮಸ್ಕಾರ! ನಾನು ವಾಣಿ। ನೀವು ಕನ್ನಡ, ಗುಜರಾತಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್ನಲ್ಲಿ ಮಾತನಾಡಬಹುದು।';
      case 'ml':
        return 'നമസ്തെ! ഞാൻ വാണിയാണ്। നിങ്ങൾക്ക് മലയാളം, ഗുജറാത്തി അല്ലെങ്കിൽ ഇംഗ്ലീഷിൽ സംസാരിക്കാം।';
      case 'or':
        return 'ନମସ୍କାର! ମୁଁ ବାଣୀ। ଆପଣ ଓଡ଼ିଆ, ଗୁଜରାଟି କିମ୍ବା ଇଂରାଜୀରେ କଥା କହିପାରିବେ।';
      case 'pa':
        return 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਵਾਣੀ ਆਂ। ਤੁਸੀਂ ਪੰਜਾਬੀ, ਗੁਜਰਾਤੀ ਜਾਂ ਅੰਗਰੇਜ਼ੀ ਵਿੱਚ ਗੱਲ ਕਰ ਸਕਦੇ ਹੋ।';
      case 'as':
        return 'নমস্কাৰ! মই বাণী। আপুনি হিন্দী, গুজৰাটী বা ইংৰাজীত কথা কব পাৰে।';
      case 'ur':
        return 'السلام علیکم! میں وाणی ہوں۔ آپ ہندی، گجراتی یا انگریزی میں بات کر سکتے ہیں۔';
      default:
        return 'Namaste! I am Vaani. You can speak with me in Hindi, Gujarati, or English.';
    }
  }

  /**
   * Get error message in the user's preferred language
   */
  getErrorMessage(errorCode: string): string {
    const lang = this._preference.preferred === 'mixed' ? 'en' : this._preference.preferred;
    
    const messages: Partial<Record<LanguageCode, Partial<Record<string, string>>>> = {
      en: {
        MIC_PERMISSION_DENIED: "I couldn't access your microphone. Please check your permissions.",
        MIC_UNAVAILABLE: "Microphone is not available on this device.",
        STT_FAILED: "I couldn't understand that. Please try again.",
        STT_UNAVAILABLE: "Speech recognition is not available.",
        TTS_UNAVAILABLE: "Voice output is not available.",
        NETWORK_OFFLINE: "You're offline right now. Please check your connection.",
        NETWORK_SLOW: "Your connection is slow. Responses may take longer.",
        BACKEND_UNAVAILABLE: "The service is temporarily unavailable. Please try again later.",
        AI_UNAVAILABLE: "I'm having trouble thinking right now. Please try again.",
        AI_TIMEOUT: "This is taking longer than expected. Please try again.",
        RAG_UNAVAILABLE: "Information service is temporarily unavailable.",
        DOCUMENT_UNAVAILABLE: "Document processing is temporarily unavailable.",
        LOW_CONFIDENCE: "I'm not sure I understood correctly. Could you please repeat?",
        UNSUPPORTED_LANGUAGE: "This language is not yet supported for voice input.",
        UNKNOWN: "Something went wrong. Please try again.",
      },
      hi: {
        MIC_PERMISSION_DENIED: "मैं आपका माइक्रोफोन एक्सेस नहीं कर सका। कृपया अनुमति जांचें।",
        MIC_UNAVAILABLE: "इस डिवाइस पर माइक्रोफोन उपलब्ध नहीं है।",
        STT_FAILED: "मैं समझ नहीं पाया। कृपया फिर से प्रयास करें।",
        STT_UNAVAILABLE: "वॉइस रिकग्निशन उपलब्ध नहीं है।",
        TTS_UNAVAILABLE: "वॉइस आउटपुट उपलब्ध नहीं है।",
        NETWORK_OFFLINE: "आप ऑफ़लाइन हैं। कृपया अपना कनेक्शन जांचें।",
        NETWORK_SLOW: "आपका कनेक्शन धीमा है। जवाब में देर हो सकती है।",
        BACKEND_UNAVAILABLE: "सेवा अस्थायी रूप से उपलब्ध नहीं है। कृपया बाद में प्रयास करें।",
        AI_UNAVAILABLE: "मुझे अभी सोचने में परेशानी हो रही है। कृपया फिर से प्रयास करें।",
        AI_TIMEOUT: "इसमें ज्यादा समय लग रहा है। कृपया फिर से प्रयास करें।",
        RAG_UNAVAILABLE: "जानकारी सेवा अस्थायी रूप से उपलब्ध नहीं है।",
        DOCUMENT_UNAVAILABLE: "डॉक्यूमेंट प्रोसेसिंग अस्थायी रूप से उपलब्ध नहीं है।",
        LOW_CONFIDENCE: "मुझे यकीन नहीं है कि मैंने सही समझा। क्या आप दोहरा सकते हैं?",
        UNSUPPORTED_LANGUAGE: "वॉइस इनपुट के लिए यह भाषा अभी तक समर्थित नहीं है।",
        UNKNOWN: "कुछ गलत हो गया। कृपया फिर से प्रयास करें।",
      },
      gu: {
        MIC_PERMISSION_DENIED: "હું તમારું માઇક્રોફોન ઍક્સેસ નથી કરી શકતો। કૃપા કરીને પરવાનગી તપાસો।",
        MIC_UNAVAILABLE: "આ ડિવાઇસ પર માઇક્રોફોન ઉપલબ્ધ નથી।",
        STT_FAILED: "મને સમજયું નથી। કૃપા કરીને ફરી પ્રયાસ કરો।",
        STT_UNAVAILABLE: "સ્પીચ રિકગ્નિશન ઉપલબ્ધ નથી।",
        TTS_UNAVAILABLE: "વૉઇસ આઉટપુટ ઉપલબ્ધ નથી।",
        NETWORK_OFFLINE: "તમે ઑફલાઇન છો। કૃપા કરીને તમારું કનેક્શન તપાસો।",
        NETWORK_SLOW: "તમારું કનેક્શન ધીમું છે। જવાબમાં વિલંબ થઈ શકે છે।",
        BACKEND_UNAVAILABLE: "સર્વિસ અસ્થાયી રૂપે ઉપલબ્ધ નથી। કૃપા કરીને પછી પ્રયાસ કરો।",
        AI_UNAVAILABLE: "મને હમણાં વિચારવામાં તકલીફ થઈ રહી છે। કૃપા કરીને ફરી પ્રયાસ કરો।",
        AI_TIMEOUT: "આમાં વધુ સમય લાગી રહ્યો છે। કૃપા કરીને ફરી પ્રયાસ કરો।",
        RAG_UNAVAILABLE: "માહિતી સર્વિસ અસ્થાયી રૂપે ઉપલબ્ધ નથી।",
        DOCUMENT_UNAVAILABLE: "ડૉક્યુમેન્ટ પ્રોસેસિંગ અસ્થાયી રૂપે ઉપલબ્ધ નથી।",
        LOW_CONFIDENCE: "મને ખાતરી નથી કે મેં સાચું સમજ્યું। શું તમે ફરી કહી શકો?",
        UNSUPPORTED_LANGUAGE: "વૉઇસ ઇનપુટ માટે આ ભાષા હજુ સુધી સપોર્ટેડ નથી।",
        UNKNOWN: "કંઈક ખોટું થયું। કૃપા કરીને ફરી પ્રયાસ કરો।",
      },
      mr: {
        MIC_PERMISSION_DENIED: "मी तुमचे मायक्रोफोन वापरू शकलो नाही। कृपया परवानगी तपासा।",
        MIC_UNAVAILABLE: "या डिव्हाइसवर मायक्रोफोन उपलब्ध नाही।",
        STT_FAILED: "मला समजले नाही। कृपया पुन्हा प्रयत्न करा।",
        STT_UNAVAILABLE: "स्पीच रिकग्निशन उपलब्ध नाही।",
        TTS_UNAVAILABLE: "व्हॉइस आउटपुट उपलब्ध नाही।",
        NETWORK_OFFLINE: "तुम्ही ऑफलाइन आहात। कृपया कनेक्शन तपासा।",
        NETWORK_SLOW: "तुमचे कनेक्शन मंद आहे।",
        BACKEND_UNAVAILABLE: "सेवा तात्पुरती उपलब्ध नाही। कृपया नंतर प्रयत्न करा।",
        AI_UNAVAILABLE: "मला आता विचार करण्यात अडचण होत आहे। कृपया पुन्हा प्रयत्न करा।",
        AI_TIMEOUT: "याला जास्त वेळ लागत आहे। कृपया पुन्हा प्रयत्न करा।",
        RAG_UNAVAILABLE: "माहिती सेवा तात्पुरती उपलब्ध नाही।",
        DOCUMENT_UNAVAILABLE: "डॉक्युमेंट प्रोसेसिंग तात्पुरती उपलब्ध नाही।",
        LOW_CONFIDENCE: "मला खात्री नाही की मी बरोबर समजलो। कृपया पुन्हा सांगा।",
        UNSUPPORTED_LANGUAGE: "व्हॉइस इनपुटसाठी ही भाषा अद्याप समर्थित नाही।",
        UNKNOWN: "काहीतरी चूक झाली। कृपया पुन्हा प्रयत्न करा।",
      },
      bho: {
        MIC_PERMISSION_DENIED: "हम राउर माइक्रोफोन एक्सेस नइखनी कर सकला। कृपया परमिशन जोचीं।",
        MIC_UNAVAILABLE: "एह डिवाइस पर माइक्रोफोन उपलब्ध नइखे।",
        STT_FAILED: "हम समझ नइखनी पाईला। कृपया फेर से कोशिश करीं।",
        STT_UNAVAILABLE: "वॉइस रिकग्निशन उपलब्ध नइखे।",
        TTS_UNAVAILABLE: "वॉइस आउटपुट उपलब्ध नइखे।",
        NETWORK_OFFLINE: "राउर ऑफलाइन बानी। कृपया कनेक्शन जोचीं।",
        NETWORK_SLOW: "राउर कनेक्शन धीमा बा।",
        BACKEND_UNAVAILABLE: "सेवा अस्थायी रूप से उपलब्ध नइखे। कृपया बाद में कोशिश करीं।",
        AI_UNAVAILABLE: "हमइका अभी सोचे में परेशानी हो रहल बा। कृपया फेर से कोशिश करीं।",
        AI_TIMEOUT: "एह में जादा समय लग रहल बा। कृपया फेर से कोशिश करीं।",
        RAG_UNAVAILABLE: "जानकारी सेवा अस्थायी रूप से उपलब्ध नइखे।",
        DOCUMENT_UNAVAILABLE: "डॉक्युमेंट प्रोसेसिंग अस्थायी रूप से उपलब्ध नइखे।",
        LOW_CONFIDENCE: "हमरा यकीन नइखे कि हमनी के सही समझला। कृपया फेर से कहीं।",
        UNSUPPORTED_LANGUAGE: "वॉइस इनपुट खातिर ई भाषा अभी तक सपोर्टेड नइखे।",
        UNKNOWN: "कईकू गलत भ गईल। कृपया फेर से कोशिश करीं।",
      },
      // Default fallback for all other languages
      pa: {
        MIC_PERMISSION_DENIED: "ਮੈਂ ਤੁਹਾਡਾ ਮਾਈਕ੍ਰੋਫੋਨ ਐਕਸੈਸ ਨਹੀਂ ਕਰ ਸਕਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਇਜਾਜ਼ਤ ਦੀ ਜਾਂਚ ਕਰੋ।",
        STT_FAILED: "ਮੈਂ ਨਹੀਂ ਸਮਝਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
        NETWORK_OFFLINE: "ਤੁਸੀਂ ਆਫਲਾਈਨ ਹੋ। ਕਿਰਪਾ ਕਰਕੇ ਕਨੈਕਸ਼ਨ ਦੀ ਜਾਂਚ ਕਰੋ।",
        UNKNOWN: "ਕੁਝ ਗਲਤ ਹੋ ਗਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
      },
      bn: {
        MIC_PERMISSION_DENIED: "আমি আপনার মাইক্রোফোন অ্যাক্সেস করতে পারিনি। অনুমতি পরীক্ষা করুন।",
        STT_FAILED: "আমি বুঝতে পারিনি। আবার চেষ্টা করুন।",
        NETWORK_OFFLINE: "আপনি অফলাইন। সংযোগ পরীক্ষা করুন।",
        UNKNOWN: "কিছু ভুল হয়েছে। আবার চেষ্টা করুন।",
      },
      ta: {
        MIC_PERMISSION_DENIED: "நான் உங்கள் மைக்ரோஃபோனை அணுக முடியவில்லை। அனுமதியை சரிபார்க்கவும்।",
        STT_FAILED: "எனக்கு புரியவில்லை। மீண்டும் முயற்சிக்கவும்।",
        NETWORK_OFFLINE: "நீங்கள் ஆஃப்லைனில் இருக்கிறீர்கள்। இணைப்பை சரிபார்க்கவும்।",
        UNKNOWN: "ஏதோ தவறு நடந்தது। மீண்டும் முயற்சிக்கவும்।",
      },
      te: {
        MIC_PERMISSION_DENIED: "నేను మీ మైక్రోఫోన్‌ను యాక్సెస్ చేయలేకపోయాను। అనుమతిని తనిఖీ చేయండి।",
        STT_FAILED: "నాకు అర్థం కాలేదు। మళ్ళీ ప్రయత్నించండి।",
        NETWORK_OFFLINE: "మీరు ఆఫ్‌లైన్‌లో ఉన్నారు। కనెక్షన్‌ను తనిఖీ చేయండి।",
        UNKNOWN: "ఏదో తప్పు జరిగింది। మళ్ళీ ప్రయత్నించండి।",
      },
      kn: {
        MIC_PERMISSION_DENIED: "ನಾನು ನಿಮ್ಮ ಮೈಕ್ರೊಫೋನ್ ಅನ್ನು ಪ್ರವೇಶಿಸಲಾಗಲಿಲ್ಲ। ಅನುಮತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ।",
        STT_FAILED: "ನನಗೆ ಅರ್ಥವಾಗಲಿಲ್ಲ। ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ।",
        NETWORK_OFFLINE: "ನೀವು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿದ್ದೀರಿ। ಸಂಪರ್ಕವನ್ನು ಪರಿಶೀಲಿಸಿ।",
        UNKNOWN: "ಏನೋ ತಪ್ಪಾಗಿದೆ। ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ।",
      },
      ml: {
        MIC_PERMISSION_DENIED: "ഞാൻ നിങ്ങളുടെ മൈക്രോഫോൺ ആക്സസ് ചെയ്യാൻ കഴിഞ്ഞില്ല। അനുമതി പരിശോധിക്കുക।",
        STT_FAILED: "എനിക്ക് മനസ്സിലായില്ല। വീണ്ടും ശ്രമിക്കുക।",
        NETWORK_OFFLINE: "നിങ്ങൾ ഓഫ്‌ലൈനിലാണ്। കണക്ഷൻ പരിശോധിക്കുക।",
        UNKNOWN: "എന്തോ തെറ്റായി। വീണ്ടും ശ്രമിക്കുക।",
      },
      or: {
        MIC_PERMISSION_DENIED: "ମୁଁ ଆପଣଙ୍କର ମାଇକ୍ରୋଫୋନ ବ୍ୟବହାର କରିପାରିଲି ନାହିଁ। ଅନୁମତି ଯାଞ୍ଚ କରୁଣ।",
        STT_FAILED: "ମୋତେ ବୁଝି ପାରିଲି ନାହିଁ। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରୁଣ।",
        NETWORK_OFFLINE: "ଆପଣ ଅଫଲାଇନ। ସଂଯୋଗ ଯାଞ୍ଚ କରୁଣ।",
        UNKNOWN: "କିଛି ଭୁଲ ହେଲା। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରୁଣ।",
      },
      as: {
        MIC_PERMISSION_DENIED: "মই আপোনার মাইক্রোফোন এক্সেস কৰিব নোৱারিলো। অনুমতি পৰীক্ষা কৰক।",
        STT_FAILED: "মই বুজিব নোৱারিলো। অনুগ্ৰহ কৰি পুনৰ চেষ্টা কৰক।",
        NETWORK_OFFLINE: "আপুনি অফলাইন। সংযোগ পৰীক্ষা কৰক।",
        UNKNOWN: "কিছু বিলাক হৈছে। অনুগ্ৰহ কৰি পুনৰ চেষ্টা কৰক।",
      },
      ur: {
        MIC_PERMISSION_DENIED: "میں آپ کا مائیکروفون استعمال نہیں کر سکا۔ براہ کرم اجازت جانچیں۔",
        STT_FAILED: "مجھے سمجھ نہیں آیا۔ براہ کرم دوبارہ کوشش کریں۔",
        NETWORK_OFFLINE: "آپ آف لائن ہیں۔ براہ کرم کنکشن چیک کریں۔",
        UNKNOWN: "کچھ غلط ہو گیا۔ براہ کرم دوبارہ کوشش کریں۔",
      },
      mixed: {
        MIC_PERMISSION_DENIED: "I couldn't access your microphone. Please check permissions.",
        STT_FAILED: "I couldn't understand. Please try again.",
        NETWORK_OFFLINE: "You're offline. Please check connection.",
        UNKNOWN: "Something went wrong. Please try again.",
      },
    };

    const langMessages = messages[lang];
    if (langMessages) {
      return langMessages[errorCode] ?? langMessages['UNKNOWN'] ?? messages.en?.UNKNOWN ?? '';
    }
    return messages.en?.[errorCode] ?? messages.en?.UNKNOWN ?? '';
  }
}

// ─── Singleton ───────────────────────────────────────────────────────────────

export const languageService = new LanguageService();

export default languageService;
