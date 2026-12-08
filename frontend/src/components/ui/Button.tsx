import { Slot } from 'radix-ui';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { forwardRef } from 'react';
import { cx } from '../../lib/cx';
import { Spinner } from './Spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-accent-contrast shadow-key-primary hover:bg-accent-hover active:shadow-key-primary-pressed',
  secondary: 'bg-bg text-text shadow-key hover:bg-surface active:shadow-key-pressed',
  ghost: 'bg-transparent text-accent hover:bg-accent-soft',
  danger: 'bg-missing-bg text-missing hover:bg-missing-hover',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-9 gap-2 rounded-sm px-3.5 text-sm',
  md: 'min-h-11 gap-2.5 rounded-md px-5 text-control',
  lg: 'min-h-14 gap-3 rounded-md px-7 text-md',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner and blocks clicks; the label stays so the width doesn't jump. */
  loading?: boolean;
  /** Renders the child element (a router Link, an <a>) with the button's styles. */
  asChild?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
}

/** The keycap button (docs/05): a rounded rectangle with a lit top edge, pressing down when clicked. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    asChild = false,
    leading,
    trailing,
    className,
    children,
    disabled,
    type,
    ...rest
  },
  ref,
) {
  const classes = cx(
    'relative inline-flex items-center justify-center font-medium whitespace-nowrap select-none',
    'transition-[background-color,box-shadow,transform,color] duration-150 ease-out active:translate-y-px',
    'disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45',
    VARIANTS[variant],
    SIZES[size],
    className,
  );

  if (asChild) {
    return (
      <Slot.Root ref={ref} className={classes} {...rest}>
        {children}
      </Slot.Root>
    );
  }

  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <Spinner className="size-4" />
      ) : (
        leading && <span className="inline-flex shrink-0">{leading}</span>
      )}
      {children}
      {trailing && <span className="inline-flex shrink-0">{trailing}</span>}
    </button>
  );
});
