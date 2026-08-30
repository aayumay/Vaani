/**
 * Next Best Action Service - Phase 16
 * 
 * Centralized recommendation layer that determines the most useful next action
 * from structured application state. Deterministic - never lets AI decide eligibility.
 */

import type { 
  LanguageCode, 
  EligibilityStatus, 
  RankedScheme,
  MissingDocument,
  MissingInformation 
} from '../../types';
import type { ApplicationDraft } from '../../features/applications';

// Action types
export type NextBestActionType = 
  | 'ASK_FOR_INFORMATION'
  | 'UPLOAD_DOCUMENT'
  | 'REVIEW_DOCUMENT'
  | 'RESOLVE_CONFLICT'
  | 'COMPLETE_PROFILE'
  | 'VIEW_ELIGIBILITY'
  | 'PREPARE_APPLICATION'
  | 'REVIEW_APPLICATION'
  | 'REFRESH_STALE_INFORMATION'
  | 'WAIT_FOR_VERIFICATION'
  | 'NO_ACTION';

export interface NextBestAction {
  action: NextBestActionType;
  reason: string;
  reasonHi?: string;
  reasonGu?: string;
  priority: 'high' | 'medium' | 'low';
  relatedScheme?: {
    id: string;
    name: string;
  };
  requiredInformation?: {
    field: string;
    description: string;
  };
  requiredDocument?: {
    type: string;
    label: string;
    labelHi?: string;
    labelGu?: string;
  };
  userFacingExplanation: string;
  userFacingExplanationHi?: string;
  userFacingExplanationGu?: string;
  navigationTarget: string;
  estimatedTime?: string; // e.g., "2 minutes", "Same day"
}

// User context state
export interface UserState {
  hasDocuments: string[];
  missingDocuments: MissingDocument[];
  missingInformation: MissingInformation[];
  hasProfile: boolean;
  location?: string;
  occupation?: string;
  incomeKnown?: boolean;
}

// Application state
export interface ApplicationState {
  hasDraft: boolean;
  draftId?: string;
  draftStatus?: string;
  missingFields: number;
  missingDocuments: number;
  canSubmit: boolean;
}

// Recommendations based on current state
export interface RecommendationContext {
  userState: UserState;
  schemes: RankedScheme[];
  currentScheme?: RankedScheme;
  applicationState?: ApplicationState;
  pendingDocumentId?: string;
  hasStaleInformation?: boolean;
  language: LanguageCode;
}

class NextBestActionService {
  /**
   * Get the recommended next action based on current state
   * Deterministic - same state always produces same recommendation
   */
  getNextAction(context: RecommendationContext): NextBestAction {
    const { userState, schemes, currentScheme, applicationState, pendingDocumentId, hasStaleInformation } = context;

    // 1. Check if there's a document pending review
    if (pendingDocumentId) {
      return this.recommendReviewDocument(pendingDocumentId);
    }

    // 2. Check for conflicting information
    if (userState.missingInformation.some(i => i.priority === 'high')) {
      return this.recommendAskForInformation(userState.missingInformation, currentScheme);
    }

    // 3. Check for missing documents
    if (userState.missingDocuments.length > 0) {
      return this.recommendUploadDocument(userState.missingDocuments, currentScheme);
    }

    // 4. Check for incomplete profile
    if (!userState.hasProfile) {
      return this.recommendCompleteProfile();
    }

    // 5. Check stale information
    if (hasStaleInformation) {
      return this.recommendRefreshStale();
    }

    // 6. Check application readiness
    if (applicationState?.hasDraft && !applicationState.canSubmit) {
      return this.recommendReviewApplication(applicationState);
    }

    // 7. Check if we can prepare an application
    if (schemes.length > 0) {
      const eligibleScheme = schemes.find(s => 
        s.status === 'eligible' || s.status === 'likely_eligible'
      );
      
      if (eligibleScheme) {
        return this.recommendPrepareApplication(eligibleScheme);
      }

      // Show eligibility for incomplete schemes
      if (currentScheme) {
        return this.recommendViewEligibility(currentScheme);
      }
    }

    // 8. Default: no action needed
    return this.noAction();
  }

  /**
   * Recommend uploading a document
   */
  private recommendUploadDocument(
    missingDocs: MissingDocument[],
    scheme?: RankedScheme
  ): NextBestAction {
    const highestPriority = missingDocs.find(d => d.document.mandatory) || missingDocs[0];
    
    if (!highestPriority) {
      return this.noAction();
    }

    const docLabels: Record<string, { en: string; hi: string; gu: string }> = {
      'income_certificate': { en: 'Income Certificate', hi: 'आय प्रमाण पत्र', gu: 'આવક પ્રમાણપત્ર' },
      'caste_certificate': { en: 'Caste Certificate', hi: 'जाति प्रमाण पत्र', gu: 'જાતિ પ્રમાણપત્ર' },
      'domicile_certificate': { en: 'Domicile Certificate', hi: 'निवास प्रमाण पत्र', gu: 'નિવાસ પ્રમાણપત્ર' },
      'aadhar_card': { en: 'Aadhar Card', hi: 'आधार कार्ड', gu: 'આધાર કાર્ડ' },
      'bank_passbook': { en: 'Bank Passbook', hi: 'बैंक पासबुक', gu: 'બેંક પાસબુક' },
      'education_marksheet': { en: 'Education Marksheet', hi: 'शैक्षिक प्रमाण पत्र', gu: 'શૈક્ષણિક માર્કશીટ' },
      'photograph': { en: 'Passport Photo', hi: 'पासपोर्ट फोटो', gu: 'પાસપોર્ટ ફોટો' },
    };

    const isMandatory = highestPriority.document.mandatory;
    const labels = docLabels[highestPriority.document.type] || {
      en: highestPriority.document.label,
      hi: highestPriority.document.label,
      gu: highestPriority.document.label,
    };

    return {
      action: 'UPLOAD_DOCUMENT',
      reason: isMandatory 
        ? 'This document is required for eligibility' 
        : 'This document improves your application',
      reasonHi: isMandatory 
        ? 'यह दस्तावेज़ पात्रता के लिए आवश्यक है' 
        : 'यह दस्तावेज़ आपके आवेदन को बेहतर बनाता है',
      reasonGu: isMandatory 
        ? 'આ દસ્તાવેજ પાત્રતા માટે જરૂરી છે' 
        : 'આ દસ્તાવેજ તમારી અરજીને સુધારે છે',
      priority: isMandatory ? 'high' : 'medium',
      relatedScheme: scheme ? { id: scheme.id, name: scheme.name } : undefined,
      requiredDocument: {
        type: highestPriority.document.type,
        label: labels.en,
        labelHi: labels.hi,
        labelGu: labels.gu,
      },
      userFacingExplanation: `Upload your ${labels.en} to continue with your application`,
      userFacingExplanationHi: `अपना ${labels.hi} अपलोड करें`,
      userFacingExplanationGu: `તમારું ${labels.gu} અપલોડ કરો`,
      navigationTarget: '/documents',
      estimatedTime: '5 minutes',
    };
  }

  /**
   * Recommend reviewing a pending document
   */
  private recommendReviewDocument(documentId: string): NextBestAction {
    return {
      action: 'REVIEW_DOCUMENT',
      reason: 'Document processing complete - review extracted information',
      reasonHi: 'दस्तावेज़ प्रसंस्करण पूर्ण - निकाली गई जानकारी की समीक्षा करें',
      reasonGu: 'દસ્તાવેજ પ્રક્રિયા પૂર્ણ - કાઢવામાં આવેલી માહિતીની સમીક્ષા કરો',
      priority: 'high',
      userFacingExplanation: 'Your document is ready for review. Please confirm the extracted information.',
      userFacingExplanationHi: 'आपका दस्तावेज़ समीक्षा के लिए तैयार है। कृपया निकाली गई जानकारी की पुष्टि करें।',
      userFacingExplanationGu: 'તમારો દસ્તાવેજ સમીક્ષા માટે તૈયાર છે. કૃપા કરીને કાઢવામાં આવેલી માહિતીની પુષ્ટિ કરો.',
      navigationTarget: `/documents/${documentId}`,
      estimatedTime: '1 minute',
    };
  }

  /**
   * Recommend asking for missing information
   */
  private recommendAskForInformation(
    missingInfo: MissingInformation[],
    scheme?: RankedScheme
  ): NextBestAction {
    const highPriority = missingInfo.find(i => i.priority === 'high') || missingInfo[0];
    
    if (!highPriority) {
      return this.noAction();
    }

    const infoLabels: Record<string, { en: string; hi: string; gu: string }> = {
      'annual_income': { en: 'Annual Family Income', hi: 'वार्षिक पारिवारिक आय', gu: 'વાર્ષિક કુટુંબની આવક' },
      'caste': { en: 'Caste Category', hi: 'जाति श्रेणी', gu: 'જાતિ શ્રેણી' },
      'disability': { en: 'Disability Status', hi: 'विकलांगता स्थिति', gu: 'અપંગતા સ્થિતિ' },
      'bank_account': { en: 'Bank Account Details', hi: 'बैंक खाता विवरण', gu: 'બેંક ખાતા વિગતો' },
      'phone_number': { en: 'Phone Number', hi: 'फोन नंबर', gu: 'ફોન નંબર' },
    };

    const labels = infoLabels[highPriority.field] || {
      en: highPriority.description,
      hi: highPriority.description,
      gu: highPriority.description,
    };

    return {
      action: 'ASK_FOR_INFORMATION',
      reason: 'This information is needed to check eligibility',
      reasonHi: 'पात्रता जांचने के लिए यह जानकारी आवश्यक है',
      reasonGu: 'પાત્રતા તપાસવા માટે આ માહિતી જરૂરી છે',
      priority: highPriority.priority,
      relatedScheme: scheme ? { id: scheme.id, name: scheme.name } : undefined,
      requiredInformation: {
        field: highPriority.field,
        description: highPriority.description,
      },
      userFacingExplanation: `Please provide your ${labels.en}`,
      userFacingExplanationHi: `कृपया अपनी ${labels.hi} प्रदान करें`,
      userFacingExplanationGu: `કૃપા કરીને તમારી ${labels.gu} આપો`,
      navigationTarget: '/chat',
      estimatedTime: '1 minute',
    };
  }

  /**
   * Recommend completing user profile
   */
  private recommendCompleteProfile(): NextBestAction {
    return {
      action: 'COMPLETE_PROFILE',
      reason: 'Complete your profile to get personalized scheme recommendations',
      reasonHi: 'व्यक्तिगत योजना सिफारिशें पाने के लिए अपनी प्रोफ़ाइल पूरी करें',
      reasonGu: 'વ્યક્તિગત યોજના ભલામણો મેળવવા માટે તમારી પ્રોફાઇલ પૂર્ણ કરો',
      priority: 'high',
      userFacingExplanation: 'Complete your profile to discover schemes you may be eligible for',
      userFacingExplanationHi: 'उन योजनाओं की खोज करने के लिए अपनी प्रोफ़ाइल पूरी करें जिनके लिए आप पात्र हो सकते हैं',
      userFacingExplanationGu: 'તમે જે યોજનાઓ માટે પાત્ર હોય તેના માટે તમારી પ્રોફાઇલ પૂર્ણ કરો',
      navigationTarget: '/profile',
      estimatedTime: '5 minutes',
    };
  }

  /**
   * Recommend viewing eligibility details
   */
  private recommendViewEligibility(scheme: RankedScheme): NextBestAction {
    return {
      action: 'VIEW_ELIGIBILITY',
      reason: 'View your eligibility status and requirements for this scheme',
      reasonHi: 'इस योजना के लिए अपनी पात्रता स्थिति और आवश्यकताएं देखें',
      reasonGu: 'આ યોજના માટે તમારી પાત્રતા સ્થિતિ અને આવશ્યકતાઓ જુઓ',
      priority: 'medium',
      relatedScheme: { id: scheme.id, name: scheme.name },
      userFacingExplanation: `Check your eligibility for ${scheme.name}`,
      userFacingExplanationHi: `${scheme.name} के लिए अपनी पात्रता जांचें`,
      userFacingExplanationGu: `${scheme.name} માટે તમારી પાત્રતા તપાસો`,
      navigationTarget: `/eligibility/${scheme.id}`,
      estimatedTime: '1 minute',
    };
  }

  /**
   * Recommend preparing an application
   */
  private recommendPrepareApplication(scheme: RankedScheme): NextBestAction {
    return {
      action: 'PREPARE_APPLICATION',
      reason: 'You may be eligible - start preparing your application',
      reasonHi: 'आप पात्र हो सकते हैं - अपना आवेदन तैयार करना शुरू करें',
      reasonGu: 'તમે પાત્ર હોઈ શકો છો - તમારી અરજી તૈયાર કરવાનું શરૂ કરો',
      priority: 'high',
      relatedScheme: { id: scheme.id, name: scheme.name },
      userFacingExplanation: `You're likely eligible for ${scheme.name}. Start your application now.`,
      userFacingExplanationHi: `आप ${scheme.name} के लिए पात्र हो सकते हैं। अपना आवेदन अभी शुरू करें।`,
      userFacingExplanationGu: `તમે ${scheme.name} માટે પાત્ર હોઈ શકો છો. તમારી અરજી હવે શરૂ કરો.`,
      navigationTarget: '/actions',
      estimatedTime: '15 minutes',
    };
  }

  /**
   * Recommend reviewing an application draft
   */
  private recommendReviewApplication(state: ApplicationState): NextBestAction {
    return {
      action: 'REVIEW_APPLICATION',
      reason: `${state.missingFields} fields and ${state.missingDocuments} documents still needed`,
      reasonHi: `${state.missingFields} फ़ील्ड और ${state.missingDocuments} दस्तावेज़ अभी भी आवश्यक हैं`,
      reasonGu: `${state.missingFields} ક્ષેત્રો અને ${state.missingDocuments} દસ્તાવેજો હજુ પણ જરૂરી છે`,
      priority: state.missingDocuments > 0 ? 'high' : 'medium',
      userFacingExplanation: state.missingDocuments > 0
        ? 'Upload remaining documents to complete your application'
        : 'Fill in remaining details to complete your application',
      userFacingExplanationHi: state.missingDocuments > 0
        ? 'अपना आवेदन पूरा करने के लिए शेष दस्तावेज़ अपलोड करें'
        : 'अपना आवेदन पूरा करने के लिए शेष विवरण भरें',
      userFacingExplanationGu: state.missingDocuments > 0
        ? 'તમારી અરજી પૂર્ણ કરવા માટે બાકીના દસ્તાવેજો અપલોડ કરો'
        : 'તમારી અરજી પૂર્ણ કરવા માટે બાકીના વિગતો ભરો',
      navigationTarget: state.draftId ? `/apply/${state.draftId}` : '/actions',
      estimatedTime: '10 minutes',
    };
  }

  /**
   * Recommend refreshing stale information
   */
  private recommendRefreshStale(): NextBestAction {
    return {
      action: 'REFRESH_STALE_INFORMATION',
      reason: 'Some scheme information may be outdated - refreshing ensures accurate eligibility',
      reasonHi: 'कुछ योजना जानकारी पुरानी हो सकती है - ताज़ा करने से सटीक पात्रता सुनिश्चित होती है',
      reasonGu: 'કેટલીક યોજના માહિતી જૂની હોઈ શકે છે - તાજું કરવાથી ચોક્કસ પાત્રતા ખાતરી થાય છે',
      priority: 'low',
      userFacingExplanation: 'Refresh scheme information to get the latest eligibility details',
      userFacingExplanationHi: 'नवीनतम पात्रता विवरण प्राप्त करने के लिए योजना जानकारी ताज़ा करें',
      userFacingExplanationGu: 'નવીનતમ પાત્રતા વિગતો મેળવવા માટે યોજના માહિતી તાજી કરો',
      navigationTarget: '/discover',
      estimatedTime: '30 seconds',
    };
  }

  /**
   * No action recommended
   */
  private noAction(): NextBestAction {
    return {
      action: 'NO_ACTION',
      reason: 'All information is complete and up-to-date',
      reasonHi: 'सभी जानकारी पूर्ण और अद्यतन है',
      reasonGu: 'બધી માહિતી પૂર્ણ અને અદ્યતન છે',
      priority: 'low',
      userFacingExplanation: 'Everything looks good! You\'re all set.',
      userFacingExplanationHi: 'सब ठीक दिख रहा है! आप तैयार हैं।',
      userFacingExplanationGu: 'બધું સારું લાગે છે! તમે તૈયાર છો.',
      navigationTarget: '/',
    };
  }

  /**
   * Get localized label for an action
   */
  getLocalizedAction(action: NextBestActionType, lang: LanguageCode): string {
    const labels: Record<NextBestActionType, Partial<Record<LanguageCode, string>>> = {
      'ASK_FOR_INFORMATION': { 
        en: 'Provide Information', 
        hi: 'जानकारी दें', 
        gu: 'માહિતી આપો',
        mr: 'माहिती द्या', bn: 'তথ্য দিন', pa: 'ਜਾਣਕਾਰੀ ਦਿਓ', ta: 'தகவல் தரவும்', te: 'సమాచారం ఇవ్వండి',
        kn: 'ಮಾಹಿತಿ ನೀಡಿ', ml: 'വിവരം നൽകുക', or: 'ସୂଚନା ଦିଅନ୍ତୁ', as: 'তথ্য দিন', ur: 'معلومات دیں', bho: 'जानकारी दीं', mixed: 'जानकारी दें'
      },
      'UPLOAD_DOCUMENT': { 
        en: 'Upload Document', 
        hi: 'दस्तावेज़ अपलोड करें', 
        gu: 'દસ્તાવેજ અપલોડ કરો',
        mr: 'दस्तावेज अपलोड करा', bn: 'নথি আপলোড করুন', pa: 'ਡੌਕੂਮੈਂਟ ਅਪਲੋਡ ਕਰੋ', ta: 'ஆவணத்தை பதிவேற்றவும்', te: 'పత్రాన్ని అప్‌లోడ్ చేయండి',
        kn: 'ದಾಖಲೆಯನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ', ml: 'രേഖ അപ്‌ലോഡ് ചെയ്യുക', or: 'ଡକ୍ୟୁମେଣ୍ଟ ଅପଲୋଡ୍ କରନ୍ତୁ', as: 'ডকুমেন্ট আপলোড কৰক', ur: 'دستاویز اپلوڈ کریں', bho: 'दस्तावेज अपलोड करीं', mixed: 'दस्तावेज़ अपलोड करें'
      },
      'REVIEW_DOCUMENT': { 
        en: 'Review Document', 
        hi: 'दस्तावेज़ देखें', 
        gu: 'દસ્તાવેજ તપાસો',
        mr: 'दस्तावेज तपासा', bn: 'নথি পর্যালোচনা করুন', pa: 'ਡੌਕੂਮੈਂਟ ਦੀ ਸਮीਖਿਆ ਕਰੋ', ta: 'ஆவணத்தை மதிப்பாய்வு செய்யவும்', te: 'పత్రం గురించి వివరాలు చూడండి',
        kn: 'ದಾಖಲೆಯನ್ನು ಪರಿಶೀಲಿಸಿ', ml: 'രേഖ അവലോകനം ചെയ്യുക', or: 'ଡକ୍ୟୁମେଣ୍ଟ ସମୀକ୍ଷା କରନ୍ତୁ', as: 'ডকুমেন্ট পরীক্ষা কৰক', ur: 'دستاویز کا جائزہ لیں', bho: 'दस्तावेज देखीं', mixed: 'दस्तावेज़ देखें'
      },
      'RESOLVE_CONFLICT': { 
        en: 'Resolve Conflict', 
        hi: 'विरोधाभास सुलझाएं', 
        gu: 'વિરોધાભાસ ઉકેલો',
        mr: 'संघर्ष सोडवा', bn: 'দ্বন্দ্ব সমাধান করুন', pa: 'ਟਕਰਾਅ ਹੱਲ ਕਰੋ', ta: 'சச்சரவை தீಕ್ರಷಿಸ்க', te: 'విరોಧాభાસను పరಿಹರించు',
        kn: 'ಘರ್ಷಣೆಯನ್ನು ಪರಿಹರಿಸಿ', ml: 'സംഘട്ടനം പരിഹരിക്കുക', or: 'ଦ୍ୱନ୍ଦ ସମାଧାନ କରନ୍ତୁ', as: 'বিৰোধ নিৰ্ণয় কৰক', ur: 'تنازع حل کریں', bho: 'विरोधाभास सुलझावीं', mixed: 'विरोधाभास सुलझाएं'
      },
      'COMPLETE_PROFILE': { 
        en: 'Complete Profile', 
        hi: 'प्रोफ़ाइल पूरी करें', 
        gu: 'પ્રોફાઇલ પૂર્ણ કરો',
        mr: 'प्रोफाइल पूर्ण करा', bn: 'প্রোফাইল সম্পূর্ণ করুন', pa: 'ਪ੍ਰੋਫਾਈਲ ਪੂਰੀ ਕਰੋ', ta: 'சுயவிவரத்தை முடிக்கவும்', te: 'ప్రొఫైల్‌ను పూర్తి చేయండి',
        kn: 'ಪ್ರೊಫೈಲ್ ಪೂರ್ಣಗೊಳಿಸಿ', ml: 'പ്രൊഫൈൽ പൂർത്തിയാക്കുക', or: 'ପ୍ରୋଫାଇଲ ସମ୍ପୂର୍ଣ୍ଣ କରନ୍ତୁ', as: 'প্রোফাইল সম্পূর্ণ কৰক', ur: 'پروفائل مکمل کریں', bho: 'प्रोफाइल पूर्ण करीं', mixed: 'प्रोफ़ाइल पूरी करें'
      },
      'VIEW_ELIGIBILITY': { 
        en: 'View Eligibility', 
        hi: 'पात्रता देखें', 
        gu: 'પાત્રતા જુઓ',
        mr: 'पात्रता पाहा', bn: 'যোগ্যতা দেখুন', pa: 'ਪਾਤਰਤਾ ਵੇਖੋ', ta: 'தகுதி பார்க்கவும்', te: 'అర్హత చూడండి',
        kn: 'ಅರ್ಹತೆ ನೋಡಿ', ml: 'യോഗ്യത കാണുക', or: 'ଯୋଗ୍ୟତା ଦେଖନ୍ତୁ', as: 'যোগ্যতা চাওক', ur: 'اہلیت دیکھیں', bho: 'पात्रता देखीं', mixed: 'पात्रता देखें'
      },
      'PREPARE_APPLICATION': { 
        en: 'Prepare Application', 
        hi: 'आवेदन तैयार करें', 
        gu: 'અરજી તૈયાર કરો',
        mr: 'अर्ज तयार करा', bn: 'আবেদন প্রস্তুত করুন', pa: 'ਅਰਜ਼ੀ ਤਿਆਰ ਕਰੋ', ta: 'விண்ணப்பம் தயார் செய்யவும்', te: 'దరఖాస్తు తయారు చేయండి',
        kn: 'ಅರ್ಜಿ ಸಿದ್ಧಪಡಿಸಿ', ml: 'അപേക്ഷ തയ്യാറാക്കുക', or: 'ଆବେଦନ ପ୍ରସ୍ତୁତ କରନ୍ତୁ', as: 'আবেদন প্ৰস্তুত কৰক', ur: 'درخواست تیار کریں', bho: 'आवेदन तैयार करीं', mixed: 'आवेदन तैयार करें'
      },
      'REVIEW_APPLICATION': { 
        en: 'Review Application', 
        hi: 'आवेदन की समीक्षा करें', 
        gu: 'અરજીની સમીક્ષા કરો',
        mr: 'अर्जाची तपासणी करा', bn: 'আবেদন পর্যালোচনা করুন', pa: 'ਅਰਜ਼ੀ ਦੀ ਸਮੀਖਿਆ ਕਰੋ', ta: 'விண்ணப்பத்தை மதிப்பாய்வு செய்யவும்', te: 'దరఖాస్తు గురించి వివరాలు చూడండి',
        kn: 'ಅರ್ಜಿಯನ್ನು ಪರಿಶೀಲಿಸಿ', ml: 'അപേക്ഷ അവലോകനം ചെയ്യുക', or: 'ଆବେଦନ ସମୀକ୍ଷା କରନ୍ତୁ', as: 'আবেদন পরীক্ষা কৰক', ur: 'درخواست کا جائزہ لیں', bho: 'आवेदन समीक्षा करीं', mixed: 'आवेदन की समीक्षा करें'
      },
      'REFRESH_STALE_INFORMATION': { 
        en: 'Refresh Information', 
        hi: 'जानकारी ताज़ा करें', 
        gu: 'માહિતી તાજી કરો',
        mr: 'माहिती ताजी करा', bn: 'তথ্য রিফ্রেশ করুন', pa: 'ਜਾਣਕਾਰੀ ਤਾਜ਼ਾ ਕਰੋ', ta: 'தகவலை புதுப்பிக்கவும்', te: 'సమాచారం రిఫ్రెష్ చేయండి',
        kn: 'ಮಾಹಿತಿಯನ್ನು ರಿಫ್ರೆಶ್ ಮಾಡಿ', ml: 'വിവരം പുതുക്കുക', or: 'ସୂଚନା ତାଜା କରନ୍ତୁ', as: 'তথ্য নবীকৰণ কৰক', ur: 'معلومات تازہ کریں', bho: 'जानकारी ताजा करीं', mixed: 'जानकारी ताज़ा करें'
      },
      'WAIT_FOR_VERIFICATION': { 
        en: 'Wait for Verification', 
        hi: 'सत्यापन की प्रतीक्षा करें', 
        gu: 'ચકાસણીની રાહ જુઓ',
        mr: 'पडताळणीची वाट पाहा', bn: 'যাচাইয়ের জন্য অপেক্ষা করুন', pa: 'ਪੁਸ਼ਟੀ ਦੀ ਉਡੀਕ ਕਰੋ', ta: 'சரிபார்ப்புக்காக காத்திருங்கள்', te: 'ధృవీకరణ కోసం వేచి ఉండండి',
        kn: 'ಪರಿಶೀಲನೆಗಾಗಿ ನಿರೀಕ್ಷಿಸಿ', ml: 'പരിശോധനയ്ക്കായി കാത്തിരിക്കുക', or: 'ଯାଞ୍ଚ ପାଇଁ ଅପେକ୍ଷା କରନ୍ତୁ', as: 'পৰীক্ষাৰ বাবে অপেক্ষা কৰক', ur: 'تصدیق کا انتظار کریں', bho: 'सत्यापन लेली प्रतीक्षा करीं', mixed: 'सत्यापन की प्रतीक्षा करें'
      },
      'NO_ACTION': { 
        en: 'All Set!', 
        hi: 'सब तैयार है!', 
        gu: 'બધું તૈયાર છે!',
        mr: 'सगळं तयार आहे!', bn: 'সব প্রস্তুত!', pa: 'ਸਭ ਤਿਆਰ ਹੈ!', ta: 'எல்லாமே தயார்!', te: 'అన్నీ సిద్ధంగా ఉన్నాయి!',
        kn: 'ಎಲ್ಲಾ ಸಿದ್ಧ!', ml: 'എല്ലാം തയ്യാറാണ്!', or: 'ସମସ୍ତ ପ୍ରସ୍ତୁତ!', as: 'সকলো প্ৰস্তুত!', ur: 'سب کچھ تیار ہے!', bho: 'सब तैयार बा!', mixed: 'सब तैयार है!'
      },
    };

    return labels[action]?.[lang] || labels[action]?.['en'] || action;
  }

  /**
   * Get the action icon name
   */
  getActionIcon(action: NextBestActionType): string {
    const icons: Record<NextBestActionType, string> = {
      'ASK_FOR_INFORMATION': 'chatbubbles',
      'UPLOAD_DOCUMENT': 'document-attach',
      'REVIEW_DOCUMENT': 'eye',
      'RESOLVE_CONFLICT': 'warning',
      'COMPLETE_PROFILE': 'person',
      'VIEW_ELIGIBILITY': 'checkmark-circle',
      'PREPARE_APPLICATION': 'create',
      'REVIEW_APPLICATION': 'document-text',
      'REFRESH_STALE_INFORMATION': 'sync',
      'WAIT_FOR_VERIFICATION': 'time',
      'NO_ACTION': 'checkmark',
    };

    return icons[action] || 'information-circle';
  }

  /**
   * Get action color based on priority
   */
  getActionColor(priority: 'high' | 'medium' | 'low'): string {
    const colors = {
      high: '#E53935',    // Red
      medium: '#FB8C00',  // Orange
      low: '#43A047',     // Green
    };
    return colors[priority];
  }
}

// Singleton instance
export const nextBestActionService = new NextBestActionService();

export default nextBestActionService;
