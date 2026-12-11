import { ChevronLeft, ExternalLink, Files, LayoutGrid, Plus, Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  NavLink,
  Outlet,
  ScrollRestoration,
  useLocation,
  useMatches,
  useNavigate,
  useParams,
} from 'react-router';
import { scrollKey } from '../lib/scrollKey';
import { Brand } from '../components/Brand';
import type { FlowStep } from '../components/progress/StepIndicator';
import { StepIndicator } from '../components/progress/StepIndicator';
import { useBriefStore } from '../state/briefStore';
import { useSettings } from '../state/settings';
import { MAIN_CONTENT_ID, SkipLink } from '../components/SkipLink';
import { Button } from '../components/ui/Button';
import { IconButton } from '../components/ui/IconButton';
import { cx } from '../lib/cx';
import { isEmbedded } from '../lib/embed';
import { LanguageSwitch } from './LanguageSwitch';
import { NavBar, navLinkClass } from './NavBar';

/** Route `handle` for app screens: which flow step they are, and whether they bring their own phone action bar. */
export interface AppRouteHandle {
  step?: FlowStep;
  actionBar?: boolean;
}

function useRouteHandle(): AppRouteHandle {
  const matches = useMatches();
  const handle = [...matches].reverse().find((m) => m.handle)?.handle;
  return (handle as AppRouteHandle | undefined) ?? {};
}

const TABS = [
  { to: '/app', key: 'nav.new', icon: <Plus />, end: true },
  { to: '/app/briefs', key: 'nav.myBriefs', icon: <Files />, end: false },
  { to: '/app/examples', key: 'nav.examples', icon: <LayoutGrid />, end: false },
  { to: '/app/settings', key: 'nav.settings', icon: <Settings />, end: false },
] as const;

/**
 * The app's frame (docs/04 §3). Desktop: the glass nav with the step indicator in the middle on flow screens.
 * Phone: a compact bar (with back + steps on flow screens) and a glass tab bar at the bottom, which Review and
 * Brief replace with their own sticky action bar.
 */
export function AppShell() {
  const { t } = useTranslation();
  const { step, actionBar } = useRouteHandle();
  const location = useLocation();
  const hrefs = useStepHrefs();
  // Settings → Motion: "Reduced" turns animations down even when the system setting doesn't.
  const motionPref = useSettings((s) => s.motion);
  // Client mode names the steps Paste → Check → Improve.
  const [shortcuts, setShortcuts] = useState(false);
  useAppShortcuts(setShortcuts);
  const clientMode = useBriefStore((s) => (s.analysis?.mode ?? s.run.request?.mode) === 'client');
  // In the browser extension's side panel: the logo stays in the app, and the screen can move to a tab.
  const [embedded] = useState(isEmbedded);

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <ScrollRestoration getKey={scrollKey} />
      <SkipLink />
      <NavBar
        label={t('nav.primary')}
        left={<Brand to={embedded ? '/app' : '/'} />}
        center={
          step ? <StepIndicator current={step} hrefs={hrefs} clientMode={clientMode} /> : undefined
        }
        right={
          <>
            <LanguageSwitch />
            {embedded && <OpenInTab />}
            <div className="hidden items-center gap-0.5 md:flex">
              <NavLink to="/app/briefs" className={navLinkClass}>
                {t('nav.myBriefs')}
              </NavLink>
              <NavLink to="/app/examples" className={navLinkClass}>
                {t('nav.examples')}
              </NavLink>
              <NavLink to="/app/settings" className={navLinkClass}>
                {t('nav.settings')}
              </NavLink>
            </div>
            {/* Desktop only: on phones "New" is the first tab. A wrapper, because the key's own display wins. */}
            <div className="ml-1 hidden md:block">
              <Button asChild size="sm" className="min-h-10">
                <NavLink to="/app" end>
                  <Plus aria-hidden="true" className="size-4" />
                  {t('nav.newBrief')}
                </NavLink>
              </Button>
            </div>
          </>
        }
      />
      {step && <PhoneFlowBar step={step} hrefs={hrefs} clientMode={clientMode} />}

      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className={cx(
          'mx-auto w-full max-w-content flex-1 px-(--margin) pt-6 focus-visible:outline-none md:pt-10',
          actionBar ? 'pb-28 md:pb-16' : 'pb-32 md:pb-16',
        )}
      >
        {/* A quick fade and 4px rise on each screen (docs/04 §8), in CSS; none with reduced motion. */}
        <div
          key={location.pathname}
          className={cx(
            motionPref !== 'reduced' && 'motion-safe:animate-[route-in_150ms_ease-out]',
          )}
        >
          <Outlet />
        </div>
      </main>

      {!actionBar && <PhoneTabBar />}
      <IdleToaster />
      {shortcuts && (
        <Suspense fallback={null}>
          <ShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />
        </Suspense>
      )}
    </div>
  );
}

/**
 * In the extension's side panel: this screen in a full browser tab. Briefs carry over (same site, same
 * browser), so a brief started in the panel continues there.
 */
function OpenInTab() {
  const { t } = useTranslation();
  const { pathname, search, hash } = useLocation();
  return (
    <a
      href={`${pathname}${search}${hash}`}
      target="_blank"
      rel="noopener"
      aria-label={t('nav.openInTab')}
      title={t('nav.openInTab')}
      className="inline-grid size-11 shrink-0 place-items-center rounded-md text-text-muted transition-colors hover:bg-surface hover:text-text"
    >
      <ExternalLink aria-hidden="true" className="size-[18px]" />
    </a>
  );
}

/** Links for the done steps: Paste always goes home; Review and Brief need the analysis id from the URL. */
function useStepHrefs(): Partial<Record<FlowStep, string>> {
  const { id } = useParams();
  return id
    ? { paste: '/app', review: `/app/review/${id}`, brief: `/app/brief/${id}` }
    : { paste: '/app' };
}

function PhoneFlowBar({
  step,
  hrefs,
  clientMode,
}: {
  step: FlowStep;
  hrefs: Partial<Record<FlowStep, string>>;
  clientMode: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-1 px-2 pt-1 md:hidden">
      <IconButton label={t('nav.back')} icon={<ChevronLeft />} onClick={() => navigate(-1)} />
      <StepIndicator
        current={step}
        hrefs={hrefs}
        clientMode={clientMode}
        className="min-w-0 overflow-x-auto scrollbar-none"
      />
    </div>
  );
}

function PhoneTabBar() {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t('nav.tabs')}
      className="glass fixed inset-x-0 bottom-0 z-40 border-t border-text/8 pt-1.5 pb-safe md:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map((tab) => (
          <li key={tab.to}>
            <NavLink to={tab.to} end={tab.end} className={({ isActive }) => tabClass(isActive)}>
              <TabIcon>{tab.icon}</TabIcon>
              {t(tab.key)}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const tabClass = (active: boolean) =>
  cx(
    'flex min-h-14 flex-col items-center justify-center gap-1 text-2xs font-medium transition-colors',
    active ? 'text-accent' : 'text-text-muted',
  );

function TabIcon({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className="inline-flex [&>svg]:size-[22px] [&>svg]:stroke-[1.8]">
      {children}
    </span>
  );
}

// Toasts appear after something happens, never on first paint: their library loads once the browser is idle.
const Toaster = lazy(async () => ({ default: (await import('../components/ui/Toaster')).Toaster }));
function IdleToaster() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.requestIdleCallback
      ? window.requestIdleCallback(() => setReady(true), { timeout: 2000 })
      : window.setTimeout(() => setReady(true), 300);
    return () =>
      window.cancelIdleCallback ? window.cancelIdleCallback(id) : window.clearTimeout(id);
  }, []);
  return ready ? (
    <Suspense fallback={null}>
      <Toaster />
    </Suspense>
  ) : null;
}

const ShortcutsDialog = lazy(async () => ({
  default: (await import('../components/app/Extras')).KeyboardShortcutsDialog,
}));

/**
 * App-wide keys (docs/04 §6): "?" lists the shortcuts; "E" edits the focused item (its card, or anything
 * inside it). Ignored while typing or in a dialog. Screens add their own (Ctrl+Enter on Home, 1/2/3 on
 * Review, Ctrl+Shift+C on Brief).
 */
function useAppShortcuts(setHelpOpen: (open: boolean) => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]'))
        return;
      if (event.key === '?') {
        event.preventDefault();
        setHelpOpen(true);
      } else if (event.key === 'e' || event.key === 'E') {
        const trigger = target
          ?.closest<HTMLElement>('[data-editable]')
          ?.querySelector<HTMLElement>('[data-edit-trigger]');
        if (trigger) {
          event.preventDefault();
          trigger.click();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setHelpOpen]);
}
