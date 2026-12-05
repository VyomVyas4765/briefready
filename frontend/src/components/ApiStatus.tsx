import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchHealth } from '../lib/api';

type Status =
  { state: 'checking' } | { state: 'connected'; engineVersion: string } | { state: 'unavailable' };

/** Small status line showing whether the API answers. Temporary: proves the web app can reach the API. */
export function ApiStatus() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<Status>({ state: 'checking' });

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((health) => setStatus({ state: 'connected', engineVersion: health.engineVersion }))
      .catch(() => {
        if (!controller.signal.aborted) setStatus({ state: 'unavailable' });
      });
    return () => controller.abort();
  }, []);

  let label: string;
  switch (status.state) {
    case 'checking':
      label = t('apiStatus.checking');
      break;
    case 'connected':
      label = t('apiStatus.connected', { version: status.engineVersion });
      break;
    case 'unavailable':
      label = t('apiStatus.unavailable');
      break;
  }

  return (
    <p
      role="status"
      aria-live="polite"
      className="text-sm text-text-muted"
      data-state={status.state}
    >
      {label}
    </p>
  );
}
