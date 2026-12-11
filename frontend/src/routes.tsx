import type { RouteObject } from 'react-router';
import { createBrowserRouter } from 'react-router';
import type { AppRouteHandle } from './shells/AppShell';

/**
 * Every route in the product. Shells and pages load on demand (one chunk each), so the landing page doesn't
 * carry the app's libraries and the app doesn't carry the landing page.
 */

// Shown for the instant it takes to fetch a page's code on the first visit: the page background, nothing else.
const Blank = () => <div className="min-h-dvh bg-bg" />;

const routes: RouteObject[] = [
  {
    HydrateFallback: Blank,
    lazy: async () => ({ Component: (await import('./shells/MarketingShell')).MarketingShell }),
    children: [
      {
        path: '/',
        lazy: async () => ({ Component: (await import('./pages/LandingPage')).LandingPage }),
      },
      {
        path: '/privacy',
        lazy: async () => {
          const { LegalPage } = await import('./pages/LegalPage');
          return { Component: () => <LegalPage page="privacy" /> };
        },
      },
      {
        path: '/terms',
        lazy: async () => {
          const { LegalPage } = await import('./pages/LegalPage');
          return { Component: () => <LegalPage page="terms" /> };
        },
      },
      {
        path: '/trust',
        lazy: async () => ({ Component: (await import('./pages/TrustPage')).TrustPage }),
      },
      {
        path: '/extension',
        lazy: async () => {
          const { LegalPage } = await import('./pages/LegalPage');
          return { Component: () => <LegalPage page="extension" /> };
        },
      },
      {
        path: '/about',
        lazy: async () => {
          const { LegalPage } = await import('./pages/LegalPage');
          return { Component: () => <LegalPage page="about" /> };
        },
      },
      {
        path: '*',
        lazy: async () => ({ Component: (await import('./pages/NotFoundPage')).NotFoundPage }),
      },
    ],
  },
  {
    path: '/app',
    HydrateFallback: Blank,
    lazy: async () => ({ Component: (await import('./shells/AppShell')).AppShell }),
    children: [
      {
        index: true,
        handle: { step: 'paste' } satisfies AppRouteHandle,
        lazy: async () => ({ Component: (await import('./pages/HomePage')).HomePage }),
      },
      {
        path: 'review/:id',
        handle: { step: 'review', actionBar: true } satisfies AppRouteHandle,
        lazy: async () => ({ Component: (await import('./pages/ReviewPage')).ReviewPage }),
      },
      {
        path: 'brief/:id',
        handle: { step: 'brief', actionBar: true } satisfies AppRouteHandle,
        lazy: async () => ({ Component: (await import('./pages/BriefPage')).BriefPage }),
      },
      {
        path: 'briefs',
        lazy: async () => ({ Component: (await import('./pages/MyBriefsPage')).MyBriefsPage }),
      },
      {
        path: 'call',
        lazy: async () => ({ Component: (await import('./pages/CallPage')).CallPage }),
      },
      {
        path: 'examples',
        lazy: async () => ({ Component: (await import('./pages/ExamplesPage')).ExamplesPage }),
      },
      {
        path: 'settings',
        lazy: async () => ({ Component: (await import('./pages/SettingsPage')).SettingsPage }),
      },
    ],
  },
  {
    path: '/s/:shareId',
    HydrateFallback: Blank,
    lazy: async () => ({ Component: (await import('./shells/DocumentShell')).DocumentShell }),
    children: [
      {
        index: true,
        lazy: async () => ({
          Component: (await import('./pages/SharedBriefPage')).SharedBriefPage,
        }),
      },
    ],
  },
  {
    // PWA share target: will read ?text&title&url and open Home pre-filled.
    path: '/share-target',
    HydrateFallback: Blank,
    lazy: async () => ({
      Component: (await import('./pages/ShareTargetPage')).ShareTargetPage,
    }),
  },
];

// The component gallery exists only in development builds (docs/04 §4).
if (import.meta.env.DEV) {
  routes.push({
    path: '/dev/components',
    HydrateFallback: Blank,
    lazy: async () => ({ Component: (await import('./pages/dev/ComponentsPage')).ComponentsPage }),
  });
}

export const router = createBrowserRouter(routes);
