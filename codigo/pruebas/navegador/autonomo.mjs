/** El archivo único se abre con doble clic, sin servidor y sin Internet. Requiere `npm run build:unico`. */
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ARG, ambiente, assert, boton, muestra, paso, superficie } from './base.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const ruta = new URL('../../dist-unico/index.html', import.meta.url), archivo = fileURLToPath(ruta);
const nav = await chromium.launch({ args: ARG }); let mal = 0;
const caso = async (nombre, url, fn) => {
  const ctx = await nav.newContext({ viewport: { width: 1000, height: 620 }, reducedMotion: 'reduce', acceptDownloads: true }); await ctx.setOffline(true);
  const p = await ctx.newPage(), errores = [], red = []; p.setDefaultTimeout(30000); p.on('pageerror', (e) => errores.push(e.message)); p.on('console', (m) => m.type() !== 'log' && !/GPU stall|GL Driver/.test(m.text()) && errores.push(m.text())); p.on('request', (r) => !/^(data|blob):/.test(r.url()) && !r.isNavigationRequest() && red.push(r.url()));
  const t = Date.now();
  try { await p.goto(ruta.href + url); await fn(p); assert.deepEqual(red, [], 'pidió archivos de afuera'); assert.deepEqual(errores, [], 'errores de consola'); console.log(`ok    autonomo · ${nombre} (${Date.now() - t} ms)`); } catch (e) { mal++; console.log(`FALLA autonomo · ${nombre}\n      ${String(e.message).slice(0, 900)}`); }
  await ctx.close();
};
await caso('ícono y recursos adentro del archivo', '?prueba&escala=0.35&muestras=2&calidad=esencial', async (p) => {
  await p.waitForSelector('canvas.visible'); assert.match(await p.locator('link[rel=icon]').getAttribute('href'), /^data:image\/png;base64,.{100}/);
  assert.doesNotMatch((await readFile(archivo, 'utf8')).slice(0, 3000), /(src|href)="(\.|\/)/);
});
await caso('no ofrece enlaces inservibles y el proyecto va y vuelve por archivo', '?prueba&escala=0.35&muestras=2&calidad=esencial', async (p) => {
  await p.waitForSelector('canvas.visible'); await paso(p, 'Composición'); await boton(p, /Casa en L/).click(); await superficie(p, 72); await paso(p, 'Mi proyecto'); assert.equal(await boton(p, 'Copiar enlace').count(), 0);
  const [d] = await Promise.all([p.waitForEvent('download'), boton(p, 'Guardar proyecto').click()]); const buffer = await readFile(await d.path());
  await paso(p, 'Módulos'); await boton(p, /24 m²/).click(); await superficie(p, 24); await p.locator('input[type=file]').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer }); await superficie(p, 72);
});
await caso('día, atardecer y noche funcionan sin conexión', '?prueba&escala=0.35&muestras=2&calidad=esencial', async (p) => {
  await p.waitForSelector('canvas.visible'); const v = []; for (const m of ['Día', 'Atardecer', 'Noche']) { await ambiente(p, m, 'Estudio'); v.push((await muestra(p, 330, 130))[0]); } assert.ok(v[0] > v[2] + 100 && v[1] > v[2] + 100, String(v));
});
await caso('sin WebGL muestra la planta', '?sin3d=1', async (p) => { await p.waitForSelector('.plano svg, .plano-arq svg'); await paso(p, 'Composición'); await boton(p, /Dos niveles/).click(); await superficie(p, 72); });
await caso('sección, recorrido, interiores y planta sin conexión', '?prueba&escala=0.35&muestras=2&calidad=esencial', async (p) => {
  await p.waitForSelector('canvas.visible'); await boton(p, 'Sin techo', true).click(); await p.waitForFunction(() => window.__motor.estado.modo === 'seccion' && window.__motor.objeto.getObjectByName('mobiliario'));
  await boton(p, 'Recorrido', true).click(); await p.waitForFunction(() => window.__motor.estado.persona); await boton(p, 'Planta', true).click(); await p.waitForSelector('.plano-arq:not(.mini) svg');
});
await nav.close(); process.exitCode = mal ? 1 : 0;
