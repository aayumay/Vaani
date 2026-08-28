import config from '../../config';

export interface EmbedderResult {
  embedding: number[];
  model: string;
}

export interface IEmbedder {
  embed(text: string): Promise<number[]>;
  embedBatch(texts: string[]): Promise<number[][]>;
}

export class GeminiEmbedder implements IEmbedder {
  private model: string;

  constructor() {
    this.model = config.embeddingModel;
  }

  async embed(text: string): Promise<number[]> {
    // Dynamic import to handle case where Gemini isn't available
    try {
      const { GoogleGenerativeAI } = await import('@google/generative-ai');
      
      if (!config.geminiApiKey) {
        return this.generateMockEmbedding(text);
      }
      
      const genAI = new GoogleGenerativeAI(config.geminiApiKey);
      const model = genAI.getGenerativeModel({ model: this.model });
      
      // Use embeddings API
      const result = await model.embedContent(text);
      return result.embedding.values as number[];
    } catch (error) {
      console.warn('Gemini embed failed, using mock embedding:', error);
      return this.generateMockEmbedding(text);
    }
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    return Promise.all(texts.map(text => this.embed(text)));
  }

  private generateMockEmbedding(text: string): number[] {
    // Simple hash-based mock embedding for development without API
    const dimension = 768;
    const seed = this.hashString(text);
    const embedding = new Array(dimension);
    
    for (let i = 0; i < dimension; i++) {
      // Generate pseudo-random but deterministic values
      const x = Math.sin(seed + i * 12.9898) * 43758.5453;
      embedding[i] = x - Math.floor(x);
    }
    
    // Normalize
    const norm = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
    return embedding.map(val => val / norm);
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

export class MockEmbedder implements IEmbedder {
  private dimension: number;

  constructor(dimension: number = 768) {
    this.dimension = dimension;
  }

  async embed(text: string): Promise<number[]> {
    const seed = this.hashString(text);
    const embedding = new Array(this.dimension);
    
    for (let i = 0; i < this.dimension; i++) {
      const x = Math.sin(seed + i * 12.9898) * 43758.5453;
      embedding[i] = x - Math.floor(x);
    }
    
    const norm = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
    return embedding.map(val => val / norm);
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    return Promise.all(texts.map(text => this.embed(text)));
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

export function createEmbedder(): IEmbedder {
  if (config.geminiApiKey) {
    return new GeminiEmbedder();
  }
  return new MockEmbedder();
}
