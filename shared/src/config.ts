/** Engine configuration constants. Changes to thresholds are logged with their reason. */
export const ENGINE = {
  MAX_INPUT_CHARS: 12_000,
  MAX_CHAT_MESSAGES: 300,
  GAP_MAX_PHRASES: 6,
  GAP_READERS: 4,
  /** Clustering threshold for embeddings; to be tuned with the calibration pairs. */
  GAP_TAU: 0.85,
  GAP_TAU_LEXICAL: 0.5,
  FUZZY_MIN: 0.9,
  OVERLAP_MIN: 0.34,
  MAX_VISIBLE_QUESTIONS: 7,
  RULES_FALLBACK_AFTER_MS: 8_000,
  CLIENT_MAX_WAIT_MS: 45_000,
  SHARE_TTL_DAYS: 7,
} as const;
