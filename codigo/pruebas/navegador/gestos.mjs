import { assert, boton, correr, estado, superficie } from './base.mjs';
const ang = (e) => Math.atan2(e.posicion[0] - e.objetivo[0], e.posicion[2] - e.objetivo[2]), dist = (e) => Math.hypot(...e.posicion.map((v, i) => v - e.objetivo[i]));
const tactil = { contexto: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } };
await correr('gestos', [
  ['un dedo gira y dos dedos acercan', tactil, async (p, ctx) => {
    const c = await ctx.newCDPSession(p), t = (type, ...q) => c.send('Input.dispatchTouchEvent', { type, touchPoints: q.map(([x, y], id) => ({ x, y, id })) });
    const a = await estado(p); await t('touchStart', [80, 300]); for (const x of [140, 200, 260]) await t('touchMove', [x, 300]); await t('touchEnd'); await p.waitForTimeout(500);
    const b = await estado(p); assert.ok(Math.abs(ang(b) - ang(a)) > 0.3, 'no giró');
    await t('touchStart', [180, 300], [210, 300]); for (const k of [30, 60, 90]) await t('touchMove', [180 - k, 300], [210 + k, 300]); await t('touchEnd'); await p.waitForTimeout(500);
    assert.ok(dist(await estado(p)) < dist(b) * 0.9, 'no acercó'); assert.equal(await p.evaluate(() => visualViewport.scale), 1, 'se agrandó la página en vez de la casa');
  }],
  ['con animaciones, la cámara llega a destino y la casa crece', { contexto: { reducedMotion: 'no-preference' } }, async (p) => {
    await p.locator('.vistas').getByRole('button', { name: 'Frente', exact: true }).click(); await p.waitForFunction(() => Math.abs(window.__motor.estado.posicion[0] - window.__motor.estado.objetivo[0]) < 0.05); 
    await boton(p, /24 m²/).click(); await superficie(p, 24); await p.waitForFunction(() => window.__motor.objeto.position.y === 0 && Math.abs(window.__motor.estado.objetivo[2] - 1.1) < 1.2);
    const medio = await p.evaluate(() => { const v = window.__motor.volumen, o = window.__motor.estado.objetivo; return Math.abs((v.min.x + v.max.x) / 2 - o[0]); }); assert.ok(medio < 0.05);
  }],
]);
