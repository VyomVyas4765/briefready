import { Download } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useInstall } from '../../lib/install';
import { Button } from '../ui/Button';
import { Banner } from '../ui/States';

// The iPhone instructions use a dialog: it loads only when asked for, keeping Home's first download small.
const IosInstallHelp = lazy(async () => ({
  default: (await import('./IosInstallHelp')).IosInstallHelp,
}));

function useIosHelp() {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  const show = () => {
    setUsed(true);
    setOpen(true);
  };
  const dialog = used ? (
    <Suspense fallback={null}>
      <IosInstallHelp open={open} onOpenChange={setOpen} />
    </Suspense>
  ) : null;
  return { show, dialog };
}

/** Home's "Install BriefReady" banner: once, dismissible; on iPhone it explains Add to Home Screen. */
export function InstallOffer() {
  const { t } = useTranslation();
  const install = useInstall();
  const ios = useIosHelp();
  if (!install.how || install.dismissed) return null;
  return (
    <>
      <Banner
        tone="info"
        title={t('install.title')}
        action={
          <span className="flex gap-1.5">
            <Button size="sm" variant="ghost" onClick={install.dismiss}>
              {t('install.notNow')}
            </Button>
            <Button
              size="sm"
              leading={<Download className="size-4" />}
              onClick={() => (install.how === 'ios' ? ios.show() : void install.install())}
            >
              {t('install.install')}
            </Button>
          </span>
        }
      >
        {t('install.body')}
      </Banner>
      {ios.dialog}
    </>
  );
}

/** Settings → About: "Install app" when the browser can install it (or how to, on iPhone). */
export function InstallButton() {
  const { t } = useTranslation();
  const install = useInstall();
  const ios = useIosHelp();
  if (!install.how) return null;
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => (install.how === 'ios' ? ios.show() : void install.install())}
      >
        {t('install.installApp')}
      </Button>
      {ios.dialog}
    </>
  );
}
