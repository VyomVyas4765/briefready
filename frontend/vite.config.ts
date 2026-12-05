import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // In development the API runs on :8787; proxying keeps requests same-origin (no CORS needed).
    proxy: {
      '/api': 'http://localhost:8787',
    },
  },
});
