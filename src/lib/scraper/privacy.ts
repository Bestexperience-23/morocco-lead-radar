/**
 * Ensures only public business metadata is retained and sensitive personal/financial
 * identifiers (Moroccan CIN, bank RIB/IBAN, card sequences, auth tokens) are stripped
 * before persisting snippets or sending text to AI providers.
 */

const SENSITIVE_PATTERNS: readonly { regex: RegExp; replacement: string }[] = [
  // Moroccan IBAN / RIB (MA64... or 24-digit RIB)
  {
    regex: /\bMA\d{2}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{2}\b/gi,
    replacement: "[REDACTED_IBAN]"
  },
  {
    regex: /\b\d{3}[\s-]?\d{3}[\s-]?\d{16}[\s-]?\d{2}\b/g,
    replacement: "[REDACTED_RIB]"
  },
  // Potential payment card numbers (13-19 digits with optional spaces/dashes)
  {
    regex: /\b(?:\d[ -]*?){13,19}\b/g,
    replacement: "[REDACTED_NUMBER]"
  },
  // Moroccan National ID (CNIE) pattern: 1-2 uppercase letters + 5-7 digits (avoid matching postal/street codes cautiously)
  {
    regex: /\b(?:CIN|CNIE|C\.I\.N)\s*[:#-]?\s*[A-Z]{1,2}\d{5,7}\b/gi,
    replacement: "[REDACTED_ID]"
  },
  // Query parameter tokens / secrets
  {
    regex: /(^|[?&\s])((?:token|api_key|apikey|secret|password|auth|session)=)[^&\s]+/gi,
    replacement: "$1$2[REDACTED]"
  }
];

export function sanitizePublicText(input: string, maxLength = 3500): string {
  let clean = input.replace(/\s+/g, " ").trim();
  for (const rule of SENSITIVE_PATTERNS) {
    clean = clean.replace(rule.regex, rule.replacement);
  }
  if (clean.length > maxLength) {
    return `${clean.slice(0, maxLength)}...`;
  }
  return clean;
}
