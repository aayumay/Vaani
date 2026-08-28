/**
 * Document Processing Service - Phase 5
 * 
 * Provides document classification and field extraction.
 * OCR provider is abstracted - swap providers without changing the interface.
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
 * Document processor service
 */
export class DocumentProcessorService {
  private ocrProvider: OCRProvider;

  constructor(ocrProvider: OCRProvider) {
    this.ocrProvider = ocrProvider;
  }

  /**
   * Process a document: classify + extract
   */
  async processDocument(imageBase64: string): Promise<DocumentExtraction> {
    // Step 1: Classify the document
    const classification = await this.ocrProvider.classifyDocument(imageBase64);
    
    // Step 2: Extract fields based on classification
    const extraction = await this.ocrProvider.extractFields(imageBase64, classification.documentType);
    
    // Step 3: Post-process
    return this.postProcessExtraction(extraction, classification);
  }

  /**
   * Post-process extraction results
   */
  public postProcessExtraction(
    extraction: DocumentExtraction,
    classification: DocumentClassification
  ): DocumentExtraction {
    const warnings: string[] = [];
    const lowConfidenceFields: string[] = [];

    // Flag low confidence fields
    for (const field of extraction.fields) {
      if (field.confidence < 0.8) {
        field.requiresReview = true;
        lowConfidenceFields.push(field.fieldId);
      }
      if (field.confidence < 0.6) {
        warnings.push(`${field.label} has low extraction confidence (${Math.round(field.confidence * 100)}%)`);
      }
    }

    // Add type confidence warning if low
    if (classification.confidence < 0.7) {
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
   * Detect conflicts between extracted data and existing user data
   */
  detectConflicts(
    extraction: DocumentExtraction,
    existingData: Record<string, string>
  ): Array<{ fieldId: string; extracted: string; existing: string; conflict: boolean }> {
    const conflicts: Array<{ fieldId: string; extracted: string; existing: string; conflict: boolean }> = [];

    for (const field of extraction.fields) {
      const existing = existingData[field.fieldId];
      if (existing && field.value !== existing) {
        conflicts.push({
          fieldId: field.fieldId,
          extracted: field.value,
          existing,
          conflict: true,
        });
      }
    }

    return conflicts;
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
