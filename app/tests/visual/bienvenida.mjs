// Prueba visual y de accesibilidad básica de la pantalla de bienvenida.
// Usa la librería Playwright y el Chromium preinstalados en el entorno (no se agregan dependencias).
// Uso: npm run build && npm run test:visual
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const out = resolve(here, 'output');
mkdirSync(out, { recursive: true });

const server = await preview({ configFile: resolve(root, 'vite.config.ts'), preview: { port: 4173, strictPort: true } });
const url = 'http://127.0.0.1:4173/';

const profiles = {
  escritorio: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  celular: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

// Contraste WCAG calculado en la página para los pares de texto principales.
function contrastProbe() {
  const lum = (rgb) => {
    const [r, g, b] = rgb.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map((v) => {
      v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const bgOf = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor;
      if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c;
    }
    return 'rgb(255,255,255)';
  };
  const sel = ['.intro__title', '.intro__subtitle', '.eyebrow', '.card__title', '.card__text', '.card__index',
    '.card__action', '.status-pill', '.card__credit', '.prototype-badge', '.site-footer__note'];
  return sel.map((s) => {
    const el = document.querySelector(s);
    const fg = getComputedStyle(el).color, bg = bgOf(el);
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    return { selector: s, ratio: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100, fontSize: getComputedStyle(el).fontSize };
  });
}

const report = { url, fecha: new Date().toISOString(), perfiles: {} };

const browser = await chromium.launch();
for (const [name, opts] of Object.entries(profiles)) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const consola = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) consola.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => consola.push(`[pageerror] ${e.message}`));
  page.on('requestfailed', (r) => consola.push(`[requestfailed] ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) consola.push(`[http ${r.status()}] ${r.url()}`); });

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1600); // fin de las animaciones de aparición

  const r = { consola };
  r.fuentes = await page.evaluate(() => ({
    serifCargada: document.fonts.check('500 32px "Cormorant Garamond"'),
    sansCargada: document.fonts.check('400 16px "Barlow"'),
    h1: getComputedStyle(document.querySelector('h1')).fontFamily,
    cuerpo: getComputedStyle(document.body).fontFamily,
    tamañoH1: getComputedStyle(document.querySelector('h1')).fontSize,
  }));
  r.layout = await page.evaluate(() => {
    const box = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y + scrollY), w: Math.round(b.width), h: Math.round(b.height) }; };
    const cards = [...document.querySelectorAll('.card')].map((c) => ({ titulo: c.querySelector('h2').textContent, ...box(c), imagen: box(c.querySelector('img')) }));
    const targets = [...document.querySelectorAll('button, a')].map((el) => ({ texto: el.textContent.trim().slice(0, 30), ...box(el) }));
    return {
      anchoVentana: innerWidth, anchoDocumento: document.documentElement.scrollWidth,
      scrollHorizontal: document.documentElement.scrollWidth > innerWidth,
      cards, objetivosChicos: targets.filter((t) => t.h < 44 && t.texto !== 'Saltar al contenido'),
    };
  });
  r.accesibilidad = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    h1: document.querySelectorAll('h1').length,
    encabezados: [...document.querySelectorAll('h1,h2,h3')].map((h) => `${h.tagName}: ${h.textContent}`),
    imagenesSinAlt: [...document.images].filter((i) => !i.alt.trim()).length,
    botonesSinNombre: [...document.querySelectorAll('button')].filter((b) => !b.textContent.trim() && !b.getAttribute('aria-label')).length,
    ariaControlsRotos: [...document.querySelectorAll('[aria-controls]')].filter((b) => !document.getElementById(b.getAttribute('aria-controls'))).length,
    enlacesFalsos: [...document.querySelectorAll('a[href]')].filter((a) => /^(#|javascript:)?$/.test(a.getAttribute('href')) && a.className !== 'skip-link').length,
    formularios: document.querySelectorAll('form, input, select, textarea').length,
    textoPrecios: /\$|USD|ARS|precio/i.test(document.body.innerText),
  }));
  r.contraste = await page.evaluate(contrastProbe);

  await page.screenshot({ path: `${out}/bienvenida-${name}.png`, fullPage: true });
  await page.screenshot({ path: `${out}/bienvenida-${name}-pantalla.png` });

  // Navegación con teclado: orden de foco y apertura del aviso con Enter y Espacio.
  await page.evaluate(() => window.scrollTo(0, 0));
  const orden = [];
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Tab');
    orden.push(await page.evaluate(() => document.activeElement?.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)));
  }
  r.ordenTab = orden;
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab');
  await page.focus('#op1-title ~ .card__footer .card__action');
  await page.keyboard.press('Enter');
  r.enterAbreAviso = await page.evaluate(() => !document.getElementById('op1-estado').hidden
    && document.querySelector('[aria-controls="op1-estado"]').getAttribute('aria-expanded') === 'true');
  await page.locator('#op1-estado').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${out}/bienvenida-${name}-teclado.png` });
  await page.keyboard.press('Space');
  r.espacioCierraAviso = await page.evaluate(() => document.getElementById('op1-estado').hidden);

  // Táctil / clic en cualquier punto de la tarjeta (no solo en el texto del botón).
  const img = page.locator('.card--wide img');
  await img.scrollIntoViewIfNeeded();
  const b = await img.boundingBox();
  if (opts.hasTouch) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  r.tocarTarjetaAbreAviso = await page.evaluate(() => !document.getElementById('op3-estado').hidden);

  report.perfiles[name] = r;
  await ctx.close();
}
await browser.close();
await new Promise((res) => server.httpServer.close(res));

writeFileSync(`${out}/reporte.json`, JSON.stringify(report, null, 2));
const fallas = Object.entries(report.perfiles).flatMap(([n, r]) => [
  r.consola.length && `${n}: mensajes de consola`,
  r.layout.scrollHorizontal && `${n}: desplazamiento horizontal`,
  !r.fuentes.serifCargada && `${n}: fuente serif no cargada`,
  r.accesibilidad.h1 !== 1 && `${n}: cantidad de h1`,
  r.accesibilidad.imagenesSinAlt && `${n}: imágenes sin alt`,
  r.accesibilidad.ariaControlsRotos && `${n}: aria-controls roto`,
  r.accesibilidad.enlacesFalsos && `${n}: enlaces falsos`,
  r.accesibilidad.textoPrecios && `${n}: aparece texto de precios`,
  r.layout.objetivosChicos.length && `${n}: objetivos táctiles < 44 px`,
  r.contraste.some((c) => c.ratio < 4.5) && `${n}: contraste < 4.5`,
  !r.enterAbreAviso && `${n}: Enter no abre el aviso`,
  !r.espacioCierraAviso && `${n}: Espacio no cierra el aviso`,
  !r.tocarTarjetaAbreAviso && `${n}: tocar la tarjeta no responde`,
].filter(Boolean));
console.log(JSON.stringify(report, null, 2));
console.log(fallas.length ? `\nFALLAS:\n- ${fallas.join('\n- ')}` : '\nOK: todas las verificaciones pasaron.');
process.exit(fallas.length ? 1 : 0);
