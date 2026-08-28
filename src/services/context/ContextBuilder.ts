/**
 * ContextBuilder — assembles the minimal relevant context for an AI request.
 *
 * Responsibility:
 *   1. Receive the user's message and intent
 *   2. Query UserContextService for the user's profile
 *   3. Apply ContextPolicy to filter only permitted/relevant fields
 *   4. Return a minimal RequestContext
 *
 * PRINCIPLE: Send the least context that is still useful.
 * Do not send irrelevant fields (e.g., voice preferences for a scholarship query).
 *
 * Usage:
 *   const ctx = ContextBuilder.build(message, intent);
 *   // ctx is the RequestContext to attach to the AIRequest
 */

import { CONTEXT_POLICIES } from './ContextPolicy';
import { userContextService } from './UserContextService';
import type { RequestContext, VaaniIntent } from '../../types';

// ─── Intent → relevant context fields ────────────────────────────────────────

/**
 * Maps intents to which context fields are actually useful.
 * This drives what gets included — not just what's permitted.
 */
const INTENT_CONTEXT_MAP: Record<VaaniIntent, Array<keyof RequestContext>> = {
  scholarship_discovery:  ['location', 'educationLevel', 'educationClass', 'isStudent', 'occupation'],
  government_service:     ['location', 'preferredLanguage'],
  document_help:          ['hasDocuments', 'preferredLanguage'],
  application_help:       ['location', 'educationLevel', 'isStudent', 'hasDocuments'],
  education:              ['educationLevel', 'educationClass', 'location'],
  agriculture:            ['location', 'occupation'],
  healthcare:             ['location', 'preferredLanguage'],
  general_question:       ['preferredLanguage'],
  greeting:               ['preferredLanguage'],
  unknown:                ['preferredLanguage'],
};

// ─── Builder ──────────────────────────────────────────────────────────────────

class ContextBuilderClass {
  /**
   * Build the minimal RequestContext for a given message and detected intent.
   *
   * @param intent - Classified intent of the user's message
   * @returns RequestContext — safe subset of user profile for AI request
   */
  build(intent: VaaniIntent): RequestContext {
    const profile = userContextService.getUserContext();
    const policy = CONTEXT_POLICIES['conversation'];
    const relevantFields = INTENT_CONTEXT_MAP[intent] ?? ['preferredLanguage'];

    const ctx: RequestContext = {};

    // Only include fields that are both relevant AND permitted by policy
    for (const field of relevantFields) {
      switch (field) {
        case 'location':
          if (policy.allowedFields.some((f) => f.startsWith('location'))) {
            ctx.location = profile.location.state;
          }
          break;

        case 'preferredLanguage':
          ctx.preferredLanguage = profile.preference.preferredLanguage;
          break;

        case 'educationLevel':
          if (policy.allowedFields.some((f) => f.startsWith('education'))) {
            ctx.educationLevel = profile.education.level;
          }
          break;

        case 'educationClass':
          if (
            policy.allowedFields.some((f) => f.startsWith('education')) &&
            profile.education.classGrade !== undefined
          ) {
            ctx.educationClass = profile.education.classGrade;
          }
          break;

        case 'isStudent':
          ctx.isStudent = profile.family.some((m) => m.relation === 'self' && m.occupation === 'student');
          break;

        case 'occupation': {
          const self = profile.family.find((m) => m.relation === 'self');
          if (self?.occupation) {
            ctx.occupation = self.occupation;
          }
          break;
        }

        case 'hasDocuments':
          if (policy.allowDocumentIds === false) {
            // Only send labels (not IDs) when doc IDs are not permitted
            ctx.hasDocuments = profile.documents
              .filter((d) => d.status === 'present')
              .map((d) => d.label);
          }
          break;
      }
    }

    return ctx;
  }

  /**
   * Quick check: does this message need any context at all?
   * Greetings and general chit-chat don't benefit from profile context.
   */
  needsContext(intent: VaaniIntent): boolean {
    const noContextIntents: VaaniIntent[] = ['greeting', 'unknown'];
    return !noContextIntents.includes(intent);
  }
}

export const ContextBuilder = new ContextBuilderClass();
