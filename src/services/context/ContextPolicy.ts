/**
 * ContextPolicy — defines privacy boundaries for user context sharing.
 *
 * PRIVACY DESIGN:
 *   Not all user context is appropriate for all features.
 *   This module is the single place that records what data can flow where.
 *
 *   Before sending any user data to an external service:
 *     1. Check the policy for that feature
 *     2. Only send what the policy permits
 *     3. Never send raw sensitive data (income, Aadhaar, etc.) in plain text
 *
 * USAGE:
 *   ContextBuilder imports this to decide what to include in AI requests.
 *   Future eligibility engine will import this too.
 */

export type ContextFeature =
  | 'conversation'   // Basic AI chat
  | 'personalization' // Language, name preferences
  | 'eligibility'    // Scheme eligibility checking (Phase 3)
  | 'documents'      // Document status queries
  | 'analytics';     // Usage analytics (never implemented without consent)

export interface ContextPermission {
  feature: ContextFeature;
  /** Field paths of UserProfile that this feature may use */
  allowedFields: string[];
  /** Whether raw income data can be used */
  allowIncomeData: boolean;
  /** Whether document IDs can be shared */
  allowDocumentIds: boolean;
  /** Whether family member details can be shared */
  allowFamilyDetails: boolean;
  /** Human-readable reason for the policy */
  rationale: string;
}

/**
 * POLICY TABLE
 *
 * This is the authoritative source of what context each feature receives.
 * Add new features here before using context in a new workflow.
 */
export const CONTEXT_POLICIES: Record<ContextFeature, ContextPermission> = {
  conversation: {
    feature: 'conversation',
    allowedFields: ['location.state', 'education.level', 'education.classGrade', 'preference.preferredLanguage'],
    allowIncomeData: false,
    allowDocumentIds: false,
    allowFamilyDetails: false,
    rationale: 'Basic conversational context — location and education level help personalize responses without sharing sensitive data.',
  },
  personalization: {
    feature: 'personalization',
    allowedFields: ['preference.preferredLanguage', 'preference.secondaryLanguages', 'name', 'location.state'],
    allowIncomeData: false,
    allowDocumentIds: false,
    allowFamilyDetails: false,
    rationale: 'Language and name preferences only — used to shape how Vaani communicates.',
  },
  eligibility: {
    feature: 'eligibility',
    // Phase 3 — eligibility engine gets more context with user consent
    allowedFields: ['education', 'location', 'family', 'documents'],
    allowIncomeData: true,
    allowDocumentIds: true,
    allowFamilyDetails: true,
    rationale: 'Eligibility checking requires complete context. User must explicitly trigger this. Phase 3 only.',
  },
  documents: {
    feature: 'documents',
    allowedFields: ['documents'],
    allowIncomeData: false,
    allowDocumentIds: true,
    allowFamilyDetails: false,
    rationale: 'Document status queries — only document labels and status, never raw document data.',
  },
  analytics: {
    feature: 'analytics',
    allowedFields: [],
    allowIncomeData: false,
    allowDocumentIds: false,
    allowFamilyDetails: false,
    rationale: 'Analytics is not implemented. No user data is shared for analytics purposes.',
  },
};

/** Check whether a feature is allowed to use a specific field */
export function isFieldAllowed(feature: ContextFeature, fieldPath: string): boolean {
  const policy = CONTEXT_POLICIES[feature];
  return policy.allowedFields.some(
    (f) => f === fieldPath || fieldPath.startsWith(f + '.')
  );
}
