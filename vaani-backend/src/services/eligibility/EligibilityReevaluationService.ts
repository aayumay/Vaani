/**
 * EligibilityReevaluationService - Phase 6
 * 
 * Handles dynamic re-evaluation of eligibility after document confirmation.
 * Produces structured results showing what changed and why.
 * 
 * IMPORTANT:
 * - This service does NOT make eligibility decisions
 * - It delegates to the deterministic EligibilityEngine
 * - It only compares before/after states
 */

import {
  UserContext,
  EligibilityResult,
  RankedScheme,
} from '../../types';
import { EligibilityEngine } from './EligibilityEngine';
import { ISchemeStore } from '../schemes/SchemeStore';

/**
 * Types of changes that can affect eligibility
 */
export type EligibilityChangeType =
  | 'document_confirmed'
  | 'information_updated'
  | 'document_rejected'
  | 'profile_updated';

/**
 * A single change that occurred
 */
export interface EligibilityChange {
  type: EligibilityChangeType;
  field: string;
  description: string;
  previousValue?: string;
  newValue?: string;
  satisfiedRequirements: string[];
  newlyMissingRequirements: string[];
}

/**
 * Result of eligibility re-evaluation
 */
export interface EligibilityReevaluationResult {
  documentId: string;
  confirmedFields: ConfirmedField[];
  previousEligibility: Array<{ schemeId: string; result: EligibilityResult }>;
  newEligibility: Array<{ schemeId: string; result: EligibilityResult }>;
  changes: EligibilityChange[];
  newlyEligibleSchemes: RankedScheme[];
  noLongerEligibleSchemes: string[];
  newlySatisfiedRequirements: string[];
  newlyMissingRequirements: string[];
  recommendedNextAction: RecommendedNextAction;
  evaluatedAt: string;
}

/**
 * A field that was confirmed by the user
 */
export interface ConfirmedField {
  fieldId: string;
  value: string;
  source: 'document_extraction';
  confidence: number;
}

/**
 * Recommended next action for the user
 */
export interface RecommendedNextAction {
  type: 'upload_document' | 'provide_information' | 'prepare_application' | 'none';
  label: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  documentType?: string;
}

/**
 * EligibilityReevaluationService
 */
export class EligibilityReevaluationService {
  private eligibilityEngine: EligibilityEngine;
  private schemeStore: ISchemeStore;

  constructor(schemeStore: ISchemeStore) {
    this.eligibilityEngine = new EligibilityEngine();
    this.schemeStore = schemeStore;
  }

  /**
   * Re-evaluate eligibility after document confirmation
   */
  async reevaluateEligibility(
    documentId: string,
    confirmedFields: ConfirmedField[],
    previousUserContext: UserContext,
    schemeIds?: string[]
  ): Promise<EligibilityReevaluationResult> {
    const evaluatedAt = new Date().toISOString();

    // Step 1: Create new user context with confirmed fields
    const newUserContext = this.applyConfirmedFields(previousUserContext, confirmedFields);

    // Step 2: Evaluate eligibility with old context
    const previousEligibility = await this.evaluateSchemes(previousUserContext, schemeIds);

    // Step 3: Evaluate eligibility with new context
    const newEligibility = await this.evaluateSchemes(newUserContext, schemeIds);

    // Step 4: Compare results and identify changes
    const changes = this.identifyChanges(confirmedFields, previousEligibility, newEligibility);

    // Step 5: Find newly eligible schemes
    const newlyEligibleSchemes = await this.findNewlyEligibleSchemes(previousEligibility, newEligibility);

    // Step 6: Find schemes no longer eligible
    const noLongerEligibleSchemes = this.findNoLongerEligibleSchemes(previousEligibility, newEligibility);

    // Step 7: Identify satisfied and missing requirements
    const newlySatisfiedRequirements = this.extractSatisfiedRequirements(changes);
    const newlyMissingRequirements = this.extractMissingRequirements(changes);

    // Step 8: Generate recommended next action
    const recommendedNextAction = this.generateNextAction(
      newEligibility,
      newlyMissingRequirements,
      newlyEligibleSchemes
    );

    return {
      documentId,
      confirmedFields,
      previousEligibility,
      newEligibility,
      changes,
      newlyEligibleSchemes,
      noLongerEligibleSchemes,
      newlySatisfiedRequirements,
      newlyMissingRequirements,
      recommendedNextAction,
      evaluatedAt,
    };
  }

  /**
   * Apply confirmed fields to user context
   */
  private applyConfirmedFields(
    userContext: UserContext,
    confirmedFields: ConfirmedField[]
  ): UserContext {
    const newContext: UserContext = JSON.parse(JSON.stringify(userContext));

    for (const field of confirmedFields) {
      this.applyFieldToContext(newContext, field.fieldId, field.value);
    }

    return newContext;
  }

  /**
   * Apply a single field to user context
   */
  private applyFieldToContext(context: UserContext, fieldId: string, value: string): void {
    if (fieldId.startsWith('document_')) {
      const docType = fieldId.replace('document_', '');
      const existingDoc = context.documents.find(d => d.type === docType);
      
      if (existingDoc) {
        existingDoc.status = 'present';
        existingDoc.verified = true;
      } else {
        context.documents.push({
          type: docType,
          label: this.getDocumentLabel(docType),
          status: 'present',
          verified: true,
        });
      }
      return;
    }

    switch (fieldId) {
      case 'name':
        context.name = value;
        break;
      case 'age':
        context.age = parseInt(value, 10) || undefined;
        break;
      case 'annual_income':
        const selfMember = context.family.find(m => m.relation === 'self');
        if (selfMember) {
          selfMember.annualIncomeINR = parseInt(value.replace(/[^0-9]/g, ''), 10) || undefined;
        }
        break;
      case 'guardian_income':
        const guardianMember = context.family.find(m => m.relation === 'parent' || m.relation === 'guardian');
        if (guardianMember) {
          guardianMember.annualIncomeINR = parseInt(value.replace(/[^0-9]/g, ''), 10) || undefined;
        }
        break;
      case 'state':
        if (!context.location) {
          context.location = { state: value };
        } else {
          context.location.state = value;
        }
        break;
      case 'district':
        if (!context.location) {
          context.location = { state: '', district: value };
        } else {
          context.location.district = value;
        }
        break;
      case 'education_level':
        if (!context.education) {
          context.education = { level: value as any };
        } else {
          context.education.level = value as any;
        }
        break;
      case 'education_class':
        if (!context.education) {
          context.education = { level: 'other', classGrade: parseInt(value, 10) };
        } else {
          context.education.classGrade = parseInt(value, 10);
        }
        break;
      case 'institution':
        if (!context.education) {
          context.education = { level: 'other', institution: value };
        } else {
          context.education.institution = value;
        }
        break;
      case 'occupation':
        context.occupation = value as any;
        break;
    }
  }

  /**
   * Get human-readable label for document type
   */
  private getDocumentLabel(docType: string): string {
    const labels: Record<string, string> = {
      aadhaar: 'Aadhaar Card',
      income_certificate: 'Income Certificate',
      education_certificate: 'Education Certificate',
      caste_certificate: 'Caste Certificate',
      domicile: 'Domicile Certificate',
      bank_passbook: 'Bank Passbook',
      marksheet: 'Marksheet',
      school_bonafide: 'School Bonafide Certificate',
      land_record: 'Land Record',
    };
    return labels[docType] || docType;
  }

  /**
   * Evaluate eligibility for multiple schemes
   */
  private async evaluateSchemes(
    userContext: UserContext,
    schemeIds?: string[]
  ): Promise<Array<{ schemeId: string; result: EligibilityResult }>> {
    const results: Array<{ schemeId: string; result: EligibilityResult }> = [];

    const schemesToEvaluate = schemeIds
      ? await Promise.all(schemeIds.map(id => this.schemeStore.getScheme(id)))
      : await this.schemeStore.listSchemes({ status: 'active' });

    for (const scheme of schemesToEvaluate) {
      if (scheme) {
        const result = this.eligibilityEngine.evaluate(scheme, userContext);
        results.push({ schemeId: scheme.id, result });
      }
    }

    return results;
  }

  /**
   * Identify changes between previous and new eligibility
   */
  private identifyChanges(
    confirmedFields: ConfirmedField[],
    previousEligibility: Array<{ schemeId: string; result: EligibilityResult }>,
    newEligibility: Array<{ schemeId: string; result: EligibilityResult }>
  ): EligibilityChange[] {
    const changes: EligibilityChange[] = [];

    for (const field of confirmedFields) {
      const satisfiedRequirements: string[] = [];
      const newlyMissingRequirements: string[] = [];

      for (const { schemeId, result: newResult } of newEligibility) {
        const prevEntry = previousEligibility.find(p => p.schemeId === schemeId);
        const prevResult = prevEntry?.result;
        
        if (!prevResult) continue;

        for (const missing of prevResult.missingInformation) {
          if (this.fieldMatchesMissingInfo(field.fieldId, missing.field)) {
            const nowMatched = newResult.matchedCriteria.some(
              c => c.rule.field === missing.field
            );
            if (nowMatched) {
              satisfiedRequirements.push(`${schemeId}: ${missing.description}`);
            }
          }
        }

        for (const missingDoc of prevResult.missingDocuments) {
          if (this.fieldMatchesDocument(field.fieldId, missingDoc.document.type)) {
            const nowHas = newResult.missingDocuments.some(
              d => d.document.type === missingDoc.document.type && d.userHas
            );
            if (nowHas) {
              satisfiedRequirements.push(`${schemeId}: ${missingDoc.document.label}`);
            }
          }
        }
      }

      changes.push({
        type: 'document_confirmed',
        field: field.fieldId,
        description: `Confirmed: ${field.fieldId}`,
        newValue: field.value,
        satisfiedRequirements,
        newlyMissingRequirements,
      });
    }

    return changes;
  }

  /**
   * Check if a field matches a missing info field
   */
  private fieldMatchesMissingInfo(fieldId: string, missingField: string): boolean {
    const normalizedField = fieldId.toLowerCase().replace(/[_-]/g, '');
    const normalizedMissing = missingField.toLowerCase().replace(/[_.]/g, '');
    return normalizedField.includes(normalizedMissing) || normalizedMissing.includes(normalizedField);
  }

  /**
   * Check if a field matches a document type
   */
  private fieldMatchesDocument(fieldId: string, docType: string): boolean {
    return fieldId === `document_${docType}` || fieldId.includes(docType);
  }

  /**
   * Find schemes that became newly eligible
   */
  private async findNewlyEligibleSchemes(
    previousEligibility: Array<{ schemeId: string; result: EligibilityResult }>,
    newEligibility: Array<{ schemeId: string; result: EligibilityResult }>
  ): Promise<RankedScheme[]> {
    const newlyEligible: RankedScheme[] = [];

    for (const { schemeId, result: newResult } of newEligibility) {
      const prevEntry = previousEligibility.find(p => p.schemeId === schemeId);
      const prevResult = prevEntry?.result;

      const wasEligible = prevResult && 
        (prevResult.status === 'eligible' || prevResult.status === 'likely_eligible');
      const isNowEligible = newResult.status === 'eligible' || newResult.status === 'likely_eligible';

      if (!wasEligible && isNowEligible) {
        const scheme = await this.schemeStore.getScheme(schemeId);
        if (scheme) {
          newlyEligible.push({
            scheme,
            eligibilityResult: newResult,
            rank: 0,
            rankFactors: this.calculateRankFactors(newResult),
          });
        }
      }
    }

    return newlyEligible;
  }

  /**
   * Find schemes that are no longer eligible
   */
  private findNoLongerEligibleSchemes(
    previousEligibility: Array<{ schemeId: string; result: EligibilityResult }>,
    newEligibility: Array<{ schemeId: string; result: EligibilityResult }>
  ): string[] {
    const noLongerEligible: string[] = [];

    for (const { schemeId, result: newResult } of newEligibility) {
      const prevEntry = previousEligibility.find(p => p.schemeId === schemeId);
      const prevResult = prevEntry?.result;

      const wasEligible = prevResult && 
        (prevResult.status === 'eligible' || prevResult.status === 'likely_eligible');
      const isNowNotEligible = newResult.status === 'not_eligible' || newResult.status === 'incomplete';

      if (wasEligible && isNowNotEligible) {
        noLongerEligible.push(schemeId);
      }
    }

    return noLongerEligible;
  }

  /**
   * Calculate rank factors for a scheme
   */
  private calculateRankFactors(result: EligibilityResult): RankedScheme['rankFactors'] {
    const matchedCount = result.matchedCriteria.length;
    const totalCriteria = matchedCount + result.failedCriteria.length;
    const missingCount = result.missingInformation.length + 
                         result.missingDocuments.filter(d => d.document.mandatory && !d.userHas).length;

    const sourceTrustScores: Record<string, number> = {
      official: 1.0,
      verified: 0.8,
      community: 0.5,
      demo: 0.2,
    };

    const freshnessScores: Record<string, number> = {
      verified: 1.0,
      pending: 0.7,
      stale: 0.3,
      invalid: 0,
      demo: 0.5,
    };

    return {
      eligibilityScore: result.score,
      matchedCriteriaCount: matchedCount,
      totalCriteriaCount: totalCriteria,
      missingCount,
      sourceTrust: sourceTrustScores[result.sourceTrust] || 0.5,
      freshnessScore: freshnessScores[result.freshnessStatus] || 0.5,
    };
  }

  /**
   * Extract all satisfied requirements from changes
   */
  private extractSatisfiedRequirements(changes: EligibilityChange[]): string[] {
    const requirements: string[] = [];
    for (const change of changes) {
      requirements.push(...change.satisfiedRequirements);
    }
    return [...new Set(requirements)];
  }

  /**
   * Extract all missing requirements from changes
   */
  private extractMissingRequirements(changes: EligibilityChange[]): string[] {
    const requirements: string[] = [];
    for (const change of changes) {
      requirements.push(...change.newlyMissingRequirements);
    }
    return [...new Set(requirements)];
  }

  /**
   * Generate recommended next action
   */
  private generateNextAction(
    eligibilityResults: Array<{ schemeId: string; result: EligibilityResult }>,
    newlyMissingRequirements: string[],
    newlyEligibleSchemes: RankedScheme[]
  ): RecommendedNextAction {
    if (newlyEligibleSchemes.length > 0) {
      return {
        type: 'prepare_application',
        label: 'Prepare Application',
        description: `${newlyEligibleSchemes.length} scheme(s) now within reach. Start preparing your application.`,
        priority: 'high',
      };
    }

    if (newlyMissingRequirements.length > 0) {
      return {
        type: 'provide_information',
        label: 'Provide Information',
        description: `${newlyMissingRequirements.length} requirement(s) still needed.`,
        priority: 'high',
      };
    }

    let incompleteCount = 0;
    let missingDocs: string[] = [];

    for (const { result } of eligibilityResults) {
      if (result.status === 'incomplete') {
        incompleteCount++;
        for (const doc of result.missingDocuments) {
          if (!doc.userHas && doc.document.mandatory) {
            missingDocs.push(doc.document.type);
          }
        }
      }
    }

    if (incompleteCount > 0) {
      return {
        type: 'upload_document',
        label: 'Upload Documents',
        description: `${incompleteCount} scheme(s) still need documents.`,
        priority: 'medium',
        documentType: missingDocs[0],
      };
    }

    return {
      type: 'none',
      label: 'No Action Needed',
      description: 'Your eligibility information is up to date.',
      priority: 'low',
    };
  }
}
