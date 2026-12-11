import type { Analysis } from '@briefready/shared';
import { Copy, Link2, MessageCircle, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ShareRow } from '../../db/db';
import { activeShares } from '../../db/db';
import { timeUntil } from '../../lib/display';
import { createShare, revokeShare, shareSnapshot } from '../../lib/shares';
import { composeProfile, useSettings } from '../../state/settings';
import { copyText } from '../review/QuestionsPanel';
import { Button } from '../ui/Button';
import { ResponsiveSheet } from '../ui/ResponsiveSheet';
import { Banner } from '../ui/States';
import { toast } from '../ui/Toaster';
import { Switch } from '../ui/Toggles';

/**
 * Share flow (docs/04 §5.4): "Create a link your client can open for 7 days", with contact details hidden by
 * default. The client can answer the brief's questions on it. Once made: copy it, send it on WhatsApp, share
 * it, or revoke it. The link (and its revoke token) is kept on this device.
 */
export function ShareDialog({
  analysis,
  open,
  onOpenChange,
}: {
  analysis: Analysis;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const settings = useSettings();
  const [hideContacts, setHideContacts] = useState(settings.hideContactsInShares);
  const [link, setLink] = useState<ShareRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // A link this device already made for this brief is shown again rather than making a second one.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void activeShares(analysis.id).then((rows) => alive && setLink(rows[0] ?? null));
    return () => {
      alive = false;
    };
  }, [open, analysis.id]);

  const create = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const snapshot = shareSnapshot(analysis, {
        hideContacts,
        includeOriginal: settings.includeOriginal,
        profile: composeProfile(settings.profile),
        locale: settings.clientLanguage,
      });
      setLink(await createShare(analysis, snapshot));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const revoke = async () => {
    if (!link) return;
    setBusy(true);
    try {
      await revokeShare(link);
      setLink(null);
      toast(t('share.revoked'));
    } catch {
      toast(t('share.revokeFailed'));
    } finally {
      setBusy(false);
    }
  };
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('share.title')}
      description={link ? t('share.readyBody') : t('share.body')}
    >
      {link ? (
        <div className="grid gap-4 pb-2">
          <div className="flex items-center gap-2 rounded-md bg-surface px-3.5 py-2.5">
            <Link2 aria-hidden="true" className="size-4 shrink-0 text-text-muted" />
            <input
              readOnly
              value={link.url}
              aria-label={t('share.linkLabel')}
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </div>
          <p className="text-sm text-text-muted">
            {t('share.expires', { when: timeUntil(link.expiresAt) })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              leading={<Copy className="size-4" />}
              onClick={() => copyText(link.url, t('share.copied'), t('ui.copyFailed'))}
            >
              {t('share.copy')}
            </Button>
            <Button asChild variant="secondary">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(t('share.whatsappText', { url: link.url }))}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle aria-hidden="true" className="size-4" />
                {t('share.whatsapp')}
              </a>
            </Button>
            {canShare && (
              <Button
                variant="secondary"
                leading={<Share2 className="size-4" />}
                onClick={() =>
                  navigator.share({ title: link.title, url: link.url }).catch(() => undefined)
                }
              >
                {t('share.native')}
              </Button>
            )}
            <Button variant="secondary" disabled={busy} onClick={() => void revoke()}>
              {t('share.revoke')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 pb-2">
          <Switch
            label={t('share.hideContacts')}
            hint={t('share.hideContactsHint')}
            checked={hideContacts}
            onChange={setHideContacts}
          />
          {failed && <Banner tone="warning">{t('share.failed')}</Banner>}
          <div>
            <Button disabled={busy} onClick={() => void create()}>
              {busy ? t('share.creating') : t('share.create')}
            </Button>
          </div>
        </div>
      )}
    </ResponsiveSheet>
  );
}
