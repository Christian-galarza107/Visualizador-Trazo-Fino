/**
 * Corre las pruebas de navegador contra la versión compilada, tres archivos a la vez.
 * Levanta su propio servidor; con URL=http://127.0.0.1:4173 usa uno que ya esté abierto.
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url)), propio = !process.env.URL, url = process.env.URL ?? 'http://127.0.0.1:4179';
let srv, salida = '';
if (propio) { srv = spawn('npx', ['vite', 'preview', '--port', '4179', '--strictPort'], { detached: true }); for (const s of [srv.stdout, srv.stderr]) s.on('data', (d) => (salida += d)); }
let listo = false;
for (let i = 0; i < 40 && !listo; i++) { try { listo = (await fetch(url)).ok; } catch { await new Promise((r) => setTimeout(r, 200)); } }
if (!listo) { console.error(`No hay servidor en ${url}.\n${salida}`); process.exit(2); }
const pedidos = process.argv.slice(2), cola = pedidos.length ? pedidos : ['resistencia:0', 'resistencia:1', 'interior', 'recorrido', 'equipos', 'escena', 'configurar', 'autonomo', 'gestos']; let mal = 0;
await Promise.all([0, 1, 2].map(async () => { for (let a; (a = cola.shift()); ) { const fallo = await new Promise((r) => { const [archivo, parte] = a.split(':'); spawn('node', [`${dir}${archivo}.mjs`], { stdio: 'inherit', env: { ...process.env, URL: url, ...(parte ? { PARTE: parte } : {}) } }).on('exit', (c) => r(c ? 1 : 0)); }); mal += fallo; } }));
if (srv) try { process.kill(-srv.pid); } catch { /* ya cerró */ }
console.log(mal ? 'Hay pruebas que fallan.' : 'Todas las pruebas de navegador pasan.'); process.exit(mal ? 1 : 0);
