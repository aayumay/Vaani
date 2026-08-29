/**
 * conversationApi — Phase 2 upgrade.
 *
 * POST /api/v1/conversation
 * Now sends: message + language + context + history
 *
 * All error handling preserved from Phase 1.
 * Response parsing updated to handle SourceCard objects.
 */

import { API_BASE_URL, API_TIMEOUT_MS } from '../../config/env';
import type { AIRequest, AIResponse, SourceCard, VaaniError, MissingDocument, RankedScheme, RecommendedAction } from '../../types';

export async function postConversation(req: AIRequest): Promise<AIResponse> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/conversation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(req),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      const err: VaaniError = {
        code: res.status >= 500 ? 'BACKEND_UNAVAILABLE' : 'AI_ERROR',
        userMessage:
          res.status >= 500
            ? 'Vaani is temporarily unavailable. Please try again.'
            : 'Something went wrong. Please try again.',
        technical: `HTTP ${res.status}`,
      };
      throw err;
    }

    const json = (await res.json()) as unknown;
    return parseAIResponse(json, req.conversationId);
  } catch (e) {
    clearTimeout(timeoutId);

    if (isVaaniError(e)) throw e;

    if (e instanceof Error && e.name === 'AbortError') {
      const err: VaaniError = {
        code: 'NETWORK_ERROR',
        userMessage: "I'm having trouble connecting right now.",
        technical: 'Request timed out',
      };
      throw err;
    }

    const err: VaaniError = {
      code: 'NETWORK_ERROR',
      userMessage: "I'm having trouble connecting right now.",
      technical: e instanceof Error ? e.message : String(e),
    };
    throw err;
  }
}

function parseAIResponse(json: unknown, fallbackConversationId: string): AIResponse {
  if (
    typeof json === 'object' &&
    json !== null &&
    'message' in json &&
    typeof (json as Record<string, unknown>)['message'] === 'string'
  ) {
    const obj = json as Record<string, unknown>;
    return {
      message: obj['message'] as string,
      language: (obj['language'] as AIResponse['language']) ?? 'en',
      intent: typeof obj['intent'] === 'string' ? obj['intent'] : undefined,
      conversationId:
        typeof obj['conversationId'] === 'string'
          ? obj['conversationId']
          : fallbackConversationId,
      // Phase 2: parse structured SourceCard array
      sources: parseSourceCards(obj['sources']),
      actions: Array.isArray(obj['actions']) ? (obj['actions'] as string[]) : [],
      isGrounded: typeof obj['isGrounded'] === 'boolean' ? obj['isGrounded'] : false,
      // Phase 3: parse eligibility results
      eligibilityResults: parseEligibilityResults(obj['eligibilityResults']),
      recommendedSchemes: parseRecommendedSchemes(obj['recommendedSchemes']),
      requiredDocuments: parseMissingDocuments(obj['requiredDocuments']),
      // Phase 22: validation metadata
      validation: parseValidation(obj['validation']),
    };
  }

  const err: VaaniError = {
    code: 'AI_ERROR',
    userMessage: 'Received an unexpected response. Please try again.',
    technical: 'Invalid response shape from backend',
  };
  throw err;
}

function parseSourceCards(raw: unknown): SourceCard[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      title: typeof item['title'] === 'string' ? item['title'] : 'Unknown source',
      publisher: typeof item['publisher'] === 'string' ? item['publisher'] : '',
      url: typeof item['url'] === 'string' ? item['url'] : undefined,
      lastUpdated: typeof item['lastUpdated'] === 'string' ? item['lastUpdated'] : undefined,
      trustLevel: (['official', 'verified', 'community', 'demo'].includes(item['trustLevel'] as string)
        ? item['trustLevel']
        : 'demo') as SourceCard['trustLevel'],
      isDemo: typeof item['isDemo'] === 'boolean' ? item['isDemo'] : true,
    }));
}

function isVaaniError(e: unknown): e is VaaniError {
  return (
    typeof e === 'object' &&
    e !== null &&
    'code' in e &&
    'userMessage' in e
  );
}

function parseValidation(raw: unknown): AIResponse['validation'] {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const v = raw as Record<string, unknown>;
  return {
    ok: typeof v['ok'] === 'boolean' ? v['ok'] : true,
    safe: typeof v['safe'] === 'boolean' ? v['safe'] : true,
    wasRewritten: typeof v['wasRewritten'] === 'boolean' ? v['wasRewritten'] : false,
    warnings: Array.isArray(v['warnings']) ? (v['warnings'] as string[]) : [],
    flagTypes: Array.isArray(v['flagTypes']) ? (v['flagTypes'] as string[]) : [],
  };
}

// ─── Phase 3: Parse eligibility results ─────────────────────────────────────────

function parseEligibilityResults(raw: unknown): AIResponse['eligibilityResults'] {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      schemeId: typeof item['schemeId'] === 'string' ? item['schemeId'] : '',
      schemeName: typeof item['schemeName'] === 'string' ? item['schemeName'] : '',
      status: parseEligibilityStatus(item['status']),
      score: typeof item['score'] === 'number' ? item['score'] : 0,
      matchedCriteria: parseEvaluatedRules(item['matchedCriteria']),
      failedCriteria: parseEvaluatedRules(item['failedCriteria']),
      missingInformation: parseMissingInformation(item['missingInformation']),
      missingDocuments: parseMissingDocuments(item['missingDocuments']) || [],
      sourceTrust: parseTrustLevel(item['sourceTrust']),
      freshnessStatus: parseVerificationStatus(item['freshnessStatus']),
      evaluatedAt: typeof item['evaluatedAt'] === 'string' ? item['evaluatedAt'] : new Date().toISOString(),
    }));
}

function parseEligibilityStatus(raw: unknown): 'eligible' | 'likely_eligible' | 'not_eligible' | 'incomplete' | 'unknown' {
  const validStatuses = ['eligible', 'likely_eligible', 'not_eligible', 'incomplete', 'unknown'];
  if (typeof raw === 'string' && validStatuses.includes(raw)) {
    return raw as 'eligible' | 'likely_eligible' | 'not_eligible' | 'incomplete' | 'unknown';
  }
  return 'unknown';
}

function parseTrustLevel(raw: unknown): 'official' | 'verified' | 'community' | 'demo' {
  const valid = ['official', 'verified', 'community', 'demo'];
  if (typeof raw === 'string' && valid.includes(raw)) {
    return raw as 'official' | 'verified' | 'community' | 'demo';
  }
  return 'demo';
}

function parseVerificationStatus(raw: unknown): 'verified' | 'pending' | 'stale' | 'invalid' | 'demo' {
  const valid = ['verified', 'pending', 'stale', 'invalid', 'demo'];
  if (typeof raw === 'string' && valid.includes(raw)) {
    return raw as 'verified' | 'pending' | 'stale' | 'invalid' | 'demo';
  }
  return 'demo';
}

function parseEvaluatedRules(raw: unknown): Array<{ field: string; passed: boolean; actualValue?: unknown; reason?: string; description?: string }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      field: typeof item['field'] === 'string' ? item['field'] : '',
      passed: typeof item['passed'] === 'boolean' ? item['passed'] : false,
      actualValue: item['actualValue'],
      reason: typeof item['reason'] === 'string' ? item['reason'] : undefined,
      description: typeof item['description'] === 'string' ? item['description'] : undefined,
    }));
}

function parseMissingInformation(raw: unknown): Array<{ field: string; description: string; priority: 'high' | 'medium' | 'low' }> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      field: typeof item['field'] === 'string' ? item['field'] : '',
      description: typeof item['description'] === 'string' ? item['description'] : '',
      priority: (['high', 'medium', 'low'].includes(item['priority'] as string) ? item['priority'] : 'medium') as 'high' | 'medium' | 'low',
    }));
}

function parseMissingDocuments(raw: unknown): MissingDocument[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      document: {
        type: typeof item['type'] === 'string' ? item['type'] : '',
        label: typeof item['label'] === 'string' ? item['label'] : '',
        mandatory: typeof item['mandatory'] === 'boolean' ? item['mandatory'] : true,
        description: typeof item['description'] === 'string' ? item['description'] : undefined,
      },
      userHas: typeof item['userHas'] === 'boolean' ? item['userHas'] : false,
      verified: typeof item['verified'] === 'boolean' ? item['verified'] : false,
      status: parseDocumentStatus(item['status']),
    }));
}

function parseDocumentStatus(raw: unknown): 'missing' | 'present' | 'expired' | 'unverified' {
  const valid = ['missing', 'present', 'expired', 'unverified'];
  if (typeof raw === 'string' && valid.includes(raw)) {
    return raw as 'missing' | 'present' | 'expired' | 'unverified';
  }
  return 'missing';
}

function parseRecommendedSchemes(raw: unknown): RankedScheme[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => {
      const primaryAction = parseRecommendedAction(item['primaryAction']);
      return {
        id: typeof item['id'] === 'string' ? item['id'] : '',
        name: typeof item['name'] === 'string' ? item['name'] : '',
        status: parseEligibilityStatus(item['status']),
        matchedCount: typeof item['matchedCount'] === 'number' ? item['matchedCount'] : 0,
        totalCriteria: typeof item['totalCriteria'] === 'number' ? item['totalCriteria'] : 0,
        missingSummary: typeof item['missingSummary'] === 'string' ? item['missingSummary'] : '',
        primaryAction,
      };
    });
}

const VALID_ACTION_TYPES = ['check_requirements', 'prepare_application', 'provide_information', 'upload_document', 'visit_portal', 'none'] as const;

function parseRecommendedAction(raw: unknown): RecommendedAction {
  if (typeof raw === 'object' && raw !== null) {
    const item = raw as Record<string, unknown>;
    const type = typeof item['type'] === 'string' && VALID_ACTION_TYPES.includes(item['type'] as any)
      ? item['type'] as RecommendedAction['type']
      : 'none';
    const priority = ['high', 'medium', 'low'].includes(item['priority'] as string)
      ? item['priority'] as 'high' | 'medium' | 'low'
      : 'medium';
    return {
      type,
      label: typeof item['label'] === 'string' ? item['label'] : 'No action',
      priority,
    };
  }
  return { type: 'none', label: 'No action', priority: 'medium' };
}
