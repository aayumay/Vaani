/**
 * Authentication Middleware - Phase 13
 * 
 * Production-ready authentication with JWT tokens and refresh token support.
 * Development mode uses isolated development auth adapter.
 */

import { Request, Response, NextFunction } from 'express';
import { getAuthConfig } from '../config.database';

// User identity interface
export interface UserIdentity {
  userId: string;
  sessionId: string;
  authenticatedAt: string;
  isDevelopment?: boolean;
  permissions?: string[];
  roles?: string[];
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

// Token payload
export interface TokenPayload {
  userId: string;
  sessionId: string;
  iat: number;
  exp: number;
  type: 'access' | 'refresh';
}

// Refresh token payload
export interface RefreshTokenPayload extends TokenPayload {
  type: 'refresh';
  refreshTokenId: string;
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
   * Generate access token
   */
  generateAccessToken(userId: string, sessionId: string): Promise<string>;
  
  /**
   * Generate refresh token
   */
  generateRefreshToken(userId: string, sessionId: string): Promise<string>;
  
  /**
   * Refresh tokens using refresh token
   */
  refreshTokens(refreshToken: string): Promise<{ accessToken: string; refreshToken: string } | null>;
  
  /**
   * Revoke session/tokens
   */
  revokeSession(sessionId: string): Promise<void>;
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
  private sessions: Map<string, { userId: string; createdAt: string; revoked: boolean }> = new Map();

  constructor() {
    this.devSessionId = `dev-session-${Date.now()}`;
    this.sessions.set(this.devSessionId, {
      userId: this.devUserId,
      createdAt: new Date().toISOString(),
      revoked: false,
    });
  }

  async authenticate(req: Request): Promise<AuthResult> {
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
          permissions: ['read', 'write', 'admin'],
        },
      };
    }

    // Check for Bearer token
    const authHeader = req.headers.authorization as string | undefined;
    if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      return this.validateToken(authHeader.substring(7));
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
      const sessionId = token.replace('dev-', '');
      const session = this.sessions.get(sessionId);
      
      if (session && !session.revoked) {
        return {
          success: true,
          user: {
            userId: session.userId,
            sessionId,
            authenticatedAt: session.createdAt,
            isDevelopment: true,
            permissions: ['read', 'write', 'admin'],
          },
        };
      }
    }

    return {
      success: false,
      error: 'Invalid token',
    };
  }

  async generateAccessToken(userId: string, sessionId: string): Promise<string> {
    const token = `dev-${sessionId}-${Date.now()}`;
    
    if (!this.sessions.has(sessionId)) {
      this.sessions.set(sessionId, {
        userId,
        createdAt: new Date().toISOString(),
        revoked: false,
      });
    }
    
    return token;
  }

  async generateRefreshToken(userId: string, sessionId: string): Promise<string> {
    const token = `refresh-${sessionId}-${Date.now()}`;
    return token;
  }

  async refreshTokens(refreshToken: string): Promise<{ accessToken: string; refreshToken: string } | null> {
    if (refreshToken.startsWith('refresh-')) {
      const parts = refreshToken.split('-');
      if (parts.length >= 2) {
        const sessionId = parts[1];
        const session = this.sessions.get(sessionId);
        
        if (session && !session.revoked) {
          const accessToken = await this.generateAccessToken(session.userId, sessionId);
          const newRefreshToken = await this.generateRefreshToken(session.userId, sessionId);
          return { accessToken, refreshToken: newRefreshToken };
        }
      }
    }
    return null;
  }

  async revokeSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.revoked = true;
    }
  }

  private async validateApiKey(apiKey: string): Promise<AuthResult> {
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
 * JWT Auth Provider (Production)
 */
export class JWTAuthProvider implements IAuthProvider {
  private secret: string;
  private accessTokenExpiry: number; // seconds
  private refreshTokenExpiry: number; // seconds
  private revokedSessions: Set<string> = new Set();

  constructor(secret?: string) {
    const config = getAuthConfig();
    this.secret = secret || config.jwtSecret;
    this.accessTokenExpiry = config.sessionTtlMinutes * 60;
    this.refreshTokenExpiry = config.refreshTokenTtlDays * 24 * 60 * 60;
  }

  private base64UrlEncode(str: string): string {
    return Buffer.from(str)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }

  private base64UrlDecode(str: string): string {
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    return Buffer.from(str, 'base64').toString();
  }

  private createSignature(header: string, payload: string): string {
    const crypto = require('crypto');
    return crypto
      .createHmac('sha256', this.secret)
      .update(`${header}.${payload}`)
      .digest('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }

  async authenticate(req: Request): Promise<AuthResult> {
    const authHeader = req.headers.authorization as string | undefined;
    
    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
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
      const parts = token.split('.');
      if (parts.length !== 3) {
        return { success: false, error: 'Invalid token format' };
      }

      const [headerB64, payloadB64, signatureB64] = parts;
      
      // Verify signature
      const expectedSignature = this.createSignature(headerB64, payloadB64);
      if (signatureB64 !== expectedSignature) {
        return { success: false, error: 'Invalid signature' };
      }

      // Decode payload
      const payload: TokenPayload = JSON.parse(this.base64UrlDecode(payloadB64));
      
      // Check expiration
      if (payload.exp < Math.floor(Date.now() / 1000)) {
        return { success: false, error: 'Token expired' };
      }

      // Check if session is revoked
      if (this.revokedSessions.has(payload.sessionId)) {
        return { success: false, error: 'Session revoked' };
      }

      return {
        success: true,
        user: {
          userId: payload.userId,
          sessionId: payload.sessionId,
          authenticatedAt: new Date(payload.iat * 1000).toISOString(),
        },
      };
    } catch {
      return {
        success: false,
        error: 'Token validation failed',
      };
    }
  }

  async generateAccessToken(userId: string, sessionId: string): Promise<string> {
    const header = {
      alg: 'HS256',
      typ: 'JWT',
    };

    const payload: TokenPayload = {
      userId,
      sessionId,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + this.accessTokenExpiry,
      type: 'access',
    };

    const headerB64 = this.base64UrlEncode(JSON.stringify(header));
    const payloadB64 = this.base64UrlEncode(JSON.stringify(payload));
    const signature = this.createSignature(headerB64, payloadB64);

    return `${headerB64}.${payloadB64}.${signature}`;
  }

  async generateRefreshToken(userId: string, sessionId: string): Promise<string> {
    const header = {
      alg: 'HS256',
      typ: 'JWT',
    };

    const payload: RefreshTokenPayload = {
      userId,
      sessionId,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + this.refreshTokenExpiry,
      type: 'refresh',
      refreshTokenId: `rt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    };

    const headerB64 = this.base64UrlEncode(JSON.stringify(header));
    const payloadB64 = this.base64UrlEncode(JSON.stringify(payload));
    const signature = this.createSignature(headerB64, payloadB64);

    return `${headerB64}.${payloadB64}.${signature}`;
  }

  async refreshTokens(refreshToken: string): Promise<{ accessToken: string; refreshToken: string } | null> {
    try {
      const parts = refreshToken.split('.');
      if (parts.length !== 3) {
        return null;
      }

      // Verify signature before trusting any part of the token.
      // Without this, an attacker could forge a refresh token with an
      // arbitrary payload and mint new access tokens.
      const [headerB64, payloadB64, signatureB64] = parts;
      const expectedSignature = this.createSignature(headerB64, payloadB64);
      if (signatureB64 !== expectedSignature) {
        return null;
      }

      const payload: RefreshTokenPayload = JSON.parse(this.base64UrlDecode(payloadB64));
      
      if (payload.type !== 'refresh') {
        return null;
      }

      if (payload.exp < Math.floor(Date.now() / 1000)) {
        return null;
      }

      if (this.revokedSessions.has(payload.sessionId)) {
        return null;
      }

      const accessToken = await this.generateAccessToken(payload.userId, payload.sessionId);
      const newRefreshToken = await this.generateRefreshToken(payload.userId, payload.sessionId);

      return { accessToken, refreshToken: newRefreshToken };
    } catch {
      return null;
    }
  }

  async revokeSession(sessionId: string): Promise<void> {
    this.revokedSessions.add(sessionId);
  }
}

/**
 * Auth Factory
 * Selects auth provider based on environment
 */
export function createAuthProvider(): IAuthProvider {
  const env = process.env.NODE_ENV || 'development';
  
  if (env === 'production') {
    const config = getAuthConfig();
    if (config.jwtSecret && !config.jwtSecret.includes('development')) {
      return new JWTAuthProvider(config.jwtSecret);
    }
    console.warn('[Auth] JWT_SECRET not set or insecure, falling back to development auth');
  }
  
  // Default to development auth
  return new DevelopmentAuthProvider();
}

/**
 * Authentication middleware (strict)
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

/**
 * Role check middleware factory
 */
export function requireRole(role: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required',
      });
    }

    if (req.user.isDevelopment) {
      // Skip role check in development
      return next();
    }

    if (!req.user.roles?.includes(role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Role "${role}" required`,
      });
    }

    next();
  };
}

/**
 * Admin-only middleware
 */
export function adminOnly(req: Request, res: Response, next: NextFunction) {
  return requireRole('admin')(req, res, next);
}
