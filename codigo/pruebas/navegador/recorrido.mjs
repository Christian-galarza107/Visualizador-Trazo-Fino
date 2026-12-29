/** Recorrido en primera persona: accesos, colisiones, controles, límites y salida. */
import { assert, boton, correr, estado, paso, superficie } from './base.mjs';
const persona = async (p) => (await estado(p)).persona;
const entrar = async (p) => { await boton(p, 'Recorrido', true).click(); await p.waitForFunction(() => window.__motor.estado.persona && !document.querySelector('.telon.visible')); };
const punto = async (p, n, amb) => { await p.locator('.vistas-lista').getByRole('button', { name: n, exact: true }).click(); await p.waitForFunction((a) => { const q = window.__motor.estado.persona; return q && !q.viajando && q.ambiente === a; }, amb); };
/** Mantiene una tecla y registra por dónde pasó. */
const caminar = async (p, tecla, ms) => { await p.evaluate(() => { const v = (window.__v = []); window.__id = setInterval(() => { const q = window.__motor.estado.persona; if (q) v.push([q.x, q.z]); }, 30); }); await p.keyboard.down(tecla); await p.waitForTimeout(ms); await p.keyboard.up(tecla); await p.waitForTimeout(150); return p.evaluate(() => { clearInterval(window.__id); return window.__v; }); };

await correr('recorrido', [
  ['M: acceso directo a cocina, living, dormitorio y baño', {}, async (p) => {
    await entrar(p); for (const [n, a] of [['Cocina', 'cocina'], ['Dormitorio', 'dormitorio'], ['Baño', 'bano'], ['Living', 'estar'], ['Comedor', 'estar']]) await punto(p, n, a);
    assert.equal(await p.locator('.ubicacion').count(), 1);
  }],
  ['S: los mismos accesos', {}, async (p) => { await boton(p, /24 m²/).click(); await superficie(p, 24); await entrar(p); for (const [n, a] of [['Cocina', 'cocina'], ['Dormitorio', 'estar'], ['Baño', 'bano']]) await punto(p, n, a); }],
  ['el teclado mueve, y ni muros ni muebles se atraviesan', {}, async (p) => {
    await entrar(p); let largo = 0;
    for (const t of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'KeyA']) {
      const v = await caminar(p, t, 1500); for (let i = 1; i < v.length; i++) largo += Math.hypot(v[i][0] - v[i - 1][0], v[i][1] - v[i - 1][1]);
      assert.ok(v.every(([x, z]) => x > 0.3 && x < 11.7 && z > 0.3 && z < 3.7), `salió con ${t}`);
    }
    assert.ok(largo > 1, `casi no se movió: ${largo}`);
    const adentro = await p.evaluate(() => { const c = window.__motor.caminata, { x, z } = c.persona, r = 0.21; return c.obs.some((q) => x > q.x0 - r && x < q.x1 + r && z > q.z0 && z < q.z1); }); assert.equal(adentro, false, 'quedó adentro de un obstáculo');
  }],
  ['arrastrar mueve la mirada, con límite hacia arriba y abajo', {}, async (p) => {
    await entrar(p); const a = await persona(p); await p.mouse.move(300, 300); await p.mouse.down(); await p.mouse.move(150, 300, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(200); assert.ok(Math.abs((await persona(p)).giro - a.giro) > 0.1);
    for (let i = 0; i < 4; i++) { await p.mouse.move(300, 100); await p.mouse.down(); await p.mouse.move(300, 600, { steps: 3 }); await p.mouse.up(); } const pitch = await p.evaluate(() => window.__motor.caminata.rumbo.y); assert.ok(Math.abs(pitch) < Math.sin(1.11));
  }],
  ['la altura de los ojos se elige y la cámara la respeta', {}, async (p) => {
    await entrar(p); const y = async () => (await estado(p)).posicion[1]; const a = await y(); await boton(p, 'Opciones de vista').click(); await boton(p, '1,70 m').click(); await p.waitForFunction((v) => Math.abs(window.__motor.estado.posicion[1] - v - 0.1) < 0.005, a); assert.ok(Math.abs(a - 0.65 - 1.6) < 0.01, `ojos a ${a}`);
  }],
  ['salir vuelve afuera al instante, con botón y con Escape', {}, async (p) => {
    for (const f of [() => boton(p, 'Exterior', true).click(), () => p.keyboard.press('Escape')]) { await entrar(p); await f(); await p.waitForFunction(() => window.__motor.estado.modo === 'exterior' && !window.__motor.estado.persona && !document.querySelector('.telon.visible'), null, { timeout: 4000 }); }
    assert.equal((await estado(p)).vista, 'perspectiva');
  }],
  ['con un menú abierto, Escape cierra el menú y no saca del recorrido', {}, async (p) => {
    await entrar(p); await boton(p, 'Luz y entorno').click(); await p.keyboard.press('Escape'); await p.waitForSelector('.menu-ambiente', { state: 'detached' }); await p.waitForTimeout(400); assert.equal((await estado(p)).modo, 'recorrido'); await p.keyboard.press('Escape'); await p.waitForFunction(() => window.__motor.estado.modo === 'exterior');
  }],
  ['restablecer la cámara vuelve a la entrada', {}, async (p) => { await entrar(p); const a = await persona(p); await punto(p, 'Baño', 'bano'); await boton(p, 'Opciones de vista').click(); await boton(p, 'Restablecer cámara').click(); await p.waitForFunction((q) => Math.hypot(window.__motor.estado.persona.x - q.x, window.__motor.estado.persona.z - q.z) < 0.02, a); }],
  ['entre módulos no hay paso: se cambia de módulo desde el menú', {}, async (p) => {
    await paso(p, 'Composición'); await boton(p, /Patio central/).click(); await superficie(p, 96); await entrar(p); await boton(p, 'Opciones de vista').click(); assert.match(await p.locator('.menu-ambiente').innerText(), /No hay paso entre módulos/);
    const a = (await persona(p)).modulo; await p.getByRole('group', { name: 'Módulo que recorrés' }).locator('[aria-pressed=false]').first().click(); await p.waitForFunction((m) => window.__motor.estado.persona && window.__motor.estado.persona.modulo !== m, a);
  }],
  ['planta alta: se recorre el módulo de arriba', {}, async (p) => {
    await paso(p, 'Composición'); await boton(p, /Dos niveles/).click(); await superficie(p, 72); await entrar(p); await boton(p, 'Opciones de vista').click(); await p.getByRole('group', { name: 'Módulo que recorrés' }).locator('[aria-pressed=false]').click(); await p.waitForFunction(() => window.__motor.estado.posicion[1] > 4);
  }],
  ['si el interior tarda en bajar y se vuelve afuera, gana lo último', { antes: (p) => p.route(/interior-.*\.js|enchapado/, async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); }) }, async (p) => {
    await boton(p, 'Recorrido', true).click(); await p.waitForTimeout(400); await boton(p, 'Exterior', true).click(); await p.waitForTimeout(3000); const e = await estado(p); assert.equal(e.modo, 'exterior'); assert.equal(e.persona, null); assert.equal(await p.locator('.ubicacion').count(), 0);
    await boton(p, 'Recorrido', true).click(); await p.waitForTimeout(100); await boton(p, 'Sin techo', true).click(); await p.waitForFunction(() => window.__motor.estado.modo === 'seccion' && window.__motor.objeto.getObjectByName('cubierta').visible === false); assert.equal((await estado(p)).persona, null);
  }],
  ['si el interior no se puede bajar, avisa y sigue afuera', { permitir: /Failed to|ERR_FAILED|dynamically/i, antes: (p) => p.route(/interior-.*\.js/, (r) => r.abort()) }, async (p) => {
    await boton(p, 'Recorrido', true).click(); await p.waitForSelector('.aviso-error'); assert.equal((await estado(p)).modo, 'exterior'); assert.equal(await boton(p, 'Exterior', true).getAttribute('aria-pressed'), 'true');
  }],
  ['teléfono: la palanca camina y soltarla frena', { contexto: { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true } }, async (p, ctx) => {
    await entrar(p); await punto(p, 'Dormitorio', 'dormitorio'); await punto(p, 'Living', 'estar'); const c = await ctx.newCDPSession(p), t = (type, ...q) => c.send('Input.dispatchTouchEvent', { type, touchPoints: q.map(([x, y], id) => ({ x, y, id })) }), r = await p.locator('.palanca').boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2, a = await persona(p);
    await t('touchStart', [x, y]); await t('touchMove', [x, y + 20]); await t('touchMove', [x - 10, y + 45]); await p.waitForTimeout(1200); await t('touchEnd'); await p.waitForTimeout(500); const b = await persona(p); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.1, 'no caminó'); await p.waitForTimeout(400); const d = await persona(p); assert.ok(Math.hypot(d.x - b.x, d.z - b.z) < 0.02, 'no frenó');
  }],
]);
