import { useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { useBriefStore } from '../state/briefStore';

/**
 * The installed app's share target (Android): "Share → BriefReady" from WhatsApp or any app lands here with
 * ?title&text&url. The browser extension's side panel comes here too, with the selected text after "#"
 * (#text=…), which the browser never sends to a server. The text goes into Home's paste box, ready to
 * analyse; leaving for Home drops it from the address.
 */
export function ShareTargetPage() {
  const [params] = useSearchParams();
  const { hash } = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const fromHash = new URLSearchParams(hash.slice(1));
    const parts = (['title', 'text', 'url'] as const)
      .map((key) => params.get(key) ?? fromHash.get(key))
      .map((part) => part?.trim() ?? '')
      .filter(Boolean);
    // Apps often repeat the title inside the text: keep each piece once.
    const text = [...new Set(parts)].join('\n');
    if (text) useBriefStore.getState().setDraftText(text);
    navigate('/app', { replace: true });
  }, [params, hash, navigate]);
  return <div className="min-h-dvh bg-bg" />;
}
