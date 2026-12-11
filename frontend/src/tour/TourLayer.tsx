import { ArrowRight, X } from 'lucide-react';
import type { CSSProperties } from 'react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '../components/ui/Toaster';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { cx } from '../lib/cx';
import type { Beat, BeatView } from './beats';
import { CHAPTERS } from './beats';
import { reducedMotion, Stopped } from './dom';

/** Phones get the card docked to the top or bottom edge; wider screens get it next to what it points at. */
const PHONE = '(max-width: 767px)';
const EDGE = 12;
const GAP = 14;
/** Room around the highlighted element. */
const PAD = 6;

interface Rect {
  top: number;
  left: number;
  right: number;
  bottom: number;
}
interface Box {
  vw: number;
  vh: number;
  /** The highlighted element's visible part (with padding), or null when there's none on screen. */
  rect: Rect | null;
}

/** The part of an element that's on screen, padded; null if none of it is. */
export function visibleRect(el: Element | null, vw: number, vh: number): Rect | null {
  if (!el?.isConnected) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  const rect = {
    top: Math.max(r.top - PAD, 4),
    left: Math.max(r.left - PAD, 4),
    right: Math.min(r.right + PAD, vw - 4),
    bottom: Math.min(r.bottom + PAD, vh - 4),
  };
  return rect.bottom - rect.top > 8 && rect.right - rect.left > 8 ? rect : null;
}

const sameBox = (a: Box | null, b: Box) =>
  a !== null &&
  a.vw === b.vw &&
  a.vh === b.vh &&
  (a.rect === b.rect ||
    (a.rect !== null &&
      b.rect !== null &&
      Math.abs(a.rect.top - b.rect.top) < 0.5 &&
      Math.abs(a.rect.left - b.rect.left) < 0.5 &&
      Math.abs(a.rect.right - b.rect.right) < 0.5 &&
      Math.abs(a.rect.bottom - b.rect.bottom) < 0.5));

/**
 * Where the card goes. On a phone it docks to the bottom edge, or to the top when the highlighted element sits
 * where it would cover it. Elsewhere it goes below, above, right or left of the element, whichever fits first,
 * else in the bottom-right corner; with nothing highlighted, in the middle.
 */
export function placeCard(box: Box, size: { w: number; h: number }): CSSProperties {
  const { vw, vh, rect } = box;
  if (vw < 768) {
    const covered = rect !== null && rect.bottom > vh - size.h - 2 * EDGE;
    const roomAbove = rect !== null && rect.top >= size.h + 2 * EDGE;
    return covered && roomAbove
      ? { top: `calc(env(safe-area-inset-top) + ${EDGE}px)`, left: EDGE, right: EDGE }
      : { bottom: `calc(env(safe-area-inset-bottom) + ${EDGE}px)`, left: EDGE, right: EDGE };
  }
  if (!rect) return { left: (vw - size.w) / 2, top: Math.max(EDGE, (vh - size.h) / 2) };
  const clampX = (x: number) => Math.min(Math.max(x, EDGE), vw - size.w - EDGE);
  const clampY = (y: number) => Math.min(Math.max(y, EDGE), vh - size.h - EDGE);
  const middleX = (rect.left + rect.right) / 2 - size.w / 2;
  const middleY = (rect.top + rect.bottom) / 2 - size.h / 2;
  if (rect.bottom + GAP + size.h <= vh - EDGE)
    return { left: clampX(middleX), top: rect.bottom + GAP };
  if (rect.top - GAP - size.h >= EDGE)
    return { left: clampX(middleX), top: rect.top - GAP - size.h };
  if (rect.right + GAP + size.w <= vw - EDGE)
    return { left: rect.right + GAP, top: clampY(middleY) };
  if (rect.left - GAP - size.w >= EDGE)
    return { left: rect.left - GAP - size.w, top: clampY(middleY) };
  return { left: vw - size.w - EDGE, top: vh - size.h - EDGE };
}

/** Where one step stands: getting its screen ready, showing, or (rarely) unable to load. */
type Shown = { index: number; view: BeatView; failed?: boolean };

/**
 * The tour's layer over the app: everything dims except the element being explained, and a card says what it
 * is. The page underneath can't be clicked or typed into while the tour runs (the tour drives it); the card is
 * a modal dialog with Back, Next and Leave the tour, arrow keys to move and Esc to leave.
 */
export function TourLayer({
  beats,
  onEnd,
}: {
  beats: readonly Beat[];
  /** Ends the tour; `start` also opens Home to try it with a request of your own. */
  onEnd: (then?: 'start') => void;
}) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState<Shown | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [size, setSize] = useState({ w: 320, h: 240 });
  const card = useRef<HTMLDivElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const ids = useId();
  const beat = beats[index]!;
  const ready = shown?.index === index;
  const last = index === beats.length - 1;

  // Each step gets its screen ready; moving on stops a step that's still getting ready (and clears the last
  // step's messages, like "Scope agreed").
  useEffect(() => {
    toast.dismiss();
    const controller = new AbortController();
    const { signal } = controller;
    beat.enter({ signal, phone: window.matchMedia(PHONE).matches }).then(
      (view) => {
        if (signal.aborted) return;
        setShown({ index, view });
        view.after?.(signal).catch(() => undefined);
      },
      (error: unknown) => {
        if (signal.aborted || error instanceof Stopped) return;
        setShown({ index, view: { target: null }, failed: true });
      },
    );
    return () => controller.abort();
  }, [beat, index]);

  // Follows the highlighted element as the page scrolls, resizes or animates. While the next step gets ready,
  // the last one stays highlighted (or the middle of the screen, once it has gone).
  const target = shown?.view.target ?? null;
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const next = { vw, vh, rect: visibleRect(target, vw, vh) };
      setBox((prev) => (sameBox(prev, next) ? prev : next));
      frame = requestAnimationFrame(measure);
    };
    measure();
    return () => cancelAnimationFrame(frame);
  }, [target]);

  useLayoutEffect(() => {
    const el = card.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setSize({ w: el.offsetWidth, h: el.offsetHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const move = useCallback(
    (delta: 1 | -1) => {
      if (!ready) return;
      setIndex((i) => Math.min(Math.max(i + delta, 0), beats.length - 1));
    },
    [ready, beats.length],
  );

  // Keys: Esc leaves, arrows move, Tab stays in the card; the page underneath gets none of them.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const el = card.current;
      if (!el) return;
      const handled = () => {
        event.preventDefault();
        event.stopPropagation();
      };
      if (event.key === 'Escape') {
        handled();
        onEnd();
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        handled();
        if (!(last && event.key === 'ArrowRight') && !shown?.failed) {
          move(event.key === 'ArrowRight' ? 1 : -1);
        }
      } else if (event.key === 'Tab') {
        const stops = [...el.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]')];
        const i = stops.indexOf(document.activeElement as HTMLElement);
        const to = i === -1 ? 0 : (i + (event.shiftKey ? -1 : 1) + stops.length) % stops.length;
        handled();
        stops[to]?.focus();
      } else if (!el.contains(event.target as Node)) {
        handled();
      } else {
        // Enter and Space still press the card's buttons; the page's shortcuts ("2" for Unclear) don't run.
        event.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [move, onEnd, last, shown?.failed]);

  // Focus starts on the card, then rests on Next (or the end card's main button) as each step is ready.
  useEffect(() => {
    card.current?.focus();
  }, []);
  useEffect(() => {
    if (!ready) return;
    if (
      !card.current?.contains(document.activeElement) ||
      document.activeElement === card.current
    ) {
      (nextButton.current ?? card.current)?.focus();
    }
  }, [ready, index]);

  const still = reducedMotion();
  const values = ready && shown ? (shown.view.values ?? {}) : {};
  const failed = Boolean(shown?.failed);
  const title = t(failed ? 'tour.failedTitle' : `tour.${beat.id}.title`);
  const body = t(failed ? 'tour.failed' : `tour.${beat.id}.body`, values);
  const step =
    beat.chapter && !failed
      ? t('tour.step', { step: beat.chapter, total: CHAPTERS })
      : t('tour.label');
  const rect = box?.rect ?? null;
  const spot: CSSProperties = rect
    ? {
        top: rect.top,
        left: rect.left,
        width: rect.right - rect.left,
        height: rect.bottom - rect.top,
      }
    : { top: (box?.vh ?? 0) / 2, left: (box?.vw ?? 0) / 2, width: 0, height: 0 };
  const motion = still ? '' : 'duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]';

  return (
    <>
      {/* Catches clicks and taps: the tour drives the page while it runs. */}
      <div aria-hidden="true" className="fixed inset-0 z-[60]" data-tour-blocker="" />
      <div
        aria-hidden="true"
        data-tour-spot=""
        className={cx(
          'pointer-events-none fixed z-[61] rounded-xl shadow-[0_0_0_2px_rgb(255_255_255/0.85),0_0_0_200vmax_rgb(12_18_41/0.5)]',
          motion && `transition-[top,left,width,height] ${motion}`,
        )}
        style={spot}
      />
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${ids}-title`}
        aria-describedby={`${ids}-body`}
        aria-busy={!ready}
        tabIndex={-1}
        data-tour-card=""
        className={cx(
          'fixed z-[62] grid max-h-[min(70dvh,560px)] gap-3 overflow-y-auto rounded-xl bg-bg p-5 shadow-float outline-none md:w-[320px]',
          motion && `transition-[top,left,bottom] ${motion}`,
        )}
        style={box ? placeCard(box, size) : { left: EDGE, right: EDGE, bottom: EDGE }}
      >
        <div className="flex items-center justify-between gap-3">
          <p className="text-meta font-semibold tracking-wide text-accent uppercase">{step}</p>
          <button
            type="button"
            onClick={() => onEnd()}
            aria-label={t('tour.skip')}
            title={t('tour.skip')}
            className="-my-2 -mr-2 inline-grid size-11 place-items-center rounded-md text-text-muted hover:bg-surface hover:text-text"
          >
            <X aria-hidden="true" className="size-[18px]" />
          </button>
        </div>
        <h2 id={`${ids}-title`} className="font-display-tight text-xl leading-snug">
          {title}
        </h2>
        <p id={`${ids}-body`} className="text-sm leading-relaxed text-text-muted">
          {ready ? (
            body
          ) : (
            <span className="inline-flex items-center gap-2">
              <Spinner className="size-4" /> {t('tour.loading')}
            </span>
          )}
        </p>
        {/* Read out as each step is ready (focus stays on Next, so the new text needs announcing). */}
        <p className="sr-only" aria-live="polite">
          {ready ? `${step}. ${title}. ${body}` : ''}
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          {beat.chapter > 0 && (
            <ol aria-hidden="true" className="flex gap-1.5">
              {Array.from({ length: CHAPTERS }, (_, i) => (
                <li
                  key={i}
                  className={cx(
                    'size-1.5 rounded-full',
                    i < beat.chapter ? 'bg-accent' : 'bg-surface-3',
                  )}
                />
              ))}
            </ol>
          )}
          <div className="ml-auto flex gap-2">
            {failed ? (
              <Button ref={nextButton} size="sm" onClick={() => onEnd()}>
                {t('tour.close')}
              </Button>
            ) : last ? (
              <>
                <Button size="sm" variant="secondary" onClick={() => onEnd()}>
                  {t('tour.close')}
                </Button>
                <Button ref={nextButton} size="sm" onClick={() => onEnd('start')}>
                  {t('tour.finish')}
                </Button>
              </>
            ) : (
              <>
                {index > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => move(-1)}>
                    {t('tour.back')}
                  </Button>
                )}
                <Button
                  ref={nextButton}
                  size="sm"
                  onClick={() => move(1)}
                  trailing={<ArrowRight className="size-4" />}
                >
                  {t(beat.next ? `tour.${beat.next}` : 'tour.next')}
                </Button>
              </>
            )}
          </div>
        </div>
        <p className="hidden text-xs text-text-subtle md:block">{t('tour.keys')}</p>
      </div>
    </>
  );
}
