import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Shown in Settings → About.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: {
    port: 5173,
    // In development the API runs on :8787; proxying keeps requests same-origin (no CORS needed).
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
});
