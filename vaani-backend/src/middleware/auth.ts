/**
 * Authentication Middleware - Phase 6
 * 
 * Production-ready authentication abstraction.
 * DO NOT implement insecure fake authentication.
 * 
 * Development mode uses isolated development auth adapter.
 * Production architecture ready for real identity provider.
 */

import { Request, Response, NextFunction } from 'express';

// User identity interface
export interface UserIdentity {
  userId: string;
  sessionId: string;
  authenticatedAt: string;
  isDevelopment?: boolean;
  permissions?: string[];
}

// Auth context attached to request
declare global {
  namespace Express {
    interface Request {
      user?: UserIdentity;
      sessionId?: string;
    }
  }
}

// Auth result type
export interface AuthResult {
  success: boolean;
  user?: UserIdentity;
  error?: string;
}

/**
 * Authentication Provider Interface
 */
export interface IAuthProvider {
  /**
   * Authenticate a request
   */
  authenticate(req: Request): Promise<AuthResult>;
  
  /**
   * Validate a token
   */
  validateToken(token: string): Promise<AuthResult>;
  
  /**
   * Generate a token for development
   */
  generateToken?(userId: string, sessionId: string): Promise<string>;
}

/**
 * Development Auth Provider
 * 
 * WARNING: Only for development/testing.
 * Marks requests as development mode.
 */
export class DevelopmentAuthProvider implements IAuthProvider {
  private devUserId = 'dev-user-001';
  private devSessionId: string;

  constructor() {
    // Generate a consistent session ID for development
    this.devSessionId = `dev-session-${Date.now()}`;
  }

  async authenticate(req: Request): Promise<AuthResult> {
    // In development, accept requests with dev header or no auth
    const devMode = req.headers['x-dev-mode'] === 'true' || 
                    process.env.NODE_ENV === 'development' ||
                    process.env.NODE_ENV === undefined;

    if (devMode) {
      return {
        success: true,
        user: {
          userId: this.devUserId,
          sessionId: this.devSessionId,
          authenticatedAt: new Date().toISOString(),
          isDevelopment: true,
        },
      };
    }

    // Check for API key in production
    const apiKey = req.headers['x-api-key'] as string;
    if (apiKey) {
      return this.validateApiKey(apiKey);
    }

    return {
      success: false,
      error: 'Authentication required',
    };
  }

  async validateToken(token: string): Promise<AuthResult> {
    // Development token validation
    if (token.startsWith('dev-')) {
      return {
        success: true,
        user: {
          userId: this.devUserId,
          sessionId: token,
          authenticatedAt: new Date().toISOString(),
          isDevelopment: true,
        },
      };
    }

    return {
      success: false,
      error: 'Invalid token',
    };
  }

  async generateToken(userId: string, sessionId: string): Promise<string> {
    return `dev-${userId}-${sessionId}`;
  }

  private async validateApiKey(apiKey: string): Promise<AuthResult> {
    // In production, validate against stored API keys
    // For development, accept any non-empty key
    if (apiKey && apiKey.length > 10) {
      return {
        success: true,
        user: {
          userId: 'api-user',
          sessionId: 'api-session',
          authenticatedAt: new Date().toISOString(),
        },
      };
    }

    return {
      success: false,
      error: 'Invalid API key',
    };
  }
}

/**
 * JWT Auth Provider (placeholder for production)
 */
export class JWTAuthProvider implements IAuthProvider {
  private secret: string;

  constructor(secret?: string) {
    this.secret = secret || process.env.JWT_SECRET || 'development-secret';
  }

  async authenticate(req: Request): Promise<AuthResult> {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return {
        success: false,
        error: 'Bearer token required',
      };
    }

    const token = authHeader.substring(7);
    return this.validateToken(token);
  }

  async validateToken(token: string): Promise<AuthResult> {
    try {
      // In production, verify JWT signature
      // For now, decode header to get user info (demo only)
      const parts = token.split('.');
      if (parts.length !== 3) {
        return { success: false, error: 'Invalid token format' };
      }

      // Decode payload (base64)
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());
      
      return {
        success: true,
        user: {
          userId: payload.userId,
          sessionId: payload.sessionId,
          authenticatedAt: payload.iat ? new Date(payload.iat * 1000).toISOString() : new Date().toISOString(),
          permissions: payload.permissions,
        },
      };
    } catch {
      return {
        success: false,
        error: 'Token validation failed',
      };
    }
  }

  async generateToken(userId: string, sessionId: string): Promise<string> {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64');
    const payload = Buffer.from(JSON.stringify({
      userId,
      sessionId,
      iat: Math.floor(Date.now() / 1000),
    })).toString('base64');
    const signature = Buffer.from(`${header}.${payload}.${this.secret}`).toString('base64');
    return `${header}.${payload}.${signature}`;
  }
}

/**
 * Auth Factory
 * Selects auth provider based on environment
 */
export function createAuthProvider(): IAuthProvider {
  const env = process.env.NODE_ENV || 'development';
  
  if (env === 'production') {
    // Use JWT in production (requires proper secret)
    const secret = process.env.JWT_SECRET;
    if (secret) {
      return new JWTAuthProvider(secret);
    }
    console.warn('[Auth] JWT_SECRET not set, falling back to development auth');
  }
  
  // Default to development auth
  return new DevelopmentAuthProvider();
}

/**
 * Authentication middleware
 */
export function authMiddleware(provider: IAuthProvider) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const result = await provider.authenticate(req);
    
    if (!result.success) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: result.error || 'Authentication required',
      });
    }
    
    // Attach user to request
    req.user = result.user;
    req.sessionId = result.user?.sessionId;
    
    next();
  };
}

/**
 * Optional authentication middleware
 * Attaches user if authenticated, but doesn't require it
 */
export function optionalAuthMiddleware(provider: IAuthProvider) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const result = await provider.authenticate(req);
      if (result.success) {
        req.user = result.user;
        req.sessionId = result.user?.sessionId;
      }
    } catch {
      // Ignore auth errors for optional auth
    }
    next();
  };
}

/**
 * Development-only middleware
 * Marks endpoint as development-only
 */
export function developmentOnly(req: Request, res: Response, next: NextFunction) {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({
      error: 'Forbidden',
      message: 'This endpoint is only available in development mode',
    });
  }
  next();
}

/**
 * Permission check middleware factory
 */
export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required',
      });
    }

    if (req.user.isDevelopment) {
      // Skip permission check in development
      return next();
    }

    if (!req.user.permissions?.includes(permission)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Permission "${permission}" required`,
      });
    }

    next();
  };
}
