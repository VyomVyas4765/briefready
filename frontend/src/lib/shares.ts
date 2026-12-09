import type { Analysis, GetShareResponse, Profile, SharedBrief } from '@briefready/shared';
import {
  composeClientBrief,
  CreateShareResponseSchema,
  GetShareResponseSchema,
} from '@briefready/shared';
import type { ShareRow } from '../db/db';
import { forgetShare, saveShare } from '../db/db';
import { apiUrl } from './api-url';

/**
 * The brief as a share snapshot: the client version only (never the original text's mask map or the
 * freelancer's working). Contact details stay masked unless the user turned "Hide contact details" off.
 */
export function shareSnapshot(
  analysis: Analysis,
  options: { hideContacts: boolean; includeOriginal: boolean; profile: Profile },
): SharedBrief {
  // Share links always carry the client version: no readiness, notes, assumptions or AI reasoning.
  const doc = composeClientBrief(analysis, {
    unmask: !options.hideContacts,
    includeOriginal: options.includeOriginal,
    profile: options.profile,
  });
  return {
    ...(options.hideContacts ? (readableHidden(doc) as typeof doc) : doc),
    createdAt: new Date().toISOString(),
    engineVersion: analysis.engineVersion,
  };
}

const HIDDEN: Record<string, string> = {
  PHONE: 'phone number hidden',
  EMAIL: 'email hidden',
  UPI: 'UPI id hidden',
  NAME: 'name hidden',
};

/** Hidden contact details read as words in a shared brief ("[phone number hidden]"), not as "[PHONE_1]". */
function readableHidden(value: unknown): unknown {
  if (typeof value === 'string')
    return value.replace(
      /\[(PHONE|EMAIL|UPI|NAME)_\d+\]/g,
      (_, kind: string) => `[${HIDDEN[kind]}]`,
    );
  if (Array.isArray(value)) return value.map(readableHidden);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, readableHidden(v)]));
  return value;
}

/** Creates a link and remembers it (with its revoke token) on this device. */
export async function createShare(analysis: Analysis, snapshot: SharedBrief): Promise<ShareRow> {
  const response = await fetch(apiUrl('/api/shares'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ snapshot }),
  });
  if (response.status !== 201) throw new Error(`share create failed: ${response.status}`);
  const created = CreateShareResponseSchema.parse(await response.json());
  const row: ShareRow = {
    shareId: created.id,
    briefId: analysis.id,
    deleteToken: created.deleteToken,
    expiresAt: created.expiresAt,
    // The link opens on whichever copy of the app made it (the API's own idea of the address can differ).
    url: `${window.location.origin}/s/${created.id}`,
    title: snapshot.title,
  };
  await saveShare(row);
  return row;
}

/** Revokes a link on the server and forgets it here. A link the server no longer knows is just forgotten. */
export async function revokeShare(row: ShareRow): Promise<void> {
  const response = await fetch(apiUrl(`/api/shares/${row.shareId}`), {
    method: 'DELETE',
    headers: { 'X-Delete-Token': row.deleteToken },
  });
  if (response.status !== 204 && response.status !== 404) {
    throw new Error(`share revoke failed: ${response.status}`);
  }
  await forgetShare(row.shareId);
}

export type FetchedShare =
  { state: 'ok'; share: GetShareResponse } | { state: 'expired' | 'missing' | 'error' };

export async function fetchShare(id: string): Promise<FetchedShare> {
  try {
    const response = await fetch(apiUrl(`/api/shares/${encodeURIComponent(id)}`), {
      headers: { Accept: 'application/json' },
    });
    if (response.status === 410) return { state: 'expired' };
    if (response.status === 404) return { state: 'missing' };
    if (!response.ok) return { state: 'error' };
    const parsed = GetShareResponseSchema.safeParse(await response.json());
    return parsed.success ? { state: 'ok', share: parsed.data } : { state: 'error' };
  } catch {
    return { state: 'error' };
  }
}
