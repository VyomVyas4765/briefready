import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';
import { forwardRef, useCallback, useId, useLayoutEffect, useRef } from 'react';
import { cx } from '../../lib/cx';

/** The shared look of text inputs: a paper surface that gains an ink-blue ring on focus. */
export const inputClasses = cx(
  'w-full rounded-md bg-surface px-4 text-md text-text placeholder:text-text-subtle',
  'shadow-focus-off transition-shadow duration-150',
  'hover:shadow-ring focus:bg-bg focus:shadow-focus focus:outline-none',
  'aria-invalid:shadow-invalid',
  'disabled:opacity-60',
);

interface FieldProps {
  label: ReactNode;
  /** Visually hide the label (it stays available to screen readers). */
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
}

/** Label, control, hint and error, wired together with ids. */
export function Field({ label, hideLabel, hint, error, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cx('grid gap-1.5', className)}>
      <label htmlFor={id} className={cx('text-sm font-medium text-text', hideLabel && 'sr-only')}>
        {label}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint && (
        <p id={hintId} className="text-sm text-text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm font-medium text-missing">
          {error}
        </p>
      )}
    </div>
  );
}

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: ReactNode;
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hideLabel, hint, error, className, ...rest },
  ref,
) {
  return (
    <Field label={label} hideLabel={hideLabel} hint={hint} error={error} className={className}>
      {({ id, describedBy, invalid }) => (
        <input
          ref={ref}
          id={id}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={cx(inputClasses, 'min-h-11')}
          {...rest}
        />
      )}
    </Field>
  );
});

export interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  label: ReactNode;
  hideLabel?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  minRows?: number;
  maxRows?: number;
}

/** A textarea that grows with its content between `minRows` and `maxRows`. */
export const TextArea = forwardRef<HTMLTextAreaElement, TextAreaProps>(function TextArea(
  { label, hideLabel, hint, error, className, minRows = 3, maxRows = 12, onInput, ...rest },
  forwarded,
) {
  const inner = useRef<HTMLTextAreaElement | null>(null);
  const resize = useAutoGrow(inner, minRows, maxRows);
  const setRef = useCallback(
    (node: HTMLTextAreaElement | null) => {
      inner.current = node;
      if (typeof forwarded === 'function') forwarded(node);
      else if (forwarded) forwarded.current = node;
    },
    [forwarded],
  );
  useLayoutEffect(resize, [resize, rest.value]);
  return (
    <Field label={label} hideLabel={hideLabel} hint={hint} error={error} className={className}>
      {({ id, describedBy, invalid }) => (
        <textarea
          ref={setRef}
          id={id}
          rows={minRows}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          className={cx(inputClasses, 'resize-none py-3 leading-relaxed')}
          onInput={(e) => {
            resize();
            onInput?.(e);
          }}
          {...rest}
        />
      )}
    </Field>
  );
});

/** Sizes a textarea to its content, clamped to a number of rows. Returns the resize function. */
export function useAutoGrow(
  ref: { current: HTMLTextAreaElement | null },
  minRows: number,
  maxRows: number,
): () => void {
  return useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const style = getComputedStyle(el);
    const line = parseFloat(style.lineHeight) || 24;
    const pad = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    el.style.height = 'auto';
    const wanted = Math.min(Math.max(el.scrollHeight, minRows * line + pad), maxRows * line + pad);
    el.style.height = `${wanted}px`;
    el.style.overflowY = el.scrollHeight > wanted + 1 ? 'auto' : 'hidden';
  }, [ref, minRows, maxRows]);
}
