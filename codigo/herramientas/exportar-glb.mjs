/**
 * Exporta la geometría de prueba del módulo S a un GLB. Sirve para demostrar que el motor acepta un modelo externo
 * y como plantilla de nombres de nodos y ranuras para quien prepare los modelos definitivos.
 * Uso: npm run build && npm run preview (en otra terminal) && node herramientas/exportar-glb.mjs
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1000, height: 500 }, reducedMotion: 'reduce' });
await p.goto(`${process.env.URL ?? 'http://127.0.0.1:4173'}/?prueba&calidad=esencial`);
await p.waitForSelector('canvas.visible', { timeout: 40000 });
await p.getByRole('button', { name: /24 m²/ }).click();
await p.waitForTimeout(800);
const datos = await p.evaluate(() => window.__motor.exportarGlb());
writeFileSync(new URL('../public/modelos/prueba-s.glb', import.meta.url), Buffer.from(datos, 'base64'));
console.log('prueba-s.glb', Math.round((datos.length * 3) / 4 / 1024), 'KB');
await b.close();
