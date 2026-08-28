/**
 * GeminiVisionOCRProvider - Real Gemini Vision document extraction
 * 
 * IMPORTANT SECURITY RULES:
 * - GEMINI_API_KEY must ONLY exist on the backend
 * - Never expose the API key to mobile code
 * - Never log document contents, base64 payloads, or PII
 * - Never blindly trust model output
 * - Gemini extracts data but does NOT decide eligibility
 */

import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from '@google/generative-ai';
import {
  OCRProvider,
  DocumentType,
  DocumentClassification,
  DocumentExtraction,
  DOCUMENT_FIELD_DEFINITIONS,
  ExtractedField,
} from './DocumentProcessor';

const MODEL_NAME = 'gemini-1.5-flash';

/**
 * Confidence thresholds
 */
const CONFIDENCE_HIGH = 0.90;
const CONFIDENCE_REVIEW = 0.70;
const CONFIDENCE_LOW = 0.50;

/**
 * Document type keywords for classification
 */
const DOCUMENT_TYPE_KEYWORDS: Record<DocumentType, string[]> = {
  aadhaar: ['aadhaar', 'uidai', 'unique identification', 'enrollment no'],
  income_certificate: ['income certificate', 'annual income', 'income证明'],
  education_certificate: ['leaving certificate', 'bonafide', 'transfer certificate', 'tc'],
  caste_certificate: ['caste certificate', 'category', 'sc/st/obc'],
  domicile: ['domicile', 'resident', 'permanent resident', 'निवास'],
  bank_passbook: ['bank', 'account', 'branch', 'ifsc', 'passbook'],
  marksheet: ['marksheet', 'marks', 'percentage', 'cgpa', 'grade'],
  school_bonafide: ['bonafide', 'student of', 'enrolled', 'currently studying'],
  land_record: ['land', '7-12', 'kharid patra', 'survey', 'khata'],
  photograph: ['photo', 'photograph', 'passport size'],
  other: [],
  unknown: [],
};

/**
 * Prompt for document classification
 */
function buildClassificationPrompt(imageData: string): string {
  return `You are a document classification assistant. Analyze this document image and determine its type.

Classify it as ONE of these types:
- aadhaar: Aadhaar card issued by UIDAI
- income_certificate: Income certificate from local authority
- education_certificate: Education/school leaving certificate
- caste_certificate: Caste/Category certificate
- domicile: Domicile/Residence certificate
- bank_passbook: Bank passbook or account statement
- marksheet: Academic marksheet
- school_bonafide: School bonafide certificate
- land_record: Land ownership record (7-12 extract)
- photograph: Passport size photograph
- other: Any other document
- unknown: Cannot determine

Respond ONLY with a valid JSON object:
{"documentType": "type_here", "confidence": 0.0-1.0, "reasoning": "brief explanation"}

Do not include any other text.`;
}

/**
 * Prompt for field extraction from a specific document type
 */
function buildExtractionPrompt(imageData: string, documentType: DocumentType): string {
  const fieldDefs = DOCUMENT_FIELD_DEFINITIONS[documentType] || [];
  const fieldList = fieldDefs.map(f => `- ${f.fieldId}: ${f.label} (sensitive: ${f.isSensitive})`).join('\n');

  return `You are a document data extraction assistant. Extract structured information from this ${documentType} document.

Extract the following fields if present:
${fieldList}

IMPORTANT RULES:
1. Extract ONLY information that is clearly visible in the document
2. If a field is not visible, do not include it in the response
3. Do NOT guess or fabricate values
4. For sensitive fields (marked as sensitive), mask the middle portion (e.g., "AB1234****" for a number)
5. Provide confidence score for each extracted field (0.0 to 1.0)
6. Mark fields that need review with requiresReview: true if unclear

Respond ONLY with a valid JSON object:
{
  "documentType": "${documentType}",
  "typeConfidence": 0.0-1.0,
  "fields": [
    {"fieldId": "field_id", "value": "extracted_value", "confidence": 0.0-1.0, "requiresReview": false}
  ],
  "warnings": ["any issues with the document"]
}

Do not include any other text. Return JSON only.`;
}

/**
 * Validate that a string is valid JSON
 */
function isValidJSON(str: string): boolean {
  try {
    JSON.parse(str);
    return true;
  } catch {
    return false;
  }
}

/**
 * Extract JSON from Gemini response (handles markdown code blocks)
 */
function extractJSON(text: string): string | null {
  // Try to find JSON in markdown code blocks
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim();
  }
  
  // Try to find raw JSON
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    return jsonMatch[0];
  }
  
  return null;
}

/**
 * Normalize confidence to 0-1 range
 */
function normalizeConfidence(value: unknown): number {
  if (typeof value === 'number') {
    // Handle percentage (0-100) or decimal (0-1)
    const normalized = value > 1 ? value / 100 : value;
    return Math.max(0, Math.min(1, Math.round(normalized * 100) / 100));
  }
  return CONFIDENCE_REVIEW;
}

/**
 * Classify document type from image
 */
function classifyFromText(text: string): { type: DocumentType; confidence: number } {
  const lowerText = text.toLowerCase();
  
  // Score each document type
  const scores: Record<DocumentType, number> = {
    aadhaar: 0, income_certificate: 0, education_certificate: 0,
    caste_certificate: 0, domicile: 0, bank_passbook: 0,
    marksheet: 0, school_bonafide: 0, land_record: 0,
    photograph: 0, other: 0, unknown: 0,
  };
  
  for (const [docType, keywords] of Object.entries(DOCUMENT_TYPE_KEYWORDS)) {
    for (const keyword of keywords) {
      if (lowerText.includes(keyword.toLowerCase())) {
        scores[docType as DocumentType] += 1;
      }
    }
  }
  
  // Find highest scoring type
  let maxType: DocumentType = 'unknown';
  let maxScore = 0;
  
  for (const [docType, score] of Object.entries(scores)) {
    if (score > maxScore) {
      maxScore = score;
      maxType = docType as DocumentType;
    }
  }
  
  // Calculate confidence based on score
  const confidence = maxScore > 0 ? Math.min(0.95, 0.6 + (maxScore * 0.1)) : 0.4;
  
  return { type: maxType, confidence };
}

/**
 * Gemini Vision OCR Provider - Production implementation
 */
export class GeminiVisionOCRProvider implements OCRProvider {
  private genAI: GoogleGenerativeAI | null = null;
  private model: any = null;
  private initialized: boolean = false;
  private initError: string | null = null;

  constructor() {
    this.initialize();
  }

  private initialize(): void {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      this.initError = 'GEMINI_API_KEY not configured';
      console.warn('[GeminiVisionOCRProvider] Warning: GEMINI_API_KEY not set.');
      return;
    }

    try {
      this.genAI = new GoogleGenerativeAI(apiKey);
      this.model = this.genAI.getGenerativeModel({
        model: MODEL_NAME,
        safetySettings: [
          { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
          { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
          { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
          { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
        ],
        generationConfig: {
          temperature: 0.1, // Low temperature for consistent extraction
          maxOutputTokens: 4096,
        },
      });
      this.initialized = true;
      console.log('[GeminiVisionOCRProvider] Initialized successfully');
    } catch (error) {
      this.initError = error instanceof Error ? error.message : 'Unknown initialization error';
      console.error('[GeminiVisionOCRProvider] Initialization failed:', this.initError);
    }
  }

  /**
   * Check if provider is available
   */
  isAvailable(): boolean {
    return this.initialized && this.model !== null;
  }

  /**
   * Classify a document from image base64
   */
  async classifyDocument(imageBase64: string): Promise<DocumentClassification> {
    if (!this.isAvailable()) {
      throw new Error('Gemini Vision provider not available');
    }

    const startTime = Date.now();
    
    try {
      // Build the prompt
      const prompt = buildClassificationPrompt(imageBase64);

      // Call Gemini with image
      const result = await this.model.generateContent([
        {
          inlineData: {
            mimeType: this.detectMimeType(imageBase64),
            data: imageBase64,
          },
        },
        prompt,
      ]);

      const response = result.response;
      const text = response.text();

      // Log only metadata (never log content)
      console.log(`[GeminiVision] Classification completed in ${Date.now() - startTime}ms`);

      // Parse response
      const jsonStr = extractJSON(text);
      if (!jsonStr || !isValidJSON(jsonStr)) {
        console.warn('[GeminiVision] Invalid JSON response, falling back to text analysis');
        return this.classifyFromImageText(imageBase64);
      }

      const parsed = JSON.parse(jsonStr);
      
      // Validate response structure
      const documentType = this.validateDocumentType(parsed.documentType);
      const confidence = normalizeConfidence(parsed.confidence);

      return {
        documentType,
        confidence,
        suggestions: documentType === 'unknown' ? ['aadhaar', 'income_certificate'] : undefined,
      };
    } catch (error) {
      console.error('[GeminiVision] Classification error:', error instanceof Error ? error.message : 'Unknown');
      throw new Error('Failed to classify document');
    }
  }

  /**
   * Extract fields from document image
   */
  async extractFields(imageBase64: string, documentType: DocumentType): Promise<DocumentExtraction> {
    if (!this.isAvailable()) {
      throw new Error('Gemini Vision provider not available');
    }

    const startTime = Date.now();

    try {
      // Build extraction prompt
      const prompt = buildExtractionPrompt(imageBase64, documentType);

      // Call Gemini with image
      const result = await this.model.generateContent([
        {
          inlineData: {
            mimeType: this.detectMimeType(imageBase64),
            data: imageBase64,
          },
        },
        prompt,
      ]);

      const response = result.response;
      const text = response.text();

      // Log only metadata (never log content)
      console.log(`[GeminiVision] Extraction completed in ${Date.now() - startTime}ms`);

      // Parse response
      const jsonStr = extractJSON(text);
      if (!jsonStr || !isValidJSON(jsonStr)) {
        console.warn('[GeminiVision] Invalid JSON response from extraction');
        return this.createEmptyExtraction(documentType);
      }

      const parsed = JSON.parse(jsonStr);

      // Extract and validate fields
      const fields: ExtractedField[] = [];
      const fieldDefs = DOCUMENT_FIELD_DEFINITIONS[documentType] || [];
      const fieldDefMap = new Map(fieldDefs.map(f => [f.fieldId, f]));

      for (const field of parsed.fields || []) {
        const fieldDef = fieldDefMap.get(field.fieldId);
        
        // Validate field
        if (!field.fieldId || typeof field.value === 'undefined') {
          continue;
        }

        const confidence = normalizeConfidence(field.confidence);
        const isSensitive = fieldDef?.isSensitive ?? false;
        
        // Determine if review is required
        const requiresReview = 
          confidence < CONFIDENCE_REVIEW ||
          field.requiresReview === true ||
          (confidence < CONFIDENCE_HIGH && isSensitive);

        fields.push({
          fieldId: field.fieldId,
          label: fieldDef?.label || field.fieldId,
          value: field.value,
          confidence,
          isSensitive,
          requiresReview,
        });
      }

      // Get warnings
      const warnings: string[] = [];
      for (const warn of parsed.warnings || []) {
        if (typeof warn === 'string') {
          warnings.push(warn);
        }
      }

      // Identify low confidence fields
      const lowConfidenceFields = fields
        .filter(f => f.confidence < CONFIDENCE_REVIEW)
        .map(f => f.fieldId);

      return {
        documentType,
        typeConfidence: normalizeConfidence(parsed.typeConfidence),
        fields,
        extractor: 'gemini-vision',
        extractedAt: new Date().toISOString(),
        warnings,
        lowConfidenceFields,
      };
    } catch (error) {
      console.error('[GeminiVision] Extraction error:', error instanceof Error ? error.message : 'Unknown');
      throw new Error('Failed to extract document fields');
    }
  }

  /**
   * Fallback classification using image text
   */
  private async classifyFromImageText(imageBase64: string): Promise<DocumentClassification> {
    try {
      // Use Gemini to extract text first
      const textResult = await this.model.generateContent([
        {
          inlineData: {
            mimeType: this.detectMimeType(imageBase64),
            data: imageBase64,
          },
        },
        'Extract all visible text from this document. Return only the text, no explanations.',
      ]);

      const text = textResult.response.text();
      const { type, confidence } = classifyFromText(text);

      return {
        documentType: type,
        confidence: Math.round(confidence * 100) / 100,
        suggestions: type === 'unknown' ? ['aadhaar', 'income_certificate'] : undefined,
      };
    } catch {
      return {
        documentType: 'unknown',
        confidence: 0.3,
        suggestions: ['aadhaar', 'income_certificate'],
      };
    }
  }

  /**
   * Validate document type from string
   */
  private validateDocumentType(type: unknown): DocumentType {
    const validTypes: DocumentType[] = [
      'aadhaar', 'income_certificate', 'education_certificate', 'caste_certificate',
      'domicile', 'bank_passbook', 'marksheet', 'school_bonafide',
      'land_record', 'photograph', 'other', 'unknown',
    ];

    if (typeof type === 'string' && validTypes.includes(type as DocumentType)) {
      return type as DocumentType;
    }
    return 'unknown';
  }

  /**
   * Detect MIME type from base64
   */
  private detectMimeType(base64: string): string {
    // Check for common signatures
    if (base64.startsWith('/9j/')) return 'image/jpeg';
    if (base64.startsWith('iVBOR')) return 'image/png';
    if (base64.startsWith('JVBERi')) return 'application/pdf';
    return 'image/jpeg'; // Default
  }

  /**
   * Create empty extraction for error cases
   */
  private createEmptyExtraction(documentType: DocumentType): DocumentExtraction {
    return {
      documentType,
      typeConfidence: 0,
      fields: [],
      extractor: 'gemini-vision',
      extractedAt: new Date().toISOString(),
      warnings: ['Extraction failed - please try again'],
      lowConfidenceFields: [],
    };
  }
}

/**
 * Factory function to create the appropriate OCR provider
 */
export function createGeminiVisionProvider(): OCRProvider | null {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.log('[OCRProvider] No GEMINI_API_KEY found. Gemini Vision not available.');
    return null;
  }

  const provider = new GeminiVisionOCRProvider();
  if (provider.isAvailable()) {
    console.log('[OCRProvider] Using GeminiVisionOCRProvider');
    return provider;
  }

  console.warn('[OCRProvider] Gemini Vision initialization failed.');
  return null;
}
