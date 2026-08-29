/**
 * Application System Types — Phase 11
 * 
 * Application Draft statuses:
 * - draft: Application is being prepared
 * - incomplete: Missing required fields or documents
 * - ready_for_review: All requirements met, ready to review before submission
 * - ready_to_submit: All requirements met, user can submit
 * - submitted: Actually submitted (only with real provider)
 */

export type ApplicationStatus = 'draft' | 'incomplete' | 'ready_for_review' | 'ready_to_submit' | 'submitted';

// Phase 11: Enhanced field provenance
export type FieldSource = 
  | 'user'              // User directly entered
  | 'confirmed_document' // From confirmed document extraction
  | 'verified_document'  // From verified document
  | 'system'            // System-provided (e.g., timestamp)
  | 'conversation'      // From conversation context
  | 'unknown';          // Source unknown

export interface ApplicationField {
  fieldId: string;
  label: string;
  value: string | undefined;
  source: FieldSource;
  confidence: number;
  required: boolean;
  editable: boolean;
  /** Phase 11: Source attribution for UI */
  sourceDescription: string;
  /** Phase 11: Document ID if source is document */
  documentId?: string;
  /** Phase 11: When this field was last updated */
  lastUpdated?: string;
}

export interface ApplicationDocumentRequirement {
  documentType: string;
  label: string;
  status: 'verified' | 'present' | 'missing' | 'unverified';
  documentId?: string;
  /** Phase 11: When document was confirmed */
  confirmedAt?: string;
}

// Phase 11: Eligibility integration
export interface ApplicationEligibilitySummary {
  status: 'eligible' | 'likely_eligible' | 'incomplete' | 'not_eligible' | 'unknown';
  matchedCriteria: number;
  totalCriteria: number;
  missingRequirements: string[];
  evaluatedAt: string;
}

// Phase 11: What changed in eligibility
export interface EligibilityChange {
  type: 'newly_satisfied' | 'still_missing' | 'newly_missing' | 'status_changed';
  description: string;
  requirement?: string;
  before?: string;
  after?: string;
}

export interface ApplicationDraft {
  id: string;
  schemeId: string;
  schemeName: string;
  userId: string;
  status: ApplicationStatus;
  fields: ApplicationField[];
  missingFields: string[];
  requiredDocuments: ApplicationDocumentRequirement[];
  /** Phase 11: Eligibility summary linked to this application */
  eligibility?: ApplicationEligibilitySummary;
  /** Phase 11: History of eligibility changes */
  eligibilityChanges?: EligibilityChange[];
  createdAt: string;
  updatedAt: string;
  warnings: string[];
  /** Phase 11: Explicit submission warnings */
  submissionWarnings?: string[];
}

export function getStatusLabel(status: ApplicationStatus): string {
  const labels: Record<ApplicationStatus, string> = {
    draft: 'Draft',
    incomplete: 'Incomplete',
    ready_for_review: 'Ready for Review',
    ready_to_submit: 'Ready to Submit',
    submitted: 'Submitted',
  };
  return labels[status];
}

export function getStatusColor(status: ApplicationStatus): string {
  const colors: Record<ApplicationStatus, string> = {
    draft: '#6B7280',
    incomplete: '#F59E0B',
    ready_for_review: '#22C55E',
    ready_to_submit: '#10B981',
    submitted: '#3B82F6',
  };
  return colors[status];
}

// Phase 11: Get eligibility status label
export function getEligibilityStatusLabel(status: ApplicationEligibilitySummary['status']): string {
  const labels: Record<ApplicationEligibilitySummary['status'], string> = {
    eligible: 'Eligible',
    likely_eligible: 'Likely Eligible',
    incomplete: 'Incomplete Information',
    not_eligible: 'Not Eligible',
    unknown: 'Unknown',
  };
  return labels[status];
}

// Phase 11: Multilingual status labels
export type SupportedAppLanguage = 'en' | 'hi' | 'gu' | 'mr' | 'bn' | 'pa' | 'ta' | 'te' | 'kn' | 'ml' | 'or' | 'as' | 'ur' | 'bho';

export interface LocalizedAppStrings {
  draft: string;
  incomplete: string;
  ready_for_review: string;
  ready_to_submit: string;
  submitted: string;
  missingField: string;
  missingDocument: string;
  verified: string;
  present: string;
  unverified: string;
  eligible: string;
  likely_eligible: string;
  not_eligible: string;
  unknown: string;
  incomplete_info: string;
  sourceYourProfile: string;
  sourceConfirmedDoc: string;
  sourceVerifiedDoc: string;
  sourceNotProvided: string;
  addInformation: string;
  uploadDocument: string;
  reviewEligibility: string;
  prepareApplication: string;
  readyToSubmit: string;
  draftOnlyWarning: string;
  notSubmittedWarning: string;
  demoModeWarning: string;
}

export const APP_STRINGS: Record<SupportedAppLanguage, LocalizedAppStrings> = {
  en: {
    draft: 'Draft',
    incomplete: 'Incomplete',
    ready_for_review: 'Ready for Review',
    ready_to_submit: 'Ready to Submit',
    submitted: 'Submitted',
    missingField: 'Missing field',
    missingDocument: 'Missing document',
    verified: 'Verified',
    present: 'Present',
    unverified: 'Unverified',
    eligible: 'Eligible',
    likely_eligible: 'Likely Eligible',
    not_eligible: 'Not Eligible',
    unknown: 'Unknown',
    incomplete_info: 'Incomplete Information',
    sourceYourProfile: 'Your profile',
    sourceConfirmedDoc: 'Confirmed document',
    sourceVerifiedDoc: 'Verified document',
    sourceNotProvided: 'Not provided',
    addInformation: 'Add information',
    uploadDocument: 'Upload document',
    reviewEligibility: 'Review eligibility',
    prepareApplication: 'Prepare Application',
    readyToSubmit: 'Ready to Submit',
    draftOnlyWarning: 'Draft only — not submitted',
    notSubmittedWarning: 'This application has not been submitted to any government agency',
    demoModeWarning: 'Demo mode — no real submission',
  },
  hi: {
    draft: 'ड्राफ्ट',
    incomplete: 'अधूरा',
    ready_for_review: 'समीक्षा के लिए तैयार',
    ready_to_submit: 'जमा करने के लिए तैयार',
    submitted: 'जमा किया',
    missingField: 'गायब फ़ील्ड',
    missingDocument: 'गायब दस्तावेज़',
    verified: 'सत्यापित',
    present: 'मौजूद',
    unverified: 'असत्यापित',
    eligible: 'पात्र',
    likely_eligible: 'संभवतः पात्र',
    not_eligible: 'अपात्र',
    unknown: 'अज्ञात',
    incomplete_info: 'अधूरी जानकारी',
    sourceYourProfile: 'आपकी प्रोफ़ाइल',
    sourceConfirmedDoc: 'पुष्टि किया दस्तावेज़',
    sourceVerifiedDoc: 'सत्यापित दस्तावेज़',
    sourceNotProvided: 'नहीं दिया गया',
    addInformation: 'जानकारी जोड़ें',
    uploadDocument: 'दस्तावेज़ अपलोड करें',
    reviewEligibility: 'पात्रता की समीक्षा करें',
    prepareApplication: 'आवेदन तैयार करें',
    readyToSubmit: 'जमा करने के लिए तैयार',
    draftOnlyWarning: 'केवल ड्राफ्ट — जमा नहीं किया गया',
    notSubmittedWarning: 'यह आवेदन किसी सरकारी एजेंसी को जमा नहीं किया गया है',
    demoModeWarning: 'डेमो मोड — कोई असली जमा नहीं',
  },
  gu: {
    draft: 'ડ્રાફ્ટ',
    incomplete: 'અપૂર્ણ',
    ready_for_review: 'સમીક્ષા માટે તૈયાર',
    ready_to_submit: 'સબમિટ માટે તૈયાર',
    submitted: 'સબમિટ કર્યું',
    missingField: 'ગુમ ફીલ્ડ',
    missingDocument: 'ગુમ દસ્તાવેજ',
    verified: 'ચકાસાયેલ',
    present: 'હાજર',
    unverified: 'અચકાસાયેલ',
    eligible: 'પાત્ર',
    likely_eligible: 'સંભવતः પાત્ર',
    not_eligible: 'અપાત્ર',
    unknown: 'અજ્ઞાત',
    incomplete_info: 'અપૂર્ણ માહિતી',
    sourceYourProfile: 'તમારી પ્રોફાઇલ',
    sourceConfirmedDoc: 'પુષ્ટિ કરાયેલ દસ્તાવેજ',
    sourceVerifiedDoc: 'ચકાસાયેલ દસ્તાવેજ',
    sourceNotProvided: 'આપેલ નથી',
    addInformation: 'માહિતી ઉમેરો',
    uploadDocument: 'દસ્તાવેજ અપલોડ કરો',
    reviewEligibility: 'પાત્રતા ચકાસો',
    prepareApplication: 'અરજી તૈયાર કરો',
    readyToSubmit: 'સબમિટ માટે તૈયાર',
    draftOnlyWarning: 'ફક્ત ડ્રાફ્ટ — સબમિટ નથી',
    notSubmittedWarning: 'આ અરજી કોઈ સરકારી એજન્સીને સબમિટ કરવામાં આવી નથી',
    demoModeWarning: 'ડેમો મોડ — કોઈ અસલી સબમિટ નથી',
  },
  mr: { draft: 'ड्राफ्ट', incomplete: 'अपूर्ण', ready_for_review: 'पुनरावलोकनासाठी तयार', ready_to_submit: 'सादर करण्यासाठी तयार', submitted: 'सादर केले', missingField: 'गहाळ फील्ड', missingDocument: 'गहाळ दस्तऐवज', verified: 'सत्यापित', present: 'उपस्थित', unverified: 'असत्यापित', eligible: 'पात्र', likely_eligible: 'शक्यतो पात्र', not_eligible: 'अपात्र', unknown: 'अज्ञात', incomplete_info: 'अपूर्ण माहिती', sourceYourProfile: 'तुमची प्रोफाइल', sourceConfirmedDoc: 'पुष्टी केलेला दस्तऐवज', sourceVerifiedDoc: 'सत्यापित दस्तऐवज', sourceNotProvided: 'दिलेले नाही', addInformation: 'माहिती जोडा', uploadDocument: 'दस्तऐवज अपलोड करा', reviewEligibility: 'पात्रता तपासा', prepareApplication: 'अर्ज तयार करा', readyToSubmit: 'सादर करण्यासाठी तयार', draftOnlyWarning: 'फक्त ड्राफ्ट — सादर केलेला नाही', notSubmittedWarning: 'हा अर्ज कोणत्याही सरकारी संस्थेत सादर केलेला नाही', demoModeWarning: 'डेमो मोड — कोणतीही खरी सादरीकरण नाही' },
  bn: { draft: 'খসড়া', incomplete: 'অসম্পূর্ণ', ready_for_review: 'পর্যালোচনার জন্য প্রস্তুত', ready_to_submit: 'জমা দেওয়ার জন্য প্রস্তুত', submitted: 'জমা দেওয়া হয়েছে', missingField: 'অনুপস্থিত ফিল্ড', missingDocument: 'অনুপস্থিত নথি', verified: 'যাচাইকৃত', present: 'উপস্থিত', unverified: 'অযাচাইকৃত', eligible: 'যোগ্য', likely_eligible: 'সম্ভাব্য যোগ্য', not_eligible: 'অযোগ্য', unknown: 'অজানা', incomplete_info: 'অপূর্ণ তথ্য', sourceYourProfile: 'আপনার প্রোফাইল', sourceConfirmedDoc: 'নিশ্চিত নথি', sourceVerifiedDoc: 'যাচাইকৃত নথি', sourceNotProvided: 'প্রদান করা হয়নি', addInformation: 'তথ্য যোগ করুন', uploadDocument: 'নথি আপলোড করুন', reviewEligibility: 'যোগ্যতা পর্যালোচনা করুন', prepareApplication: 'আবেদন প্রস্তুত করুন', readyToSubmit: 'জমা দেওয়ার জন্য প্রস্তুত', draftOnlyWarning: 'শুধুমাত্র খসড়া — জমা দেওয়া হয়নি', notSubmittedWarning: 'এই আবেদন কোনো সরকারি সংস্থায় জমা দেওয়া হয়নি', demoModeWarning: 'ডেমো মোড — কোনো প্রকৃত জমা নেই' },
  pa: { draft: 'ਡ੍ਰਾਫਟ', incomplete: 'ਅਧੂਰਾ', ready_for_review: 'ਸਮੀਖਿਆ ਲਈ ਤਿਆਰ', ready_to_submit: 'ਜਮ੍ਹਾਂ ਕਰਨ ਲਈ ਤਿਆਰ', submitted: 'ਜਮ੍ਹਾਂ ਕੀਤਾ', missingField: 'ਗੁੰਮ ਖੇਤਰ', missingDocument: 'ਗੁੰਮ ਦਸਤਾਵੇਜ', verified: 'ਪ੍ਰਮਾਣਿਤ', present: 'ਮੌਜੂਦ', unverified: 'ਅਣਪ੍ਰਮਾਣਿਤ', eligible: 'ਯੋਗ', likely_eligible: 'ਸੰਭਾਵੀ ਯੋਗ', not_eligible: 'ਗੈਰ-ਯੋਗ', unknown: 'ਅਣਜਾਣ', incomplete_info: 'ਅਧੂਰੀ ਜਾਣਕਾਰੀ', sourceYourProfile: 'ਤੁਹਾਡੀ ਪ੍ਰੋਫਾਈਲ', sourceConfirmedDoc: 'ਪੁਸ਼ਟੀ ਕੀਤਾ ਦਸਤਾਵੇਜ', sourceVerifiedDoc: 'ਪ੍ਰਮਾਣਿਤ ਦਸਤਾਵੇਜ', sourceNotProvided: 'ਨਹੀਂ ਦਿੱਤਾ', addInformation: 'ਜਾਣਕਾਰੀ ਜੋੜੋ', uploadDocument: 'ਦਸਤਾਵੇਜ ਅੱਪਲੋਡ ਕਰੋ', reviewEligibility: 'ਯੋਗਤਾ ਦੀ ਸਮੀਖਿਆ ਕਰੋ', prepareApplication: 'ਅਰਜ਼ੀ ਤਿਆਰ ਕਰੋ', readyToSubmit: 'ਜਮ੍ਹਾਂ ਕਰਨ ਲਈ ਤਿਆਰ', draftOnlyWarning: 'ਸਿਰਫ਼ ਡ੍ਰਾਫਟ — ਜਮ੍ਹਾਂ ਨਹੀਂ ਕੀਤਾ', notSubmittedWarning: 'ਇਹ ਅਰਜ਼ੀ ਕਿਸੇਵੀ ਸਰਕਾਰੀ ਏਜੰਸੀ ਨੂੰ ਜਮ੍ਹਾਂ ਨਹੀਂ ਕੀਤੀ ਗਈ', demoModeWarning: 'ਡੇਮੋ ਮੋਡ — ਕੋਈ ਅਸਲੀ ਜਮ੍ਹਾਂ ਨਹੀਂ' },
  ta: { draft: 'வரைவு', incomplete: 'முழுமையற்ற', ready_for_review: 'மதிப்பீடு க்காக தயார்', ready_to_submit: 'சமர்ப்பிக்க தயார்', submitted: 'சமர்ப்பிக்கப்பட்டது', missingField: 'விடுபட்ட புலம்', missingDocument: 'விடுபட்ட ஆவணம்', verified: 'சரிபார்க்கப்பட்ட', present: 'இருக்கும்', unverified: 'சரிபார்க்கப்படாத', eligible: 'தகுதியான', likely_eligible: 'வாய்ப்புள்ள தகுதி', not_eligible: 'தகுதியற்ற', unknown: 'தெரியாத', incomplete_info: 'முழுமையற்ற தகவல்', sourceYourProfile: 'உங்கள் சுயவிவரம்', sourceConfirmedDoc: 'உறுதிசெய்யப்பட்ட ஆவணம்', sourceVerifiedDoc: 'சரிபார்க்கப்பட்ட ஆவணம்', sourceNotProvided: 'வழங்கப்படவில்லை', addInformation: 'தகவல் சேர்', uploadDocument: 'ஆவணத்தை பதிவேற்றவும்', reviewEligibility: 'தகுதியை மதிப்பீடு செய்யவும்', prepareApplication: 'விண்ணப்பத்தை தயார் செய்யவும்', readyToSubmit: 'சமர்ப்பிக்க தயார்', draftOnlyWarning: 'வரைவு மட்டும் — சமர்ப்பிக்கப்படவில்லை', notSubmittedWarning: 'இந்த விண்ணப்பம் எந்த அரசு அமைப்புக்கும் சமர்ப்பிக்கப்படவில்லை', demoModeWarning: 'டெமோ பயன்முறை — உண்மையான சமர்ப்பு இல்லை' },
  te: { draft: 'డ్రాఫ్ట్', incomplete: 'అపూర్ణ', ready_for_review: 'సమీక్ష కోసం సిద్ధం', ready_to_submit: 'సబ్మిట్ చేయడానికి సిద్ధం', submitted: 'సబ్మిట్ చేయబడింది', missingField: 'తప్పిపోయిన ఫీల్డ్', missingDocument: 'తప్పిపోయిన పత్రం', verified: 'ధృవీకరించబడింది', present: 'ఉన్న', unverified: 'ధృవీకరించబడని', eligible: 'అర్హత', likely_eligible: 'సంభావ్య అర్హత', not_eligible: 'అనర్హత', unknown: 'తెలియదు', incomplete_info: 'అపూర్ణ సమాచారం', sourceYourProfile: 'మీ ప్రొఫైల్', sourceConfirmedDoc: 'నిర్ధారించబడిన పత్రం', sourceVerifiedDoc: 'ధృవీకరించబడిన పత్రం', sourceNotProvided: 'అందించబడలేదు', addInformation: 'సమాచారం జోడించు', uploadDocument: 'పత్రం అప్లోడ్ చేయండి', reviewEligibility: 'అర్హత సమీక్షించు', prepareApplication: 'దరఖాస్తు తయారు చేయండి', readyToSubmit: 'సబ్మిట్ చేయడానికి సిద్ధం', draftOnlyWarning: 'డ్రాఫ్ట్ మాత్రమే — సబ్మిట్ చేయబడలేదు', notSubmittedWarning: 'ఈ దరఖాస్తు ఏ ప్రభుత్వ సంస్థకు సబ్మిట్ చేయబడలేదు', demoModeWarning: 'డెమో మోడ్ — నిజమైన సబ్మిట్ లేదు' },
  kn: { draft: 'ಡ್ರಾಫ್ಟ್', incomplete: 'ಅಪೂರ್ಣ', ready_for_review: 'ವಿಮರ್ಶೆಗೆ ಸಿದ್ಧ', ready_to_submit: 'ಸಲ್ಲಿಸಲು ಸಿದ್ಧ', submitted: 'ಸಲ್ಲಿಸಲಾಗಿದೆ', missingField: 'ಕಳೆದುಹೋದ ಫೀಲ್ಡ್', missingDocument: 'ಕಳೆದುಹೋದ ದಾಖಲೆ', verified: 'ಪರಿಶೀಲಿಸಲಾಗಿದೆ', present: 'ಇದೆ', unverified: 'ಪರಿಶೀಲಿಸದ', eligible: 'ಅರ್ಹ', likely_eligible: 'ಸಂಭಾವ್ಯ ಅರ್ಹ', not_eligible: 'ಅನರ್ಹ', unknown: 'ತಿಳಿದಿಲ್ಲ', incomplete_info: 'ಅಪೂರ್ಣ ಮಾಹಿತಿ', sourceYourProfile: 'ನಿಮ್ಮ ಪ್ರೊಫೈಲ್', sourceConfirmedDoc: 'ದೃಢೀಕರಿಸಿದ ದಾಖಲೆ', sourceVerifiedDoc: 'ಪರಿಶೀಲಿಸಿದ ದಾಖಲೆ', sourceNotProvided: 'ಒದಗಿಸಲಾಗಿಲ್ಲ', addInformation: 'ಮಾಹಿತಿ ಸೇರಿಸಿ', uploadDocument: 'ದಾಖಲೆ ಅಪ್ಲೋಡ್ ಮಾಡಿ', reviewEligibility: 'ಅರ್ಹತೆ ಪರಿಶೀಲಿಸಿ', prepareApplication: 'ಅರಜಿ ತಯಾರಿಸಿ', readyToSubmit: 'ಸಲ್ಲಿಸಲು ಸಿದ್ಧ', draftOnlyWarning: 'ಡ್ರಾಫ್ಟ್ ಮಾತ್ರ — ಸಲ್ಲಿಸಲಾಗಿಲ್ಲ', notSubmittedWarning: 'ಈ ಅರಜಿಯನ್ನು ಯಾವುದೇ ಸರ್ಕಾರಿ ಸಂಸ್ಥೆಗೆ ಸಲ್ಲಿಸಲಾಗಿಲ್ಲ', demoModeWarning: 'ಡೆಮೊ ಮೋಡ್ — ನಿಜವಾದ ಸಲ್ಲಿಕೆ ಇಲ್ಲ' },
  ml: { draft: 'ഡ്രാഫ്റ്റ്', incomplete: 'അപൂർണ്ണം', ready_for_review: 'അവലോകനത്തിനായി തയാറാണ്', ready_to_submit: 'സമർപ്പിക്കാനായി തയാറാണ്', submitted: 'സമർപ്പിച്ചു', missingField: 'നഷ്ട്ടപ്പെട്ട ഫീൽഡ്', missingDocument: 'നഷ്ട്ടപ്പെട്ട രേഖ', verified: 'സ്ഥിരീകരിച്ചു', present: 'ഉണ്ട്', unverified: 'സ്ഥിരീകരിച്ചിട്ടില്ല', eligible: 'അർഹൻ', likely_eligible: 'സാധ്യതയുള്ള അർഹൻ', not_eligible: 'അർഹനല്ല', unknown: 'അറിയില്ല', incomplete_info: 'അപൂർണ്ണ വിവരം', sourceYourProfile: 'നിങ്ങളുടെ പ്രൊഫൈൽ', sourceConfirmedDoc: 'സ്ഥിരീകരിച്ച രേഖ', sourceVerifiedDoc: 'പരിശോധിച്ച രേഖ', sourceNotProvided: 'നൽകിയിട്ടില്ല', addInformation: 'വിവരം ചേർക്കുക', uploadDocument: 'രേഖ അപ്‌ലോഡ് ചെയ്യുക', reviewEligibility: 'അർഹത പരിശോധിക്കുക', prepareApplication: 'അപേക്ഷ തയാറാക്കുക', readyToSubmit: 'സമർപ്പിക്കാനായി തയാറാണ്', draftOnlyWarning: 'ഡ്രാഫ്റ്റ് മാത്രം — സമർപ്പിച്ചിട്ടില്ല', notSubmittedWarning: 'ഈ അപേക്ഷ ഒരു സർക്കാർ ഏജൻസിക്ക് സമർപ്പിച്ചിട്ടില്ല', demoModeWarning: 'ഡെമോ മോഡ് — യഥാർത്ഥ സമർപ്പണമില്ല' },
  or: { draft: 'ଖସଡ଼ା', incomplete: 'ଅସମ୍ପୂର୍ଣ୍ଣ', ready_for_review: 'ସମୀକ୍ଷା ପାଇଁ ପ୍ରସ୍ତୁତ', ready_to_submit: 'ଦାଖଲ କରିବାକୁ ପ୍ରସ୍ତୁତ', submitted: 'ଦାଖଲ କରାଯାଇଛି', missingField: 'ଅନୁପସ୍ଥିତ କ୍ଷେତ୍ର', missingDocument: 'ଅନୁପସ୍ଥିତ ଦସ୍ତାବେଜ', verified: 'ଯାଞ୍ଚ କରାଯାଇଛି', present: 'ଉପସ୍ଥିତ', unverified: 'ଅଯାଞ୍ଚ', eligible: 'ଯୋଗ୍ୟ', likely_eligible: 'ସମ୍ଭାବ୍ୟ ଯୋଗ୍ୟ', not_eligible: 'ଅଯୋଗ୍ୟ', unknown: 'ଅଜଣା', incomplete_info: 'ଅପୂର୍ଣ୍ଣ ସୂଚନା', sourceYourProfile: 'ଆପଣଙ୍କ ପ୍ରୋଫାଇଲ', sourceConfirmedDoc: 'ନିଶ୍ଚିତ ଦସ୍ତାବେଜ', sourceVerifiedDoc: 'ଯାଞ୍ଚ କରାଯାଇଥିବା ଦସ୍ତାବେଜ', sourceNotProvided: 'ଦିଆଯାଇନାହିଁ', addInformation: 'ସୂଚନା ଯୋଡନ୍ତୁ', uploadDocument: 'ଦସ୍ତାବେଜ ଅପଲୋଡ୍ କରନ୍ତୁ', reviewEligibility: 'ଯୋଗ୍ୟତା ସମୀକ୍ଷା କରନ୍ତୁ', prepareApplication: 'ଆବେଦନ ପ��ରସ୍ତୁତ କରନ୍ତୁ', readyToSubmit: 'ଦାଖଲ କରିବାକୁ ପ୍ରସ୍ତୁତ', draftOnlyWarning: 'କେବଳ ଖସଡ଼ା — ଦାଖଲ କରାଯାଇନାହିଁ', notSubmittedWarning: 'ଏହି ଆବେଦନ କୌଣସି ସରକାରୀ ସଂସ୍ଥାକୁ ଦାଖଲ କରାଯାଇନାହିଁ', demoModeWarning: 'ଡେମୋ ମୋଡ — କୌଣସି ବাস୍ତବ ଦାଖଲ ନାହିଁ' },
  as: { draft: 'খচৰা', incomplete: 'অসম্পূৰ্ণ', ready_for_review: 'পৰ্যালোচনাৰ বাবে প্ৰস্তুত', ready_to_submit: 'দাখিল কৰিবলৈ সাজু', submitted: 'দাখিল কৰা হৈছে', missingField: 'অনুপস্থিত ফিল্ড', missingDocument: 'অনুপস্থিত নথি', verified: 'প্রমাণিত', present: 'উপস্থিত', unverified: 'অপ্রমাণিত', eligible: 'যোগ্য', likely_eligible: 'সম্ভাব্য যোগ্য', not_eligible: 'অযোগ্য', unknown: 'অজ্ঞাত', incomplete_info: 'অসম্পূৰ্ণ তথ্য', sourceYourProfile: 'আপোনাৰ প্ৰোফাইল', sourceConfirmedDoc: 'নিশ্চিত নথি', sourceVerifiedDoc: 'প্রমাণিত নথি', sourceNotProvided: 'প্রদান কৰা হোৱা নাই', addInformation: 'তথ্য যোগ কৰক', uploadDocument: 'নথি আপলোড কৰক', reviewEligibility: 'যোগ্যতা পৰীক্ষা কৰক', prepareApplication: 'আবেদন প্ৰস্তুত কৰক', readyToSubmit: 'দাখিল কৰিবলৈ সাজু', draftOnlyWarning: 'কেৱল খচৰা — দাখিল কৰা হোৱা নাই', notSubmittedWarning: 'এই আবেদন কোনো চৰকাৰী সংস্থাত দাখিল কৰা হোৱা নাই', demoModeWarning: 'ডেমো মোড — কোনো বাস্তব দাখিল নাই' },
  ur: { draft: 'ڈرافٹ', incomplete: 'نامکمل', ready_for_review: 'جائزے کے لیے تیار', ready_to_submit: 'جمع کرانے کے لیے تیار', submitted: 'جمع کرایا گیا', missingField: 'غائب فیلڈ', missingDocument: 'غائب دستاویز', verified: 'تصدیق شدہ', present: 'موجود', unverified: 'غیر تصدیق شدہ', eligible: 'اہل', likely_eligible: 'ممکنہ طور پر اہل', not_eligible: 'غیر اہل', unknown: 'نامعلوم', incomplete_info: 'نامکمل معلومات', sourceYourProfile: 'آپ کا پروفائل', sourceConfirmedDoc: 'تصدیق شدہ دستاویز', sourceVerifiedDoc: 'متحدی دستاویز', sourceNotProvided: 'فراہم نہیں کیا گیا', addInformation: 'معلومات شامل کریں', uploadDocument: 'دستاویز اپلوڈ کریں', reviewEligibility: 'اہلیت کا جائزہ لیں', prepareApplication: 'درخواست تیار کریں', readyToSubmit: 'جمع کرانے کے لیے تیار', draftOnlyWarning: 'صرف ڈرافٹ — جمع نہیں کرایا گیا', notSubmittedWarning: 'یہ درخواست کسی سرکاری محکمے کو جمع نہیں کرایا گیا', demoModeWarning: 'ڈیمو موڈ — کوئی اصل جمع نہیں' },
  bho: { draft: 'ड्राफ्ट', incomplete: 'अधूरा', ready_for_review: 'समीक्षा खातिर तैयार', ready_to_submit: 'जमा करे खातिर तैयार', submitted: 'जमा कइल गइल', missingField: 'गायब फील्ड', missingDocument: 'गायब दस्तावेज', verified: 'पुष्टि कइल गइल', present: 'मौजूद', unverified: 'अपुष्टि', eligible: 'पात्र', likely_eligible: 'संभवतः पात्र', not_eligible: 'अपात्र', unknown: 'अनजान', incomplete_info: 'अधूरा जानकारी', sourceYourProfile: 'राउर प्रोफाइल', sourceConfirmedDoc: 'पुष्टि कइल दस्तावेज', sourceVerifiedDoc: 'जांच कइल दस्तावेज', sourceNotProvided: 'नइ दिहल गइल', addInformation: 'जानकारी जोड़ीं', uploadDocument: 'दस्तावेज अपलोड करीं', reviewEligibility: 'पात्रता जांचीं', prepareApplication: 'आवेदन तैयार करीं', readyToSubmit: 'जमा करे खातिर तैयार', draftOnlyWarning: 'फकत ड्राफ्ट — जमा नइ कइल गइल', notSubmittedWarning: 'ई आवेदन कवनो सरकारी एजेंसी में जमा नइ कइल गइल बा', demoModeWarning: 'डेमो मोड — कवनो असली जमा नइ बा' },
};

// Phase 11: Enhanced application progress
export interface ApplicationProgress {
  filledFields: number;
  totalFields: number;
  percentage: number;
  missingCount: number;
  missingRequiredCount: number;
  verifiedDocs: number;
  presentDocs: number;
  totalDocs: number;
  allDocsPresent: boolean;
  allDocsVerified: boolean;
  allFieldsFilled: boolean;
  canSubmit: boolean;
  eligibilityStatus?: ApplicationEligibilitySummary['status'];
}

export function calculateApplicationProgress(draft: ApplicationDraft): ApplicationProgress {
  const filledFields = draft.fields.filter(f => f.value !== undefined && f.value !== '').length;
  const totalFields = draft.fields.length;
  const missingFields = draft.fields.filter(f => f.required && (!f.value || f.value === ''));
  const missingRequiredCount = missingFields.length;
  const missingCount = draft.missingFields.length;
  
  const verifiedDocs = draft.requiredDocuments.filter(d => d.status === 'verified').length;
  const presentDocs = draft.requiredDocuments.filter(d => d.status === 'present').length;
  const totalDocs = draft.requiredDocuments.length;
  
  const allDocsPresent = draft.requiredDocuments.every(d => d.status !== 'missing');
  const allDocsVerified = draft.requiredDocuments.every(d => d.status === 'verified');
  const allFieldsFilled = missingRequiredCount === 0;
  const canSubmit = allFieldsFilled && allDocsPresent;

  return {
    filledFields,
    totalFields,
    percentage: totalFields > 0 ? Math.round((filledFields / totalFields) * 100) : 0,
    missingCount,
    missingRequiredCount,
    verifiedDocs,
    presentDocs,
    totalDocs,
    allDocsPresent,
    allDocsVerified,
    allFieldsFilled,
    canSubmit,
    eligibilityStatus: draft.eligibility?.status,
  };
}
