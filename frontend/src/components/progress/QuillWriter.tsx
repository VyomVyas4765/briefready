import { animate, m, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { MotionProvider } from '../MotionProvider';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';

/**
 * The signature animation (docs/04 §8): while BriefReady works, a quill writes each stage's label in ink, then
 * bobs gently until the next one. On `done` it writes "Your review is ready", draws a flourish under it, and
 * calls `onFinished` 600ms later. It never delays results: a new label simply starts writing over the old one.
 * Reduced motion: a still quill and the label.
 */
function QuillWriterAnimated({
  label,
  done = false,
  onFinished,
  className,
}: {
  /** The stage being worked on, e.g. "Asking 4 readers". */
  label: string;
  done?: boolean;
  onFinished?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const text = done ? t('quill.done') : label;
  const progress = useMotionValue(reduced ? 1 : 0);
  const flourish = useMotionValue(reduced ? 1 : 0);
  const textRef = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    setWidth(textRef.current?.offsetWidth ?? 0);
  }, [text]);

  useEffect(() => {
    if (reduced) {
      progress.set(1);
      flourish.set(done ? 1 : 0);
      if (done && onFinished) {
        const id = window.setTimeout(onFinished, 600);
        return () => window.clearTimeout(id);
      }
      return;
    }
    progress.set(0);
    flourish.set(0);
    // 0.8–1.4s per line, so short labels don't crawl and long ones don't drag.
    const duration = Math.min(1.4, Math.max(0.8, text.length * 0.045));
    const writing = animate(progress, 1, { duration, ease: 'linear' });
    let finishTimer: number | undefined;
    let flourishAnim: ReturnType<typeof animate> | undefined;
    if (done) {
      writing.then(() => {
        flourishAnim = animate(flourish, 1, { duration: 0.45, ease: [0.22, 1, 0.36, 1] });
        finishTimer = window.setTimeout(() => onFinished?.(), 600 + 450);
      });
    }
    return () => {
      writing.stop();
      flourishAnim?.stop();
      if (finishTimer) window.clearTimeout(finishTimer);
    };
  }, [text, done, reduced, progress, flourish, onFinished]);

  const clip = useTransform(progress, (p) => `inset(-30% ${((1 - p) * 100).toFixed(2)}% -30% 0)`);
  const quillX = useTransform(progress, (p) => p * width);
  const quillTilt = useTransform(progress, (p) => (p < 1 ? Math.sin(p * 28) * 6 : 0));
  const flourishLength = useTransform(flourish, (f) => f);

  return (
    <div className={cx('relative inline-flex min-h-11 items-end pl-9 text-accent', className)}>
      <span className="sr-only" aria-live="polite">
        {text}
      </span>
      <span aria-hidden="true" className="relative">
        <m.span
          ref={textRef}
          style={{ clipPath: clip }}
          className="inline-block font-hand text-hand whitespace-nowrap"
        >
          {text}
        </m.span>
        {done && (
          <svg
            viewBox="0 0 200 12"
            preserveAspectRatio="none"
            className="absolute -bottom-1.5 left-0 h-3 w-full overflow-visible"
          >
            <m.path
              d="M2 8 C 40 2, 90 12, 140 6 S 190 4, 198 7"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              style={{ pathLength: flourishLength }}
            />
          </svg>
        )}
      </span>
      {/* Three layers, so each transform has one owner: Motion moves it along the line, CSS bobs it while
          idle, Motion tilts it while writing. */}
      <m.span aria-hidden="true" className="absolute bottom-1.5 left-0 block" style={{ x: quillX }}>
        <span className={cx('block', !reduced && 'animate-[quill-bob_2.4s_ease-in-out_infinite]')}>
          <m.svg
            viewBox="0 0 34 34"
            className="block size-[34px]"
            style={{ rotate: quillTilt, originX: 0.15, originY: 0.95 }}
          >
            <path
              d="M30 3C20 4 12 10 8.5 20L7 26l2.2.8 2-5.6C20 19 27 12 30 3Z"
              fill="currentColor"
              opacity=".16"
            />
            <path
              d="M30 3C20 4 12 10 8.5 20M7 26l-2 6M12.5 15.5l7.5-1.2M16.5 11.2l6.8-1.3M20.5 7.6l5.5-1.2"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.6}
              strokeLinecap="round"
            />
          </m.svg>
        </span>
      </m.span>
    </div>
  );
}

/** QuillWriter, wrapped in its own motion provider (see components/MotionProvider.tsx). */
export function QuillWriter(props: Parameters<typeof QuillWriterAnimated>[0]) {
  return (
    <MotionProvider>
      <QuillWriterAnimated {...props} />
    </MotionProvider>
  );
}
