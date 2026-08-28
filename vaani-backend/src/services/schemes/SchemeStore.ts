import { v4 as uuidv4 } from 'uuid';
import {
  Scheme,
  KnowledgeCategory,
  LanguageCode,
  SchemeRegion,
  EligibilityCriteria,
  RequiredDocument,
  SchemeBenefit,
  ApplicationMethod,
  SchemeStatus,
  SourceType
} from '../../types';

export interface ISchemeStore {
  initialize(): Promise<void>;
  addScheme(scheme: Scheme): Promise<string>;
  getScheme(id: string): Promise<Scheme | null>;
  updateScheme(id: string, updates: Partial<Scheme>): Promise<boolean>;
  deleteScheme(id: string): Promise<boolean>;
  listSchemes(options?: {
    category?: KnowledgeCategory;
    region?: string;
    status?: SchemeStatus;
    language?: LanguageCode;
    limit?: number;
  }): Promise<Scheme[]>;
  searchSchemes(query: string, limit?: number): Promise<Scheme[]>;
  getSchemeCount(): Promise<number>;
}

export class InMemorySchemeStore implements ISchemeStore {
  private schemes: Map<string, Scheme> = new Map();
  private categoryIndex: Map<KnowledgeCategory, Set<string>> = new Map();
  private regionIndex: Map<string, Set<string>> = new Map();

  async initialize(): Promise<void> {
    // Pre-load demo schemes
    await this.loadDemoSchemes();
    console.log(`📦 InMemorySchemeStore initialized with ${this.schemes.size} schemes`);
  }

  async addScheme(scheme: Scheme): Promise<string> {
    this.schemes.set(scheme.id, scheme);
    this.indexScheme(scheme);
    return scheme.id;
  }

  async getScheme(id: string): Promise<Scheme | null> {
    return this.schemes.get(id) || null;
  }

  async updateScheme(id: string, updates: Partial<Scheme>): Promise<boolean> {
    const existing = this.schemes.get(id);
    if (!existing) return false;

    const updated = { ...existing, ...updates, updatedAt: new Date().toISOString() };
    this.schemes.set(id, updated);
    return true;
  }

  async deleteScheme(id: string): Promise<boolean> {
    const scheme = this.schemes.get(id);
    if (!scheme) return false;

    // Remove from indexes
    this.removeFromIndex(scheme);
    this.schemes.delete(id);
    return true;
  }

  async listSchemes(options?: {
    category?: KnowledgeCategory;
    region?: string;
    status?: SchemeStatus;
    language?: LanguageCode;
    limit?: number;
  }): Promise<Scheme[]> {
    let results = Array.from(this.schemes.values());

    if (options?.category) {
      results = results.filter(s => s.category === options.category);
    }

    if (options?.region) {
      results = results.filter(s => 
        s.region.type === 'all' || 
        (s.region.value && s.region.value.toLowerCase() === options.region!.toLowerCase())
      );
    }

    if (options?.status) {
      results = results.filter(s => s.status === options.status);
    }

    if (options?.language) {
      results = results.filter(s => 
        s.language === options.language || 
        (Array.isArray(s.language) && s.language.includes(options.language!))
      );
    }

    // Sort by lastVerified descending
    results.sort((a, b) => new Date(b.lastVerified).getTime() - new Date(a.lastVerified).getTime());

    const limit = options?.limit || results.length;
    return results.slice(0, limit);
  }

  async searchSchemes(query: string, limit: number = 10): Promise<Scheme[]> {
    const normalizedQuery = query.toLowerCase();
    
    const scored = Array.from(this.schemes.values()).map(scheme => {
      let score = 0;
      const nameMatch = scheme.name.toLowerCase().includes(normalizedQuery);
      const descMatch = scheme.description.toLowerCase().includes(normalizedQuery);
      const tagMatch = scheme.tags.some(t => t.toLowerCase().includes(normalizedQuery));
      
      if (nameMatch) score += 10;
      if (descMatch) score += 5;
      if (tagMatch) score += 3;

      return { scheme, score };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.filter(s => s.score > 0).slice(0, limit).map(s => s.scheme);
  }

  async getSchemeCount(): Promise<number> {
    return this.schemes.size;
  }

  private indexScheme(scheme: Scheme): void {
    // Category index
    const catSet = this.categoryIndex.get(scheme.category) || new Set();
    catSet.add(scheme.id);
    this.categoryIndex.set(scheme.category, catSet);

    // Region index
    if (scheme.region.value) {
      const regionSet = this.regionIndex.get(scheme.region.value) || new Set();
      regionSet.add(scheme.id);
      this.regionIndex.set(scheme.region.value, regionSet);
    }
  }

  private removeFromIndex(scheme: Scheme): void {
    const catSet = this.categoryIndex.get(scheme.category);
    if (catSet) {
      catSet.delete(scheme.id);
    }

    if (scheme.region.value) {
      const regionSet = this.regionIndex.get(scheme.region.value);
      if (regionSet) {
        regionSet.delete(scheme.id);
      }
    }
  }

  private async loadDemoSchemes(): Promise<void> {
    const demoSchemes: Scheme[] = [
      {
        id: uuidv4(),
        name: 'National Scholarship Portal - Pre-Matric',
        description: 'Central government scholarship for students from Class 1 to 10. Provides financial assistance for tuition fees and maintenance allowance to students from economically weaker sections.',
        shortDescription: 'Scholarship for Class 1-10 students from economically weaker families',
        category: 'scholarship',
        subcategory: 'pre-matric',
        region: { type: 'all' },
        officialSource: {
          url: 'https://scholarships.gov.in',
          publisher: 'Ministry of Social Justice & Empowerment',
          sourceType: 'government',
          lastVerified: new Date().toISOString(),
        },
        eligibilityCriteria: [
          {
            id: 'edu-level',
            description: 'Student must be enrolled in Class 1-10',
            priority: 1,
            rules: [
              {
                type: 'AND',
                conditions: [
                  { field: 'education.level', operator: 'in', value: ['primary', 'upper_primary', 'secondary'], description: 'Must be in primary to secondary education' },
                ],
              },
            ],
          },
          {
            id: 'family-income',
            description: 'Family annual income must be below threshold',
            priority: 2,
            rules: [
              {
                type: 'AND',
                conditions: [
                  { field: 'family.income', operator: 'exists', value: true, description: 'Income information must be provided' },
                  { field: 'family.income', operator: 'lte', value: 250000, description: 'Annual family income must not exceed ₹2.5 lakhs' },
                ],
              },
            ],
          },
          {
            id: 'student-status',
            description: 'Applicant must be a student',
            priority: 3,
            rules: [
              {
                type: 'AND',
                conditions: [
                  { field: 'occupation', operator: 'eq', value: 'student', description: 'Must be currently enrolled as a student' },
                ],
              },
            ],
          },
        ],
        requiredDocuments: [
          { type: 'income_cert', label: 'Income Certificate', mandatory: true, acceptedFormats: ['PDF', 'JPG'], validityPeriod: '1 year', description: 'Certificate from local authority showing family income' },
          { type: 'aadhaar', label: 'Aadhaar Card', mandatory: true, acceptedFormats: ['PDF', 'JPG'] },
          { type: 'bank_account', label: 'Bank Account Details', mandatory: true, description: 'Active bank account linked with Aadhaar' },
          { type: 'school_id', label: 'School ID / Bonafide Certificate', mandatory: true, acceptedFormats: ['PDF', 'JPG'] },
        ],
        benefits: [
          { type: 'tuition_fee', description: 'Reimbursement of tuition fees', value: 'As per actual' },
          { type: 'maintenance', description: 'Monthly maintenance allowance', value: '₹100-500 per month' },
        ],
        applicationMethod: 'online',
        applicationUrl: 'https://scholarships.gov.in',
        deadline: '2026-03-31',
        status: 'active',
        lastVerified: new Date().toISOString(),
        language: ['en', 'hi'],
        tags: ['scholarship', 'pre-matric', 'central', 'education', 'government'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isDemo: true,
        version: '1.0.0',
      },
      {
        id: uuidv4(),
        name: 'Gujarat State Residential School Scholarship',
        description: 'Scholarship for students admitted to Gujarat State Residential Schools. Covers tuition, boarding, and educational materials for students from rural and tribal backgrounds.',
        shortDescription: 'Gujarat residential school scholarship for rural students',
        category: 'scholarship',
        subcategory: 'state-residential',
        region: { type: 'state', value: 'Gujarat' },
        officialSource: {
          url: 'https://gujarat.gov.in',
          publisher: 'Department of Education, Gujarat',
          sourceType: 'government',
          lastVerified: new Date().toISOString(),
        },
        eligibilityCriteria: [
          {
            id: 'state-resident',
            description: 'Must be a resident of Gujarat',
            priority: 1,
            rules: [
              {
                type: 'AND',
                conditions: [
                  { field: 'location.state', operator: 'eq', value: 'Gujarat', description: 'Must be a Gujarat resident' },
                ],
              },
            ],
          },
          {
            id: 'school-enrollment',
            description: 'Must be enrolled in Class 6-12',
            priority: 2,
            rules: [
              {
                type: 'AND',
                conditions: [
                  { field: 'education.level', operator: 'in', value: ['upper_primary', 'secondary', 'higher_secondary'], description: 'Must be in Class 6-12' },
                ],
              },
            ],
          },
          {
            id: 'education-grade',
            description: 'Must have minimum required grade',
            priority: 3,
            rules: [
              {
                type: 'AND',
                conditions: [
                  { field: 'education.classGrade', operator: 'gte', value: 6, description: 'Must be in Class 6 or higher' },
                ],
              },
            ],
          },
          {
            id: 'area-type',
            description: 'Must be from rural or tribal area',
            priority: 4,
            rules: [
              {
                type: 'OR',
                conditions: [
                  { field: 'location.areaType', operator: 'eq', value: 'rural', description: 'Must be from rural area' },
                  { field: 'location.areaType', operator: 'exists', value: true, description: 'Area type must be specified' },
                ],
              },
            ],
          },
        ],
        requiredDocuments: [
          { type: 'domicile', label: 'Domicile Certificate', mandatory: true, acceptedFormats: ['PDF'], validityPeriod: 'permanent', description: 'Gujarat domicile certificate' },
          { type: 'school_admission', label: 'School Admission Letter', mandatory: true, acceptedFormats: ['PDF'] },
          { type: 'aadhaar', label: 'Aadhaar Card', mandatory: true, acceptedFormats: ['PDF', 'JPG'] },
          { type: 'bank_account', label: 'Bank Account Details', mandatory: true },
        ],
        benefits: [
          { type: 'tuition', description: 'Free education', value: '100% tuition covered' },
          { type: 'boarding', description: 'Free boarding and lodging', value: 'Included' },
          { type: 'materials', description: 'Educational materials', value: 'Textbooks and stationery' },
        ],
        applicationMethod: 'online',
        applicationUrl: 'https://gujarateducation.gov.in',
        deadline: '2026-06-30',
        status: 'active',
        lastVerified: new Date().toISOString(),
        language: ['en', 'gu'],
        tags: ['scholarship', 'gujarat', 'residential', 'state', 'rural'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isDemo: true,
        version: '1.0.0',
      },
      {
        id: uuidv4(),
        name: 'Kisan Credit Card Scheme',
        description: 'Credit facility for farmers providing affordable credit for agricultural needs including cultivation expenses, harvest produce, and investment for agricultural infrastructure.',
        shortDescription: 'Credit card for farmers with low interest rates',
        category: 'welfare_scheme',
        subcategory: 'agriculture-credit',
        region: { type: 'all' },
        officialSource: {
          url: 'https://pmfby.gov.in',
          publisher: 'Ministry of Agriculture & Farmers Welfare',
          sourceType: 'government',
          lastVerified: new Date().toISOString(),
        },
        eligibilityCriteria: [
          {
            id: 'occupation',
            description: 'Must be engaged in agriculture',
            priority: 1,
            rules: [
              {
                type: 'AND',
                conditions: [
                  { field: 'occupation', operator: 'eq', value: 'farmer', description: 'Must be a farmer' },
                ],
              },
            ],
          },
          {
            id: 'land-holding',
            description: 'Must own agricultural land',
            priority: 2,
            rules: [
              {
                type: 'AND',
                conditions: [
                  { field: 'documents.land_record', operator: 'exists', value: true, description: 'Must have land records or ownership proof' },
                ],
              },
            ],
          },
        ],
        requiredDocuments: [
          { type: 'aadhaar', label: 'Aadhaar Card', mandatory: true },
          { type: 'land_record', label: 'Land Records / 7-12 Extract', mandatory: true, acceptedFormats: ['PDF'] },
          { type: 'bank_account', label: 'Bank Account', mandatory: true },
          { type: 'photo', label: 'Passport Photo', mandatory: true },
        ],
        benefits: [
          { type: 'credit_limit', description: 'Credit limit based on land holding', value: 'Up to ₹3 lakhs' },
          { type: 'interest', description: 'Interest rate subsidy', value: '4% effective rate' },
          { type: 'flexibility', description: 'Flexible repayment', value: 'After harvest season' },
        ],
        applicationMethod: 'both',
        applicationUrl: 'https://pmfby.gov.in',
        status: 'active',
        lastVerified: new Date().toISOString(),
        language: ['en', 'hi', 'gu'],
        tags: ['kisan', 'credit', 'farmer', 'agriculture', 'government'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isDemo: true,
        version: '1.0.0',
      },
    ];

    for (const scheme of demoSchemes) {
      await this.addScheme(scheme);
    }
  }
}
