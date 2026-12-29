import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `--mode unico` genera un solo HTML para revisar el prototipo sin servidor.
/** El archivo único lleva el ícono adentro: no puede depender de una carpeta al lado. */
const icono: Plugin = {
  name: 'icono-embebido', enforce: 'post',
  transformIndexHtml: { order: 'post', handler: (h) => h.replace(/(<link rel="icon"[^>]*href=")[^"]+"/, `$1data:image/png;base64,${readFileSync('src/marca/isotipo.png').toString('base64')}"`) },
};

export default defineConfig(({ mode }) => ({
  base: './', // rutas relativas: el sitio puede vivir en una subcarpeta
  plugins: mode === 'unico' ? [icono, viteSingleFile()] : [],
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  build: {
    target: 'es2022',
    outDir: mode === 'unico' ? 'dist-unico' : 'dist',
    chunkSizeWarningLimit: 900,
    ...(mode === 'unico' ? {} : { rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules\/three\/build/ }] } } } }),
  },
}));
