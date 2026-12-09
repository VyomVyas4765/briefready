import { ChevronLeft, Files, LayoutGrid, Plus, Settings } from 'lucide-react';
import { MotionConfig, motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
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
import { Brand } from '../components/Brand';
import type { FlowStep } from '../components/progress/StepIndicator';
import { StepIndicator } from '../components/progress/StepIndicator';
import { useBriefStore } from '../state/briefStore';
import { useSettings } from '../state/settings';
import { MAIN_CONTENT_ID, SkipLink } from '../components/SkipLink';
import { Button } from '../components/ui/Button';
import { IconButton } from '../components/ui/IconButton';
import { Toaster } from '../components/ui/Toaster';
import { cx } from '../lib/cx';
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
  const reduced = useReducedMotion();
  const hrefs = useStepHrefs();
  // Settings → Motion: "Reduced" turns animations down even when the system setting doesn't.
  const motionPref = useSettings((s) => s.motion);
  // Client mode names the steps Paste → Check → Improve.
  const clientMode = useBriefStore((s) => (s.analysis?.mode ?? s.run.request?.mode) === 'client');

  return (
    // "user": every Motion animation in the app follows the device's reduced-motion setting.
    <MotionConfig reducedMotion={motionPref === 'reduced' ? 'always' : 'user'}>
      <div className="flex min-h-dvh flex-col bg-bg">
        <ScrollRestoration />
        <SkipLink />
        <NavBar
          label={t('nav.primary')}
          left={<Brand to="/" />}
          center={
            step ? (
              <StepIndicator current={step} hrefs={hrefs} clientMode={clientMode} />
            ) : undefined
          }
          right={
            <>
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
          <motion.div
            key={location.pathname}
            initial={reduced ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.div>
        </main>

        {!actionBar && <PhoneTabBar />}
        <Toaster />
      </div>
    </MotionConfig>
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
