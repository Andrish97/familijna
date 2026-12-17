import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

// Panel admina: admin.verseon.app / admin-test za Access, pliki z serwera (Caddy hosta), API pod /api/* tego samego hosta.
export default defineConfig({
  base: '/',
  plugins: [react()],
  build: {outDir: 'dist', emptyOutDir: true, sourcemap: false, target: 'es2022'},
  server: {port: 5174, strictPort: true},
  preview: {port: 4174, strictPort: true},
});
