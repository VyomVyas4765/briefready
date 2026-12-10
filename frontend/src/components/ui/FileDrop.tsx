import { FileUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { useId, useRef, useState } from 'react';
import { cx } from '../../lib/cx';

interface FileDropProps {
  /** e.g. ".txt,.zip" */
  accept: string;
  onFile: (file: File) => void;
  /** Gets every dropped file instead (e.g. several screenshots); the picker still uses `onFile`. */
  onDropFiles?: (files: File[]) => void;
  label: ReactNode;
  hint?: ReactNode;
  /** Wraps other content (the paste card) so the whole area accepts a dropped file. */
  children?: ReactNode;
  className?: string;
}

/**
 * A file picker that is also a drop zone. With `children`, the children render as-is and the whole area lights
 * up when a file is dragged over it; without, it renders a compact keycap-style button.
 */
export function FileDrop({
  accept,
  onFile,
  onDropFiles,
  label,
  hint,
  children,
  className,
}: FileDropProps) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const depth = useRef(0);

  const take = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onFile(file);
  };

  return (
    <div
      className={cx('relative', className)}
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        depth.current += 1;
        setOver(true);
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        depth.current = 0;
        setOver(false);
        if (onDropFiles) onDropFiles([...e.dataTransfer.files]);
        else take(e.dataTransfer.files);
      }}
    >
      <input
        ref={input}
        id={inputId}
        type="file"
        accept={accept}
        aria-label={typeof label === 'string' ? label : undefined}
        className="peer sr-only"
        onChange={(e) => {
          take(e.currentTarget.files);
          e.currentTarget.value = '';
        }}
      />
      {children ?? (
        <label
          htmlFor={inputId}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md bg-bg px-5 text-control font-medium text-text shadow-key transition-colors duration-150 hover:bg-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
        >
          <FileUp aria-hidden="true" className="size-[18px] text-text-muted" />
          {label}
        </label>
      )}
      {children && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:right-2"
        >
          {label}
        </button>
      )}
      {hint && !children && <p className="mt-1.5 text-sm text-text-muted">{hint}</p>}
      {over && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-lg bg-accent-soft/90 shadow-drop"
        >
          <span className="inline-flex items-center gap-2 font-medium text-accent">
            <FileUp className="size-5" />
            {label}
          </span>
        </div>
      )}
    </div>
  );
}

/** Opens the file picker of the nearest FileDrop from any button (used by the Home "Import" key). */
export function openFilePicker(container: HTMLElement | null) {
  container?.querySelector<HTMLInputElement>('input[type="file"]')?.click();
}
