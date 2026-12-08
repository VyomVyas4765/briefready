import type { CompiledLexicon, Highlight } from '@briefready/shared';
import { ENGINE, compileLexicon, instantScan } from '@briefready/shared';
import type { KeyboardEvent, ReactNode } from 'react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';
import { useAutoGrow } from '../ui/Field';

let lexicon: CompiledLexicon | undefined;
const getLexicon = () => (lexicon ??= compileLexicon());

/** How each kind of instant highlight is underlined (docs/05: wavy = could be read different ways, dotted = risk). */
export const HIGHLIGHT_STYLE: Record<Highlight['kind'], string> = {
  loaded: 'decoration-wavy decoration-unclear decoration-[1.5px]',
  urgency: 'decoration-wavy decoration-unclear decoration-[1.5px]',
  quantity: 'decoration-wavy decoration-unclear decoration-[1.5px]',
  like_ref: 'decoration-dotted decoration-missing decoration-[3px]',
  open_scope: 'decoration-dotted decoration-missing decoration-[3px]',
  injection: 'decoration-dotted decoration-missing decoration-[3px]',
  money: 'decoration-solid decoration-accent decoration-2',
  date: 'decoration-solid decoration-accent decoration-2',
};

/** Splits text into plain runs and highlighted runs, for a mirror of the text. */
export function segment(
  text: string,
  marks: readonly Highlight[],
): Array<{ text: string; kind?: Highlight['kind'] }> {
  const out: Array<{ text: string; kind?: Highlight['kind'] }> = [];
  let at = 0;
  for (const mark of [...marks].sort((a, b) => a.span.start - b.span.start)) {
    const { start, end } = mark.span;
    if (start < at || end > text.length || end <= start) continue;
    if (start > at) out.push({ text: text.slice(at, start) });
    out.push({ text: text.slice(start, end), kind: mark.kind });
    at = end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

interface HighlightTextAreaProps {
  value: string;
  onChange: (value: string) => void;
  label: ReactNode;
  hideLabel?: boolean;
  placeholder?: string;
  minRows?: number;
  maxRows?: number;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  className?: string;
  /** Extra content in the footer row, on the left of the character count. */
  footer?: ReactNode;
}

/**
 * The paste box with instant highlighting (docs/04 §4). A native textarea sits over a mirrored copy of its
 * text in which vague words, "like X" references, money and dates are underlined. The mirror is decorative
 * (aria-hidden); a summary line below says what was found. Scanning is debounced 50ms and painted on the next
 * animation frame, so typing never waits for it; spans that still match the text are kept in between scans.
 */
export function HighlightTextArea({
  value,
  onChange,
  label,
  hideLabel = false,
  placeholder,
  minRows = 8,
  maxRows = 18,
  onKeyDown,
  className,
  footer,
}: HighlightTextAreaProps) {
  const { t } = useTranslation();
  const id = useId();
  const field = useRef<HTMLTextAreaElement | null>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const grow = useAutoGrow(field, minRows, maxRows);
  const [scan, setScan] = useState(() => ({
    text: value,
    marks: instantScan(value, getLexicon()),
  }));

  useEffect(() => {
    if (value === scan.text) return;
    let frame = 0;
    const timer = window.setTimeout(() => {
      frame = requestAnimationFrame(() =>
        setScan({ text: value, marks: instantScan(value, getLexicon()) }),
      );
    }, 50);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [value, scan.text]);

  // Between scans, keep only the marks whose words are still exactly where they were.
  const marks = useMemo(
    () =>
      scan.text === value
        ? scan.marks
        : scan.marks.filter(
            ({ span }) =>
              value.slice(span.start, span.end) === scan.text.slice(span.start, span.end),
          ),
    [scan, value],
  );
  const runs = useMemo(() => segment(value, marks), [value, marks]);
  useLayoutEffect(grow, [grow, value]);

  const over = value.length > ENGINE.MAX_INPUT_CHARS;
  const syncScroll = () => {
    if (mirror.current && field.current) mirror.current.scrollTop = field.current.scrollTop;
  };
  const shared =
    'px-5 py-4 text-quote leading-paste whitespace-pre-wrap break-words [scrollbar-gutter:stable]';

  return (
    <div className={cx('grid gap-2', className)}>
      <label htmlFor={id} className={cx('text-sm font-medium', hideLabel && 'sr-only')}>
        {label}
      </label>
      <div className="relative rounded-md bg-surface shadow-focus-off transition-shadow duration-150 focus-within:bg-bg focus-within:shadow-focus hover:shadow-ring">
        <div
          ref={mirror}
          aria-hidden="true"
          className={cx(
            shared,
            'pointer-events-none absolute inset-0 overflow-hidden text-transparent',
          )}
        >
          {runs.map((run, i) =>
            run.kind ? (
              <mark
                key={i}
                className={cx(
                  'bg-transparent text-transparent underline underline-offset-[5px] [text-decoration-skip-ink:none]',
                  HIGHLIGHT_STYLE[run.kind],
                )}
              >
                {run.text}
              </mark>
            ) : (
              <span key={i}>{run.text}</span>
            ),
          )}
          {/* Keeps the mirror as tall as the field when the text ends with a line break. */}
          {'\u200b'}
        </div>
        <textarea
          ref={field}
          id={id}
          value={value}
          rows={minRows}
          placeholder={placeholder}
          spellCheck
          aria-describedby={`${id}-summary ${id}-count`}
          onChange={(e) => onChange(e.target.value)}
          onScroll={syncScroll}
          onKeyDown={onKeyDown}
          className={cx(
            shared,
            'relative block w-full resize-none bg-transparent text-text caret-accent placeholder:text-text-subtle focus:outline-none',
          )}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-meta text-text-muted">
        <span id={`${id}-summary`}>
          {footer}
          {marks.length > 0 && t('highlight.summary', { count: marks.length })}
        </span>
        <span id={`${id}-count`} className={cx('tabular-nums', over && 'font-medium text-unclear')}>
          {over
            ? t('highlight.overLimit', { max: ENGINE.MAX_INPUT_CHARS.toLocaleString('en-IN') })
            : t('highlight.count', {
                count: value.length.toLocaleString('en-IN'),
                max: ENGINE.MAX_INPUT_CHARS.toLocaleString('en-IN'),
              })}
        </span>
      </div>
    </div>
  );
}
