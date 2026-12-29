import { ambiente, assert, boton, correr, estado, muestra, paso, quieto, superficie } from './base.mjs';
const ang = (e) => Math.atan2(e.posicion[0] - e.objetivo[0], e.posicion[2] - e.objetivo[2]);
const dist = (e) => Math.hypot(...e.posicion.map((v, i) => v - e.objetivo[i]));

await correr('escena', [
  ['arrastrar da la vuelta completa (360°)', {}, async (p) => {
    let total = 0, a = ang(await estado(p));
    for (let i = 0; i < 16 && Math.abs(total) < 2 * Math.PI; i++) {
      await p.mouse.move(100, 300); await p.mouse.down(); await p.mouse.move(350, 300, { steps: 2 }); await p.mouse.move(600, 300, { steps: 2 }); await p.mouse.up(); await quieto(p);
      const b = ang(await estado(p)); let d = b - a; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; total += d; a = b;
    }
    assert.ok(Math.abs(total) >= 2 * Math.PI, `giró ${total}`); assert.equal((await estado(p)).vista, null);
  }],
  ['zoom con rueda, con límites', {}, async (p) => {
    const d0 = dist(await estado(p)); await p.mouse.move(300, 300);
    for (let i = 0; i < 4; i++) await p.mouse.wheel(0, -300); await quieto(p); const d1 = dist(await estado(p)); assert.ok(d1 < d0 * 0.95, `${d0} → ${d1}`);
    for (let i = 0; i < 40; i++) await p.mouse.wheel(0, -900); await quieto(p); assert.ok(dist(await estado(p)) > 4.9);
    for (let i = 0; i < 60; i++) await p.mouse.wheel(0, 900); await quieto(p); assert.ok(dist(await estado(p)) < d0 * 2.2);
  }],
  ['las cinco vistas miran desde donde dicen', {}, async (p) => {
    for (const [n, f] of [['Frente', (e) => Math.abs(ang(e)) < 0.02], ['Lateral', (e) => Math.abs(ang(e) - Math.PI / 2) < 0.02], ['Contrafrente', (e) => Math.abs(ang(e)) > Math.PI / 2], ['Superior', (e) => e.posicion[1] > dist(e) * 0.98], ['Perspectiva', (e) => ang(e) > 0.3 && ang(e) < 1.2]]) {
      const b = p.locator('.vistas').getByRole('button', { name: n, exact: true }); await b.click(); await quieto(p); const e = await estado(p); assert.ok(f(e), `${n} ${JSON.stringify(e)}`); assert.equal(await b.getAttribute('aria-pressed'), 'true');
    }
  }],
  ['teclado: girar, inclinar y acercar', {}, async (p) => {
    await p.locator('canvas').focus(); const e0 = await estado(p); await p.keyboard.press('ArrowRight'); await p.keyboard.press('+'); await p.keyboard.press('ArrowUp'); await quieto(p); const e1 = await estado(p);
    assert.ok(ang(e1) > ang(e0) && dist(e1) < dist(e0) && e1.posicion[1] > e0.posicion[1] * 0.9);
    await p.getByRole('tab', { name: 'Módulos' }).focus(); await p.keyboard.press('ArrowRight'); assert.equal(await p.getByRole('tab', { name: 'Composición' }).getAttribute('aria-selected'), 'true');
  }],
  ['día, atardecer y noche cambian la luz, y de noche la fachada se sigue viendo', {}, async (p) => {
    await boton(p, 'Frente', true).click(); await ambiente(p, 'Estudio'); const cielo = () => muestra(p, 330, 130), muro = () => muestra(p, 130, 260, 24), luz = (c) => 0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2];
    const d = [await cielo(), await muro()]; await ambiente(p, 'Atardecer'); const a = [await cielo(), await muro()]; await ambiente(p, 'Noche'); const n = [await cielo(), await muro()];
    assert.ok(luz(d[0]) > luz(a[0]) && luz(a[0]) - luz(n[0]) > 80, `cielo ${JSON.stringify([d[0], a[0], n[0]])}`); assert.ok(a[0][0] - a[0][2] > d[0][0] - d[0][2], 'el atardecer debería ser más cálido');
    assert.ok(luz(n[1]) > 22 && luz(n[1]) < luz(d[1]) * 0.85, `fachada día ${d[1]} noche ${n[1]}`);
  }],
  ['jardín y estudio: el estudio no tiene plantas', {}, async (p) => {
    const jardin = () => p.evaluate(() => { let v; window.__motor.paisaje.grupo.traverse((o) => { if (o.name === 'jardin') v = o.visible; }); return v; });
    assert.equal(await jardin(), true); await ambiente(p, 'Estudio'); assert.equal(await jardin(), false); await ambiente(p, 'Jardín', 'Noche'); assert.equal((await estado(p)).entorno, 'jardin');
  }],
  ['las medidas coinciden con el catálogo', {}, async (p) => {
    await boton(p, 'Mostrar medidas').click(); await quieto(p); assert.deepEqual(await p.locator('.cota').allTextContents(), ['12,00 m', '4,00 m', '3,65 m']);
  }],
  ['un modelo GLB externo reemplaza al generado sin tocar nada más', { url: '&modelo=glb' }, async (p) => {
    const [r] = await Promise.all([p.waitForResponse(/prueba-s\.glb/), boton(p, /24 m²/).click()]); assert.equal(r.status(), 200); await p.waitForTimeout(2500); await superficie(p, 24);
    await boton(p, 'Sin techo', true).click(); await p.waitForFunction(() => window.__motor.objeto.getObjectByName('cubierta')?.visible === false); assert.ok((await estado(p)).ocultos.length > 1);
    await paso(p, 'Exterior'); await p.waitForFunction(() => window.__motor.objeto.getObjectByName('cubierta')?.visible); await p.locator('.vistas').getByRole('button', { name: 'Contrafrente' }).click(); await quieto(p);
    const a = await muestra(p, 270, 300); await boton(p, 'Chapa, Blanco', true).click(); await quieto(p); const b = await muestra(p, 270, 300); assert.ok(b[0] - a[0] > 50, `${a} ${b}`);
    await paso(p, 'Composición'); await boton(p, /Dos S en línea/).click(); await superficie(p, 48); await quieto(p);
    assert.equal(await p.evaluate(() => window.__motor.objeto.children.filter((o) => o.name.startsWith('modulo_')).length), 2);
  }],
  ['si falta el GLB, avisa y no se rompe', { url: '&modelo=glb', permitir: /404|prueba-s|Failed to load/, antes: (p) => p.route(/prueba-s\.glb/, (r) => r.fulfill({ status: 404, body: '' })) }, async (p) => {
    await boton(p, /24 m²/).click(); await p.waitForSelector('.aviso-error'); await boton(p, /48 m²/).click(); await superficie(p, 48);
  }],
  ['guardar imagen genera un PNG con contenido', {}, async (p) => {
    await paso(p, 'Mi proyecto'); const [d] = await Promise.all([p.waitForEvent('download'), boton(p, 'Guardar imagen').click()]); const { stat } = await import('node:fs/promises'); assert.ok((await stat(await d.path())).size > 40000);
  }],
]);
