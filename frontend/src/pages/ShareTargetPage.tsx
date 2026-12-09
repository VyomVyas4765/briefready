import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useBriefStore } from '../state/briefStore';

/**
 * The installed app's share target (Android): "Share → BriefReady" from WhatsApp or any app lands here with
 * ?title&text&url. The text goes into Home's paste box, ready to analyse.
 */
export function ShareTargetPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  useEffect(() => {
    const parts = [params.get('title'), params.get('text'), params.get('url')]
      .map((part) => part?.trim() ?? '')
      .filter(Boolean);
    // Apps often repeat the title inside the text: keep each piece once.
    const text = [...new Set(parts)].join('\n');
    if (text) useBriefStore.getState().setDraftText(text);
    navigate('/app', { replace: true });
  }, [params, navigate]);
  return <div className="min-h-dvh bg-bg" />;
}
