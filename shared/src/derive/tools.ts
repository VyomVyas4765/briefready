/** Brief tools derived from the points: materials, readiness, draft sitemap, checklist and title. */
import { contentWords, findAll } from '../text/terms';
import { deliverableLabel, isHedged } from '../text/wording';
import type { ChecklistItem, Material, Point, Question, Readiness, SitemapNode } from '../types';
import { slotStates, type DeriveContext } from './context';

// ── What the client needs to send ────────────────────────────────────────────

export function deriveMaterials(
  points: readonly Point[],
  ctx: DeriveContext,
  previous: readonly Material[] = [],
): Material[] {
  const states = slotStates(points);
  const materials: Material[] = [];
  for (const slotId of ctx.slotOrder) {
    const slot = ctx.maps.slots[slotId];
    if (!slot?.materials?.length) continue;
    if (ctx.tierOf.get(slotId) === 'extra' && !states.has(slotId)) continue;
    const slotPoints = points.filter(
      (point) => point.slotId === slotId && point.status === 'confirmed',
    );
    const derived: Material['state'] = slotPoints.some(
      (point) => point.kind === 'exclusion' && /client will provide/i.test(point.statement),
    )
      ? 'client_will_send'
      : slotPoints.some((point) => point.kind === 'inclusion')
        ? 'freelancer_provides'
        : 'needed';
    slot.materials.forEach((label, index) => {
      const id = `mat-${slotId}-${index}`;
      // A state the user set by hand is kept.
      const earlier = previous.find((material) => material.id === id);
      materials.push({ id, label, slotId, state: earlier?.state ?? derived });
    });
  }
  return materials;
}

// ── Readiness ────────────────────────────────────────────────────────────────

function coverageScore(
  states: Map<string, 'confirmed' | 'unclear' | 'missing'>,
  relevant: readonly string[],
  ctx: DeriveContext,
  contradictions: number,
): number {
  let total = 0;
  let covered = 0;
  for (const slotId of relevant) {
    const weight = ctx.maps.slots[slotId]?.weight ?? 2;
    total += weight;
    const state = states.get(slotId);
    if (state === 'confirmed') covered += weight;
    else if (state === 'unclear') covered += 0.5 * weight;
  }
  const coverage = total ? covered / total : 0;
  return Math.max(0, Math.min(100, Math.round(100 * coverage) - 10 * Math.min(contradictions, 3)));
}

/** Core decisions of this weight are the top priorities: without them, nobody can quote. */
const TOP_WEIGHT = 5;

/**
 * Readiness = weighted coverage of the relevant slots (core slots, plus extra slots that are mentioned),
 * minus 10 per contradiction (max 3). Assumptions count as not confirmed.
 * The band is "almost" or "ready" only when every top-priority core decision (budget, deadline, pages…) is at
 * least mentioned: details elsewhere can't make up for a missing budget.
 */
export function deriveReadiness(args: {
  points: readonly Point[];
  ctx: DeriveContext;
  contradictions: number;
  questions: readonly Question[];
  dismissed: ReadonlySet<string>;
  isProjectRequest: boolean;
}): Readiness {
  if (!args.isProjectRequest) return { score: null, band: 'not_applicable', drivers: [] };
  const { ctx } = args;
  const states = new Map<string, 'confirmed' | 'unclear' | 'missing'>(slotStates(args.points));
  const relevant = ctx.slotOrder.filter(
    (slotId) =>
      !args.dismissed.has(slotId) && (ctx.tierOf.get(slotId) === 'core' || states.has(slotId)),
  );
  const score = coverageScore(states, relevant, ctx, args.contradictions);
  const topMissing = relevant.some((slotId) => {
    const state = states.get(slotId);
    return (
      ctx.tierOf.get(slotId) === 'core' &&
      (ctx.maps.slots[slotId]?.weight ?? 2) >= TOP_WEIGHT &&
      state !== 'confirmed' &&
      state !== 'unclear'
    );
  });
  const band: Readiness['band'] =
    score < 50 || topMissing ? 'not_ready' : score < 80 ? 'almost' : 'ready';

  const drivers = relevant
    .filter((slotId) => ctx.tierOf.get(slotId) === 'core' && states.get(slotId) !== 'confirmed')
    .map((slotId) => {
      const improved = new Map(states);
      improved.set(slotId, 'confirmed');
      const gain = coverageScore(improved, relevant, ctx, args.contradictions) - score;
      const question = args.questions.find((q) => q.slotId === slotId && q.visible);
      const driver: Readiness['drivers'][number] = {
        label: question?.text ?? ctx.maps.slots[slotId]?.label ?? slotId,
        gain,
        slotId,
      };
      if (question) driver.questionId = question.id;
      return driver;
    })
    .filter((driver) => driver.gain > 0)
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 3);
  return { score, band, drivers };
}

// ── Draft sitemap ────────────────────────────────────────────────────────────

const SITEMAP_TYPES = new Set(['website', 'web_app', 'ecommerce', 'mobile_app']);

/**
 * Pages the client mentioned are confirmed; common pages they didn't mention are suggestions (at most 4),
 * which never reach the brief as confirmed.
 */
export function deriveSitemap(
  points: readonly Point[],
  ctx: DeriveContext,
): SitemapNode | undefined {
  const primary = ctx.types[0];
  if (!primary || !SITEMAP_TYPES.has(primary)) return undefined;
  const { lex } = ctx;
  const confirmed: string[] = [];
  for (const point of points) {
    if (point.kind !== 'page' || point.status !== 'confirmed') continue;
    for (const match of findAll(lex.pageNames, point.statement)) {
      const name = lex.pageByVariant.get(match.text.toLowerCase().replace(/\s+/g, ' '));
      if (name && !confirmed.includes(name)) confirmed.push(name);
    }
  }
  const type = ctx.maps.projectTypes.find((candidate) => candidate.id === primary);
  const suggested = (type?.commonPages ?? [])
    .filter((name) => name !== 'Home' && !confirmed.includes(name))
    .slice(0, 4);
  const node = (label: string, status: SitemapNode['status']): SitemapNode => ({
    id: `page-${label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')}`,
    label,
    status,
    children: [],
  });
  return {
    ...node('Home', confirmed.includes('Home') ? 'confirmed' : 'suggested'),
    children: [
      ...confirmed.filter((name) => name !== 'Home').map((name) => node(name, 'confirmed')),
      ...suggested.map((name) => node(name, 'suggested')),
    ],
  };
}

// ── Deliverables checklist ───────────────────────────────────────────────────

/**
 * Confirmed deliverables, page groups and features, then the usual deliverables for the type marked
 * "To be confirmed". Items the user added keep their place; ticks are kept by id.
 */
export function deriveChecklist(
  points: readonly Point[],
  ctx: DeriveContext,
  previous: readonly ChecklistItem[] = [],
  removed: ReadonlySet<string> = new Set(),
): ChecklistItem[] {
  const before = new Map(previous.map((item) => [item.id, item]));
  const generated: ChecklistItem[] = [];
  const add = (item: ChecklistItem) => {
    if (removed.has(item.id)) return;
    const old = before.get(item.id);
    // Ticks survive, and so does a label the user rewrote.
    generated.push({
      ...item,
      done: old?.done ?? false,
      ...(old?.edited ? { label: old.label, edited: true } : {}),
    });
  };
  const labels = new Set<string>();
  for (const point of points) {
    if (point.status !== 'confirmed') continue;
    if (point.kind !== 'deliverable' && point.kind !== 'page' && point.kind !== 'feature') continue;
    if (point.kind === 'page' && !point.statement.startsWith('Pages:') && point.origin === 'rules')
      continue;
    // "Maybe an app later" is not agreed work: the brief lists it under "Mentioned for later" instead.
    if (isHedged(point.statement, point.quotes[0]?.text)) continue;
    // A short label ("Online booking"), once: "A website" and "The client wants a website" are one line.
    const label = deliverableLabel(point.statement);
    if (labels.has(label.toLowerCase())) continue;
    labels.add(label.toLowerCase());
    add({
      id: `chk-${point.id}`,
      label,
      status: 'confirmed',
      done: false,
      refId: point.id,
      origin: point.origin,
    });
  }
  const covered = generated.map((item) => new Set(contentWords(item.label, ctx.lex.stopwords)));
  for (const typeId of ctx.types) {
    const type = ctx.maps.projectTypes.find((candidate) => candidate.id === typeId);
    type?.deliverables.forEach((label, index) => {
      const words = contentWords(label, ctx.lex.stopwords);
      const alreadyThere = covered.some(
        (set) =>
          words.length > 0 && words.filter((word) => set.has(word)).length / words.length >= 0.5,
      );
      if (alreadyThere || labels.has(label.toLowerCase())) return;
      labels.add(label.toLowerCase());
      add({
        id: `chk-tbc-${typeId}-${index}`,
        label,
        status: 'to_be_confirmed',
        done: false,
        origin: 'rules',
      });
    });
  }
  if (!previous.length) return generated;

  // Keep the order the list already had (so the user's reordering sticks), including their own items;
  // anything new appears at the position it would have been generated in.
  const current = new Map<string, ChecklistItem>(generated.map((item) => [item.id, item]));
  for (const item of previous) if (item.origin === 'user') current.set(item.id, item);
  const items = previous
    .filter((item) => current.has(item.id))
    .map((item) => current.get(item.id)!);
  generated.forEach((item, index) => {
    if (!before.has(item.id)) items.splice(Math.min(index, items.length), 0, item);
  });
  return items;
}

// ── Title ────────────────────────────────────────────────────────────────────

export function deriveTitle(ctx: DeriveContext): string {
  const primary = ctx.types[0];
  const type = ctx.maps.projectTypes.find((candidate) => candidate.id === primary);
  if (!type || type.id === 'other') return 'Project brief';
  return `${type.label} brief`;
}

/** Titles the engine generates (so a title the user typed is never overwritten). */
export function isGeneratedTitle(title: string, ctx: DeriveContext): boolean {
  if (!title || title === 'Project brief') return true;
  return ctx.maps.projectTypes.some((type) => title === `${type.label} brief`);
}
