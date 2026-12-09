import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { TabPanel, Tabs } from '../ui/Tabs';

/**
 * The brief in a few tabs, one group of sections on screen at a time, so it never becomes one long scroll.
 * Used for the editable brief and for the client view.
 */

export interface BriefBlock {
  id: string;
  title: string;
  /** Shown beside the title. */
  count?: number;
  /** The tab it belongs to. */
  group: string;
  node: ReactNode;
}

export interface BriefGroup {
  id: string;
  label: string;
  count?: number;
}

/** A section's heading, the same everywhere in the brief. */
export function SectionHeading({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <h2 className={cx('font-display-tight text-xl', className)}>{children}</h2>;
}

export function BriefTabs({
  label,
  groups,
  blocks,
  value,
  onChange,
}: {
  label: string;
  groups: readonly BriefGroup[];
  blocks: readonly BriefBlock[];
  value: string;
  onChange: (value: string) => void;
}) {
  const current = groups.some((g) => g.id === value) ? value : (groups[0]?.id ?? '');
  return (
    <Tabs
      label={label}
      value={current}
      onChange={(next) => {
        onChange(next);
        // A new tab starts at its top: if the page was scrolled past the tab bar, come back up to it.
        const top = document.getElementById('brief-tabs');
        if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start' });
      }}
      // The tab bar stays in view under the app's header, so you always know where you are.
      className="grid gap-6"
      listClassName="sticky top-[4.5rem] z-20 md:top-20 shadow-pop"
      tabs={groups.map((g) => ({
        value: g.id,
        label: g.label,
        ...(g.count !== undefined ? { count: g.count } : {}),
      }))}
    >
      {groups.map((g) => (
        <TabPanel key={g.id} value={g.id} className="grid gap-10">
          {blocks
            .filter((b) => b.group === g.id)
            .map((b) => (
              <div key={b.id} id={`sec-${b.id}`} className="scroll-mt-36">
                {b.node}
              </div>
            ))}
        </TabPanel>
      ))}
    </Tabs>
  );
}
