/**
 * The Trust report's data: eval runs posted by CI (the last 100 are kept) and the anonymous "Not useful"
 * counts per flag type. MongoDB in production, memory in tests. Neither holds any user's text.
 */
import { MongoClient, type Collection } from 'mongodb';
import type { FeedbackCount, FeedbackRequest, TrustRun } from '@briefready/shared';
import type { Logger } from '../logger';

export const KEEP_RUNS = 100;

export interface TrustStore {
  addRun(run: TrustRun): Promise<void>;
  /** Newest first. */
  runs(limit: number): Promise<TrustRun[]>;
  addFeedback(feedback: FeedbackRequest): Promise<void>;
  feedback(): Promise<FeedbackCount[]>;
}

const key = (f: FeedbackRequest) => `${f.flagType}|${f.lexiconTermId ?? ''}`;
const byCount = (a: FeedbackCount, b: FeedbackCount) => b.count - a.count;

export function memoryTrustStore(): TrustStore {
  let runs: TrustRun[] = [];
  const counts = new Map<string, FeedbackCount>();
  return {
    addRun: async (run) => {
      runs = [structuredClone(run), ...runs]
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, KEEP_RUNS);
    },
    runs: async (limit) => structuredClone(runs.slice(0, limit)),
    addFeedback: async (feedback) => {
      const current = counts.get(key(feedback));
      counts.set(key(feedback), { ...feedback, count: (current?.count ?? 0) + 1 });
    },
    feedback: async () => [...counts.values()].sort(byCount),
  };
}

interface RunDoc extends Omit<TrustRun, 'at'> {
  at: Date;
}
interface FeedbackDoc {
  flagType: FeedbackRequest['flagType'];
  lexiconTermId: string | null;
  count: number;
}

/** Connects lazily on first use, like the share links (the API starts even if the database is slow). */
export function mongoTrustStore(uri: string, logger: Logger): TrustStore {
  let ready: Promise<{ runs: Collection<RunDoc>; feedback: Collection<FeedbackDoc> }> | null = null;
  const collections = () => {
    ready ??= (async () => {
      const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8_000, maxPoolSize: 3 });
      await client.connect();
      const db = client.db();
      const runs = db.collection<RunDoc>('trustRuns');
      const feedback = db.collection<FeedbackDoc>('feedback');
      await runs.createIndex({ at: -1 }, { name: 'newest' });
      await feedback.createIndex({ flagType: 1, lexiconTermId: 1 }, { unique: true, name: 'flag' });
      logger.info('trust store connected');
      return { runs, feedback };
    })().catch((error: unknown) => {
      ready = null;
      throw error;
    });
    return ready;
  };
  return {
    addRun: async (run) => {
      const { runs } = await collections();
      await runs.insertOne({ ...run, at: new Date(run.at) });
      // Keep the newest 100.
      const oldest = await runs
        .find({}, { projection: { at: 1 } })
        .sort({ at: -1 })
        .skip(KEEP_RUNS - 1)
        .limit(1)
        .next();
      if (oldest) await runs.deleteMany({ at: { $lt: oldest.at } });
    },
    runs: async (limit) => {
      const { runs } = await collections();
      const docs = await runs
        .find({}, { projection: { _id: 0 } })
        .sort({ at: -1 })
        .limit(limit)
        .toArray();
      return docs.map((doc) => ({ ...doc, at: doc.at.toISOString() }));
    },
    addFeedback: async (f) => {
      const { feedback } = await collections();
      await feedback.updateOne(
        { flagType: f.flagType, lexiconTermId: f.lexiconTermId ?? null },
        { $inc: { count: 1 } },
        { upsert: true },
      );
    },
    feedback: async () => {
      const { feedback } = await collections();
      const docs = await feedback.find({}, { projection: { _id: 0 } }).toArray();
      return docs
        .map(({ flagType, lexiconTermId, count }) => ({
          flagType,
          count,
          ...(lexiconTermId ? { lexiconTermId } : {}),
        }))
        .sort(byCount);
    },
  };
}
