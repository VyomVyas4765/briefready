import type { Analysis, DiffItem, ScopeDiff, ScopeVersion } from '@briefready/shared';
import i18next from 'i18next';
import {
  acceptChanges,
  changeRequestReply,
  formatBriefDate,
  prepareTextInput,
  rulesPipeline,
  scopeDiff,
  snapshotScope,
  unmask,
} from '@briefready/shared';
import { Copy, History, MessageCircle, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { analyzeStream } from '../../engine/analyzeClient';
import { unmasker } from '../../lib/display';
import { useTour } from '../../lib/tour';
import { useBriefStore } from '../../state/briefStore';
import { composeProfile, useSettings } from '../../state/settings';
import { copyText } from '../review/QuestionsPanel';
import { Button } from '../ui/Button';
import { TextArea } from '../ui/Field';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';
import { Spinner } from '../ui/Spinner';
import { toast } from '../ui/Toaster';
import { SectionHeading } from './BriefLayout';

const day = (iso: string) =>
  formatBriefDate(new Date(iso), i18next.language === 'hi' ? 'hi' : undefined);

/**
 * The scope-creep guard (Brief → Scope): agree the scope once, then check each new message from the client
 * against it. New asks and changed values get a polite reply that quotes the client back (never a price or
 * a date), and accepted changes become the next version of the agreed scope.
 */
export function ScopeGuard({ analysis }: { analysis: Analysis }) {
  const { t } = useTranslation();
  const [checking, setChecking] = useState(false);
  const versions = analysis.scopeVersions ?? [];
  const latest = versions.at(-1);

  const agree = () => {
    const version = snapshotScope(analysis, {
      at: new Date(),
      label: t('scope.firstLabel'),
      u: unmasker(analysis),
    });
    useBriefStore.getState().transform((a) => ({ ...a, scopeVersions: [version] }));
    toast(t('scope.agreedToast'));
  };

  return (
    <section className="grid gap-4">
      <SectionHeading>{t('scope.title')}</SectionHeading>
      {!latest ? (
        <div className="grid gap-3 rounded-md bg-surface/60 p-4">
          <p className="text-text-muted">{t('scope.intro')}</p>
          <div>
            <Button
              variant="secondary"
              leading={<ShieldCheck className="size-4" />}
              onClick={agree}
              data-tour="scope-agree"
            >
              {t('scope.agree')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 rounded-md bg-confirmed-bg/50 p-4">
          <p className="flex flex-wrap items-center gap-2">
            <ShieldCheck aria-hidden="true" className="size-4 text-confirmed" />
            <span className="font-medium">
              {t('scope.agreedOn', {
                date: day(latest.at),
                version: versions.length,
                count: latest.items.length,
              })}
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => setChecking(true)}
              leading={<MessageCircle className="size-4" />}
              data-tour="scope-new"
            >
              {t('scope.newMessage')}
            </Button>
          </div>
          <VersionHistory versions={versions} />
        </div>
      )}
      {latest && checking && (
        <CheckMessage
          analysis={analysis}
          version={latest}
          versionNumber={versions.length}
          onClose={() => setChecking(false)}
        />
      )}
    </section>
  );
}

function VersionHistory({ versions }: { versions: readonly ScopeVersion[] }) {
  const { t } = useTranslation();
  return (
    <details className="group">
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-accent hover:underline [&::-webkit-details-marker]:hidden">
        <History aria-hidden="true" className="size-4" />
        {t('scope.history', { count: versions.length })}
      </summary>
      <ol className="mt-2 grid gap-3">
        {[...versions].reverse().map((version, index) => (
          <li key={version.id} className="grid gap-1.5 rounded-md bg-bg p-3">
            <p className="text-sm font-medium">
              {t('scope.versionLine', {
                number: versions.length - index,
                label: version.label,
                date: day(version.at),
              })}
            </p>
            <ul className="grid list-disc gap-0.5 pl-5 text-sm">
              {version.items.map((item) => (
                <li key={item.id}>
                  {item.statement}
                  {item.source === 'message' && (
                    <span className="text-text-muted"> · {t('scope.fromMessage')}</span>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </details>
  );
}

/** `tour`: the guided tour shows the quick check only, so it never spends the AI's free quota. */
type Check = { diff: ScopeDiff; ai: 'pending' | 'done' | 'off' | 'tour' };

/** "New message from the client?": paste it, see what's new, changed or already agreed, and reply. */
function CheckMessage({
  analysis,
  version,
  versionNumber,
  onClose,
}: {
  analysis: Analysis;
  version: ScopeVersion;
  versionNumber: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const profile = useSettings((s) => s.profile);
  const [text, setText] = useState('');
  const [check, setCheck] = useState<Check | null>(null);
  const [reply, setReply] = useState('');
  const stream = useRef<{ cancel: () => void } | null>(null);
  useEffect(() => () => stream.current?.cancel(), []);

  const name = composeProfile(profile).name;
  const draft = (diff: ScopeDiff) =>
    changeRequestReply(diff, { agreedOn: day(version.at), ...(name ? { name } : {}) });

  const run = () => {
    stream.current?.cancel();
    // A short follow-up ("add a blog too") is still part of this project: always read as a request.
    const input = prepareTextInput(text);
    const u = (s: string) => unmask(s, input.maskMap);
    const quick = rulesPipeline(input, {
      id: 'scope-check',
      mode: analysis.mode,
      forceRequest: true,
    });
    const diff = scopeDiff(version, quick, u);
    setReply(draft(diff));
    if (useTour.getState().on) {
      setCheck({ diff, ai: 'tour' });
      return;
    }
    setCheck({ diff, ai: 'pending' });
    stream.current = analyzeStream(
      input,
      { mode: analysis.mode, forceRequest: true },
      {
        onEvent: () => undefined,
        onFallback: () => undefined,
        onDone: (full) => {
          const better = scopeDiff(version, full, u);
          setCheck({ diff: better, ai: 'done' });
          setReply(draft(better));
        },
        onSettled: () => setCheck((c) => (c && c.ai === 'pending' ? { ...c, ai: 'off' } : c)),
      },
    );
  };

  const accept = () => {
    if (!check) return;
    const next = acceptChanges(version, check.diff, {
      at: new Date(),
      label: t('scope.addedLabel'),
    });
    useBriefStore
      .getState()
      .transform((a) => ({ ...a, scopeVersions: [...(a.scopeVersions ?? []), next] }));
    toast(t('scope.acceptedToast', { version: versionNumber + 1 }));
    onClose();
  };

  const changes = check ? check.diff.added.length + check.diff.changed.length : 0;
  return (
    <ResponsiveSheet
      open
      tall
      onOpenChange={(open) => !open && onClose()}
      title={t('scope.checkTitle')}
      description={t('scope.checkIntro', { date: day(version.at) })}
      {...(check && changes > 0
        ? {
            footer: (
              <>
                <Button variant="secondary" onClick={onClose}>
                  {t('scope.notNow')}
                </Button>
                <Button onClick={accept}>
                  {t('scope.accept', { version: versionNumber + 1 })}
                </Button>
              </>
            ),
          }
        : {})}
    >
      <div className="grid gap-4 pb-2">
        <TextArea
          label={t('scope.messageLabel')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          minRows={3}
          maxRows={8}
        />
        <div>
          <Button variant="secondary" disabled={!text.trim()} onClick={run} data-tour="scope-check">
            {t('scope.check')}
          </Button>
        </div>
        {check && (
          <>
            <div data-tour="scope-result" className="grid gap-4">
              <p className="inline-flex items-center gap-2 text-sm text-text-muted" role="status">
                {check.ai === 'pending' && <Spinner className="size-4" />}
                {t(`scope.ai.${check.ai}`)}
              </p>
              <Group
                title={t('scope.added', { count: check.diff.added.length })}
                items={check.diff.added}
              />
              <Group
                title={t('scope.changed', { count: check.diff.changed.length })}
                items={check.diff.changed}
                showWas
              />
              <Group
                title={t('scope.already', { count: check.diff.agreed.length })}
                items={check.diff.agreed}
                muted
              />
            </div>
            <div className="grid gap-2 rounded-md bg-surface p-4">
              <TextArea
                label={changes ? t('scope.replyLabel') : t('scope.replyNoChange')}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                minRows={5}
                maxRows={14}
              />
              <p className="text-xs text-text-muted">{t('scope.replyHint')}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  leading={<Copy className="size-4" />}
                  onClick={() => copyText(reply, t('ui.copied'), t('ui.copyFailed'))}
                >
                  {t('scope.copyReply')}
                </Button>
                <Button asChild size="sm" variant="secondary">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(reply)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MessageCircle aria-hidden="true" className="size-4" />
                    {t('share.whatsapp')}
                  </a>
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </ResponsiveSheet>
  );
}

function Group({
  title,
  items,
  showWas,
  muted,
}: {
  title: string;
  items: DiffItem[];
  showWas?: boolean;
  muted?: boolean;
}) {
  const { t } = useTranslation();
  if (!items.length) return null;
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="grid gap-2">
        {items.map((item, i) => (
          <li
            key={`${item.slotId}-${i}`}
            className={
              muted
                ? 'rounded-md bg-surface/60 px-3.5 py-2.5'
                : 'rounded-md bg-unclear-bg/50 px-3.5 py-2.5'
            }
          >
            <p className="font-display text-quote">“{item.quote}”</p>
            {showWas && item.was && (
              <p className="text-sm text-text-muted">
                {t('scope.was', { text: item.was.statement })}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
