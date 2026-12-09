import { m } from 'motion/react';
import { MotionProvider } from '../MotionProvider';
import { Tabs as RadixTabs } from 'radix-ui';
import type { ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';
import { cx } from '../../lib/cx';

export interface TabItem<V extends string> {
  value: V;
  label: ReactNode;
  /** Shown after the label in a quieter tone, e.g. a pile count. */
  count?: number;
}

interface TabsProps<V extends string> {
  label: string;
  value: V;
  onChange: (value: V) => void;
  tabs: readonly TabItem<V>[];
  children?: ReactNode;
  className?: string;
  listClassName?: string;
  fill?: boolean;
}

/** Pill tabs (Raycast's category tabs): arrow keys move between them, panels follow. */
function TabsAnimated<V extends string>({
  label,
  value,
  onChange,
  tabs,
  children,
  className,
  listClassName,
  fill = false,
}: TabsProps<V>) {
  const layoutId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  // A bar that scrolls sideways (Settings on a phone) keeps the selected tab in view, without moving the page.
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[data-state="active"]');
    if (!list || !active || list.scrollWidth <= list.clientWidth) return;
    const left = active.offsetLeft - 8;
    const right = active.offsetLeft + active.offsetWidth + 8;
    if (left < list.scrollLeft) list.scrollLeft = left;
    else if (right > list.scrollLeft + list.clientWidth) list.scrollLeft = right - list.clientWidth;
  }, [value]);
  return (
    <RadixTabs.Root value={value} onValueChange={(v) => onChange(v as V)} className={className}>
      <RadixTabs.List
        ref={listRef}
        aria-label={label}
        className={cx(
          'relative inline-flex h-fit w-fit max-w-full gap-0.5 overflow-x-auto scrollbar-none rounded-full bg-surface-2 p-1',
          fill && 'flex w-full',
          listClassName,
        )}
      >
        {tabs.map((tab) => {
          const selected = tab.value === value;
          return (
            <RadixTabs.Trigger
              key={tab.value}
              value={tab.value}
              className={cx(
                'relative inline-flex min-h-11 items-center justify-center rounded-full text-sm font-medium transition-colors duration-150',
                // Filling a phone-width bar, tabs share the space and tighten up so four still fit.
                // Long labels (client mode: "Could be read different ways") wrap rather than widen the page.
                fill
                  ? 'min-w-0 flex-1 gap-1.5 px-2 py-1 text-center leading-tight'
                  : 'shrink-0 gap-2 px-4 whitespace-nowrap',
                selected ? 'text-text' : 'text-text-muted hover:text-text',
              )}
            >
              {selected && (
                <m.span
                  layoutId={layoutId}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-bg shadow-pop"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                />
              )}
              <span className="relative">{tab.label}</span>
              {tab.count !== undefined && (
                <span className="relative text-text-muted tabular-nums">{tab.count}</span>
              )}
            </RadixTabs.Trigger>
          );
        })}
      </RadixTabs.List>
      {children}
    </RadixTabs.Root>
  );
}

/** A panel for one tab value. */
export function TabPanel({
  value,
  children,
  className,
}: {
  value: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <RadixTabs.Content value={value} className={cx('focus-visible:outline-none', className)}>
      {children}
    </RadixTabs.Content>
  );
}

/** Tabs, wrapped in its own motion provider (see components/MotionProvider.tsx). */
export function Tabs<V extends string>(props: TabsProps<V>) {
  return (
    <MotionProvider>
      <TabsAnimated<V> {...props} />
    </MotionProvider>
  );
}
