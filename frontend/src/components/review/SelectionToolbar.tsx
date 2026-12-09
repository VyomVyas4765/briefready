import { CheckCircle2, CircleHelp, Quote, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { cx } from '../../lib/cx';

/**
 * The small toolbar that floats above words selected in the original request. Pressing it must not clear
 * the selection, so pointer-down is cancelled; the click still fires.
 */
export function SelectionToolbar({
  rect,
  picking,
  onAdd,
  onUse,
  onClose,
}: {
  rect: DOMRect;
  /** "Pick a different quote" is waiting for words: offer "Use these words" instead of adding. */
  picking: boolean;
  onAdd: (status: 'confirmed' | 'unclear') => void;
  onUse: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const above = rect.top > 72;
  const style = {
    left: Math.min(Math.max(rect.left + rect.width / 2, 150), window.innerWidth - 150),
    top: above ? rect.top - 10 : rect.bottom + 10,
  };
  return createPortal(
    <div
      role="toolbar"
      aria-label={t('select.toolbar')}
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      style={style}
      className={cx(
        'fixed z-[60] flex -translate-x-1/2 items-center gap-1 rounded-lg bg-text p-1 text-bg shadow-pop',
        above && '-translate-y-full',
      )}
    >
      {picking ? (
        <ToolButton icon={<Quote />} onClick={onUse}>
          {t('select.useWords')}
        </ToolButton>
      ) : (
        <>
          <ToolButton icon={<CheckCircle2 />} onClick={() => onAdd('confirmed')}>
            {t('select.addConfirmed')}
          </ToolButton>
          <ToolButton icon={<CircleHelp />} onClick={() => onAdd('unclear')}>
            {t('select.markUnclear')}
          </ToolButton>
        </>
      )}
      <button
        type="button"
        aria-label={t('ui.close')}
        onClick={onClose}
        className="grid size-9 place-items-center rounded-md text-bg/70 hover:bg-bg/10 hover:text-bg"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>,
    document.body,
  );
}

function ToolButton({
  icon,
  children,
  onClick,
}: {
  icon: ReactNode;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap hover:bg-bg/10 [&_svg]:size-4"
    >
      <span aria-hidden="true">{icon}</span>
      {children}
    </button>
  );
}
