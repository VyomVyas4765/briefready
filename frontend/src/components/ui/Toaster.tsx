import { Toaster as Sonner } from 'sonner';
import { useIsPhone } from '../../lib/useOnline';

export { toast } from 'sonner';

/**
 * Toasts ("Copied", "Deleted · Undo"), styled as small ink pills. Bottom centre on larger screens; at the top
 * on phones, where the bottom holds the action bar, menus and sheets a toast would otherwise cover.
 * Undo toasts pass `duration: 6000` (docs/04 §6).
 */
export function Toaster() {
  const phone = useIsPhone();
  return (
    <Sonner
      position={phone ? 'top-center' : 'bottom-center'}
      offset={24}
      mobileOffset={{ top: 'calc(12px + env(safe-area-inset-top))' }}
      gap={8}
      // Undo toasts can follow each other quickly: show them all at full size, so each Undo stays usable.
      expand
      visibleToasts={3}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            'flex w-full items-center gap-3 rounded-lg bg-ink px-4 py-3 text-sm text-white shadow-float font-ui sm:w-auto sm:min-w-72',
          title: 'font-medium',
          description: 'text-white/70',
          actionButton:
            'ml-auto min-h-9 shrink-0 rounded-sm bg-white/12 px-3 text-sm font-semibold whitespace-nowrap text-white hover:bg-white/20',
          cancelButton: 'min-h-9 rounded-sm px-3 text-sm text-white/70',
          icon: 'text-white/80',
        },
      }}
    />
  );
}
