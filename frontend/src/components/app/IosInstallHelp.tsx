import { Share, SquarePlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../ui/Dialog';

/** iPhone and iPad: how to add BriefReady to the Home Screen (iOS has no install prompt). */
export function IosInstallHelp({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t('install.iosTitle')}>
      <ol className="grid gap-3">
        <li className="flex items-start gap-3">
          <Share aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent" />
          {t('install.iosStep1')}
        </li>
        <li className="flex items-start gap-3">
          <SquarePlus aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent" />
          {t('install.iosStep2')}
        </li>
      </ol>
    </Dialog>
  );
}
