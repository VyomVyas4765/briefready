import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Kbd, modKey } from '../ui/Kbd';
import { Banner } from '../ui/States';

/** The desktop shortcuts list (docs/04 §6), opened with "?". Wired to the keys in Stage 9. */
export function KeyboardShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const mod = modKey();
  const rows: Array<[string[], string]> = [
    [[mod, 'Enter'], t('shortcuts.analyse')],
    [[mod, 'Shift', 'C'], t('shortcuts.copy')],
    [['1', '2', '3'], t('shortcuts.piles')],
    [['E'], t('shortcuts.edit')],
    [['Esc'], t('shortcuts.close')],
    [['?'], t('shortcuts.show')],
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t('shortcuts.title')}>
      <dl className="grid gap-1">
        {rows.map(([keys, action]) => (
          <div
            key={action}
            className="flex min-h-11 items-center justify-between gap-4 rounded-sm px-1"
          >
            <dt className="text-text">{action}</dt>
            <dd className="flex items-center gap-1">
              {keys.map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}

/** "Install BriefReady" offer. Shown only when the browser says the app can be installed (Stage 9). */
export function InstallPrompt({
  onInstall,
  onDismiss,
}: {
  onInstall: () => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Banner
      tone="info"
      title={t('install.title')}
      action={
        <span className="flex gap-1.5">
          <Button size="sm" variant="ghost" onClick={onDismiss}>
            {t('install.notNow')}
          </Button>
          <Button size="sm" onClick={onInstall} leading={<Download className="size-4" />}>
            {t('install.install')}
          </Button>
        </span>
      }
    >
      {t('install.body')}
    </Banner>
  );
}
