import { Router, Request, Response } from 'express';
import { KnowledgeService } from '../services/knowledge/KnowledgeService';
import { KnowledgeIngestionRequest } from '../types';
import { trustedSourceRegistry } from '../services/knowledge';
import { knowledgeFreshnessService } from '../services/knowledge';
import { knowledgeConflictResolver } from '../services/knowledge';
import { createKnowledgeIngestionService, KnowledgeIngestionService } from '../services/knowledge/KnowledgeIngestionService';
import { authMiddleware, optionalAuthMiddleware, createAuthProvider } from '../middleware/auth';

// Auth middleware factory
const createAuth = () => authMiddleware(createAuthProvider());

export function createKnowledgeRoutes(
  knowledgeService: KnowledgeService,
  ingestionService?: KnowledgeIngestionService
): Router {
  const router = Router();
  const ingestion = ingestionService || createKnowledgeIngestionService(knowledgeService.getStore());

  /**
   * POST /api/v1/knowledge/ingest
   * Ingest a new knowledge document
   * 
   * DEVELOPMENT ONLY - No authentication implemented yet
   */
  router.post('/ingest', async (req: Request, res: Response) => {
    try {
      const request: KnowledgeIngestionRequest = req.body;

      // Validate required fields
      if (!request.title || !request.content) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields: title, content',
        });
      }

      if (!request.source?.publisher) {
        return res.status(400).json({
          success: false,
          message: 'Missing required field: source.publisher',
        });
      }

      if (!request.source?.sourceType) {
        return res.status(400).json({
          success: false,
          message: 'Missing required field: source.sourceType',
        });
      }

      const loader = knowledgeService.getDocumentLoader();
      const result = await loader.ingestDocument(request);

      res.status(result.success ? 201 : 400).json(result);
    } catch (error) {
      console.error('Knowledge ingestion error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error',
      });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Phase 12: URL-based ingestion endpoints
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * POST /api/v1/knowledge/ingest-url
   * Ingest content from a URL
   * Requires admin authentication in production
   */
  router.post('/ingest-url', createAuth(), async (req: Request, res: Response) => {
    try {
      const { url, category, language, tags, title, forceRefresh } = req.body;

      if (!url) {
        return res.status(400).json({
          success: false,
          error: 'URL is required',
        });
      }

      const result = await ingestion.ingestFromUrl(url, {
        category,
        language,
        tags,
        title,
        forceRefresh,
      });

      res.status(result.success ? 201 : 400).json({
        success: result.success,
        metadata: result.metadata,
        warnings: result.warnings,
        error: result.error,
        note: 'URL ingestion endpoint',
      });
    } catch (error) {
      console.error('URL ingestion error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  });

  /**
   * POST /api/v1/knowledge/refresh/:documentId
   * Refresh a document by re-ingesting from its source URL
   */
  router.post('/refresh/:documentId', createAuth(), async (req: Request, res: Response) => {
    try {
      const result = await ingestion.refresh(req.params.documentId);

      res.status(result.success ? 200 : 400).json({
        success: result.success,
        metadata: result.metadata,
        warnings: result.warnings,
        error: result.error,
      });
    } catch (error) {
      console.error('Refresh error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  });

  /**
   * GET /api/v1/knowledge/:id/history
   * Get version history for a document
   */
  router.get('/:id/history', async (req: Request, res: Response) => {
    try {
      const history = await ingestion.getVersionHistory(req.params.id);

      res.json(history);
    } catch (error) {
      console.error('Get history error:', error);
      res.status(500).json({
        error: 'Internal server error',
      });
    }
  });

  /**
   * GET /api/v1/knowledge/:id/provenance
   * Get provenance information for a document
   */
  router.get('/:id/provenance', async (req: Request, res: Response) => {
    try {
      const store = knowledgeService.getStore();
      const document = await store.getDocument(req.params.id);

      if (!document) {
        return res.status(404).json({
          error: 'Document not found',
        });
      }

      const freshness = knowledgeFreshnessService.getFreshness({
        lastVerifiedAt: document.source.lastUpdated,
        publishedAt: document.source.effectiveDate,
        category: document.category,
        isDemo: document.source.isDemo,
      });

      res.json({
        documentId: document.id,
        title: document.title,
        version: document.version,
        checksum: document.checksum,
        source: {
          url: document.source.url,
          publisher: document.source.publisher,
          trustLevel: document.source.trustLevel,
          isDemo: document.source.isDemo,
        },
        provenance: {
          createdAt: document.createdAt,
          updatedAt: document.updatedAt,
          lastVerifiedAt: document.source.lastUpdated,
          effectiveFrom: document.source.effectiveDate,
          effectiveUntil: document.source.expiryDate,
        },
        freshness: {
          level: freshness.level,
          daysSinceVerified: freshness.daysSinceVerified,
          daysUntilStale: freshness.daysUntilStale,
        },
        eligibilityTraceable: document.source.trustLevel !== 'demo',
      });
    } catch (error) {
      console.error('Get provenance error:', error);
      res.status(500).json({
        error: 'Internal server error',
      });
    }
  });

  /**
   * GET /api/v1/knowledge
   * List all knowledge documents
   */
  router.get('/', async (req: Request, res: Response) => {
    try {
      const store = knowledgeService.getStore();
      const documents = await store.listDocuments({
        limit: parseInt(req.query.limit as string) || 50,
        offset: parseInt(req.query.offset as string) || 0,
      });

      const stats = await knowledgeService.getStats();

      res.json({
        documents,
        total: stats.documentCount,
        chunks: stats.chunkCount,
      });
    } catch (error) {
      console.error('List documents error:', error);
      res.status(500).json({
        message: 'Internal server error',
      });
    }
  });

  /**
   * GET /api/v1/knowledge/:id
   * Get a specific document
   */
  router.get('/:id', async (req: Request, res: Response) => {
    try {
      const store = knowledgeService.getStore();
      const document = await store.getDocument(req.params.id);

      if (!document) {
        return res.status(404).json({
          message: 'Document not found',
        });
      }

      const chunks = await store.getChunksForDocument(document.id);

      res.json({
        document,
        chunks,
      });
    } catch (error) {
      console.error('Get document error:', error);
      res.status(500).json({
        message: 'Internal server error',
      });
    }
  });

  /**
   * GET /api/v1/knowledge/stats
   * Get knowledge store statistics
   */
  router.get('/stats', async (_req: Request, res: Response) => {
    try {
      const stats = await knowledgeService.getStats();
      res.json(stats);
    } catch (error) {
      console.error('Get stats error:', error);
      res.status(500).json({
        message: 'Internal server error',
      });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // Phase 12: Additional admin endpoints
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * GET /api/v1/knowledge/conflicts
   * Get all detected knowledge conflicts
   */
  router.get('/conflicts', async (_req: Request, res: Response) => {
    try {
      const store = knowledgeService.getStore();
      const documents = await store.listDocuments({ limit: 1000 });
      const conflicts = knowledgeConflictResolver.detectConflicts(documents);

      res.json({
        totalConflicts: conflicts.length,
        conflicts: conflicts.map(c => ({
          severity: c.severity,
          requiresReview: c.requiresReview,
          conflictingFacts: c.conflictingFacts.map(f => ({
            field: f.field,
            values: f.values.map(v => ({
              value: v.value,
              sourceTitle: v.sourceTitle,
              trustLevel: v.trustLevel,
            })),
            suggestedResolution: f.suggestedResolution,
          })),
        })),
      });
    } catch (error) {
      console.error('Get conflicts error:', error);
      res.status(500).json({
        error: 'Internal server error',
      });
    }
  });

  /**
   * GET /api/v1/knowledge/stale
   * Get documents that need re-verification
   */
  router.get('/stale', async (req: Request, res: Response) => {
    try {
      const store = knowledgeService.getStore();
      const documents = await store.listDocuments({ limit: 1000 });
      
      const staleDocuments: Array<{
        id: string;
        title: string;
        category: string;
        trustLevel: string;
        daysSinceVerified: number;
        freshnessLevel: string;
      }> = [];

      for (const doc of documents) {
        const freshness = knowledgeFreshnessService.getFreshness({
          lastVerifiedAt: doc.source.lastUpdated,
          category: doc.category,
          isDemo: doc.source.isDemo,
        });

        if (freshness.level === 'stale' || freshness.level === 'expired') {
          staleDocuments.push({
            id: doc.id,
            title: doc.title,
            category: doc.category,
            trustLevel: doc.source.trustLevel,
            daysSinceVerified: freshness.daysSinceVerified,
            freshnessLevel: freshness.level,
          });
        }
      }

      res.json({
        totalStale: staleDocuments.length,
        documents: staleDocuments,
      });
    } catch (error) {
      console.error('Get stale error:', error);
      res.status(500).json({
        error: 'Internal server error',
      });
    }
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // DEVELOPMENT ONLY - No authentication implemented yet
  // These endpoints expose internal state and should not be used in production
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * GET /api/v1/knowledge/admin/health
   * DEVELOPMENT ONLY - Knowledge health check
   * Phase 12: Enhanced with detailed statistics
   */
  router.get('/admin/health', async (_req: Request, res: Response) => {
    try {
      const store = knowledgeService.getStore();
      const documents = await store.listDocuments({ limit: 10000 });
      
      // Calculate health statistics
      let official = 0, verified = 0, community = 0, demo = 0;
      let fresh = 0, aging = 0, stale = 0, expired = 0;
      let conflicts = 0;
      let lastIngestionTime: string | undefined;
      
      for (const doc of documents) {
        // Trust level distribution
        if (doc.source.trustLevel === 'official') official++;
        else if (doc.source.trustLevel === 'verified') verified++;
        else if (doc.source.isDemo) demo++;
        else community++;
        
        // Freshness distribution
        const freshness = knowledgeFreshnessService.getFreshness({
          lastVerifiedAt: doc.source.lastUpdated,
          category: doc.category,
          isDemo: doc.source.isDemo,
        });
        
        if (freshness.level === 'fresh') fresh++;
        else if (freshness.level === 'aging') aging++;
        else if (freshness.level === 'stale') stale++;
        else if (freshness.level === 'expired') expired++;
        
        // Track last ingestion
        if (!lastIngestionTime || doc.updatedAt > lastIngestionTime) {
          lastIngestionTime = doc.updatedAt;
        }
      }
      
      // Calculate conflicts
      const allConflicts = knowledgeConflictResolver.detectConflicts(documents);
      conflicts = allConflicts.length;
      
      // Chunk count
      const chunkCount = await store.getChunkCount();
      
      // Trusted domains
      const trustStats = trustedSourceRegistry.getTrustStatistics();
      const trustedDomains = trustedSourceRegistry.getTrustedDomains();

      res.json({
        // Document statistics
        totalDocuments: documents.length,
        totalChunks: chunkCount,
        lastIngestionTime,
        
        // Trust distribution
        trustDistribution: {
          official,
          verified,
          community,
          demo,
        },
        
        // Freshness distribution
        freshnessDistribution: {
          fresh,
          aging,
          stale,
          expired,
        },
        
        // Content statistics
        conflicts: {
          total: conflicts,
          highSeverity: allConflicts.filter(c => c.severity === 'high').length,
          mediumSeverity: allConflicts.filter(c => c.severity === 'medium').length,
          lowSeverity: allConflicts.filter(c => c.severity === 'low').length,
        },
        
        // Trusted domains registry
        trustedDomains: {
          count: trustedDomains.length,
          official: trustStats.official,
          verified: trustStats.verified,
          community: trustStats.community,
        },
        
        note: 'DEVELOPMENT ONLY - No authentication implemented. Do not expose in production.',
      });
    } catch (error) {
      console.error('Health check error:', error);
      res.status(500).json({
        message: 'Internal server error',
      });
    }
  });

  /**
   * GET /api/v1/knowledge/admin/sources
   * DEVELOPMENT ONLY - List all sources with trust levels
   */
  router.get('/admin/sources', async (req: Request, res: Response) => {
    try {
      const store = knowledgeService.getStore();
      const documents = await store.listDocuments({
        trustLevel: req.query.trustLevel as string,
        isDemo: req.query.isDemo === 'true' ? true : req.query.isDemo === 'false' ? false : undefined,
        limit: 100,
      });

      const sources = documents.map(doc => ({
        id: doc.id,
        title: doc.title,
        trustLevel: doc.source.trustLevel,
        isDemo: doc.source.isDemo,
        freshness: knowledgeFreshnessService.getFreshness({
          lastVerifiedAt: doc.source.lastUpdated,
          category: doc.category,
          isDemo: doc.source.isDemo,
        }),
        category: doc.category,
        lastUpdated: doc.source.lastUpdated,
      }));

      res.json({
        sources,
        note: 'DEVELOPMENT ONLY - No authentication implemented',
      });
    } catch (error) {
      console.error('List sources error:', error);
      res.status(500).json({
        message: 'Internal server error',
      });
    }
  });

  /**
   * GET /api/v1/knowledge/admin/trusted-domains
   * DEVELOPMENT ONLY - List trusted domain registry
   */
  router.get('/admin/trusted-domains', async (_req: Request, res: Response) => {
    const domains = trustedSourceRegistry.getTrustedDomains();
    const stats = trustedSourceRegistry.getTrustStatistics();

    res.json({
      domains,
      statistics: stats,
      note: 'DEVELOPMENT ONLY - No authentication implemented',
    });
  });

  /**
   * POST /api/v1/knowledge/admin/validate-source
   * DEVELOPMENT ONLY - Validate a source URL
   */
  router.post('/admin/validate-source', async (req: Request, res: Response) => {
    try {
      const { url } = req.body;

      if (!url) {
        return res.status(400).json({
          valid: false,
          error: 'URL is required',
        });
      }

      const validation = trustedSourceRegistry.validateSource(url);

      res.json({
        ...validation,
        note: 'DEVELOPMENT ONLY - No authentication implemented',
      });
    } catch (error) {
      console.error('Validate source error:', error);
      res.status(500).json({
        message: 'Internal server error',
      });
    }
  });

  /**
   * DELETE /api/v1/knowledge/admin/document/:id
   * DEVELOPMENT ONLY - Delete a knowledge document
   */
  router.delete('/admin/document/:id', async (req: Request, res: Response) => {
    try {
      const store = knowledgeService.getStore();
      const deleted = await store.deleteDocument(req.params.id);

      if (!deleted) {
        return res.status(404).json({
          success: false,
          message: 'Document not found',
        });
      }

      res.json({
        success: true,
        message: 'Document deleted',
        note: 'DEVELOPMENT ONLY - No authentication implemented',
      });
    } catch (error) {
      console.error('Delete document error:', error);
      res.status(500).json({
        message: 'Internal server error',
      });
    }
  });

  return router;
}
