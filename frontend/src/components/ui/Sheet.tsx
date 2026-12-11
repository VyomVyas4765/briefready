import { AnimatePresence, m, useDragControls, useReducedMotion } from 'motion/react';
import { MotionProvider } from '../MotionProvider';
import { Dialog as RadixDialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';
import { tourDialogProps, useTour } from '../../lib/tour';

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** `tall` opens at 90% of the screen (full text, editors); `auto` fits the content. */
  height?: 'auto' | 'tall';
}

/**
 * The phone bottom sheet: slides up with a spring, has a drag handle, and closes when dragged down far or fast
 * enough. A Radix dialog underneath, so focus is trapped and Esc works.
 */
function SheetAnimated({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  height = 'auto',
}: SheetProps) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const drag = useDragControls();
  const touring = useTour((s) => s.on);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange} modal={!touring}>
      <AnimatePresence>
        {open && (
          <RadixDialog.Portal forceMount>
            <RadixDialog.Overlay asChild forceMount>
              <m.div
                className="fixed inset-0 z-50 bg-ink/40"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduced ? 0 : 0.2 }}
              />
            </RadixDialog.Overlay>
            <RadixDialog.Content asChild forceMount {...tourDialogProps(touring)}>
              <m.div
                className={cx(
                  'fixed inset-x-0 bottom-0 z-50 flex flex-col rounded-t-xl bg-bg shadow-sheet focus-visible:outline-none',
                  height === 'tall' ? 'h-[90dvh]' : 'max-h-[90dvh]',
                )}
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={
                  reduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 40 }
                }
                drag={reduced ? false : 'y'}
                dragListener={false}
                dragControls={drag}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.6 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 120 || info.velocity.y > 600) onOpenChange(false);
                }}
              >
                <div
                  className="flex shrink-0 cursor-grab touch-none justify-center pt-2.5 pb-1 active:cursor-grabbing"
                  onPointerDown={(e) => drag.start(e)}
                >
                  <span aria-hidden="true" className="h-1.5 w-10 rounded-full bg-surface-3" />
                </div>
                <div className="flex items-start justify-between gap-4 px-5 pt-2 pb-3">
                  <div className="grid gap-1">
                    <RadixDialog.Title className="font-display-tight text-xl">
                      {title}
                    </RadixDialog.Title>
                    {description ? (
                      <RadixDialog.Description className="text-sm text-text-muted">
                        {description}
                      </RadixDialog.Description>
                    ) : (
                      <RadixDialog.Description className="sr-only">{title}</RadixDialog.Description>
                    )}
                  </div>
                  <RadixDialog.Close
                    data-dialog-close=""
                    className="-mt-1 -mr-2 inline-grid size-11 shrink-0 place-items-center rounded-md text-sm font-medium text-accent hover:bg-accent-soft"
                  >
                    {t('ui.done')}
                  </RadixDialog.Close>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
                  {children}
                </div>
                {footer && (
                  <div className="flex gap-2.5 px-5 pt-3 pb-safe shadow-divider-top">{footer}</div>
                )}
              </m.div>
            </RadixDialog.Content>
          </RadixDialog.Portal>
        )}
      </AnimatePresence>
    </RadixDialog.Root>
  );
}

/** Sheet, wrapped in its own motion provider (see components/MotionProvider.tsx). */
export function Sheet(props: Parameters<typeof SheetAnimated>[0]) {
  return (
    <MotionProvider>
      <SheetAnimated {...props} />
    </MotionProvider>
  );
}
