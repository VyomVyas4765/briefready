import { MoreHorizontal, Pencil } from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import { MotionProvider } from '../MotionProvider';
import type { ReactNode } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';
import { IconButton } from '../ui/IconButton';
import type { MenuAction } from '../ui/Overlays';
import { DropdownMenu } from '../ui/Overlays';
import { useAutoGrow } from '../ui/Field';
import type { BadgeStatus } from './StatusBadge';
import { StatusBadge } from './StatusBadge';

interface ItemCardProps {
  status: BadgeStatus;
  clientMode?: boolean;
  /** The point in BriefReady's words. Editable when `onCommit` is given. */
  statement?: string;
  /** Called with the new text when an edit is confirmed (blur or Enter). The edit guard runs on this. */
  onCommit?: (text: string) => void;
  /** Quotes, readings, "why" lines: the body of the card. */
  children?: ReactNode;
  /** Small facts under the body: who decides, impact. */
  meta?: ReactNode;
  /** A callout or buttons at the bottom (edit-guard message, "Add answer"). */
  footer?: ReactNode;
  actions?: readonly MenuAction[];
  /** Briefly pulses the card, e.g. after tapping its highlight in the original request. */
  pulse?: boolean;
  id?: string;
  className?: string;
  /** The Brief's row: badge, statement and actions on one line, the client's words under it, no meta. */
  dense?: boolean;
}

/** One point in a pile: badge, statement, the client's words, and its actions. */
function ItemCardAnimated({
  status,
  clientMode,
  statement,
  onCommit,
  children,
  meta,
  footer,
  actions,
  pulse,
  id,
  className,
  dense,
}: ItemCardProps) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const menu = actions && actions.length > 0 && (
    <DropdownMenu
      actions={actions}
      trigger={<IconButton label={t('brief.moreActions')} icon={<MoreHorizontal />} />}
    />
  );
  const statementNode =
    statement !== undefined &&
    (onCommit ? (
      <EditableStatement text={statement} onCommit={onCommit} />
    ) : (
      <p className="text-statement leading-snug font-medium">{statement}</p>
    ));
  return (
    <m.article
      id={id}
      tabIndex={-1}
      data-editable=""

      layout={!reduced}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className={cx(
        dense
          ? 'grid content-start gap-1 rounded-md bg-surface/60 py-2.5 pr-1.5 pl-4 focus-visible:outline-2'
          : 'grid content-start gap-3 rounded-lg bg-bg p-5 shadow-card focus-visible:outline-2',
        pulse && 'animate-[pulse-ring_0.6s_ease-out_2]',
        className,
      )}
    >
      {dense ? (
        // One line: badge, the statement (or the client's words when there's no statement), actions.
        <>
          <div className="flex items-start gap-2.5">
            <StatusBadge
              status={status}
              clientMode={clientMode}
              size="sm"
              className="mt-1.5 shrink-0"
            />
            <div className="grid min-w-0 flex-1 gap-1 pt-0.5">
              {statement !== undefined ? statementNode : children}
            </div>
            {menu}
          </div>
          {statement !== undefined && children && <div className="grid gap-1 pr-3">{children}</div>}
        </>
      ) : (
        <>
          <div className="-my-1 -mr-2 flex items-center justify-between gap-3">
            <StatusBadge status={status} clientMode={clientMode} />
            {menu}
          </div>
          {statementNode}
          {children}
        </>
      )}
      {meta && !dense && (
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-meta text-text-muted">
          {meta}
        </div>
      )}
      {footer}
    </m.article>
  );
}

/** Statement text that turns into a field on click (or Enter): Enter or blur saves, Esc cancels. */
function EditableStatement({ text, onCommit }: { text: string; onCommit: (text: string) => void }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const field = useRef<HTMLTextAreaElement | null>(null);
  const grow = useAutoGrow(field, 1, 6);

  useLayoutEffect(() => {
    if (!editing) return;
    grow();
    field.current?.focus();
    field.current?.select();
  }, [editing, grow]);

  const finish = (save: boolean) => {
    setEditing(false);
    const next = draft.trim();
    if (save && next && next !== text) onCommit(next);
  };

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => {
          // Start from the current text each time, so a cancelled edit never comes back.
          setDraft(text);
          setEditing(true);
        }}
        aria-label={t('brief.editStatement', { text })}
        data-edit-trigger=""
        className="group -mx-2 flex items-start gap-2 rounded-sm px-2 py-0.5 text-left text-statement leading-snug font-medium hover:bg-surface"
      >
        <span className="flex-1">{text}</span>
        <Pencil
          aria-hidden="true"
          className="mt-1 size-4 shrink-0 text-text-subtle opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      </button>
    );
  }
  return (
    <textarea
      ref={field}
      value={draft}
      rows={1}
      aria-label={t('brief.statementLabel')}
      onChange={(e) => {
        setDraft(e.target.value);
        grow();
      }}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          finish(true);
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          finish(false);
        }
      }}
      className="-mx-2 w-[calc(100%+16px)] resize-none rounded-sm bg-surface px-2 py-0.5 text-statement leading-snug font-medium shadow-focus focus:outline-none"
    />
  );
}

/** ItemCard, wrapped in its own motion provider (see components/MotionProvider.tsx). */
export function ItemCard(props: Parameters<typeof ItemCardAnimated>[0]) {
  return (
    <MotionProvider>
      <ItemCardAnimated {...props} />
    </MotionProvider>
  );
}
