import type { Analysis, FeedbackRequest, FlagType, Point } from '@briefready/shared';
import { useBriefStore } from '../state/briefStore';
import { apiUrl } from './api-url';

/** The lexicon id of a loaded word from its flag id ("lw-modern-12" → "modern"). */
export const loadedWordId = (hitId: string) => hitId.replace(/^lw-/, '').replace(/-\d+$/, '');

/** Which coaching tip an Unclear point gets. */
export function flagTypeOf(point: Point, analysis: Pick<Analysis, 'aids'>): FlagType {
  if (point.flags.includes('contradiction')) return 'contradiction';
  if (/^Wants it like .+ \(which part isn't said\)$/.test(point.statement)) return 'like_ref';
  const phrase = point.ambiguity?.phrase.toLowerCase();
  if (phrase && analysis.aids.loadedWords.some((hit) => hit.term.toLowerCase() === phrase)) {
    return 'loaded_word';
  }
  return 'unclear_phrase';
}

/**
 * "Not useful": hides the flag in this brief and counts it, anonymously, for tuning (the type and, for a
 * loaded word, its lexicon id; never the client's words). Returns the Undo.
 */
export function markNotUseful(flagId: string, feedback: FeedbackRequest): () => void {
  const store = useBriefStore.getState();
  store.transform((a) => ({ ...a, hiddenFlags: [...new Set([...(a.hiddenFlags ?? []), flagId])] }));
  void fetch(apiUrl('/api/feedback'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(feedback),
    keepalive: true,
  }).catch(() => undefined);
  const briefId = store.analysis?.id;
  return () => {
    if (useBriefStore.getState().analysis?.id !== briefId) return;
    useBriefStore.getState().transform((a) => ({
      ...a,
      hiddenFlags: (a.hiddenFlags ?? []).filter((id) => id !== flagId),
    }));
  };
}
