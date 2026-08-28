import { KnowledgeService } from '../services/knowledge/KnowledgeService';
import { KnowledgeIngestionRequest } from '../types';

const demoDocuments: KnowledgeIngestionRequest[] = [
  {
    title: 'How to Apply for National Scholarships',
    content: `The National Scholarship Portal (NSP) provides a unified platform for students to apply for various scholarships offered by Central and State Governments.

Application Process:
1. Visit scholarships.gov.in
2. Register with a valid mobile number and Aadhaar
3. Fill in personal details, bank account information, and academic details
4. Upload required documents (income certificate, Aadhaar, bank passbook, caste certificate if applicable)
5. Submit the application before the deadline
6. Track application status online

Required Documents:
• Income Certificate from competent authority
• Aadhaar Card
• Bank Account Details (linked with Aadhaar)
• Previous year marksheet
• Institution verification form
• Passport size photographs

Important Deadlines:
Most scholarships close between March to June. Check the specific scholarship deadline on the portal.

Common Mistakes to Avoid:
• Incorrect bank details
• Mismatch in Aadhaar name
• Expired income certificate
• Late submission`,
    source: {
      url: 'https://scholarships.gov.in',
      publisher: 'Ministry of Social Justice & Empowerment',
      sourceType: 'government',
      authorityLevel: 'central',
      language: ['en', 'hi'],
    },
    category: 'scholarship',
    tags: ['national', 'portal', 'apply', 'scholarship', 'process'],
  },
  {
    title: 'Understanding Kisan Credit Card (KCC)',
    content: `The Kisan Credit Card scheme provides farmers with affordable credit for their agricultural and allied activities.

Eligibility:
• All farmers - individuals who own agricultural land
• Joint owners of agricultural land
• Tenant farmers, sharecroppers
• Self Help Groups of farmers

Benefits:
• Credit limit based on land holding and cropping pattern
• Interest rate of 4% per annum (with government subsidy)
• Flexible repayment period
• Coverage of production credit, investment credit, and consumption needs
• Insurance coverage for crops and assets

How to Apply:
1. Visit your nearest bank branch
2. Submit application with land ownership documents (7-12 extract)
3. Provide Aadhaar card and passport photo
4. Bank will verify land records
5. Credit limit sanctioned within 15 days

Required Documents:
• Land ownership proof (7-12 extract / Khatauni)
• Aadhaar Card
• Passport size photographs
• Bank account details
• Crop details for the season`,
    source: {
      url: 'https://pmfby.gov.in',
      publisher: 'Ministry of Agriculture & Farmers Welfare',
      sourceType: 'government',
      authorityLevel: 'central',
      language: ['en', 'hi', 'gu'],
    },
    category: 'agriculture',
    tags: ['kisan', 'credit', 'farmer', 'agriculture', 'loan'],
  },
  {
    title: 'Document Guide: Essential Certificates for Government Services',
    content: `This guide explains the essential documents commonly required for government schemes and services in India.

Income Certificate:
• Purpose: To prove annual family income
• Issued by: Tehsildar or local revenue authority
• Validity: 1 year from date of issue
• Documents needed: Aadhaar, ration card, salary slips or income proof

Domicile Certificate:
• Purpose: To prove state residence
• Issued by: District Magistrate / Tehsildar
• Validity: Usually permanent
• Documents needed: Aadhaar, birth certificate, school records, electricity bills

Caste Certificate:
• Purpose: To claim benefits under reserved categories
• Issued by: Sub-Divisional Magistrate / Tahsildar
• Documents needed: Caste record, birth certificate, school records, parents' documents

Aadhaar Card:
• Purpose: Identity and address proof, mandatory for most services
• Issued by: UIDAI
• Validity: Permanent
• Can apply online at uidai.gov.in or visit nearest Aadhaar center

Bank Account (Jan Dhan):
• Required for receiving government benefits directly
• Zero balance account available at all banks
• Link with Aadhaar is mandatory for direct benefit transfer`,
    source: {
      url: 'https://india.gov.in',
      publisher: 'Government of India',
      sourceType: 'government',
      authorityLevel: 'central',
      language: ['en', 'hi', 'gu'],
    },
    category: 'public_service',
    tags: ['documents', 'certificate', 'income', 'domicile', 'aadhaar'],
  },
  {
    title: 'Gujarat State Education Schemes',
    content: `This document provides information about education schemes available in Gujarat State.

Gujarat Residential Schools:
• Purpose: Free education for students from economically weaker sections
• Classes: From Class 6 to 12
• Facilities: Free boarding, lodging, books, and uniforms
• Eligibility: Gujarat domicile, admission through counseling

Mukhyamantri Yuva Sambal Yojana:
• Purpose: Support for higher education
• Benefit: Monthly allowance for students from families with annual income below ₹6 lakhs
• Eligibility: Gujarat domicile, enrolled in recognized institution

Application Process:
1. Apply online through iKhedut portal or education department website
2. Fill application form with accurate details
3. Upload required documents
4. Submit before deadline
5. Check status on the portal

Required Documents:
• Gujarat domicile certificate
• Income certificate
• School/college bonafide certificate
• Aadhaar card
• Bank account details
• Passport size photographs
• Previous year marksheet`,
    source: {
      url: 'https://gujarat.gov.in',
      publisher: 'Department of Education, Gujarat',
      sourceType: 'government',
      authorityLevel: 'state',
      language: ['en', 'gu'],
    },
    category: 'education',
    tags: ['gujarat', 'education', 'school', 'scholarship', 'state'],
  },
];

export async function loadDemoKnowledge(knowledgeService: KnowledgeService): Promise<void> {
  console.log('📚 Loading demo knowledge documents...');
  
  const loader = knowledgeService.getDocumentLoader();
  let loaded = 0;
  
  for (const doc of demoDocuments) {
    const result = await loader.ingestDocument(doc);
    if (result.success) {
      loaded++;
      console.log(`  ✓ Loaded: ${doc.title}`);
    } else {
      console.log(`  ✗ Failed: ${doc.title} - ${result.message}`);
    }
  }
  
  console.log(`📚 Loaded ${loaded}/${demoDocuments.length} demo knowledge documents`);
}
