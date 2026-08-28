/**
 * TrustedSourceRegistry - Phase 7
 * 
 * Maintains a strict allowlist for official government sources.
 * Provides source trust classification and validation.
 * 
 * Security: Prevents SSRF and arbitrary source ingestion.
 */

export type SourceType = 
  | 'government_portal'
  | 'government_document'
  | 'official_notification'
  | 'official_pdf'
  | 'official_api'
  | 'verified_dataset'
  | 'community'
  | 'demo';

export type TrustLevel = 'official' | 'verified' | 'community' | 'demo';

export type VerificationStatus = 'verified' | 'pending' | 'stale' | 'expired' | 'revoked';

/**
 * Trusted domain configuration
 */
export interface TrustedDomain {
  domain: string;
  type: SourceType;
  trustLevel: TrustLevel;
  organization?: string;
  description?: string;
}

/**
 * Source validation result
 */
export interface SourceValidationResult {
  isValid: boolean;
  domain: string;
  sourceType: SourceType;
  trustLevel: TrustLevel;
  errors: string[];
  warnings: string[];
}

/**
 * TrustedSourceRegistry
 */
export class TrustedSourceRegistry {
  private trustedDomains: Map<string, TrustedDomain> = new Map();
  private initialized: boolean = false;

  constructor() {
    this.initializeDefaultDomains();
  }

  /**
   * Initialize with default government domains
   */
  private initializeDefaultDomains(): void {
    // Indian Government - Central
    this.addDomain({
      domain: 'gov.in',
      type: 'government_portal',
      trustLevel: 'official',
      organization: 'Government of India',
      description: 'Official Indian Government Domain',
    });

    this.addDomain({
      domain: 'nic.in',
      type: 'government_portal',
      trustLevel: 'official',
      organization: 'National Informatics Centre',
      description: 'NIC Government Services',
    });

    // State Government - Gujarat
    this.addDomain({
      domain: 'gujarat.gov.in',
      type: 'government_portal',
      trustLevel: 'official',
      organization: 'Government of Gujarat',
      description: 'Gujarat State Government',
    });

    // Scholarship Portals
    this.addDomain({
      domain: 'scholarships.gov.in',
      type: 'government_portal',
      trustLevel: 'official',
      organization: 'Ministry of Social Justice & Empowerment',
      description: 'National Scholarship Portal',
    });

    // Education
    this.addDomain({
      domain: 'education.gov.in',
      type: 'government_portal',
      trustLevel: 'official',
      organization: 'Ministry of Education',
      description: 'Ministry of Education',
    });

    // UIDAI
    this.addDomain({
      domain: 'uidai.gov.in',
      type: 'government_portal',
      trustLevel: 'official',
      organization: 'UIDAI',
      description: 'Unique Identification Authority of India',
    });

    // Revenue Department
    this.addDomain({
      domain: 'revenue.gujarat.gov.in',
      type: 'government_document',
      trustLevel: 'official',
      organization: 'Gujarat Revenue Department',
      description: 'Gujarat Land Records',
    });

    // District Collectorates
    this.addDomain({
      domain: 'ahmedabad.gujarat.gov.in',
      type: 'government_document',
      trustLevel: 'official',
      organization: 'District Collector, Ahmedabad',
      description: 'District Administration',
    });

    // Education Boards
    this.addDomain({
      domain: 'gseb.gov.in',
      type: 'official_pdf',
      trustLevel: 'verified',
      organization: 'Gujarat Secondary and Higher Secondary Education Board',
      description: 'GSEB Official',
    });

    this.addDomain({
      domain: 'cbse.gov.in',
      type: 'official_pdf',
      trustLevel: 'verified',
      organization: 'Central Board of Secondary Education',
      description: 'CBSE Official',
    });

    // Banks
    this.addDomain({
      domain: 'sbi.co.in',
      type: 'official_pdf',
      trustLevel: 'verified',
      organization: 'State Bank of India',
      description: 'SBI Official',
    });

    this.addDomain({
      domain: 'bankofbaroda.com',
      type: 'official_pdf',
      trustLevel: 'verified',
      organization: 'Bank of Baroda',
      description: 'Bank of Baroda Official',
    });

    // UN/International
    this.addDomain({
      domain: 'un.org',
      type: 'verified_dataset',
      trustLevel: 'official',
      organization: 'United Nations',
      description: 'United Nations Official',
    });

    this.initialized = true;
  }

  /**
   * Add a domain to the trusted registry
   */
  addDomain(domain: TrustedDomain): void {
    this.trustedDomains.set(domain.domain.toLowerCase(), domain);
  }

  /**
   * Check if a domain is trusted
   */
  isTrustedDomain(url: string): boolean {
    const domain = this.extractDomain(url);
    if (!domain) return false;

    // Check exact match
    if (this.trustedDomains.has(domain.toLowerCase())) {
      return true;
    }

    // Check parent domains (e.g., gujarat.gov.in matches gov.in)
    const parts = domain.toLowerCase().split('.');
    for (let i = 1; i < parts.length; i++) {
      const parentDomain = parts.slice(i).join('.');
      if (this.trustedDomains.has(parentDomain)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Get source trust level for a URL
   */
  getSourceTrustLevel(url: string): TrustLevel {
    const domain = this.extractDomain(url);
    if (!domain) return 'community';

    // Check exact match
    const exactMatch = this.trustedDomains.get(domain.toLowerCase());
    if (exactMatch) {
      return exactMatch.trustLevel;
    }

    // Check parent domains
    const parts = domain.toLowerCase().split('.');
    for (let i = 1; i < parts.length; i++) {
      const parentDomain = parts.slice(i).join('.');
      const parentMatch = this.trustedDomains.get(parentDomain);
      if (parentMatch) {
        return parentMatch.trustLevel;
      }
    }

    return 'community';
  }

  /**
   * Get source type for a URL
   */
  getSourceType(url: string): SourceType {
    const domain = this.extractDomain(url);
    if (!domain) return 'community';

    const exactMatch = this.trustedDomains.get(domain.toLowerCase());
    if (exactMatch) {
      return exactMatch.type;
    }

    // Check parent domains
    const parts = domain.toLowerCase().split('.');
    for (let i = 1; i < parts.length; i++) {
      const parentDomain = parts.slice(i).join('.');
      const parentMatch = this.trustedDomains.get(parentDomain);
      if (parentMatch) {
        return parentMatch.type;
      }
    }

    return 'community';
  }

  /**
   * Validate a source URL
   */
  validateSource(url: string): SourceValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Basic URL validation
    if (!url || url.trim() === '') {
      return {
        isValid: false,
        domain: '',
        sourceType: 'community',
        trustLevel: 'community',
        errors: ['URL is required'],
        warnings: [],
      };
    }

    // HTTPS requirement for production
    if (!url.toLowerCase().startsWith('https://')) {
      if (!url.toLowerCase().startsWith('http://')) {
        return {
          isValid: false,
          domain: '',
          sourceType: 'community',
          trustLevel: 'community',
          errors: ['Invalid URL format'],
          warnings: [],
        };
      }
      warnings.push('HTTP URL detected - HTTPS recommended for security');
    }

    const domain = this.extractDomain(url);
    if (!domain) {
      return {
        isValid: false,
        domain: '',
        sourceType: 'community',
        trustLevel: 'community',
        errors: ['Could not extract domain from URL'],
        warnings: [],
      };
    }

    const trustLevel = this.getSourceTrustLevel(url);
    const sourceType = this.getSourceType(url);

    // Unknown domains get warnings but are allowed for development
    if (trustLevel === 'community') {
      warnings.push(`Domain "${domain}" is not in the trusted registry`);
    }

    return {
      isValid: true,
      domain,
      sourceType,
      trustLevel,
      errors,
      warnings,
    };
  }

  /**
   * Check if a source can be ingested for production
   */
  canIngestSource(url: string): { allowed: boolean; reason?: string } {
    const validation = this.validateSource(url);

    if (!validation.isValid) {
      return { allowed: false, reason: validation.errors.join(', ') };
    }

    // Only official or verified sources can be ingested for production
    if (validation.trustLevel === 'community') {
      return { allowed: false, reason: `Domain "${validation.domain}" is not a trusted source` };
    }

    return { allowed: true };
  }

  /**
   * Extract domain from URL
   */
  private extractDomain(url: string): string | null {
    try {
      // Handle URLs without protocol
      let urlToParse = url;
      if (!urlToParse.startsWith('http://') && !urlToParse.startsWith('https://')) {
        urlToParse = 'https://' + urlToParse;
      }

      const urlObj = new URL(urlToParse);
      return urlObj.hostname.toLowerCase();
    } catch {
      return null;
    }
  }

  /**
   * Get all trusted domains
   */
  getTrustedDomains(): TrustedDomain[] {
    return Array.from(this.trustedDomains.values());
  }

  /**
   * Get trust statistics
   */
  getTrustStatistics(): { official: number; verified: number; community: number } {
    let official = 0;
    let verified = 0;
    let community = 0;

    for (const domain of this.trustedDomains.values()) {
      switch (domain.trustLevel) {
        case 'official':
          official++;
          break;
        case 'verified':
          verified++;
          break;
        default:
          community++;
      }
    }

    return { official, verified, community };
  }

  /**
   * Remove a domain from the registry
   */
  removeDomain(domain: string): boolean {
    return this.trustedDomains.delete(domain.toLowerCase());
  }

  /**
   * Clear all custom domains (keep defaults)
   */
  clearCustomDomains(): void {
    this.initializeDefaultDomains();
  }
}

/**
 * Singleton instance
 */
export const trustedSourceRegistry = new TrustedSourceRegistry();
