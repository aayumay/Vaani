/**
 * mockConversationApi — Phase 2 upgrade.
 *
 * Now accepts context + history for more realistic mock responses.
 * Multi-turn awareness: detects follow-up questions.
 * Source attribution included in mock responses where appropriate.
 *
 * DEMO DATA NOTICE:
 *   All schemes and programs in mock responses are labelled "Demo" and are
 *   FICTIONAL. They do not represent real government policy.
 */

import type { AIRequest, AIResponse, LanguageCode, SourceCard } from '../../types';

const MOCK_DELAY_MS = 900;

// ─── Demo source cards (clearly labelled) ────────────────────────────────────

const DEMO_SCHOLARSHIP_SOURCE: SourceCard = {
  title: 'Demo Student Scholarship Program',
  publisher: 'Demo Education Department (FICTIONAL)',
  url: undefined, // No fake URLs
  lastUpdated: '2024-01-01',
  trustLevel: 'demo',
  isDemo: true,
};

const DEMO_WELFARE_SOURCE: SourceCard = {
  title: 'Demo Public Service Information',
  publisher: 'Demo Social Welfare Dept (FICTIONAL)',
  url: undefined,
  lastUpdated: '2024-01-01',
  trustLevel: 'demo',
  isDemo: true,
};

// ─── Response templates ───────────────────────────────────────────────────────

type LangMap = Partial<Record<LanguageCode, string>>;
type MockResponses = Record<string, { text: LangMap; sources: SourceCard[]; isGrounded: boolean }>;

const responses: MockResponses = {
  scholarship: {
    text: {
      en: "Based on your profile as a student in Gujarat, I found a demo scholarship that may match your criteria.\n\nThe 'Demo Student Scholarship' covers students in Class 9-12 with household income below ₹2.5 lakh. Since this is demo data, please verify actual schemes on the official portal.\n\nWould you like to know the required documents?",
      hi: "Aapke Gujarat mein student profile ke anusar, ek demo scholarship mil sakti hai.\n\n'Demo Student Scholarship' Class 9-12 ke chhatron ke liye hai jiska parivaar ki aay ₹2.5 lakh se kam ho. Yeh demo data hai — asli schemes official portal par check karein.\n\nKya zaruri documents jaanna chahte hain?",
      gu: "Tamara Gujarat na student profile mukabale, ek demo scholarship match thaay che.\n\n'Demo Student Scholarship' Class 9-12 na vidyaarthio mate che jemana family nu income ₹2.5 lakh thi ochhoo hoy. Aa demo data che — asali schemes official portal par verify karo.\n\nJaruri documents jaanva che?",
      mixed: "Aapke student profile ke basis par, ek demo scholarship match karti hai.\n\n'Demo Student Scholarship' — Class 9-12, income ₹2.5 lakh se kam. This is demo data — official portal pe verify karo.\n\nDocuments ke baare mein jaanna chahte ho?",
    },
    sources: [DEMO_SCHOLARSHIP_SOURCE],
    isGrounded: true,
  },
  form: {
    text: {
      en: "I can guide you through the application process step by step.\n\nTypically for scholarship applications you'll need: the scheme portal, your Aadhaar, income certificate, latest marksheet, and a bank account.\n\nNote: I'm using demo process information — actual steps may vary by scheme.",
      hi: "Main aapko step-by-step application process guide kar sakta hoon.\n\nSaamaanya taur par aapko chahiye hoga: scheme portal, Aadhaar, income certificate, nayi marksheet, aur bank account.\n\nNote: Yeh demo process hai — asli steps scheme ke anusaar alag ho sakti hain.",
      gu: "Hu tamane step-by-step application process guide kari shakhu.\n\nSaaamaanya rite tamane joie padse: scheme portal, Aadhaar, income certificate, naavi marksheet, ane bank account.\n\nNote: Aa demo process mahiti che — asali steps scheme pramane alag hoi shake.",
      mixed: "Main aapko application process guide karungi step by step.\n\nAadhaar, income certificate, marksheet, bank account — sab chahiye hoga. Yeh demo info hai — actual steps verify karo.",
    },
    sources: [DEMO_WELFARE_SOURCE],
    isGrounded: true,
  },
  document: {
    text: {
      en: "Looking at your profile, you have Aadhaar, Income Certificate, and School Certificate marked as present. Your Caste Certificate and Domicile Certificate are missing — these are commonly required for scholarship applications.\n\nThis is demo document status — not your actual records.",
      hi: "Aapki profile mein Aadhaar, Income Certificate, aur School Certificate present hain. Caste Certificate aur Domicile Certificate missing hain — yeh scholarships ke liye zaruri hote hain.\n\nYeh demo document status hai — actual records nahi.",
      gu: "Tamari profile mein Aadhaar, Income Certificate, ane School Certificate present che. Caste Certificate ane Domicile Certificate missing che — aa scholarship mate saaamaanya rite jaruri hoy che.\n\nAa demo document status che — actual records nahi.",
      mixed: "Profile mein Aadhaar, Income Certificate, School Certificate present hain. Caste Certificate aur Domicile Certificate missing hain — scholarship ke liye important hain. Yeh demo data hai.",
    },
    sources: [],
    isGrounded: false,
  },
  followup_grade: {
    text: {
      en: "Class 10 in Gujarat — that's a key stage for scholarship eligibility. Based on your demo profile, you may be eligible for Class 9-10 scholarships. Would you like to see the full demo criteria?",
      hi: "Class 10 Gujarat mein — scholarship eligibility ke liye important stage hai. Aapki demo profile ke basis par, Class 9-10 scholarships ke liye eligible ho sakte hain. Puri demo criteria dekhna chahoge?",
      gu: "Gujarat maa Class 10 — scholarship eligibility mate important stage. Tamari demo profile mukabale, Class 9-10 scholarships mate eligible hoi shakcho. Puri demo criteria joava che?",
      mixed: "Class 10 in Gujarat — eligibility ke liye important. Demo profile ke basis par Class 9-10 scholarships possible hain. Full criteria dekhna chahoge?",
    },
    sources: [DEMO_SCHOLARSHIP_SOURCE],
    isGrounded: true,
  },
  default: {
    text: {
      en: "Hello! I'm Vaani. I can help you explore scholarships, government schemes, understand required documents, and guide you through application processes. What would you like to know?",
      hi: "Namaste! Main Vaani hoon. Main aapko scholarships explore karne, government schemes samajhne, documents ke baare mein guide karne mein help kar sakta hoon. Kya jaanna chahte hain?",
      gu: "Namaste! Hu Vaani chhu. Hu tamane scholarships explore karva, government schemes samajhva, documents baabat guide karva madad kari shakhu. Shu janvu che?",
      mixed: "Hello! Main Vaani hoon. Scholarships, government schemes, documents — sab mein help kar sakti hoon. Kya jaanna chahte ho?",
    },
    sources: [],
    isGrounded: false,
  },
  // Out-of-scope queries (travel directions, casual chat, etc). Returns an
  // honest "I can't help with that" instead of fabricating a scholarship reply.
  out_of_scope: {
    text: {
      en: "I'm Vaani, your assistant for Indian government welfare schemes, scholarships, and documents. That doesn't sound like something I can help with — but I can guide you through scholarships, scheme eligibility, or required documents. What would you like to know?",
      hi: "Main Vaani hoon, aapki sarkari yojanaon, scholarships, aur documents mein madad ke liye. Yeh sawaal mere kaam ka nahi hai — lekin main scholarships, yojana eligibility, ya documents ke baare mein guide kar sakti hoon. Kya jaanna chahenge?",
      gu: "Hu Vaani chhu, Bharatiya sarkari yojana, scholarships ane documents ma tamari madad mate. Aa sawaal maa help karwi maate naathi — pan scholarships, yojana eligibility, ke documents vishe hu guide karu shakhu chhu. Shu janvu che?",
      mixed: "Main Vaani hoon, government schemes, scholarships aur documents ke liye. Yeh mere scope mein nahi hai — lekin scholarships, yojana, ya documents ke baare mein main help kar sakti hoon. Kya jaanna chahenge?",
    },
    sources: [],
    isGrounded: false,
  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function detectTopic(message: string, history?: AIRequest['history']): string {
  const lower = message.toLowerCase();

  // Detect follow-up about grade/class — only meaningful with scholarship history
  if (history && history.length > 0) {
    const lastVaaniMsg = [...history].reverse().find((h) => h.role === 'vaani');
    const wasAboutScholarship = lastVaaniMsg?.text.toLowerCase().includes('scholarship') ||
      lastVaaniMsg?.text.toLowerCase().includes('class');
    const isGradeReply = /\b(class|grade|std|dhoran|9|10|11|12|8)\b/.test(lower);
    if (wasAboutScholarship && isGradeReply) return 'followup_grade';
  }

  if (/scholarship|chatravritti|joiye|hai\?|che\?|bursary/.test(lower)) return 'scholarship';
  if (/form|fill|apply|bharna|bharvu|avedan/.test(lower)) return 'form';
  if (/document|certificate|proof|aadhaar|dastavej/.test(lower)) return 'document';

  // Out-of-scope: travel/directions/casual queries. Recognised in Hindi,
  // Gujarati, and English. We don't fabricate — return a polite "I can't
  // help with that" reply that redirects back to schemes/documents.
  const outOfScope =
    /\b(bank|station|hospital|hotel|restaurant|cafe|shop|bus|train|flight|taxi|airport|road|map|direction|navigate|way|path)\b/.test(lower) ||
    /\b(jaana|jana|jaa|jay|jau|javu|java|gesh|ges|jau chu|javu chu|going|go to|how to get|where is)\b/.test(lower) ||
    /\b(khana|khana|food|water|drink|sleep|weather|time|date)\b/.test(lower);
  if (outOfScope) return 'out_of_scope';

  return 'default';
}

function detectLanguage(message: string): LanguageCode {
  const guWords = ['che', 'chhe', 'mara', 'tamara', 'karo', 'kari', 'shakhu', 'joie', 'mate', 'hu', 'tamne'];
  const hiWords = ['hai', 'hain', 'mere', 'liye', 'chahiye', 'karna', 'main', 'aap', 'mujhe'];
  const lower = message.toLowerCase();
  const guScore = guWords.filter((w) => lower.includes(w)).length;
  const hiScore = hiWords.filter((w) => lower.includes(w)).length;
  if (guScore > 0 && hiScore > 0) return 'mixed';
  if (guScore > hiScore) return 'gu';
  if (hiScore > guScore) return 'hi';
  return 'en';
}

// ─── Main export ──────────────────────────────────────────────────────────────

export async function postMockConversation(req: AIRequest): Promise<AIResponse> {
  await new Promise((r) => setTimeout(r, MOCK_DELAY_MS));

  const topic = detectTopic(req.message, req.history);
  const lang: LanguageCode = req.language !== 'en' ? req.language : detectLanguage(req.message);

  const entry = responses[topic] ?? responses['default']!;
  const message = entry.text[lang] ?? entry.text['en'] ?? '';

  // Phase 3: Include mock eligibility results for scholarship queries
  const eligibilityResults = topic === 'scholarship' ? getMockEligibilityResults() : undefined;
  const recommendedSchemes = eligibilityResults ? getMockRecommendedSchemes(eligibilityResults) : undefined;

  return {
    message,
    language: lang,
    intent: topic === 'default' ? 'general_question' : topic === 'out_of_scope' ? 'out_of_scope' : topic,
    conversationId: req.conversationId,
    sources: entry.sources,
    actions: [],
    isGrounded: entry.isGrounded,
    // Phase 3: Eligibility data
    eligibilityResults,
    recommendedSchemes,
  };
}

// ─── Phase 3: Mock eligibility data ─────────────────────────────────────────────────

export function getMockEligibilityResults() {
  return [
    {
      schemeId: 'mock-scheme-1',
      schemeName: 'National Scholarship Portal - Pre-Matric',
      status: 'likely_eligible' as const,
      score: 0.75,
      matchedCriteria: [
        { field: 'education.level', passed: true, actualValue: 'secondary', description: 'Must be in primary to secondary education' },
        { field: 'occupation', passed: true, actualValue: 'student', description: 'Must be currently enrolled as a student' },
      ],
      failedCriteria: [],
      missingInformation: [
        { field: 'family.income', description: 'Annual household income', priority: 'high' as const },
      ],
      missingDocuments: [
        { document: { type: 'income_cert', label: 'Income Certificate', mandatory: true }, userHas: false, verified: false, status: 'missing' as const },
        { document: { type: 'school_id', label: 'School ID / Bonafide Certificate', mandatory: true }, userHas: true, verified: false, status: 'unverified' as const },
      ],
      sourceTrust: 'official' as const,
      freshnessStatus: 'verified' as const,
      evaluatedAt: new Date().toISOString(),
    },
    {
      schemeId: 'mock-scheme-2',
      schemeName: 'Gujarat State Residential School Scholarship',
      status: 'eligible' as const,
      score: 0.92,
      matchedCriteria: [
        { field: 'location.state', passed: true, actualValue: 'Gujarat', description: 'Must be a Gujarat resident' },
        { field: 'education.level', passed: true, actualValue: 'secondary', description: 'Must be in Class 6-12' },
        { field: 'education.classGrade', passed: true, actualValue: 10, description: 'Must be in Class 6 or higher' },
      ],
      failedCriteria: [],
      missingInformation: [],
      missingDocuments: [
        { document: { type: 'domicile', label: 'Domicile Certificate', mandatory: true }, userHas: false, verified: false, status: 'missing' as const },
      ],
      sourceTrust: 'official' as const,
      freshnessStatus: 'verified' as const,
      evaluatedAt: new Date().toISOString(),
    },
  ];
}

export function getMockRecommendedSchemes(eligibilityResults: ReturnType<typeof getMockEligibilityResults>) {
  return eligibilityResults.map((result) => ({
    id: result.schemeId,
    name: result.schemeName,
    status: result.status,
    matchedCount: result.matchedCriteria.length,
    totalCriteria: result.matchedCriteria.length + result.failedCriteria.length,
    missingSummary: result.missingInformation.length > 0
      ? result.missingInformation.map(m => m.description).join(', ')
      : result.missingDocuments.filter(d => !d.userHas).map(d => d.document.label).join(', ') || 'All requirements met',
    primaryAction: {
      type: result.missingInformation.length > 0 ? 'provide_information' as const
        : result.missingDocuments.some(d => d.status === 'missing') ? 'upload_document' as const
        : 'prepare_application' as const,
      label: result.missingInformation.length > 0 ? 'Provide Information'
        : result.missingDocuments.some(d => d.status === 'missing') ? 'Upload Documents'
        : 'Prepare Application',
      priority: 'high' as const,
    },
  }));
}
