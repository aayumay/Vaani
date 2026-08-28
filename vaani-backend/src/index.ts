import express from 'express';
import cors from 'cors';
import config, { validateConfig } from './config';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { createAuthProvider, authMiddleware, optionalAuthMiddleware, developmentOnly } from './middleware/auth';
import { InMemoryKnowledgeStore } from './services/knowledge';
import { KnowledgeService } from './services/knowledge/KnowledgeService';
import { InMemorySchemeStore } from './services/schemes/SchemeStore';
import { SchemeMatcher } from './services/eligibility/SchemeMatcher';
import { EligibilityReevaluationService } from './services/eligibility/EligibilityReevaluationService';
import { createKnowledgeRoutes } from './routes/knowledge';
import { createSchemeRoutes } from './routes/schemes';
import { createConversationRoutes } from './routes/conversation';
import { createDocumentRoutes } from './routes/documents';
import { DocumentProcessorService } from './services/documents/DocumentProcessor';
import { createGeminiVisionProvider } from './services/documents/GeminiVisionOCRProvider';
import { createOCRProvider } from './services/documents/MockOCRProvider';
import { createAIProvider } from './services/ai/GeminiProvider';
import { loadDemoKnowledge } from './data/demoKnowledge';

async function main() {
  // Validate configuration
  validateConfig();
  
  const app = express();
  
  // Middleware
  app.use(cors());
  app.use(express.json());
  
  // Initialize stores
  console.log('🔧 Initializing services...');
  
  // Knowledge store
  const knowledgeStore = new InMemoryKnowledgeStore();
  await knowledgeStore.initialize();
  
  // Knowledge service
  const knowledgeService = new KnowledgeService(knowledgeStore);
  
  // Load demo knowledge
  await loadDemoKnowledge(knowledgeService);
  
  // Scheme store
  const schemeStore = new InMemorySchemeStore();
  await schemeStore.initialize();
  
  // Scheme matcher
  const schemeMatcher = new SchemeMatcher(schemeStore);
  
  // Eligibility re-evaluation service
  const eligibilityService = new EligibilityReevaluationService(schemeStore);
  
  // Authentication provider
  const authProvider = createAuthProvider();
  
  // Apply optional auth middleware globally (attaches user if available)
  app.use(optionalAuthMiddleware(authProvider));
  
  // AI Provider (Gemini or Mock)
  const aiProvider = createAIProvider();
  const aiAvailable = await aiProvider.isAvailable();
  
  // Document processing - Try Gemini Vision first, fall back to Mock
  let ocrProvider = createGeminiVisionProvider();
  let ocrProviderType = 'gemini-vision';
  
  if (!ocrProvider) {
    ocrProvider = createOCRProvider();
    ocrProviderType = 'mock';
    console.log('[OCRProvider] Falling back to MockOCRProvider (GEMINI_API_KEY not set)');
  }
  
  const documentProcessor = new DocumentProcessorService(ocrProvider);
  
  // Enhanced health check - Phase 7
  app.get('/health', async (_req, res) => {
    const stats = await knowledgeService.getStats();
    const aiAvailable = await aiProvider.isAvailable();
    
    // Phase 7: Get extended health metrics
    let health = { totalDocuments: 0, totalChunks: 0, trustStats: { official: 0, verified: 0, community: 0, demo: 0 }, freshnessStats: { fresh: 0, aging: 0, stale: 0, expired: 0 }, conflicts: 0 };
    if ('getHealth' in knowledgeStore && knowledgeStore.getHealth) {
      health = await knowledgeStore.getHealth();
    }
    
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      providers: {
        ai: aiAvailable ? 'gemini' : 'mock',
        ocr: ocrProviderType,
        knowledge: 'hybrid-retrieval',
      },
      knowledge: {
        documents: stats.documentCount,
        chunks: stats.chunkCount,
        // Phase 7: Trust and freshness
        trust: health.trustStats,
        freshness: health.freshnessStats,
        trustedSources: health.trustStats.official + health.trustStats.verified,
        conflicts: health.conflicts,
      },
      schemes: await schemeStore.getSchemeCount(),
      activeSessions: 0,
    });
  });
  
  // API routes
  app.use('/api/v1/knowledge', createKnowledgeRoutes(knowledgeService));
  app.use('/api/v1/schemes', createSchemeRoutes(schemeStore, schemeMatcher));
  app.use('/api/v1/conversation', createConversationRoutes(knowledgeService, schemeMatcher, aiProvider));
  app.use('/api/v1/documents', createDocumentRoutes(documentProcessor));
  
  // Error handling
  app.use(notFoundHandler);
  app.use(errorHandler);
  
  // Start server
  app.listen(config.port, () => {
    console.log(`
╔═══════════════════════════════════════════════════════════╗
║                                                           ║
║   🎙️  VAANI BACKEND SERVICE                                ║
║                                                           ║
║   Server running on: http://localhost:${config.port}             ║
║                                                           ║
║   AI Provider:     ${aiAvailable ? 'Gemini' : 'Mock         '.padEnd(24)}║
║   OCR Provider:    ${ocrProviderType.padEnd(24)}║
║                                                           ║
║   Endpoints:                                              ║
║   • POST /api/v1/conversation - Chat with Vaani          ║
║   • GET  /api/v1/knowledge        - List knowledge         ║
║   • POST /api/v1/documents/process - Process document      ║
║   • POST /api/v1/documents/confirm - Confirm extraction   ║
║                                                           ║
╚═══════════════════════════════════════════════════════════╝
    `);
  });
  
  // Graceful shutdown
  process.on('SIGTERM', () => {
    console.log('Shutting down gracefully...');
    process.exit(0);
  });
  
  process.on('SIGINT', () => {
    console.log('Shutting down gracefully...');
    process.exit(0);
  });
}

main().catch(console.error);
