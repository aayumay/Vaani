/**
 * Test harness for the conversation route.
 *
 * Lets test files call the route handler directly without booting a
 * real network port. The harness wires up a real KnowledgeService,
 * SchemeMatcher, and AIProvider using the in-memory stores +
 * MockAIProvider so the tests are deterministic and run fast.
 *
 * We mount the route on a real Express app, then drive it through
 * a tiny in-process request shim that mirrors Express's req/res
 * enough to make the route handler behave as if called via HTTP.
 */

import { InMemoryKnowledgeStore } from '../../services/knowledge';
import { KnowledgeService } from '../../services/knowledge/KnowledgeService';
import { InMemorySchemeStore } from '../../services/schemes/SchemeStore';
import { SchemeMatcher } from '../../services/eligibility/SchemeMatcher';
import { MockAIProvider } from '../../services/ai/GeminiProvider';
import { createConversationRoutes } from '../../routes/conversation';
import { loadDemoKnowledge } from '../../data/demoKnowledge';
import type { ConversationRequest } from '../../types';

// Module-level singletons (so multi-call tests share the same session map)
let app: any;
let initialized = false;

async function ensureInit() {
  if (initialized) return;
  const express = require('express');
  const cors = require('cors');
  const knowledgeStore = new InMemoryKnowledgeStore();
  await knowledgeStore.initialize();
  const knowledgeService = new KnowledgeService(knowledgeStore);
  try {
    await loadDemoKnowledge(knowledgeService);
  } catch {
    // Demo knowledge may not exist in this stripped harness; non-fatal.
  }
  const schemeStore = new InMemorySchemeStore();
  await schemeStore.initialize();
  const schemeMatcher = new SchemeMatcher(schemeStore);
  const aiProvider = new MockAIProvider();
  const appInstance = express();
  appInstance.use(cors());
  appInstance.use(express.json({ limit: '5mb' }));
  appInstance.use(
    '/api/v1/conversation',
    createConversationRoutes(knowledgeService, schemeMatcher, aiProvider)
  );
  appInstance.get('/health', (_req: any, res: any) => res.json({ status: 'ok' }));
  app = appInstance;
  initialized = true;
}

/**
 * Issue a POST /api/v1/conversation in-process. We use Node's built-in
 * http module against an ephemeral server so we go through Express's
 * real request pipeline (including body parsing, CORS, error handler,
 * etc).
 */
export async function handleConversation(
  body: Partial<ConversationRequest>
): Promise<{ status: number; body: any }> {
  await ensureInit();
  const http = require('http');
  return await new Promise((resolve, reject) => {
    const server = app.listen(0, () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const data = JSON.stringify(body);
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/v1/conversation',
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(data),
          },
        },
        (res: any) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            let parsed: any = text;
            try {
              parsed = JSON.parse(text);
            } catch {
              // Leave as text
            }
            server.close();
            resolve({ status: res.statusCode || 0, body: parsed });
          });
        }
      );
      req.on('error', (e: any) => {
        server.close();
        reject(e);
      });
      req.write(data);
      req.end();
    });
  });
}

export function reset() {
  if (app && typeof app.close === 'function') {
    try { app.close(); } catch { /* ignore */ }
  }
  initialized = false;
  app = null as any;
}
