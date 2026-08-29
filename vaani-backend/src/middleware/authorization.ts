/**
 * Authorization Middleware - Phase 18
 * 
 * Prevents Insecure Direct Object Reference (IDOR) attacks.
 * Every resource access must verify ownership.
 */

import { Request, Response, NextFunction } from 'express';

/**
 * Resource ownership checker interface
 */
export interface IOwnershipChecker {
  /**
   * Check if the current user owns the resource
   */
  isOwner(userId: string, resourceId: string): Promise<boolean>;
  
  /**
   * Get the owner ID of a resource
   */
  getOwnerId(resourceId: string): Promise<string | null>;
}

/**
 * Document ownership checker
 * Verifies documents belong to the requesting user
 */
export class DocumentOwnershipChecker implements IOwnershipChecker {
  // In production, this would query the database
  // For now, we rely on the document ID containing user info
  private documentMetadata: Map<string, string> = new Map();
  
  async isOwner(userId: string, documentId: string): Promise<boolean> {
    const ownerId = await this.getOwnerId(documentId);
    return ownerId === userId;
  }
  
  async getOwnerId(documentId: string): Promise<string | null> {
    // In production: query database
    // return await db.query('SELECT user_id FROM documents WHERE id = $1', [documentId]);
    
    // For development, check metadata map
    return this.documentMetadata.get(documentId) || null;
  }
  
  registerDocument(documentId: string, userId: string): void {
    this.documentMetadata.set(documentId, userId);
  }
}

/**
 * Conversation ownership checker
 */
export class ConversationOwnershipChecker implements IOwnershipChecker {
  async isOwner(userId: string, conversationId: string): Promise<boolean> {
    const ownerId = await this.getOwnerId(conversationId);
    return ownerId === userId;
  }
  
  async getOwnerId(conversationId: string): Promise<string | null> {
    // In production: query database
    return null;
  }
}

/**
 * Application ownership checker
 */
export class ApplicationOwnershipChecker implements IOwnershipChecker {
  async isOwner(userId: string, applicationId: string): Promise<boolean> {
    const ownerId = await this.getOwnerId(applicationId);
    return ownerId === userId;
  }
  
  async getOwnerId(applicationId: string): Promise<string | null> {
    // In production: query database
    return null;
  }
}

/**
 * Authorization middleware factory
 * Creates middleware that checks resource ownership
 */
export function requireOwnership(
  checker: IOwnershipChecker,
  getResourceId: (req: Request) => string | undefined
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Must be authenticated first
    if (!req.user || !req.user.userId) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required',
      });
    }
    
    const resourceId = getResourceId(req);
    if (!resourceId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Resource ID is required',
      });
    }
    
    // Check ownership
    const isOwner = await checker.isOwner(req.user.userId, resourceId);
    
    if (!isOwner) {
      // Log potential IDOR attempt
      console.warn(`[Security] IDOR attempt: user=${req.user.userId}, resource=${resourceId}, path=${req.path}`);
      
      return res.status(403).json({
        error: 'Forbidden',
        message: 'You do not have access to this resource',
      });
    }
    
    next();
  };
}

/**
 * Validate resource ID format
 */
export function validateResourceId(id: string | undefined, type: string): boolean {
  if (!id) return false;
  
  // UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  
  // Document ID format: doc_timestamp_hash
  const docIdRegex = /^doc_[a-z0-9]+_[a-z0-9]+$/;
  
  // Simple alphanumeric IDs
  const simpleIdRegex = /^[a-zA-Z0-9_-]+$/;
  
  switch (type) {
    case 'uuid':
      return uuidRegex.test(id);
    case 'document':
      return docIdRegex.test(id) || simpleIdRegex.test(id);
    case 'application':
      return uuidRegex.test(id);
    case 'conversation':
      return uuidRegex.test(id);
    default:
      return simpleIdRegex.test(id) && id.length >= 3 && id.length <= 100;
  }
}

/**
 * Admin authorization middleware
 * Requires admin role or development mode bypass
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentication required',
    });
  }
  
  // Development mode allows admin access
  if (req.user.isDevelopment) {
    return next();
  }
  
  // Production requires admin role
  if (!req.user.roles?.includes('admin')) {
    console.warn(`[Security] Admin access denied: user=${req.user.userId}, path=${req.path}`);
    
    return res.status(403).json({
      error: 'Forbidden',
      message: 'Admin access required',
    });
  }
  
  next();
}

/**
 * Validate user context ownership
 */
export function validateContextAccess(
  requestUserId: string | undefined,
  contextUserId: string | undefined
): boolean {
  if (!requestUserId) return false;
  
  // In development mode, allow access
  // In production, strict ownership check
  if (process.env.NODE_ENV === 'development') {
    return true;
  }
  
  return requestUserId === contextUserId;
}

// Singleton instances for production use
export const documentOwnershipChecker = new DocumentOwnershipChecker();
export const conversationOwnershipChecker = new ConversationOwnershipChecker();
export const applicationOwnershipChecker = new ApplicationOwnershipChecker();
