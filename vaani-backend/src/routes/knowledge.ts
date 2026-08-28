import { Router, Request, Response } from 'express';
import { KnowledgeService } from '../services/knowledge/KnowledgeService';
import { KnowledgeIngestionRequest } from '../types';

export function createKnowledgeRoutes(knowledgeService: KnowledgeService): Router {
  const router = Router();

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

  return router;
}
