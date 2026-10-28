import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Fase 1: solo el punto de entrada público "disena" (pantalla de bienvenida).
// `base: './'` permite servir el build desde cualquier carpeta o subruta.
export default defineConfig({
  root: resolve(__dirname, 'apps/disena'),
  base: './',
  build: {
    outDir: resolve(__dirname, 'dist/disena'),
    emptyOutDir: true,
  },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
});
