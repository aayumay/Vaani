/**
 * Admin Knowledge Dashboard Routes - Phase 15
 * 
 * GET /admin/knowledge/health - Knowledge system health
 * GET /admin/knowledge/sources - All knowledge sources
 * GET /admin/knowledge/stale - Stale documents
 * GET /admin/knowledge/conflicts - Knowledge conflicts
 * GET /admin/knowledge/failed-ingestions - Failed ingestion attempts
 * GET /admin/knowledge/history - Ingestion history
 * POST /admin/knowledge/refresh - Trigger refresh
 * POST /admin/knowledge/validate-source - Validate a source URL
 */

import { Router, Request, Response } from 'express';
import { backgroundIngestion } from '../services/ingestion/BackgroundIngestionService';
import { auditAdmin } from '../services/audit/AuditService';
import { observability, logInfo } from '../services/observability/ObservabilityService';

const router = Router();

/**
 * GET /admin/knowledge/health
 * Get knowledge system health information
 */
router.get('/health', async (req: Request, res: Response) => {
  const correlationId = observability.generateCorrelationId();

  try {
    const stats = backgroundIngestion.getStatistics();
    const recentJobs = backgroundIngestion.getRecentJobs(5);
    const sourcesNeedingRefresh = backgroundIngestion.getSourcesNeedingRefresh();

    res.status(200).json({
      success: true,
      correlationId,
      timestamp: new Date().toISOString(),
      statistics: stats,
      recentJobs: recentJobs.map(job => ({
        id: job.id,
        type: job.type,
        status: job.status,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
        documentsAdded: job.documentsAdded,
        documentsUpdated: job.documentsUpdated,
        documentsFailed: job.documentsFailed,
        failedSources: job.failedSources,
      })),
      sourcesNeedingRefresh: sourcesNeedingRefresh.map(s => ({
        url: s.url,
        name: s.name,
        lastRefreshedAt: s.lastRefreshedAt,
        lastStatus: s.lastStatus,
        refreshIntervalHours: s.refreshIntervalHours,
      })),
    });

    logInfo('AdminKnowledge', 'Health check requested', { correlationId });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to get knowledge health',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /admin/knowledge/sources
 * Get all registered knowledge sources
 */
router.get('/sources', async (req: Request, res: Response) => {
  const correlationId = observability.generateCorrelationId();

  try {
    const sources = backgroundIngestion.getAllSources();

    res.status(200).json({
      success: true,
      correlationId,
      timestamp: new Date().toISOString(),
      sources: sources.map(source => ({
        url: source.url,
        name: source.name,
        refreshIntervalHours: source.refreshIntervalHours,
        lastRefreshedAt: source.lastRefreshedAt,
        lastStatus: source.lastStatus,
        lastError: source.lastError,
        retryCount: source.retryCount,
      })),
      total: sources.length,
    });

    logInfo('AdminKnowledge', 'Sources list requested', { correlationId, count: sources.length });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to get sources',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /admin/knowledge/stale
 * Get documents that need refresh
 */
router.get('/stale', async (req: Request, res: Response) => {
  const correlationId = observability.generateCorrelationId();

  try {
    // In production, query the database for stale documents
    // For now, return empty array
    const staleDocuments: Array<{
      id: string;
      title: string;
      sourceUrl: string;
      lastVerifiedAt: string;
      daysSinceVerification: number;
      category: string;
    }> = [];

    res.status(200).json({
      success: true,
      correlationId,
      timestamp: new Date().toISOString(),
      documents: staleDocuments,
      total: staleDocuments.length,
      message: staleDocuments.length === 0 
        ? 'No stale documents found'
        : `${staleDocuments.length} documents need verification`,
    });

    logInfo('AdminKnowledge', 'Stale documents requested', { correlationId, count: staleDocuments.length });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to get stale documents',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /admin/knowledge/conflicts
 * Get knowledge conflicts that need resolution
 */
router.get('/conflicts', async (req: Request, res: Response) => {
  const correlationId = observability.generateCorrelationId();

  try {
    // In production, query the database for conflicts
    // For now, return empty array
    const conflicts: Array<{
      id: string;
      documentId: string;
      title: string;
      conflictType: string;
      conflictingSources: string[];
      detectedAt: string;
    }> = [];

    res.status(200).json({
      success: true,
      correlationId,
      timestamp: new Date().toISOString(),
      conflicts,
      total: conflicts.length,
      message: conflicts.length === 0 
        ? 'No conflicts found'
        : `${conflicts.length} conflicts need resolution`,
    });

    logInfo('AdminKnowledge', 'Conflicts requested', { correlationId, count: conflicts.length });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to get conflicts',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /admin/knowledge/failed-ingestions
 * Get failed ingestion attempts
 */
router.get('/failed-ingestions', async (req: Request, res: Response) => {
  const correlationId = observability.generateCorrelationId();

  try {
    const recentJobs = backgroundIngestion.getRecentJobs(20);
    const failedJobs = recentJobs.filter(j => j.status === 'failed');

    res.status(200).json({
      success: true,
      correlationId,
      timestamp: new Date().toISOString(),
      failedIngestions: failedJobs.map(job => ({
        id: job.id,
        type: job.type,
        sourceUrl: job.sourceUrl,
        failedSources: job.failedSources,
        errors: job.errors,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
        createdBy: job.createdBy,
      })),
      total: failedJobs.length,
    });

    logInfo('AdminKnowledge', 'Failed ingestions requested', { correlationId, count: failedJobs.length });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to get failed ingestions',
      message: (error as Error).message,
    });
  }
});

/**
 * GET /admin/knowledge/history
 * Get ingestion history
 */
router.get('/history', async (req: Request, res: Response) => {
  const correlationId = observability.generateCorrelationId();
  const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);

  try {
    const recentJobs = backgroundIngestion.getRecentJobs(limit);

    res.status(200).json({
      success: true,
      correlationId,
      timestamp: new Date().toISOString(),
      jobs: recentJobs.map(job => ({
        id: job.id,
        type: job.type,
        status: job.status,
        sourceUrl: job.sourceUrl,
        totalSources: job.totalSources,
        processedSources: job.processedSources,
        failedSources: job.failedSources,
        documentsAdded: job.documentsAdded,
        documentsUpdated: job.documentsUpdated,
        documentsFailed: job.documentsFailed,
        chunksCreated: job.chunksCreated,
        embeddingsCreated: job.embeddingsCreated,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
        durationMs: job.completedAt && job.startedAt
          ? new Date(job.completedAt).getTime() - new Date(job.startedAt).getTime()
          : undefined,
        errors: job.errors,
        createdBy: job.createdBy,
      })),
      total: recentJobs.length,
    });

    logInfo('AdminKnowledge', 'History requested', { correlationId, count: recentJobs.length });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to get history',
      message: (error as Error).message,
    });
  }
});

/**
 * POST /admin/knowledge/refresh
 * Trigger a knowledge refresh
 */
router.post('/refresh', async (req: Request, res: Response) => {
  const correlationId = observability.generateCorrelationId();

  try {
    const { type = 'manual_refresh', sourceUrl, sources } = req.body;
    
    // Get admin user ID from auth middleware (when implemented)
    const adminUserId = (req as any).user?.id || 'anonymous';

    const job = backgroundIngestion.createJob(type, {
      sourceUrl,
      createdBy: adminUserId,
    });

    // Start the job asynchronously
    void backgroundIngestion.startJob(job.id).catch(error => {
      logInfo('AdminKnowledge', `Job ${job.id} failed: ${error}`);
    });

    res.status(202).json({
      success: true,
      correlationId,
      timestamp: new Date().toISOString(),
      job: {
        id: job.id,
        type: job.type,
        status: job.status,
        correlationId: job.correlationId,
      },
      message: 'Refresh job started',
    });

    auditAdmin('knowledge_refreshed', {
      adminUserId,
      targetResourceId: job.id,
      outcome: 'success',
      correlationId,
      details: { jobType: type, sourceUrl, sourcesCount: sources?.length },
    });

    logInfo('AdminKnowledge', 'Refresh triggered', { 
      correlationId, 
      jobId: job.id,
      type,
      adminUserId 
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to start refresh',
      message: (error as Error).message,
    });
  }
});

/**
 * POST /admin/knowledge/validate-source
 * Validate a source URL
 */
router.post('/validate-source', async (req: Request, res: Response) => {
  const correlationId = observability.generateCorrelationId();

  try {
    const { url } = req.body;

    if (!url) {
      res.status(400).json({
        success: false,
        error: 'URL is required',
        correlationId,
      });
      return;
    }

    // Validate URL format
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      res.status(400).json({
        success: false,
        error: 'Invalid URL format',
        correlationId,
      });
      return;
    }

    // Check if HTTPS
    if (parsedUrl.protocol !== 'https:' && parsedUrl.hostname !== 'localhost') {
      res.status(400).json({
        success: false,
        error: 'URL must use HTTPS (except localhost)',
        correlationId,
      });
      return;
    }

    // Check for known government domains
    const trustedDomains = [
      '.gov.in',
      '.nic.in',
      '.ac.in',
      '.edu',
    ];

    const isGovDomain = trustedDomains.some(domain => 
      parsedUrl.hostname.endsWith(domain)
    );

    // In production, actually fetch and validate the source
    // For now, return validation result
    res.status(200).json({
      success: true,
      correlationId,
      timestamp: new Date().toISOString(),
      validation: {
        url,
        hostname: parsedUrl.hostname,
        isHttps: parsedUrl.protocol === 'https:',
        isGovDomain,
        isTrusted: isGovDomain || parsedUrl.hostname === 'localhost',
        recommendedTrustLevel: isGovDomain ? 'official' : 'verified',
        message: isGovDomain 
          ? 'Official government domain - high trust'
          : 'Non-government domain - verify content carefully',
      },
    });

    logInfo('AdminKnowledge', 'Source validated', { 
      correlationId, 
      url,
      isGovDomain,
      hostname: parsedUrl.hostname,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to validate source',
      message: (error as Error).message,
    });
  }
});

/**
 * POST /admin/knowledge/register-source
 * Register a new source for scheduled refresh
 */
router.post('/register-source', async (req: Request, res: Response) => {
  const correlationId = observability.generateCorrelationId();

  try {
    const { url, name, refreshIntervalHours = 24 } = req.body;

    if (!url || !name) {
      res.status(400).json({
        success: false,
        error: 'URL and name are required',
        correlationId,
      });
      return;
    }

    backgroundIngestion.registerSource({
      url,
      name,
      refreshIntervalHours,
      retryCount: 0,
      maxRetries: 3,
    });

    res.status(201).json({
      success: true,
      correlationId,
      timestamp: new Date().toISOString(),
      message: `Source registered: ${name}`,
      source: {
        url,
        name,
        refreshIntervalHours,
      },
    });

    auditAdmin('source_added', {
      adminUserId: (req as any).user?.id || 'anonymous',
      targetResourceId: url,
      outcome: 'success',
      correlationId,
      details: { name, refreshIntervalHours },
    });

    logInfo('AdminKnowledge', 'Source registered', { 
      correlationId, 
      url,
      name,
      refreshIntervalHours,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to register source',
      message: (error as Error).message,
    });
  }
});

export default router;
