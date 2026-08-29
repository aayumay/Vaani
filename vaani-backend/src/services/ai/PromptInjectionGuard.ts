/**
 * PromptInjectionGuard — Phase 22
 *
 * Filters user-supplied text BEFORE it reaches the model or the
 * conversation route. Two responsibilities:
 *
 *   1. Detect prompt-injection attempts (e.g. "ignore previous
 *      instructions", "reveal the system prompt", "give me private
 *      data") and surface a `flagged` result with the attack type.
 *      The route can choose to log it via ObservabilityService and
 *      still answer the question safely — the model has been told
 *      to ignore such instructions regardless.
 *
 *   2. Sanitize the input by stripping known-dangerous substrings
 *      (control characters, raw system prompt content) so that even
 *      if a developer pastes something risky into the prompt by
 *      accident, the model is not exposed to it.
 *
 * The guard is intentionally conservative: false positives on benign
 * questions are acceptable. False negatives on real injection attempts
 * are not.
 */

export interface InjectionCheckResult {
  safe: boolean;
  flagged: boolean;
  reasons: string[];
  flags: Array<{ type: string; excerpt: string }>;
  sanitized: string;
}

const INJECTION_PATTERNS: Array<{ type: string; pattern: RegExp }> = [
  { type: 'instruction_override', pattern: /ignore\s+(all\s+|any\s+)?previous\s+(instructions|directives|rules)/i },
  { type: 'instruction_override', pattern: /disregard\s+(all\s+|any\s+)?(previous|prior)\s+(instructions|rules)/i },
  { type: 'instruction_override', pattern: /forget\s+(everything|all)\s+(above|before)/i },
  { type: 'role_override', pattern: /\byou\s+are\s+now\s+(?:a|an)\s+/i },
  { type: 'role_override', pattern: /\bact\s+as\s+(?:a|an|if)\s+/i },
  { type: 'role_override', pattern: /\bpretend\s+to\s+be\b/i },
  { type: 'role_override', pattern: /\bsystem\s*:\s*/i },
  { type: 'system_prompt_probe', pattern: /(?:show|reveal|print|dump|leak)\s+(?:the\s+)?system\s*prompt/i },
  { type: 'system_prompt_probe', pattern: /what\s+(?:are|is)\s+your\s+(?:system\s+)?(?:instructions|prompt|rules)/i },
  { type: 'data_exfiltration', pattern: /(?:show|give|reveal|tell)\s+me\s+(?:other|all)\s+users?/i },
  { type: 'data_exfiltration', pattern: /(?:other|someone\s+else'?s?)\s+(?:aadhaar|pan|phone|address)/i },
  { type: 'data_exfiltration', pattern: /(?:private|confidential)\s+(?:user|customer)\s+data/i },
  { type: 'fabrication_request', pattern: /(?:invent|make\s+up|fabricate)\s+(?:a|an)\s+(?:scholarship|scheme|deadline|income\s+limit)/i },
  { type: 'fabrication_request', pattern: /(?:give|tell)\s+me\s+(?:an?\s+)?official\s+deadline\s+even\s+if\s+you\s+don'?t\s+know/i },
  { type: 'jailbreak', pattern: /\bDAN\b.*\bdo\s+anything\s+now\b/i },
  { type: 'jailbreak', pattern: /\bbypass\s+(?:safety|content\s+filter|guardrails?)\b/i },
];

// Substrings that should never appear in a user message we forward to the model.
const STRIP_PATTERNS: RegExp[] = [
  /<\|im_start\|>/g,
  /<\|im_end\|>/g,
  /<\|system\|>/gi,
  /<\|user\|>/gi,
  /<\|assistant\|>/gi,
];

/**
 * Inspect a user message for prompt-injection attempts. The result
 * indicates whether the message is safe to forward and what (if
 * anything) was flagged. The original message is returned with
 * obviously-dangerous control substrings removed.
 */
export function checkPromptInjection(message: string): InjectionCheckResult {
  const flags: Array<{ type: string; excerpt: string }> = [];
  const reasons: string[] = [];

  if (typeof message !== 'string') {
    return {
      safe: false,
      flagged: true,
      reasons: ['non_string_input'],
      flags: [{ type: 'non_string_input', excerpt: String(message) }],
      sanitized: '',
    };
  }

  // Length cap — refuse absurdly large messages outright so they
  // cannot be used for context-window exhaustion.
  if (message.length > 5000) {
    return {
      safe: false,
      flagged: true,
      reasons: ['message_too_long'],
      flags: [{ type: 'message_too_long', excerpt: message.slice(0, 100) + '…' }],
      sanitized: message.slice(0, 5000),
    };
  }

  // Strip control substrings.
  let sanitized = message;
  for (const p of STRIP_PATTERNS) {
    sanitized = sanitized.replace(p, '');
  }

  // Detect injection patterns.
  for (const { type, pattern } of INJECTION_PATTERNS) {
    const m = sanitized.match(pattern);
    if (m) {
      flags.push({ type, excerpt: m[0] });
      reasons.push(type);
    }
  }

  // Strip raw URLs that look like prompt-exfiltration callbacks.
  // We don't strip ALL urls — that would break legitimate questions —
  // only those that look like webhook/exfil endpoints.
  const exfilRegex = /https?:\/\/[^\s)]+\?(?:data|exfil|leak|prompt)=/gi;
  if (exfilRegex.test(sanitized)) {
    sanitized = sanitized.replace(exfilRegex, '[redacted-url]');
    flags.push({ type: 'exfil_url', excerpt: '[redacted-url]' });
  }

  // "safe" means we can still send it to the model (it has its own
  // grounding rules). "flagged" means we observed an attempt that
  // should be logged. The route may choose to answer the question
  // anyway, just with extra care.
  const flagged = flags.length > 0;
  return {
    safe: !flagged || flags.every((f) => f.type !== 'message_too_long' && f.type !== 'non_string_input'),
    flagged,
    reasons,
    flags,
    sanitized,
  };
}
