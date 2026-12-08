import { X } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx';

interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  children: ReactNode;
  /** Selectable chips toggle; leave undefined for a plain action chip (e.g. a sample). */
  selected?: boolean;
  onClick?: () => void;
  /** Adds a remove button; the chip itself stays clickable. */
  onRemove?: () => void;
  removeLabel?: string;
  leading?: ReactNode;
}

/** A rounded chip: sample requests, answer options, filters. 44px tall so thumbs can hit it. */
export function Chip({
  children,
  selected,
  onClick,
  onRemove,
  removeLabel,
  leading,
  className,
  ...rest
}: ChipProps) {
  const isToggle = selected !== undefined;
  return (
    <span
      className={cx(
        'inline-flex min-h-11 items-center rounded-full text-sm transition-colors duration-150',
        selected ? 'bg-accent text-accent-contrast' : 'bg-surface text-text hover:bg-surface-2',
        className,
      )}
    >
      <button
        type="button"
        aria-pressed={isToggle ? selected : undefined}
        onClick={onClick}
        className={cx(
          'inline-flex min-h-11 items-center gap-2 rounded-full pl-4',
          onRemove ? 'pr-1' : 'pr-4',
        )}
        {...rest}
      >
        {leading && <span className="inline-flex [&>svg]:size-4">{leading}</span>}
        {children}
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className={cx(
            'mr-1 inline-grid size-8 place-items-center rounded-full',
            selected ? 'hover:bg-white/15' : 'text-text-muted hover:bg-surface-3 hover:text-text',
          )}
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      )}
    </span>
  );
}
