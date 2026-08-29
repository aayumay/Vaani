/**
 * Next Best Action Integrator — Phase 17 Real End-to-End Integration
 * 
 * Wires NextBestActionService into actual product flows.
 * Centralizes recommendation logic so UI components don't duplicate it.
 */

import { router } from 'expo-router';
import type { LanguageCode, RankedScheme, EligibilityResult, MissingDocument, MissingInformation } from '../../types';
import type { NextBestAction, RecommendationContext, UserState, ApplicationState } from './NextBestActionService';
import { nextBestActionService } from './NextBestActionService';
import { progressiveDisclosureService } from './ProgressiveDisclosureService';
import type { DisclosureLevel } from './ProgressiveDisclosureService';

// ─── Integration Context ────────────────────────────────────────────────────────

export interface ActionContext {
  // User state
  hasProfile: boolean;
  location?: string;
  occupation?: string;
  incomeKnown?: boolean;
  
  // Document state
  hasDocuments: string[];
  pendingDocumentId?: string;
  missingDocuments: MissingDocument[];
  
  // Information state
  missingInformation: MissingInformation[];
  
  // Eligibility state
  schemes: RankedScheme[];
  currentScheme?: RankedScheme;
  
  // Application state
  applicationDraft?: {
    id: string;
    missingFields: number;
    missingDocuments: number;
    canSubmit: boolean;
  };
  
  // Data freshness
  hasStaleInformation?: boolean;
  
  // Language
  language: LanguageCode;
}

// ─── Action Integrator ─────────────────────────────────────────────────────────

class NextBestActionIntegrator {
  /**
   * Get the recommended next action based on current context
   */
  getNextAction(context: ActionContext): NextBestAction {
    // Build internal user state
    const userState: UserState = {
      hasDocuments: context.hasDocuments,
      missingDocuments: context.missingDocuments,
      missingInformation: context.missingInformation,
      hasProfile: context.hasProfile,
      location: context.location,
      occupation: context.occupation,
      incomeKnown: context.incomeKnown,
    };

    // Build application state
    const applicationState: ApplicationState | undefined = context.applicationDraft
      ? {
          hasDraft: true,
          draftId: context.applicationDraft.id,
          missingFields: context.applicationDraft.missingFields,
          missingDocuments: context.applicationDraft.missingDocuments,
          canSubmit: context.applicationDraft.canSubmit,
        }
      : undefined;

    // Build recommendation context
    const recommendationContext: RecommendationContext = {
      userState,
      schemes: context.schemes,
      currentScheme: context.currentScheme,
      applicationState,
      pendingDocumentId: context.pendingDocumentId,
      hasStaleInformation: context.hasStaleInformation,
      language: context.language,
    };

    // Get action from service
    return nextBestActionService.getNextAction(recommendationContext);
  }

  /**
   * Get next action with disclosure levels
   */
  getNextActionWithDisclosure(context: ActionContext, level: DisclosureLevel = 1) {
    const action = this.getNextAction(context);
    const disclosure = progressiveDisclosureService.discloseScheme(
      { 
        id: action.relatedScheme?.id || 'unknown',
        name: action.relatedScheme?.name || '',
        status: 'incomplete',
        matchedCount: 0,
        totalCriteria: 0,
        missingSummary: '',
        primaryAction: { type: 'none', label: '', priority: 'medium' }
      },
      level,
      context.language
    );

    return {
      action,
      disclosure,
    };
  }

  /**
   * Navigate to the appropriate screen for an action
   */
  navigateToAction(action: NextBestAction): void {
    switch (action.navigationTarget) {
      case '/documents':
        router.push('/documents');
        break;
      case '/chat':
        router.push('/chat');
        break;
      case '/discover':
        router.push('/discover');
        break;
      case '/actions':
        router.push('/actions');
        break;
      case '/profile':
        router.push('/my-vaani');
        break;
      default:
        if (action.navigationTarget.startsWith('/documents/')) {
          router.push(action.navigationTarget as any);
        } else if (action.navigationTarget.startsWith('/eligibility/')) {
          router.push(action.navigationTarget as any);
        } else if (action.navigationTarget.startsWith('/apply/')) {
          router.push(action.navigationTarget as any);
        } else {
          // Default to home
          router.push('/');
        }
    }
  }

  /**
   * Get localized action label
   */
  getActionLabel(action: NextBestAction, language: LanguageCode): string {
    // Use service's localized action method
    return nextBestActionService.getLocalizedAction(action.action, language);
  }

  /**
   * Get localized action explanation
   */
  getActionExplanation(action: NextBestAction, language: LanguageCode): string {
    switch (language) {
      case 'hi':
        return action.userFacingExplanationHi || action.userFacingExplanation;
      case 'gu':
        return action.userFacingExplanationGu || action.userFacingExplanation;
      default:
        return action.userFacingExplanation;
    }
  }

  /**
   * Get action button props
   */
  getActionButtonProps(action: NextBestAction, language: LanguageCode) {
    return {
      label: this.getActionLabel(action, language),
      onPress: () => this.navigateToAction(action),
      variant: action.priority === 'high' ? 'primary' : 'secondary',
      icon: nextBestActionService.getActionIcon(action.action),
    };
  }

  /**
   * Get all actions for a given context (not just the top one)
   */
  getAllActions(context: ActionContext): NextBestAction[] {
    const actions: NextBestAction[] = [];

    // Check for pending document
    if (context.pendingDocumentId) {
      actions.push({
        action: 'REVIEW_DOCUMENT',
        reason: 'Document processing complete - review extracted information',
        priority: 'high',
        userFacingExplanation: 'Your document is ready for review',
        navigationTarget: `/documents/${context.pendingDocumentId}`,
      });
    }

    // Check for missing documents
    if (context.missingDocuments.length > 0) {
      const mandatory = context.missingDocuments.filter(d => d.document.mandatory);
      if (mandatory.length > 0) {
        actions.push({
          action: 'UPLOAD_DOCUMENT',
          reason: 'This document is required for eligibility',
          priority: 'high',
          userFacingExplanation: `Upload your ${mandatory[0].document.label}`,
          navigationTarget: '/documents',
        });
      }
    }

    // Check for missing information
    if (context.missingInformation.length > 0) {
      const highPriority = context.missingInformation.filter(i => i.priority === 'high');
      if (highPriority.length > 0) {
        actions.push({
          action: 'ASK_FOR_INFORMATION',
          reason: 'This information is needed to check eligibility',
          priority: 'high',
          userFacingExplanation: `Please provide your ${highPriority[0].description}`,
          navigationTarget: '/chat',
        });
      }
    }

    // Check for profile completeness
    if (!context.hasProfile) {
      actions.push({
        action: 'COMPLETE_PROFILE',
        reason: 'Complete your profile to get personalized scheme recommendations',
        priority: 'high',
        userFacingExplanation: 'Complete your profile to discover schemes',
        navigationTarget: '/profile',
      });
    }

    // Check for eligible schemes
    const eligibleSchemes = context.schemes.filter(
      s => s.status === 'eligible' || s.status === 'likely_eligible'
    );
    if (eligibleSchemes.length > 0) {
      actions.push({
        action: 'PREPARE_APPLICATION',
        reason: 'You may be eligible - start preparing your application',
        priority: 'high',
        relatedScheme: {
          id: eligibleSchemes[0].id,
          name: eligibleSchemes[0].name,
        },
        userFacingExplanation: `You're likely eligible for ${eligibleSchemes[0].name}`,
        navigationTarget: '/actions',
      });
    }

    // Check stale information
    if (context.hasStaleInformation) {
      actions.push({
        action: 'REFRESH_STALE_INFORMATION',
        reason: 'Some scheme information may be outdated',
        priority: 'low',
        userFacingExplanation: 'Refresh scheme information for accurate eligibility',
        navigationTarget: '/discover',
      });
    }

    // Sort by priority
    return actions.sort((a, b) => {
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });
  }
}

// ─── Singleton ────────────────────────────────────────────────────────────────

export const nextBestActionIntegrator = new NextBestActionIntegrator();

export default nextBestActionIntegrator;
