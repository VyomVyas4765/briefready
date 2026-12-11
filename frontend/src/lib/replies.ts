import type { Analysis, AnswersResponse, Change, Reply } from '@briefready/shared';
import { applyReplies, toReplies, undoChange } from '@briefready/shared';
import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { activeShares } from '../db/db';
import { useBriefStore } from '../state/briefStore';
import { fetchAnswers, LINKS_CHANGED } from './shares';

/** How often an open brief checks its links for new answers. */
export const ANSWER_CHECK_MS = 30_000;

export interface LinkAnswers {
  shareId: string;
  answers: AnswersResponse;
}

export interface ClientAnswers {
  /** The latest answer to each question, across this brief's links. */
  replies: Reply[];
  /** Answers not applied (or skipped) yet. */
  pending: Reply[];
  /** "Answered 5 of 7", from the link answered most recently. */
  answered: number;
  total: number;
  latestAt?: string;
}

/**
 * Made-up client answers for the guided tour, by brief id: shown like answers through a share link, but they
 * exist only on this page (never stored or sent).
 */
const useSimulated = create<Record<string, LinkAnswers>>(() => ({}));

/** Sets (or, with null, removes) the tour's made-up answers for a brief. */
export function simulateAnswers(briefId: string, link: LinkAnswers | null): void {
  useSimulated.setState(
    (all) =>
      link
        ? { ...all, [briefId]: link }
        : Object.fromEntries(Object.entries(all).filter(([id]) => id !== briefId)),
    true,
  );
}

/** Applies the client's answers to the open brief, in order; returns what each one changed. */
export function applyClientReplies(replies: readonly Reply[]): Change[] {
  let changes: Change[] = [];
  useBriefStore.getState().transform((analysis) => {
    const applied = applyReplies(analysis, replies);
    changes = applied.changes;
    return applied.analysis;
  });
  return changes;
}

/**
 * Undoes applied answers (newest first); a later answer that changed the same points goes with it. Does
 * nothing once another brief is open (an Undo toast can outlive the page).
 */
export function undoClientChanges(changeIds: readonly string[]): void {
  const store = useBriefStore.getState();
  const known = new Set(store.analysis?.changes?.map((c) => c.id));
  const ids = changeIds.filter((id) => known.has(id));
  if (!ids.length) return;
  store.transform((analysis) => [...ids].reverse().reduce(undoChange, analysis));
}

/** What the client has sent, set against what this brief already applied or skipped. */
export function clientAnswers(
  analysis: Pick<Analysis, 'input' | 'skippedReplies'>,
  links: readonly LinkAnswers[],
): ClientAnswers {
  const latest = new Map<string, Reply>();
  for (const link of links) {
    for (const reply of toReplies(link.shareId, link.answers.answers)) {
      const current = latest.get(reply.questionId);
      if (!current || current.at < reply.at) latest.set(reply.questionId, reply);
    }
  }
  const replies = [...latest.values()].sort((a, b) => a.at.localeCompare(b.at));
  const done = new Set([
    ...(analysis.input.replies ?? []).map((r) => r.id),
    ...(analysis.skippedReplies ?? []),
  ]);
  const newest = [...links]
    .filter((link) => link.answers.updatedAt)
    .sort((a, b) => b.answers.updatedAt!.localeCompare(a.answers.updatedAt!))[0];
  const latestAt = replies.at(-1)?.at;
  return {
    replies,
    pending: replies.filter((reply) => !done.has(reply.id)),
    answered: newest?.answers.answers.length ?? 0,
    total: newest?.answers.questions ?? 0,
    ...(latestAt ? { latestAt } : {}),
  };
}

/**
 * The answers sent through this brief's links: checked when the brief opens, when the tab comes back into
 * view, and every 30 seconds while it's open. Only links this device made can be read (each needs its token).
 */
export function useLinkAnswers(briefId: string | undefined, enabled = true): LinkAnswers[] {
  // Kept with the brief they belong to, so another brief never shows them while its own load.
  const [state, setState] = useState<{ briefId?: string; links: LinkAnswers[] }>({ links: [] });
  useEffect(() => {
    if (!briefId || !enabled) return;
    let alive = true;
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        const rows = await activeShares(briefId);
        const results = await Promise.all(
          rows.map(async (row) => ({ shareId: row.shareId, answers: await fetchAnswers(row) })),
        );
        const found = results.filter((r): r is LinkAnswers => r.answers !== null);
        // Keep what we had if every check failed (offline, server waking up).
        if (alive && (found.length || !rows.length)) setState({ briefId, links: found });
      } finally {
        busy = false;
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), ANSWER_CHECK_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };
    // A link made in the share dialog starts being checked straight away.
    const onShared = () => void check();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    window.addEventListener(LINKS_CHANGED, onShared);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener(LINKS_CHANGED, onShared);
    };
  }, [briefId, enabled]);
  const simulated = useSimulated((all) => (briefId ? all[briefId] : undefined));
  const links = enabled && state.briefId === briefId ? state.links : NONE;
  return useMemo(
    () => (simulated && enabled ? [...links, simulated] : links),
    [links, simulated, enabled],
  );
}

const NONE: LinkAnswers[] = [];
