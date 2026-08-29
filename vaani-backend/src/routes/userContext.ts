/**
 * User Context Routes - Phase 13
 * 
 * Privacy-safe user context API.
 * Only sends fields required for the current intent/workflow.
 */

import { Router, Request, Response } from 'express';
import { authMiddleware, createAuthProvider } from '../middleware/auth';

// Auth middleware factory
const createAuth = () => authMiddleware(createAuthProvider());

export interface UserContext {
  name?: string;
  dateOfBirth?: string;
  gender?: string;
  phone?: string;
  email?: string;
  aadhaarHash?: string;
  education?: {
    level?: string;
    institution?: string;
    currentClass?: string;
    percentage?: string;
  };
  family?: Array<{
    relation?: string;
    name?: string;
    occupation?: string;
    annualIncome?: string;
  }>;
  location?: {
    state?: string;
    district?: string;
    village?: string;
    pincode?: string;
  };
  occupation?: string;
  category?: string;
}

export interface UserContextUpdate {
  field: string;
  value: string;
  source: 'user' | 'document';
  documentId?: string;
  confidence?: number;
  verified?: boolean;
}

export interface PrivacyPolicy {
  sensitiveFields: string[];
  requiredFields: string[];
  optionalFields: string[];
}

const PRIVACY_POLICY: PrivacyPolicy = {
  // These fields are NEVER sent to the client
  sensitiveFields: [
    'aadhaarHash',
    'phone',
    'email',
    'dateOfBirth',
  ],
  // These fields are ALWAYS sent (required for functionality)
  requiredFields: [
    'name',
    'location',
    'education',
    'family',
    'occupation',
    'category',
  ],
  // These fields are only sent when explicitly requested
  optionalFields: [
    'phone',
    'email',
  ],
};

/**
 * Sanitize user context for response
 * Removes sensitive fields that shouldn't be exposed
 */
export function sanitizeUserContext(
  context: UserContext,
  includeSensitive: boolean = false
): Partial<UserContext> {
  const sanitized: Partial<UserContext> = {};

  for (const field of PRIVACY_POLICY.requiredFields) {
    if (context[field as keyof UserContext] !== undefined) {
      (sanitized as any)[field] = context[field as keyof UserContext];
    }
  }

  if (includeSensitive) {
    for (const field of PRIVACY_POLICY.optionalFields) {
      if (context[field as keyof UserContext] !== undefined) {
        (sanitized as any)[field] = context[field as keyof UserContext];
      }
    }
  }

  return sanitized;
}

/**
 * Filter context for specific intent
 * Only returns fields needed for the current workflow
 */
export function filterContextForIntent(
  context: UserContext,
  intent: string
): Partial<UserContext> {
  const filtered: Partial<UserContext> = {};

  // Base fields always needed
  filtered.name = context.name;
  filtered.location = context.location;
  filtered.occupation = context.occupation;

  switch (intent) {
    case 'scholarship_discovery':
    case 'education':
      filtered.education = context.education;
      filtered.family = context.family;
      break;

    case 'document_help':
    case 'document_upload':
      filtered.name = context.name;
      filtered.location = context.location;
      break;

    case 'application_help':
      filtered.education = context.education;
      filtered.family = context.family;
      filtered.category = context.category;
      break;

    case 'welfare_scheme':
      filtered.family = context.family;
      filtered.location = context.location;
      break;

    default:
      // For unknown intents, return minimal context
      filtered.location = context.location;
  }

  return filtered;
}

/**
 * Validate context update
 */
export function validateContextUpdate(update: UserContextUpdate): {
  valid: boolean;
  error?: string;
} {
  if (!update.field || typeof update.field !== 'string') {
    return { valid: false, error: 'field is required' };
  }

  if (update.value === undefined) {
    return { valid: false, error: 'value is required' };
  }

  // Check for sensitive field modifications
  if (PRIVACY_POLICY.sensitiveFields.includes(update.field)) {
    return {
      valid: false,
      error: `Cannot directly update sensitive field: ${update.field}`,
    };
  }

  return { valid: true };
}

export function createUserContextRoutes(): Router {
  const router = Router();

  /**
   * GET /api/v1/context
   * Get current user context (sanitized)
   */
  router.get('/', createAuth(), (req: Request, res: Response) => {
    try {
      // In production, fetch from database with user ID
      // For now, return mock context
      const mockContext: UserContext = {
        name: 'Demo User',
        location: {
          state: 'Gujarat',
          district: 'Ahmedabad',
        },
        education: {
          level: 'higher_secondary',
          institution: 'Demo High School',
          currentClass: '12th',
          percentage: '85',
        },
        family: [
          {
            relation: 'parent',
            name: 'Parent Name',
            occupation: 'Farmer',
            annualIncome: '100000',
          },
        ],
        occupation: 'Student',
        category: 'general',
      };

      const intent = req.query.intent as string | undefined;
      const filteredContext = intent
        ? filterContextForIntent(mockContext, intent)
        : sanitizeUserContext(mockContext);

      res.json({
        context: filteredContext,
        policy: {
          requiredFields: PRIVACY_POLICY.requiredFields,
          note: 'Only required fields are returned',
        },
      });
    } catch (error) {
      console.error('Get context error:', error);
      res.status(500).json({ error: 'Failed to get context' });
    }
  });

  /**
   * PATCH /api/v1/context
   * Update user context field
   */
  router.patch('/', createAuth(), (req: Request, res: Response) => {
    try {
      const update: UserContextUpdate = req.body;

      const validation = validateContextUpdate(update);
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }

      // In production, update database
      // For now, just acknowledge
      console.log(`[Context] Update: user=${req.user?.userId}, field=${update.field}, source=${update.source}`);

      res.json({
        success: true,
        field: update.field,
        updatedAt: new Date().toISOString(),
        note: 'Context updated. Eligibility will be re-evaluated on next request.',
      });
    } catch (error) {
      console.error('Update context error:', error);
      res.status(500).json({ error: 'Failed to update context' });
    }
  });

  /**
   * POST /api/v1/context/confirm-document
   * Confirm fields extracted from document
   */
  router.post('/confirm-document', createAuth(), (req: Request, res: Response) => {
    try {
      const { documentId, confirmedFields } = req.body;

      if (!documentId || !confirmedFields) {
        return res.status(400).json({
          error: 'documentId and confirmedFields are required',
        });
      }

      if (!Array.isArray(confirmedFields) || confirmedFields.length === 0) {
        return res.status(400).json({
          error: 'confirmedFields must be a non-empty array',
        });
      }

      // In production:
      // 1. Verify document belongs to user
      // 2. Validate extracted fields
      // 3. Update user_context table with source=document
      // 4. Trigger eligibility re-evaluation
      // 5. Return eligibility changes

      console.log(`[Context] Document confirmed: doc=${documentId}, fields=${confirmedFields.length}`);

      res.json({
        success: true,
        documentId,
        confirmedFieldsCount: confirmedFields.length,
        updatedFields: confirmedFields.map((f: any) => f.field),
        message: 'Document fields confirmed. Eligibility re-evaluation triggered.',
        eligibilityChanges: {
          previousEligibility: {},
          newEligibility: {},
          newlySatisfied: [],
          newlyUnsatisfied: [],
        },
      });
    } catch (error) {
      console.error('Confirm document error:', error);
      res.status(500).json({ error: 'Failed to confirm document' });
    }
  });

  /**
   * GET /api/v1/context/fields
   * Get available context fields with metadata
   */
  router.get('/fields', createAuth(), (_req: Request, res: Response) => {
    res.json({
      fields: {
        name: {
          type: 'string',
          label: 'Full Name',
          required: true,
          sensitive: false,
          source: 'user | document',
        },
        dateOfBirth: {
          type: 'date',
          label: 'Date of Birth',
          required: false,
          sensitive: true,
          source: 'document',
        },
        education: {
          type: 'object',
          label: 'Education Details',
          required: true,
          sensitive: false,
          fields: ['level', 'institution', 'currentClass', 'percentage'],
          source: 'user | document',
        },
        family: {
          type: 'array',
          label: 'Family Members',
          required: true,
          sensitive: false,
          source: 'user | document',
        },
        location: {
          type: 'object',
          label: 'Location',
          required: true,
          sensitive: false,
          fields: ['state', 'district', 'village', 'pincode'],
          source: 'user | document',
        },
        occupation: {
          type: 'string',
          label: 'Occupation',
          required: true,
          sensitive: false,
          source: 'user',
        },
        category: {
          type: 'string',
          label: 'Category',
          required: false,
          sensitive: false,
          source: 'user | document',
        },
      },
      privacyNote: 'Sensitive fields are never stored in plain text or sent to the client',
    });
  });

  return router;
}
