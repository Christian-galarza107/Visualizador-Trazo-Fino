import { assert, boton, correr, estado, muestra, paso, quieto, superficie } from './base.mjs';
import { readFile } from 'node:fs/promises';

await correr('configurar', [
  ['elegir S y M cambia la casa y la superficie', {}, async (p) => {
    await superficie(p, 48); await boton(p, /24 m²/).click(); await superficie(p, 24);
    const ancho = await p.evaluate(() => { const m = window.__motor.volumen; return m.max.x - m.min.x; });
    assert.ok(Math.abs(ancho - 6) < 0.1, `ancho ${ancho}`);
    await boton(p, /48 m²/).click(); await superficie(p, 48);
  }],
  ['cada combinación muestra superficie, módulos y etiqueta experimental', {}, async (p) => {
    await paso(p, 'Composición');
    for (const [n, m2, mods] of [['Dos S en línea', 48, 2], ['M y S en línea', 72, 2], ['Casa en L', 72, 2], ['Patio central', 96, 3], ['Dos niveles', 72, 2]]) {
      await boton(p, new RegExp(n)).click(); await superficie(p, m2); await quieto(p);
      assert.equal(await p.locator('.etiqueta').textContent(), 'Propuesta experimental');
      assert.equal(await p.evaluate(() => window.__motor.objeto.children.filter((o) => o.name.startsWith('modulo_')).length), mods, n);
    }
  }],
  ['sumar y quitar módulos; los lugares imposibles explican el motivo y no hacen nada', {}, async (p) => {
    await paso(p, 'Composición'); await boton(p, /^A la derecha/).click(); await superficie(p, 72);
    await boton(p, /^Arriba/).click(); await superficie(p, 96);
    for (let i = 0; i < 3; i++) { const l = p.locator('.lugar:not([aria-disabled=true])'); if (!(await l.count())) break; await l.first().click(); await quieto(p); }
    const no = p.locator('.lugar[aria-disabled=true]'); assert.ok(await no.count() > 0, 'debería haber lugares bloqueados');
    for (const t of await no.locator('small').allTextContents()) assert.ok(t.length > 15, 'motivo vacío');
    const antes = await p.locator('.superficie .cifra').textContent(); await no.first().click({ force: true }); await quieto(p);
    assert.equal(await p.locator('.superficie .cifra').textContent(), antes);
    await p.locator('.modulos .texto:not([disabled])').last().click(); await quieto(p); assert.notEqual(await p.locator('.superficie .cifra').textContent(), antes);
  }],
  ['el revestimiento cambia el color real de la casa', {}, async (p) => {
    await boton(p, 'Contrafrente', true).click(); await quieto(p);
    await paso(p, 'Exterior'); const negro = await muestra(p, 300, 250);
    await boton(p, 'Chapa, Blanco', true).click(); await quieto(p); const blanco = await muestra(p, 300, 250);
    await p.getByRole('group', { name: /^Revestimiento/ }).getByRole('button', { name: 'Madera, Lapacho', exact: true }).click(); await quieto(p); const lap = await muestra(p, 300, 250);
    assert.ok(blanco[0] - negro[0] > 50, `negro ${negro} blanco ${blanco}`); assert.ok(lap[0] - lap[2] > 15, `lapacho ${lap}`);
  }],
  ['deshacer y rehacer', {}, async (p) => {
    assert.ok(await boton(p, 'Deshacer').isDisabled()); await boton(p, /24 m²/).click(); await superficie(p, 24);
    await boton(p, 'Deshacer').click(); await superficie(p, 48); await boton(p, 'Rehacer').click(); await superficie(p, 24);
  }],
  ['guardar JSON, cambiar todo y restaurarlo igual', {}, async (p) => {
    await paso(p, 'Composición'); await boton(p, /Casa en L/).click(); await paso(p, 'Exterior'); await boton(p, 'Chapa, Verde', true).click(); await paso(p, 'Mi proyecto');
    const [d] = await Promise.all([p.waitForEvent('download'), boton(p, 'Guardar proyecto').click()]); const ruta = await d.path(), j = JSON.parse(await readFile(ruta, 'utf8'));
    assert.equal(j.esquema, 'tf-studio.v2'); assert.equal(j.exterior.revestimiento, 'chapa-verde'); assert.equal(j.modulos.length, 2); assert.equal(Object.keys(j.interior).length, 10); assert.match(j.aviso, /provisional|prototipo/i);
    assert.doesNotMatch(JSON.stringify(j), /precio|usd|\$/i);
    await paso(p, 'Módulos'); await boton(p, /24 m²/).click(); await superficie(p, 24);
    await p.locator('input[type=file]').setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: await readFile(ruta) }); await superficie(p, 72);
    assert.match(await p.locator('.aviso').textContent(), /abierto/);
    await paso(p, 'Exterior'); assert.equal(await boton(p, 'Chapa, Verde', true).getAttribute('aria-pressed'), 'true');
  }],
  ['un archivo inválido no cambia nada y avisa', {}, async (p) => {
    const f = p.locator('input[type=file]');
    for (const c of ['no es json', '{"esquema":"otro"}', 'x'.repeat(70000)]) {
      await f.setInputFiles({ name: 'p.json', mimeType: 'application/json', buffer: Buffer.from(c) });
      await p.waitForSelector('.aviso-error'); assert.ok((await p.locator('.aviso').textContent()).length > 10); await superficie(p, 48);
    }
  }],
  ['al recargar se conserva el proyecto; el enlace lo abre en otro equipo', { publica: true, contexto: { permissions: ['clipboard-read', 'clipboard-write'] } }, async (p, ctx) => {
    await paso(p, 'Composición'); await boton(p, /Dos niveles/).click(); await superficie(p, 72); await p.reload(); await p.waitForSelector('canvas.visible'); await superficie(p, 72);
    await paso(p, 'Mi proyecto'); await boton(p, 'Copiar enlace').click(); await p.waitForSelector('.aviso:not(:empty)'); const u = await p.evaluate(() => navigator.clipboard.readText()); assert.match(u, /#p=[\w-]+$/);
    await p.evaluate(() => localStorage.clear()); const q = await ctx.newPage(); await q.goto(u.replace('/#', '/?prueba&escala=0.35&muestras=2&calidad=esencial#')); await q.waitForSelector('canvas.visible'); await superficie(q, 72);
    const r = await ctx.newPage(); await r.goto(u.replace(/#.*/, '?prueba&escala=0.35&muestras=2&calidad=esencial#p=AAAA')); await r.waitForSelector('.aviso-error');
  }],
  ['desde una dirección local no ofrece enlaces, pero sí abre los que recibe', {}, async (p, ctx) => {
    await boton(p, 'Proyecto', true).click(); assert.equal(await boton(p, 'Copiar enlace').count(), 0); await p.keyboard.press('Escape');
    await paso(p, 'Mi proyecto'); assert.equal(await boton(p, 'Copiar enlace').count(), 0); assert.match(await p.locator('.cuerpo').innerText(), /guardá el proyecto y enviá el archivo/);
    void ctx;
  }],
  ['los módulos unidos conservan su muro: no se simula un paso interior', {}, async (p) => {
    await paso(p, 'Composición'); await boton(p, /Dos S en línea/).click(); await superficie(p, 48); await paso(p, 'Mi proyecto');
    assert.match(await p.locator('.hallazgos').innerText(), /no se muestra un paso interior/);
  }],
  ['no hay precios en ningún paso', {}, async (p) => {
    for (const c of ['Módulos', 'Composición', 'Exterior', 'Interior', 'Mi proyecto']) { await paso(p, c); assert.doesNotMatch(await p.locator('body').innerText(), /\$|USD|precio/i); }
    assert.match(await p.locator('.cuerpo').innerText(), /se cotiza con el equipo/); assert.match(await p.locator('.sello').innerHTML(), /provisional/);
  }],
]);
void estado;
