/**
 * Audit Service - Phase 15
 * 
 * Production-ready audit trail for security-sensitive actions.
 * Structured logging with correlation IDs.
 */

export type AuditEventType =
  // Authentication
  | 'AUTH_LOGIN'
  | 'AUTH_LOGOUT'
  | 'AUTH_TOKEN_REFRESH'
  | 'AUTH_TOKEN_INVALID'
  | 'AUTH_PERMISSION_DENIED'
  // Documents
  | 'DOCUMENT_UPLOADED'
  | 'DOCUMENT_PROCESSED'
  | 'DOCUMENT_EXTRACTION_CONFIRMED'
  | 'DOCUMENT_EXTRACTION_REJECTED'
  | 'DOCUMENT_DELETED'
  // User Context
  | 'CONTEXT_FIELD_ADDED'
  | 'CONTEXT_FIELD_UPDATED'
  | 'CONTEXT_FIELD_DELETED'
  | 'CONTEXT_VERIFIED'
  // Eligibility
  | 'ELIGIBILITY_EVALUATED'
  | 'ELIGIBILITY_CHANGED'
  // Applications
  | 'APPLICATION_DRAFT_CREATED'
  | 'APPLICATION_DRAFT_UPDATED'
  | 'APPLICATION_SUBMITTED'
  | 'APPLICATION_COMPLETED'
  // Admin
  | 'ADMIN_SOURCE_ADDED'
  | 'ADMIN_SOURCE_REMOVED'
  | 'ADMIN_KNOWLEDGE_REFRESHED'
  | 'ADMIN_KNOWLEDGE_CONFLICT_DETECTED'
  | 'ADMIN_USER_BLOCKED'
  | 'ADMIN_USER_DELETED';

export interface AuditEvent {
  eventType: AuditEventType | undefined;
  timestamp: string;
  correlationId: string;
  userId?: string;
  userIp?: string;
  userAgent?: string;
  resourceType?: string;
  resourceId?: string;
  action: string | undefined;
  outcome: 'success' | 'failure' | 'warning' | undefined;
  details?: Record<string, unknown>;
  errorCode?: string;
  durationMs?: number;
}

/**
 * Audit Service - Phase 15
 * 
 * Secure, structured audit logging.
 * NEVER logs: passwords, tokens, API keys, document contents, sensitive extracted values.
 */
export class AuditService {
  private static instance: AuditService;
  private eventBuffer: AuditEvent[] = [];
  private flushInterval: ReturnType<typeof setInterval> | null = null;
  private correlationIdCounter = 0;

  private constructor() {
    // Start periodic flush
    this.flushInterval = setInterval(() => {
      this.flush();
    }, 5000);
  }

  static getInstance(): AuditService {
    if (!AuditService.instance) {
      AuditService.instance = new AuditService();
    }
    return AuditService.instance;
  }

  /**
   * Generate a new correlation ID for a request
   */
  generateCorrelationId(): string {
    const timestamp = Date.now().toString(36);
    const counter = (++this.correlationIdCounter % 10000).toString(36).padStart(4, '0');
    return `audit_${timestamp}_${counter}`;
  }

  /**
   * Log an audit event
   */
  log(event: Partial<AuditEvent>): void {
    const auditEvent: AuditEvent = {
      eventType: undefined,
      action: undefined,
      outcome: undefined,
      ...event,
      timestamp: new Date().toISOString(),
      correlationId: event.correlationId || this.generateCorrelationId(),
    };

    // Sanitize sensitive data from details
    if (auditEvent.details) {
      auditEvent.details = this.sanitizeDetails(auditEvent.details);
    }

    // Buffer the event
    this.eventBuffer.push(auditEvent);

    // Log to console in structured format
    this.logToConsole(auditEvent);

    // Flush if buffer is large
    if (this.eventBuffer.length >= 100) {
      this.flush();
    }
  }

  /**
   * Sanitize sensitive data from event details
   */
  private sanitizeDetails(details: Record<string, unknown>): Record<string, unknown> {
    const sensitiveKeys = [
      'password', 'token', 'apikey', 'api_key', 'secret', 'authorization',
      'content', 'base64', 'data', 'extracted_value', 'document_content',
      'name', 'email', 'phone', 'address', 'aadhaar', 'pan',
    ];

    const sanitized: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(details)) {
      const lowerKey = key.toLowerCase();

      // Check if key is sensitive
      const isSensitive = sensitiveKeys.some(sk => lowerKey.includes(sk));

      if (isSensitive) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof value === 'object' && value !== null) {
        sanitized[key] = this.sanitizeDetails(value as Record<string, unknown>);
      } else {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }

  /**
   * Log event to console in structured format
   */
  private logToConsole(event: AuditEvent): void {
    const logEntry = {
      level: event.outcome === 'failure' ? 'error' : event.outcome === 'warning' ? 'warn' : 'info',
      component: 'AuditService',
      ...event,
    };

    if (logEntry.level === 'error') {
      console.error(JSON.stringify(logEntry));
    } else if (logEntry.level === 'warn') {
      console.warn(JSON.stringify(logEntry));
    } else {
      console.log(JSON.stringify(logEntry));
    }
  }

  /**
   * Flush buffered events to persistent storage (future: database)
   */
  private flush(): void {
    if (this.eventBuffer.length === 0) return;

    const events = this.eventBuffer.splice(0, this.eventBuffer.length);

    // In production, these would be written to a database or log aggregation service
    // For now, they're logged to console and could be collected by a logging agent
    console.log(`[AuditService] Flushed ${events.length} events`);

    // Example: Write to database (when implemented)
    // await this.persistEvents(events);
  }

  /**
   * Query audit events (for admin dashboard)
   */
  queryEvents(filters: {
    eventTypes?: AuditEventType[];
    userId?: string;
    startDate?: string;
    endDate?: string;
    outcome?: 'success' | 'failure' | 'warning';
    limit?: number;
    offset?: number;
  }): AuditEvent[] {
    // In production, this would query the database
    // For now, return buffered events
    let results = [...this.eventBuffer];

    if (filters.eventTypes?.length) {
      results = results.filter(e => filters.eventTypes!.includes(e.eventType));
    }
    if (filters.userId) {
      results = results.filter(e => e.userId === filters.userId);
    }
    if (filters.startDate) {
      results = results.filter(e => e.timestamp >= filters.startDate!);
    }
    if (filters.endDate) {
      results = results.filter(e => e.timestamp <= filters.endDate!);
    }
    if (filters.outcome) {
      results = results.filter(e => e.outcome === filters.outcome);
    }

    const offset = filters.offset || 0;
    const limit = filters.limit || 100;

    return results.slice(offset, offset + limit);
  }

  /**
   * Get event statistics
   */
  getStatistics(): {
    totalEvents: number;
    eventsByType: Record<string, number>;
    eventsByOutcome: Record<string, number>;
    recentEvents: number;
  } {
    const eventsByType: Record<string, number> = {};
    const eventsByOutcome: Record<string, number> = {};
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    let recentEvents = 0;

    for (const event of this.eventBuffer) {
      eventsByType[event.eventType] = (eventsByType[event.eventType] || 0) + 1;
      eventsByOutcome[event.outcome] = (eventsByOutcome[event.outcome] || 0) + 1;

      if (event.timestamp >= cutoff) {
        recentEvents++;
      }
    }

    return {
      totalEvents: this.eventBuffer.length,
      eventsByType,
      eventsByOutcome,
      recentEvents,
    };
  }

  /**
   * Shutdown the service gracefully
   */
  shutdown(): void {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
      this.flushInterval = null;
    }
    this.flush();
  }
}

// ─── Convenience methods for common audit events ───────────────────────────────

export const auditService = AuditService.getInstance();

/**
 * Helper to audit authentication events
 */
export function auditAuth(
  action: 'login' | 'logout' | 'token_refresh' | 'token_invalid' | 'permission_denied',
  details: {
    userId?: string;
    userIp?: string;
    outcome: 'success' | 'failure';
    errorCode?: string;
    correlationId?: string;
  }
): void {
  const eventTypeMap: Record<string, AuditEventType> = {
    login: 'AUTH_LOGIN',
    logout: 'AUTH_LOGOUT',
    token_refresh: 'AUTH_TOKEN_REFRESH',
    token_invalid: 'AUTH_TOKEN_INVALID',
    permission_denied: 'AUTH_PERMISSION_DENIED',
  };

  auditService.log({
    eventType: eventTypeMap[action],
    userId: details.userId,
    userIp: details.userIp,
    action,
    outcome: details.outcome,
    errorCode: details.errorCode,
    correlationId: details.correlationId || auditService.generateCorrelationId(),
  });
}

/**
 * Helper to audit document events
 */
export function auditDocument(
  action: 'uploaded' | 'processed' | 'confirmed' | 'rejected' | 'deleted',
  details: {
    userId: string;
    documentId: string;
    documentType: string;
    outcome: 'success' | 'failure';
    correlationId?: string;
  }
): void {
  const eventTypeMap: Record<string, AuditEventType> = {
    uploaded: 'DOCUMENT_UPLOADED',
    processed: 'DOCUMENT_PROCESSED',
    confirmed: 'DOCUMENT_EXTRACTION_CONFIRMED',
    rejected: 'DOCUMENT_EXTRACTION_REJECTED',
    deleted: 'DOCUMENT_DELETED',
  };

  auditService.log({
    eventType: eventTypeMap[action],
    userId: details.userId,
    resourceType: 'document',
    resourceId: details.documentId,
    action: `${action}:${details.documentType}`,
    outcome: details.outcome,
    correlationId: details.correlationId || auditService.generateCorrelationId(),
    details: {
      documentType: details.documentType,
    },
  });
}

/**
 * Helper to audit eligibility evaluations
 */
export function auditEligibility(
  details: {
    userId: string;
    schemeId: string;
    previousStatus: string;
    newStatus: string;
    correlationId?: string;
  }
): void {
  const changed = details.previousStatus !== details.newStatus;

  auditService.log({
    eventType: changed ? 'ELIGIBILITY_CHANGED' : 'ELIGIBILITY_EVALUATED',
    userId: details.userId,
    resourceType: 'scheme',
    resourceId: details.schemeId,
    action: 'eligibility_evaluation',
    outcome: 'success',
    correlationId: details.correlationId || auditService.generateCorrelationId(),
    details: {
      previousStatus: details.previousStatus,
      newStatus: details.newStatus,
      changed,
    },
  });
}

/**
 * Helper to audit admin actions
 */
export function auditAdmin(
  action: 'source_added' | 'source_removed' | 'knowledge_refreshed' | 'conflict_detected' | 'user_blocked' | 'user_deleted',
  details: {
    adminUserId: string;
    targetResourceId?: string;
    outcome: 'success' | 'failure' | 'warning';
    correlationId?: string;
    details?: Record<string, unknown>;
  }
): void {
  const eventTypeMap: Record<string, AuditEventType> = {
    source_added: 'ADMIN_SOURCE_ADDED',
    source_removed: 'ADMIN_SOURCE_REMOVED',
    knowledge_refreshed: 'ADMIN_KNOWLEDGE_REFRESHED',
    conflict_detected: 'ADMIN_KNOWLEDGE_CONFLICT_DETECTED',
    user_blocked: 'ADMIN_USER_BLOCKED',
    user_deleted: 'ADMIN_USER_DELETED',
  };

  auditService.log({
    eventType: eventTypeMap[action],
    userId: details.adminUserId,
    resourceType: 'admin',
    resourceId: details.targetResourceId,
    action,
    outcome: details.outcome,
    correlationId: details.correlationId || auditService.generateCorrelationId(),
    details: details.details,
  });
}
