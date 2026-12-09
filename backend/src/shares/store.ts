/**
 * Where share links live. MongoDB in production (one collection, a TTL index deletes each link, with any
 * answers the client sent, when it expires); an in-memory store for tests. Only the composed brief and the
 * client's (masked) answers are stored, never the original text, and only a SHA-256 hash of the delete token.
 */
import { createHash } from 'node:crypto';
import { MongoClient, type Collection } from 'mongodb';
import type { ShareAnswer, SharedBrief } from '@briefready/shared';
import type { Logger } from '../logger';

export interface ShareRecord {
  _id: string;
  snapshot: SharedBrief;
  deleteTokenHash: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt?: Date;
  /** The client's latest answers to the brief's questions. */
  replies?: StoredReplies;
}

export interface StoredReplies {
  answers: ShareAnswer[];
  updatedAt: Date;
}

export interface ShareStore {
  create(record: ShareRecord): Promise<void>;
  get(id: string): Promise<ShareRecord | null>;
  revoke(id: string, at: Date): Promise<void>;
  /** Replaces the link's answers (the client sends the whole set each time). */
  setReplies(id: string, replies: StoredReplies): Promise<void>;
  getReplies(id: string): Promise<StoredReplies | null>;
}

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function memoryShareStore(): ShareStore {
  const records = new Map<string, ShareRecord>();
  return {
    create: async (record) => {
      records.set(record._id, structuredClone(record));
    },
    get: async (id) => {
      const record = records.get(id);
      return record ? structuredClone(record) : null;
    },
    revoke: async (id, at) => {
      const record = records.get(id);
      if (record) record.revokedAt = at;
    },
    setReplies: async (id, replies) => {
      const record = records.get(id);
      if (record) record.replies = structuredClone(replies);
    },
    getReplies: async (id) => {
      const replies = records.get(id)?.replies;
      return replies ? structuredClone(replies) : null;
    },
  };
}

/**
 * Connects lazily on first use (the API starts even if the database is slow or down; only share links are
 * affected), and makes sure the TTL index exists.
 */
export function mongoShareStore(uri: string, logger: Logger): ShareStore {
  let ready: Promise<Collection<ShareRecord>> | null = null;
  const collection = () => {
    ready ??= (async () => {
      const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8_000, maxPoolSize: 5 });
      await client.connect();
      const shares = client.db().collection<ShareRecord>('shares');
      await shares.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expires' });
      logger.info('share store connected');
      return shares;
    })().catch((error: unknown) => {
      ready = null; // try again on the next request
      throw error;
    });
    return ready;
  };
  return {
    create: async (record) => {
      await (await collection()).insertOne(record);
    },
    get: async (id) => (await collection()).findOne({ _id: id }),
    revoke: async (id, at) => {
      await (await collection()).updateOne({ _id: id }, { $set: { revokedAt: at } });
    },
    setReplies: async (id, replies) => {
      await (await collection()).updateOne({ _id: id }, { $set: { replies } });
    },
    getReplies: async (id) =>
      (await (await collection()).findOne({ _id: id }, { projection: { replies: 1 } }))?.replies ??
      null,
  };
}
