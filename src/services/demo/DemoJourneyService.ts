/**
 * Demo Journey Service - Phase 14
 * 
 * Orchestrates the complete user journey for hackathon demo:
 * Voice → Intent → Eligibility → Documents → Confirmation → Eligibility Change
 * 
 * This service manages state transitions and coordinates between
 * existing services without replacing real implementations.
 */

import { router } from 'expo-router';
import { documentStore } from '../../features/documents';
import { applicationStore } from '../../features/applications';
import { userContextService } from '../context/UserContextService';
import { languageService } from '../language/LanguageService';
import { offlineManager } from '../network/OfflineManager';
import type { LanguageCode, IntentType } from '../../types';
import type { RankedScheme } from '../../types/eligibility';

// Journey states
export type JourneyState = 
  | 'idle'
  | 'speaking'
  | 'processing'
  | 'intent_detected'
  | 'eligibility_shown'
  | 'document_needed'
  | 'document_uploading'
  | 'document_processing'
  | 'document_review'
  | 'confirming'
  | 'eligibility_changing'
  | 'application_preparing'
  | 'complete';

export interface JourneyStep {
  state: JourneyState;
  timestamp: Date;
  data?: Record<string, unknown>;
  error?: string;
}

export interface JourneyContext {
  currentState: JourneyState;
  steps: JourneyStep[];
  detectedLanguage?: LanguageCode;
  detectedIntent?: IntentType;
  selectedScheme?: RankedScheme;
  currentDocumentId?: string;
  eligibilityBefore?: Record<string, unknown>;
  eligibilityAfter?: Record<string, unknown>;
  pendingActions: string[];
}

class DemoJourneyService {
  private context: JourneyContext = {
    currentState: 'idle',
    steps: [],
    pendingActions: [],
  };

  private listeners: Set<(ctx: JourneyContext) => void> = new Set();

  /**
   * Subscribe to journey state changes
   */
  subscribe(listener: (ctx: JourneyContext) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Notify all listeners of state change
   */
  private notify(): void {
    this.listeners.forEach(listener => listener({ ...this.context }));
  }

  /**
   * Transition to a new state
   */
  private transition(state: JourneyState, data?: Record<string, unknown>): void {
    const step: JourneyStep = {
      state,
      timestamp: new Date(),
      data,
    };

    this.context.steps.push(step);
    this.context.currentState = state;
    this.notify();
  }

  /**
   * Start a new journey
   */
  startJourney(): void {
    this.context = {
      currentState: 'idle',
      steps: [],
      pendingActions: [],
    };
    this.notify();
  }

  /**
   * Handle voice input received
   */
  onVoiceInput(text: string, language: LanguageCode): void {
    // Detect language using existing LanguageService
    const detection = languageService.detect(text);
    this.context.detectedLanguage = detection.primaryLanguage;

    this.transition('processing', { text, language: detection.primaryLanguage });
  }

  /**
   * Handle intent detected from user query
   */
  onIntentDetected(intent: IntentType, data?: Record<string, unknown>): void {
    this.context.detectedIntent = intent;
    this.transition('intent_detected', { intent, ...data });
  }

  /**
   * Handle eligibility information being shown
   */
  onEligibilityShown(schemes: RankedScheme[], selectedScheme?: RankedScheme): void {
    this.context.selectedScheme = selectedScheme;
    this.transition('eligibility_shown', { 
      schemeCount: schemes.length,
      selectedSchemeId: selectedScheme?.id,
    });

    // Determine if documents are needed
    if (selectedScheme?.eligibilityResult) {
      const missingDocs = selectedScheme.eligibilityResult.missingDocuments || [];
      if (missingDocs.length > 0) {
        this.context.pendingActions.push('upload_document');
        this.transition('document_needed', { 
          missingDocuments: missingDocs.map(d => d.document.type)
        });
      }
    }
  }

  /**
   * Handle document upload initiated
   */
  onDocumentUploadStart(documentType: string): void {
    this.transition('document_uploading', { documentType });
  }

  /**
   * Handle document processing
   */
  onDocumentProcessing(documentId: string): void {
    this.context.currentDocumentId = documentId;
    this.transition('document_processing', { documentId });
  }

  /**
   * Handle document ready for review
   */
  onDocumentReviewReady(documentId: string): void {
    this.context.currentDocumentId = documentId;
    this.transition('document_review', { documentId });
    
    // Navigate to review screen
    router.push(`/documents/${documentId}`);
  }

  /**
   * Handle confirmation started
   */
  async onConfirmStart(): Promise<void> {
    // Store current eligibility state before confirmation
    if (this.context.selectedScheme) {
      this.context.eligibilityBefore = {
        schemeId: this.context.selectedScheme.id,
        status: this.context.selectedScheme.status,
        matchedCount: this.context.selectedScheme.matchedCount,
        totalCriteria: this.context.selectedScheme.totalCriteria,
      };
    }

    this.transition('confirming', { 
      documentId: this.context.currentDocumentId 
    });
  }

  /**
   * Handle eligibility change after document confirmation
   */
  async onEligibilityChange(
    documentId: string,
    newEligibility: Record<string, unknown>
  ): Promise<void> {
    this.transition('eligibility_changing', { documentId });

    // Update the scheme eligibility
    if (this.context.selectedScheme) {
      this.context.eligibilityAfter = newEligibility;
      
      // Update the scheme in context
      this.context.selectedScheme = {
        ...this.context.selectedScheme,
        ...(newEligibility as Partial<RankedScheme>),
      };
    }

    // Add next action
    this.context.pendingActions.push('review_changes');

    this.transition('complete', { 
      eligibilityChanged: true,
      changes: this.compareEligibility()
    });
  }

  /**
   * Compare before and after eligibility states
   */
  private compareEligibility(): {
    newlyMatched: string[];
    newlyUnmatched: string[];
    statusChanged: boolean;
  } {
    const before = this.context.eligibilityBefore || {};
    const after = this.context.eligibilityAfter || {};

    const newlyMatched: string[] = [];
    const newlyUnmatched: string[] = [];
    const statusChanged = before.status !== after.status;

    // Check if matched count increased
    const beforeMatched = (before.matchedCount as number) || 0;
    const afterMatched = (after.matchedCount as number) || 0;

    if (afterMatched > beforeMatched) {
      newlyMatched.push('eligibility_criteria');
    } else if (afterMatched < beforeMatched) {
      newlyUnmatched.push('eligibility_criteria');
    }

    return { newlyMatched, newlyUnmatched, statusChanged };
  }

  /**
   * Handle application preparation requested
   */
  onPrepareApplication(schemeId: string): void {
    this.transition('application_preparing', { schemeId });

    // Create application draft using existing ApplicationStore
    const draftId = applicationStore.createApplication(
      schemeId,
      this.context.selectedScheme?.name || 'Unknown Scheme',
      [],  // empty fields
      []   // empty required documents
    );

    this.transition('complete', { applicationDraft: draftId });
  }

  /**
   * Handle navigation to document upload
   */
  navigateToDocumentUpload(documentType?: string): void {
    // Store the required document type in context
    if (documentType) {
      this.context.pendingActions = this.context.pendingActions.filter(
        a => a !== 'upload_document'
      );
    }
    
    router.push('/documents');
  }

  /**
   * Handle navigation to eligibility detail
   */
  navigateToEligibilityDetail(schemeId: string): void {
    router.push(`/eligibility/${schemeId}`);
  }

  /**
   * Handle navigation to application
   */
  navigateToApplication(applicationId: string): void {
    router.push(`/apply/${applicationId}`);
  }

  /**
   * Get current journey context
   */
  getContext(): JourneyContext {
    return { ...this.context };
  }

  /**
   * Get recommended next action based on current state
   */
  getRecommendedAction(): {
    action: string;
    label: string;
    labelHi: string;
    labelGu: string;
    urgency: 'high' | 'medium' | 'low';
    route?: string;
  } | null {
    switch (this.context.currentState) {
      case 'idle':
        return {
          action: 'start_conversation',
          label: 'Ask Vaani',
          labelHi: 'वाणी से पूछें',
          labelGu: 'વાણી પાસે પૂછો',
          urgency: 'high',
          route: '/',
        };

      case 'document_needed':
        const missingDoc = this.context.selectedScheme?.eligibilityResult?.missingDocuments?.[0];
        return {
          action: 'upload_document',
          label: `Upload ${missingDoc?.document.label || 'Document'}`,
          labelHi: `${missingDoc?.document.label || 'दस्तावेज़'} अपलोड करें`,
          labelGu: `${missingDoc?.document.label || 'દસ્તાવેજ'} અપલોડ કરો`,
          urgency: 'high',
          route: '/documents',
        };

      case 'document_review':
        return {
          action: 'review_document',
          label: 'Review Document',
          labelHi: 'दस्तावेज़ देखें',
          labelGu: 'દસ્તાવેજ તપાસો',
          urgency: 'high',
          route: `/documents/${this.context.currentDocumentId}`,
        };

      case 'complete':
        if (this.context.eligibilityAfter) {
          return {
            action: 'prepare_application',
            label: 'Prepare Application',
            labelHi: 'आवेदन तैयार करें',
            labelGu: 'અરજી તૈયાર કરો',
            urgency: 'high',
            route: '/actions',
          };
        }
        return null;

      default:
        return null;
    }
  }

  /**
   * Get eligibility change summary for display
   */
  getEligibilityChangeSummary(): {
    title: string;
    titleHi: string;
    titleGu: string;
    beforeState: string;
    afterState: string;
    newlyMatched: string[];
    newlyUnmatched: string[];
    statusChanged: boolean;
    nextAction: string;
    nextActionHi: string;
    nextActionGu: string;
  } | null {
    if (!this.context.eligibilityBefore || !this.context.eligibilityAfter) {
      return null;
    }

    const comparison = this.compareEligibility();

    const beforeStatus = (this.context.eligibilityBefore.status as string) || 'unknown';
    const afterStatus = (this.context.eligibilityAfter.status as string) || 'unknown';

    // Determine titles based on status change
    let title = 'Eligibility Updated';
    let titleHi = 'पात्रता अपडेट';
    let titleGu = 'પાત્રતા અપડેટ';

    if (afterStatus === 'eligible') {
      title = 'You Are Now Eligible!';
      titleHi = 'अब आप पात्र हैं!';
      titleGu = 'હવે તમે પાત્ર છો!';
    } else if (afterStatus === 'likely_eligible') {
      title = 'Eligibility Improved';
      titleHi = 'पात्रता में सुधार';
      titleGu = 'પાત્રતામાં સુધારો';
    }

    return {
      title,
      titleHi,
      titleGu,
      beforeState: beforeStatus.replace(/_/g, ' '),
      afterState: afterStatus.replace(/_/g, ' '),
      newlyMatched: comparison.newlyMatched,
      newlyUnmatched: comparison.newlyUnmatched,
      statusChanged: comparison.statusChanged,
      nextAction: 'Prepare Application',
      nextActionHi: 'आवेदन तैयार करें',
      nextActionGu: 'અરજી તૈયાર કરો',
    };
  }

  /**
   * Get network status for journey
   */
  isOnline(): boolean {
    return offlineManager.isOnline();
  }

  /**
   * Check if journey can proceed
   */
  canProceed(): boolean {
    // Can't proceed if offline and need network
    if (!this.isOnline() && 
        ['processing', 'document_uploading', 'document_processing'].includes(this.context.currentState)) {
      return false;
    }
    return true;
  }

  /**
   * Reset journey to idle
   */
  reset(): void {
    this.context = {
      currentState: 'idle',
      steps: [],
      pendingActions: [],
    };
    this.notify();
  }
}

// Singleton instance
export const demoJourneyService = new DemoJourneyService();

export default demoJourneyService;
