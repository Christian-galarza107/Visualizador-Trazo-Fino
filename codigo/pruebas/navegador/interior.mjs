/** Sin techo, planta, terminaciones interiores, comparación, presentación y proyectos anteriores. */
import { readFile, stat } from 'node:fs/promises';
import { assert, boton, correr, estado, muestra, paso, quieto, superficie } from './base.mjs';
const modo = (p, n) => boton(p, n, true).click(), en = (p, m) => p.waitForFunction((x) => window.__motor.estado.modo === x, m);
/** La casa ya quedó sin techo (la primera vez baja el interior). */
const abierta = (p) => p.waitForFunction(() => window.__motor.objeto.getObjectByName('cubierta')?.visible === false);
const listo = (p) => p.waitForFunction(() => window.__motor.refinado && !document.querySelector('.telon.visible'));
const visible = (p, n) => p.evaluate((x) => { const v = []; window.__motor.objeto.traverse((o) => { if (o.name === x) { let q = o, s = true; while (q) { s &&= q.visible; q = q.parent; } v.push(s); } }); return v; }, n);
const v1 = (modulos) => JSON.stringify({ esquema: 'tf-studio.v1', catalogo: '2026-12-28.1', aviso: 'x', modulos, exterior: { revestimiento: 'chapa-verde', frente: 'frente-pino', carpinteria: 'aluminio-blanco' } });

await correr('interior', [
  ['sin techo: se quita la cubierta, se despejan los muros del lado de la cámara y al salir vuelve todo', {}, async (p) => {
    await modo(p, 'Sin techo'); await en(p, 'seccion'); await p.waitForFunction(() => !window.__motor.objeto.getObjectByName('cubierta').visible); await listo(p);
    const a = (await estado(p)).ocultos; assert.ok(a.length > 1, 'ningún muro despejado');
    await p.evaluate(() => window.__motor.girar(Math.PI, 0)); await listo(p); assert.notEqual((await estado(p)).ocultos, a, 'al girar deberían despejarse otros');
    await boton(p, 'Opciones de vista').click(); await boton(p, 'Todos', true).click(); await listo(p); assert.deepEqual([...new Set(await visible(p, 'muro_frente'))], [true]);
    await modo(p, 'Exterior'); await en(p, 'exterior'); await p.waitForFunction(() => window.__motor.objeto.getObjectByName('cubierta').visible);
  }],
  ['dos niveles: planta baja, planta alta y un módulo por vez', {}, async (p) => {
    await paso(p, 'Composición'); await boton(p, /Dos niveles/).click(); await superficie(p, 72); await modo(p, 'Sin techo'); await en(p, 'seccion'); await abierta(p); await listo(p);
    const ver = () => p.evaluate(() => window.__motor.objeto.children.filter((o) => o.name.startsWith('modulo_')).map((o) => o.visible)); assert.deepEqual(await ver(), [true, false]);
    await boton(p, 'Opciones de vista').click(); await boton(p, 'Planta alta', true).click(); await listo(p); assert.equal((await ver())[1], true); assert.equal((await estado(p)).seccion.nivel, 1);
    await modo(p, 'Planta'); await p.waitForSelector('.plano-arq:not(.mini) svg[role=img]'); assert.match(await p.locator('.plano-arq:not(.mini) svg[role=img]').getAttribute('aria-label'), /Planta alta: módulo S/);
    await p.locator('.vistas-lista').getByRole('button', { name: 'Planta baja' }).click(); await p.waitForFunction(() => /Planta baja: módulo M/.test(document.querySelector('.plano-arq:not(.mini) svg[role=img]').getAttribute('aria-label')));
  }],
  ['quitar el mobiliario deja lo fijo', {}, async (p) => {
    await modo(p, 'Sin techo'); await en(p, 'seccion'); await abierta(p); await listo(p); await boton(p, 'Opciones de vista').click(); await p.getByRole('switch', { name: 'Mobiliario' }).click(); await listo(p);
    assert.ok(!(await visible(p, 'mobiliario')).some(Boolean)); assert.ok((await visible(p, 'equipamiento')).every(Boolean));
  }],
  ['la planta sale del modelo: ambientes, superficies y medidas de S y M', {}, async (p) => {
    await modo(p, 'Planta'); const texto = async () => (await p.locator('.plano-arq:not(.mini) svg[role=img]').textContent()); await p.waitForSelector('.plano-arq:not(.mini) svg[role=img]');
    let t = await texto(); for (const x of ['Dormitorio', 'Baño', 'Cocina', 'Estar comedor', '12,00', '4,00']) assert.ok(t.includes(x), `falta ${x} en M`);
    assert.equal(await p.locator('.plano-arq:not(.mini) .hoja').count() > 1, true, 'faltan puertas'); assert.ok(await p.locator('.plano-arq:not(.mini) .vidrio').count() >= 5, 'faltan ventanas');
    await boton(p, /24 m²/).click(); await superficie(p, 24); await p.waitForFunction(() => /6,00/.test(document.querySelector('.plano-arq:not(.mini) svg[role=img]').textContent)); t = await texto(); assert.ok(!t.includes('12,00') && t.includes('Dormitorio y estar'));
    const v = () => p.locator('.plano-arq:not(.mini) svg[role=img]').getAttribute('viewBox'), a = await v(); await boton(p, 'Acercar la planta').click(); assert.notEqual(await v(), a); await boton(p, 'Alejar la planta').click(); assert.equal(await v(), a);
    assert.ok(!(await p.locator('.cotas').isVisible()), 'los textos del 3D no van sobre la planta');
    await p.evaluate(() => { window.open = () => null; }); await paso(p, 'Mi proyecto'); const [d] = await Promise.all([p.waitForEvent('download'), boton(p, 'Guardar imagen').click()]); assert.match(await readFile(await d.path(), 'utf8'), /^<svg[\s\S]*Dormitorio/);
    assert.equal(await p.locator('.originales').count(), 0, 'la versión pública no ofrece los planos originales');
  }],
  ['cada grupo interior cambia el 3D, uno por uno, y se puede deshacer', {}, async (p) => {
    await paso(p, 'Interior'); await en(p, 'seccion'); await abierta(p); await listo(p); const grupos = await p.locator('.cuerpo h3 button').count(); assert.equal(grupos, 10);
    const foto = async () => { await listo(p); return p.evaluate(() => { const m = window.__motor, v = {}; m.objeto.traverse((o) => { const c = o.material; if (c?.color) v[c.uuid] = [c.color.getHexString(), c.map?.uuid, c.roughness, c.metalness, c.visible].join(); }); return JSON.stringify(v) + m.mats.tonoLuz.getHexString() + JSON.stringify(Object.values(m.terminaciones)); }); };
    for (let i = 0; i < grupos; i++) {
      const h = p.locator('.cuerpo h3 button').nth(i); if (await h.getAttribute('aria-expanded') !== 'true') await h.click(); const antes = await foto(), o = p.locator('.cuerpo .muestras .muestra[aria-pressed=false]').first(), nombre = await o.getAttribute('aria-label'); await o.click(); await quieto(p);
      assert.notEqual(await foto(), antes, `no cambió: ${nombre}`);
    }
    assert.ok(!(await boton(p, 'Deshacer').isDisabled())); for (let i = 0; i < grupos; i++) await boton(p, 'Deshacer').click(); assert.ok(await boton(p, 'Deshacer').isDisabled());
    assert.match(await p.locator('.cuerpo').innerText(), /no productos disponibles/);
  }],
  ['el piso cambia el color real que se ve', {}, async (p) => {
    await paso(p, 'Interior'); await en(p, 'seccion'); await boton(p, 'Superior', true).click(); await listo(p); await quieto(p); const a = await muestra(p, 380, 290, 10); await boton(p, /Nogal/).click(); await listo(p); await quieto(p); const b = await muestra(p, 380, 290, 10);
    assert.ok(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 40, `${a} → ${b}`);
  }],
  ['comparar A y B no cambia el proyecto guardado', {}, async (p) => {
    await paso(p, 'Interior'); await en(p, 'seccion'); await boton(p, 'Guardar esta como A').click(); await boton(p, /Nogal/).click(); await quieto(p); const pisoEn = () => p.evaluate(() => window.__motor.terminaciones.piso), b = await pisoEn();
    await boton(p, 'A guardada').click(); await quieto(p); assert.notEqual(await pisoEn(), b); assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem('trazofino-studio.v1'))).interior.piso, b); await boton(p, 'B actual').click(); await quieto(p); assert.equal(await pisoEn(), b);
  }],
  ['presentación: todas las escenas, pausa, seguir y salir', {}, async (p) => {
    await boton(p, 'Presentación').click(); const r = p.getByRole('region', { name: 'Presentación' }); await r.waitFor(); await r.getByRole('button', { name: 'Pausar' }).click(); assert.ok(!(await p.locator('.panel').isVisible()), 'el panel debería ocultarse');
    const n = await r.locator('.progreso button').count(), modos = new Set(), luces = new Set(); assert.ok(n >= 9);
    for (let i = 0; i < n; i++) { await r.locator('.progreso button').nth(i).evaluate((b) => b.click()); await p.waitForTimeout(900); await p.waitForFunction(() => !document.querySelector('.telon.visible')); modos.add(await p.locator('.plano-arq:not(.mini)').count() ? 'planta' : (await estado(p)).modo); luces.add((await estado(p)).momento); }
    assert.deepEqual([...modos].sort(), ['exterior', 'planta', 'recorrido', 'seccion']); assert.equal(luces.size, 3); await p.mouse.move(300, 300); await r.getByRole('button', { name: 'Continuar' }).or(r.getByRole('button', { name: 'Volver a empezar' })).click();
    await p.keyboard.press('Escape'); await r.waitFor({ state: 'detached' }); await p.locator('.panel').waitFor(); await p.waitForFunction(() => window.__motor.estado.modo === 'exterior' && window.__motor.estado.momento === 'dia');
  }],
  ['presentación: avanza sola', {}, async (p) => {
    await boton(p, 'Presentación').click(); await p.waitForFunction(() => document.querySelector('.leyenda h2')?.textContent === 'Atardecer', null, { timeout: 16000 }); await boton(p, 'Salir', true).evaluate((b) => b.click()); await p.waitForSelector('.presentacion', { state: 'detached' });
  }],
  ['ocultar la interfaz y volver', {}, async (p) => {
    await boton(p, 'Proyecto', true).click(); await boton(p, /Ocultar/).click(); await p.locator('.panel').waitFor({ state: 'hidden' }); await boton(p, 'Mostrar la interfaz').click(); await p.locator('.panel').waitFor();
  }],
  ['imagen en alta resolución: 3840 px de ancho', {}, async (p) => {
    await paso(p, 'Mi proyecto'); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 90000 }), boton(p, 'Imagen en alta resolución').click()]); const f = await d.path(), b = await readFile(f); assert.equal(b.readUInt32BE(16), 3840); assert.ok((await stat(f)).size > 500000);
  }],
  ['un proyecto de la etapa anterior se abre, conserva lo elegido y avisa', {}, async (p) => {
    const f = p.locator('input[type=file]'), abrir = (t) => f.setInputFiles({ name: 'viejo.json', mimeType: 'application/json', buffer: Buffer.from(t) });
    await abrir(v1([{ id: 'a', tipo: 'M', distribucion: 'm-01', giro: 0 }, { id: 'b', tipo: 'S', distribucion: 's-libre', giro: 90, union: { a: 'a', relacion: 'lado', lado: 'sur', alineacion: 'inicio' } }])); await superficie(p, 72); assert.ok((await p.locator('.aviso').textContent()).length > 10);
    await paso(p, 'Exterior'); assert.equal(await boton(p, 'Chapa, Verde', true).getAttribute('aria-pressed'), 'true');
  }],
]);
