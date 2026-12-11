import type {
  Analysis,
  AnswersResponse,
  BriefLocale,
  GetShareResponse,
  Profile,
  ShareAnswerInput,
  SharedBrief,
} from '@briefready/shared';
import {
  AnswersResponseSchema,
  composeClientBrief,
  CreateShareResponseSchema,
  GetShareResponseSchema,
  mask,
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
  options: {
    hideContacts: boolean;
    includeOriginal: boolean;
    profile: Profile;
    /** The client version's language (Settings → Client copy language). */
    locale?: BriefLocale;
  },
): SharedBrief {
  // Share links always carry the client version: no readiness, notes, assumptions or AI reasoning.
  const doc = composeClientBrief(analysis, {
    unmask: !options.hideContacts,
    includeOriginal: options.includeOriginal,
    profile: options.profile,
    ...(options.locale ? { locale: options.locale } : {}),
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
export function readableHidden(value: unknown): unknown {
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

/** Fired when this device makes or revokes a link (an open brief starts or stops checking it for answers). */
export const LINKS_CHANGED = 'briefready:links-changed';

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
  window.dispatchEvent(new Event(LINKS_CHANGED));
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
  window.dispatchEvent(new Event(LINKS_CHANGED));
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

// ── The client's answers ────────────────────────────────────────────────────

export type SendResult = { state: 'sent'; answers: AnswersResponse } | { state: SendFailure };
export type SendFailure = 'expired' | 'missing' | 'limited' | 'error';

/**
 * The client's page sends its answers (the whole set; it replaces any sent before). Contact details are
 * hidden in the browser first, as words ("[phone number hidden]"), so nothing personal leaves the device and
 * nothing reads like the freelancer's own masked details.
 */
export async function sendAnswers(
  shareId: string,
  answers: readonly ShareAnswerInput[],
): Promise<SendResult> {
  const hidden = answers.map((answer) => ({
    ...answer,
    text: readableHidden(mask(answer.text).masked) as string,
  }));
  try {
    const response = await fetch(apiUrl(`/api/shares/${encodeURIComponent(shareId)}/replies`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ answers: hidden }),
    });
    if (response.status === 410) return { state: 'expired' };
    if (response.status === 404) return { state: 'missing' };
    if (response.status === 429) return { state: 'limited' };
    if (!response.ok) return { state: 'error' };
    const parsed = AnswersResponseSchema.safeParse(await response.json());
    return parsed.success ? { state: 'sent', answers: parsed.data } : { state: 'error' };
  } catch {
    return { state: 'error' };
  }
}

/**
 * The answers sent through one of this device's links (read with its delete token). Null when they can't be
 * read right now; a link the server no longer has (expired and deleted) is forgotten here.
 */
export async function fetchAnswers(row: ShareRow): Promise<AnswersResponse | null> {
  try {
    const response = await fetch(apiUrl(`/api/shares/${encodeURIComponent(row.shareId)}/replies`), {
      headers: { Accept: 'application/json', 'X-Delete-Token': row.deleteToken },
    });
    if (response.status === 404) {
      await forgetShare(row.shareId);
      return null;
    }
    if (!response.ok) return null;
    const parsed = AnswersResponseSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
