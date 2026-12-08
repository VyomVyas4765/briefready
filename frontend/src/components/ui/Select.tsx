import { ChevronDown } from 'lucide-react';
import type { SelectHTMLAttributes } from 'react';
import { forwardRef } from 'react';
import { cx } from '../../lib/cx';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** Accessible name. With `inlineLabel` it's also shown inside the key: "Project type: Auto". */
  label: string;
  options: readonly SelectOption[];
  inlineLabel?: boolean;
}

/**
 * A native select inside a keycap. Native on purpose: phones get their own picker, and it needs no script.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, options, inlineLabel = false, className, ...rest },
  ref,
) {
  return (
    <label
      className={cx(
        'relative inline-flex min-h-11 cursor-pointer items-center rounded-md bg-bg pr-10 pl-4 text-control shadow-key',
        'transition-colors duration-150 hover:bg-surface',
        'has-[select:focus-visible]:outline-2 has-[select:focus-visible]:outline-offset-2 has-[select:focus-visible]:outline-accent',
        className,
      )}
    >
      <span className={inlineLabel ? 'mr-1.5 text-text-muted' : 'sr-only'}>{label}:</span>
      <select
        ref={ref}
        className="min-h-11 cursor-pointer appearance-none bg-transparent font-medium text-text focus-visible:outline-none"
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3.5 size-4 text-text-muted"
      />
    </label>
  );
});
