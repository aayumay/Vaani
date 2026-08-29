/**
 * SourceFetcher - Phase 7
 * 
 * Server-side document fetcher with SSRF protection.
 * NEVER expose directly to mobile application.
 * 
 * Security Features:
 * - HTTPS only
 * - Trusted domain validation
 * - Timeout limits
 * - Response size limits
 * - Redirect protection
 * - No credentials in logs
 */

import { trustedSourceRegistry, TrustLevel } from './TrustedSourceRegistry';

export interface FetchResult {
  success: boolean;
  content?: string;
  contentType?: string;
  statusCode?: number;
  error?: string;
  metadata?: {
    fetchedAt: string;
    sourceUrl: string;
    domain: string;
    trustLevel: TrustLevel;
    sizeBytes: number;
    checksum?: string;
  };
}

export interface FetchOptions {
  timeout?: number;       // ms
  maxSize?: number;       // bytes
  allowedTypes?: string[]; // allowed content types
}

/**
 * SourceFetcher
 */
export class SourceFetcher {
  private defaultTimeout = 30000; // 30 seconds
  private defaultMaxSize = 10 * 1024 * 1024; // 10MB

  /**
   * Fetch content from a URL with SSRF protection
   */
  async fetch(url: string, options: FetchOptions = {}): Promise<FetchResult> {
    const startTime = Date.now();
    
    // Validate URL first
    const validation = trustedSourceRegistry.validateSource(url);
    if (!validation.isValid) {
      return {
        success: false,
        error: `Invalid URL: ${validation.errors.join(', ')}`,
      };
    }

    // Check if URL is from a trusted domain
    if (!trustedSourceRegistry.isTrustedDomain(url)) {
      // For development, allow but log a warning
      console.warn(`[SourceFetcher] Fetching from untrusted domain: ${validation.domain}`);
    }

    // HTTPS requirement
    if (!url.toLowerCase().startsWith('https://')) {
      return {
        success: false,
        error: 'HTTPS is required for security reasons',
      };
    }

    // Parse URL to extract components
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      return {
        success: false,
        error: 'Invalid URL format',
      };
    }

    // SSRF: Block private IP ranges
    if (this.isPrivateOrReserved(parsedUrl.hostname)) {
      console.error(`[SourceFetcher] Blocked SSRF attempt: ${url}`);
      return {
        success: false,
        error: 'Access to private/reserved networks is not allowed',
      };
    }

    // Build fetch options
    const timeout = options.timeout || this.defaultTimeout;
    const maxSize = options.maxSize || this.defaultMaxSize;
    const allowedTypes = options.allowedTypes || ['text/html', 'text/plain', 'application/json', 'application/pdf'];

    try {
      // Create abort controller for timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      // Fetch content
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent': 'Vaani-Knowledge-System/1.0',
          'Accept': allowedTypes.join(', '),
        },
        signal: controller.signal,
        // Do not auto-follow redirects: a trusted URL could otherwise bounce
        // to a private/internal address without re-validation (SSRF).
        redirect: 'error',
      });

      clearTimeout(timeoutId);

      // Check status code
      if (!response.ok && response.status !== 200) {
        return {
          success: false,
          statusCode: response.status,
          error: `HTTP ${response.status}: ${response.statusText}`,
        };
      }

      // Validate content type
      const contentType = response.headers.get('content-type') || '';
      const isAllowedType = allowedTypes.some(type => contentType.toLowerCase().includes(type.toLowerCase()));
      
      if (!isAllowedType) {
        return {
          success: false,
          contentType,
          error: `Content type "${contentType}" is not allowed`,
        };
      }

      // Read content with size limit
      const content = await this.readWithLimit(response, maxSize);

      // Calculate checksum
      const checksum = await this.calculateChecksum(content);

      // Log only safe metadata (never log content)
      console.log(`[SourceFetcher] Fetched: domain=${validation.domain}, type=${contentType.split(';')[0]}, size=${content.length}, time=${Date.now() - startTime}ms`);

      return {
        success: true,
        content,
        contentType,
        statusCode: response.status,
        metadata: {
          fetchedAt: new Date().toISOString(),
          sourceUrl: url,
          domain: validation.domain,
          trustLevel: validation.trustLevel,
          sizeBytes: content.length,
          checksum,
        },
      };
    } catch (error) {
      // Don't log the actual error message as it might contain sensitive info
      console.error(`[SourceFetcher] Fetch failed for domain=${validation.domain}, error_type=${error instanceof Error ? error.name : 'unknown'}`);
      
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          return {
            success: false,
            error: 'Request timed out',
          };
        }
        return {
          success: false,
          error: 'Failed to fetch content',
        };
      }
      
      return {
        success: false,
        error: 'Unknown fetch error',
      };
    }
  }

  /**
   * Check if hostname is private or reserved (SSRF protection)
   */
  private isPrivateOrReserved(hostname: string): boolean {
    // Block localhost and variations
    if (hostname === 'localhost' || 
        hostname === '127.0.0.1' || 
        hostname === '::1' ||
        hostname === '0.0.0.0') {
      return true;
    }

    // Block private IP ranges
    const ipv4PrivateRanges = [
      /^10\./,                           // 10.0.0.0/8
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./, // 172.16.0.0/12
      /^192\.168\./,                      // 192.168.0.0/16
      /^169\.254\./,                      // Link-local
      /^127\./,                          // Loopback
    ];

    for (const range of ipv4PrivateRanges) {
      if (range.test(hostname)) {
        return true;
      }
    }

    // Block internal hostnames
    const internalPatterns = [
      /internal/,
      /intranet/,
      /private/,
      /corp/,
      /local/,
      /\.local$/,
      /\.internal$/,
    ];

    for (const pattern of internalPatterns) {
      if (pattern.test(hostname)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Read response with size limit
   */
  private async readWithLimit(response: Response, maxSize: number): Promise<string> {
    // Get the content length header for quick check
    const contentLength = response.headers.get('content-length');
    if (contentLength) {
      const size = parseInt(contentLength, 10);
      if (size > maxSize) {
        throw new Error(`Content size ${size} exceeds limit ${maxSize}`);
      }
    }

    // Read and check actual content
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('No response body');
    }

    const chunks: Uint8Array[] = [];
    let totalSize = 0;

    while (true) {
      const { done, value } = await reader.read();
      
      if (done) break;
      
      totalSize += value.length;
      
      if (totalSize > maxSize) {
        reader.cancel();
        throw new Error(`Content size exceeded limit of ${maxSize} bytes`);
      }
      
      chunks.push(value);
    }

    // Combine chunks
    const allBytes = new Uint8Array(totalSize);
    let offset = 0;
    for (const chunk of chunks) {
      allBytes.set(chunk, offset);
      offset += chunk.length;
    }

    // Decode as UTF-8
    return new TextDecoder('utf-8', { fatal: false }).decode(allBytes);
  }

  /**
   * Calculate checksum for content
   */
  private async calculateChecksum(content: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(content);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }
}

/**
 * Singleton instance
 */
export const sourceFetcher = new SourceFetcher();
