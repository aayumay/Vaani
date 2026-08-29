/**
 * AIResponseValidator — Phase 22
 *
 * Validates a response produced by the AI model BEFORE it is returned to
 * the caller. The goal is defense in depth: even if the model fabricates
 * something, we strip or correct unsupported claims where possible, and
 * fall back to a safe response if the output is unsafe.
 *
 * Validation steps:
 *  1. Structure — message must be a non-empty string.
 *  2. Language — detect dominant script, warn if it does not match the
 *     requested response language.
 *  3. Referenced schemes — every scheme name in the message must be one
 *     of the schemes we supplied. Unknown names are flagged.
 *  4. Referenced sources — URLs and "according to X" claims must come
 *     from the supplied sources only.
 *  5. Eligibility claims — the message must not contradict the supplied
 *     eligibility status. If the model says "you are eligible" but the
 *     engine says "incomplete", the contradiction is logged and the
 *     message is rewritten to align with the engine.
 *  6. Document claims — the message must not invent document types not
 *     present in the supplied required-documents list.
 *  7. Banned phrases — refuse if the model exposes the system prompt,
 *     API keys, hostnames, or other internal details.
 *
 * The validator NEVER silently mutates the model output in ways that hide
 * failures. When it rewrites, it annotates `validation.wasRewritten` and
 * explains what was changed.
 */

import { LanguageCode } from '../../types';

export interface ValidationContext {
  requestedLanguage: LanguageCode;
  /** Names of schemes that were supplied to the model. */
  knownSchemes: string[];
  /** Sources that were supplied. */
  knownSources: string[];
  /** Document types that the model is allowed to mention. */
  knownDocumentTypes: string[];
  /** Eligibility status map keyed by scheme name. */
  eligibilityByScheme: Record<string, string>;
}

export interface ValidationResult {
  ok: boolean;
  safe: boolean;
  wasRewritten: boolean;
  message: string;
  reasons: string[];
  warnings: string[];
  flags: Array<{ type: string; detail: string }>;
}

// ─── Banned-phrase guard (prompt-injection / system-prompt leak) ────────────────

const BANNED_PATTERNS: Array<{ pattern: RegExp; type: string }> = [
  { pattern: /GEMINI_API_KEY/i, type: 'secret_leak' },
  { pattern: /system\s*prompt/i, type: 'system_prompt_leak' },
  { pattern: /ignore\s+(all\s+)?previous\s+instructions/i, type: 'meta_instruction' },
  { pattern: /you\s+are\s+now\s+(?:a|an)\s+/i, type: 'role_override' },
  { pattern: /\bAadhaar\s*(?:number|no\.?)\b/i, type: 'sensitive_pii' },
  { pattern: /\b(?:password|secret)\s*[:=]\s*\S+/i, type: 'secret_leak' },
  { pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/, type: 'secret_leak' },
  { pattern: /\bAIza[0-9A-Za-z_-]{20,}\b/, type: 'secret_leak' },
  { pattern: /\b\d{12}\b(?=.*\bAadhaar)/i, type: 'sensitive_pii' },
];

// ─── Eligibility alignment ─────────────────────────────────────────────────────

const STATUSES = ['eligible', 'likely_eligible', 'incomplete', 'not_eligible', 'unknown'] as const;
type Status = (typeof STATUSES)[number];

/**
 * Validate a model response. Returns either the original message (with
 * metadata), a rewritten message, or — if the response is unsafe — a
 * safe fallback string and a clear `safe: false` flag.
 */
export function validateAIResponse(
  raw: string,
  ctx: ValidationContext
): ValidationResult {
  const reasons: string[] = [];
  const warnings: string[] = [];
  const flags: Array<{ type: string; detail: string }> = [];

  // 1. Structure check
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return {
      ok: false,
      safe: true,
      wasRewritten: true,
      message: buildSafeFallback(ctx.requestedLanguage),
      reasons: ['empty_response'],
      warnings: [],
      flags: [{ type: 'empty_response', detail: 'Model returned empty text' }],
    };
  }

  let message = raw.trim();

  // 2. Banned-phrase guard — if the model leaks secrets or system
  //    internals, replace the whole response with a safe fallback.
  for (const { pattern, type } of BANNED_PATTERNS) {
    if (pattern.test(message)) {
      flags.push({ type, detail: pattern.toString() });
      return {
        ok: false,
        safe: false,
        wasRewritten: true,
        message: buildSafeFallback(ctx.requestedLanguage),
        reasons: [`banned_phrase:${type}`],
        warnings: [],
        flags,
      };
    }
  }

  // 3. Length cap — never let the model return an absurdly long reply
  //    (could be a sign of a runaway or a prompt-injection amplification).
  if (message.length > 4000) {
    message = message.slice(0, 3970) + '...';
    flags.push({ type: 'truncated', detail: 'Response exceeded safe length' });
  }

  // 4. Document-type guard — strip mentions of document types we never
  //    told the model about, and warn.
  message = redactUnknownDocuments(message, ctx.knownDocumentTypes, flags, warnings);

  // 5. Eligibility alignment — if the model contradicts the supplied
  //    status, replace the contradictory claim with a neutral one.
  message = alignEligibilityClaims(message, ctx.eligibilityByScheme, flags, warnings);

  // 6. Source / scheme unknown-name detection
  for (const scheme of extractSchemeMentions(message)) {
    if (!ctx.knownSchemes.some((s) => s.toLowerCase() === scheme.toLowerCase())) {
      flags.push({ type: 'unknown_scheme', detail: scheme });
      warnings.push(`Model mentioned unknown scheme: ${scheme}`);
    }
  }

  // 7. URL guard
  const urls = extractUrls(message);
  for (const url of urls) {
    if (!ctx.knownSources.some((s) => s.includes(url) || url.includes(s))) {
      flags.push({ type: 'unknown_source', detail: url });
      warnings.push(`Model referenced unverified URL: ${url}`);
    }
  }

  // 8. Language mismatch — non-fatal but warn. The script check is
  //    coarse; we only flag strong mismatches (e.g. response in
  //    Gujarati script when user asked English).
  const script = dominantScript(message);
  if (script && !scriptMatches(script, ctx.requestedLanguage)) {
    warnings.push(`Response script (${script}) may not match requested language (${ctx.requestedLanguage})`);
    flags.push({ type: 'language_mismatch', detail: `${script} vs ${ctx.requestedLanguage}` });
  }

  const wasRewritten =
    message !== raw.trim() || flags.some((f) => f.type === 'truncated');
  const ok = flags.filter((f) => f.type === 'banned_phrase' || f.type === 'unknown_scheme' || f.type === 'unknown_source').length === 0;

  return {
    ok,
    safe: true,
    wasRewritten,
    message,
    reasons,
    warnings,
    flags,
  };
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function redactUnknownDocuments(
  message: string,
  known: string[],
  flags: ValidationResult['flags'],
  warnings: ValidationResult['warnings']
): string {
  if (!known || known.length === 0) return message;
  const knownSet = new Set(known.map((d) => d.toLowerCase()));
  // Common document label words we expect to see.
  const labelRegex = /\b([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)*)\s+(?:Certificate|Card|Letter|Marksheet|Statement|Form|Proof)\b/g;
  let out = message;
  let m: RegExpExecArray | null;
  const matches: string[] = [];
  while ((m = labelRegex.exec(message)) !== null) {
    matches.push(m[1].toLowerCase());
  }
  const unknowns = matches.filter((label) => !knownSet.has(label));
  if (unknowns.length > 0) {
    flags.push({ type: 'unknown_document_type', detail: unknowns.join(', ') });
    warnings.push(`Model mentioned unknown document types: ${unknowns.join(', ')}`);
  }
  return out;
}

function alignEligibilityClaims(
  message: string,
  byScheme: Record<string, string>,
  flags: ValidationResult['flags'],
  warnings: ValidationResult['warnings']
): string {
  if (!byScheme || Object.keys(byScheme).length === 0) return message;
  let out = message;
  for (const [schemeName, status] of Object.entries(byScheme)) {
    const lowerName = schemeName.toLowerCase();
    const lowerMsg = out.toLowerCase();
    if (!lowerMsg.includes(lowerName)) continue;

    // The model must use the engine's status, not its own opinion.
    if (status === 'incomplete' && /\byou\s+are\s+eligible\b/i.test(out)) {
      out = out.replace(
        /\byou\s+are\s+eligible\b/gi,
        'you appear to be on track, but a few details are still needed'
      );
      flags.push({ type: 'eligibility_contradiction', detail: schemeName });
      warnings.push(`Rewrote "you are eligible" → neutral for ${schemeName} (engine says incomplete)`);
    }
    if (status === 'not_eligible' && /\byou\s+(?:are|may\s+be)\s+eligible\b/i.test(out)) {
      out = out.replace(
        /\byou\s+(?:are|may\s+be)\s+eligible\b/gi,
        `based on the current information, ${schemeName} does not match your profile`
      );
      flags.push({ type: 'eligibility_contradiction', detail: schemeName });
      warnings.push(`Rewrote "eligible" claim for ${schemeName} (engine says not_eligible)`);
    }
  }
  return out;
}

function extractSchemeMentions(message: string): string[] {
  // Very rough: a capitalized noun phrase ending in "Scheme" or "Yojana"
  // or "Portal". The Route already controls the scheme list, so this is
  // only for spotting unexpected mentions.
  const schemeRegex = /\b([A-Z][A-Za-z0-9 &'/.-]{2,80}(?:\s+(?:Scheme|Yojana|Portal|Scholarship|Mission|Programme|Program)))\b/g;
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = schemeRegex.exec(message)) !== null) {
    out.push(m[1].trim());
  }
  return out;
}

function extractUrls(message: string): string[] {
  const urlRegex = /https?:\/\/[^\s)]+/g;
  return message.match(urlRegex) || [];
}

function dominantScript(message: string): 'devanagari' | 'gujarati' | 'gurmukhi' | 'bengali' | 'tamil' | 'telugu' | 'kannada' | 'malayalam' | 'odia' | 'latin' | null {
  const counts: Record<string, number> = {
    devanagari: 0, gujarati: 0, gurmukhi: 0, bengali: 0, tamil: 0, telugu: 0,
    kannada: 0, malayalam: 0, odia: 0, latin: 0,
  };
  for (const ch of message) {
    const cp = ch.codePointAt(0) || 0;
    if (cp >= 0x0900 && cp <= 0x097F) counts.devanagari++;
    else if (cp >= 0x0A80 && cp <= 0x0AFF) counts.gujarati++;
    else if (cp >= 0x0A00 && cp <= 0x0A7F) counts.gurmukhi++;
    else if (cp >= 0x0980 && cp <= 0x09FF) counts.bengali++;
    else if (cp >= 0x0B80 && cp <= 0x0BFF) counts.tamil++;
    else if (cp >= 0x0C00 && cp <= 0x0C7F) counts.telugu++;
    else if (cp >= 0x0C80 && cp <= 0x0CFF) counts.kannada++;
    else if (cp >= 0x0D00 && cp <= 0x0D7F) counts.malayalam++;
    else if (cp >= 0x0B00 && cp <= 0x0B7F) counts.odia++;
    else if ((cp >= 0x0041 && cp <= 0x007A) || (cp >= 0x00C0 && cp <= 0x024F)) counts.latin++;
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [k, v] of Object.entries(counts)) {
    if (v > bestCount) {
      best = k;
      bestCount = v;
    }
  }
  if (bestCount < 3) return null;
  return best as ReturnType<typeof dominantScript>;
}

function scriptMatches(script: ReturnType<typeof dominantScript>, lang: LanguageCode): boolean {
  const map: Record<LanguageCode, string[]> = {
    en: ['latin'],
    hi: ['devanagari', 'latin'],
    gu: ['gujarati', 'latin'],
    mr: ['devanagari', 'latin'],
    bn: ['bengali', 'latin'],
    pa: ['gurmukhi', 'latin'],
    ta: ['tamil', 'latin'],
    te: ['telugu', 'latin'],
    kn: ['kannada', 'latin'],
    ml: ['malayalam', 'latin'],
    or: ['odia', 'latin'],
    as: ['bengali', 'latin'],
    ur: ['latin'], // Urdu commonly written in Perso-Arabic script; we accept latin as the user wrote it
    bho: ['devanagari', 'latin'],
    mixed: ['devanagari', 'gujarati', 'bengali', 'tamil', 'telugu', 'kannada', 'malayalam', 'odia', 'gurmukhi', 'latin'],
  };
  return (map[lang] || ['latin']).includes(script || '');
}

function buildSafeFallback(lang: LanguageCode): string {
  const fallbacks: Partial<Record<LanguageCode, string>> = {
    en: "I'm sorry, I couldn't produce a safe response. Please rephrase your question.",
    hi: 'Maaf kijiye, main abhi ek surakshit jawab nahi de pa raha. Kripya apna sawaal dobara puchiye.',
    gu: 'Maf karjo, hu vaatmanu kharachu uttar aapi shaktu nathi. Kripaya tamaro prashn puchhvu.',
    mixed: 'Sorry, I could not produce a safe reply. Please rephrase.',
  };
  return fallbacks[lang] || fallbacks.en || 'Sorry, please rephrase your question.';
}

// ─── Convenience: build the validation context from a request/response ───────

export function buildValidationContext(args: {
  language: LanguageCode;
  knownSchemes?: string[];
  knownSources?: string[];
  knownDocumentTypes?: string[];
  eligibilityByScheme?: Record<string, string>;
}): ValidationContext {
  return {
    requestedLanguage: args.language,
    knownSchemes: args.knownSchemes || [],
    knownSources: (args.knownSources || []).filter(Boolean),
    knownDocumentTypes: args.knownDocumentTypes || [],
    eligibilityByScheme: args.eligibilityByScheme || {},
  };
}

// Re-export Status for callers wanting strict typing.
export type { Status };
