import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

// Ścieżki względne: ta sama paczka działa w przeglądarce i w Electronie (protokół app://).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {outDir: 'dist', emptyOutDir: true, sourcemap: false, target: 'es2022'},
  server: {port: 5173, strictPort: true},
  preview: {port: 4173, strictPort: true},
});
