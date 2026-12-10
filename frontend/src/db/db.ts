import type { Analysis } from '@briefready/shared';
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
  url: string;
  title: string;
}

/** A brief's voice note or screenshots: kept on this device only, to play or show beside the transcript. */
export interface MediaRow {
  /** The brief's id. */
  id: string;
  kind: 'audio' | 'images';
  files: { blob: Blob; type: string; name: string }[];
}

export interface KvRow {
  key: string;
  value: unknown;
}

type BriefReadyDb = Dexie & {
  briefs: EntityTable<BriefRow, 'id'>;
  shares: EntityTable<ShareRow, 'shareId'>;
  kv: EntityTable<KvRow, 'key'>;
  media: EntityTable<MediaRow, 'id'>;
};

/** Used when IndexedDB is unavailable (some private-browsing modes): briefs last for the session only. */
const memory = new Map<string, BriefRow>();
const memoryShares = new Map<string, ShareRow>();
const memoryMedia = new Map<string, MediaRow>();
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
      // Round 3: voice notes and screenshots, by brief.
      db.version(2).stores({ media: 'id' });
      await db.open();
      return db;
    } catch {
      return null;
    }
  })();
  return opening;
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
  const { AnalysisSchema } = await import('@briefready/shared/schemas');
  const parsed = AnalysisSchema.safeParse(row.analysis);
  return parsed.success ? parsed.data : null;
}

/** The most recently changed briefs, newest first, without the full documents' validation cost. */
export async function recentBriefs(limit?: number): Promise<BriefRow[]> {
  const store = await open();
  if (!store) {
    const rows = [...memory.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return limit === undefined ? rows : rows.slice(0, limit);
  }
  const newest = store.briefs.orderBy('updatedAt').reverse();
  // No limit means all of them (IndexedDB rejects a huge numeric limit).
  return limit === undefined ? newest.toArray() : newest.limit(limit).toArray();
}

export async function deleteBrief(id: string): Promise<void> {
  const store = await open();
  if (store) await Promise.all([store.briefs.delete(id), store.media.delete(id)]);
  else {
    memory.delete(id);
    memoryMedia.delete(id);
  }
}

// ── Voice notes and screenshots (this device only) ──────────────────────────

export async function saveMedia(row: MediaRow): Promise<void> {
  const store = await open();
  if (store) await store.media.put(row);
  else memoryMedia.set(row.id, row);
}

export async function getMedia(id: string): Promise<MediaRow | undefined> {
  const store = await open();
  return store ? store.media.get(id) : memoryMedia.get(id);
}

/** Every saved brief, newest first (My briefs filters and sorts these in memory: a device holds few). */
export async function allBriefs(): Promise<BriefRow[]> {
  return recentBriefs();
}

// ── Share links this device created ─────────────────────────────────────────

export async function saveShare(row: ShareRow): Promise<void> {
  const store = await open();
  if (store) await store.shares.put(row);
  else memoryShares.set(row.shareId, row);
}

/** Links still valid, newest expiry first; optionally only one brief's. */
export async function activeShares(briefId?: string): Promise<ShareRow[]> {
  const store = await open();
  const rows = store ? await store.shares.toArray() : [...memoryShares.values()];
  const now = new Date().toISOString();
  return rows
    .filter((row) => row.expiresAt > now && (!briefId || row.briefId === briefId))
    .sort((a, b) => b.expiresAt.localeCompare(a.expiresAt));
}

export async function forgetShare(shareId: string): Promise<void> {
  const store = await open();
  if (store) await store.shares.delete(shareId);
  else memoryShares.delete(shareId);
}

/** "Delete all my data": every brief, link record and stored value on this device. */
export async function clearAllData(): Promise<void> {
  const store = await open();
  if (store) {
    await Promise.all([
      store.briefs.clear(),
      store.shares.clear(),
      store.kv.clear(),
      store.media.clear(),
    ]);
  }
  memory.clear();
  memoryShares.clear();
  memoryMedia.clear();
}
