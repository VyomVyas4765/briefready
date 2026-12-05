import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/** Sets the browser tab title: "Page · BriefReady", or just "BriefReady" when no page title is given. */
export function PageTitle({ title }: { title?: string }) {
  const { t } = useTranslation();
  const appName = t('app.titleSuffix');
  const full = title ? `${title} · ${appName}` : appName;

  useEffect(() => {
    document.title = full;
  }, [full]);

  return null;
}
