import { useTranslation } from 'react-i18next';
import { useApiState } from '../lib/apiWake';
import { cx } from '../lib/cx';

/**
 * One quiet line about the AI server: waking (with what to do meanwhile), ready once it has woken, or
 * unreachable. Says nothing when the server was already awake, so it only speaks when it helps.
 */
export function AiStatus({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { state, wasAsleep } = useApiState();
  const shown = state === 'waking' || state === 'unavailable' || (state === 'ready' && wasAsleep);
  return (
    <p role="status" aria-live="polite" className={cx('text-sm text-text-muted', className)}>
      {shown && (
        <span className="inline-flex items-start gap-2">
          <span
            aria-hidden="true"
            className={cx(
              'mt-[0.45em] size-2 shrink-0 rounded-full',
              state === 'waking' && 'animate-pulse bg-unclear',
              state === 'ready' && 'bg-confirmed',
              state === 'unavailable' && 'bg-text-subtle',
            )}
          />
          {state === 'waking'
            ? t('home.aiWaking')
            : state === 'ready'
              ? t('home.aiReady')
              : t('home.aiUnavailable')}
        </span>
      )}
    </p>
  );
}
