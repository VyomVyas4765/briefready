/** Coverage: every core slot no point covers becomes a Missing decision. */
import type { Impact, MissingItem, Point } from '../types';
import { slotStates, type DeriveContext } from './context';

/**
 * Missing core slots sorted by weight (then decision-map order); missing extra slots follow as tier "extra"
 * ("Also worth asking"). Dismissed slots ("Not needed") are left out.
 */
export function deriveMissing(
  points: readonly Point[],
  ctx: DeriveContext,
  dismissed: ReadonlySet<string> = new Set(),
): MissingItem[] {
  const states = slotStates(points);
  const items: (MissingItem & { order: number })[] = [];
  ctx.slotOrder.forEach((slotId, order) => {
    if (states.has(slotId) || dismissed.has(slotId)) return;
    const slot = ctx.maps.slots[slotId];
    if (!slot) return;
    items.push({
      id: `miss-${slotId}`,
      slotId,
      label: slot.label,
      why: slot.description,
      whoDecides: slot.whoDecides,
      impact: slot.weight as Impact,
      tier: ctx.tierOf.get(slotId) ?? 'extra',
      order,
    });
  });
  return items
    .sort(
      (a, b) =>
        (a.tier === b.tier ? 0 : a.tier === 'core' ? -1 : 1) ||
        b.impact - a.impact ||
        a.order - b.order,
    )
    .map(({ order: _order, ...item }) => item);
}

/** True when nothing tells us what is being made (no type detected and no deliverable point). */
export function nothingToMake(points: readonly Point[], ctx: DeriveContext): boolean {
  return (
    (ctx.types.length === 0 || (ctx.types.length === 1 && ctx.types[0] === 'other')) &&
    !points.some((point) => point.slotId === 'deliverable' && point.status !== 'assumption')
  );
}
