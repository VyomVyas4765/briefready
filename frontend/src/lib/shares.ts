import type { Analysis, GetShareResponse, Profile, SharedBrief } from '@briefready/shared';
import {
  composeBrief,
  CreateShareResponseSchema,
  GetShareResponseSchema,
} from '@briefready/shared';
import type { ShareRow } from '../db/db';
import { forgetShare, saveShare } from '../db/db';
import { apiUrl } from './api-url';

/**
 * The brief as a share snapshot: the composed document only (never the original text's mask map). Contact
 * details stay masked unless the user turned "Hide contact details" off.
 */
export function shareSnapshot(
  analysis: Analysis,
  options: { hideContacts: boolean; includeOriginal: boolean; profile: Profile },
): SharedBrief {
  return {
    ...composeBrief(analysis, {
      unmask: !options.hideContacts,
      includeOriginal: options.includeOriginal,
      profile: options.profile,
    }),
    createdAt: new Date().toISOString(),
    engineVersion: analysis.engineVersion,
  };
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
