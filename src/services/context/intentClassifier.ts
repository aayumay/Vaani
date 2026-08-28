/**
 * intentClassifier — classifies user message into a VaaniIntent.
 *
 * This runs client-side so the context builder can decide what to include
 * before the request is sent. It does NOT need to be perfectly accurate —
 * the backend will re-classify with full LLM context.
 *
 * Rules are keyword-based for speed. The backend uses LLM-based classification.
 *
 * Supports: English, Hindi, Gujarati, and mixed code-switching.
 */

import type { VaaniIntent } from '../../types';

interface IntentRule {
  intent: VaaniIntent;
  keywords: string[];
}

const INTENT_RULES: IntentRule[] = [
  {
    intent: 'greeting',
    keywords: ['hello', 'hi', 'hey', 'namaste', 'kem cho', 'kaise ho', 'good morning', 'sat sri akal'],
  },
  {
    intent: 'scholarship_discovery',
    keywords: [
      'scholarship', 'scholarships', 'bursary', 'fellowship',
      'chatravritti', 'chhatravritti',
      'scholarship joiye', 'scholarship che', 'scholarship hai',
      'scholarship mave', 'scholarship male',
      'joiye', // "I need/want" in Gujarati — context suggests scholarship when paired
    ],
  },
  {
    intent: 'government_service',
    keywords: [
      'scheme', 'yojana', 'welfare', 'government', 'sarkar',
      'sarkari', 'benefit', 'subsidy', 'pension', 'ration',
      'yojna', 'benefit', 'laabh',
    ],
  },
  {
    intent: 'document_help',
    keywords: [
      'document', 'certificate', 'proof', 'id', 'identity',
      'aadhaar', 'aadhar', 'income cert', 'caste cert',
      'dastavej', 'pramaan', 'praman patra', 'domicile',
    ],
  },
  {
    intent: 'application_help',
    keywords: [
      'apply', 'application', 'form', 'fill', 'submit', 'register',
      'bharna', 'bharvu', 'apply karvu', 'form bharo',
      'aavedan', 'avedan', 'apply karna',
    ],
  },
  {
    intent: 'education',
    keywords: [
      'school', 'college', 'study', 'class', 'exam', 'marks', 'result',
      'shala', 'shikshan', 'education', 'padhai', 'padhna',
      'university', 'board', 'gseb', 'cbse',
    ],
  },
  {
    intent: 'agriculture',
    keywords: [
      'farm', 'farming', 'crop', 'kisan', 'kisaan', 'agriculture',
      'kheti', 'kheti badi', 'fasal', 'fertilizer',
      'soil', 'irrigation', 'pani', 'beej', 'seed',
    ],
  },
  {
    intent: 'healthcare',
    keywords: [
      'health', 'hospital', 'medicine', 'doctor', 'medical',
      'arogyam', 'arogya', 'hospital', 'dawai', 'dawaa',
      'treatment', 'illness', 'disease', 'bimaar',
    ],
  },
];

/**
 * Classify a message into a VaaniIntent.
 * Returns 'unknown' if no rule matches.
 */
export function classifyIntent(message: string): VaaniIntent {
  const lower = message.toLowerCase().trim();

  // Short messages with greeting patterns
  if (lower.length < 20) {
    for (const rule of INTENT_RULES) {
      if (rule.intent === 'greeting') {
        if (rule.keywords.some((kw) => lower.includes(kw))) {
          return 'greeting';
        }
      }
    }
  }

  // Score each intent by keyword matches
  let bestIntent: VaaniIntent = 'general_question';
  let bestScore = 0;

  for (const rule of INTENT_RULES) {
    const score = rule.keywords.filter((kw) => lower.includes(kw)).length;
    if (score > bestScore) {
      bestScore = score;
      bestIntent = rule.intent;
    }
  }

  if (bestScore === 0) {
    // Fallback: check if it's just a general question
    const questionIndicators = ['?', 'shu', 'kya', 'what', 'how', 'why', 'where', 'when'];
    if (questionIndicators.some((q) => lower.includes(q))) {
      return 'general_question';
    }
    return 'unknown';
  }

  return bestIntent;
}
