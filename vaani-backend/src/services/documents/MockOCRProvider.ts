/**
 * Mock OCR Provider - Development fallback
 * 
 * Simulates document classification and extraction for development.
 * Does NOT make real API calls.
 */

import { 
  OCRProvider, 
  DocumentType, 
  DocumentClassification, 
  DocumentExtraction,
  DOCUMENT_FIELD_DEFINITIONS
} from './DocumentProcessor';

/**
 * Mock document classifier - returns simulated results
 */
export class MockOCRProvider implements OCRProvider {
  async classifyDocument(_imageBase64: string): Promise<DocumentClassification> {
    // Simulate processing delay
    await new Promise(resolve => setTimeout(resolve, 300));

    // Simulate different document types based on random chance
    const types: DocumentType[] = [
      'income_certificate',
      'aadhaar',
      'education_certificate',
      'caste_certificate',
      'domicile',
      'marksheet',
    ];
    const randomType = types[Math.floor(Math.random() * types.length)];
    
    // Simulate confidence (mostly high, sometimes medium)
    const confidence = 0.75 + Math.random() * 0.2;

    return {
      documentType: randomType,
      confidence: Math.round(confidence * 100) / 100,
      suggestions: randomType !== 'unknown' ? undefined : ['income_certificate', 'aadhaar'],
    };
  }

  async extractFields(
    _imageBase64: string, 
    documentType: DocumentType
  ): Promise<DocumentExtraction> {
    // Simulate processing delay
    await new Promise(resolve => setTimeout(resolve, 500));

    const fieldDefinitions = DOCUMENT_FIELD_DEFINITIONS[documentType] || [];
    const fields = fieldDefinitions.map(field => {
      // Simulate extraction confidence
      const confidence = 0.7 + Math.random() * 0.28;
      
      return {
        fieldId: field.fieldId,
        label: field.label,
        value: this.generateMockValue(field.fieldId),
        confidence: Math.round(confidence * 100) / 100,
        isSensitive: field.isSensitive,
        requiresReview: confidence < 0.8,
      };
    });

    return {
      documentType,
      typeConfidence: 0.85,
      fields,
      extractor: 'mock',
      extractedAt: new Date().toISOString(),
      warnings: [],
      lowConfidenceFields: fields.filter(f => f.confidence < 0.8).map(f => f.fieldId),
    };
  }

  private generateMockValue(fieldId: string): string {
    const mockValues: Record<string, string[]> = {
      name: ['Rajesh Kumar', 'Priya Sharma', 'Amit Patel', 'Sunita Devi'],
      guardian_name: ['Ramesh Kumar', 'Suresh Patel', 'Vikram Singh'],
      annual_income: ['₹1,20,000', '₹2,50,000', '₹80,000', '₹1,80,000'],
      village_taluka: ['Vijaynagar, Surat', 'Shahibaug, Ahmedabad', 'Navsari Town'],
      state: ['Gujarat', 'Maharashtra', 'Rajasthan'],
      district: ['Surat', 'Ahmedabad', 'Vadodara'],
      dob: ['15/08/2005', '20/03/2004', '10/01/2006'],
      course: ['Class 10', 'Class 12', 'B.Sc.', 'Commerce'],
      class: ['10', '12', '11'],
      academic_year: ['2024-25', '2023-24', '2025-26'],
      percentage: ['85.5%', '92.3%', '78.0%', '88.7%'],
      year: ['2024', '2023', '2025'],
      caste: ['OBC', 'SC', 'ST', 'General'],
      bank_name: ['State Bank of India', 'Bank of Baroda', 'HDFC Bank'],
      branch: ['Main Branch', 'City Branch', 'Town Branch'],
      ifsc: ['SBIN0001234', 'BARB0VJAYNA', 'HDFC0000123'],
      institution: ['Gujarat Secondary School', 'Navsari High School', 'Ahmedabad College'],
      land_owner_name: ['Ramesh Patel', 'Suresh Kumar'],
      area: ['2.5 acres', '1.8 hectares', '0.75 acres'],
      survey_number: ['123/4', '456/7', '789/2'],
    };

    const values = mockValues[fieldId];
    if (values) {
      return values[Math.floor(Math.random() * values.length)];
    }

    // Default placeholder
    return '[Extracted Value]';
  }
}

/**
 * Create the OCR provider based on configuration
 */
export function createOCRProvider(): OCRProvider {
  // Check for Google Cloud Vision API credentials (future)
  const hasVisionCredentials = !!process.env.GOOGLE_APPLICATION_CREDENTIALS;
  
  if (hasVisionCredentials) {
    // TODO: Implement Google Cloud Vision provider
    console.log('[OCRProvider] Using Mock provider (Cloud Vision not implemented)');
  }

  // Check for Gemini API key (can use Gemini Vision)
  const hasGeminiKey = !!process.env.GEMINI_API_KEY;
  
  if (hasGeminiKey) {
    // TODO: Implement Gemini Vision provider
    console.log('[OCRProvider] Using Mock provider (Gemini Vision not implemented)');
  }

  // Default to mock
  console.log('[OCRProvider] Using MockOCRProvider for development');
  return new MockOCRProvider();
}
