// ─── Phase 3: Extended Knowledge & Scheme Types ─────────────────────────────────

// Phase 10: Extended to 15 languages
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
  | 'mixed'; // Code-switched/multilingual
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
export type EducationLevel = 'primary' | 'upper_primary' | 'secondary' | 'higher_secondary' | 'undergraduate' | 'postgraduate' | 'vocational' | 'other';
export type OccupationCategory = 'student' | 'farmer' | 'daily_wage_worker' | 'salaried' | 'self_employed' | 'homemaker' | 'unemployed' | 'other';

// ─── Knowledge Source Types ────────────────────────────────────────────────────

export type SourceType = 'government' | 'educational' | 'institutional' | 'demo' | 'unknown';
export type VerificationStatus = 'verified' | 'pending' | 'stale' | 'invalid' | 'demo';
export type TrustLevel = 'official' | 'verified' | 'community' | 'demo';
export type KnowledgeCategory = 'scholarship' | 'welfare_scheme' | 'education' | 'agriculture' | 'healthcare' | 'public_service' | 'general';

export interface SourceMetadata {
  url?: string;
  publisher: string;
  sourceType: SourceType;
  authorityLevel?: 'central' | 'state' | 'district' | 'local' | 'unknown';
  language: LanguageCode | LanguageCode[];
  region?: string;
  effectiveDate?: string;
  expiryDate?: string;
  retrievedAt: string;
  lastUpdated?: string;
  checksum?: string;
  verificationStatus: VerificationStatus;
  trustLevel: TrustLevel;
  isDemo: boolean;
}

export interface SourceCard {
  title: string;
  publisher: string;
  url?: string;
  lastUpdated?: string;
  trustLevel: TrustLevel;
  isDemo: boolean;
  // Phase 7: Enhanced metadata
  sourceType?: SourceType;
  organization?: string;
  publishedAt?: string;
  lastVerifiedAt?: string;
  expiresAt?: string;
  version?: string;
  freshnessLevel?: 'fresh' | 'aging' | 'stale' | 'expired';
  pageNumber?: number;
  section?: string;
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  content: string;
  source: SourceMetadata;
  category: KnowledgeCategory;
  language: LanguageCode | LanguageCode[];
  tags: string[];
  createdAt: string;
  updatedAt: string;
  checksum: string;
  version: number;
}

export interface KnowledgeChunk {
  id: string;
  documentId: string;
  content: string;
  chunkIndex: number;
  totalChunks: number;
  metadata: {
    startChar: number;
    endChar: number;
  };
}

export interface KnowledgeEmbedding {
  id: string;
  chunkId: string;
  documentId: string;
  embedding: number[];
  model: string;
  createdAt: string;
}

// ─── Scheme Types ──────────────────────────────────────────────────────────────

export type SchemeStatus = 'active' | 'inactive' | 'closed' | 'upcoming';
export type ApplicationMethod = 'online' | 'offline' | 'both' | 'automatic';

export interface SchemeSource {
  url: string;
  publisher: string;
  sourceType: SourceType;
  lastVerified?: string;
}

export interface SchemeBenefit {
  type: string;
  description: string;
  value?: string;
}

export interface RequiredDocument {
  type: string;
  label: string;
  mandatory: boolean;
  acceptedFormats?: string[];
  validityPeriod?: string;
  description?: string;
}

export interface SchemeRegion {
  type: 'all' | 'state' | 'district';
  value?: string;
}

// ─── Eligibility Rule Types ────────────────────────────────────────────────────

export type RuleOperator =
  | 'eq'        // equals
  | 'neq'       // not equals
  | 'gt'        // greater than
  | 'gte'       // greater than or equal
  | 'lt'        // less than
  | 'lte'       // less than or equal
  | 'in'        // in array
  | 'not_in'    // not in array
  | 'contains'  // string contains
  | 'exists'    // field exists
  | 'not_exists'; // field does not exist

export interface EligibilityCondition {
  field: string;
  operator: RuleOperator;
  value: unknown;
  description?: string; // Human-readable description for explanations
}

export interface RuleGroup {
  type: 'AND' | 'OR';
  conditions: EligibilityCondition[];
}

export type EligibilityRule = EligibilityCondition | RuleGroup;

export interface EligibilityCriteria {
  id: string;
  description: string;
  rules: EligibilityRule[];
  priority: number; // Lower = higher priority
  // Phase 7: Source reference for explainability
  sourceDocumentId?: string;
  sourceTrust?: 'official' | 'verified' | 'community' | 'unknown';
}

export interface Scheme {
  id: string;
  name: string;
  description: string;
  shortDescription?: string;
  category: KnowledgeCategory;
  subcategory?: string;
  region: SchemeRegion;
  officialSource: SchemeSource;
  eligibilityCriteria: EligibilityCriteria[];
  requiredDocuments: RequiredDocument[];
  benefits: SchemeBenefit[];
  applicationMethod: ApplicationMethod;
  applicationUrl?: string;
  deadline?: string;
  status: SchemeStatus;
  lastVerified: string;
  language: LanguageCode | LanguageCode[];
  tags: string[];
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
  // Phase 7: Scheme versioning
  version: string;
  effectiveFrom?: string;
  effectiveUntil?: string;
  sourceDocumentId?: string; // Links to authoritative KnowledgeDocument
}

// ─── User Context Types ────────────────────────────────────────────────────────

export interface UserEducation {
  level: EducationLevel;
  classGrade?: number;
  institution?: string;
  board?: string;
}

export interface UserLocation {
  state: string;
  district?: string;
  areaType?: 'rural' | 'urban' | 'semi-urban';
}

export interface UserFamilyMember {
  relation: 'self' | 'parent' | 'spouse' | 'sibling' | 'child' | 'guardian';
  occupation?: OccupationCategory;
  annualIncomeINR?: number;
}

export interface UserDocument {
  type: string;
  label: string;
  status: 'present' | 'missing' | 'expired';
  expiryDate?: string;
  verified: boolean;
}

export interface UserContext {
  userId: string;
  name?: string;
  education?: UserEducation;
  location?: UserLocation;
  family: UserFamilyMember[];
  documents: UserDocument[];
  age?: number;
  occupation?: OccupationCategory;
}

// ─── Eligibility Result Types ──────────────────────────────────────────────────

export type EligibilityStatus = 'eligible' | 'likely_eligible' | 'not_eligible' | 'incomplete' | 'unknown';

export interface EvaluatedRule {
  rule: EligibilityCondition;
  passed: boolean;
  actualValue?: unknown;
  reason?: string;
}

export interface MissingInformation {
  field: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
}

export interface MissingDocument {
  document: RequiredDocument;
  userHas: boolean;
  verified: boolean;
  status: 'missing' | 'present' | 'expired' | 'unverified';
}

export interface EligibilityResult {
  schemeId: string;
  schemeName: string;
  status: EligibilityStatus;
  score: number; // 0-1, derived from actual evaluation
  matchedCriteria: EvaluatedRule[];
  failedCriteria: EvaluatedRule[];
  missingInformation: MissingInformation[];
  missingDocuments: MissingDocument[];
  sourceTrust: TrustLevel;
  freshnessStatus: VerificationStatus;
  evaluatedAt: string;
}

// ─── Scheme Ranking Types ──────────────────────────────────────────────────────

export interface RankedScheme {
  scheme: Scheme;
  eligibilityResult: EligibilityResult;
  rank: number;
  rankFactors: {
    eligibilityScore: number;
    matchedCriteriaCount: number;
    totalCriteriaCount: number;
    missingCount: number;
    deadlineProximity?: number;
    sourceTrust: number;
    freshnessScore: number;
  };
}

// ─── API Request/Response Types ───────────────────────────────────────────────

export interface KnowledgeIngestionRequest {
  title: string;
  content: string;
  source: {
    url?: string;
    publisher: string;
    sourceType: SourceType;
    authorityLevel?: 'central' | 'state' | 'district' | 'local' | 'unknown';
    language: LanguageCode | LanguageCode[];
    region?: string;
  };
  category: KnowledgeCategory;
  tags?: string[];
}

export interface KnowledgeIngestionResult {
  success: boolean;
  documentId?: string;
  chunksCreated: number;
  isDuplicate: boolean;
  message: string;
}

export interface ConversationTurn {
  role: 'user' | 'vaani';
  text: string;
  timestamp?: number;
}

export interface ConversationRequest {
  message: string;
  language: LanguageCode;
  conversationId?: string;
  userId?: string;
  context?: {
    location?: string;
    preferredLanguage?: LanguageCode;
    educationLevel?: EducationLevel;
    educationClass?: number;
    isStudent?: boolean;
    occupation?: OccupationCategory;
    hasDocuments?: string[];
  };
  history?: ConversationTurn[];
}

export interface RecommendedAction {
  type: 'check_requirements' | 'prepare_application' | 'provide_information' | 'upload_document' | 'visit_portal' | 'none';
  label: string;
  description?: string;
  priority: 'high' | 'medium' | 'low';
}

export interface ConversationResponse {
  message: string;
  language: LanguageCode;
  intent?: string;
  conversationId: string;
  sources?: Array<{
    title: string;
    publisher: string;
    url?: string;
    lastUpdated?: string;
    trustLevel: TrustLevel;
    isDemo: boolean;
  }>;
  isGrounded: boolean;
  eligibilityResults?: EligibilityResult[];
  recommendedSchemes?: Array<{
    id: string;
    name: string;
    status: EligibilityStatus;
    matchedCount: number;
    totalCriteria: number;
    missingSummary: string;
    primaryAction: RecommendedAction;
  }>;
  requiredDocuments?: MissingDocument[];
  actions?: RecommendedAction[];
}
