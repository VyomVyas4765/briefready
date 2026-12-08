import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { forwardRef } from 'react';
import { cx } from '../../lib/cx';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required: icon buttons have no visible text. */
  label: string;
  icon: ReactNode;
  variant?: 'ghost' | 'secondary';
  size?: 'sm' | 'md';
}

/** A square icon-only button with a 44px touch target (36px visual for `sm`, still 44px hit area). */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, variant = 'ghost', size = 'md', className, type, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      aria-label={label}
      title={label}
      className={cx(
        'relative inline-grid shrink-0 place-items-center text-text-muted transition-[background-color,color,transform] duration-150 active:translate-y-px',
        'disabled:pointer-events-none disabled:opacity-45',
        "after:absolute after:-inset-1 after:content-['']",
        size === 'md' ? 'size-11 rounded-md' : 'size-9 rounded-sm',
        variant === 'ghost'
          ? 'hover:bg-surface hover:text-text'
          : 'bg-bg text-text shadow-key hover:bg-surface',
        className,
      )}
      {...rest}
    >
      <span aria-hidden="true" className="inline-flex [&>svg]:size-[18px]">
        {icon}
      </span>
    </button>
  );
});
