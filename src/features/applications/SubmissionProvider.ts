/**
 * Application Submission Provider — Phase 11
 * 
 * Provides abstraction for government benefit application submission.
 * This is the boundary between Vaani and actual government submission systems.
 * 
 * IMPORTANT:
 * - No actual government submission is implemented
 * - Mock submission clearly identifies itself as demo
 * - Production submission requires authorized API integration
 */

import type { ApplicationDraft } from './applicationTypes';

/**
 * Submission result status
 */
export type SubmissionStatus = 
  | 'draft'              // Not submitted
  | 'validation_failed'  // Validation checks failed
  | 'ready'              // Ready for submission (all requirements met)
  | 'submitted'          // Actually submitted (only with real provider)
  | 'mock_demo';         // Demo/mock submission (NOT real)

/**
 * Submission error types
 */
export type SubmissionErrorType = 
  | 'missing_fields'
  | 'missing_documents'
  | 'unverified_documents'
  | 'eligibility_not_met'
  | 'authentication_required'
  | 'provider_unavailable'
  | 'network_error'
  | 'unknown';

/**
 * Submission error
 */
export interface SubmissionError {
  type: SubmissionErrorType;
  message: string;
  fieldId?: string;
  documentType?: string;
}

/**
 * Submission validation result
 */
export interface SubmissionValidation {
  isValid: boolean;
  errors: SubmissionError[];
  warnings: string[];
  missingFields: string[];
  missingDocuments: string[];
  unverifiedDocuments: string[];
}

/**
 * Submission result
 */
export interface SubmissionResult {
  status: SubmissionStatus;
  submissionId?: string;
  submittedAt?: string;
  errors: SubmissionError[];
  warnings: string[];
  isMock: boolean;
  message: string;
}

/**
 * Application submission provider interface
 */
export interface IApplicationSubmissionProvider {
  /** Check if submission is available */
  isAvailable(): Promise<boolean>;
  
  /** Validate application before submission */
  validate(application: ApplicationDraft): Promise<SubmissionValidation>;
  
  /** Submit application */
  submit(application: ApplicationDraft): Promise<SubmissionResult>;
  
  /** Get submission status (if already submitted) */
  getStatus(submissionId: string): Promise<SubmissionResult>;
  
  /** Get provider name */
  getProviderName(): string;
  
  /** Check if this is a mock/demo provider */
  isMock(): boolean;
}

/**
 * Mock submission provider for development
 * Phase 11: This clearly identifies itself as demo
 */
export class MockApplicationSubmissionProvider implements IApplicationSubmissionProvider {
  private readonly PROVIDER_NAME = 'Vaani Demo Submission';
  
  async isAvailable(): Promise<boolean> {
    // Always available in demo mode
    return true;
  }
  
  async validate(application: ApplicationDraft): Promise<SubmissionValidation> {
    const errors: SubmissionError[] = [];
    const warnings: string[] = [];
    const missingFields: string[] = [];
    const missingDocuments: string[] = [];
    const unverifiedDocuments: string[] = [];
    
    // Check required fields
    for (const field of application.fields) {
      if (field.required && (!field.value || field.value === '')) {
        missingFields.push(field.label);
        errors.push({
          type: 'missing_fields',
          message: `Missing required field: ${field.label}`,
          fieldId: field.fieldId,
        });
      }
    }
    
    // Check required documents
    for (const doc of application.requiredDocuments) {
      if (doc.status === 'missing') {
        missingDocuments.push(doc.label);
        errors.push({
          type: 'missing_documents',
          message: `Missing required document: ${doc.label}`,
          documentType: doc.documentType,
        });
      } else if (doc.status !== 'verified') {
        unverifiedDocuments.push(doc.label);
        warnings.push(`${doc.label} is not verified`);
      }
    }
    
    // Warning about draft status
    if (application.status === 'draft' || application.status === 'incomplete') {
      warnings.push('Application is not complete. All required fields and documents should be confirmed.');
    }
    
    // Warning about demo mode
    warnings.push('This is a demo environment. No actual government submission is made.');
    
    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      missingFields,
      missingDocuments,
      unverifiedDocuments,
    };
  }
  
  async submit(application: ApplicationDraft): Promise<SubmissionResult> {
    // First validate
    const validation = await this.validate(application);
    
    if (!validation.isValid) {
      return {
        status: 'validation_failed',
        errors: validation.errors,
        warnings: validation.warnings,
        isMock: true,
        message: 'Application cannot be submitted. Please fix validation errors.',
      };
    }
    
    // Mock successful submission
    const mockSubmissionId = `DEMO-${Date.now()}`;
    
    return {
      status: 'mock_demo',
      submissionId: mockSubmissionId,
      submittedAt: new Date().toISOString(),
      errors: [],
      warnings: [
        '⚠️ DEMO MODE: This is not a real government submission',
        'In production, this would connect to official government APIs',
        'Contact the relevant government department for actual application submission',
      ],
      isMock: true,
      message: 'Demo submission completed (not a real government submission)',
    };
  }
  
  async getStatus(submissionId: string): Promise<SubmissionResult> {
    if (submissionId.startsWith('DEMO-')) {
      return {
        status: 'mock_demo',
        submissionId,
        submittedAt: 'N/A (demo only)',
        errors: [],
        warnings: ['This is a demo submission - no real government submission exists'],
        isMock: true,
        message: 'Demo submission record',
      };
    }
    
    return {
      status: 'draft',
      errors: [{ type: 'unknown', message: 'Submission not found' }],
      warnings: [],
      isMock: true,
      message: 'Submission not found',
    };
  }
  
  getProviderName(): string {
    return this.PROVIDER_NAME;
  }
  
  isMock(): boolean {
    return true;
  }
}

/**
 * Submission provider factory
 */
export function createSubmissionProvider(): IApplicationSubmissionProvider {
  // In production, this would check environment for real provider
  return new MockApplicationSubmissionProvider();
}

// Singleton instance
export const submissionProvider = createSubmissionProvider();
