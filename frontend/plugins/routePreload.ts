import type { Plugin } from 'vite';

/**
 * Starts loading the entry screen's own code, styles and key fonts from the HTML, in parallel with the main
 * script, instead of after it has run (docs/02 §11: landing LCP). Screens are separate chunks found only once
 * the router runs, so without this the browser waits for three trips in a row on a slow phone.
 *
 * An inline script picks the files for the path being opened (the landing page or Home), so other routes
 * don't download them.
 */
const ROUTES: Record<string, string[]> = {
  '/': ['shells/MarketingShell.tsx', 'pages/LandingPage.tsx'],
  '/app': ['shells/AppShell.tsx', 'pages/HomePage.tsx'],
};
const FONTS = ['newsreader-latin', 'hanken-grotesk-latin'];

export function routePreload(): Plugin {
  return {
    name: 'briefready-route-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return html;
        const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
        const files: Record<string, { js: string[]; css: string[] }> = {};
        for (const [path, entries] of Object.entries(ROUTES)) {
          const js = new Set<string>();
          const css = new Set<string>();
          for (const entry of entries) {
            const chunk = chunks.find((c) =>
              c.facadeModuleId?.split('\\').join('/').endsWith(entry),
            );
            if (!chunk) continue;
            js.add(chunk.fileName);
            chunk.imports.forEach((name) => js.add(name));
            chunk.viteMetadata?.importedCss.forEach((name) => css.add(name));
          }
          files[path] = { js: [...js], css: [...css] };
        }
        const fonts = Object.keys(bundle).filter(
          (name) =>
            name.endsWith('.woff2') &&
            FONTS.some((font) => name.includes(`${font}-`) && !name.includes(`${font}-ext`)),
        );
        const script = `(() => {
  const routes = ${JSON.stringify(files)};
  const path = location.pathname.replace(/\\/$/, '') || '/';
  const files = routes[path];
  if (!files) return;
  const add = (attrs) => document.head.appendChild(Object.assign(document.createElement('link'), attrs));
  files.js.forEach((f) => add({ rel: 'modulepreload', href: '/' + f }));
  files.css.forEach((f) => add({ rel: 'stylesheet', href: '/' + f }));
})();`;
        const fontLinks = fonts
          .map((f) => `<link rel="preload" href="/${f}" as="font" type="font/woff2" crossorigin>`)
          .join('\n    ');
        return html.replace(
          '</head>',
          `    ${fontLinks}\n    <script>${script}</script>\n  </head>`,
        );
      },
    },
  };
}
