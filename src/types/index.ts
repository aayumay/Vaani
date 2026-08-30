// ─── Phase 2 Type Extensions ──────────────────────────────────────────────────
// All existing types preserved. New types added below.

// ─── Core domain models (Phase 1 — unchanged) ────────────────────────────────

export type Language = 'English' | 'Hindi' | 'Gujarati';

// ─── Phase 9: Extended Language Codes ───────────────────────────────────────
// Supports all major Indian languages with code-switching

export type LanguageCode = 
  | 'en'    // English
  | 'hi'    // Hindi
  | 'gu'    // Gujarati
  | 'mr'    // Marathi
  | 'bn'    // Bengali
  | 'pa'    // Punjabi
  | 'ta'    // Tamil
  | 'te'    // Telugu
  | 'kn'    // Kannada
  | 'ml'    // Malayalam
  | 'or'    // Odia
  | 'as'    // Assamese
  | 'ur'    // Urdu
  | 'bho'   // Bhojpuri
  | 'ne'    // Nepali
  | 'sd'    // Sindhi
  | 'ks'    // Kashmiri
  | 'mai'   // Maithili
  | 'doi'   // Dogri
  | 'sat'   // Santali
  | 'brx'   // Bodo
  | 'kon'   // Konkani
  | 'lus'   // Mizo
  | 'mixed'; // Code-switched/multilingual

export type VoiceState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'thinking'
  | 'speaking'
  | 'error'
  | 'offline'
  | 'cancelled';

export type NetworkStatus = 'online' | 'offline' | 'unknown';

export interface Scheme {
  id: string;
  title: string;
  description: string;
  match: number;
  deadline: string;
  missing: string;
  category: string;
}

export interface Application {
  id: string;
  title: string;
  step: number;
  totalSteps: number;
  status: 'in-progress' | 'attention' | 'completed';
  next: string;
}

export interface DocumentItem {
  id: string;
  title: string;
  status: 'Verified' | 'Needs review' | 'Missing';
  expiry?: string;
  detail: string;
}

export interface Message {
  id: string;
  text: string;
  author: 'user' | 'vaani';
  kind: 'text' | 'voice' | 'action';
}

export interface User {
  name: string;
  language: Language;
  location: string;
}

export interface SpeechResult {
  transcript: string;
  language: LanguageCode;
  confidence: number;
}

// ─── Phase 9: Extended Language Metadata ────────────────────────────────────

export interface LanguageMetadata {
  code: LanguageCode;
  name: string;
  nativeName: string;
  script: 'latin' | 'devanagari' | 'gujarati' | 'tamil' | 'telugu' | 'kannada' | 'malayalam' | 'bengali' | 'oriya' | 'punjabi' | 'arabic';
  sttSupported: boolean;
  ttsSupported: boolean;
  sttLocale: string;
  ttsLocale: string;
  fallbackLanguage: LanguageCode;
  isIndic: boolean;
  romanizedSupported: boolean;
}

export interface LanguageCapability {
  conversation: boolean;  // Can understand and generate
  detection: boolean;     // Can be detected
  stt: boolean;          // Has native STT
  tts: boolean;          // Has native TTS
}

export interface LanguageDetectionResult {
  primaryLanguage: LanguageCode;
  detectedLanguages: LanguageCode[];
  secondaryLanguages: LanguageCode[];
  confidence: number;
  isMixed: boolean;
  isRomanized: boolean;
  script: 'latin' | 'devanagari' | 'gujarati' | 'tamil' | 'telugu' | 'kannada' | 'malayalam' | 'bengali' | 'oriya' | 'punjabi' | 'arabic' | 'mixed' | 'unknown';
  responseLanguage: LanguageCode;
  detectionReason: string;
  breakdown: Partial<Record<LanguageCode, number>>;
}

export interface LanguagePreference {
  preferred: LanguageCode;
  fallback: LanguageCode;
  autoDetect: boolean;
  speakResponses: boolean;
  uiLanguage: LanguageCode;
}

export interface MultilingualMetadata {
  primary: LanguageCode;
  secondary: LanguageCode[];
  mixed: boolean;
  romanized: boolean;
  responseLanguage: LanguageCode;
}

export type VaaniErrorCode =
  | 'MIC_PERMISSION_DENIED'
  | 'MIC_UNAVAILABLE'
  | 'STT_FAILED'
  | 'NETWORK_ERROR'
  | 'NETWORK_OFFLINE'
  | 'BACKEND_UNAVAILABLE'
  | 'AI_ERROR'
  | 'TTS_FAILED'
  | 'CONTEXT_ERROR'
  | 'KNOWLEDGE_ERROR'
  | 'PERSISTENCE_ERROR'
  | 'UNAUTHORIZED'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMITED'
  | 'UNKNOWN';

export interface VaaniError {
  code: VaaniErrorCode;
  userMessage: string;
  technical?: string;
}

// ─── Phase 2: User Context ────────────────────────────────────────────────────

export type EducationLevel =
  | 'primary'        // Class 1-5
  | 'upper_primary'  // Class 6-8
  | 'secondary'      // Class 9-10
  | 'higher_secondary' // Class 11-12
  | 'undergraduate'
  | 'postgraduate'
  | 'vocational'
  | 'other';

export type OccupationCategory =
  | 'student'
  | 'farmer'
  | 'daily_wage_worker'
  | 'salaried'
  | 'self_employed'
  | 'homemaker'
  | 'unemployed'
  | 'other';

export interface FamilyMember {
  relation: 'self' | 'parent' | 'spouse' | 'sibling' | 'child' | 'guardian';
  occupation?: OccupationCategory;
  /** Annual income in INR — omit if unknown */
  annualIncomeINR?: number;
}

export interface EducationProfile {
  level: EducationLevel;
  /** Class number for school students (1-12) */
  classGrade?: number;
  /** Name of institution — optional */
  institution?: string;
  /** Board name — e.g., GSEB, CBSE */
  board?: string;
}

export interface LocationContext {
  state: string;
  district?: string;
  /** 'rural' | 'urban' | 'semi-urban' */
  areaType?: 'rural' | 'urban' | 'semi-urban';
}

export interface UserPreference {
  preferredLanguage: LanguageCode;
  secondaryLanguages: LanguageCode[];
  /** TTS voice speed preference */
  speechRate?: 'slow' | 'normal' | 'fast';
  /** Whether the user has enabled AI memory/personalization */
  memoryEnabled: boolean;
}

/** Reference to a document the user has — NOT the actual document data */
export interface DocumentReference {
  id: string;
  type: string;
  label: string;
  status: 'present' | 'missing' | 'expired';
  /** When it expires, if known */
  expiryDate?: string;
}

export interface UserProfile {
  /** Non-sensitive display ID */
  userId: string;
  name: string;
  education: EducationProfile;
  location: LocationContext;
  family: FamilyMember[];
  documents: DocumentReference[];
  preference: UserPreference;
  /** ISO timestamp when context was last updated */
  updatedAt: string;
}

// ─── Phase 2: Context for AI requests ────────────────────────────────────────

/**
 * Minimal context slice sent with an AI request.
 * ContextBuilder decides what is relevant to include.
 * Never contains sensitive raw data.
 */
export interface RequestContext {
  location?: string;
  preferredLanguage?: LanguageCode;
  educationLevel?: EducationLevel;
  educationClass?: number;
  isStudent?: boolean;
  occupation?: OccupationCategory;
  hasDocuments?: string[]; // document type labels only — no personal data
}

// ─── Phase 2: Knowledge / RAG ─────────────────────────────────────────────────

export type KnowledgeCategory =
  | 'scholarship'
  | 'welfare_scheme'
  | 'education'
  | 'agriculture'
  | 'healthcare'
  | 'public_service'
  | 'general';

export type TrustLevel = 'official' | 'verified' | 'community' | 'demo';

/** A knowledge source card shown in the conversation UI */
export interface SourceCard {
  title: string;
  publisher: string;
  url?: string;
  lastUpdated?: string;
  trustLevel: TrustLevel;
  isDemo: boolean;
  freshness?: string;
}

// ─── Phase 2: Enhanced AI types ──────────────────────────────────────────────

/** Extended request — superset of Phase 1 AIRequest */
export interface AIRequest {
  message: string;
  language: LanguageCode;
  conversationId: string;
  userId: string;
  /** Optional context built by ContextBuilder */
  context?: RequestContext;
  /** Recent turns for multi-turn awareness (max last 10) */
  history?: Array<{ role: 'user' | 'vaani'; text: string }>;
}

/** Extended response — superset of Phase 1 AIResponse */
export interface AIResponse {
  message: string;
  language: LanguageCode;
  intent?: string;
  conversationId: string;
  /** Structured source cards (empty array = no RAG used) */
  sources?: SourceCard[];
  actions?: string[];
  /** True if the response was grounded by retrieved knowledge */
  isGrounded?: boolean;
  /** Phase 22: validation metadata (mirrors backend `response.validation`) */
  validation?: {
    ok: boolean;
    safe: boolean;
    wasRewritten: boolean;
    warnings: string[];
    flagTypes: string[];
  };
}

// ─── Conversation models (Phase 1 — extended) ────────────────────────────────

export interface ConversationMessage {
  id: string;
  text: string;
  author: 'user' | 'vaani';
  kind: 'text' | 'voice' | 'action';
  timestamp: number;
  language?: LanguageCode;
  confidence?: number;
  intent?: string;
  /** Source cards attached to this Vaani message */
  sources?: SourceCard[];
  isGrounded?: boolean;
  /** Phase 3: Eligibility results attached to this message */
  eligibilityResults?: EligibilityResult[];
  /** Phase 3: Ranked schemes for this conversation */
  recommendedSchemes?: RankedScheme[];
  /** Phase 14: Eligibility result for display */
  eligibilityResult?: EligibilityResult;
  /** Phase 14: Recommended actions */
  recommendedAction?: Array<{ type: string; label: string; route?: string }>;
  /** Phase 22: Validation metadata for AI-grounded responses */
  validation?: {
    ok: boolean;
    safe: boolean;
    wasRewritten: boolean;
    warnings: string[];
    flagTypes: string[];
  };
}

/** Phase 14: Intent types */
export type IntentType = 
  | 'eligibility_check'
  | 'document_upload'
  | 'scheme_info'
  | 'application_prepare'
  | 'status_check'
  | 'general_query';

export interface ConversationSession {
  id: string;
  userId: string;
  messages: ConversationMessage[];
  createdAt: number;
  updatedAt: number;
}

// ─── Phase 2: Intent classification ──────────────────────────────────────────

export type VaaniIntent =
  | 'general_question'
  | 'scholarship_discovery'
  | 'government_service'
  | 'document_help'
  | 'application_help'
  | 'education'
  | 'agriculture'
  | 'healthcare'
  | 'greeting'
  | 'unknown';

// ─── Phase 3: Eligibility & Structured Scheme Types ─────────────────────────────

export type EligibilityStatus = 'eligible' | 'likely_eligible' | 'not_eligible' | 'incomplete' | 'unknown';

/** Structured eligibility result from the backend */
export interface EligibilityResult {
  schemeId: string;
  schemeName: string;
  status: EligibilityStatus;
  score: number;
  matchedCriteria: EvaluatedRule[];
  failedCriteria: EvaluatedRule[];
  missingInformation: MissingInformation[];
  missingDocuments: MissingDocument[];
  sourceTrust: 'official' | 'verified' | 'community' | 'demo';
  freshnessStatus: 'verified' | 'pending' | 'stale' | 'invalid' | 'demo';
  evaluatedAt: string;
}

export interface EvaluatedRule {
  field: string;
  passed: boolean;
  actualValue?: unknown;
  reason?: string;
  description?: string;
}

export interface MissingInformation {
  field: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
}

export interface MissingDocument {
  document: {
    type: string;
    label: string;
    mandatory: boolean;
    description?: string;
  };
  userHas: boolean;
  verified: boolean;
  status: 'missing' | 'present' | 'expired' | 'unverified';
}

export interface RankedScheme {
  id: string;
  name: string;
  status: EligibilityStatus;
  matchedCount: number;
  totalCriteria: number;
  missingSummary: string;
  primaryAction: RecommendedAction;
  eligibilityResult?: EligibilityResult;
}

export interface RecommendedAction {
  type: 'check_requirements' | 'prepare_application' | 'provide_information' | 'upload_document' | 'visit_portal' | 'none';
  label: string;
  description?: string;
  priority: 'high' | 'medium' | 'low';
}

// Extended AI Response with Phase 3 eligibility data
export interface AIResponse {
  message: string;
  language: LanguageCode;
  intent?: string;
  conversationId: string;
  sources?: SourceCard[];
  actions?: string[];
  isGrounded?: boolean;
  /** Phase 3: Eligibility evaluation results */
  eligibilityResults?: EligibilityResult[];
  /** Phase 3: Ranked schemes based on eligibility */
  recommendedSchemes?: RankedScheme[];
  /** Phase 3: Required documents across all schemes */
  requiredDocuments?: MissingDocument[];
}