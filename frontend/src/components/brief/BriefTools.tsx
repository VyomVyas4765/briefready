import type { Analysis } from '@briefready/shared';
import { checkReply } from '@briefready/shared';
import { Check, ChevronDown, Circle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useDeferredValue, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';
import { unmasker } from '../../lib/display';
import { TextArea } from '../ui/Field';
import { SitemapDiagram } from './SitemapDiagram';

/** A rail card that opens and closes (native <details>). */
function ToolCard({
  title,
  open,
  children,
}: {
  title: string;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={open} className="group rounded-lg bg-bg shadow-card">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-lg px-5 py-3 font-medium select-none hover:bg-surface/60 [&::-webkit-details-marker]:hidden">
        <span className="flex-1">{title}</span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 text-text-muted transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <div className="grid gap-3 px-5 pt-1 pb-5">{children}</div>
    </details>
  );
}

/**
 * Reply check (docs/01 F12): paste the reply you're about to send. It flags vague words in it, promises the
 * brief doesn't back ("done in 2 weeks" with no deadline confirmed), and which key questions it asks. It runs
 * in the browser as you type; the reply isn't saved or sent anywhere.
 */
export function ReplyCheck({ analysis, open }: { analysis: Analysis; open?: boolean }) {
  const { t } = useTranslation();
  const [reply, setReply] = useState('');
  const deferred = useDeferredValue(reply);
  const result = useMemo(
    () => (deferred.trim() ? checkReply(deferred, analysis) : null),
    [deferred, analysis],
  );
  const u = unmasker(analysis);
  return (
    <ToolCard title={t('tools.replyTitle')} open={open}>
      <p className="text-sm text-text-muted">{t('tools.replyIntro')}</p>
      <TextArea
        label={t('tools.replyLabel')}
        hideLabel
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        placeholder={t('tools.replyPlaceholder')}
        minRows={3}
        maxRows={10}
      />
      {result && (
        <div className="grid gap-3" aria-live="polite">
          <p className="text-sm font-medium">{result.summary}</p>
          {result.vagueWords.length > 0 && (
            <div className="grid gap-1.5">
              <h4 className="text-xs font-semibold text-text-muted">{t('tools.vagueWords')}</h4>
              <div className="flex flex-wrap gap-1.5">
                {[...new Set(result.vagueWords.map((w) => w.term.toLowerCase()))].map((term) => (
                  <span
                    key={term}
                    className="rounded-full bg-unclear-bg px-2.5 py-0.5 text-sm text-unclear"
                  >
                    {term}
                  </span>
                ))}
              </div>
            </div>
          )}
          {result.unbackedPromises.length > 0 && (
            <ul className="grid gap-1.5">
              {result.unbackedPromises.map((promise) => (
                <li
                  key={`${promise.span.start}`}
                  className="rounded-md bg-missing-bg/60 px-3 py-2 text-sm"
                >
                  {u(promise.message)}
                </li>
              ))}
            </ul>
          )}
          {result.asked.length > 0 && (
            <ul className="grid gap-1">
              {result.asked.map((entry) => (
                <li
                  key={entry.questionId}
                  className={cx(
                    'flex items-start gap-2 text-sm',
                    entry.asked ? 'text-text' : 'text-text-muted',
                  )}
                >
                  {entry.asked ? (
                    <Check
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-confirmed"
                      strokeWidth={2.4}
                    />
                  ) : (
                    <Circle
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-text-subtle"
                    />
                  )}
                  <span>
                    <span className="sr-only">
                      {entry.asked ? t('tools.asked') : t('tools.notAsked')}:{' '}
                    </span>
                    {u(entry.text)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </ToolCard>
  );
}

/** The draft sitemap for website-like projects: named pages solid, common unmentioned ones dashed. */
export function SitemapCard({ analysis, open }: { analysis: Analysis; open?: boolean }) {
  const { t } = useTranslation();
  if (!analysis.sitemap) return null;
  return (
    <ToolCard title={t('sitemap.label')} open={open}>
      <p className="text-sm text-text-muted">{t('tools.sitemapIntro')}</p>
      <SitemapDiagram root={analysis.sitemap} />
    </ToolCard>
  );
}
