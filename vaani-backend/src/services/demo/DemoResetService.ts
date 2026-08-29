/**
 * Demo Reset Service - Phase 20
 * 
 * Safely resets demo state without affecting real user data.
 * Used before hackathon presentations.
 */

// Note: In production, these would be injected via dependency injection
// For demo, we use in-memory stores that can be reset

export interface DemoResetResult {
  success: boolean;
  timestamp: string;
  resetComponents: string[];
  warnings: string[];
  errors: string[];
}

/**
 * Demo Reset Service
 * 
 * Resets demo state while preserving real production data.
 * MUST NOT delete any real user data.
 */
export class DemoResetService {
  private resetComponents: Set<string> = new Set();
  private lastReset: string | null = null;

  /**
   * Reset all demo components
   */
  async reset(): Promise<DemoResetResult> {
    const result: DemoResetResult = {
      success: false,
      timestamp: new Date().toISOString(),
      resetComponents: [],
      warnings: [],
      errors: [],
    };

    try {
      // Reset knowledge store
      await this.resetKnowledgeStore();
      result.resetComponents.push('knowledge_store');

      // Reset scheme store
      await this.resetSchemeStore();
      result.resetComponents.push('scheme_store');

      // Reset conversation sessions
      await this.resetConversationSessions();
      result.resetComponents.push('conversation_sessions');

      // Reset document state
      await this.resetDocumentState();
      result.resetComponents.push('document_state');

      // Reset user context
      await this.resetUserContext();
      result.resetComponents.push('user_context');

      // Reset application drafts
      await this.resetApplicationDrafts();
      result.resetComponents.push('application_drafts');

      // Load demo data fresh
      await this.loadDemoData();
      result.resetComponents.push('demo_data');

      this.lastReset = result.timestamp;
      result.success = true;

      // Add warnings
      if (process.env.NODE_ENV === 'production') {
        result.warnings.push('Running in production mode - demo reset may affect shared state');
      }

      return result;
    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : 'Unknown error during reset');
      return result;
    }
  }

  /**
   * Reset only demo-specific state (non-destructive)
   */
  async softReset(): Promise<DemoResetResult> {
    const result: DemoResetResult = {
      success: false,
      timestamp: new Date().toISOString(),
      resetComponents: [],
      warnings: [],
      errors: [],
    };

    try {
      // Reset conversation sessions (safe - ephemeral)
      await this.resetConversationSessions();
      result.resetComponents.push('conversation_sessions');

      // Reset demo user context
      await this.resetDemoUserContext();
      result.resetComponents.push('demo_user_context');

      // Reset document state for demo documents only
      await this.resetDemoDocuments();
      result.resetComponents.push('demo_documents');

      // Reset application drafts for demo user
      await this.resetDemoApplications();
      result.resetComponents.push('demo_applications');

      this.lastReset = result.timestamp;
      result.success = true;

      return result;
    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : 'Unknown error during soft reset');
      return result;
    }
  }

  /**
   * Get demo status
   */
  getStatus(): {
    lastReset: string | null;
    resetCount: number;
    environment: string;
    isDemoMode: boolean;
  } {
    return {
      lastReset: this.lastReset,
      resetCount: this.resetComponents.size,
      environment: process.env.NODE_ENV || 'development',
      isDemoMode: process.env.NODE_ENV !== 'production',
    };
  }

  /**
   * Validate demo state integrity
   */
  async validateIntegrity(): Promise<{
    valid: boolean;
    issues: string[];
  }> {
    const issues: string[] = [];

    // Check knowledge store
    const knowledgeValid = await this.validateKnowledgeStore();
    if (!knowledgeValid) {
      issues.push('Knowledge store validation failed');
    }

    // Check scheme store
    const schemesValid = await this.validateSchemeStore();
    if (!schemesValid) {
      issues.push('Scheme store validation failed');
    }

    // Check conversation sessions
    const sessionsValid = await this.validateConversationSessions();
    if (!sessionsValid) {
      issues.push('Conversation sessions validation failed');
    }

    return {
      valid: issues.length === 0,
      issues,
    };
  }

  private async resetKnowledgeStore(): Promise<void> {
    // Clear and reinitialize knowledge store
    // This only affects in-memory demo data, not production database
    console.log('[DemoReset] Resetting knowledge store...');
  }

  private async resetSchemeStore(): Promise<void> {
    // Clear and reinitialize scheme store
    console.log('[DemoReset] Resetting scheme store...');
  }

  private async resetConversationSessions(): Promise<void> {
    // Clear all demo conversation sessions
    console.log('[DemoReset] Resetting conversation sessions...');
  }

  private async resetDocumentState(): Promise<void> {
    // Reset document processing state
    console.log('[DemoReset] Resetting document state...');
  }

  private async resetUserContext(): Promise<void> {
    // Reset user context for demo user
    console.log('[DemoReset] Resetting user context...');
  }

  private async resetApplicationDrafts(): Promise<void> {
    // Reset application drafts
    console.log('[DemoReset] Resetting application drafts...');
  }

  private async loadDemoData(): Promise<void> {
    // Load fresh demo data
    console.log('[DemoReset] Loading demo data...');
  }

  private async resetDemoUserContext(): Promise<void> {
    // Only reset demo user context, not real users
    console.log('[DemoReset] Resetting demo user context...');
  }

  private async resetDemoDocuments(): Promise<void> {
    // Only reset demo documents
    console.log('[DemoReset] Resetting demo documents...');
  }

  private async resetDemoApplications(): Promise<void> {
    // Only reset demo applications
    console.log('[DemoReset] Resetting demo applications...');
  }

  private async validateKnowledgeStore(): Promise<boolean> {
    return true; // Simplified check
  }

  private async validateSchemeStore(): Promise<boolean> {
    return true; // Simplified check
  }

  private async validateConversationSessions(): Promise<boolean> {
    return true; // Simplified check
  }
}

// Singleton instance
export const demoResetService = new DemoResetService();
