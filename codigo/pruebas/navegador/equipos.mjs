import { ambiente, assert, boton, correr, paso, quieto, superficie } from './base.mjs';
const movil = (w, h) => ({ contexto: { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } });
async function sinDesborde(p) {
  for (const c of ['Módulos', 'Composición', 'Exterior', 'Interior', 'Mi proyecto']) {
    if (await p.getByRole('tab', { name: c, exact: true }).getAttribute('aria-selected') !== 'true') await paso(p, c);
    const r = await p.evaluate(() => {
      const W = innerWidth, cuerpo = document.querySelector('.cuerpo'), chicos = [];
      for (const b of document.querySelectorAll('button')) { const q = b.getBoundingClientRect(); if (q.width && (q.height < 43.5 && !b.closest('.alternar, .asa, .modos, .fichas') && !b.matches('.asa')) ) chicos.push(`${b.textContent || b.ariaLabel} ${Math.round(q.width)}×${Math.round(q.height)}`); }
      return { doc: document.documentElement.scrollWidth <= W, cuerpo: cuerpo.scrollWidth <= cuerpo.clientWidth + 1, chicos };
    });
    assert.ok(r.doc && r.cuerpo, `desborde en ${c}`); assert.deepEqual(r.chicos, [], `controles chicos en ${c}`);
  }
}
const separados = async (p, a, b) => { const [x, y] = [await p.locator(a).boundingBox(), await p.locator(b).boundingBox()]; assert.ok(x.x + x.width <= y.x + 1 || y.x + y.width <= x.x + 1 || x.y + x.height <= y.y + 1 || y.y + y.height <= x.y + 1, `${a} pisa ${b}`); };

await correr('equipos', [
  ...[[360, 640], [390, 844], [430, 932], [768, 1024]].map(([w, h]) => [`${w}×${h}: sin desbordes, controles de 44 px y nada encimado`, movil(w, h), async (p) => {
    await sinDesborde(p); await separados(p, '.superficie', '.sello'); await separados(p, '.vistas', '.panel'); await separados(p, '.superficie', '.vistas');
  }]),
  ...[[900, 600], [1024, 768], [1440, 900]].map(([w, h]) => [`${w}×${h}: sin desbordes ni superposiciones`, { contexto: { viewport: { width: w, height: h } } }, async (p) => {
    await paso(p, 'Composición'); await boton(p, /Dos niveles/).click(); await sinDesborde(p); await separados(p, '.superficie', '.vistas'); await separados(p, '.vistas', '.panel'); await separados(p, '.marca', '.herramientas');
  }]),
  ['teléfono: plegar la hoja deja la casa a pantalla completa', movil(390, 844), async (p) => {
    const alto = async () => (await p.locator('.panel').boundingBox()).height, a = await alto(); await boton(p, 'Ver la casa completa').click(); await p.waitForTimeout(900); assert.ok(await alto() < 70 && a > 300); assert.ok(await p.evaluate(() => window.__motor.margenes.abajo) < 130, 'la casa no se reencuadró'); await boton(p, 'Mostrar opciones').click(); await p.waitForTimeout(900); assert.ok(await alto() > 300);
  }],
  ...[360, 390, 430].map((w) => [`${w} px: las vistas entran completas, la casa entra y queda centrada`, movil(w, 780), async (p) => {
    const v = await p.evaluate(() => { const l = document.querySelector('.modos'), W = innerWidth; return { entra: l.scrollWidth <= l.clientWidth, bordes: [...l.children].every((b) => { const r = b.getBoundingClientRect(); return r.left >= 8 && r.right <= W - 8; }) }; });
    assert.deepEqual(v, { entra: true, bordes: true });
    const c = await p.evaluate(() => { const m = window.__motor, { min, max } = m.volumen, V = m.camara.position.constructor, x = []; for (const a of [min.x, max.x]) for (const b of [min.y, max.y]) for (const d of [min.z, max.z]) x.push((new V(a, b, d).project(m.camara).x + 1) / 2 * innerWidth); return [Math.min(...x), Math.max(...x)]; });
    assert.ok(c[0] >= 0 && c[1] <= w, `la casa se corta: ${c}`); assert.ok(Math.abs(c[0] - (w - c[1])) < 14, `descentrada: ${c}`); assert.ok(c[1] - c[0] > w * 0.74, `chica: ${c}`);
    for (const t of ['Composición', 'Exterior']) { await paso(p, t); assert.ok(await p.evaluate(() => [...document.querySelectorAll('.cuerpo *')].every((e) => e.matches('.solo-lector') || e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).overflowX === 'visible')), 'queda un desplazamiento horizontal escondido'); }
    await ambiente(p, 'Atardecer'); await boton(p, 'Luz y entorno').click(); const r = await p.locator('.menu-ambiente').boundingBox(); assert.ok(r.x >= 0 && r.x + r.width <= w);
  }]),
  ['teléfono: la hoja tiene tres alturas, al tocar y al arrastrar', movil(390, 844), async (p) => {
    const alto = async () => { await p.waitForTimeout(500); return (await p.locator('.panel').boundingBox()).height / 844; };
    const arrastrar = async (dy) => { const r = await p.locator('.asa').boundingBox(), x = r.x + r.width / 2, y = r.y + 8; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y + dy / 2, { steps: 3 }); await p.mouse.move(x, y + dy, { steps: 3 }); await p.mouse.up(); };
    assert.ok(Math.abs(await alto() - 0.43) < 0.02); await boton(p, 'Ampliar opciones').click(); assert.ok(await alto() > 0.84); await boton(p, 'Reducir opciones').click(); assert.ok(Math.abs(await alto() - 0.43) < 0.02);
    await arrastrar(-330); assert.ok(await alto() > 0.84, 'no subió'); await arrastrar(330); assert.ok(Math.abs(await alto() - 0.43) < 0.02, 'no volvió al medio'); await arrastrar(280); assert.ok(await alto() < 0.09, 'no bajó'); await paso(p, 'Exterior'); assert.ok(await alto() > 0.4, 'elegir un paso debería abrirla');
  }],
  ['teléfono horizontal', movil(740, 360), async (p) => { await sinDesborde(p); await separados(p, '.vistas', '.panel'); }],
  ['sin WebGL: se configura sobre la planta', { sin3d: true, url: '&sin3d=1' }, async (p) => {
    await p.waitForSelector('.plano-arq svg, .plano svg'); await paso(p, 'Composición'); await boton(p, /Casa en L/).click(); await superficie(p, 72); assert.ok(await p.locator('.plano svg, .hoja-plano svg').count() > 0);
  }],
  ['si el equipo pierde el 3D, se recupera', { permitir: /CONTEXT_LOST|context lost/i }, async (p) => {
    await p.evaluate(() => { const c = document.querySelector('.escena canvas'); window.__x = c.getContext('webgl2').getExtension('WEBGL_lose_context'); window.__x.loseContext(); }); await p.waitForSelector('.espera');
    await p.evaluate(() => window.__x.restoreContext()); await p.waitForSelector('.espera', { state: 'detached' }); const n = await p.evaluate(() => window.__motor.medidas.cuadros); await boton(p, /24 m²/).click(); await superficie(p, 24); await quieto(p); assert.ok(await p.evaluate(() => window.__motor.medidas.cuadros) > n);
  }],
]);
