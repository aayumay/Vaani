/**
 * Demo Routes - Phase 20
 * 
 * Demo health check, reset, and diagnostic endpoints.
 */

import { Router, Request, Response, NextFunction } from 'express';
import { demoHealthCheck } from '../services/demo/DemoHealthCheck';
import { demoResetService } from '../services/demo/DemoResetService';
import { demoResilience } from '../services/demo/DemoResilienceService';

const router = Router();

// All /demo/* endpoints are development-only. They expose internal readiness,
// reset, and resilience state and must never be reachable in production.
router.use((_req: Request, res: Response, next: NextFunction) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({
      success: false,
      error: 'Forbidden',
      message: 'Demo endpoints are not available in production',
    });
  }
  next();
});

/**
 * GET /api/v1/demo/health
 * 
 * Complete health check for hackathon demos.
 * Reports on all components without exposing secrets.
 */
router.get('/health', async (_req: Request, res: Response) => {
  try {
    const report = await demoHealthCheck.getHealthReport();
    
    const statusCode = report.overallStatus === 'UNAVAILABLE' ? 503 : 200;
    
    res.status(statusCode).json(report);
  } catch (error) {
    console.error('[DemoRoutes] Health check failed:', error);
    res.status(500).json({
      success: false,
      error: 'Health check failed',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/demo/status
 * 
 * Quick status check for single component.
 * Query param: ?component=ai|database|storage|knowledge|embeddings|ocr|authentication
 */
router.get('/status', (req: Request, res: Response) => {
  const component = req.query.component as string;
  
  if (!component) {
    return res.status(400).json({
      success: false,
      error: 'Component parameter required',
      message: 'Use ?component=ai|database|storage|knowledge|embeddings|ocr|authentication',
    });
  }
  
  try {
    const status = demoHealthCheck.getQuickStatus(component as any);
    
    res.json({
      success: true,
      component,
      status,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Status check failed',
    });
  }
});

/**
 * POST /api/v1/demo/reset
 * 
 * Reset demo state.
 * Full reset: Resets all demo components
 * Soft reset: Only resets ephemeral demo state
 * 
 * Query param: ?mode=full|soft
 */
router.post('/reset', async (req: Request, res: Response) => {
  const mode = req.query.mode as string || 'soft';
  
  if (mode !== 'full' && mode !== 'soft') {
    return res.status(400).json({
      success: false,
      error: 'Invalid mode',
      message: 'Use ?mode=full|soft',
    });
  }
  
  try {
    // Development only
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
        message: 'Demo reset not available in production',
      });
    }
    
    const result = mode === 'full' 
      ? await demoResetService.reset()
      : await demoResetService.softReset();
    
    res.json(result);
  } catch (error) {
    console.error('[DemoRoutes] Reset failed:', error);
    res.status(500).json({
      success: false,
      error: 'Reset failed',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/demo/reset/status
 * 
 * Get demo reset status
 */
router.get('/reset/status', (_req: Request, res: Response) => {
  const status = demoResetService.getStatus();
  
  res.json({
    success: true,
    ...status,
  });
});

/**
 * POST /api/v1/demo/reset/validate
 * 
 * Validate demo integrity
 */
router.post('/reset/validate', async (_req: Request, res: Response) => {
  try {
    const validation = await demoResetService.validateIntegrity();
    
    res.json({
      success: true,
      ...validation,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Validation failed',
    });
  }
});

/**
 * GET /api/v1/demo/resilience
 * 
 * Get resilience status for all services
 */
router.get('/resilience', (_req: Request, res: Response) => {
  const statuses = demoResilience.getAllStatuses();
  
  res.json({
    success: true,
    timestamp: new Date().toISOString(),
    statuses,
    message: 'Shows whether each service is using live or demo data',
  });
});

/**
 * POST /api/v1/demo/resilience/check
 * 
 * Check specific service availability
 */
router.post('/resilience/check', (req: Request, res: Response) => {
  const { service } = req.body;
  
  if (!service) {
    return res.status(400).json({
      success: false,
      error: 'Service parameter required',
    });
  }
  
  const validServices = ['ai', 'database', 'storage', 'ocr', 'embeddings'];
  if (!validServices.includes(service)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid service',
      validServices,
    });
  }
  
  const isAvailable = demoResilience.isAvailable(service as any);
  
  res.json({
    success: true,
    service,
    available: isAvailable,
    status: isAvailable ? 'LIVE' : 'DEMO',
    message: isAvailable 
      ? 'Service is using live data' 
      : 'Service is using demo/fallback data',
  });
});

/**
 * GET /api/v1/demo/diagnostic
 * 
 * Complete diagnostic for hackathon readiness
 */
router.get('/diagnostic', async (_req: Request, res: Response) => {
  try {
    const healthReport = await demoHealthCheck.getHealthReport();
    const resetStatus = demoResetService.getStatus();
    const resilienceStatuses = demoResilience.getAllStatuses();
    
    const diagnostic = {
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
      
      // Can we demo?
      readyForDemo: healthReport.canDemo,
      overallStatus: healthReport.overallStatus,
      
      // Component statuses
      components: {
        ...healthReport.components,
      },
      
      // Resilience
      dataSources: resilienceStatuses,
      
      // Reset info
      lastReset: resetStatus.lastReset,
      
      // Issues
      warnings: healthReport.warnings,
      criticalIssues: healthReport.criticalIssues,
      
      // Quick verdict
      verdict: healthReport.canDemo 
        ? 'READY FOR DEMO'
        : healthReport.overallStatus === 'DEGRADED'
          ? 'READY FOR DEMO (degraded mode)'
          : 'NOT READY - Fix critical issues first',
      
      // What to expect
      expectLiveAI: healthReport.components.ai.status === 'READY',
      expectLiveDatabase: healthReport.components.database.status === 'READY',
      expectLiveOCR: healthReport.components.ocr.status === 'READY',
      expectLiveStorage: healthReport.components.storage.status === 'READY',
    };
    
    const statusCode = healthReport.canDemo ? 200 : 503;
    res.status(statusCode).json(diagnostic);
  } catch (error) {
    console.error('[DemoRoutes] Diagnostic failed:', error);
    res.status(500).json({
      success: false,
      error: 'Diagnostic failed',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;
