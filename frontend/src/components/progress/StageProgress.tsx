import { Check, Minus } from 'lucide-react';
import { cx } from '../../lib/cx';
import { Spinner } from '../ui/Spinner';

export type StageStatus = 'pending' | 'active' | 'done' | 'skipped';

export interface StageItem {
  id: string;
  label: string;
  status: StageStatus;
}

/**
 * The analysis stages as a checklist: ✓ done, a spinner for the active one, muted for what's next. A stage the
 * engine had to skip (e.g. readers unavailable) shows a quiet dash, never an alarm.
 */
export function StageProgress({
  stages,
  className,
}: {
  stages: readonly StageItem[];
  className?: string;
}) {
  return (
    <ol className={cx('grid gap-1.5 text-sm', className)}>
      {stages.map((stage) => (
        <li
          key={stage.id}
          className={cx(
            'flex items-center gap-2.5 transition-colors duration-300',
            stage.status === 'pending' && 'text-text-subtle',
            stage.status === 'active' && 'font-medium text-text',
            (stage.status === 'done' || stage.status === 'skipped') && 'text-text-muted',
          )}
        >
          <span className="grid size-5 shrink-0 place-items-center" aria-hidden="true">
            {stage.status === 'done' && (
              <span className="grid size-5 place-items-center rounded-full bg-confirmed-bg text-confirmed">
                <Check className="size-3" strokeWidth={3} />
              </span>
            )}
            {stage.status === 'active' && <Spinner className="size-4 text-accent" />}
            {stage.status === 'pending' && <span className="size-2 rounded-full bg-surface-3" />}
            {stage.status === 'skipped' && <Minus className="size-3.5 text-text-subtle" />}
          </span>
          <span>{stage.label}</span>
        </li>
      ))}
    </ol>
  );
}
