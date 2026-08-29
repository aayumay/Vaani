/**
 * ApplicationStore — manages application drafts
 * 
 * Phase 11: Enhanced with document integration and eligibility tracking
 */

import type {
  ApplicationDraft,
  ApplicationField,
  ApplicationStatus,
  ApplicationDocumentRequirement,
  FieldSource,
  ApplicationEligibilitySummary,
  EligibilityChange,
} from './applicationTypes';

type ApplicationListener = (applications: ApplicationDraft[]) => void;

class ApplicationStore {
  private _applications: ApplicationDraft[] = [];
  private _listeners: ApplicationListener[] = [];

  /**
   * Get all application drafts
   */
  getApplications(): ApplicationDraft[] {
    return [...this._applications];
  }

  /**
   * Get a single application by ID
   */
  getApplication(id: string): ApplicationDraft | undefined {
    return this._applications.find(a => a.id === id);
  }

  /**
   * Get applications by status
   */
  getApplicationsByStatus(status: ApplicationStatus): ApplicationDraft[] {
    return this._applications.filter(a => a.status === status);
  }

  /**
   * Create a new application draft
   */
  createApplication(
    schemeId: string,
    schemeName: string,
    fields: ApplicationField[],
    requiredDocuments: ApplicationDocumentRequirement[]
  ): string {
    const id = `app_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const now = new Date().toISOString();
    
    const missingFields = fields
      .filter(f => f.required && (!f.value || f.value === ''))
      .map(f => f.label);

    const hasUnverifiedDocs = requiredDocuments.some(d => d.status !== 'verified');

    let status: ApplicationStatus = 'draft';
    if (missingFields.length === 0 && !hasUnverifiedDocs) {
      status = 'ready_for_review';
    } else if (missingFields.length > 0 || hasUnverifiedDocs) {
      status = 'incomplete';
    }

    const draft: ApplicationDraft = {
      id,
      schemeId,
      schemeName,
      userId: 'current-user',
      status,
      fields,
      missingFields,
      requiredDocuments,
      createdAt: now,
      updatedAt: now,
      warnings: [],
    };

    this._applications.push(draft);
    this._notify();
    return id;
  }

  /**
   * Update a field value
   */
  updateField(applicationId: string, fieldId: string, value: string): boolean {
    const app = this._applications.find(a => a.id === applicationId);
    if (!app) return false;

    const field = app.fields.find(f => f.fieldId === fieldId);
    if (!field || !field.editable) return false;

    field.value = value;
    field.lastUpdated = new Date().toISOString();
    app.updatedAt = new Date().toISOString();
    this._recalculateStatus(app);
    this._notify();
    return true;
  }

  /**
   * Phase 11: Update field with source attribution
   */
  updateFieldWithSource(
    applicationId: string,
    fieldId: string,
    value: string,
    source: FieldSource,
    sourceDescription: string,
    documentId?: string
  ): boolean {
    const app = this._applications.find(a => a.id === applicationId);
    if (!app) return false;

    const field = app.fields.find(f => f.fieldId === fieldId);
    if (!field || !field.editable) return false;

    const previousValue = field.value;
    field.value = value;
    field.source = source;
    field.sourceDescription = sourceDescription;
    field.documentId = documentId;
    field.lastUpdated = new Date().toISOString();
    
    app.updatedAt = new Date().toISOString();
    this._recalculateStatus(app);
    this._notify();
    
    return true;
  }

  /**
   * Phase 11: Update eligibility summary
   */
  updateEligibility(
    applicationId: string,
    eligibility: ApplicationEligibilitySummary,
    changes?: EligibilityChange[]
  ): boolean {
    const app = this._applications.find(a => a.id === applicationId);
    if (!app) return false;

    app.eligibility = eligibility;
    if (changes) {
      app.eligibilityChanges = [...(app.eligibilityChanges || []), ...changes];
    }
    app.updatedAt = new Date().toISOString();
    this._notify();
    return true;
  }

  /**
   * Phase 11: Add submission warning
   */
  addSubmissionWarning(applicationId: string, warning: string): boolean {
    const app = this._applications.find(a => a.id === applicationId);
    if (!app) return false;

    if (!app.submissionWarnings) {
      app.submissionWarnings = [];
    }
    if (!app.submissionWarnings.includes(warning)) {
      app.submissionWarnings.push(warning);
      app.updatedAt = new Date().toISOString();
      this._notify();
    }
    return true;
  }

  /**
   * Update application status
   */
  updateStatus(applicationId: string, status: ApplicationStatus): boolean {
    const app = this._applications.find(a => a.id === applicationId);
    if (!app) return false;

    app.status = status;
    app.updatedAt = new Date().toISOString();
    this._notify();
    return true;
  }

  /**
   * Add or update a warning
   */
  addWarning(applicationId: string, warning: string): boolean {
    const app = this._applications.find(a => a.id === applicationId);
    if (!app) return false;

    if (!app.warnings.includes(warning)) {
      app.warnings.push(warning);
      app.updatedAt = new Date().toISOString();
      this._notify();
    }
    return true;
  }

  /**
   * Remove an application draft
   */
  removeApplication(id: string): boolean {
    const index = this._applications.findIndex(a => a.id === id);
    if (index === -1) return false;

    this._applications.splice(index, 1);
    this._notify();
    return true;
  }

  /**
   * Get applications needing attention
   */
  getNeedsAttention(): ApplicationDraft[] {
    return this._applications.filter(a =>
      a.status === 'incomplete' || a.status === 'draft'
    );
  }

  /**
   * Get applications in progress
   */
  getInProgress(): ApplicationDraft[] {
    return this._applications.filter(a =>
      a.status === 'draft' || 
      a.status === 'incomplete' || 
      a.status === 'ready_for_review' ||
      a.status === 'ready_to_submit'
    );
  }

  /**
   * Get completed applications
   */
  getCompleted(): ApplicationDraft[] {
    return this._applications.filter(a => a.status === 'submitted');
  }

  /**
   * Subscribe to changes
   */
  subscribe(listener: ApplicationListener): () => void {
    this._listeners.push(listener);
    listener(this._applications);
    return () => {
      this._listeners = this._listeners.filter(l => l !== listener);
    };
  }

  /**
   * Clear all applications
   */
  clear(): void {
    this._applications = [];
    this._notify();
  }

  private _recalculateStatus(app: ApplicationDraft): void {
    const missingFields = app.fields
      .filter(f => f.required && (!f.value || f.value === ''))
      .map(f => f.label);

    const hasUnverifiedDocs = app.requiredDocuments.some(d => d.status !== 'verified');

    app.missingFields = missingFields;

    if (missingFields.length === 0 && !hasUnverifiedDocs) {
      app.status = 'ready_for_review';
    } else if (missingFields.length > 0 || hasUnverifiedDocs) {
      app.status = 'incomplete';
    } else {
      app.status = 'draft';
    }
  }

  private _notify(): void {
    this._listeners.forEach(l => l([...this._applications]));
  }
}

/** Singleton instance */
export const applicationStore = new ApplicationStore();
