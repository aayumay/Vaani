/**
 * Observability Service - Phase 15
 * 
 * Production-safe observability with correlation IDs.
 * Structured logging and metrics collection.
 */

export interface RequestMetrics {
  endpoint: string;
  method: string;
  statusCode: number;
  durationMs: number;
  timestamp: string;
  correlationId?: string;
  userId?: string;
  error?: string;
}

export interface ServiceHealth {
  component: string;
  status: 'healthy' | 'degraded' | 'unavailable';
  latencyMs?: number;
  error?: string;
  lastChecked: string;
}

export interface SystemMetrics {
  uptime: number;
  memoryUsage: NodeJS.MemoryUsage;
  cpuUsage: NodeJS.CpuUsage;
  requestCount: number;
  errorCount: number;
  averageResponseTimeMs: number;
  requestsPerMinute: number;
  errorsPerMinute: number;
}

/**
 * Observability Service
 */
export class ObservabilityService {
  private static instance: ObservabilityService;
  private requestMetrics: RequestMetrics[] = [];
  private maxMetricsHistory = 10000;
  private startTime = Date.now();
  private correlationCounter = 0;

  private constructor() {}

  static getInstance(): ObservabilityService {
    if (!ObservabilityService.instance) {
      ObservabilityService.instance = new ObservabilityService();
    }
    return ObservabilityService.instance;
  }

  /**
   * Generate a correlation ID for a request
   */
  generateCorrelationId(): string {
    const timestamp = Date.now().toString(36);
    const counter = (++this.correlationCounter % 100000).toString(36).padStart(5, '0');
    const random = Math.random().toString(36).substring(2, 6);
    return `${timestamp}-${counter}-${random}`;
  }

  /**
   * Record a request metric
   */
  recordRequest(metric: Omit<RequestMetrics, 'timestamp'>): void {
    const record: RequestMetrics = {
      ...metric,
      timestamp: new Date().toISOString(),
    };

    this.requestMetrics.push(record);

    // Keep history bounded
    if (this.requestMetrics.length > this.maxMetricsHistory) {
      this.requestMetrics.shift();
    }

    // Log the request
    this.logRequest(record);
  }

  /**
   * Log a request in structured format
   */
  private logRequest(metric: RequestMetrics): void {
    const logEntry = {
      level: metric.statusCode >= 500 ? 'error' : metric.statusCode >= 400 ? 'warn' : 'info',
      component: 'HTTP',
      type: 'request',
      correlationId: metric.correlationId,
      method: metric.method,
      endpoint: metric.endpoint,
      status: metric.statusCode,
      durationMs: metric.durationMs,
      timestamp: metric.timestamp,
      userId: metric.userId,
    };

    if (logEntry.level === 'error') {
      console.error(JSON.stringify(logEntry));
    } else if (logEntry.level === 'warn') {
      console.warn(JSON.stringify(logEntry));
    } else {
      console.log(JSON.stringify(logEntry));
    }
  }

  /**
   * Get system metrics
   */
  getSystemMetrics(): SystemMetrics {
    const now = Date.now();
    const uptimeSeconds = (now - this.startTime) / 1000;
    const uptimeMinutes = uptimeSeconds / 60;

    // Calculate rates from recent metrics
    const cutoffTime = new Date(now - 60000).toISOString(); // Last minute
    const recentRequests = this.requestMetrics.filter(m => m.timestamp >= cutoffTime);
    
    const requestCount = recentRequests.length;
    const errorCount = recentRequests.filter(m => m.statusCode >= 400).length;
    const totalDuration = recentRequests.reduce((sum, m) => sum + m.durationMs, 0);
    const averageResponseTimeMs = requestCount > 0 ? totalDuration / requestCount : 0;

    return {
      uptime: uptimeSeconds,
      memoryUsage: process.memoryUsage(),
      cpuUsage: process.cpuUsage(),
      requestCount,
      errorCount,
      averageResponseTimeMs: Math.round(averageResponseTimeMs),
      requestsPerMinute: requestCount,
      errorsPerMinute: errorCount,
    };
  }

  /**
   * Get request metrics summary
   */
  getMetricsSummary(): {
    totalRequests: number;
    totalErrors: number;
    errorRate: number;
    averageResponseTimeMs: number;
    p95ResponseTimeMs: number;
    p99ResponseTimeMs: number;
    requestsByEndpoint: Record<string, number>;
    errorsByEndpoint: Record<string, number>;
  } {
    const cutoffTime = new Date(Date.now() - 3600000).toISOString(); // Last hour
    const recentMetrics = this.requestMetrics.filter(m => m.timestamp >= cutoffTime);

    const totalRequests = recentMetrics.length;
    const totalErrors = recentMetrics.filter(m => m.statusCode >= 400).length;
    const errorRate = totalRequests > 0 ? totalErrors / totalRequests : 0;

    const durations = recentMetrics.map(m => m.durationMs).sort((a, b) => a - b);
    const p95Index = Math.floor(durations.length * 0.95);
    const p99Index = Math.floor(durations.length * 0.99);
    const p95ResponseTimeMs = durations[p95Index] || 0;
    const p99ResponseTimeMs = durations[p99Index] || 0;

    const requestsByEndpoint: Record<string, number> = {};
    const errorsByEndpoint: Record<string, number> = {};

    for (const metric of recentMetrics) {
      requestsByEndpoint[metric.endpoint] = (requestsByEndpoint[metric.endpoint] || 0) + 1;
      if (metric.statusCode >= 400) {
        errorsByEndpoint[metric.endpoint] = (errorsByEndpoint[metric.endpoint] || 0) + 1;
      }
    }

    const totalDuration = durations.reduce((sum, d) => sum + d, 0);
    const averageResponseTimeMs = durations.length > 0 ? totalDuration / durations.length : 0;

    return {
      totalRequests,
      totalErrors,
      errorRate: Math.round(errorRate * 100) / 100,
      averageResponseTimeMs: Math.round(averageResponseTimeMs),
      p95ResponseTimeMs,
      p99ResponseTimeMs,
      requestsByEndpoint,
      errorsByEndpoint,
    };
  }

  /**
   * Log a structured info message
   */
  logInfo(component: string, message: string, details?: Record<string, unknown>): void {
    console.log(JSON.stringify({
      level: 'info',
      component,
      message,
      timestamp: new Date().toISOString(),
      ...details,
    }));
  }

  /**
   * Log a structured warning
   */
  logWarn(component: string, message: string, details?: Record<string, unknown>): void {
    console.warn(JSON.stringify({
      level: 'warn',
      component,
      message,
      timestamp: new Date().toISOString(),
      ...details,
    }));
  }

  /**
   * Log a structured error
   */
  logError(component: string, message: string, error?: Error, details?: Record<string, unknown>): void {
    console.error(JSON.stringify({
      level: 'error',
      component,
      message,
      timestamp: new Date().toISOString(),
      errorName: error?.name,
      errorMessage: error?.message,
      stack: error?.stack?.split('\n').slice(0, 3).join('\n'),
      ...details,
    }));
  }

  /**
   * Create request timing middleware helper
   */
  startRequestTimer(): () => { durationMs: number } {
    const startTime = process.hrtime.bigint();

    return () => {
      const endTime = process.hrtime.bigint();
      const durationNs = Number(endTime - startTime);
      const durationMs = Math.round(durationNs / 1000000);
      
      return { durationMs };
    };
  }
}

// ─── Singleton instance ─────────────────────────────────────────────────────────

export const observability = ObservabilityService.getInstance();

// ─── Convenience logging functions ───────────────────────────────────────────────

export function logRequest(
  method: string,
  endpoint: string,
  statusCode: number,
  durationMs: number,
  correlationId?: string,
  userId?: string,
  error?: string
): void {
  observability.recordRequest({
    method,
    endpoint,
    statusCode,
    durationMs,
    correlationId,
    userId,
    error,
  });
}

export function logInfo(component: string, message: string, details?: Record<string, unknown>): void {
  observability.logInfo(component, message, details);
}

export function logWarn(component: string, message: string, details?: Record<string, unknown>): void {
  observability.logWarn(component, message, details);
}

export function logError(component: string, message: string, error?: Error, details?: Record<string, unknown>): void {
  observability.logError(component, message, error, details);
}
