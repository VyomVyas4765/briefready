import { createBrowserRouter } from 'react-router';
import { HomePage } from './pages/HomePage';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { AppShell } from './shells/AppShell';
import { DocumentShell } from './shells/DocumentShell';
import { MarketingShell } from './shells/MarketingShell';

/** Every route in the product. Screens not built yet render placeholders. */
export const router = createBrowserRouter([
  {
    element: <MarketingShell />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/privacy', element: <PlaceholderPage pageKey="privacy" /> },
      { path: '/terms', element: <PlaceholderPage pageKey="terms" /> },
      { path: '/about', element: <PlaceholderPage pageKey="about" /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: '/app',
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'review/:id', element: <PlaceholderPage pageKey="review" /> },
      { path: 'brief/:id', element: <PlaceholderPage pageKey="brief" /> },
      { path: 'briefs', element: <PlaceholderPage pageKey="briefs" /> },
      { path: 'examples', element: <PlaceholderPage pageKey="examples" /> },
      { path: 'settings', element: <PlaceholderPage pageKey="settings" /> },
    ],
  },
  {
    path: '/s/:shareId',
    element: <DocumentShell />,
    children: [{ index: true, element: <PlaceholderPage pageKey="shared" /> }],
  },
  {
    // PWA share target: will read ?text&title&url and open Home pre-filled.
    path: '/share-target',
    element: (
      <main className="mx-auto max-w-doc px-4 py-10">
        <PlaceholderPage pageKey="shareTarget" />
      </main>
    ),
  },
]);
