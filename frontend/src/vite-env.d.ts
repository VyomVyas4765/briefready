/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_APP_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** The web app's version from package.json (vite.config.ts `define`). */
declare const __APP_VERSION__: string;
