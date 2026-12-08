import type { Analysis } from '@briefready/shared';
import { AnalysisSchema } from '@briefready/shared';
import type { Dexie, EntityTable } from 'dexie';

/** One saved brief. The analysis is the whole document; the other columns are for listing and sorting. */
export interface BriefRow {
  id: string;
  updatedAt: string;
  title: string;
  projectType: string;
  band: Analysis['readiness']['band'];
  isSample: 0 | 1;
  analysis: Analysis;
}

/** A share link this device created (Stage 7), kept with its delete token so it can be revoked. */
export interface ShareRow {
  shareId: string;
  briefId: string;
  deleteToken: string;
  expiresAt: string;
}

export interface KvRow {
  key: string;
  value: unknown;
}

type BriefReadyDb = Dexie & {
  briefs: EntityTable<BriefRow, 'id'>;
  shares: EntityTable<ShareRow, 'shareId'>;
  kv: EntityTable<KvRow, 'key'>;
};

/** Used when IndexedDB is unavailable (some private-browsing modes): briefs last for the session only. */
const memory = new Map<string, BriefRow>();
let opening: Promise<BriefReadyDb | null> | null = null;

/**
 * Opens the database once, on first use. Dexie loads here rather than with the page, so it stays out of
 * the app's first download (docs/02 §11).
 */
function open(): Promise<BriefReadyDb | null> {
  opening ??= (async () => {
    try {
      const { Dexie } = await import('dexie');
      const db = new Dexie('briefready') as BriefReadyDb;
      db.version(1).stores({
        briefs: 'id, updatedAt',
        shares: 'shareId, briefId, expiresAt',
        kv: 'key',
      });
      await db.open();
      return db;
    } catch {
      return null;
    }
  })();
  return opening;
}

/** False once we know this browser can't store briefs (the app then shows a banner). */
export async function storageAvailable(): Promise<boolean> {
  return (await open()) !== null;
}

function rowFor(analysis: Analysis): BriefRow {
  return {
    id: analysis.id,
    updatedAt: analysis.updatedAt,
    title: analysis.title,
    projectType: analysis.projectTypes[0]?.id ?? 'other',
    band: analysis.readiness.band,
    isSample: analysis.isSample ? 1 : 0,
    analysis,
  };
}

export async function saveBrief(analysis: Analysis): Promise<void> {
  const store = await open();
  const row = rowFor(analysis);
  if (store) await store.briefs.put(row);
  else memory.set(row.id, row);
}

/** Reads a brief, validating it: a stored brief from an older or damaged version is treated as missing. */
export async function getBrief(id: string): Promise<Analysis | null> {
  const store = await open();
  const row = store ? await store.briefs.get(id) : memory.get(id);
  if (!row) return null;
  const parsed = AnalysisSchema.safeParse(row.analysis);
  return parsed.success ? parsed.data : null;
}

/** The most recently changed briefs, newest first, without the full documents' validation cost. */
export async function recentBriefs(limit: number): Promise<BriefRow[]> {
  const store = await open();
  const rows = store
    ? await store.briefs.orderBy('updatedAt').reverse().limit(limit).toArray()
    : [...memory.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit);
  return rows;
}

export async function deleteBrief(id: string): Promise<void> {
  const store = await open();
  if (store) await store.briefs.delete(id);
  else memory.delete(id);
}
