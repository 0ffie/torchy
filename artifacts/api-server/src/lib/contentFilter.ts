/**
 * Server-side content filter for user-generated text.
 *
 * Apple Guideline 1.2 requires filtering of objectionable content before it
 * is published. This module checks text against two tiers:
 *
 *   BLOCKED  – clearly violating; content must be rejected outright.
 *   FLAGGED  – borderline; content may be allowed but is queued for review.
 *
 * The actual word lists are intentionally not exposed to end users.
 * They must never be serialised into API responses.
 */

export type FilterResult =
  | { ok: true }
  | { blocked: true; userMessage: string }
  | { flagged: true; userMessage: null };

// ── Internal lists ────────────────────────────────────────────────────────────
// These patterns are intentionally not exported.

/** Patterns that immediately block the content from being posted. */
const BLOCKED_PATTERNS: RegExp[] = [
  // Severe sexual content
  /\bf+u+c+k+\b/i,
  /\bc+u+n+t+\b/i,
  /\bporn(ography)?\b/i,
  /\bsex(ual)?\s+(explicit|offer|service|work)\b/i,
  /\bprostitut(e|ion)\b/i,
  /\bescort\s+service\b/i,
  // Threats and violence
  /\bi('ll| will| am going to)\s+(kill|murder|hurt|harm|attack|shoot)\s+(you|u|him|her|them)\b/i,
  /\bkill\s+(yourself|urself)\b/i,
  /\bdie\s+(bitch|bastard|asshole|idiot)\b/i,
  // Hate speech and discriminatory slurs (major slurs; list kept minimal and intentionally opaque)
  /\bn[i1]+gg[ae3]r/i,
  /\bk[i1]+k[e3]\b/i,
  /\bsp[i1]+[ck]k?\b/i,
  /\bch[i1]+nk\b/i,
  /\bfagg?[o0]t/i,
  // Scam / fraud patterns
  /\b(send|wire|transfer)\s+\$?\d+\s+(to|via)\s+(bitcoin|crypto|western\s+union|moneygram)\b/i,
  /\byou\s+(won|win|have\s+won)\s+(a\s+prize|lottery|jackpot)/i,
  /\bclick\s+(here|this\s+link)\s+to\s+(claim|collect|receive)\b/i,
  // Sharing private information prompts
  /\b(send|give|share)\s+(me\s+)?your\s+(ssn|social\s+security|passport|bank\s+account|credit\s+card\s+number|cvv)\b/i,
];

/** Patterns that flag content for moderator review but do not block immediately. */
const FLAGGED_PATTERNS: RegExp[] = [
  /\bwtf\b/i,
  /\bshut\s+up\b/i,
  /\bstupid\b/i,
  /\bidiot\b/i,
  /\basshole\b/i,
  /\bbitch\b/i,
  /\bbullshit\b/i,
  /\bcash\s+(only|app|me)\b/i,
  /\bvenmo|zelle\b/i,
  /\bcontact\s+me\s+(off(line)?|outside|direct)/i,
  /\bwhatsapp\s+me\b/i,
  /\bpersonal\s+number\b/i,
];

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Returns whether the given text is OK, blocked, or flagged.
 *
 * Only call this for user-generated text that will be stored or shown to
 * other users. Do not call it for system or admin content.
 */
export function filterContent(text: string | null | undefined): FilterResult {
  if (!text || text.trim().length === 0) return { ok: true };

  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(text)) {
      return {
        blocked: true,
        userMessage:
          "This content may violate Torchy's Community Guidelines. Please edit it and try again.",
      };
    }
  }

  for (const pattern of FLAGGED_PATTERNS) {
    if (pattern.test(text)) {
      return { flagged: true, userMessage: null };
    }
  }

  return { ok: true };
}

/**
 * Returns true if the content is outright blocked.
 * Convenience wrapper for places that only need a boolean gate.
 */
export function isContentBlocked(text: string | null | undefined): boolean {
  const result = filterContent(text);
  return "blocked" in result;
}
