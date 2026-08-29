/**
 * Background Ingestion Service - Phase 15
 * 
 * Production background job architecture for knowledge refresh.
 * Supports manual, scheduled, and source-specific refresh.
 */

import { auditAdmin } from '../audit/AuditService';
import { logInfo, logWarn, logError } from '../observability/ObservabilityService';

export type IngestionStatus = 
  | 'pending'
  | 'running'
  | 'success'
  | 'partial'
  | 'failed'
  | 'blocked'
  | 'unchanged';

export type IngestionJobType = 
  | 'manual_refresh'
  | 'scheduled_refresh'
  | 'source_specific_refresh'
  | 'full_refresh';

export interface IngestionJob {
  id: string;
  type: IngestionJobType;
  sourceUrl?: string;
  status: IngestionStatus;
  startedAt?: string;
  completedAt?: string;
  totalSources: number;
  processedSources: number;
  failedSources: number;
  skippedSources: number;
  documentsAdded: number;
  documentsUpdated: number;
  documentsFailed: number;
  chunksCreated: number;
  embeddingsCreated: number;
  errors: string[];
  createdBy?: string;
  correlationId: string;
}

export interface SourceRefreshConfig {
  url: string;
  name: string;
  refreshIntervalHours: number;
  lastRefreshedAt?: string;
  lastStatus?: IngestionStatus;
  lastError?: string;
  retryCount: number;
  maxRetries: number;
}

/**
 * Background Ingestion Service
 */
export class BackgroundIngestionService {
  private static instance: BackgroundIngestionService;
  private jobs: Map<string, IngestionJob> = new Map();
  private sourceConfigs: Map<string, SourceRefreshConfig> = new Map();
  private scheduleInterval: ReturnType<typeof setInterval> | null = null;
  private correlationIdCounter = 0;

  private constructor() {}

  static getInstance(): BackgroundIngestionService {
    if (!BackgroundIngestionService.instance) {
      BackgroundIngestionService.instance = new BackgroundIngestionService();
    }
    return BackgroundIngestionService.instance;
  }

  /**
   * Generate a correlation ID
   */
  private generateCorrelationId(): string {
    return `ingest_${Date.now().toString(36)}_${(++this.correlationIdCounter % 10000).toString(36).padStart(4, '0')}`;
  }

  /**
   * Register a source for scheduled refresh
   */
  registerSource(config: SourceRefreshConfig): void {
    this.sourceConfigs.set(config.url, {
      ...config,
      retryCount: 0,
    });
    logInfo('BackgroundIngestion', `Registered source for refresh: ${config.name}`, {
      url: config.url,
      refreshIntervalHours: config.refreshIntervalHours,
    });
  }

  /**
   * Unregister a source
   */
  unregisterSource(url: string): boolean {
    const result = this.sourceConfigs.delete(url);
    if (result) {
      logInfo('BackgroundIngestion', `Unregistered source: ${url}`);
    }
    return result;
  }

  /**
   * Get source configuration
   */
  getSourceConfig(url: string): SourceRefreshConfig | undefined {
    return this.sourceConfigs.get(url);
  }

  /**
   * Get all registered sources
   */
  getAllSources(): SourceRefreshConfig[] {
    return Array.from(this.sourceConfigs.values());
  }

  /**
   * Get sources that need refresh
   */
  getSourcesNeedingRefresh(): SourceRefreshConfig[] {
    const now = Date.now();
    const needsRefresh: SourceRefreshConfig[] = [];

    for (const source of this.sourceConfigs.values()) {
      if (source.lastStatus === 'running') {
        continue; // Already running
      }

      if (source.lastRefreshedAt) {
        const lastRefresh = new Date(source.lastRefreshedAt).getTime();
        const refreshInterval = source.refreshIntervalHours * 60 * 60 * 1000;
        
        if (now - lastRefresh < refreshInterval) {
          continue; // Not yet time
        }
      }

      needsRefresh.push(source);
    }

    return needsRefresh;
  }

  /**
   * Create a new ingestion job
   */
  createJob(type: IngestionJobType, options: {
    sourceUrl?: string;
    createdBy?: string;
  } = {}): IngestionJob {
    const job: IngestionJob = {
      id: `job_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8)}`,
      type,
      sourceUrl: options.sourceUrl,
      status: 'pending',
      totalSources: 0,
      processedSources: 0,
      failedSources: 0,
      skippedSources: 0,
      documentsAdded: 0,
      documentsUpdated: 0,
      documentsFailed: 0,
      chunksCreated: 0,
      embeddingsCreated: 0,
      errors: [],
      createdBy: options.createdBy,
      correlationId: this.generateCorrelationId(),
    };

    this.jobs.set(job.id, job);
    logInfo('BackgroundIngestion', `Created ingestion job: ${job.id}`, {
      type,
      sourceUrl: options.sourceUrl,
      correlationId: job.correlationId,
    });

    return job;
  }

  /**
   * Get a job by ID
   */
  getJob(jobId: string): IngestionJob | undefined {
    return this.jobs.get(jobId);
  }

  /**
   * Get all jobs
   */
  getAllJobs(): IngestionJob[] {
    return Array.from(this.jobs.values());
  }

  /**
   * Get recent jobs
   */
  getRecentJobs(limit: number = 10): IngestionJob[] {
    return Array.from(this.jobs.values())
      .sort((a, b) => {
        const aTime = a.completedAt || a.startedAt || '';
        const bTime = b.completedAt || b.startedAt || '';
        return bTime.localeCompare(aTime);
      })
      .slice(0, limit);
  }

  /**
   * Start a job (simulated for now)
   */
  async startJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) {
      throw new Error(`Job not found: ${jobId}`);
    }

    if (job.status === 'running') {
      throw new Error(`Job already running: ${jobId}`);
    }

    job.status = 'running';
    job.startedAt = new Date().toISOString();

    logInfo('BackgroundIngestion', `Started ingestion job: ${job.id}`, {
      correlationId: job.correlationId,
      type: job.type,
    });

    // Audit the admin action
    if (job.createdBy) {
      auditAdmin('knowledge_refreshed', {
        adminUserId: job.createdBy,
        targetResourceId: job.id,
        outcome: 'success',
        correlationId: job.correlationId,
        details: { jobType: job.type, sourceUrl: job.sourceUrl },
      });
    }

    // In production, this would actually perform the ingestion
    // For now, simulate the process
    await this.simulateIngestion(job);

    // Cleanup old jobs (keep last 100)
    this.cleanupOldJobs();
  }

  /**
   * Simulate ingestion process
   */
  private async simulateIngestion(job: IngestionJob): Promise<void> {
    // Simulate processing time
    await new Promise(resolve => setTimeout(resolve, 1000));

    job.status = 'success';
    job.completedAt = new Date().toISOString();
    job.processedSources = job.totalSources;
    job.documentsAdded = Math.floor(Math.random() * 5);
    job.chunksCreated = job.documentsAdded * 3;
    job.embeddingsCreated = job.chunksCreated;

    logInfo('BackgroundIngestion', `Completed ingestion job: ${job.id}`, {
      correlationId: job.correlationId,
      status: job.status,
      documentsAdded: job.documentsAdded,
      documentsUpdated: job.documentsUpdated,
      failedSources: job.failedSources,
    });

    // Update source config if this was a source-specific refresh
    if (job.sourceUrl) {
      const sourceConfig = this.sourceConfigs.get(job.sourceUrl);
      if (sourceConfig) {
        sourceConfig.lastRefreshedAt = new Date().toISOString();
        sourceConfig.lastStatus = job.status;
        sourceConfig.lastError = job.errors[0];
        sourceConfig.retryCount = 0;
      }
    }
  }

  /**
   * Start scheduled refresh
   */
  startScheduledRefresh(intervalMinutes: number = 60): void {
    if (this.scheduleInterval) {
      logWarn('BackgroundIngestion', 'Scheduled refresh already running');
      return;
    }

    const intervalMs = intervalMinutes * 60 * 1000;
    this.scheduleInterval = setInterval(() => {
      void this.runScheduledRefresh();
    }, intervalMs);

    logInfo('BackgroundIngestion', 'Started scheduled refresh', {
      intervalMinutes,
    });
  }

  /**
   * Stop scheduled refresh
   */
  stopScheduledRefresh(): void {
    if (this.scheduleInterval) {
      clearInterval(this.scheduleInterval);
      this.scheduleInterval = null;
      logInfo('BackgroundIngestion', 'Stopped scheduled refresh');
    }
  }

  /**
   * Run scheduled refresh
   */
  private async runScheduledRefresh(): Promise<void> {
    const sourcesNeedingRefresh = this.getSourcesNeedingRefresh();
    
    if (sourcesNeedingRefresh.length === 0) {
      return;
    }

    logInfo('BackgroundIngestion', 'Running scheduled refresh', {
      sourcesCount: sourcesNeedingRefresh.length,
    });

    const job = this.createJob('scheduled_refresh');

    for (const source of sourcesNeedingRefresh) {
      try {
        job.totalSources++;
        job.processedSources++;
        // In production, actually ingest from source
      } catch (error) {
        job.failedSources++;
        job.errors.push(`Failed to ingest ${source.url}: ${(error as Error).message}`);
      }
    }

    if (job.failedSources > 0) {
      job.status = job.processedSources === job.failedSources ? 'failed' : 'partial';
    } else {
      job.status = 'success';
    }

    job.completedAt = new Date().toISOString();
  }

  /**
   * Get ingestion statistics
   */
  getStatistics(): {
    totalJobs: number;
    pendingJobs: number;
    runningJobs: number;
    completedJobs: number;
    failedJobs: number;
    registeredSources: number;
    sourcesNeedingRefresh: number;
    recentJobCount: number;
    averageDocumentsPerJob: number;
  } {
    const jobs = this.getAllJobs();
    const recentJobs = this.getRecentJobs(10);

    const completedJobs = jobs.filter(j => ['success', 'partial', 'failed'].includes(j.status));
    const totalDocuments = completedJobs.reduce((sum, j) => sum + j.documentsAdded + j.documentsUpdated, 0);

    return {
      totalJobs: jobs.length,
      pendingJobs: jobs.filter(j => j.status === 'pending').length,
      runningJobs: jobs.filter(j => j.status === 'running').length,
      completedJobs: completedJobs.length,
      failedJobs: jobs.filter(j => j.status === 'failed').length,
      registeredSources: this.sourceConfigs.size,
      sourcesNeedingRefresh: this.getSourcesNeedingRefresh().length,
      recentJobCount: recentJobs.length,
      averageDocumentsPerJob: completedJobs.length > 0 ? Math.round(totalDocuments / completedJobs.length) : 0,
    };
  }

  /**
   * Cleanup old jobs
   */
  private cleanupOldJobs(): void {
    const maxJobs = 100;
    const jobs = this.getAllJobs();
    
    if (jobs.length <= maxJobs) return;

    const sortedJobs = jobs
      .filter(j => j.status !== 'running')
      .sort((a, b) => {
        const aTime = a.completedAt || a.startedAt || '';
        const bTime = b.completedAt || b.startedAt || '';
        return aTime.localeCompare(bTime);
      });

    const toDelete = jobs.length - maxJobs;
    for (let i = 0; i < toDelete; i++) {
      this.jobs.delete(sortedJobs[i].id);
    }
  }

  /**
   * Shutdown the service
   */
  shutdown(): void {
    this.stopScheduledRefresh();
    this.jobs.clear();
    this.sourceConfigs.clear();
    logInfo('BackgroundIngestion', 'Shutdown complete');
  }
}

// ─── Singleton instance ─────────────────────────────────────────────────────────

export const backgroundIngestion = BackgroundIngestionService.getInstance();
