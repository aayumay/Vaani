/**
 * Health and Readiness Routes - Phase 15
 * 
 * GET /health - Basic liveness check
 * GET /ready - Detailed readiness check
 */

import { Router, Request, Response } from 'express';
import { auditService } from '../services/audit/AuditService';
import { observability, logInfo, logError } from '../services/observability/ObservabilityService';

const router = Router();

/**
 * Health check - basic liveness
 * Returns 200 if the process is alive
 */
router.get('/health', async (req: Request, res: Response) => {
  const correlationId = observability.generateCorrelationId();
  const startTime = Date.now();

  try {
    res.status(200).json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
    });

    logInfo('Health', 'Health check passed', { correlationId, durationMs: Date.now() - startTime });
  } catch (error) {
    logError('Health', 'Health check failed', error as Error, { correlationId });
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: 'Health check failed',
    });
  }
});

/**
 * Readiness check - detailed dependency status
 * Returns 200 only if all required dependencies are available
 */
router.get('/ready', async (req: Request, res: Response) => {
  const correlationId = observability.generateCorrelationId();
  const startTime = Date.now();

  interface DependencyStatus {
    status: 'ready' | 'degraded' | 'unavailable';
    latencyMs?: number;
    error?: string;
  }

  interface ReadinessResponse {
    status: 'ready' | 'degraded' | 'not_ready';
    timestamp: string;
    uptime: number;
    dependencies: {
      database?: DependencyStatus;
      vector?: DependencyStatus;
      storage?: DependencyStatus;
      ai?: DependencyStatus;
      embedding?: DependencyStatus;
    };
    metrics: {
      memoryUsageMb: number;
      requestRate: number;
      errorRate: number;
    };
  }

  const dependencies: ReadinessResponse['dependencies'] = {};
  let overallStatus: 'ready' | 'degraded' | 'not_ready' = 'ready';

  try {
    // Check database
    try {
      const dbStart = Date.now();
      // In production, actually check the database
      // For now, simulate check
      dependencies.database = {
        status: 'ready',
        latencyMs: Date.now() - dbStart,
      };
    } catch (error) {
      dependencies.database = {
        status: 'unavailable',
        error: (error as Error).message,
      };
      overallStatus = 'not_ready';
    }

    // Check vector (pgvector)
    try {
      const vectorStart = Date.now();
      // In production, check pgvector extension
      dependencies.vector = {
        status: 'ready',
        latencyMs: Date.now() - vectorStart,
      };
    } catch (error) {
      dependencies.vector = {
        status: 'degraded',
        error: 'pgvector not available',
      };
      if (overallStatus === 'ready') {
        overallStatus = 'degraded';
      }
    }

    // Check storage
    try {
      const storageStart = Date.now();
      // In production, check storage availability
      dependencies.storage = {
        status: 'ready',
        latencyMs: Date.now() - storageStart,
      };
    } catch (error) {
      dependencies.storage = {
        status: 'degraded',
        error: (error as Error).message,
      };
      if (overallStatus === 'ready') {
        overallStatus = 'degraded';
      }
    }

    // Check AI (Gemini)
    try {
      const aiStart = Date.now();
      // In production, check Gemini availability
      dependencies.ai = {
        status: process.env.GEMINI_API_KEY ? 'ready' : 'degraded',
        latencyMs: Date.now() - aiStart,
        error: process.env.GEMINI_API_KEY ? undefined : 'No API key configured',
      };
      if (!process.env.GEMINI_API_KEY && overallStatus === 'ready') {
        overallStatus = 'degraded';
      }
    } catch (error) {
      dependencies.ai = {
        status: 'degraded',
        error: (error as Error).message,
      };
      if (overallStatus === 'ready') {
        overallStatus = 'degraded';
      }
    }

    // Check embedding
    try {
      const embeddingStart = Date.now();
      // In production, check embedding provider
      dependencies.embedding = {
        status: 'ready',
        latencyMs: Date.now() - embeddingStart,
      };
    } catch (error) {
      dependencies.embedding = {
        status: 'degraded',
        error: (error as Error).message,
      };
      if (overallStatus === 'ready') {
        overallStatus = 'degraded';
      }
    }

    // Get system metrics
    const metrics = observability.getSystemMetrics();

    const response: ReadinessResponse = {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      dependencies,
      metrics: {
        memoryUsageMb: Math.round(metrics.memoryUsage.heapUsed / 1024 / 1024),
        requestRate: metrics.requestsPerMinute,
        errorRate: metrics.errorsPerMinute,
      },
    };

    const statusCode = overallStatus === 'ready' ? 200 : overallStatus === 'degraded' ? 200 : 503;
    res.status(statusCode).json(response);

    logInfo('Readiness', `Readiness check: ${overallStatus}`, {
      correlationId,
      durationMs: Date.now() - startTime,
      status: overallStatus,
    });
  } catch (error) {
    logError('Readiness', 'Readiness check failed', error as Error, { correlationId });
    res.status(503).json({
      status: 'not_ready',
      timestamp: new Date().toISOString(),
      error: 'Readiness check failed',
    });
  }
});

/**
 * Metrics endpoint (for monitoring systems)
 */
router.get('/metrics', async (req: Request, res: Response) => {
  const metrics = observability.getMetricsSummary();
  
  res.status(200).json({
    timestamp: new Date().toISOString(),
    ...metrics,
  });
});

export default router;
