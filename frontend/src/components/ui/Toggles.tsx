import { Check } from 'lucide-react';
import {
  Checkbox as RadixCheckbox,
  RadioGroup as RadixRadio,
  Switch as RadixSwitch,
} from 'radix-ui';
import type { ReactNode } from 'react';
import { useId } from 'react';
import { cx } from '../../lib/cx';

/** An on/off switch with its label (and optional hint) as one 44px-tall row. */
export function Switch({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <label htmlFor={id} className="grid cursor-pointer gap-0.5">
        <span className="font-medium">{label}</span>
        {hint && <span className="text-sm text-text-muted">{hint}</span>}
      </label>
      <RadixSwitch.Root
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        className={cx(
          'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200',
          'bg-surface-3 shadow-track data-[state=checked]:bg-accent',
          'disabled:cursor-not-allowed disabled:opacity-50',
          "after:absolute after:-inset-2 after:content-['']",
        )}
      >
        <RadixSwitch.Thumb className="block size-6 rounded-full bg-bg shadow-pop transition-transform duration-200 ease-out data-[state=checked]:translate-x-5" />
      </RadixSwitch.Root>
    </div>
  );
}

/** A checkbox with its label. Used for checklist rows (the whole row is the target). */
export function Checkbox({
  label,
  checked,
  onChange,
  disabled,
  className,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cx('flex min-h-11 items-center gap-3', className)}>
      <RadixCheckbox.Root
        id={id}
        checked={checked}
        onCheckedChange={(v) => onChange(v === true)}
        disabled={disabled}
        className={cx(
          'relative grid size-5 shrink-0 place-items-center rounded-xs bg-bg shadow-control transition-colors duration-150',
          'data-[state=checked]:bg-accent data-[state=checked]:shadow-none',
          "after:absolute after:-inset-3 after:content-['']",
        )}
      >
        <RadixCheckbox.Indicator>
          <Check aria-hidden="true" className="size-3.5 text-accent-contrast" strokeWidth={3} />
        </RadixCheckbox.Indicator>
      </RadixCheckbox.Root>
      <label htmlFor={id} className="cursor-pointer">
        {label}
      </label>
    </div>
  );
}

export interface RadioOption<V extends string> {
  value: V;
  label: ReactNode;
  hint?: ReactNode;
}

/** A labelled vertical list of choices, each a full-width row. */
export function RadioGroup<V extends string>({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: V;
  onChange: (value: V) => void;
  options: readonly RadioOption<V>[];
  className?: string;
}) {
  const base = useId();
  return (
    <div className={cx('grid gap-1.5', className)}>
      <span id={`${base}-label`} className="font-medium">
        {label}
      </span>
      <RadixRadio.Root
        aria-labelledby={`${base}-label`}
        value={value}
        onValueChange={(v) => onChange(v as V)}
        className="grid gap-1"
      >
        {options.map((option) => {
          const id = `${base}-${option.value}`;
          return (
            <div
              key={option.value}
              className="flex min-h-11 items-center gap-3 rounded-md px-3 py-2 transition-colors has-[[data-state=checked]]:bg-surface"
            >
              <RadixRadio.Item
                id={id}
                value={option.value}
                className="grid size-5 shrink-0 place-items-center rounded-full bg-bg shadow-control data-[state=checked]:shadow-control-on"
              />
              <label htmlFor={id} className="grid cursor-pointer gap-0.5">
                <span>{option.label}</span>
                {option.hint && <span className="text-sm text-text-muted">{option.hint}</span>}
              </label>
            </div>
          );
        })}
      </RadixRadio.Root>
    </div>
  );
}
