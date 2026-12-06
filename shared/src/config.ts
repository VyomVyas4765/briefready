/** Engine configuration constants. Changes to thresholds are logged with their reason. */
export const ENGINE = {
  MAX_INPUT_CHARS: 12_000,
  MAX_CHAT_MESSAGES: 300,
  GAP_MAX_PHRASES: 6,
  GAP_READERS: 4,
  /**
   * Cosine similarity at or above which two reader interpretations mean the same thing. Calibrated on
   * data/clustering-calibration.json with gemini-embedding-001 (768 dims): 0.886 separates 18 of 20 pairs, and
   * the 2 misses (different numbers or time units) are handled by quantitiesDiffer().
   */
  GAP_TAU: 0.886,
  GAP_TAU_LEXICAL: 0.5,
  FUZZY_MIN: 0.9,
  OVERLAP_MIN: 0.34,
  MAX_VISIBLE_QUESTIONS: 7,
  RULES_FALLBACK_AFTER_MS: 8_000,
  CLIENT_MAX_WAIT_MS: 45_000,
  SHARE_TTL_DAYS: 7,
} as const;
