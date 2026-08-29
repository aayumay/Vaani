/**
 * Production Embedding Provider - Phase 13
 * 
 * Multi-backend embedding abstraction with retry/timeout handling.
 */

import { getEmbeddingConfig } from '../../config.database';

export interface EmbeddingResult {
  embedding: number[];
  model: string;
  dimensions: number;
}

export interface IEmbeddingProvider {
  embed(text: string): Promise<EmbeddingResult>;
  embedBatch(texts: string[]): Promise<EmbeddingResult[]>;
  isAvailable(): boolean;
  getModel(): string;
  getDimensions(): number;
}

export class MockEmbeddingProvider implements IEmbeddingProvider {
  private dimensions: number;

  constructor() {
    const config = getEmbeddingConfig();
    this.dimensions = parseInt(process.env.VECTOR_DIMENSIONS || '768', 10);
  }

  async embed(text: string): Promise<EmbeddingResult> {
    // Deterministic mock embedding based on text hash
    const seed = this.hashString(text);
    const embedding = new Array(this.dimensions);
    
    for (let i = 0; i < this.dimensions; i++) {
      const x = Math.sin(seed + i * 12.9898) * 43758.5453;
      embedding[i] = x - Math.floor(x);
    }
    
    // Normalize
    const norm = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
    const normalized = embedding.map(val => val / norm);

    return {
      embedding: normalized,
      model: 'mock',
      dimensions: this.dimensions,
    };
  }

  async embedBatch(texts: string[]): Promise<EmbeddingResult[]> {
    return Promise.all(texts.map(text => this.embed(text)));
  }

  isAvailable(): boolean {
    return true; // Always available in development
  }

  getModel(): string {
    return 'mock';
  }

  getDimensions(): number {
    return this.dimensions;
  }

  private hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash);
  }
}

export class GeminiEmbeddingProvider implements IEmbeddingProvider {
  private model: string;
  private dimensions: number;
  private apiKey: string;
  private retryAttempts: number;
  private retryDelay: number;
  private timeout: number;
  private genAI: any = null;

  constructor() {
    const config = getEmbeddingConfig();
    this.model = config.model;
    this.dimensions = parseInt(process.env.VECTOR_DIMENSIONS || '768', 10);
    this.apiKey = process.env.GEMINI_API_KEY || '';
    this.retryAttempts = config.retryAttempts;
    this.retryDelay = config.retryDelay;
    this.timeout = config.timeout;
  }

  private async getClient(): Promise<any> {
    if (!this.genAI && this.apiKey) {
      const { GoogleGenerativeAI } = await import('@google/generative-ai');
      this.genAI = new GoogleGenerativeAI(this.apiKey);
    }
    return this.genAI;
  }

  async embed(text: string): Promise<EmbeddingResult> {
    const client = await this.getClient();
    
    if (!client) {
      console.warn('[Embedding] Gemini not available, using mock');
      const mock = new MockEmbeddingProvider();
      return mock.embed(text);
    }

    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < this.retryAttempts; attempt++) {
      try {
        const model = client.getGenerativeModel({ model: this.model });
        
        // Use embeddings API with timeout
        const result = await Promise.race([
          model.embedContent(text),
          new Promise<never>((_, reject) => 
            setTimeout(() => reject(new Error('Embedding timeout')), this.timeout)
          ),
        ]);

        const embedding = result.embedding?.values || [];
        
        return {
          embedding,
          model: this.model,
          dimensions: embedding.length,
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.warn(`[Embedding] Attempt ${attempt + 1} failed:`, lastError.message);
        
        if (attempt < this.retryAttempts - 1) {
          await this.delay(this.retryDelay);
        }
      }
    }

    console.error('[Embedding] All retries failed, using mock');
    const mock = new MockEmbeddingProvider();
    return mock.embed(text);
  }

  async embedBatch(texts: string[]): Promise<EmbeddingResult[]> {
    // Process in batches
    const config = getEmbeddingConfig();
    const batchSize = config.batchSize;
    const results: EmbeddingResult[] = [];

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const batchResults = await Promise.all(batch.map(text => this.embed(text)));
      results.push(...batchResults);
    }

    return results;
  }

  isAvailable(): boolean {
    return !!this.apiKey;
  }

  getModel(): string {
    return this.model;
  }

  getDimensions(): number {
    return this.dimensions;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export class OpenAIEmbeddingProvider implements IEmbeddingProvider {
  private model: string;
  private dimensions: number;
  private apiKey: string;
  private retryAttempts: number;
  private retryDelay: number;
  private timeout: number;

  constructor() {
    const config = getEmbeddingConfig();
    this.model = config.model.startsWith('text-embedding') 
      ? config.model 
      : 'text-embedding-3-small';
    this.dimensions = parseInt(process.env.VECTOR_DIMENSIONS || '768', 10);
    this.apiKey = process.env.OPENAI_API_KEY || '';
    this.retryAttempts = config.retryAttempts;
    this.retryDelay = config.retryDelay;
    this.timeout = config.timeout;
  }

  async embed(text: string): Promise<EmbeddingResult> {
    if (!this.apiKey) {
      console.warn('[Embedding] OpenAI not configured, using mock');
      const mock = new MockEmbeddingProvider();
      return mock.embed(text);
    }

    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt < this.retryAttempts; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), this.timeout);

        const response = await fetch('https://api.openai.com/v1/embeddings', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: this.model,
            input: text,
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`OpenAI API error: ${response.status}`);
        }

        const data: { data?: Array<{ embedding: number[] }> } = await response.json();
        const embedding = data.data?.[0]?.embedding || [];

        return {
          embedding,
          model: this.model,
          dimensions: embedding.length,
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.warn(`[Embedding] OpenAI attempt ${attempt + 1} failed:`, lastError.message);
        
        if (attempt < this.retryAttempts - 1) {
          await this.delay(this.retryDelay);
        }
      }
    }

    console.error('[Embedding] OpenAI failed, using mock');
    const mock = new MockEmbeddingProvider();
    return mock.embed(text);
  }

  async embedBatch(texts: string[]): Promise<EmbeddingResult[]> {
    const config = getEmbeddingConfig();
    const batchSize = config.batchSize;
    const results: EmbeddingResult[] = [];

    for (let i = 0; i < texts.length; i += batchSize) {
      const batch = texts.slice(i, i + batchSize);
      const batchResults = await Promise.all(batch.map(text => this.embed(text)));
      results.push(...batchResults);
    }

    return results;
  }

  isAvailable(): boolean {
    return !!this.apiKey;
  }

  getModel(): string {
    return this.model;
  }

  getDimensions(): number {
    return this.dimensions;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Factory function
 */
export function createEmbeddingProvider(): IEmbeddingProvider {
  const config = getEmbeddingConfig();

  switch (config.provider) {
    case 'gemini':
      if (process.env.GEMINI_API_KEY) {
        console.log(`🤖 Using Gemini Embeddings: ${config.model}`);
        return new GeminiEmbeddingProvider();
      }
      console.warn('⚠️  GEMINI_API_KEY not set, falling back to mock');
      return new MockEmbeddingProvider();

    case 'openai':
      if (process.env.OPENAI_API_KEY) {
        console.log(`🤖 Using OpenAI Embeddings: ${config.model}`);
        return new OpenAIEmbeddingProvider();
      }
      console.warn('⚠️  OPENAI_API_KEY not set, falling back to mock');
      return new MockEmbeddingProvider();

    default:
      console.log('🤖 Using Mock Embeddings');
      return new MockEmbeddingProvider();
  }
}

/**
 * Singleton instance
 */
let embeddingProvider: IEmbeddingProvider | null = null;

export function getEmbeddingProvider(): IEmbeddingProvider {
  if (!embeddingProvider) {
    embeddingProvider = createEmbeddingProvider();
  }
  return embeddingProvider;
}
