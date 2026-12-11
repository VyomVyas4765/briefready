import { X } from 'lucide-react';
import { Dialog as RadixDialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';
import { tourDialogProps, useTour } from '../../lib/tour';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons, right-aligned on desktop, stacked full-width on phone. */
  footer?: ReactNode;
  size?: 'sm' | 'md';
}

/**
 * A centred dialog on paper. Focus is trapped and restored on close; Esc and the overlay close it. During the
 * guided tour it opens without trapping focus (see `tourDialogProps`), so the tour's card stays usable.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = 'sm',
}: DialogProps) {
  const { t } = useTranslation();
  const touring = useTour((s) => s.on);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange} modal={!touring}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px] data-[state=open]:animate-[fade-in_200ms_ease-out]" />
        <RadixDialog.Content
          className={cx(
            'fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 gap-5 overflow-y-auto rounded-xl bg-bg p-6 shadow-float sm:p-7',
            'data-[state=open]:animate-[dialog-in_240ms_var(--ease-out)]',
            size === 'sm' ? 'max-w-[440px]' : 'max-w-[600px]',
          )}
          {...tourDialogProps(touring)}
        >
          <div className="grid gap-2 pr-10">
            <RadixDialog.Title className="font-display-tight text-xl">{title}</RadixDialog.Title>
            {description ? (
              <RadixDialog.Description className="text-text-muted">
                {description}
              </RadixDialog.Description>
            ) : (
              <RadixDialog.Description className="sr-only">{title}</RadixDialog.Description>
            )}
          </div>
          {children}
          {footer && (
            // Stays in reach when the content scrolls (a long list of answers to review).
            <div className="sticky -bottom-6 -mx-6 -mb-6 flex flex-col-reverse gap-2.5 bg-bg px-6 pt-3 pb-6 sm:-bottom-7 sm:-mx-7 sm:-mb-7 sm:flex-row sm:justify-end sm:px-7 sm:pb-7 [&>*]:w-full sm:[&>*]:w-auto">
              {footer}
            </div>
          )}
          <RadixDialog.Close
            data-dialog-close=""
            aria-label={t('ui.close')}
            className="absolute top-4 right-4 inline-grid size-11 place-items-center rounded-md text-text-muted hover:bg-surface hover:text-text"
          >
            <X aria-hidden="true" className="size-[18px]" />
          </RadixDialog.Close>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
