import express from 'express';
import cors from 'cors';
import config, { validateConfig } from './config';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { InMemoryKnowledgeStore } from './services/knowledge';
import { KnowledgeService } from './services/knowledge/KnowledgeService';
import { InMemorySchemeStore } from './services/schemes/SchemeStore';
import { SchemeMatcher } from './services/eligibility/SchemeMatcher';
import { createKnowledgeRoutes } from './routes/knowledge';
import { createSchemeRoutes } from './routes/schemes';
import { createConversationRoutes } from './routes/conversation';
import { createDocumentRoutes } from './routes/documents';
import { DocumentProcessorService } from './services/documents/DocumentProcessor';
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
  
  // AI Provider (Gemini or Mock)
  const aiProvider = createAIProvider();
  
  // Document processing
  const ocrProvider = createOCRProvider();
  const documentProcessor = new DocumentProcessorService(ocrProvider);
  
  // Health check
  app.get('/health', async (_req, res) => {
    const stats = await knowledgeService.getStats();
    const aiAvailable = await aiProvider.isAvailable();
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      knowledgeDocuments: stats.documentCount,
      knowledgeChunks: stats.chunkCount,
      schemes: await schemeStore.getSchemeCount(),
      aiProvider: aiAvailable ? 'gemini' : 'mock',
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
║   Endpoints:                                              ║
║   • POST /api/v1/conversation - Chat with Vaani           ║
║   • GET  /api/v1/knowledge        - List knowledge        ║
║   • POST /api/v1/knowledge/ingest - Add knowledge         ║
║   • GET  /api/v1/schemes          - List schemes          ║
║   • POST /api/v1/schemes/evaluate - Evaluate eligibility  ║
║                                                           ║
║   ⚠️  Knowledge ingestion is DEVELOPMENT ONLY              ║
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
