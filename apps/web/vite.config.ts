import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

export default defineConfig({
  plugins: [react()],
  // relative Pfade: funktioniert unter GitHub Pages, in Capacitor (Android) und Electron (Windows)
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? pkg.version + '-dev'),
    __UPDATE_PUBKEY__: JSON.stringify(process.env.UPDATE_PUBLIC_KEY ?? ''),
    __DEFAULT_SERVER__: JSON.stringify(process.env.DEFAULT_SERVER_URL ?? ''),
  },
  build: { outDir: 'dist', chunkSizeWarningLimit: 3000, sourcemap: false },
  server: { port: 5173 },
});
