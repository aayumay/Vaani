/**
 * GeminiProvider - Google Gemini AI integration
 * 
 * API key stays server-side only.
 * Uses GEMINI_API_KEY from environment.
 */

import { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } from '@google/generative-ai';
import { AIProvider, AIRequest, AIResponse, ProviderConfigurationError } from './AIProvider';
import config from '../../config';
import { LanguageCode } from '../../types';

const MODEL_NAME = 'gemini-2.0-flash';

/**
 * Multilingual system prompt for Vaani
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

Your role is to UNDERSTAND → EXPLAIN → GUIDE → ASK THE NEXT BEST QUESTION.

Always be helpful, clear, and honest about limitations of your knowledge.`;
}

/**
 * Language-specific instructions
 */
function getLanguageInstructions(language: LanguageCode): string {
  const instructions: Record<LanguageCode, string> = {
    en: 'Respond in English.',
    hi: 'Hindi mein jawab dijiye.',
    gu: 'Gujarati mein jawab ago.',
    mixed: 'Respond in a mix of Hindi and English as the user wrote.',
  };
  return instructions[language] || instructions.en;
}

/**
 * Build the full prompt from request
 */
function buildPrompt(request: AIRequest): string {
  let prompt = buildSystemPrompt() + '\n\n';
  prompt += getLanguageInstructions(request.language) + '\n\n';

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
    if (request.context.location) prompt += `- Location: ${request.context.location}\n`;
    if (request.context.educationLevel) prompt += `- Education: ${request.context.educationLevel}\n`;
    if (request.context.educationClass) prompt += `- Class: ${request.context.educationClass}\n`;
    if (request.context.occupation) prompt += `- Occupation: ${request.context.occupation}\n`;
    if (request.context.hasDocuments) {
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
 * Mock AI Provider for development
 */
export class MockAIProvider implements AIProvider {
  async isAvailable(): Promise<boolean> {
    return true;
  }

  async generate(request: AIRequest): Promise<AIResponse> {
    // Simulate processing delay
    await new Promise(resolve => setTimeout(resolve, 500));

    const greetings: Record<LanguageCode, string> = {
      en: 'Hello! I am Vaani. How can I help you today?',
      hi: 'Namaste! Main Vaani hoon. Aaj main aapki kaise madad kar sakta hoon?',
      gu: 'Kem cho? Hu Vaani chu. Aaj tamne kai madad karvani chhe?',
      mixed: 'Hello! I am Vaani. How can I help you?',
    };

    // Simple mock response
    if (request.intent === 'greeting') {
      return {
        message: greetings[request.language] || greetings.en,
        intent: 'greeting',
        isGrounded: false,
      };
    }

    // Check for document-related queries
    if (request.message.toLowerCase().includes('document') || 
        request.message.toLowerCase().includes('certificate')) {
      return {
        message: 'I can help you with document-related queries. Common documents needed for government schemes include Aadhaar, Income Certificate, Caste Certificate, and Domicile Certificate. Would you like to know more about a specific document?',
        intent: 'document_help',
        isGrounded: false,
      };
    }

    // Default response
    return {
      message: `I understand you're asking about "${request.message.substring(0, 50)}...". Let me help you find the right information.`,
      intent: request.intent,
      isGrounded: false,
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
