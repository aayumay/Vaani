/**
 * Auth Routes - Phase 13
 * 
 * Authentication endpoints: login, logout, token refresh.
 */

import { Router, Request, Response } from 'express';
import { createAuthProvider, authMiddleware, IAuthProvider } from '../middleware/auth';
import { v4 as uuidv4 } from 'uuid';

export interface LoginRequest {
  identifier?: string; // phone, email, or userId
  method?: 'phone' | 'email' | 'device';
}

export function createAuthRoutes(authProvider: IAuthProvider): Router {
  const router = Router();

  /**
   * POST /api/v1/auth/login
   * Simple authentication for mobile app
   * 
   * In production, this would verify credentials.
   * In development, creates a dev session.
   */
  router.post('/login', async (req: Request, res: Response) => {
    try {
      const { identifier, method }: LoginRequest = req.body;
      const isDevelopment = process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;

      // Development login - create a dev session
      if (isDevelopment) {
        const userId = `dev-${uuidv4().substring(0, 8)}`;
        const sessionId = `session-${Date.now()}`;

        const accessToken = await authProvider.generateAccessToken(userId, sessionId);
        const refreshToken = await authProvider.generateRefreshToken(userId, sessionId);

        return res.json({
          success: true,
          user: {
            userId,
            sessionId,
            isDevelopment: true,
          },
          tokens: {
            accessToken,
            refreshToken,
            expiresIn: 1800, // 30 minutes
            tokenType: 'Bearer',
          },
          message: 'Development login successful',
          developmentNote: 'This is a development session. Production requires proper authentication.',
        });
      }

      // Production login would validate credentials here
      // For now, require proper authentication method
      if (!identifier || !method) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'identifier and method are required in production',
        });
      }

      // TODO: Implement real authentication
      // - Validate phone OTP
      // - Validate email magic link
      // - Validate device fingerprint

      res.status(501).json({
        error: 'Not Implemented',
        message: 'Production authentication not implemented. Use development mode for testing.',
      });
    } catch (error) {
      console.error('[Auth] Login error:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Login failed',
      });
    }
  });

  /**
   * POST /api/v1/auth/refresh
   * Refresh access token using refresh token
   */
  router.post('/refresh', async (req: Request, res: Response) => {
    try {
      const { refreshToken } = req.body;

      if (!refreshToken) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'refreshToken is required',
        });
      }

      const tokens = await authProvider.refreshTokens(refreshToken);

      if (!tokens) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Invalid or expired refresh token',
        });
      }

      res.json({
        success: true,
        tokens: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresIn: 1800,
          tokenType: 'Bearer',
        },
      });
    } catch (error) {
      console.error('[Auth] Refresh error:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Token refresh failed',
      });
    }
  });

  /**
   * POST /api/v1/auth/logout
   * Logout and revoke session
   */
  router.post('/logout', authMiddleware(authProvider), async (req: Request, res: Response) => {
    try {
      const sessionId = req.sessionId;

      if (sessionId) {
        await authProvider.revokeSession(sessionId);
      }

      res.json({
        success: true,
        message: 'Logged out successfully',
      });
    } catch (error) {
      console.error('[Auth] Logout error:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Logout failed',
      });
    }
  });

  /**
   * GET /api/v1/auth/me
   * Get current user info
   */
  router.get('/me', authMiddleware(authProvider), async (req: Request, res: Response) => {
    try {
      res.json({
        success: true,
        user: {
          userId: req.user?.userId,
          sessionId: req.user?.sessionId,
          authenticatedAt: req.user?.authenticatedAt,
          isDevelopment: req.user?.isDevelopment,
        },
      });
    } catch (error) {
      console.error('[Auth] Me error:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to get user info',
      });
    }
  });

  /**
   * POST /api/v1/auth/verify
   * Verify current token validity
   */
  router.post('/verify', async (req: Request, res: Response) => {
    try {
      const { token } = req.body;

      if (!token) {
        return res.status(400).json({
          valid: false,
          error: 'Token is required',
        });
      }

      const result = await authProvider.validateToken(token);

      res.json({
        valid: result.success,
        user: result.success ? {
          userId: result.user?.userId,
          sessionId: result.user?.sessionId,
        } : null,
        error: result.success ? null : result.error,
      });
    } catch (error) {
      console.error('[Auth] Verify error:', error);
      res.json({
        valid: false,
        error: 'Verification failed',
      });
    }
  });

  return router;
}
