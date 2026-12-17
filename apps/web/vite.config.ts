import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {serviceWorker} from './sw-plugin.ts';

// Ścieżki od korzenia: strony kont mają własne adresy (/login/confirm/ itd., awaryjnie index.html Workera),
// a Electron serwuje paczkę pod app://verseon/, więc /assets/... działa w obu.
export default defineConfig({
  base: '/',
  plugins: [react(), serviceWorker()],
  build: {outDir: 'dist', emptyOutDir: true, sourcemap: false, target: 'es2022'},
  server: {port: 5173, strictPort: true},
  preview: {port: 4173, strictPort: true},
});
