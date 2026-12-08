import { motion } from 'motion/react';
import { RadioGroup } from 'radix-ui';
import type { ReactNode } from 'react';
import { useId } from 'react';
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
 * A pill track with a white "key" that slides to the chosen option. A radio group underneath, so arrow keys
 * move the choice and screen readers announce "1 of 2".
 */
export function SegmentedControl<V extends string>({
  label,
  value,
  onChange,
  segments,
  fill = false,
  className,
}: SegmentedControlProps<V>) {
  const layoutId = useId();
  return (
    <RadioGroup.Root
      aria-label={label}
      value={value}
      onValueChange={(v) => onChange(v as V)}
      orientation="horizontal"
      className={cx(
        'inline-flex h-fit w-fit max-w-full gap-0.5 self-start rounded-full bg-surface-2 p-1',
        fill && 'flex w-full self-stretch',
        className,
      )}
    >
      {segments.map((segment) => {
        const selected = segment.value === value;
        return (
          <RadioGroup.Item
            key={segment.value}
            value={segment.value}
            className={cx(
              'relative min-h-11 rounded-full px-4 text-sm leading-tight font-medium transition-colors duration-150',
              fill && 'flex-1',
              selected ? 'text-text' : 'text-text-muted hover:text-text',
            )}
          >
            {selected && (
              <motion.span
                layoutId={layoutId}
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-bg shadow-pop"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            <span className="relative">{segment.label}</span>
          </RadioGroup.Item>
        );
      })}
    </RadioGroup.Root>
  );
}
