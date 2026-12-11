import { Menu } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, ScrollRestoration } from 'react-router';
import { scrollKey } from '../lib/scrollKey';
import { Brand } from '../components/Brand';
import { MAIN_CONTENT_ID, SkipLink } from '../components/SkipLink';
import { Button } from '../components/ui/Button';
import { IconButton } from '../components/ui/IconButton';
import { NavBar, navLinkClass } from './NavBar';

// The phone menu is the only thing here that needs the animation library, so it loads when first opened.
const Sheet = lazy(async () => ({ default: (await import('../components/ui/Sheet')).Sheet }));

const SECTIONS = [
  { href: '/#story', key: 'nav.howItWorks' },
  { href: '/#features', key: 'nav.features' },
  { href: '/#privacy', key: 'nav.privacy' },
  { href: '/#faq', key: 'nav.faq' },
] as const;

/** Landing, legal and 404 pages: the light-glass nav and a footer. */
export function MarketingShell() {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollRestoration getKey={scrollKey} />
      <SkipLink />
      <NavBar
        label={t('nav.primary')}
        left={<Brand />}
        center={
          <div className="flex items-center gap-0.5">
            {SECTIONS.map((s) => (
              <a key={s.key} href={s.href} className={navLinkClass({ isActive: false })}>
                {t(s.key)}
              </a>
            ))}
          </div>
        }
        right={
          <>
            {/* A wrapper hides it on phones: on the link itself, "hidden" loses to the link's inline-flex. */}
            <div className="hidden md:block">
              <Link to="/app/examples" className={navLinkClass({ isActive: false })}>
                {t('nav.examples')}
              </Link>
            </div>
            <Button asChild size="sm" className="min-h-10">
              <Link to="/app">{t('nav.tryBriefReady')}</Link>
            </Button>
            <IconButton
              label={t('nav.menu')}
              icon={<Menu />}
              className="md:hidden"
              onClick={() => setMenuOpen(true)}
            />
          </>
        }
      />
      {menuOpen && (
        <Suspense fallback={null}>
          <Sheet open={menuOpen} onOpenChange={setMenuOpen} title={t('app.name')}>
            <ul className="grid gap-1 pb-4">
              {[...SECTIONS, { href: '/app/examples', key: 'nav.examples' } as const].map((s) => (
                <li key={s.key}>
                  <a
                    href={s.href}
                    onClick={() => setMenuOpen(false)}
                    className="flex min-h-12 items-center rounded-md px-3 text-lg hover:bg-surface"
                  >
                    {t(s.key)}
                  </a>
                </li>
              ))}
            </ul>
          </Sheet>
        </Suspense>
      )}
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className="flex-1 focus-visible:outline-none">
        <Outlet />
      </main>
      <footer className="bg-surface">
        <div className="mx-auto flex max-w-content flex-wrap items-center gap-x-6 gap-y-2 px-(--margin) py-8 text-sm text-text-muted">
          <span>{t('footer.credit')}</span>
          <nav aria-label={t('nav.footer')} className="flex flex-wrap gap-x-5 gap-y-1">
            <Link to="/about" className="hover:text-text">
              {t('nav.about')}
            </Link>
            <Link to="/privacy" className="hover:text-text">
              {t('nav.privacy')}
            </Link>
            <Link to="/trust" className="hover:text-text">
              {t('nav.trust')}
            </Link>
            <Link to="/extension" className="hover:text-text">
              {t('nav.extension')}
            </Link>
            <Link to="/terms" className="hover:text-text">
              {t('nav.terms')}
            </Link>
            <a
              href="https://github.com/VyomVyas4765/briefready"
              target="_blank"
              rel="noreferrer"
              className="hover:text-text"
            >
              {t('nav.github')}
            </a>
            <Link to="/about" className="hover:text-text">
              {t('nav.contact')}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
