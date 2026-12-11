import { ENGINE_VERSION } from '@briefready/shared';
import type { Mode } from '@briefready/shared';
import { ExternalLink, Keyboard } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { KeyboardShortcutsDialog } from '../components/app/Extras';
import { InstallButton } from '../components/app/InstallOffer';
import { PageTitle } from '../components/PageTitle';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { TextField } from '../components/ui/Field';
import { Tabs, TabPanel } from '../components/ui/Tabs';
import { toast } from '../components/ui/Toaster';
import { RadioGroup, Switch } from '../components/ui/Toggles';
import type { Language } from '../i18n';
import { LANGUAGES } from '../i18n';
import { LANGUAGE_NAMES } from '../shells/LanguageSwitch';
import type { ShareRow } from '../db/db';
import { activeShares, clearAllData } from '../db/db';
import { timeUntil } from '../lib/display';
import { revokeShare } from '../lib/shares';
import type { CopyFormat, Profile } from '../state/settings';
import { SETTINGS_KEY, useSettings } from '../state/settings';
import '../i18n/extra';

type Tab = 'profile' | 'preferences' | 'privacy' | 'about';
const TABS: Tab[] = ['profile', 'preferences', 'privacy', 'about'];
const REPO_URL = 'https://github.com/VyomVyas4765/briefready';

/** Settings (docs/04 §5.8). Everything here stays in this browser. `?tab=privacy` deep-links a tab. */
export function SettingsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab') as Tab | null;
  const tab: Tab = requested && TABS.includes(requested) ? requested : 'profile';

  return (
    <section className="mx-auto grid w-full max-w-doc grid-cols-[minmax(0,1fr)] gap-6">
      <PageTitle title={t('pages.settings.title')} />
      <h1 className="font-display-tight text-2xl md:text-3xl">{t('pages.settings.title')}</h1>
      <Tabs<Tab>
        label={t('settings.sections')}
        value={tab}
        onChange={(next) => setParams({ tab: next }, { replace: true })}
        // Four long labels don't fit a phone's width: the bar scrolls sideways instead of squeezing them.
        listClassName="max-w-full"
        tabs={TABS.map((value) => ({ value, label: t(`settings.tab.${value}`) }))}
      >
        <TabPanel value="profile" className="pt-5">
          <ProfileTab />
        </TabPanel>
        <TabPanel value="preferences" className="pt-5">
          <PreferencesTab />
        </TabPanel>
        <TabPanel value="privacy" className="pt-5">
          <PrivacyTab />
        </TabPanel>
        <TabPanel value="about" className="pt-5">
          <AboutTab />
        </TabPanel>
      </Tabs>
    </section>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-5 rounded-xl bg-bg p-5 shadow-card sm:p-7">{children}</div>;
}

function ProfileTab() {
  const { t } = useTranslation();
  const profile = useSettings((s) => s.profile);
  const setProfile = useSettings((s) => s.setProfile);
  const field = (key: keyof Profile, type = 'text', autoComplete?: string) => (
    <TextField
      label={t(`settings.profile.${key}`)}
      type={type}
      value={profile[key]}
      autoComplete={autoComplete}
      placeholder={t(`settings.profile.${key}Placeholder`)}
      onChange={(e) => setProfile({ [key]: e.target.value })}
    />
  );
  return (
    <Card>
      <p className="text-sm text-text-muted">{t('settings.profile.helper')}</p>
      {field('name', 'text', 'name')}
      {field('role', 'text', 'organization-title')}
      {field('businessName', 'text', 'organization')}
      {field('email', 'email', 'email')}
      {field('phone', 'tel', 'tel')}
    </Card>
  );
}

function PreferencesTab() {
  const { t } = useTranslation();
  const s = useSettings();
  const languages = LANGUAGES.map((value) => ({
    value,
    label: <span lang={value}>{LANGUAGE_NAMES[value]}</span>,
  }));
  return (
    <Card>
      <div className="grid gap-1.5">
        <RadioGroup<Language>
          label={t('settings.prefs.language')}
          value={s.language}
          onChange={(language) => s.set({ language })}
          options={languages}
        />
        <p className="text-sm text-text-muted">{t('settings.prefs.languageNote')}</p>
      </div>
      <div className="grid gap-1.5">
        <RadioGroup<Language>
          label={t('settings.prefs.clientLanguage')}
          value={s.clientLanguage}
          onChange={(clientLanguage) => s.set({ clientLanguage })}
          options={languages}
        />
        <p className="text-sm text-text-muted">{t('settings.prefs.clientLanguageHint')}</p>
      </div>
      <RadioGroup<Mode>
        label={t('settings.prefs.defaultMode')}
        value={s.defaultMode}
        onChange={(defaultMode) => s.set({ defaultMode })}
        options={[
          { value: 'freelancer', label: t('home.modeFreelancer') },
          { value: 'client', label: t('home.modeClient') },
        ]}
      />
      <RadioGroup<CopyFormat>
        label={t('settings.prefs.copyFormat')}
        value={s.copyFormat}
        onChange={(copyFormat) => s.set({ copyFormat })}
        options={[
          { value: 'text', label: t('settings.prefs.text') },
          { value: 'whatsapp', label: t('settings.prefs.whatsapp') },
          { value: 'markdown', label: t('settings.prefs.markdown') },
        ]}
      />
      <Switch
        label={t('settings.prefs.includeOriginal')}
        checked={s.includeOriginal}
        onChange={(includeOriginal) => s.set({ includeOriginal })}
      />
      <Switch
        label={t('settings.prefs.hideContacts')}
        hint={t('settings.prefs.hideContactsHint')}
        checked={s.hideContactsInShares}
        onChange={(hideContactsInShares) => s.set({ hideContactsInShares })}
      />
      <RadioGroup<'system' | 'reduced'>
        label={t('settings.prefs.motion')}
        value={s.motion}
        onChange={(motion) => s.set({ motion })}
        options={[
          { value: 'system', label: t('settings.prefs.motionSystem') },
          { value: 'reduced', label: t('settings.prefs.motionReduced') },
        ]}
      />
    </Card>
  );
}

function PrivacyTab() {
  const { t } = useTranslation();
  const [links, setLinks] = useState<ShareRow[] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const reload = () => activeShares().then(setLinks, () => setLinks([]));
  useEffect(() => {
    void reload();
  }, []);

  const revoke = async (row: ShareRow) => {
    try {
      await revokeShare(row);
      toast(t('share.revoked'));
    } catch {
      toast(t('share.revokeFailed'));
    }
    await reload();
  };
  const deleteEverything = async () => {
    setBusy(true);
    // Revoke every link this device made (best effort: the database deletes them in 7 days anyway).
    await Promise.allSettled((links ?? []).map((row) => revokeShare(row)));
    await clearAllData();
    useSettings.getState().reset();
    localStorage.removeItem(SETTINGS_KEY);
    setBusy(false);
    setConfirming(false);
    setTyped('');
    await reload();
    toast(t('settings.privacy.deleted'));
  };

  const facts = ['original', 'masked', 'briefs', 'shares', 'profile', 'tracking'] as const;
  return (
    <div className="grid gap-5">
      <Card>
        <h2 className="font-medium">{t('settings.privacy.title')}</h2>
        <dl className="grid gap-3">
          {facts.map((fact) => (
            <div key={fact} className="grid gap-0.5 sm:grid-cols-[12rem_1fr] sm:gap-4">
              <dt className="font-medium">{t(`settings.privacy.${fact}.what`)}</dt>
              <dd className="text-text-muted">{t(`settings.privacy.${fact}.where`)}</dd>
            </div>
          ))}
        </dl>
        <Link
          to="/privacy"
          className="justify-self-start text-sm font-medium text-accent hover:underline"
        >
          {t('settings.privacy.readPolicy')}
        </Link>
      </Card>

      <Card>
        <h2 className="font-medium">{t('settings.privacy.linksTitle')}</h2>
        {links && links.length === 0 && (
          <p className="text-sm text-text-muted">{t('settings.privacy.noLinks')}</p>
        )}
        {links && links.length > 0 && (
          <ul className="grid gap-2">
            {links.map((row) => (
              <li
                key={row.shareId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-surface px-4 py-3"
              >
                <span className="grid min-w-0">
                  <a href={row.url} className="truncate font-medium hover:underline">
                    {row.title}
                  </a>
                  <span className="text-sm text-text-muted">
                    {t('share.expires', { when: timeUntil(row.expiresAt) })}
                  </span>
                </span>
                <Button size="sm" variant="secondary" onClick={() => void revoke(row)}>
                  {t('share.revoke')}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-3 rounded-xl bg-missing-bg/50 p-5 sm:p-7">
        <h2 className="font-medium text-missing">{t('settings.privacy.dangerTitle')}</h2>
        <p className="text-sm text-text-muted">{t('settings.privacy.dangerBody')}</p>
        <div>
          <Button variant="danger" onClick={() => setConfirming(true)}>
            {t('settings.privacy.deleteAll')}
          </Button>
        </div>
      </div>

      <Dialog
        open={confirming}
        onOpenChange={(open) => {
          setConfirming(open);
          if (!open) setTyped('');
        }}
        title={t('settings.privacy.confirmTitle')}
        description={t('settings.privacy.confirmBody')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {t('ui.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={typed !== 'DELETE' || busy}
              onClick={() => void deleteEverything()}
            >
              {t('settings.privacy.deleteAll')}
            </Button>
          </>
        }
      >
        <TextField
          label={t('settings.privacy.typeDelete')}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
        />
      </Dialog>
    </div>
  );
}

function AboutTab() {
  const { t } = useTranslation();
  const [shortcuts, setShortcuts] = useState(false);
  return (
    <Card>
      <dl className="grid gap-2 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-text-muted">{t('settings.about.appVersion')}</dt>
          <dd>{__APP_VERSION__}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-text-muted">{t('settings.about.engineVersion')}</dt>
          <dd>{ENGINE_VERSION}</dd>
        </div>
      </dl>
      <p>{t('settings.about.credit')}</p>
      <ul className="grid gap-2">
        <li>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-accent hover:underline"
          >
            {t('settings.about.github')} <ExternalLink aria-hidden="true" className="size-3.5" />
          </a>
        </li>
        <li>
          <Link to="/privacy" className="font-medium text-accent hover:underline">
            {t('nav.privacy')}
          </Link>
        </li>
        <li>
          <Link to="/terms" className="font-medium text-accent hover:underline">
            {t('nav.terms')}
          </Link>
        </li>
        <li>
          <Link to="/about" className="font-medium text-accent hover:underline">
            {t('settings.about.contact')}
          </Link>
        </li>
      </ul>
      <div className="flex flex-wrap gap-2">
        <InstallButton />
        <Button
          variant="secondary"
          leading={<Keyboard className="size-4" />}
          onClick={() => setShortcuts(true)}
        >
          {t('settings.about.shortcuts')}
        </Button>
      </div>
      <KeyboardShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />
    </Card>
  );
}
