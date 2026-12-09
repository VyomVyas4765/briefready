import {
  DropdownMenu as RadixMenu,
  Popover as RadixPopover,
  Tooltip as RadixTooltip,
} from 'radix-ui';
import type { ReactNode } from 'react';
import { cx } from '../../lib/cx';

const floating =
  'z-50 rounded-lg bg-bg shadow-float outline-none data-[state=open]:animate-[pop-in_160ms_var(--ease-out)] data-[state=closed]:animate-[pop-out_120ms_ease-in]';

/** A popover anchored to its trigger (e.g. a highlight's item, the "Masked: 1 phone" details). */
export function Popover({
  trigger,
  children,
  side = 'bottom',
  align = 'start',
  className,
  open,
  onOpenChange,
}: {
  trigger: ReactNode;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
  className?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const controlled = open !== undefined ? { open } : {};
  return (
    <RadixPopover.Root {...controlled} onOpenChange={onOpenChange}>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          side={side}
          align={align}
          sideOffset={8}
          collisionPadding={12}
          className={cx(floating, 'w-[min(360px,calc(100vw-24px))] p-4', className)}
        >
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}

/** A short hint on hover or focus. Never the only place information lives (touch screens can't hover). */
export function Tooltip({ content, children }: { content: ReactNode; children: ReactNode }) {
  // Each tooltip carries its own provider, so pages without tooltips never load this code.
  return (
    <RadixTooltip.Provider delayDuration={400} skipDelayDuration={200}>
      <RadixTooltip.Root>
        <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
        <RadixTooltip.Portal>
          <RadixTooltip.Content
            sideOffset={6}
            collisionPadding={8}
            className="z-50 max-w-64 rounded-sm bg-ink px-2.5 py-1.5 text-xs leading-snug text-white shadow-pop data-[state=delayed-open]:animate-[pop-in_120ms_var(--ease-out)]"
          >
            {content}
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  );
}

export interface MenuAction {
  label: ReactNode;
  /** A second, quieter line under the label (what the choice means). */
  hint?: ReactNode;
  onSelect: () => void;
  icon?: ReactNode;
  tone?: 'default' | 'danger';
  disabled?: boolean;
}

/** An actions menu ("Edit · Move to Unclear · Delete"). Keyboard: arrows, Enter, type-ahead, Esc. */
export function DropdownMenu({
  trigger,
  actions,
  align = 'end',
}: {
  trigger: ReactNode;
  actions: readonly MenuAction[];
  align?: 'start' | 'end';
}) {
  return (
    <RadixMenu.Root>
      <RadixMenu.Trigger asChild>{trigger}</RadixMenu.Trigger>
      <RadixMenu.Portal>
        <RadixMenu.Content
          align={align}
          sideOffset={6}
          collisionPadding={12}
          className={cx(floating, 'min-w-52 p-1.5')}
        >
          {actions.map((action, i) => (
            <RadixMenu.Item
              key={i}
              disabled={action.disabled}
              onSelect={action.onSelect}
              className={cx(
                'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-sm px-3 text-sm outline-none select-none',
                'data-[highlighted]:bg-surface data-[disabled]:pointer-events-none data-[disabled]:opacity-45',
                action.tone === 'danger' ? 'text-missing' : 'text-text',
              )}
            >
              {action.icon && (
                <span className="inline-flex text-current opacity-80 [&>svg]:size-4">
                  {action.icon}
                </span>
              )}
              {action.hint ? (
                <span className="grid gap-0.5 py-2">
                  <span className="font-medium">{action.label}</span>
                  <span className="max-w-64 text-meta text-text-muted">{action.hint}</span>
                </span>
              ) : (
                action.label
              )}
            </RadixMenu.Item>
          ))}
        </RadixMenu.Content>
      </RadixMenu.Portal>
    </RadixMenu.Root>
  );
}
