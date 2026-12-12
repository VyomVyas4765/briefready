import type { Notice } from '@briefready/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { BannerTone } from '../ui/States';
import { Spinner } from '../ui/Spinner';
import { Banner } from '../ui/States';

const TONE: Record<Notice['kind'], BannerTone> = {
  rules_mode: 'quick',
  truncated: 'info',
  media_skipped: 'info',
  injection_ignored: 'warning',
  not_a_request: 'info',
  very_short: 'info',
  ready: 'success',
  mixed_types: 'info',
  partial_readers: 'info',
  sample: 'info',
};

/**
 * Notices whose wording never changes are shown in the app's language. The others carry details from the
 * request (its project types, what was skipped) and stay as the analysis wrote them, like its points.
 */
const FIXED_BODY: Partial<Record<Notice['kind'], string>> = {
  sample: 'review.noticeBody.sample',
  rules_mode: 'review.noticeBody.rules_mode',
  very_short: 'review.noticeBody.very_short',
  ready: 'review.noticeBody.ready',
  injection_ignored: 'review.noticeBody.injection_ignored',
};

/** The analysis's notices as calm banners. Quick mode and samples get an action to run the full analysis. */
export function Notices({
  notices,
  onRetry,
  onRunLive,
  waiting,
  onUpgrade,
}: {
  notices: readonly Notice[];
  onRetry?: () => void;
  onRunLive?: () => void;
  /** Quick results are showing and the full analysis is still coming: why it's late. */
  waiting?: 'waking' | 'slow';
  /** The full analysis arrived after the user started editing the quick one: offer to switch. */
  onUpgrade?: () => void;
}) {
  const { t } = useTranslation();
  const shown = notices.filter((n) => n.kind !== 'not_a_request');
  if (!shown.length) return null;
  return (
    <div className="grid gap-2.5">
      {shown.map((notice) => {
        if (notice.kind === 'rules_mode' && onUpgrade) {
          return (
            <Banner
              key={notice.id}
              tone="success"
              title={t('review.upgradeTitle')}
              action={<ActionButton onClick={onUpgrade}>{t('review.useUpgrade')}</ActionButton>}
            >
              {t('review.upgradeBody')}
            </Banner>
          );
        }
        if (notice.kind === 'rules_mode' && waiting) {
          return (
            <Banner
              key={notice.id}
              tone="quick"
              title={t('review.quickForNow')}
              action={
                <span className="inline-flex items-center gap-2 text-sm text-text-muted">
                  <Spinner className="size-4" /> {t('review.fullOnItsWay')}
                </span>
              }
            >
              {t(waiting === 'waking' ? 'review.wakingBody' : 'review.slowBody')}
            </Banner>
          );
        }
        let action: ReactNode;
        if (notice.kind === 'rules_mode' && onRetry)
          action = <ActionButton onClick={onRetry}>{t('review.tryAgain')}</ActionButton>;
        if (notice.kind === 'sample' && onRunLive)
          action = <ActionButton onClick={onRunLive}>{t('review.runLive')}</ActionButton>;
        const title =
          notice.kind === 'rules_mode'
            ? t('review.quickMode')
            : notice.kind === 'sample'
              ? t('review.sample')
              : undefined;
        const key = FIXED_BODY[notice.kind];
        const message = key ? t(key) : notice.message;
        return (
          <Banner key={notice.id} tone={TONE[notice.kind]} title={title} action={action}>
            {title ? withoutLead(message, title) : message}
          </Banner>
        );
      })}
    </div>
  );
}

/** "Quick mode: the AI isn't…" under a "Quick mode" title reads twice; drop the repeated lead-in. */
function withoutLead(message: string, title: string) {
  const lead = `${title}:`;
  if (!message.toLowerCase().startsWith(lead.toLowerCase())) return message;
  const rest = message.slice(lead.length).trimStart();
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

function ActionButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-10 items-center rounded-sm bg-bg px-3.5 text-sm font-medium shadow-key hover:bg-surface"
    >
      {children}
    </button>
  );
}
