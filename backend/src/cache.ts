/**
 * In-memory caches (never written to disk): finished analyses of masked text, and embeddings. Both expire
 * after 24 hours.
 */
import type { Analysis } from '@briefready/shared';
import { LRUCache } from 'lru-cache';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface Caches {
  analysisCache: LRUCache<string, Analysis>;
  embeddingCache: LRUCache<string, number[]>;
}

export function createCaches(): Caches {
  return {
    analysisCache: new LRUCache<string, Analysis>({ max: 500, ttl: DAY_MS }),
    embeddingCache: new LRUCache<string, number[]>({ max: 5_000, ttl: DAY_MS }),
  };
}
