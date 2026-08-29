/**
 * Progressive Disclosure Service - Phase 16
 * 
 * Implements progressive disclosure levels to prevent overwhelming users
 * with technical information. Shows simple answers first, details on demand.
 */

import type { LanguageCode, EligibilityResult, RankedScheme, SourceCard } from '../../types';

// Disclosure levels
export type DisclosureLevel = 1 | 2 | 3 | 4 | 5;

export interface DisclosureContent<T> {
  level1: T;  // Simple answer
  level2?: T; // "Why?" explanation
  level3?: T; // Requirements/details
  level4?: T; // Sources/evidence
  level5?: T; // Technical details
}

// Progressive disclosure result
export interface ProgressiveDisclosureResult {
  currentLevel: DisclosureLevel;
  content: string;
  hasMoreLevels: boolean;
  nextLevel?: DisclosureLevel;
  nextLevelLabel?: string;
  nextLevelLabelHi?: string;
  nextLevelLabelGu?: string;
}

// Eligibility disclosure
export interface EligibilityDisclosure {
  summary: string;
  summaryHi: string;
  summaryGu: string;
  requirements?: {
    matched: string[];
    missing: string[];
    total: number;
  };
  nextDocument?: string;
  nextDocumentHi?: string;
  nextDocumentGu?: string;
  sources?: SourceCard[];
  technicalScore?: number;
}

class ProgressiveDisclosureService {
  /**
   * Get content at a specific disclosure level
   */
  getContentAtLevel<T>(content: DisclosureContent<T>, level: DisclosureLevel): T {
    switch (level) {
      case 1: return content.level1;
      case 2: return content.level2 || content.level1;
      case 3: return content.level3 || content.level2 || content.level1;
      case 4: return content.level4 || content.level3 || content.level2 || content.level1;
      case 5: return content.level5 || content.level4 || content.level3 || content.level2 || content.level1;
      default: return content.level1;
    }
  }

  /**
   * Progress to the next disclosure level
   */
  getNextLevel(currentLevel: DisclosureLevel): DisclosureLevel | undefined {
    if (currentLevel < 5) {
      return (currentLevel + 1) as DisclosureLevel;
    }
    return undefined;
  }

  /**
   * Get label for next disclosure level
   */
  getNextLevelLabel(level: DisclosureLevel, lang: LanguageCode): { label: string; labelHi: string; labelGu: string } | undefined {
    const labels: Record<DisclosureLevel, { label: string; labelHi: string; labelGu: string }> = {
      1: { label: 'Why?', labelHi: 'क्यों?', labelGu: 'શું છે?' },
      2: { label: 'Requirements', labelHi: 'आवश्यकताएं', labelGu: 'આવશ્યકતાઓ' },
      3: { label: 'View Sources', labelHi: 'स्रोत देखें', labelGu: 'સ્રોતો જુઓ' },
      4: { label: 'Technical Details', labelHi: 'तकनीकी विवरण', labelGu: 'તાંત્રિક વિગતો' },
      5: { label: '', labelHi: '', labelGu: '' },
    };
    
    const next = this.getNextLevel(level);
    return next ? labels[next] : undefined;
  }

  /**
   * Disclose eligibility information at appropriate level
   */
  discloseEligibility(eligibility: EligibilityResult, level: DisclosureLevel, lang: LanguageCode): ProgressiveDisclosureResult {
    const hasMoreLevels = level < 4;
    const nextLevel = this.getNextLevel(level);
    const nextLabel = this.getNextLevelLabel(level, lang);

    let content = '';

    switch (level) {
      case 1:
        content = this.getLevel1Eligibility(eligibility, lang);
        break;
      case 2:
        content = this.getLevel2Eligibility(eligibility, lang);
        break;
      case 3:
        content = this.getLevel3Eligibility(eligibility, lang);
        break;
      case 4:
      case 5:
        content = this.getLevel4Eligibility(eligibility, lang);
        break;
    }

    return {
      currentLevel: level,
      content,
      hasMoreLevels,
      nextLevel,
      nextLevelLabel: nextLabel?.label,
      nextLevelLabelHi: nextLabel?.labelHi,
      nextLevelLabelGu: nextLabel?.labelGu,
    };
  }

  /**
   * Level 1: Simple eligibility status
   */
  private getLevel1Eligibility(eligibility: EligibilityResult, lang: LanguageCode): string {
    const statusMessages: Partial<Record<LanguageCode, Record<string, string>>> = {
      en: {
        'eligible': 'You are eligible!',
        'likely_eligible': 'You are likely eligible.',
        'not_eligible': 'You may not be eligible for this scheme.',
        'incomplete': 'Your eligibility is incomplete. More information needed.',
        'unknown': 'Eligibility cannot be determined yet.',
      },
      hi: {
        'eligible': 'आप पात्र हैं!',
        'likely_eligible': 'आप संभवतः पात्र हैं।',
        'not_eligible': 'आप इस योजना के लिए पात्र नहीं हो सकते।',
        'incomplete': 'आपकी पात्रता अधूरी है। अधिक जानकारी चाहिए।',
        'unknown': 'पात्रता अभी तय नहीं की जा सकती।',
      },
      gu: {
        'eligible': 'તમે પાત્ર છો!',
        'likely_eligible': 'તમે સંભવતઃ પાત્ર છો.',
        'not_eligible': 'તમે આ યોજના માટે પાત્ર નથી.',
        'incomplete': 'તમારી પાત્રતા અધૂરી છે. વધુ માહિતી જરૂરી છે.',
        'unknown': 'પાત્રતા નક્કી કરી શકાતી નથી.',
      },
    };

    // Default to English for other languages
    const messages = statusMessages[lang] || statusMessages.en;
    return messages?.[eligibility.status] || messages?.['unknown'] || 'Status unknown';
  }

  /**
   * Level 2: Why am I (not) eligible?
   */
  private getLevel2Eligibility(eligibility: EligibilityResult, lang: LanguageCode): string {
    const matchedCount = eligibility.matchedCriteria.length;
    const failedCount = eligibility.failedCriteria.length;
    const totalCount = matchedCount + failedCount;

    const messages: Partial<Record<LanguageCode, string>> = {
      en: `You match ${matchedCount} of ${totalCount} requirements for this scheme.`,
      hi: `आप इस योजना की ${totalCount} में से ${matchedCount} आवश्यकताओं को पूरा करते हैं।`,
      gu: `તમે આ યોજના માટે ${totalCount} પૈકી ${matchedCount} આવશ્યકતાઓ પૂર્ણ કરો છો.`,
    };

    // Show specific matched/failed criteria
    let additionalInfo = '';

    if (eligibility.matchedCriteria.length > 0) {
      const reasons = eligibility.matchedCriteria
        .slice(0, 2)
        .map(c => c.description || c.field)
        .join(', ');
      
      const matchedMessages: Partial<Record<LanguageCode, string>> = {
        en: `\n✓ You satisfy: ${reasons}`,
        hi: `\n✓ आप पूरा करते हैं: ${reasons}`,
        gu: `\n✓ તમે પૂર્ણ કરો છો: ${reasons}`,
      };
      additionalInfo += matchedMessages[lang] || matchedMessages.en || '';
    }

    if (eligibility.failedCriteria.length > 0) {
      const reasons = eligibility.failedCriteria
        .slice(0, 2)
        .map(c => c.description || c.field)
        .join(', ');
      
      const failedMessages: Partial<Record<LanguageCode, string>> = {
        en: `\n✗ Missing: ${reasons}`,
        hi: `\n✗ अधूरा: ${reasons}`,
        gu: `\n✗ અધૂરું: ${reasons}`,
      };
      additionalInfo += failedMessages[lang] || failedMessages.en || '';
    }

    return (messages[lang] || messages.en || '') + additionalInfo;
  }

  /**
   * Level 3: What is still needed?
   */
  private getLevel3Eligibility(eligibility: EligibilityResult, lang: LanguageCode): string {
    const missingDocs = eligibility.missingDocuments.filter(d => d.document.mandatory);
    const missingInfo = eligibility.missingInformation.filter(i => i.priority === 'high');

    if (missingDocs.length === 0 && missingInfo.length === 0) {
      const messages: Partial<Record<LanguageCode, string>> = {
        en: 'All required information is available.',
        hi: 'सभी आवश्यक जानकारी उपलब्ध है।',
        gu: 'બધી જરૂરી માહિતી ઉપલબ્ધ છે.',
      };
      return messages[lang] || messages.en || 'All required information is available.';
    }

    let content = '';

    if (missingDocs.length > 0) {
      const docLabels = missingDocs.slice(0, 3).map(d => d.document.label).join(', ');
      const docMessages: Partial<Record<LanguageCode, string>> = {
        en: `\nDocuments needed: ${docLabels}`,
        hi: `\nज़रूरी दस्तावेज़: ${docLabels}`,
        gu: `\nજરૂરી દસ્તાવેજો: ${docLabels}`,
      };
      content += docMessages[lang] || docMessages.en || '';
    }

    if (missingInfo.length > 0) {
      const infoLabels = missingInfo.slice(0, 2).map(i => i.description).join(', ');
      const infoMessages: Partial<Record<LanguageCode, string>> = {
        en: `\nInformation needed: ${infoLabels}`,
        hi: `\nजानकारी चाहिए: ${infoLabels}`,
        gu: `\nમાહિતી જરૂરી: ${infoLabels}`,
      };
      content += infoMessages[lang] || infoMessages.en || '';
    }

    return content.trim();
  }

  /**
   * Level 4/5: Sources and technical details
   */
  private getLevel4Eligibility(eligibility: EligibilityResult, lang: LanguageCode): string {
    const trustLabels: Record<string, Partial<Record<LanguageCode, string>>> = {
      official: {
        en: 'Official Government Source',
        hi: 'सरकारी स्रोत',
        gu: 'સરકારી સ્રોત',
      },
      verified: {
        en: 'Verified Source',
        hi: 'सत्यापित स्रोत',
        gu: 'ચકાસાયેલ સ્રોત',
      },
      community: {
        en: 'Community Source',
        hi: 'समुदाय स्रोत',
        gu: 'સમુદાય સ્રોત',
      },
      demo: {
        en: 'Demo Data',
        hi: 'डेमो डेटा',
        gu: 'ડેમો ડેટા',
      },
    };

    const freshnessMessages: Partial<Record<LanguageCode, Record<string, string>>> = {
      en: {
        'verified': 'Information verified recently',
        'pending': 'Verification pending',
        'stale': 'Information may be outdated',
        'invalid': 'Information expired',
        'demo': 'Demo information only',
      },
      hi: {
        'verified': 'जानकारी हाल ही में सत्यापित',
        'pending': 'सत्यापन लंबित',
        'stale': 'जानकारी पुरानी हो सकती है',
        'invalid': 'जानकारी समाप्त',
        'demo': 'केवल डेमो जानकारी',
      },
      gu: {
        'verified': 'માહિતી તાજેતરમાં ચકાસાઈ',
        'pending': 'ચકાસણી બાકી',
        'stale': 'માહિતી જૂની હોઈ શકે છે',
        'invalid': 'માહિતી સમાપ્ત',
        'demo': 'માત્ર ડેમો માહિતી',
      },
    };

    const trust = eligibility.sourceTrust || 'demo';
    const freshness = eligibility.freshnessStatus || 'demo';

    const trustObj = trustLabels[trust] || {};
    const trustLabel = trustObj[lang] || trustObj.en || trust;
    const freshnessObj = freshnessMessages[lang] || freshnessMessages.en || {};
    const freshnessLabel = freshnessObj[freshness] || freshness;

    const evaluatedDate = new Date(eligibility.evaluatedAt).toLocaleDateString(lang === 'gu' ? 'gu-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN');

    const messages: Partial<Record<LanguageCode, string>> = {
      en: `Source: ${trustLabel}\nFreshness: ${freshnessLabel}\nEvaluated: ${evaluatedDate}`,
      hi: `स्रोत: ${trustLabel}\nताज़गी: ${freshnessLabel}\nमूल्यांकन: ${evaluatedDate}`,
      gu: `સ્રોત: ${trustLabel}\nતાજગી: ${freshnessLabel}\nમૂલ્યાંકન: ${evaluatedDate}`,
    };

    return messages[lang] || messages.en || messages.en || '';
  }

  /**
   * Disclose scheme information at appropriate level
   */
  discloseScheme(scheme: RankedScheme, level: DisclosureLevel, lang: LanguageCode): ProgressiveDisclosureResult {
    const hasMoreLevels = level < 3;
    const nextLevel = this.getNextLevel(level);
    const nextLabel = this.getNextLevelLabel(level, lang);

    let content = '';

    switch (level) {
      case 1:
        content = this.getLevel1Scheme(scheme, lang);
        break;
      case 2:
        content = this.getLevel2Scheme(scheme, lang);
        break;
      case 3:
      case 4:
      case 5:
        content = this.getLevel3Scheme(scheme, lang);
        break;
    }

    return {
      currentLevel: level,
      content,
      hasMoreLevels,
      nextLevel,
      nextLevelLabel: nextLabel?.label,
      nextLevelLabelHi: nextLabel?.labelHi,
      nextLevelLabelGu: nextLabel?.labelGu,
    };
  }

  /**
   * Level 1: Simple scheme summary
   */
  private getLevel1Scheme(scheme: RankedScheme, lang: LanguageCode): string {
    const messages: Partial<Record<LanguageCode, string>> = {
      en: scheme.name,
      hi: scheme.name,
      gu: scheme.name,
    };
    return messages[lang] || messages.en || scheme.name;
  }

  /**
   * Level 2: What it helps with
   */
  private getLevel2Scheme(scheme: RankedScheme, lang: LanguageCode): string {
    const messages: Partial<Record<LanguageCode, string>> = {
      en: `${scheme.name}\n${scheme.missingSummary}`,
      hi: `${scheme.name}\n${scheme.missingSummary}`,
      gu: `${scheme.name}\n${scheme.missingSummary}`,
    };
    return messages[lang] || messages.en || `${scheme.name}\n${scheme.missingSummary}`;
  }

  /**
   * Level 3: Full details
   */
  private getLevel3Scheme(scheme: RankedScheme, lang: LanguageCode): string {
    const matchedText = `${scheme.matchedCount} of ${scheme.totalCriteria} requirements matched`;
    let content = `${scheme.name}\n\n${scheme.missingSummary}\n\n${matchedText}`;

    if (scheme.eligibilityResult) {
      content += `\n\nMissing: ${scheme.eligibilityResult.missingDocuments.map(d => d.document.label).join(', ')}`;
    }

    return content;
  }

  /**
   * Get eligibility summary for display
   */
  getEligibilitySummary(eligibility: EligibilityResult, lang: LanguageCode): EligibilityDisclosure {
    const summaryMessages: Partial<Record<LanguageCode, Record<string, string>>> = {
      en: {
        'eligible': 'You are eligible!',
        'likely_eligible': 'You are likely eligible.',
        'not_eligible': 'You may not be eligible.',
        'incomplete': 'More information needed.',
        'unknown': 'Cannot determine yet.',
      },
      hi: {
        'eligible': 'आप पात्र हैं!',
        'likely_eligible': 'आप संभवतः पात्र हैं।',
        'not_eligible': 'आप पात्र नहीं हो सकते।',
        'incomplete': 'अधिक जानकारी चाहिए।',
        'unknown': 'अभी तय नहीं।',
      },
      gu: {
        'eligible': 'તમે પાત્ર છો!',
        'likely_eligible': 'તમે સંભવતઃ પાત્ર છો.',
        'not_eligible': 'તમે પાત્ર નથી.',
        'incomplete': 'વધુ માહિતી જરૂરી.',
        'unknown': 'નક્કી કરી શકાતી નથી.',
      },
    };

    const matched = eligibility.matchedCriteria.map(c => c.description || c.field);
    const missing = eligibility.failedCriteria.map(c => c.description || c.field);
    const nextDoc = eligibility.missingDocuments.find(d => d.document.mandatory);

    const docLabels: Record<string, { en: string; hi: string; gu: string }> = {
      'income_certificate': { en: 'Income Certificate', hi: 'आय प्रमाण पत्र', gu: 'આવક પ્રમાણપત્ર' },
      'caste_certificate': { en: 'Caste Certificate', hi: 'जाति प्रमाण पत्र', gu: 'જાતિ પ્રમાણપત્ર' },
    };

    const nextDocLabel = nextDoc ? (docLabels[nextDoc.document.type] || { en: nextDoc.document.label, hi: nextDoc.document.label, gu: nextDoc.document.label }) : undefined;

    const messages = summaryMessages[lang] || summaryMessages.en || {};
    const statusMsg = messages[eligibility.status] || messages['unknown'] || 'Status unknown';

    return {
      summary: statusMsg,
      summaryHi: statusMsg,
      summaryGu: statusMsg,
      requirements: {
        matched,
        missing,
        total: matched.length + missing.length,
      },
      nextDocument: nextDocLabel?.en,
      nextDocumentHi: nextDocLabel?.hi,
      nextDocumentGu: nextDocLabel?.gu,
      sources: [], // Sources would come from the actual data
      technicalScore: eligibility.score,
    };
  }

  /**
   * Get a simplified label for jargon replacement
   */
  getSimplifiedLabel(term: string, lang: LanguageCode): string {
    const simplifications: Record<string, Partial<Record<LanguageCode, string>>> = {
      'eligibility criteria': {
        en: 'Who can get this?',
        hi: 'कौन पा सकता है?',
        gu: 'કોણ મેળવી શકે?',
      },
      'required documents': {
        en: 'What papers you need',
        hi: 'कौन से कागज चाहिए',
        gu: 'કયા કાગળો જોઈએ',
      },
      're-evaluate eligibility': {
        en: 'Check again',
        hi: 'फिर से जांचें',
        gu: 'ફરી તપાસો',
      },
      'application form': {
        en: 'Application',
        hi: 'आवेदन',
        gu: 'અરજી',
      },
      'income certificate': {
        en: 'Income proof',
        hi: 'आय का सबूत',
        gu: 'આવકનો પુરાવો',
      },
      'caste certificate': {
        en: 'Category proof',
        hi: 'जाति का सबूत',
        gu: 'શ્રેણીનો પુરાવો',
      },
      'domicile certificate': {
        en: 'Residence proof',
        hi: 'निवास का सबूत',
        gu: 'નિવાસનો પુરાવો',
      },
      'deadline': {
        en: 'Last date',
        hi: 'अंतिम तारीख',
        gu: 'છેલ્લી તારીખ',
      },
      'annual income': {
        en: 'Yearly income',
        hi: 'सालाना आय',
        gu: 'વાર્ષિક આવક',
      },
    };

    const simplified = simplifications[term.toLowerCase()];
    return simplified?.[lang] || simplified?.en || term;
  }
}

// Singleton instance
export const progressiveDisclosureService = new ProgressiveDisclosureService();

export default progressiveDisclosureService;
