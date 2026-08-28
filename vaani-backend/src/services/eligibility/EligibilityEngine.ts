import {
  Scheme,
  UserContext,
  EligibilityResult,
  EligibilityStatus,
  EvaluatedRule,
  MissingInformation,
  MissingDocument,
  EligibilityCondition,
  RuleGroup,
  EligibilityRule,
  RequiredDocument,
  TrustLevel,
  VerificationStatus,
} from '../../types';

export class EligibilityEngine {
  /**
   * Evaluate a user's eligibility for a specific scheme
   */
  evaluate(scheme: Scheme, user: UserContext): EligibilityResult {
    const startTime = Date.now();
    
    // Evaluate all criteria
    const allMatched: EvaluatedRule[] = [];
    const allFailed: EvaluatedRule[] = [];
    const missingInfo: MissingInformation[] = [];
    const missingDocs: MissingDocument[] = [];
    
    for (const criteria of scheme.eligibilityCriteria) {
      const criteriaResult = this.evaluateCriteria(criteria, user);
      allMatched.push(...criteriaResult.matched);
      allFailed.push(...criteriaResult.failed);
      missingInfo.push(...criteriaResult.missingInfo);
    }
    
    // Evaluate required documents
    for (const required of scheme.requiredDocuments) {
      const docStatus = this.evaluateDocument(required, user);
      missingDocs.push(docStatus);
    }
    
    // Determine overall status
    const status = this.determineStatus(allFailed, missingInfo, missingDocs);
    
    // Calculate score
    const score = this.calculateScore(allMatched, allFailed, missingInfo, missingDocs);
    
    // Check freshness
    const freshnessStatus = this.checkFreshness(scheme.lastVerified);
    
    return {
      schemeId: scheme.id,
      schemeName: scheme.name,
      status,
      score,
      matchedCriteria: allMatched,
      failedCriteria: allFailed,
      missingInformation: missingInfo,
      missingDocuments: missingDocs,
      sourceTrust: scheme.officialSource.sourceType === 'government' ? 'official' : 
                   scheme.officialSource.sourceType === 'demo' ? 'demo' : 'verified',
      freshnessStatus,
      evaluatedAt: new Date().toISOString(),
    };
  }

  /**
   * Evaluate a single criteria group
   */
  private evaluateCriteria(
    criteria: { id: string; description: string; rules: EligibilityRule[] },
    user: UserContext
  ): { matched: EvaluatedRule[]; failed: EvaluatedRule[]; missingInfo: MissingInformation[] } {
    const matched: EvaluatedRule[] = [];
    const failed: EvaluatedRule[] = [];
    const missingInfo: MissingInformation[] = [];
    
    for (const rule of criteria.rules) {
      const result = this.evaluateRule(rule, user);
      
      if (result.passed) {
        matched.push(result);
      } else if (result.reason === 'missing') {
        missingInfo.push({
          field: this.extractFieldFromRule(rule),
          description: this.extractDescriptionFromRule(rule) || `${this.extractFieldFromRule(rule)} information is required`,
          priority: 'high',
        });
      } else {
        failed.push(result);
      }
    }
    
    return { matched, failed, missingInfo };
  }

  /**
   * Evaluate a single rule (condition or group)
   */
  private evaluateRule(rule: EligibilityRule, user: UserContext): EvaluatedRule {
    if ('type' in rule && (rule.type === 'AND' || rule.type === 'OR')) {
      return this.evaluateRuleGroup(rule as RuleGroup, user);
    } else {
      return this.evaluateCondition(rule as EligibilityCondition, user);
    }
  }

  /**
   * Evaluate a rule group (AND/OR)
   */
  private evaluateRuleGroup(group: RuleGroup, user: UserContext): EvaluatedRule {
    const results = group.conditions.map(c => this.evaluateCondition(c, user));
    
    const allPassed = results.every(r => r.passed);
    const anyPassed = results.some(r => r.passed);
    const missingFields = results.filter(r => r.reason === 'missing').map(r => r.rule.field);
    
    let passed: boolean;
    let reason: string | undefined;
    
    if (group.type === 'AND') {
      passed = allPassed;
      if (missingFields.length > 0) {
        reason = 'missing';
      } else if (!allPassed) {
        reason = 'Some conditions not met';
      }
    } else {
      // OR group - passes if any condition passes
      passed = anyPassed;
      if (missingFields.length === results.length) {
        reason = 'missing';
      } else if (!anyPassed) {
        reason = 'No conditions met';
      }
    }
    
    return {
      rule: {
        type: group.type,
        conditions: group.conditions,
        description: `Group (${group.type})`,
      } as unknown as EligibilityCondition,
      passed,
      actualValue: results.map(r => ({ field: r.rule.field, passed: r.passed })),
      reason,
    };
  }

  /**
   * Evaluate a single condition
   */
  private evaluateCondition(condition: EligibilityCondition, user: UserContext): EvaluatedRule {
    const { field, operator, value, description } = condition;
    const actualValue = this.getFieldValue(user, field);
    
    // Check if field exists
    if (operator === 'exists') {
      const exists = actualValue !== undefined && actualValue !== null;
      return {
        rule: condition,
        passed: exists === (value === true),
        actualValue: exists,
        reason: exists ? undefined : 'missing',
      };
    }
    
    if (operator === 'not_exists') {
      const exists = actualValue !== undefined && actualValue !== null;
      return {
        rule: condition,
        passed: exists === (value === false),
        actualValue: exists,
      };
    }
    
    // If value is missing and it's required
    if (actualValue === undefined || actualValue === null) {
      return {
        rule: condition,
        passed: false,
        actualValue: undefined,
        reason: 'missing',
      };
    }
    
    // Evaluate based on operator
    const passed = this.compareValues(actualValue, operator, value);
    
    return {
      rule: condition,
      passed,
      actualValue,
      reason: passed ? undefined : 'Condition not met',
    };
  }

  /**
   * Get field value from user context using dot notation
   */
  private getFieldValue(user: UserContext, field: string): unknown {
    const parts = field.split('.');
    
    if (parts[0] === 'education' && user.education) {
      const eduField = parts[1];
      if (eduField === 'level') return user.education.level;
      if (eduField === 'classGrade') return user.education.classGrade;
      if (eduField === 'institution') return user.education.institution;
      if (eduField === 'board') return user.education.board;
    }
    
    if (parts[0] === 'location' && user.location) {
      const locField = parts[1];
      if (locField === 'state') return user.location.state;
      if (locField === 'district') return user.location.district;
      if (locField === 'areaType') return user.location.areaType;
    }
    
    if (parts[0] === 'family') {
      if (parts[1] === 'income') {
        // Sum all family member incomes
        const selfIncome = user.family.find(m => m.relation === 'self')?.annualIncomeINR;
        return selfIncome;
      }
    }
    
    if (parts[0] === 'documents') {
      const docType = parts[1];
      const doc = user.documents.find(d => d.type === docType);
      return doc ? { status: doc.status, verified: doc.verified } : undefined;
    }
    
    if (parts[0] === 'occupation') return user.occupation;
    if (parts[0] === 'age') return user.age;
    
    // Direct user fields
    const directValue = (user as unknown as Record<string, unknown>)[field];
    if (directValue !== undefined) return directValue;
    
    return undefined;
  }

  /**
   * Compare values based on operator
   */
  private compareValues(actual: unknown, operator: string, expected: unknown): boolean {
    switch (operator) {
      case 'eq':
        return actual === expected;
      
      case 'neq':
        return actual !== expected;
      
      case 'gt':
        return typeof actual === 'number' && typeof expected === 'number' && actual > expected;
      
      case 'gte':
        return typeof actual === 'number' && typeof expected === 'number' && actual >= expected;
      
      case 'lt':
        return typeof actual === 'number' && typeof expected === 'number' && actual < expected;
      
      case 'lte':
        return typeof actual === 'number' && typeof expected === 'number' && actual <= expected;
      
      case 'in':
        if (Array.isArray(expected)) return expected.includes(actual);
        if (typeof expected === 'string' && typeof actual === 'string') {
          return expected.toLowerCase().split(',').map(s => s.trim()).includes(actual.toLowerCase());
        }
        return false;
      
      case 'not_in':
        if (Array.isArray(expected)) return !expected.includes(actual);
        if (typeof expected === 'string' && typeof actual === 'string') {
          return !expected.toLowerCase().split(',').map(s => s.trim()).includes(actual.toLowerCase());
        }
        return true;
      
      case 'contains':
        if (typeof actual === 'string' && typeof expected === 'string') {
          return actual.toLowerCase().includes(expected.toLowerCase());
        }
        return false;
      
      default:
        return false;
    }
  }

  /**
   * Evaluate required documents
   */
  private evaluateDocument(required: RequiredDocument, user: UserContext): MissingDocument {
    const userDoc = user.documents.find(d => d.type === required.type);
    
    if (!userDoc) {
      return {
        document: required,
        userHas: false,
        verified: false,
        status: 'missing',
      };
    }
    
    return {
      document: required,
      userHas: true,
      verified: userDoc.verified,
      status: userDoc.expiryDate && new Date(userDoc.expiryDate) < new Date() ? 'expired' : 
             userDoc.verified ? 'present' : 'unverified',
    };
  }

  /**
   * Determine overall eligibility status
   */
  private determineStatus(
    failedCriteria: EvaluatedRule[],
    missingInfo: MissingInformation[],
    missingDocs: MissingDocument[]
  ): EligibilityStatus {
    // If any hard criteria failed (not missing, but explicitly failed)
    const hardFailures = failedCriteria.filter(f => f.reason !== 'missing');
    
    if (hardFailures.length > 0) {
      // Check if the failure is critical
      return 'not_eligible';
    }
    
    // Check for missing information
    const highPriorityMissing = missingInfo.filter(m => m.priority === 'high');
    const mandatoryDocsMissing = missingDocs.filter(d => d.document.mandatory && !d.userHas);
    
    if (highPriorityMissing.length > 0 || mandatoryDocsMissing.length > 0) {
      return 'incomplete';
    }
    
    // If all criteria passed and no missing info
    if (failedCriteria.length === 0 && missingInfo.length === 0 && missingDocs.filter(d => !d.verified).length === 0) {
      return 'eligible';
    }
    
    // Some criteria passed but maybe some missing
    if (failedCriteria.length === 0) {
      return 'likely_eligible';
    }
    
    return 'unknown';
  }

  /**
   * Calculate eligibility score (0-1)
   */
  private calculateScore(
    matched: EvaluatedRule[],
    failed: EvaluatedRule[],
    missingInfo: MissingInformation[],
    missingDocs: MissingDocument[]
  ): number {
    const totalCriteria = matched.length + failed.length;
    
    if (totalCriteria === 0) {
      // No criteria to evaluate
      if (missingInfo.length > 0 || missingDocs.filter(d => d.document.mandatory).length > 0) {
        return 0.3; // Incomplete
      }
      return 0.5; // Unknown
    }
    
    // Base score from matched criteria
    const matchedRatio = matched.length / totalCriteria;
    
    // Penalty for missing information
    const missingPenalty = missingInfo.length * 0.05;
    
    // Penalty for missing mandatory documents
    const docPenalty = missingDocs.filter(d => d.document.mandatory && !d.userHas).length * 0.1;
    
    // Penalty for unverified documents (if we have them)
    const unverifiedPenalty = missingDocs.filter(d => d.userHas && !d.verified).length * 0.03;
    
    const score = Math.max(0, matchedRatio - missingPenalty - docPenalty - unverifiedPenalty);
    
    return Math.round(score * 100) / 100;
  }

  /**
   * Check if scheme information is stale
   */
  private checkFreshness(lastVerified: string): VerificationStatus {
    const verifiedDate = new Date(lastVerified);
    const now = new Date();
    const daysSinceVerification = Math.floor((now.getTime() - verifiedDate.getTime()) / (1000 * 60 * 60 * 24));
    
    if (daysSinceVerification > 180) {
      return 'stale';
    }
    if (daysSinceVerification > 90) {
      return 'pending'; // Should verify soon
    }
    return 'verified';
  }

  /**
   * Extract field name from rule for missing info
   */
  private extractFieldFromRule(rule: EligibilityRule): string {
    if ('field' in rule) {
      return (rule as EligibilityCondition).field;
    }
    if ('type' in rule && 'conditions' in rule) {
      const group = rule as RuleGroup;
      if (group.conditions.length > 0) {
        return this.extractFieldFromRule(group.conditions[0]);
      }
    }
    return 'unknown';
  }

  /**
   * Extract description from rule
   */
  private extractDescriptionFromRule(rule: EligibilityRule): string | undefined {
    if ('description' in rule) {
      return (rule as EligibilityCondition).description;
    }
    if ('type' in rule && 'conditions' in rule) {
      const group = rule as RuleGroup;
      if (group.conditions.length > 0 && 'description' in group.conditions[0]) {
        return (group.conditions[0] as EligibilityCondition).description;
      }
    }
    return undefined;
  }
}
