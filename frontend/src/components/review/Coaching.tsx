import type { FeedbackRequest, FlagType } from '@briefready/shared';
import { coachingFor } from '@briefready/shared';
import { GraduationCap, ThumbsDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { markNotUseful } from '../../lib/flags';
import { toast } from '../ui/Toaster';

/** "Why it matters · Next time, ask…" for a kind of flag, folded away until wanted. */
export function CoachingTip({ flag }: { flag: FlagType }) {
  const { t } = useTranslation();
  const tip = coachingFor(flag);
  return (
    <details className="group rounded-md text-sm">
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-sm font-medium text-accent hover:underline [&::-webkit-details-marker]:hidden">
        <GraduationCap aria-hidden="true" className="size-4" />
        {t('aids.coachingFor', { title: tip.title })}
      </summary>
      <div className="mt-1.5 grid gap-1.5 rounded-md bg-accent-soft/60 p-3">
        <p>
          <span className="font-medium">{t('aids.whyItMatters')}:</span> {tip.why}
        </p>
        <p>
          <span className="font-medium">{t('aids.nextTime')}:</span> {tip.nextTime}
        </p>
      </div>
    </details>
  );
}

/** Hides a flag in this brief and counts it for tuning (no client text is sent). */
export function NotUseful({
  flagId,
  feedback,
  text,
}: {
  flagId: string;
  feedback: FeedbackRequest;
  /** What the flag is about, for the button's accessible name. */
  text: string;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-label={t('aids.notUsefulLabel', { text })}
      onClick={() => {
        const undo = markNotUseful(flagId, feedback);
        toast(t('aids.hidden'), { action: { label: t('ui.undo'), onClick: undo }, duration: 6000 });
      }}
      className="inline-flex min-h-8 items-center gap-1.5 rounded-sm px-1 text-sm text-text-muted hover:text-text"
    >
      <ThumbsDown aria-hidden="true" className="size-3.5" />
      {t('aids.notUseful')}
    </button>
  );
}
