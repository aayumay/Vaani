import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '..', '.env') });

interface Config {
  port: number;
  geminiApiKey: string | undefined;
  geminiModel: string;
  embeddingModel: string;
  knowledgeStore: 'memory' | 'postgres';
  sessionTtlMinutes: number;
  maxHistoryTurns: number;
  postgresConfig: {
    host: string | undefined;
    port: number;
    database: string | undefined;
    user: string | undefined;
    password: string | undefined;
  };
}

const config: Config = {
  port: parseInt(process.env.PORT || '3001', 10),
  geminiApiKey: process.env.GEMINI_API_KEY,
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
  embeddingModel: process.env.EMBEDDING_MODEL || 'text-embedding-004',
  knowledgeStore: (process.env.KNOWLEDGE_STORE as 'memory' | 'postgres') || 'memory',
  sessionTtlMinutes: parseInt(process.env.SESSION_TTL_MINUTES || '30', 10),
  maxHistoryTurns: parseInt(process.env.MAX_HISTORY_TURNS || '20', 10),
  postgresConfig: {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  },
};

// Validate required configuration
export function validateConfig(): void {
  if (!config.geminiApiKey) {
    console.warn('⚠️  GEMINI_API_KEY not set. Using mock AI responses.');
  }
  if (config.knowledgeStore === 'postgres') {
    const { host, database, user, password } = config.postgresConfig;
    if (!host || !database || !user || !password) {
      throw new Error('PostgreSQL configuration incomplete. Set DB_HOST, DB_NAME, DB_USER, DB_PASSWORD.');
    }
  }
}

export default config;
