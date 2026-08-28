import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import config from '../config';
import { KnowledgeService } from '../services/knowledge/KnowledgeService';
import { SchemeMatcher } from '../services/eligibility/SchemeMatcher';
import { AIProvider } from '../services/ai/AIProvider';
import { 
  ConversationRequest, 
  ConversationResponse,
  VaaniIntent,
  LanguageCode,
  UserContext,
  RecommendedAction
} from '../types';

interface ConversationSession {
  id: string;
  turns: Array<{ role: 'user' | 'vaani'; text: string; timestamp: number }>;
  createdAt: number;
  lastActivity: number;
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
  }, 60000); // Check every minute

  /**
   * POST /api/v1/conversation
   * Main conversation endpoint
   */
  router.post('/', async (req: Request, res: Response) => {
    try {
      const request: ConversationRequest = req.body;

      // Validate request
      if (!request.message || !request.language) {
        return res.status(400).json({
          error: 'Missing required fields: message, language',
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

      // Update session
      session.turns.push({
        role: 'user',
        text: request.message,
        timestamp: Date.now(),
      });
      session.lastActivity = Date.now();

      // Determine intent from message
      const intent = classifyIntent(request.message, request.language);
      
      // Build user context from request
      const userContext = buildUserContext(request.context);
      
      // Get knowledge context
      const knowledgeResult = await knowledgeService.getContextForIntent(
        request.message,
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
          eligibilityResults = rankedSchemes.map(rs => rs.eligibilityResult);
          recommendedSchemes = rankedSchemes.map(rs => ({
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

      // Generate response using AI provider
      const responseText = await generateResponse(
        request.message,
        request.language,
        intent,
        aiProvider,
        knowledgeResult,
        eligibilityResults,
        recommendedSchemes
      );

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
        language: request.language,
        intent,
        conversationId,
        sources: knowledgeResult.sources,
        isGrounded: knowledgeResult.isGrounded,
        eligibilityResults,
        recommendedSchemes,
        actions: recommendedSchemes?.map(s => s.primaryAction),
      };

      res.json(response);
    } catch (error) {
      console.error('Conversation error:', error);
      res.status(500).json({
        error: 'Internal server error',
      });
    }
  });

  /**
   * GET /api/v1/conversation/:id/history
   * Get conversation history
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

/**
 * Classify user intent from message
 */
function classifyIntent(message: string, language: LanguageCode): VaaniIntent {
  const lower = message.toLowerCase();
  
  // Scholarship-related
  if (lower.includes('scholarship') || lower.includes('shishyak') || 
      lower.includes('vidyalaya') || lower.includes('padhai') ||
      lower.includes('padhna') || lower.includes('padhne')) {
    return 'scholarship_discovery';
  }
  
  // Education
  if (lower.includes('school') || lower.includes('college') || 
      lower.includes('university') || lower.includes('class') ||
      lower.includes('exam') || lower.includes('result')) {
    return 'education';
  }
  
  // Government services
  if (lower.includes('scheme') || lower.includes('yojana') ||
      lower.includes('sarkari') || lower.includes('government')) {
    return 'government_service';
  }
  
  // Document help
  if (lower.includes('document') || lower.includes('certificate') ||
      lower.includes('pramanpatra') || lower.includes('document') ||
      lower.includes('nakal')) {
    return 'document_help';
  }
  
  // Application help
  if (lower.includes('apply') || lower.includes('apply') ||
      lower.includes('apply') || lower.includes('janna')) {
    return 'application_help';
  }
  
  // Agriculture
  if (lower.includes('kheti') || lower.includes('kisan') ||
      lower.includes('fasal') || lower.includes('farm')) {
    return 'agriculture';
  }
  
  // Healthcare
  if (lower.includes('dawai') || lower.includes('hospital') ||
      lower.includes('health') || lower.includes('treatment')) {
    return 'healthcare';
  }
  
  // Greetings
  if (lower.includes('hello') || lower.includes('hi') || 
      lower.includes('namaste') || lower.includes('kem cho') ||
      lower.includes('kemon accho') || lower.includes('good')) {
    return 'greeting';
  }
  
  return 'general_question';
}

/**
 * Build user context from request context
 */
function buildUserContext(context?: ConversationRequest['context']): UserContext | undefined {
  if (!context) return undefined;
  
  return {
    userId: 'demo-user',
    name: context.location ? 'User' : undefined,
    education: context.educationLevel ? {
      level: context.educationLevel,
      classGrade: context.educationClass,
    } : undefined,
    location: context.location ? {
      state: context.location,
    } : undefined,
    family: [],
    documents: (context.hasDocuments || []).map(type => ({
      type,
      label: type,
      status: 'present' as const,
      verified: false,
    })),
    occupation: context.occupation,
  };
}

/**
 * Format missing information summary
 */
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

/**
 * Get primary action based on eligibility result
 */
function getPrimaryAction(result: any): RecommendedAction {
  const missingInfo = result.missingInformation || [];
  const missingDocs = (result.missingDocuments || [])
    .filter((d: any) => d.document.mandatory && !d.userHas);
  
  if (result.status === 'eligible') {
    return {
      type: 'prepare_application',
      label: 'Prepare Application',
      priority: 'high',
    };
  }
  
  if (missingInfo.length > 0) {
    return {
      type: 'provide_information',
      label: 'Provide Information',
      priority: 'high',
    };
  }
  
  if (missingDocs.length > 0) {
    return {
      type: 'upload_document',
      label: 'Upload Documents',
      priority: 'high',
    };
  }
  
  return {
    type: 'check_requirements',
    label: 'Check Requirements',
    priority: 'medium',
  };
}

/**
 * Generate response using AI Provider
 */
async function generateResponse(
  message: string,
  language: LanguageCode,
  intent: VaaniIntent,
  aiProvider: AIProvider,
  knowledgeResult: { context: string; sources: any[]; isGrounded: boolean },
  eligibilityResults?: any[],
  recommendedSchemes?: any[]
): Promise<string> {
  try {
    // Build eligibility context if available
    let eligibilityContext = '';
    if (eligibilityResults && eligibilityResults.length > 0) {
      eligibilityContext = formatEligibilityContext(eligibilityResults, recommendedSchemes);
    }

    // Use AI provider
    const response = await aiProvider.generate({
      message,
      language,
      intent,
      knowledgeContext: knowledgeResult.context || undefined,
      eligibilityContext: eligibilityContext || undefined,
    });

    return response.message;
  } catch (error) {
    // Fallback to mock response if AI fails
    console.error('AI generation failed, using fallback:', error);
    return generateFallbackResponse(message, language, intent, knowledgeResult, eligibilityResults, recommendedSchemes);
  }
}

/**
 * Format eligibility context for AI prompt
 */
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

/**
 * Fallback response when AI is unavailable
 */
function generateFallbackResponse(
  message: string,
  language: LanguageCode,
  intent: VaaniIntent,
  knowledgeResult: { context: string; sources: any[]; isGrounded: boolean },
  eligibilityResults?: any[],
  recommendedSchemes?: any[]
): string {
  // Greeting response
  if (intent === 'greeting') {
    const greetings: Record<LanguageCode, string> = {
      en: 'Hello! I am Vaani. How can I help you today?',
      hi: 'Namaste! Main Vaani hoon. Aaj main aapki kaise madad kar sakta hoon?',
      gu: 'Kem cho? Hu Vaani chu. Aaj tamne kai madad karvani chhe?',
      mixed: 'Hello! I am Vaani. How can I help you?',
    };
    return greetings[language] || greetings.mixed;
  }
  
  // Scholarship discovery
  if (intent === 'scholarship_discovery') {
    if (recommendedSchemes && recommendedSchemes.length > 0) {
      const scheme = recommendedSchemes[0];
      const statusMessages: Record<string, Record<LanguageCode, string>> = {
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
  
  // Default response
  if (knowledgeResult.isGrounded) {
    return `I found some relevant information for your query about "${message.substring(0, 50)}...". Would you like me to explain more?`;
  }
  
  return `I understand you're asking about "${message.substring(0, 30)}...". Let me help you find the right information. What specific details would you like to know?`;
}
