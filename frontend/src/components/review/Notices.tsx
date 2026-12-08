import type { Notice } from '@briefready/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { BannerTone } from '../ui/States';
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

/** The analysis's notices as calm banners. Quick mode and samples get an action to run the full analysis. */
export function Notices({
  notices,
  onRetry,
  onRunLive,
}: {
  notices: readonly Notice[];
  onRetry?: () => void;
  onRunLive?: () => void;
}) {
  const { t } = useTranslation();
  const shown = notices.filter((n) => n.kind !== 'not_a_request');
  if (!shown.length) return null;
  return (
    <div className="grid gap-2.5">
      {shown.map((notice) => {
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
        return (
          <Banner key={notice.id} tone={TONE[notice.kind]} title={title} action={action}>
            {title ? withoutLead(notice.message, title) : notice.message}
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
