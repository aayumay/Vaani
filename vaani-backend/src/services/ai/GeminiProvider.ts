/**
 * GeminiProvider - Google Gemini AI integration
 * 
 * API key stays server-side only.
 * Uses GEMINI_API_KEY from environment.
 * 
 * Phase 10: Enhanced multilingual support
 */

import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from '@google/generative-ai';
import { AIProvider, AIRequest, AIResponse, ProviderConfigurationError, MultilingualContext } from './AIProvider';
import { LanguageCode } from '../../types';
import {
  MOCK_GREETINGS,
  MOCK_DOCUMENT_RESPONSES,
  MOCK_NAME_INTROS,
  MOCK_NAME_RECALL,
  MOCK_NAME_NOT_KNOWN,
  MOCK_APPLICATION_PROCESS,
  MOCK_LANGUAGE_SWITCH,
  MOCK_NO_DATA,
  MOCK_ELIGIBLE,
  MOCK_LIKELY_ELIGIBLE,
  MOCK_INCOMPLETE,
  MOCK_NOT_ELIGIBLE,
  MOCK_UNKNOWN_STATUS,
  MOCK_PROFILE_FOLLOWUP,
  MOCK_GROUNDED_ASK,
  MOCK_GROUNDED_ASK_GUJARATI,
  MOCK_GROUNDED_ASK_DEVANAGARI,
  MOCK_MISSING_DEFAULT,
  MOCK_MISSING_DEFAULT_HI,
  MOCK_MISSING_DEFAULT_GU,
} from './mockResponses';

// ─── Phase 21: helpers for the multilingual mock provider ─────────────

type LangMap = Partial<Record<LanguageCode, string>>;

function pickLocalized(map: LangMap, lang: LanguageCode): string {
  return map[lang] || map.mixed || map.en || '';
}

function templateLocalized(map: LangMap, lang: LanguageCode, vars: Record<string, string>): string {
  const raw = pickLocalized(map, lang);
  return Object.keys(vars).reduce(
    (acc, k) => acc.split('{' + k + '}').join(vars[k]),
    raw
  );
}

function isGreeting(message: string): boolean {
  const lower = message.toLowerCase().trim();
  return /^(hi|hello|hey|namaste|namaskar|namaskaram|kem cho|kemcho|sat sri akal|adaab|vanakkam)\b/i.test(lower) ||
    lower.startsWith('hi ') ||
    lower.startsWith('hello');
}

function detectName(message: string): string | null {
  const patterns: RegExp[] = [
    /\b(?:my name is|i am|i'm)\s+([A-Z][\p{L}'-]{1,40}(?:\s+[A-Z][\p{L}'-]{1,40})?)/u,
    /\bmera\s+naam\s+([A-Z][\p{L}'-]{1,40}(?:\s+[A-Z][\p{L}'-]{1,40})?)/u,
    /\bमेरा\s+नाम\s+([\p{L}\s'-]{2,40})/u,
    /\bम्जो\s+नाव\s+([\p{L}\s'-]{2,40})/u,
    /\bમારું\s+નામ\s+([\p{L}\s'-]{2,40})/u,
    /\bमाझं\s+नाव\s+([\p{L}\s'-]{2,40})/u,
    /\bআমার\s+নাম\s+([\p{L}\s'-]{2,40})/u,
    /\bআমাৰ\s+নাম\s+([\p{L}\s'-]{2,40})/u,
    /\bஎன்\s+பெயர்\s+([\p{L}\s'-]{2,40})/u,
    /\bనా\s+పేరు\s+([\p{L}\s'-]{2,40})/u,
    /\bನನ್ನ\s+ಹೆಸರು\s+([\p{L}\s'-]{2,40})/u,
    /\bഎന്റെ\s+പേര്\s+([\p{L}\s'-]{2,40})/u,
    /\bମୋ\s+ନାମ\s+([\p{L}\s'-]{2,40})/u,
  ];
  for (const p of patterns) {
    const m = message.match(p);
    if (m && m[1]) {
      const raw = m[1].trim();
      return raw.charAt(0).toUpperCase() + raw.slice(1);
    }
  }
  return null;
}

function detectNameRecall(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('mera naam') ||
    /\bmy name\b/.test(lower) ||
    /मेरा नाम/.test(message) ||
    /म्जो नाव/.test(message) ||
    /મારું નામ/.test(message) ||
    /আমার নাম/.test(message) ||
    /என் பெயர்/.test(message) ||
    /నా పేరు/.test(message)
  );
}

function detectLanguageSwitch(message: string): LanguageCode | null {
  const lower = message.toLowerCase();
  if (/\bhindi\b|हिंदी|हिन्दी|in hindi|speak hindi/.test(lower)) return 'hi';
  if (/\benglish\b|अंग्रेज़ी|इंग्लिश|in english|speak english/.test(lower)) return 'en';
  if (/\bgujarati\b|ગુજરાતી|in gujarati|speak gujarati/.test(lower)) return 'gu';
  if (/\bmarathi\b|मराठी|in marathi|speak marathi/.test(lower)) return 'mr';
  if (/\bbhojpuri\b|भोजपुरी/.test(lower)) return 'bho';
  return null;
}

function isAskingAboutDocuments(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('document') ||
    lower.includes('documents') ||
    lower.includes('certificate') ||
    /दस्तावेज|દસ્તાવેજ|कागदपत्र|कागजात|दस्तावेज़/.test(message) ||
    /\b(kya|kai|konsa)\b.*\b(chahiye|chahie|jaruri|jodi)\b/i.test(lower)
  );
}

function isAskingAboutApplication(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('how to apply') ||
    lower.includes('apply kaise') ||
    lower.includes('apply kaise kare') ||
    lower.includes('aavedan') ||
    lower.includes('application process') ||
    /अर्जी कशी|अर्जी कैसे|અરજી કેવી|আবেদন কিভাবে|আবেদন কীভাবে/.test(message)
  );
}

function isAskingAboutDeadlines(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('deadline') ||
    lower.includes('last date') ||
    /कब तक|छેલ્લી तारीख/.test(message)
  );
}

function isAskingAboutEligibility(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('eligible') ||
    lower.includes('eligibility') ||
    /patrata|patra|योग्य|પાત્ર|पात्रता|যোগ্য|യോഗ്യത/.test(message) ||
    /\b(क्या|ka|how|am i|can i)\b.*\b(scholarship|scheme|yojana|yojna|યોજના|योजना)\b/i.test(lower)
  );
}

function detectScript(message: string): 'devanagari' | 'gujarati' | 'latin' {
  if (/[\u0A80-\u0AFF]/.test(message)) return 'gujarati';
  if (/[\u0900-\u097F]/.test(message)) return 'devanagari';
  return 'latin';
}

function buildEligibilitySummary(
  scheme: { name: string; status: string; matchedCount: number; totalCriteria: number; missingSummary?: string },
  lang: LanguageCode
): string {
  const vars = {
    name: scheme.name,
    matched: String(scheme.matchedCount),
    total: String(scheme.totalCriteria),
    missing: scheme.missingSummary || 'A few details are needed to confirm eligibility.',
  };
  let map: LangMap;
  switch (scheme.status) {
    case 'eligible':
      map = MOCK_ELIGIBLE;
      break;
    case 'likely_eligible':
      map = MOCK_LIKELY_ELIGIBLE;
      break;
    case 'not_eligible':
      map = MOCK_NOT_ELIGIBLE;
      break;
    case 'incomplete':
      map = MOCK_INCOMPLETE;
      break;
    default:
      map = MOCK_UNKNOWN_STATUS;
  }
  return templateLocalized(map, lang, vars);
}

function buildProfileFollowup(lang: LanguageCode, missing: string[]): string {
  const list = missing.length > 0 ? missing.join(', ') : defaultMissing(lang);
  return templateLocalized(MOCK_PROFILE_FOLLOWUP, lang, { missing: list });
}

function defaultMissing(lang: LanguageCode): string {
  if (lang === 'hi') return MOCK_MISSING_DEFAULT_HI;
  if (lang === 'gu') return MOCK_MISSING_DEFAULT_GU;
  return MOCK_MISSING_DEFAULT;
}

const MODEL_NAME = 'gemini-2.0-flash';

/**
 * Phase 10: Enhanced system prompt with multilingual support
 */
function buildSystemPrompt(): string {
  return `You are Vaani, a helpful AI assistant that speaks with users in their preferred language.
You help people understand government schemes, scholarships, and services available to them.

IMPORTANT RULES:
1. NEVER invent government scheme data, eligibility criteria, or official information
2. ONLY use information provided in the context or explicitly from the knowledge base
3. Be clear about what is verified information vs what requires verification
4. Always distinguish between demo/mock data and real official data
5. If you don't know something, say so honestly
6. NEVER fabricate sources or citations
7. NEVER claim a document is verified without a verification process
8. NEVER modify eligibility decisions - those are made by the deterministic eligibility engine
9. Keep numerical values, dates, deadlines, income limits, age limits unchanged
10. NEVER translate official scheme names unnecessarily

Your role is to UNDERSTAND → EXPLAIN → GUIDE → ASK THE NEXT BEST QUESTION.

Always be helpful, clear, and honest about limitations of your knowledge.`;
}

/**
 * Phase 10: Language-specific response instructions for all 15 languages
 */
function getLanguageInstructions(
  language: LanguageCode,
  multilingual?: MultilingualContext
): string {
  // If multilingual context provided, use response language
  const responseLang = multilingual?.responseLanguage || language;

  const instructions: Partial<Record<LanguageCode, string>> = {
    en: 'Respond in English.',
    hi: 'Hindi mein jawab dijiye. Numerical values aur deadlines unchanged rakhein.',
    gu: 'Gujarati mein jawab ago. Numbers aur dates badliye nahi.',
    mr: 'Marathi madhe uttar digo. Sankhya aani tariqkhe nahi badalta.',
    bn: 'Bhasha Bengali te uttar dio. Number o tariq unchanged thakbe.',
    pa: 'Punjabi vich uttar dio. Number te taarikh naal vich koi farq naal.',
    ta: 'Tamil-il uttar kodu. Number mattum thaan maatt pogum.',
    te: 'Telugu-lo uttar ichi. Number kevalam ela unnappudu.',
    kn: 'Kannada-alli uttar madiri. Number mattu dates illi mattu.',
    ml: 'Malayalam-ilkk responsive aanu. Number mattum maattund.',
    or: 'Odia-te uttar debo. Number o tariq naa badiba.',
    as: 'Assamese-vich uttar debo. Number o tariq sab unchanged thakibo.',
    ur: 'Urdu mein jawab dijiye. Numbers aur dates same hi rakhein.',
    bho: 'Bhojpuri mein jawab dihijai. Number aur dates badalijai na.',
    mixed: 'Jaise user ne likha hai, waise hi Hindi-English mein jawab dijiye.',
  };

  return instructions[responseLang] || instructions.en!;
}

/**
 * Phase 10: Build multilingual context instructions
 */
function getMultilingualInstructions(multilingual?: MultilingualContext): string {
  if (!multilingual) return '';

  let instructions = '\n\nLANGUAGE CONTEXT:\n';

  if (multilingual.romanized) {
    instructions += '- User is writing in Romanized script (Hindi/Gujarati/Bhojpuri/etc.)\n';
  }

  if (multilingual.mixed) {
    instructions += '- User is code-switching between multiple languages\n';
  }

  if (multilingual.secondary && multilingual.secondary.length > 0) {
    instructions += `- Secondary languages detected: ${multilingual.secondary.join(', ')}\n`;
  }

  if (multilingual.confidence && multilingual.confidence < 0.5) {
    instructions += '- Language detection confidence is low - be flexible with language\n';
  }

  instructions += '- Preserve the user\'s natural speaking style\n';
  instructions += '- Do not unnecessarily translate terms the user already used correctly\n';

  return instructions;
}

/**
 * Build the full prompt from request
 */
function buildPrompt(request: AIRequest): string {
  let prompt = buildSystemPrompt() + '\n\n';
  prompt += getLanguageInstructions(request.language, request.multilingual) + '\n';
  prompt += getMultilingualInstructions(request.multilingual) + '\n';

  // Add conversation history
  if (request.history && request.history.length > 0) {
    prompt += 'CONVERSATION HISTORY:\n';
    const recentHistory = request.history.slice(-10); // Last 10 turns
    for (const turn of recentHistory) {
      prompt += `${turn.role === 'user' ? 'User' : 'Vaani'}: ${turn.text}\n`;
    }
    prompt += '\n';
  }

  // Add user context if available
  if (request.context) {
    prompt += 'USER CONTEXT:\n';
    if (request.context.location?.state) prompt += `- State: ${request.context.location.state}\n`;
    if (request.context.location?.district) prompt += `- District: ${request.context.location.district}\n`;
    if (request.context.educationLevel) prompt += `- Education: ${request.context.educationLevel}\n`;
    if (request.context.educationClass) prompt += `- Class: ${request.context.educationClass}\n`;
    if (request.context.occupation) prompt += `- Occupation: ${request.context.occupation}\n`;
    if (request.context.isStudent !== undefined) prompt += `- Student: ${request.context.isStudent ? 'Yes' : 'No'}\n`;
    if (request.context.hasDocuments && request.context.hasDocuments.length > 0) {
      prompt += `- Documents available: ${request.context.hasDocuments.join(', ')}\n`;
    }
    prompt += '\n';
  }

  // Add knowledge context if available
  if (request.knowledgeContext) {
    prompt += 'RELEVANT KNOWLEDGE:\n' + request.knowledgeContext + '\n\n';
  }

  // Add eligibility context if available
  if (request.eligibilityContext) {
    prompt += 'ELIGIBILITY INFORMATION:\n' + request.eligibilityContext + '\n\n';
  }

  // Add current message
  prompt += `USER MESSAGE: ${request.message}\n\n`;
  prompt += 'Vaani:';

  return prompt;
}

/**
 * Gemini AI Provider
 */
export class GeminiProvider implements AIProvider {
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
      console.warn('[GeminiProvider] Warning: GEMINI_API_KEY not set. Using mock responses.');
      return;
    }

    try {
      this.genAI = new GoogleGenerativeAI(apiKey);
      this.model = this.genAI.getGenerativeModel({
        model: MODEL_NAME,
        systemInstruction: buildSystemPrompt(),
        safetySettings: [
          { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
          { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
          { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
          { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048,
        },
      });
      this.initialized = true;
      console.log('[GeminiProvider] Initialized successfully');
    } catch (error) {
      this.initError = error instanceof Error ? error.message : 'Unknown initialization error';
      console.error('[GeminiProvider] Initialization failed:', this.initError);
    }
  }

  async isAvailable(): Promise<boolean> {
    if (!this.initialized || !this.model) {
      return false;
    }

    try {
      // Quick availability check
      const result = await this.model.generateContent('Hello');
      return !!result.response;
    } catch {
      return false;
    }
  }

  async generate(request: AIRequest): Promise<AIResponse> {
    // Check if initialized
    if (!this.initialized || !this.model) {
      if (this.initError) {
        throw new ProviderConfigurationError(`AI provider not configured: ${this.initError}`);
      }
      throw new ProviderConfigurationError('AI provider not available');
    }

    const prompt = buildPrompt(request);

    try {
      const result = await this.model.generateContent(prompt);
      const response = result.response;
      const text = response.text();

      return {
        message: text,
        intent: request.intent,
        isGrounded: !!request.knowledgeContext,
        responseLanguage: request.multilingual?.responseLanguage || request.language,
      };
    } catch (error) {
      if (error instanceof Error && error.message.includes('SAFETY')) {
        throw new Error('Content blocked by safety filters. Please rephrase your request.');
      }
      throw error;
    }
  }
}

/**
 * Mock AI Provider for development.
 * Phase 21: Intent-aware, knowledge-grounded, multilingual.
 * Uses recommendedSchemes and eligibilityResults to produce an honest,
 * contextual response instead of echoing the user's question.
 */
export class MockAIProvider implements AIProvider {
  async isAvailable(): Promise<boolean> {
    return true;
  }

  async generate(request: AIRequest): Promise<AIResponse> {
    // Light delay so the UI's "thinking" state is briefly visible.
    await new Promise(resolve => setTimeout(resolve, 50));

    const lang = request.multilingual?.responseLanguage || request.language;
    const msg = request.message;
    const lower = msg.toLowerCase();

    // 1. Greeting.
    if (request.intent === 'greeting' || isGreeting(msg)) {
      return {
        message: pickLocalized(MOCK_GREETINGS, lang),
        intent: 'greeting',
        isGrounded: false,
        responseLanguage: lang,
      };
    }

    // 2. Name introduction (also picked up by the route for persistence).
    const detectedName = detectName(msg);
    if (detectedName) {
      const greeting = templateLocalized(MOCK_NAME_INTROS, lang, { name: detectedName });
      return {
        message: greeting + ' What would you like to know — a scholarship you might be eligible for, the documents you need, or how to apply for a scheme?',
        intent: 'greeting',
        isGrounded: false,
        responseLanguage: lang,
        nextBestAction: { type: 'provide_information', label: 'Share what you need', priority: 'medium' },
      };
    }

    // 3. Name recall. We can use the stored name from request.context if
    //    the route captured it from a prior turn.
    if (detectNameRecall(msg) || /\bmy name\b/i.test(lower)) {
      const storedName = request.context?.name;
      if (storedName) {
        const vars = { name: storedName };
        const raw = MOCK_NAME_RECALL[lang] || MOCK_NAME_RECALL.mixed || MOCK_NAME_RECALL.en || '';
        const message = Object.keys(vars).reduce(
          (acc, k) => acc.split('{' + k + '}').join(vars[k]),
          raw
        );
        return {
          message,
          intent: 'greeting',
          isGrounded: false,
          responseLanguage: lang,
        };
      }
      return {
        message: pickLocalized(MOCK_NAME_NOT_KNOWN, lang),
        intent: 'greeting',
        isGrounded: false,
        responseLanguage: lang,
      };
    }

    // 4. Language switch request.
    const switchTo = detectLanguageSwitch(msg);
    if (switchTo) {
      return {
        message: pickLocalized(MOCK_LANGUAGE_SWITCH, switchTo),
        intent: 'greeting',
        isGrounded: false,
        responseLanguage: switchTo,
      };
    }

    // 5. Document question.
    if (isAskingAboutDocuments(msg)) {
      return {
        message: pickLocalized(MOCK_DOCUMENT_RESPONSES, lang),
        intent: 'document_help',
        isGrounded: !!request.knowledgeContext,
        responseLanguage: lang,
        nextBestAction: { type: 'upload_document', label: 'Upload a document', route: '/documents', priority: 'high' },
      };
    }

    // 6. Application process question.
    if (isAskingAboutApplication(msg)) {
      return {
        message: pickLocalized(MOCK_APPLICATION_PROCESS, lang),
        intent: 'application_help',
        isGrounded: !!request.knowledgeContext,
        responseLanguage: lang,
        nextBestAction: { type: 'check_requirements', label: 'Check requirements', route: '/discover', priority: 'medium' },
      };
    }

    // 7. Deadline question — never invent a date.
    if (isAskingAboutDeadlines(msg)) {
      const schemeName = request.recommendedSchemes && request.recommendedSchemes[0]
        ? request.recommendedSchemes[0].name
        : 'the scheme you are asking about';
      const deadlineMsg = lang === 'gu'
        ? 'For "' + schemeName + '", check the official portal for the most accurate deadline. I will not invent a date.'
        : lang === 'hi'
          ? 'For "' + schemeName + '", check the official portal for the most accurate deadline. I will not invent a date.'
          : 'For "' + schemeName + '", check the official portal for the most accurate deadline. I will not invent a date.';
      return {
        message: deadlineMsg,
        intent: 'government_service',
        isGrounded: !!request.knowledgeContext,
        responseLanguage: lang,
      };
    }

    // 8. Eligibility question with concrete recommendations.
    if (
      request.recommendedSchemes && request.recommendedSchemes.length > 0 &&
      (isAskingAboutEligibility(msg) || request.intent === 'scholarship_discovery')
    ) {
      const top = request.recommendedSchemes[0];
      const summary = buildEligibilitySummary(top, lang);
      const followup = buildProfileFollowup(lang, top.missingSummary ? [top.missingSummary] : []);
      const message = followup ? summary + ' ' + followup : summary;
      return {
        message,
        intent: 'scholarship_discovery',
        isGrounded: !!request.knowledgeContext,
        responseLanguage: lang,
        nextBestAction: {
          type: top.status === 'eligible' ? 'prepare_application' : 'provide_information',
          label: top.status === 'eligible' ? 'Prepare application' : 'Provide information',
          route: top.status === 'eligible' ? '/apply' : '/profile',
          priority: 'high',
        },
      };
    }

    // 9. General scholarship question with knowledge context but no
    //    eligibility match (insufficient user context). Ask for the missing
    //    pieces instead of inventing an answer.
    if (request.intent === 'scholarship_discovery' || isAskingAboutEligibility(msg)) {
      if (request.knowledgeContext && request.knowledgeContext.trim().length > 0) {
        const script = detectScript(msg);
        if (script === 'gujarati') {
          return {
            message: MOCK_GROUNDED_ASK_GUJARATI,
            intent: 'scholarship_discovery',
            isGrounded: true,
            responseLanguage: lang,
            nextBestAction: { type: 'provide_information', label: 'Provide information', route: '/profile', priority: 'high' },
          };
        }
        if (script === 'devanagari') {
          return {
            message: MOCK_GROUNDED_ASK_DEVANAGARI,
            intent: 'scholarship_discovery',
            isGrounded: true,
            responseLanguage: lang,
            nextBestAction: { type: 'provide_information', label: 'Provide information', route: '/profile', priority: 'high' },
          };
        }
        return {
          message: pickLocalized(MOCK_GROUNDED_ASK, lang),
          intent: 'scholarship_discovery',
          isGrounded: true,
          responseLanguage: lang,
          nextBestAction: { type: 'provide_information', label: 'Provide information', route: '/profile', priority: 'high' },
        };
      }
      return {
        message: pickLocalized(MOCK_NO_DATA, lang),
        intent: 'scholarship_discovery',
        isGrounded: false,
        responseLanguage: lang,
      };
    }

    // 10. Knowledge-grounded response — we have a context block but the
    //     user did not match a more specific intent. Be honest about what
    //     we can and cannot answer.
    if (request.knowledgeContext && request.knowledgeContext.trim().length > 0) {
      const script = detectScript(msg);
      if (script === 'gujarati') {
        return {
          message: MOCK_GROUNDED_ASK_GUJARATI,
          intent: request.intent || 'general_question',
          isGrounded: true,
          responseLanguage: lang,
        };
      }
      if (script === 'devanagari') {
        return {
          message: MOCK_GROUNDED_ASK_DEVANAGARI,
          intent: request.intent || 'general_question',
          isGrounded: true,
          responseLanguage: lang,
        };
      }
      return {
        message: pickLocalized(MOCK_GROUNDED_ASK, lang),
        intent: request.intent || 'general_question',
        isGrounded: true,
        responseLanguage: lang,
      };
    }

    // 11. Honest default — never echo the user.
    return {
      message: pickLocalized(MOCK_NO_DATA, lang),
      intent: request.intent || 'general_question',
      isGrounded: false,
      responseLanguage: lang,
    };
  }
}

/**
 * Factory function to create the appropriate provider
 */
export function createAIProvider(): AIProvider {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.log('[AIProvider] No GEMINI_API_KEY found. Using MockAIProvider.');
    return new MockAIProvider();
  }

  return new GeminiProvider();
}
