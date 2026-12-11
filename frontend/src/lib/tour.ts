import { create } from 'zustand';

/**
 * True while the guided tour runs. Dialogs it opens then don't trap focus or close when the tour's card is
 * used, so the card stays reachable over them.
 */
export const useTour = create<{ on: boolean }>(() => ({ on: false }));

/** Starts the 90-second tour; its code (and its strings) load now, not with the page. */
export function startTour(): void {
  if (useTour.getState().on) return;
  void import('../tour/run').then((tour) => tour.runTour());
}

/**
 * While the tour runs, a dialog it opened keeps focus where the tour put it, and using the tour's card (outside
 * the dialog) doesn't close it.
 */
export function tourDialogProps(touring: boolean) {
  if (!touring) return {};
  const keep = (event: Event) => event.preventDefault();
  return { onOpenAutoFocus: keep, onCloseAutoFocus: keep, onInteractOutside: keep };
}
