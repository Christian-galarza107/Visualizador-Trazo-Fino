/**
 * Auditoría de rendimiento de la versión compilada. Uso: con `npm run preview` abierto, `node herramientas/medir.mjs [cantidades|carga|ritmo]`.
 * Las cantidades (descarga, llamadas de dibujo, triángulos, memoria calculada) no dependen del equipo. Los tiempos, sí.
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.env.URL ?? 'http://127.0.0.1:4173', que = process.argv[2] ?? 'cantidades';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const boton = (p, n) => p.getByRole('button', typeof n === 'string' ? { name: n, exact: true } : { name: n }).first().click();
if (que === 'cantidades') {
  const filas = await Promise.all(['esencial', 'alta', 'maxima'].map(async (q) => {
    const p = await b.newPage({ viewport: { width: 1000, height: 600 }, reducedMotion: 'reduce' }); let bytes = 0; const cdp = await p.context().newCDPSession(p); await cdp.send('Network.enable'); cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength));
    await p.goto(`${url}/?prueba&escala=0.3&muestras=1&calidad=${q}`); p.setDefaultTimeout(120000); await p.waitForSelector('canvas.visible'); await p.waitForTimeout(2500); const inicio = bytes, r = [];
    const medir = async (n) => { await p.waitForFunction(() => window.__motor.refinado && !document.querySelector('.telon.visible')); await p.waitForTimeout(300); r.push(await p.evaluate(([n, q]) => { const m = window.__motor; m.sombras = false; m.dibujar(); m.sombras = false; m.dibujar(); const sin = m.medidas.llamadas, tri = m.medidas.triangulos; m.sombras = true; m.dibujar(); return { calidad: q, casa: n, llamadas: sin, triangulos: tri, 'con sombras': m.medidas.llamadas, 'tri con sombras': m.medidas.triangulos, 'armar (ms)': Math.round(m.medidas.msActualizar), geometrias: m.memoria.geometrias, texturas: m.memoria.texturas, 'gráfica sin pantalla (MB)': Math.round(m.memoriaGpu.total - m.memoriaGpu.buffers), 'JS (MB)': Math.round(performance.memory.usedJSHeapSize / 1e6) }; }, [n, q])); };
    const modos = async (n) => { await medir(`${n}, exterior`); await boton(p, 'Sin techo'); await p.waitForFunction(() => window.__motor.estado.modo === 'seccion' && window.__motor.objeto.getObjectByName('cubierta')?.visible === false); await medir(`${n}, sin techo`); await boton(p, 'Recorrido'); await p.waitForFunction(() => window.__motor.estado.persona); await medir(`${n}, recorrido`); await boton(p, 'Exterior'); await p.waitForFunction(() => window.__motor.estado.modo === 'exterior'); };
    await boton(p, /24 m²/); await modos('S'); const conInterior = bytes; await boton(p, /48 m²/); await modos('M');
    await p.getByRole('tab', { name: 'Composición' }).click();
    for (const n of ['Dos niveles', 'Patio central']) { await boton(p, new RegExp(n)); await modos(n); }
    await boton(p, /^Arriba/); await medir('Cuatro módulos, exterior');
    return { q, inicio, conInterior, final: bytes, r };
  }));
  for (const f of filas) { console.log(`\n${f.q}: descarga inicial ${Math.round(f.inicio / 1024)} KB; al entrar por primera vez al interior, ${Math.round(f.conInterior / 1024)} KB en total`); console.table(f.r); }
}
if (que === 'carga') {
  // Red emulada. 4G: 9 Mb/s y 60 ms (perfil "Fast 4G" de Lighthouse/Chrome). 4G lento: 1,6 Mb/s y 150 ms.
  for (const [n, mbps, ms] of [['4G', 9, 60], ['4G lento', 1.6, 150]]) for (const q of ['esencial', 'alta']) {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }), p = await ctx.newPage(), cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: ms, downloadThroughput: (mbps * 1e6) / 8, uploadThroughput: (mbps * 1e6) / 8 });
    let bytes = 0; cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength)); const t = Date.now(); await p.goto(`${url}/?prueba&escala=0.35&muestras=2&calidad=${q}`); const html = Date.now() - t; await p.waitForSelector('[role=tab]'); const interfaz = Date.now() - t; await p.waitForSelector('canvas.visible', { timeout: 90000 }); console.log(`${n}, ${q}: interfaz ${interfaz} ms, primera vista 3D ${Date.now() - t} ms, ${Math.round(bytes / 1024)} KB (documento ${html} ms)`); await ctx.close();
  }
}
if (que === 'ritmo') {
  // Sin placa gráfica: sirve para comparar versiones, no para afirmar cuadros por segundo en un equipo real.
  const p = await b.newPage({ viewport: { width: 800, height: 500 } }); await p.goto(`${url}/?prueba&escala=0.35&muestras=2&calidad=esencial`); await p.waitForSelector('canvas.visible');
  for (const m of ['Exterior', 'Sin techo', 'Recorrido']) { if (m !== 'Exterior') await boton(p, m); await p.waitForTimeout(2500); console.log(m, await p.evaluate(async () => { const m = window.__motor, t = []; for (let i = 0; i < 25; i++) { const a = performance.now(); m.sombras = false; m.dibujar(); m.r.getContext().finish(); t.push(performance.now() - a); } t.sort((x, y) => x - y); return `mediana ${t[12].toFixed(1)} ms por cuadro (procesador, sin placa)`; })); }
}
await b.close();
