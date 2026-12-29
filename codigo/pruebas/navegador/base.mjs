import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
export { assert };
export const URL_BASE = process.env.URL ?? 'http://127.0.0.1:4173';
/** Dirección pública simulada: se responde con la versión local, sin salir a Internet. */
export const PUBLICA = 'https://studio.prueba';
export const ARG = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

/** Corre los casos de un archivo en orden e informa cada resultado. Cualquier error de consola hace fallar el caso. */
export async function correr(archivo, casos) {
  const nav = await chromium.launch({ args: ARG }); let mal = 0;
  for (const [nombre, op, fn] of casos) {
    if (process.env.SOLO && !nombre.includes(process.env.SOLO)) continue;
    const ctx = await nav.newContext({ viewport: { width: 1000, height: 620 }, reducedMotion: 'reduce', acceptDownloads: true, ...op.contexto });
    const p = await ctx.newPage(), errores = []; p.setDefaultTimeout(20000);
    p.on('pageerror', (e) => errores.push(e.message)); p.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
    const t = Date.now();
    try {
      if (op.antes) await op.antes(p);
      if (op.publica) await p.context().route(`${PUBLICA}/**`, async (r) => {
        const u = r.request().url().replace(PUBLICA, URL_BASE);
        try { await r.fulfill({ response: await r.fetch({ url: u }) }); } catch { /* la página se cerró con un archivo a medio bajar */ }
      });
      await p.goto(`${op.publica ? PUBLICA : URL_BASE}/?prueba&escala=0.35&muestras=2&calidad=${op.calidad ?? 'esencial'}${op.url ?? ''}`);
      if (!op.sin3d) await p.waitForSelector('canvas.visible');
      await fn(p, ctx);
      assert.deepEqual(errores.filter((e) => !op.permitir?.test(e)), [], 'errores de consola');
      console.log(`ok    ${archivo} · ${nombre} (${Date.now() - t} ms)`);
    } catch (e) { mal++; console.log(`FALLA ${archivo} · ${nombre}\n      ${String(e.message).split('\n').slice(0, 12).join('\n      ')}`); }
    await ctx.close();
  }
  await nav.close(); process.exitCode = mal ? 1 : 0;
}
export const boton = (p, name, exact = false) => p.getByRole('button', { name, exact });
export const paso = (p, name) => p.getByRole('tab', { name, exact: true }).click();
export const estado = (p) => p.evaluate(() => window.__motor.estado);
export const superficie = (p, v) => p.waitForFunction((x) => document.querySelector('.superficie .cifra')?.textContent === `${x} m²`, v);
export const quieto = (p) => p.waitForTimeout(350);
export async function ambiente(p, ...que) { await boton(p, 'Luz y entorno').click(); for (const q of que) await p.locator('.menu-ambiente').getByRole('button', { name: q, exact: true }).click(); await p.keyboard.press('Escape'); await p.waitForFunction(() => window.__motor.refinado); await quieto(p); }
/** Color medio de una zona del lienzo (fracción de la pantalla). */
export async function muestra(p, x, y, l = 12) {
  const b = (await p.screenshot({ clip: { x, y, width: l, height: l } })).toString('base64');
  return p.evaluate(async (d) => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const q = g.getImageData(0, 0, i.width, i.height).data; const s = [0, 0, 0]; for (let k = 0; k < q.length; k += 4) for (let j = 0; j < 3; j++) s[j] += q[k + j] / (q.length / 4); return s.map(Math.round); }, b);
}
