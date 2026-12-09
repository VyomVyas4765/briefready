import type { ReactNode } from 'react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { cx } from '../../lib/cx';

export interface Segment<V extends string> {
  value: V;
  label: ReactNode;
}

interface SegmentedControlProps<V extends string> {
  label: string;
  value: V;
  onChange: (value: V) => void;
  segments: readonly Segment<V>[];
  /** Stretch the segments to fill the width (phone). */
  fill?: boolean;
  className?: string;
}

/**
 * A pill track with a white "key" that slides to the chosen option. Native radio buttons underneath, so arrow
 * keys move the choice and screen readers announce "1 of 2". The slide is plain CSS: this sits on Home, and
 * keeping it free of the animation library keeps Home's first download small.
 */
export function SegmentedControl<V extends string>({
  label,
  value,
  onChange,
  segments,
  fill = false,
  className,
}: SegmentedControlProps<V>) {
  const name = useId();
  const track = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);

  // Measures the chosen segment and moves the pill there (again when the track changes size).
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => {
      const chosen = el.querySelector<HTMLElement>('[data-checked="true"]');
      if (chosen) setPill({ x: chosen.offsetLeft, w: chosen.offsetWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [value, segments.length]);

  return (
    <div
      ref={track}
      role="radiogroup"
      aria-label={label}
      className={cx(
        'relative inline-flex h-fit w-fit max-w-full gap-0.5 self-start rounded-full bg-surface-2 p-1',
        fill && 'flex w-full self-stretch',
        className,
      )}
    >
      {pill && (
        <span
          aria-hidden="true"
          className="absolute top-1 bottom-1 left-0 rounded-full bg-bg shadow-pop transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{ width: pill.w, transform: `translateX(${pill.x}px)` }}
        />
      )}
      {segments.map((segment) => {
        const selected = segment.value === value;
        return (
          <label
            key={segment.value}
            data-checked={selected}
            className={cx(
              'relative inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full px-4 text-center text-sm leading-tight font-medium transition-colors duration-150 has-[:focus-visible]:shadow-focus',
              fill && 'flex-1',
              selected ? 'text-text' : 'text-text-muted hover:text-text',
              // Before the first measurement, the chosen segment carries the key itself.
              selected && !pill && 'bg-bg shadow-pop',
            )}
          >
            <input
              type="radio"
              name={name}
              value={segment.value}
              checked={selected}
              onChange={() => onChange(segment.value)}
              className="sr-only"
            />
            <span className="relative">{segment.label}</span>
          </label>
        );
      })}
    </div>
  );
}
