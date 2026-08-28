// Phase 3: Extended Types for Eligibility Engine
// These extend the existing types with structured eligibility and scheme data

export type EligibilityStatus = 'eligible' | 'likely_eligible' | 'not_eligible' | 'incomplete' | 'unknown';
export type TrustLevel = 'official' | 'verified' | 'community' | 'demo';
export type KnowledgeCategory = 'scholarship' | 'welfare_scheme' | 'education' | 'agriculture' | 'healthcare' | 'public_service' | 'general';
export type SchemeStatus = 'active' | 'inactive' | 'closed' | 'upcoming';
export type SourceType = 'government' | 'educational' | 'institutional' | 'demo' | 'unknown';
export type VerificationStatus = 'verified' | 'pending' | 'stale' | 'invalid' | 'demo';

export interface SchemeSource {
  url: string;
  publisher: string;
  sourceType: SourceType;
  lastVerified?: string;
}

export interface RequiredDocument {
  type: string;
  label: string;
  mandatory: boolean;
  acceptedFormats?: string[];
  validityPeriod?: string;
  description?: string;
}

export interface SchemeBenefit {
  type: string;
  description: string;
  value?: string;
}

// Structured Scheme model for eligibility evaluation
export interface StructuredScheme {
  id: string;
  name: string;
  description: string;
  shortDescription?: string;
  category: KnowledgeCategory;
  subcategory?: string;
  region: {
    type: 'all' | 'state' | 'district';
    value?: string;
  };
  officialSource: SchemeSource;
  eligibilityCriteria: EligibilityCriteriaGroup[];
  requiredDocuments: RequiredDocument[];
  benefits: SchemeBenefit[];
  applicationMethod: 'online' | 'offline' | 'both';
  applicationUrl?: string;
  deadline?: string;
  status: SchemeStatus;
  lastVerified: string;
  isDemo: boolean;
}

export interface EligibilityCriteriaGroup {
  id: string;
  description: string;
  priority: number;
  // Rules are stored as structured JSON - evaluated by backend
  rules: EligibilityRule[];
}

export interface EligibilityRule {
  type: 'AND' | 'OR';
  conditions: EligibilityCondition[];
}

export interface EligibilityCondition {
  field: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'not_in' | 'contains' | 'exists' | 'not_exists';
  value: unknown;
  description?: string;
}

// Eligibility Result Types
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

// Ranked Scheme for display
export interface RankedScheme {
  id: string;
  name: string;
  status: EligibilityStatus;
  matchedCount: number;
  totalCriteria: number;
  missingSummary: string;
  primaryAction: RecommendedAction;
  eligibilityResult: EligibilityResult;
}

export interface RecommendedAction {
  type: 'check_requirements' | 'prepare_application' | 'provide_information' | 'upload_document' | 'visit_portal' | 'none';
  label: string;
  description?: string;
  priority: 'high' | 'medium' | 'low';
}

// API Response Extensions
export interface EligibilityConversationResponse {
  message: string;
  language: string;
  intent?: string;
  conversationId: string;
  sources?: SourceCard[];
  isGrounded: boolean;
  eligibilityResults?: EligibilityResult[];
  recommendedSchemes?: RankedScheme[];
  requiredDocuments?: MissingDocument[];
  actions?: RecommendedAction[];
}

export interface SourceCard {
  title: string;
  publisher: string;
  url?: string;
  lastUpdated?: string;
  trustLevel: TrustLevel;
  isDemo: boolean;
}

// Helper functions
export function getStatusLabel(status: EligibilityStatus): string {
  const labels: Record<EligibilityStatus, string> = {
    eligible: 'Eligible',
    likely_eligible: 'Likely Eligible',
    not_eligible: 'Not Eligible',
    incomplete: 'Missing Information',
    unknown: 'Unknown',
  };
  return labels[status];
}

export function getStatusColor(status: EligibilityStatus): string {
  const colors: Record<EligibilityStatus, string> = {
    eligible: '#22C55E',      // green
    likely_eligible: '#84CC16', // lime
    not_eligible: '#EF4444',   // red
    incomplete: '#F59E0B',     // amber
    unknown: '#6B7280',       // gray
  };
  return colors[status];
}

export function getActionLabel(type: RecommendedAction['type']): string {
  const labels: Record<RecommendedAction['type'], string> = {
    check_requirements: 'Check Requirements',
    prepare_application: 'Prepare Application',
    provide_information: 'Provide Information',
    upload_document: 'Upload Documents',
    visit_portal: 'Visit Portal',
    none: 'No Action',
  };
  return labels[type];
}
