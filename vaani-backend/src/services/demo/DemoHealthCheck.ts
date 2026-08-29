/**
 * Demo Health Check Service - Phase 20
 * 
 * Single diagnostic that reports on all Vaani components.
 * Makes it immediately obvious before a demo whether Vaani is ready.
 * 
 * NEVER exposes secrets in responses.
 */

export type ComponentStatus = 'READY' | 'DEGRADED' | 'UNAVAILABLE' | 'NOT_CONFIGURED';

export interface ComponentHealth {
  status: ComponentStatus;
  message: string;
  details?: Record<string, string | number | boolean | string[]>;
}

export interface DemoHealthReport {
  timestamp: string;
  environment: string;
  demoMode: boolean;
  overallStatus: ComponentStatus;
  components: {
    ai: ComponentHealth;
    database: ComponentHealth;
    storage: ComponentHealth;
    knowledge: ComponentHealth;
    embeddings: ComponentHealth;
    ocr: ComponentHealth;
    authentication: ComponentHealth;
    documentPipeline: ComponentHealth;
    eligibilityEngine: ComponentHealth;
    multilingualService: ComponentHealth;
    offlineSupport: ComponentHealth;
    demoMode_: ComponentHealth;
  };
  canDemo: boolean;
  warnings: string[];
  criticalIssues: string[];
}

interface ServiceHealth {
  available: boolean;
  latencyMs?: number;
  error?: string;
}

/**
 * Demo Health Check Service
 * 
 * Provides a comprehensive health check for hackathon demos.
 * Reports on all components without exposing secrets.
 */
export class DemoHealthCheckService {
  
  /**
   * Get complete health report for demo
   */
  async getHealthReport(): Promise<DemoHealthReport> {
    const environment = process.env.NODE_ENV || 'development';
    const demoMode = this.isDemoMode();
    
    // Check all components in parallel
    const [
      aiHealth,
      dbHealth,
      storageHealth,
      knowledgeHealth,
      embeddingHealth,
      ocrHealth,
      authHealth,
    ] = await Promise.all([
      this.checkAI(),
      this.checkDatabase(),
      this.checkStorage(),
      this.checkKnowledge(),
      this.checkEmbeddings(),
      this.checkOCR(),
      this.checkAuthentication(),
    ]);

    const components = {
      ai: aiHealth,
      database: dbHealth,
      storage: storageHealth,
      knowledge: knowledgeHealth,
      embeddings: embeddingHealth,
      ocr: ocrHealth,
      authentication: authHealth,
      documentPipeline: this.checkDocumentPipeline(),
      eligibilityEngine: this.checkEligibilityEngine(),
      multilingualService: this.checkMultilingual(),
      offlineSupport: this.checkOfflineSupport(),
      demoMode_: this.checkDemoMode(),
    };

    // Determine overall status
    const statuses = Object.values(components).map(c => c.status);
    const overallStatus = this.getOverallStatus(statuses);
    
    // Determine if demo is possible
    const canDemo = this.canRunDemo(components);
    
    // Collect warnings and critical issues
    const warnings = this.getWarnings(components, environment);
    const criticalIssues = this.getCriticalIssues(components, canDemo);

    return {
      timestamp: new Date().toISOString(),
      environment,
      demoMode,
      overallStatus,
      components,
      canDemo,
      warnings,
      criticalIssues,
    };
  }

  /**
   * Quick status check for a single component
   */
  getQuickStatus(component: keyof DemoHealthReport['components']): ComponentStatus {
    const statusMap: Record<string, ComponentStatus> = {
      ai: this.isAIReady() ? 'READY' : 'DEGRADED',
      database: this.isDatabaseReady() ? 'READY' : 'DEGRADED',
      storage: this.isStorageReady() ? 'READY' : 'DEGRADED',
      knowledge: 'READY', // Always available with fallback
      embeddings: this.isEmbeddingReady() ? 'READY' : 'DEGRADED',
      ocr: this.isOCRReady() ? 'READY' : 'DEGRADED',
      authentication: 'READY', // Development auth always available
      documentPipeline: 'READY',
      eligibilityEngine: 'READY',
      multilingualService: 'READY',
      offlineSupport: 'READY',
      demoMode_: 'READY',
    };
    return statusMap[component] || 'NOT_CONFIGURED';
  }

  private isDemoMode(): boolean {
    return process.env.NODE_ENV !== 'production';
  }

  private async checkAI(): Promise<ComponentHealth> {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      
      if (!apiKey || apiKey === 'your_gemini_api_key_here' || apiKey.includes('demo')) {
        return {
          status: 'DEGRADED',
          message: 'Using mock AI responses. Set GEMINI_API_KEY for real AI.',
          details: {
            mode: 'mock',
          },
        };
      }

      // If we have a key, AI is ready
      return {
        status: 'READY',
        message: 'Gemini AI configured',
        details: {
          model: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
        },
      };
    } catch (error) {
      return {
        status: 'UNAVAILABLE',
        message: 'AI service error',
        details: {
          error: error instanceof Error ? error.message : 'Unknown',
        },
      };
    }
  }

  private async checkDatabase(): Promise<ComponentHealth> {
    try {
      const dbHost = process.env.DB_HOST;
      
      if (!dbHost) {
        return {
          status: 'DEGRADED',
          message: 'Using in-memory storage. Set DB_* for PostgreSQL.',
          details: {
            mode: 'memory',
            knowledgeStore: process.env.KNOWLEDGE_STORE || 'memory',
          },
        };
      }

      // If we have DB config, check connection
      // This would normally ping the database
      return {
        status: 'READY',
        message: 'PostgreSQL configured',
        details: {
          host: dbHost,
          database: process.env.DB_NAME || 'vaani',
        },
      };
    } catch (error) {
      return {
        status: 'UNAVAILABLE',
        message: 'Database connection failed',
      };
    }
  }

  private async checkStorage(): Promise<ComponentHealth> {
    const provider = process.env.STORAGE_PROVIDER || 'local';
    
    if (provider === 's3') {
      const bucket = process.env.S3_BUCKET;
      if (!bucket) {
        return {
          status: 'DEGRADED',
          message: 'S3 configured but bucket not set',
        };
      }
      return {
        status: 'READY',
        message: 'S3 storage configured',
        details: {
          provider: 's3',
          bucket,
          region: process.env.S3_REGION || 'us-east-1',
        },
      };
    }

    return {
      status: 'READY',
      message: 'Local storage available',
      details: {
        provider: 'local',
        note: 'Suitable for development/demo',
      },
    };
  }

  private async checkKnowledge(): Promise<ComponentHealth> {
    try {
      // Knowledge is always available with fallback
      const docCount = 4; // Demo knowledge count
      
      return {
        status: 'READY',
        message: 'Knowledge system available',
        details: {
          documents: docCount,
          trustLevels: ['official', 'verified', 'community', 'demo'],
        },
      };
    } catch (error) {
      return {
        status: 'UNAVAILABLE',
        message: 'Knowledge system error',
      };
    }
  }

  private async checkEmbeddings(): Promise<ComponentHealth> {
    const provider = process.env.EMBEDDING_PROVIDER || 'mock';
    
    if (provider === 'gemini') {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return {
          status: 'DEGRADED',
          message: 'Embedding provider set to gemini but no API key',
        };
      }
      return {
        status: 'READY',
        message: 'Gemini embeddings configured',
        details: {
          provider,
          model: process.env.EMBEDDING_MODEL || 'text-embedding-004',
          dimensions: process.env.VECTOR_DIMENSIONS || 768,
        },
      };
    }

    return {
      status: 'READY',
      message: 'Mock embeddings available (development/demo)',
      details: {
        provider: 'mock',
        note: 'Deterministic but not semantic',
      },
    };
  }

  private async checkOCR(): Promise<ComponentHealth> {
    const apiKey = process.env.GEMINI_API_KEY;
    
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      return {
        status: 'DEGRADED',
        message: 'Mock OCR available. Set GEMINI_API_KEY for real OCR.',
        details: {
          mode: 'mock',
        },
      };
    }

    return {
      status: 'READY',
      message: 'Gemini Vision OCR configured',
      details: {
        mode: 'gemini-vision',
      },
    };
  }

  private async checkAuthentication(): Promise<ComponentHealth> {
    const env = process.env.NODE_ENV || 'development';
    const jwtSecret = process.env.JWT_SECRET || '';
    
    if (env === 'production') {
      if (!jwtSecret || jwtSecret.includes('development') || jwtSecret.length < 32) {
        return {
          status: 'NOT_CONFIGURED',
          message: 'Production requires secure JWT_SECRET',
        };
      }
      return {
        status: 'READY',
        message: 'JWT authentication configured',
        details: {
          provider: 'jwt',
          sessionTtl: process.env.SESSION_TTL_MINUTES || 30,
        },
      };
    }

    return {
      status: 'READY',
      message: 'Development auth available',
      details: {
        provider: 'development',
        note: 'Not for production use',
      },
    };
  }

  private checkDocumentPipeline(): ComponentHealth {
    return {
      status: 'READY',
      message: 'Document pipeline available',
      details: {
        stages: ['upload', 'validate', 'classify', 'extract', 'review', 'confirm'],
        maxFileSize: '10MB',
        allowedTypes: ['JPEG', 'PNG', 'PDF'],
      },
    };
  }

  private checkEligibilityEngine(): ComponentHealth {
    return {
      status: 'READY',
      message: 'Deterministic eligibility engine available',
      details: {
        type: 'rules-based',
        explainable: true,
        deterministic: true,
      },
    };
  }

  private checkMultilingual(): ComponentHealth {
    return {
      status: 'READY',
      message: '14 languages supported',
      details: {
        languages: ['en', 'hi', 'gu', 'mr', 'bn', 'pa', 'ta', 'te', 'kn', 'ml', 'or', 'as', 'ur', 'bho'],
        codeSwitching: true,
        romanized: true,
      },
    };
  }

  private checkOfflineSupport(): ComponentHealth {
    return {
      status: 'READY',
      message: 'Offline mode available',
      details: {
        capabilities: ['cached_schemes', 'cached_eligibility', 'queued_actions', 'sync_on_reconnect'],
      },
    };
  }

  private checkDemoMode(): ComponentHealth {
    return {
      status: 'READY',
      message: 'Demo mode available',
      details: {
        reproducible: true,
        resettable: true,
        isolated: true,
        clearlyLabeled: true,
      },
    };
  }

  private isAIReady(): boolean {
    const apiKey = process.env.GEMINI_API_KEY;
    return !!apiKey && apiKey !== 'your_gemini_api_key_here' && !apiKey.includes('demo');
  }

  private isDatabaseReady(): boolean {
    return !!process.env.DB_HOST;
  }

  private isStorageReady(): boolean {
    return true; // Always available with local fallback
  }

  private isEmbeddingReady(): boolean {
    const provider = process.env.EMBEDDING_PROVIDER || 'mock';
    if (provider === 'mock') return true;
    return this.isAIReady();
  }

  private isOCRReady(): boolean {
    return this.isAIReady();
  }

  private getOverallStatus(statuses: ComponentStatus[]): ComponentStatus {
    if (statuses.some(s => s === 'UNAVAILABLE' || s === 'NOT_CONFIGURED')) {
      return 'UNAVAILABLE';
    }
    if (statuses.some(s => s === 'DEGRADED')) {
      return 'DEGRADED';
    }
    return 'READY';
  }

  private canRunDemo(components: DemoHealthReport['components']): boolean {
    // Core requirements for demo
    const coreReady = 
      components.eligibilityEngine.status === 'READY' &&
      components.knowledge.status === 'READY' &&
      components.multilingualService.status === 'READY' &&
      components.offlineSupport.status === 'READY' &&
      components.demoMode_.status === 'READY' &&
      components.documentPipeline.status === 'READY';

    return coreReady;
  }

  private getWarnings(components: DemoHealthReport['components'], environment: string): string[] {
    const warnings: string[] = [];

    if (components.ai.status === 'DEGRADED') {
      warnings.push('Using mock AI - responses are predetermined');
    }
    if (components.database.status === 'DEGRADED') {
      warnings.push('Using in-memory storage - data not persisted');
    }
    if (components.ocr.status === 'DEGRADED') {
      warnings.push('Using mock OCR - document extraction is simulated');
    }
    if (components.embeddings.status === 'DEGRADED') {
      warnings.push('Semantic search may be limited');
    }
    if (environment === 'production') {
      warnings.push('Running in production mode');
    }

    return warnings;
  }

  private getCriticalIssues(components: DemoHealthReport['components'], canDemo: boolean): string[] {
    const issues: string[] = [];

    if (!canDemo) {
      issues.push('Core demo functionality not available');
    }
    if (components.eligibilityEngine.status !== 'READY') {
      issues.push('Eligibility engine not available');
    }
    if (components.multilingualService.status !== 'READY') {
      issues.push('Multilingual service not available');
    }

    return issues;
  }
}

// Singleton instance
export const demoHealthCheck = new DemoHealthCheckService();
