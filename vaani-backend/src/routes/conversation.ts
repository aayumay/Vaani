import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import config from '../config';
import { KnowledgeService } from '../services/knowledge/KnowledgeService';
import { SchemeMatcher } from '../services/eligibility/SchemeMatcher';
import { AIProvider, AIResponse } from '../services/ai/AIProvider';
import { checkPromptInjection } from '../services/ai/PromptInjectionGuard';
import { validateAIResponse, buildValidationContext } from '../services/ai/AIResponseValidator';
import { logInfo, logWarn, logError, observability } from '../services/observability/ObservabilityService';
import {
  ConversationRequest,
  ConversationResponse,
  VaaniIntent,
  LanguageCode,
  UserContext,
  RecommendedAction,
} from '../types';

interface ConversationSession {
  id: string;
  turns: Array<{ role: 'user' | 'vaani'; text: string; timestamp: number }>;
  createdAt: number;
  lastActivity: number;
  /**
   * Bounded per-session memory for facts the user has shared. Survives
   * across turns of the same conversation. Phase 22: explicit schema,
   * bounded fields, never persisted beyond session TTL.
   */
  memory?: {
    name?: string;
    location?: string;
    educationLevel?: string;
    classGrade?: number;
    occupation?: string;
    preferredLanguage?: string;
    /** Last detected topic (schemes / documents / eligibility / etc.) */
    lastTopic?: string;
  };
  /**
   * Last-known eligibility results and recommended schemes for this
   * session. Used to give follow-up turns (e.g. "ab kya karna hai?")
   * the same context the AI provider needs without re-running the
   * matcher when the user hasn't supplied new information.
   */
  lastEligibilityResults?: any[];
  lastRecommendedSchemes?: any[];
}

export function createConversationRoutes(
  knowledgeService: KnowledgeService,
  schemeMatcher: SchemeMatcher,
  aiProvider: AIProvider
): Router {
  const router = Router();

  // In-memory session store (use Redis in production)
  const sessions: Map<string, ConversationSession> = new Map();
  const SESSION_TTL = config.sessionTtlMinutes * 60 * 1000;

  // Cleanup old sessions periodically
  setInterval(() => {
    const now = Date.now();
    for (const [id, session] of sessions) {
      if (now - session.lastActivity > SESSION_TTL) {
        sessions.delete(id);
      }
    }
  }, 60000);

  /**
   * POST /api/v1/conversation
   * Main conversation endpoint (Phase 22: grounded AI + validation)
   */
  router.post('/', async (req: Request, res: Response) => {
    const startedAt = Date.now();
    const correlationId = observability.generateCorrelationId();
    try {
      const request: ConversationRequest = req.body;

      // Validate request shape
      if (!request.message || !request.language) {
        return res.status(400).json({
          error: 'Missing required fields: message, language',
        });
      }

      // Phase 22: input length cap
      if (request.message.length > 2000) {
        return res.status(400).json({
          error: 'Message too long (max 2000 chars)',
        });
      }

      // Phase 22: prompt-injection guard
      const injection = checkPromptInjection(request.message);
      if (injection.flagged) {
        logWarn('Conversation', 'Prompt-injection attempt detected', {
          correlationId,
          types: injection.reasons,
          // Do NOT log the message body. Only the flag types.
        });
      }
      if (!injection.safe) {
        return res.status(400).json({
          error: 'Message rejected by safety filter',
          reasons: injection.reasons,
        });
      }

      // Get or create session
      const conversationId = request.conversationId || uuidv4();
      let session = sessions.get(conversationId);

      if (!session) {
        session = {
          id: conversationId,
          turns: [],
          createdAt: Date.now(),
          lastActivity: Date.now(),
        };
        sessions.set(conversationId, session);
      }

      // Use sanitized message from here on.
      const cleanMessage = injection.sanitized;
      session.turns.push({
        role: 'user',
        text: cleanMessage,
        timestamp: Date.now(),
      });
      session.lastActivity = Date.now();

      // Deterministic intent classification (Phase 22: keep this here so
      // Gemini does not get to invent intents).
      const intent = classifyIntent(cleanMessage, request.language);

      // Capture personal facts (name / location / education / occupation)
      // from the free-text message into bounded session memory.
      if (!session.memory) session.memory = {};
      const captured = extractPersonalFacts(cleanMessage);
      if (captured.name) session.memory.name = captured.name;
      if (captured.location) session.memory.location = captured.location;
      if (captured.educationLevel) session.memory.educationLevel = captured.educationLevel;
      if (captured.occupation) session.memory.occupation = captured.occupation;
      if (captured.preferredLanguage) session.memory.preferredLanguage = captured.preferredLanguage;

      // Track the last topic so multi-turn context survives ("documents"
      // after a previous turn about a specific scheme is the same topic).
      session.memory.lastTopic = topicForIntent(intent);

      // Build user context from request
      const userContext = buildUserContext(request.context);
      if (userContext) {
        if (session.memory.location && !userContext.location?.state) {
          userContext.location = { ...userContext.location, state: session.memory.location };
        }
        if (session.memory.educationLevel && !userContext.education?.level) {
          userContext.education = { ...(userContext.education || {}), level: session.memory.educationLevel as any };
        }
        if (session.memory.occupation && !userContext.occupation) {
          userContext.occupation = session.memory.occupation as any;
        }
      } else if (session.memory.location || session.memory.educationLevel || session.memory.occupation) {
        const ctx = {
          userId: 'demo-user',
          name: session.memory.name,
          education: session.memory.educationLevel
            ? { level: session.memory.educationLevel as any }
            : undefined,
          family: [],
          location: session.memory.location ? { state: session.memory.location } : undefined,
          occupation: session.memory.occupation as any,
          documents: [],
        } as UserContext;
        Object.assign(userContext || {}, ctx);
      }

      // Get knowledge context
      const knowledgeResult = await knowledgeService.getContextForIntent(
        cleanMessage,
        intent,
        request.language
      );

      // Evaluate schemes if relevant intent
      let eligibilityResults = undefined;
      let recommendedSchemes = undefined;

      if (knowledgeService.requiresKnowledge(intent) && userContext) {
        const rankedSchemes = await schemeMatcher.findMatchingSchemes(userContext, {
          intent,
          limit: 3,
        });

        if (rankedSchemes.length > 0) {
          eligibilityResults = rankedSchemes.map((rs) => rs.eligibilityResult);
          recommendedSchemes = rankedSchemes.map((rs) => ({
            id: rs.scheme.id,
            name: rs.scheme.name,
            status: rs.eligibilityResult.status,
            matchedCount: rs.rankFactors.matchedCriteriaCount,
            totalCriteria: rs.rankFactors.totalCriteriaCount,
            missingSummary: formatMissingSummary(rs.eligibilityResult),
            primaryAction: getPrimaryAction(rs.eligibilityResult) as RecommendedAction,
          }));
        }
      }

      // Phase 23: for follow-up turns ("ab kya karna hai?", "aur batao")
      // where the matcher doesn't re-run (no new user context), reuse
      // the last-known recommendedSchemes / eligibilityResults so the
      // AI provider can produce a context-aware next step.
      if (!recommendedSchemes || recommendedSchemes.length === 0) {
        if (session.lastRecommendedSchemes && session.lastRecommendedSchemes.length > 0) {
          recommendedSchemes = session.lastRecommendedSchemes;
        }
        if (session.lastEligibilityResults && session.lastEligibilityResults.length > 0) {
          eligibilityResults = session.lastEligibilityResults;
        }
      }

      // Persist for the next turn
      if (recommendedSchemes && recommendedSchemes.length > 0) {
        session.lastRecommendedSchemes = recommendedSchemes;
      }
      if (eligibilityResults && eligibilityResults.length > 0) {
        session.lastEligibilityResults = eligibilityResults;
      }

      // Augmented context for the AI provider
      const augmentedContext = {
        ...(request.context || {}),
        ...(session.memory?.location ? { location: { state: session.memory.location } } : {}),
        ...(session.memory?.name ? { name: session.memory.name } : {}),
        ...(session.memory?.educationLevel ? { educationLevel: session.memory.educationLevel } : {}),
        ...(session.memory?.occupation ? { occupation: session.memory.occupation } : {}),
        ...(session.memory?.preferredLanguage ? { preferredLanguage: session.memory.preferredLanguage } : {}),
      };

      // Generate response using AI provider
      const aiResponse = await generateResponse(
        cleanMessage,
        request.language,
        intent,
        aiProvider,
        knowledgeResult,
        eligibilityResults,
        recommendedSchemes,
        augmentedContext
      );

      // Phase 22: response validation
      const knownSchemeNames = (recommendedSchemes || []).map((s: any) => s.name);
      const knownDocTypes = (recommendedSchemes
        ? ([] as string[]).concat(
            ...((eligibilityResults || []).map((er: any) =>
              (er.missingDocuments || []).map((md: any) => md.document?.type).filter(Boolean)
            ))
          )
        : []);
      const eligibilityByScheme: Record<string, string> = {};
      for (const s of recommendedSchemes || []) {
        eligibilityByScheme[s.name] = s.status;
      }
      const validation = validateAIResponse(
        aiResponse.message,
        buildValidationContext({
          language: aiResponse.responseLanguage || request.language,
          knownSchemes: knownSchemeNames,
          knownSources: (knowledgeResult.sources || []).map((s: any) => s.url || s.publisher || '').filter(Boolean),
          knownDocumentTypes: knownDocTypes,
          eligibilityByScheme,
        })
      );
      if (!validation.ok || validation.wasRewritten) {
        logWarn('Conversation', 'AI response validation issues', {
          correlationId,
          ok: validation.ok,
          wasRewritten: validation.wasRewritten,
          flagTypes: validation.flags.map((f) => f.type),
          safe: validation.safe,
        });
      }
      const responseText = validation.message;

      // Update session with vaani response
      session.turns.push({
        role: 'vaani',
        text: responseText,
        timestamp: Date.now(),
      });

      // Trim history if too long
      if (session.turns.length > config.maxHistoryTurns * 2) {
        session.turns = session.turns.slice(-config.maxHistoryTurns * 2);
      }

      // Build response
      const response: ConversationResponse = {
        message: responseText,
        language: aiResponse.responseLanguage || request.language,
        intent,
        conversationId,
        sources: knowledgeResult.sources,
        isGrounded: knowledgeResult.isGrounded,
        eligibilityResults,
        recommendedSchemes,
        actions: recommendedSchemes?.map((s: any) => s.primaryAction),
      };
      (response as any).nextBestAction = aiResponse.nextBestAction;
      (response as any).validation = {
        ok: validation.ok,
        safe: validation.safe,
        wasRewritten: validation.wasRewritten,
        warnings: validation.warnings,
        flagTypes: validation.flags.map((f) => f.type),
      };

      observability.recordRequest({
        method: 'POST',
        endpoint: '/api/v1/conversation',
        statusCode: 200,
        durationMs: Date.now() - startedAt,
        correlationId,
      });
      logInfo('Conversation', 'Conversation handled', {
        correlationId,
        intent,
        provider: process.env.GEMINI_API_KEY ? 'gemini-or-fallback' : 'mock',
        durationMs: Date.now() - startedAt,
      });

      res.json(response);
    } catch (error) {
      logError('Conversation', 'Conversation error', error instanceof Error ? error : undefined, { correlationId });
      observability.recordRequest({
        method: 'POST',
        endpoint: '/api/v1/conversation',
        statusCode: 500,
        durationMs: Date.now() - startedAt,
        correlationId,
        error: error instanceof Error ? error.message : 'unknown',
      });
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  /**
   * GET /api/v1/conversation/:id/history
   */
  router.get('/:id/history', (req: Request, res: Response) => {
    const session = sessions.get(req.params.id);
    if (!session) {
      return res.status(404).json({ message: 'Conversation not found' });
    }
    res.json({
      conversationId: session.id,
      turns: session.turns,
      createdAt: session.createdAt,
    });
  });

  return router;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function topicForIntent(intent: VaaniIntent): string {
  switch (intent) {
    case 'scholarship_discovery':
    case 'education':
    case 'government_service':
    case 'agriculture':
    case 'healthcare':
      return intent;
    case 'document_help':
      return 'documents';
    case 'application_help':
      return 'application';
    default:
      return 'general';
  }
}

function classifyIntent(message: string, language: LanguageCode): VaaniIntent {
  const lower = message.toLowerCase();
  if (lower.includes('scholarship') || lower.includes('shishyak') ||
      lower.includes('vidyalaya') || lower.includes('padhai') ||
      lower.includes('padhna') || lower.includes('padhne') ||
      message.includes('સ્કોલરશિપ') || message.includes('શિષ્યવૃત્તિ') ||
      message.includes('स्कॉलरशिप') || message.includes('छात्रवृत्ति')) {
    return 'scholarship_discovery';
  }
  if (lower.includes('school') || lower.includes('college') ||
      lower.includes('university') || lower.includes('class') ||
      lower.includes('exam') || lower.includes('result')) {
    return 'education';
  }
  if (lower.includes('scheme') || lower.includes('yojana') ||
      lower.includes('sarkari') || lower.includes('government')) {
    return 'government_service';
  }
  if (lower.includes('document') || lower.includes('certificate') ||
      lower.includes('pramanpatra') || lower.includes('nakal')) {
    return 'document_help';
  }
  if (lower.includes('apply') || lower.includes('janna')) {
    return 'application_help';
  }
  if (lower.includes('kheti') || lower.includes('kisan') ||
      lower.includes('fasal') || lower.includes('farm')) {
    return 'agriculture';
  }
  if (lower.includes('dawai') || lower.includes('hospital') ||
      lower.includes('health') || lower.includes('treatment')) {
    return 'healthcare';
  }
  if (lower.includes('hello') || lower.includes('hi') ||
      lower.includes('namaste') || lower.includes('kem cho') ||
      lower.includes('kemon accho') || lower.includes('good')) {
    return 'greeting';
  }
  return 'general_question';
}

function buildUserContext(context?: ConversationRequest['context']): UserContext | undefined {
  if (!context) return undefined;
  return {
    userId: 'demo-user',
    name: context.location ? 'User' : undefined,
    education: context.educationLevel
      ? { level: context.educationLevel, classGrade: context.educationClass }
      : undefined,
    location: context.location ? { state: context.location } : undefined,
    family: [],
    documents: (context.hasDocuments || []).map((type) => ({
      type,
      label: type,
      status: 'present' as const,
      verified: false,
    })),
    occupation: context.occupation,
  };
}

function formatMissingSummary(result: any): string {
  const missingInfo = result.missingInformation || [];
  const missingDocs = (result.missingDocuments || [])
    .filter((d: any) => d.document.mandatory && !d.userHas)
    .map((d: any) => d.document.label);
  const all = [...missingInfo.map((m: any) => m.description), ...missingDocs];
  if (all.length === 0) return 'All requirements met';
  if (all.length <= 2) return all.join(', ');
  return `${all.slice(0, 2).join(', ')} and ${all.length - 2} more`;
}

function getPrimaryAction(result: any): RecommendedAction {
  const missingInfo = result.missingInformation || [];
  const missingDocs = (result.missingDocuments || [])
    .filter((d: any) => d.document.mandatory && !d.userHas);
  if (result.status === 'eligible') {
    return { type: 'prepare_application', label: 'Prepare Application', priority: 'high' };
  }
  if (missingInfo.length > 0) {
    return { type: 'provide_information', label: 'Provide Information', priority: 'high' };
  }
  if (missingDocs.length > 0) {
    return { type: 'upload_document', label: 'Upload Documents', priority: 'high' };
  }
  return { type: 'check_requirements', label: 'Check Requirements', priority: 'medium' };
}

async function generateResponse(
  message: string,
  language: LanguageCode,
  intent: VaaniIntent,
  aiProvider: AIProvider,
  knowledgeResult: { context: string; sources: any[]; isGrounded: boolean },
  eligibilityResults: any[] | undefined,
  recommendedSchemes: any[] | undefined,
  augmentedContext: any | undefined
): Promise<AIResponse> {
  try {
    let eligibilityContext = '';
    if (eligibilityResults && eligibilityResults.length > 0) {
      eligibilityContext = formatEligibilityContext(eligibilityResults, recommendedSchemes);
    }
    return await aiProvider.generate({
      message,
      language,
      intent,
      knowledgeContext: knowledgeResult.context || undefined,
      eligibilityContext: eligibilityContext || undefined,
      recommendedSchemes: recommendedSchemes?.map((rs) => ({
        id: rs.id,
        name: rs.name,
        status: rs.status,
        matchedCount: rs.matchedCount,
        totalCriteria: rs.totalCriteria,
        missingSummary: rs.missingSummary,
      })),
      eligibilityResults: eligibilityResults?.map((er) => ({
        schemeId: er.schemeId,
        schemeName: er.schemeName,
        status: er.status,
        score: er.score,
        matchedCriteria: er.matchedCriteria,
        missingInformation: er.missingInformation,
      })),
      context: augmentedContext,
    });
  } catch (error) {
    logError('Conversation', 'AI generation failed, using deterministic fallback', error instanceof Error ? error : undefined);
    const fallbackText = generateFallbackResponse(message, language, intent, knowledgeResult, eligibilityResults, recommendedSchemes);
    return { message: fallbackText, intent, isGrounded: false, responseLanguage: language };
  }
}

function formatEligibilityContext(eligibilityResults: any[], recommendedSchemes?: any[]): string {
  let context = '';
  if (recommendedSchemes && recommendedSchemes.length > 0) {
    context += 'SCHEME RECOMMENDATIONS:\n';
    for (const scheme of recommendedSchemes) {
      context += `- ${scheme.name} (${scheme.status})\n`;
      context += `  ${scheme.matchedCount}/${scheme.totalCriteria} requirements met\n`;
      if (scheme.missingSummary !== 'All requirements met') {
        context += `  Missing: ${scheme.missingSummary}\n`;
      }
    }
  }
  if (eligibilityResults && eligibilityResults.length > 0) {
    context += '\nELIGIBILITY DETAILS:\n';
    for (const result of eligibilityResults) {
      context += `- ${result.schemeName}: ${result.status}\n`;
      if (result.matchedCriteria?.length > 0) {
        context += `  Matched: ${result.matchedCriteria.map((c: any) => c.description || c.field).join(', ')}\n`;
      }
      if (result.missingInformation?.length > 0) {
        context += `  Missing info: ${result.missingInformation.map((m: any) => m.description).join(', ')}\n`;
      }
    }
  }
  return context;
}

function generateFallbackResponse(
  message: string,
  language: LanguageCode,
  intent: VaaniIntent,
  knowledgeResult: { context: string; sources: any[]; isGrounded: boolean },
  eligibilityResults?: any[],
  recommendedSchemes?: any[]
): string {
  if (intent === 'greeting') {
    const greetings: Partial<Record<LanguageCode, string>> = {
      en: 'Hello! I am Vaani. How can I help you today?',
      hi: 'Namaste! Main Vaani hoon. Aaj main aapki kaise madad kar sakta hoon?',
      gu: 'Kem cho? Hu Vaani chu. Aaj tamne kai madad karvani chhe?',
      mr: 'Namaste! Mi Vaani ahe. Aaj mi tumchi kase madad karu shakto?',
      mixed: 'Hello! I am Vaani. How can I help you?',
    };
    return greetings[language] || greetings.en || greetings.mixed || '';
  }
  if (intent === 'scholarship_discovery') {
    if (recommendedSchemes && recommendedSchemes.length > 0) {
      const scheme = recommendedSchemes[0];
      const statusMessages: Record<string, Partial<Record<LanguageCode, string>>> = {
        eligible: {
          en: `Great news! You appear to be eligible for "${scheme.name}". All requirements have been met.`,
          hi: `Badi khushi! Aap "${scheme.name}" ke liye eligible lijhte hain.`,
          gu: `Maja ma! Tame "${scheme.name}" mate eligible cho.`,
          mixed: `Great! You appear eligible for "${scheme.name}".`,
        },
        likely_eligible: {
          en: `I found "${scheme.name}" which matches your profile. You have ${scheme.matchedCount} of ${scheme.totalCriteria} requirements met.`,
          hi: `Maine "${scheme.name}" paaya jo aapke profile se milkta hai.`,
          gu: `Hu "${scheme.name}" javabu jo tamaro profile sathe mele chhe.`,
          mixed: `Found "${scheme.name}" matching your profile.`,
        },
        incomplete: {
          en: `I found "${scheme.name}" but some information is missing. ${scheme.missingSummary}. Would you like to provide more details?`,
          hi: `Mainne "${scheme.name}" paaya lekin kuch jaankari kami hai.`,
          gu: `Hu "${scheme.name}" javabu pan kai jaankari nathi.`,
          mixed: `Found "${scheme.name}" but missing: ${scheme.missingSummary}.`,
        },
      };
      const statusMsg = statusMessages[scheme.status]?.[language] || statusMessages[scheme.status]?.mixed;
      return statusMsg || `I found "${scheme.name}" for you.`;
    }
  }
  if (knowledgeResult.isGrounded) {
    return `I found some relevant information for your query about "${message.substring(0, 50)}...". Would you like me to explain more?`;
  }
  return `I understand you're asking about "${message.substring(0, 30)}...". Let me help you find the right information. What specific details would you like to know?`;
}

function extractPersonalFacts(message: string): {
  name?: string;
  location?: string;
  educationLevel?: 'primary' | 'upper_primary' | 'secondary' | 'higher_secondary' | 'graduate' | 'other';
  occupation?: 'student' | 'farmer' | 'daily_wage_worker' | 'unemployed' | 'self_employed' | 'other';
  preferredLanguage?: 'en' | 'hi' | 'gu' | 'mr' | 'bn' | 'pa' | 'ta' | 'te' | 'kn' | 'ml' | 'or' | 'as' | 'ur' | 'bho' | 'mixed';
} {
  const out: ReturnType<typeof extractPersonalFacts> = {};
  const lower = message.toLowerCase();

  const namePatterns: RegExp[] = [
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
    /\bഎന്റെ\s+പேര്\s+([\p{L}\s'-]{2,40})/u,
    /\bମୋ\s+ନାମ\s+([\p{L}\s'-]{2,40})/u,
  ];
  for (const p of namePatterns) {
    const m = message.match(p);
    if (m && m[1]) {
      const raw = m[1].trim();
      out.name = raw.charAt(0).toUpperCase() + raw.slice(1);
      break;
    }
  }

  const locPatterns: RegExp[] = [
    /\bi (?:am from|live in|from)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/u,
    /\bमैं\s+([\p{L}\s]{2,30})\s+से\s+हूं/u,
    /\bહું\s+([\p{L}\s]{2,30})\s+થી\s+છું/u,
    /\bमी\s+([\p{L}\s]{2,30})\s+मधून/u,
    /\bআমি\s+([\p{L}\s]{2,30})\s+থেকে/u,
  ];
  for (const p of locPatterns) {
    const m = message.match(p);
    if (m && m[1]) {
      out.location = m[1].trim();
      break;
    }
  }

  if (/\b(class|grade)\s*(1[0-2])\b/i.test(message) || /\bhigh school\b/i.test(lower) || /\bhigher secondary\b/i.test(lower) || /\b12th\b/i.test(lower) || /\b12वीं/.test(message) || /\bइंटर/.test(message)) {
    out.educationLevel = 'higher_secondary';
  } else if (/\b(class|grade)\s*[1-9]\b/i.test(message) || /\bprimary\b/i.test(lower) || /\bprimary school\b/i.test(lower) || /\bप्राथमिक/.test(message)) {
    out.educationLevel = 'primary';
  } else if (/\bupper primary\b/i.test(lower) || /\bclass\s*6\s*to\s*8\b/i.test(message)) {
    out.educationLevel = 'upper_primary';
  } else if (/\b(class|grade)\s*10\b/i.test(message) || /\bsecondary\b/i.test(lower) || /\bhigh school\b/i.test(lower) || /\bमैट्रिक/.test(message) || /\b10th\b/i.test(message)) {
    out.educationLevel = 'secondary';
  } else if (/\bgraduate\b/i.test(lower) || /\bcollege\b/i.test(lower) || /\bdegree\b/i.test(lower) || /\bस्नातक/.test(message)) {
    out.educationLevel = 'graduate';
  }

  if (/\bstudent\b/i.test(lower) || /\bstudy\b/i.test(lower) || /\bपढ़ाई/.test(message) || /\bઅભ્યાસ/.test(message) || /\bविद्यार्थी/.test(message)) {
    out.occupation = 'student';
  } else if (/\bfarmer\b/i.test(lower) || /\bkisan\b/i.test(lower) || /\bखेती/.test(message) || /\bकिसान/.test(message) || /\bખેડૂત/.test(message)) {
    out.occupation = 'farmer';
  } else if (/\bdaily wage\b/i.test(lower) || /\bmazdoor\b/i.test(message) || /\bमज़दूर/.test(message) || /\bમજૂર/.test(message)) {
    out.occupation = 'daily_wage_worker';
  } else if (/\bunemployed\b/i.test(lower) || /\bno job\b/i.test(lower) || /\bबेरोज़गार/.test(message) || /\bબેકાર/.test(message)) {
    out.occupation = 'unemployed';
  } else if (/\bself employed\b/i.test(lower) || /\bbusiness\b/i.test(lower) || /\bदुकानदार/.test(message) || /\bધંધો/.test(message)) {
    out.occupation = 'self_employed';
  }

  if (/\bspeak (?:in )?(hindi|gujarati|english|marathi|bengali|punjabi|tamil|telugu|kannada|malayalam|odia|assamese|urdu|bhojpuri)\b/i.test(lower)) {
    const m = lower.match(/\bspeak (?:in )?(hindi|gujarati|english|marathi|bengali|punjabi|tamil|telugu|kannada|malayalam|odia|assamese|urdu|bhojpuri)\b/i);
    if (m) {
      const map: Record<string, any> = {
        hindi: 'hi', gujarati: 'gu', english: 'en', marathi: 'mr', bengali: 'bn', punjabi: 'pa',
        tamil: 'ta', telugu: 'te', kannada: 'kn', malayalam: 'ml', odia: 'or', assamese: 'as',
        urdu: 'ur', bhojpuri: 'bho',
      };
      out.preferredLanguage = map[m[1].toLowerCase()];
    }
  }

  return out;
}
