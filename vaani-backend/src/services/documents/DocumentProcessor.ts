/**
 * Document Processing Service - Phase 6
 * 
 * Provides document classification, field extraction, and validation.
 * Clean pipeline: validate → classify → extract → validate → detect conflicts
 */

export type DocumentType =
  | 'aadhaar'
  | 'income_certificate'
  | 'education_certificate'
  | 'caste_certificate'
  | 'domicile'
  | 'bank_passbook'
  | 'marksheet'
  | 'school_bonafide'
  | 'land_record'
  | 'photograph'
  | 'other'
  | 'unknown';

export interface DocumentClassification {
  documentType: DocumentType;
  confidence: number;
  suggestions?: string[];
}

export interface ExtractedField {
  fieldId: string;
  label: string;
  value: string;
  confidence: number;
  isSensitive: boolean;
  requiresReview: boolean;
}

export interface DocumentExtraction {
  documentType: DocumentType;
  typeConfidence: number;
  fields: ExtractedField[];
  extractor: string;
  extractedAt: string;
  warnings: string[];
  lowConfidenceFields: string[];
}

/**
 * Conflict types for extracted vs existing data
 */
export type ConflictType = 
  | 'exact_match'        // Values are identical
  | 'possible_mismatch'  // Values differ slightly (e.g., abbreviated name)
  | 'strong_mismatch'    // Values are completely different
  | 'missing_existing'   // No existing value, new value present
  | 'missing_extracted'; // Existing value present, no new value

/**
 * Detected conflict between extracted and existing data
 */
export interface DocumentConflict {
  fieldId: string;
  fieldLabel: string;
  existingValue: string | null;
  extractedValue: string | null;
  conflictType: ConflictType;
  requiresUserDecision: boolean;
}

/**
 * Result of document processing pipeline
 */
export interface DocumentProcessingResult {
  documentId: string;
  documentType: DocumentType;
  typeConfidence: number;
  fields: ExtractedField[];
  extractor: string;
  extractedAt: string;
  warnings: string[];
  lowConfidenceFields: string[];
  conflicts: DocumentConflict[];
  needsUserConfirmation: boolean;
  processingMetadata: {
    validatedAt: string;
    validationErrors: string[];
    warnings: string[];
  };
}

/**
 * Validation errors for extraction
 */
export interface ExtractionValidationError {
  fieldId: string;
  error: string;
  severity: 'error' | 'warning';
}

/**
 * OCR Provider interface - allows swapping implementations
 */
export interface OCRProvider {
  /**
   * Classify the document type from image
   */
  classifyDocument(imageBase64: string): Promise<DocumentClassification>;

  /**
   * Extract fields from document image
   */
  extractFields(imageBase64: string, documentType: DocumentType): Promise<DocumentExtraction>;
}

/**
 * Supported MIME types for documents
 */
const SUPPORTED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/jpg',
  'application/pdf',
];

/**
 * Maximum file size (10MB in bytes)
 */
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/**
 * Confidence thresholds
 */
const CONFIDENCE_HIGH = 0.90;
const CONFIDENCE_REVIEW = 0.70;

/**
 * Document processor service with clean pipeline
 */
export class DocumentProcessorService {
  private ocrProvider: OCRProvider;
  private processingTimeout = 30000; // 30 seconds

  constructor(ocrProvider: OCRProvider) {
    this.ocrProvider = ocrProvider;
  }

  /**
   * Process a document through the complete pipeline
   * validateDocument → classify → extract → validate → detect conflicts
   */
  async processDocument(
    imageBase64: string,
    existingData?: Record<string, string>
  ): Promise<DocumentProcessingResult> {
    const documentId = `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const validationErrors: string[] = [];
    const pipelineWarnings: string[] = [];

    // Step 1: Validate document
    const validationResult = this.validateDocument(imageBase64);
    if (!validationResult.valid) {
      validationErrors.push(...validationResult.errors);
      pipelineWarnings.push(...validationResult.warnings);
      
      // Return early with validation errors
      return this.createErrorResult(documentId, validationErrors, pipelineWarnings);
    }

    pipelineWarnings.push(...validationResult.warnings);

    // Step 2: Classify document
    const classification = await this.classifyDocument(imageBase64);
    
    // Step 3: Extract fields
    const extraction = await this.extractFields(imageBase64, classification.documentType);

    // Step 4: Validate extraction
    const extractionValidation = this.validateExtraction(extraction);
    for (const err of extractionValidation) {
      if (err.severity === 'error') {
        validationErrors.push(err.error);
      } else {
        pipelineWarnings.push(err.error);
      }
    }

    // Step 5: Calculate review requirements
    const reviewRequirements = this.calculateReviewRequirements(extraction);
    pipelineWarnings.push(...reviewRequirements.warnings);

    // Step 6: Detect conflicts (if existing data provided)
    const conflicts = existingData 
      ? this.detectConflicts(extraction, existingData)
      : [];

    // Determine if user confirmation is needed
    const needsUserConfirmation = 
      conflicts.some(c => c.requiresUserDecision) ||
      extraction.lowConfidenceFields.length > 0 ||
      extraction.warnings.length > 0 ||
      extraction.typeConfidence < CONFIDENCE_REVIEW;

    return {
      documentId,
      documentType: extraction.documentType,
      typeConfidence: extraction.typeConfidence,
      fields: extraction.fields,
      extractor: extraction.extractor,
      extractedAt: extraction.extractedAt,
      warnings: [...extraction.warnings, ...reviewRequirements.warnings],
      lowConfidenceFields: extraction.lowConfidenceFields,
      conflicts,
      needsUserConfirmation,
      processingMetadata: {
        validatedAt: new Date().toISOString(),
        validationErrors,
        warnings: pipelineWarnings,
      },
    };
  }

  /**
   * Step 1: Validate document input
   */
  validateDocument(imageBase64: string): { valid: boolean; errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check if base64 is provided
    if (!imageBase64 || imageBase64.length === 0) {
      errors.push('Document image is required');
      return { valid: false, errors, warnings };
    }

    // Check base64 length for size validation
    const sizeInMB = (imageBase64.length * 3) / 4 / (1024 * 1024);
    
    if (sizeInMB > MAX_FILE_SIZE / (1024 * 1024)) {
      errors.push(`Document too large: ${sizeInMB.toFixed(2)}MB. Maximum is 10MB.`);
    }

    // Check for minimum size (probably corrupt or empty)
    if (imageBase64.length < 100) {
      errors.push('Document appears to be empty or corrupt');
    }

    // Warn about large files (approaching limit)
    if (sizeInMB > 8) {
      warnings.push('Large file may take longer to process');
    }

    // Validate base64 characters
    if (!/^[A-Za-z0-9+/=]+$/.test(imageBase64.replace(/\s/g, ''))) {
      warnings.push('Document encoding may have issues');
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  /**
   * Step 2: Classify document type
   */
  async classifyDocument(imageBase64: string): Promise<DocumentClassification> {
    try {
      return await this.ocrProvider.classifyDocument(imageBase64);
    } catch (error) {
      console.error('[DocumentProcessor] Classification failed:', error instanceof Error ? error.message : 'Unknown');
      return {
        documentType: 'unknown',
        confidence: 0,
        suggestions: ['aadhaar', 'income_certificate'],
      };
    }
  }

  /**
   * Step 3: Extract fields from document
   */
  async extractFields(imageBase64: string, documentType: DocumentType): Promise<DocumentExtraction> {
    try {
      return await this.withTimeout(
        this.ocrProvider.extractFields(imageBase64, documentType),
        this.processingTimeout,
        'Document extraction timed out'
      );
    } catch (error) {
      console.error('[DocumentProcessor] Extraction failed:', error instanceof Error ? error.message : 'Unknown');
      return {
        documentType,
        typeConfidence: 0,
        fields: [],
        extractor: 'failed',
        extractedAt: new Date().toISOString(),
        warnings: ['Extraction failed. Please try again.'],
        lowConfidenceFields: [],
      };
    }
  }

  /**
   * Step 4: Validate extraction results
   */
  validateExtraction(extraction: DocumentExtraction): ExtractionValidationError[] {
    const errors: ExtractionValidationError[] = [];

    // Validate document type
    if (!extraction.documentType || extraction.documentType === 'unknown') {
      errors.push({
        fieldId: '__documentType__',
        error: 'Document type could not be determined',
        severity: 'error',
      });
    }

    // Validate fields
    for (const field of extraction.fields) {
      // Check for empty values on required-looking fields
      if (!field.value || field.value.trim() === '') {
        errors.push({
          fieldId: field.fieldId,
          error: `${field.label} appears empty`,
          severity: 'warning',
        });
      }

      // Check confidence is normalized (0-1)
      if (field.confidence < 0 || field.confidence > 1) {
        errors.push({
          fieldId: field.fieldId,
          error: `${field.label} has invalid confidence score`,
          severity: 'error',
        });
        // Normalize
        field.confidence = Math.max(0, Math.min(1, field.confidence));
      }
    }

    // Validate timestamp
    if (!extraction.extractedAt) {
      errors.push({
        fieldId: '__timestamp__',
        error: 'Extraction timestamp missing',
        severity: 'error',
      });
    }

    return errors;
  }

  /**
   * Step 5: Calculate review requirements
   */
  calculateReviewRequirements(extraction: DocumentExtraction): { warnings: string[]; mandatoryReviewFields: string[] } {
    const warnings: string[] = [];
    const mandatoryReviewFields: string[] = [];

    for (const field of extraction.fields) {
      // Set requiresReview based on confidence
      if (field.confidence < CONFIDENCE_REVIEW) {
        field.requiresReview = true;
        mandatoryReviewFields.push(field.fieldId);
        warnings.push(`${field.label} requires review (low confidence: ${Math.round(field.confidence * 100)}%)`);
      } else if (field.confidence < CONFIDENCE_HIGH) {
        field.requiresReview = true;
      }

      // Flag very low confidence
      if (field.confidence < CONFIDENCE_REVIEW) {
        warnings.push(`${field.label} confidence very low (${Math.round(field.confidence * 100)}%)`);
      }
    }

    // Document type confidence check
    if (extraction.typeConfidence < CONFIDENCE_REVIEW) {
      warnings.push(`Document type confidence low (${Math.round(extraction.typeConfidence * 100)}%). Please verify document type.`);
    }

    return { warnings, mandatoryReviewFields };
  }

  /**
   * Step 6: Detect conflicts between extracted and existing data
   */
  detectConflicts(
    extraction: DocumentExtraction,
    existingData: Record<string, string>
  ): DocumentConflict[] {
    const conflicts: DocumentConflict[] = [];

    for (const field of extraction.fields) {
      const existingValue = existingData[field.fieldId] ?? null;
      const extractedValue = field.value ?? null;

      // Skip if both are null/empty
      if (!existingValue && !extractedValue) {
        continue;
      }

      // Skip if only extracted (no conflict)
      if (!existingValue && extractedValue) {
        conflicts.push({
          fieldId: field.fieldId,
          fieldLabel: field.label,
          existingValue,
          extractedValue,
          conflictType: 'missing_existing',
          requiresUserDecision: false, // New value, no conflict to resolve
        });
        continue;
      }

      // Skip if only existing (nothing to compare)
      if (existingValue && !extractedValue) {
        conflicts.push({
          fieldId: field.fieldId,
          fieldLabel: field.label,
          existingValue,
          extractedValue,
          conflictType: 'missing_extracted',
          requiresUserDecision: false, // Nothing new to add
        });
        continue;
      }

      // Both values exist - check for conflicts
      const normalizedExisting = this.normalizeValue(existingValue);
      const normalizedExtracted = this.normalizeValue(extractedValue);

      if (normalizedExisting === normalizedExtracted) {
        // Exact match
        conflicts.push({
          fieldId: field.fieldId,
          fieldLabel: field.label,
          existingValue,
          extractedValue,
          conflictType: 'exact_match',
          requiresUserDecision: false,
        });
      } else {
        // Check similarity for mismatch type
        const similarity = this.calculateSimilarity(normalizedExisting, normalizedExtracted);
        
        let conflictType: ConflictType;
        let requiresUserDecision: boolean;

        if (similarity > 0.7) {
          // Possible mismatch (e.g., "Aayush Kumar" vs "Aayush K.")
          conflictType = 'possible_mismatch';
          requiresUserDecision = true;
        } else {
          // Strong mismatch (completely different values)
          conflictType = 'strong_mismatch';
          requiresUserDecision = true;
        }

        conflicts.push({
          fieldId: field.fieldId,
          fieldLabel: field.label,
          existingValue,
          extractedValue,
          conflictType,
          requiresUserDecision,
        });
      }
    }

    return conflicts;
  }

  /**
   * Normalize a value for comparison
   */
  private normalizeValue(value: string): string {
    return value
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/[^\w\s]/g, '');
  }

  /**
   * Calculate similarity between two strings (0-1)
   */
  private calculateSimilarity(a: string, b: string): number {
    if (a === b) return 1;
    if (a.length === 0 || b.length === 0) return 0;

    // Simple Jaccard similarity on words
    const wordsA = new Set(a.split(' '));
    const wordsB = new Set(b.split(' '));
    
    const intersection = new Set([...wordsA].filter(x => wordsB.has(x)));
    const union = new Set([...wordsA, ...wordsB]);
    
    return intersection.size / union.size;
  }

  /**
   * Post-process extraction results (backward compatibility)
   */
  public postProcessExtraction(
    extraction: DocumentExtraction,
    classification: DocumentClassification
  ): DocumentExtraction {
    const warnings: string[] = [...extraction.warnings];
    const lowConfidenceFields: string[] = [...extraction.lowConfidenceFields];

    // Flag low confidence fields
    for (const field of extraction.fields) {
      if (field.confidence < CONFIDENCE_REVIEW) {
        field.requiresReview = true;
        if (!lowConfidenceFields.includes(field.fieldId)) {
          lowConfidenceFields.push(field.fieldId);
        }
      }
      if (field.confidence < CONFIDENCE_HIGH) {
        warnings.push(`${field.label} has low extraction confidence (${Math.round(field.confidence * 100)}%)`);
      }
    }

    // Add type confidence warning if low
    if (classification.confidence < CONFIDENCE_REVIEW) {
      warnings.push('Document type classification confidence is low. Please verify the document type.');
    }

    return {
      ...extraction,
      typeConfidence: classification.confidence,
      warnings,
      lowConfidenceFields,
    };
  }

  /**
   * Create error result for validation failures
   */
  private createErrorResult(
    documentId: string,
    errors: string[],
    warnings: string[]
  ): DocumentProcessingResult {
    return {
      documentId,
      documentType: 'unknown',
      typeConfidence: 0,
      fields: [],
      extractor: 'failed',
      extractedAt: new Date().toISOString(),
      warnings,
      lowConfidenceFields: [],
      conflicts: [],
      needsUserConfirmation: false,
      processingMetadata: {
        validatedAt: new Date().toISOString(),
        validationErrors: errors,
        warnings,
      },
    };
  }

  /**
   * Execute with timeout
   */
  private async withTimeout<T>(
    promise: Promise<T>,
    ms: number,
    message: string
  ): Promise<T> {
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(message)), ms);
    });
    return Promise.race([promise, timeout]);
  }
}

/**
 * Document type labels for UI display
 */
export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  aadhaar: 'Aadhaar Card',
  income_certificate: 'Income Certificate',
  education_certificate: 'Education Certificate',
  caste_certificate: 'Caste Certificate',
  domicile: 'Domicile Certificate',
  bank_passbook: 'Bank Passbook',
  marksheet: 'Marksheet',
  school_bonafide: 'School Bonafide Certificate',
  land_record: 'Land Record (7-12)',
  photograph: 'Passport Photograph',
  other: 'Other Document',
  unknown: 'Unknown Document Type',
};

/**
 * Required fields per document type
 */
export const DOCUMENT_FIELD_DEFINITIONS: Record<DocumentType, Array<{
  fieldId: string;
  label: string;
  isSensitive: boolean;
}>> = {
  aadhaar: [
    { fieldId: 'aadhaar_number', label: 'Aadhaar Number', isSensitive: true },
    { fieldId: 'name', label: 'Name', isSensitive: false },
    { fieldId: 'dob', label: 'Date of Birth', isSensitive: false },
    { fieldId: 'address', label: 'Address', isSensitive: true },
  ],
  income_certificate: [
    { fieldId: 'annual_income', label: 'Annual Income', isSensitive: true },
    { fieldId: 'name', label: 'Name', isSensitive: false },
    { fieldId: 'guardian_name', label: 'Guardian Name', isSensitive: false },
    { fieldId: 'village_taluka', label: 'Village/Taluka', isSensitive: false },
    { fieldId: 'issue_date', label: 'Issue Date', isSensitive: false },
  ],
  education_certificate: [
    { fieldId: 'institution', label: 'Institution Name', isSensitive: false },
    { fieldId: 'name', label: 'Student Name', isSensitive: false },
    { fieldId: 'course', label: 'Course/Class', isSensitive: false },
    { fieldId: 'year', label: 'Year of Passing', isSensitive: false },
  ],
  caste_certificate: [
    { fieldId: 'caste', label: 'Caste Category', isSensitive: false },
    { fieldId: 'name', label: 'Name', isSensitive: false },
    { fieldId: 'guardian_name', label: 'Guardian Name', isSensitive: false },
    { fieldId: 'village_taluka', label: 'Village/Taluka', isSensitive: false },
  ],
  domicile: [
    { fieldId: 'name', label: 'Name', isSensitive: false },
    { fieldId: 'state', label: 'State', isSensitive: false },
    { fieldId: 'district', label: 'District', isSensitive: false },
    { fieldId: 'issue_date', label: 'Issue Date', isSensitive: false },
  ],
  bank_passbook: [
    { fieldId: 'account_number', label: 'Account Number', isSensitive: true },
    { fieldId: 'bank_name', label: 'Bank Name', isSensitive: false },
    { fieldId: 'branch', label: 'Branch', isSensitive: false },
    { fieldId: 'ifsc', label: 'IFSC Code', isSensitive: false },
  ],
  marksheet: [
    { fieldId: 'name', label: 'Student Name', isSensitive: false },
    { fieldId: 'roll_number', label: 'Roll Number', isSensitive: false },
    { fieldId: 'institution', label: 'Institution', isSensitive: false },
    { fieldId: 'percentage', label: 'Percentage/CGPA', isSensitive: false },
    { fieldId: 'year', label: 'Year', isSensitive: false },
  ],
  school_bonafide: [
    { fieldId: 'name', label: 'Student Name', isSensitive: false },
    { fieldId: 'class', label: 'Class', isSensitive: false },
    { fieldId: 'institution', label: 'Institution', isSensitive: false },
    { fieldId: 'academic_year', label: 'Academic Year', isSensitive: false },
  ],
  land_record: [
    { fieldId: 'owner_name', label: 'Land Owner Name', isSensitive: false },
    { fieldId: 'village', label: 'Village', isSensitive: false },
    { fieldId: 'area', label: 'Area (hectares/acres)', isSensitive: false },
    { fieldId: 'survey_number', label: 'Survey Number', isSensitive: false },
  ],
  photograph: [
    { fieldId: 'name', label: 'Name', isSensitive: false },
  ],
  other: [],
  unknown: [],
};
