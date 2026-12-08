import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cx } from '../../lib/cx';
import { Spinner } from '../ui/Spinner';

export type FlowStep = 'paste' | 'review' | 'brief';
const STEPS: readonly FlowStep[] = ['paste', 'review', 'brief'];

/**
 * Paste → Review → Brief (client mode: Paste → Check → Improve). Done steps are links, the current one is
 * emphasised, later ones are muted; "Review" shows a spinner while analysing. Changes are announced.
 */
export function StepIndicator({
  current,
  analysing = false,
  clientMode = false,
  hrefs = {},
  className,
}: {
  current: FlowStep;
  analysing?: boolean;
  clientMode?: boolean;
  /** Where each done step links to. Steps without a link render as text. */
  hrefs?: Partial<Record<FlowStep, string>>;
  className?: string;
}) {
  const { t } = useTranslation();
  const index = STEPS.indexOf(current);
  const label = (step: FlowStep) => t(clientMode ? `steps.client.${step}` : `steps.${step}`);

  return (
    <nav aria-label={t('steps.label')} className={className}>
      <ol className="flex items-center gap-1 text-sm">
        {STEPS.map((step, i) => {
          const state = i < index ? 'done' : i === index ? 'current' : 'todo';
          const href = hrefs[step];
          const content = (
            <>
              {state === 'done' && (
                <Check aria-hidden="true" className="size-3.5 text-confirmed" strokeWidth={2.6} />
              )}
              {state === 'current' && step === 'review' && analysing && (
                <Spinner className="size-3.5 text-accent" />
              )}
              {label(step)}
            </>
          );
          return (
            <li key={step} className="flex items-center gap-1">
              {i > 0 && (
                <span aria-hidden="true" className="px-1 text-text-subtle">
                  →
                </span>
              )}
              {state === 'done' && href ? (
                <Link
                  to={href}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2 text-text-muted hover:bg-surface hover:text-text"
                >
                  {content}
                </Link>
              ) : (
                <span
                  aria-current={state === 'current' ? 'step' : undefined}
                  className={cx(
                    'inline-flex min-h-11 items-center gap-1.5 px-2',
                    state === 'current' && 'font-semibold text-text',
                    state === 'todo' && 'text-text-subtle',
                    state === 'done' && 'text-text-muted',
                  )}
                >
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">
        {t('steps.announce', { n: index + 1, total: STEPS.length, step: label(current) })}
      </p>
    </nav>
  );
}
