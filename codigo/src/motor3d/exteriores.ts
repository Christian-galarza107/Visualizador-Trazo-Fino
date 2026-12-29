/** Decks, terraza, escalera y mobiliario exterior de la composición. Coordenadas generales. */
import { BoxGeometry, CylinderGeometry, Group, Matrix4 } from 'three';
import { OBRA } from '../catalogo';
import type { Composicion } from '../reglas/composicion';
import type { Rect } from '../reglas/geometria';
import { azar } from './azar';
import { Lote } from './lote';
import type { Materiales, Ranura } from './materiales';

export function construirExteriores(c: Composicion, mats: Materiales): Group {
  /** La terraza va aparte: al mirar la planta baja sin techo se oculta. */
  let alta = false;
  const g = new Group(); g.name = 'exteriores';
  const lotes = new Map<string, Lote>();
  const de = (r: Ranura) => { const k = `${r}${alta ? ':alta' : ''}`; let l = lotes.get(k); if (!l) lotes.set(k, (l = new Lote())); return l; };
  const rnd = azar(77);

  const tablas = (r: Rect, y0: number, y1: number) => {
    const n = Math.max(1, Math.round((r.z1 - r.z0) / 0.145)), p = (r.z1 - r.z0) / n;
    for (let i = 0; i < n; i++) for (let x = r.x0 - (i % 2) * 1.4; x < r.x1 - 0.01; x += 2.8) {
      const a = Math.max(x, r.x0), b = Math.min(x + 2.796, r.x1);
      if (b - a > 0.02) de('deck').caja(a, b, y0, y1, r.z0 + i * p + 0.003, r.z0 + (i + 1) * p - 0.003, 0.82 + rnd() * 0.32, 0, 0, undefined, { tabla: Math.floor(rnd() * 8), fu: rnd() > 0.5, fv: rnd() > 0.5, eje: 0, ancho: 2, borde: r.z0 + i * p + 0.003, base: x });
    }
  };
  const y = OBRA.deck.valor;
  for (const d of c.decks) {
    tablas(d, y - 0.03, y);
    de('sombra').caja(d.x0 + 0.04, d.x1 - 0.04, y - 0.2, y - 0.032, d.z0 + 0.02, d.z1 - 0.04);
    de('deck').caja(d.x0, d.x1, y - 0.17, y - 0.03, d.z1 - 0.03, d.z1, 0.75); for (const x of [d.x0, d.x1 - 0.03]) de('deck').caja(x, x + 0.03, y - 0.17, y - 0.03, d.z0, d.z1, 0.75);
    de('sombra').caja(d.x0 + 0.35, d.x1 - 0.35, 0, y - 0.2, d.z0 + 0.2, d.z1 - 0.4);
    for (let i = 0, n = Math.max(1, Math.round((d.x1 - d.x0) / 2.2)); i <= n; i++) { const x = d.x0 + 0.12 + ((d.x1 - d.x0 - 0.24) * i) / n; de('hormigon').caja(x - 0.08, x + 0.08, 0, y - 0.2, d.z1 - 0.3, d.z1 - 0.14); }
  }
  for (const e of c.escalones) {
    const n = e.peldanos, alzada = y / (n + 1), enX = e.sube[0] !== 0, l = (enX ? e.x1 - e.x0 : e.z1 - e.z0) / n;
    for (let i = 0; i < n; i++) {
      // i = 0 es el peldaño más bajo, del lado por el que se llega
      const s = enX ? e.sube[0] : e.sube[1], q = s > 0 ? i * l : (n - 1 - i) * l, r = enX ? { ...e, x0: e.x0 + q, x1: e.x0 + q + l } : { ...e, z0: e.z0 + q, z1: e.z0 + q + l }, h = alzada * (i + 1);
      tablas(r, h - 0.03, h); de('deck').caja(r.x0 + 0.004, r.x1 - 0.004, 0, h - 0.03, r.z0 + 0.004, r.z1 - 0.004, 0.62);
    }
  }
  // Sillones sobre el deck principal
  const mayor = [...c.decks].sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0))[0];
  if (mayor && mayor.x1 - mayor.x0 > 2.5 && mayor.z1 - mayor.z0 > 1.45) {
    for (const k of [0, 1]) {
      const x = mayor.x1 - 2.05 + k * 1.15, z = mayor.z1 - 0.72;
      de('tela').caja(x - 0.33, x + 0.33, y + 0.3, y + 0.42, z - 0.33, z + 0.33);
      de('tela').caja(x - 0.33, x + 0.33, y + 0.42, y + 0.78, z - 0.36, z - 0.24);
      for (const s of [-1, 1]) { de('mueble').caja(x + s * 0.37 - 0.02, x + s * 0.37 + 0.02, y, y + 0.58, z - 0.36, z - 0.32); de('mueble').caja(x + s * 0.37 - 0.02, x + s * 0.37 + 0.02, y, y + 0.58, z + 0.3, z + 0.34); de('mueble').caja(x + s * 0.37 - 0.03, x + s * 0.37 + 0.03, y + 0.58, y + 0.61, z - 0.38, z + 0.36); }
      de('mueble').caja(x - 0.37, x + 0.37, y + 0.26, y + 0.3, z - 0.34, z + 0.34);
    }
    const t = new CylinderGeometry(0.2, 0.2, 0.03, 24), pie = new CylinderGeometry(0.02, 0.02, 0.4, 8), x = mayor.x1 - 1.475, z = mayor.z1 - 0.6;
    de('mueble').pieza(t, new Matrix4().makeTranslation(x, y + 0.415, z)); de('metal').pieza(pie, new Matrix4().makeTranslation(x, y + 0.2, z)); t.dispose(); pie.dispose();
  }

  const t = c.terraza, e = c.escalera;
  if (t) {
    const y = t.y; alta = true;
    const paso = 0.04;
    for (const r of t.rects) {
      de('sombra').caja(r.x0 + 0.02, r.x1 - 0.02, y, y + 0.068, r.z0 + 0.02, r.z1 - 0.02); tablas(r, y + 0.07, y + 0.1);
      const lado = (x0: number, x1: number, z0: number, z1: number) => {
        const h = x1 - x0 > z1 - z0;
        de('vidrio').caja(x0 + (h ? 0 : 0.016), x1 - (h ? 0 : 0.016), y + 0.12, y + 1.06, z0 + (h ? 0.016 : 0), z1 - (h ? 0.016 : 0));
        de('metal').caja(x0, x1, y + 1.06, y + 1.1, z0, z1);
        const l = h ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(l / 1.5));
        for (let i = 0; i <= n; i++) { const q = (l - paso) * (i / n); if (h) de('metal').caja(x0 + q, x0 + q + paso, y, y + 1.06, z0, z1); else de('metal').caja(x0, x1, y, y + 1.06, z0 + q, z0 + q + paso); }
      };
      const sinModulo = (x: number, z: number) => !c.modulos.some((m) => m.nivel === 1 && x > m.x0 && x < m.x1 && z > m.z0 && z < m.z1);
      const cz = (r.z0 + r.z1) / 2, cx = (r.x0 + r.x1) / 2;
      if (sinModulo(r.x1 + 0.1, cz)) lado(r.x1 - paso, r.x1, r.z0, r.z1);
      if (sinModulo(r.x0 - 0.1, cz)) lado(r.x0, r.x0 + paso, r.z0, r.z1);
      if (sinModulo(cx, r.z1 + 0.1)) lado(r.x0, r.x1, r.z1 - paso, r.z1);
      if (sinModulo(cx, r.z0 - 0.1)) {
        const enEsc = e && Math.abs(e.z1 - r.z0) < 0.01;
        for (const [a, b] of enEsc ? [[r.x0, e.descanso], [e.descanso + 0.9, r.x1]] : [[r.x0, r.x1]]) if (b! - a! > 0.1) lado(a!, b!, r.z0, r.z0 + paso);
      }
    }
    alta = false;
    if (e) {
      const d = e.descanso, z0 = e.z0, z1 = e.z1;
      tablas({ x0: d, x1: d + 0.9, z0, z1 }, e.alto - 0.04, e.alto);
      for (const z of [z0, z1 - 0.05]) for (const x of [d + 0.02, d + 0.83]) de('metal').caja(x, x + 0.05, 0, e.alto - 0.04, z, z + 0.05);
      for (let i = 1; i < e.alzadas; i++) {
        const y1 = e.alto - i * e.alzada, x = e.sube === -1 ? d + 0.9 + (i - 1) * e.pedada : d - i * e.pedada;
        de('deck').caja(x, x + e.pedada + 0.02, y1 - 0.04, y1, z0 + 0.06, z1 - 0.06, 0.95);
        if (i % 3 === 0) de('metal').caja(x + 0.1, x + 0.13, y1, y1 + 0.98, z0, z0 + 0.03);
      }
      // Zancas y pasamanos siguen la pendiente
      const n = e.alzadas - 1, baja = n * e.alzada, avance = n * e.pedada, largo = Math.hypot(baja, avance), ang = Math.atan2(baja, avance) * e.sube;
      const xm = e.sube === -1 ? d + 0.9 + avance / 2 : d + e.pedada - avance / 2 - e.pedada;
      const barra = (y: number, z: number, alto: number, ancho: number) => { const g = new BoxGeometry(largo, alto, ancho); de('metal').pieza(g, new Matrix4().makeRotationZ(ang).setPosition(xm, y, z)); g.dispose(); };
      for (const z of [z0 + 0.025, z1 - 0.025]) barra(e.alto - baja / 2 - e.alzada / 2 - 0.06, z, 0.2, 0.05);
      barra(e.alto - baja / 2 + 0.94, z0 + 0.02, 0.04, 0.04);
      de('metal').caja(d, d + 0.9, e.alto + 0.96, e.alto + 1, z0, z0 + 0.04);
      const xe = e.sube === -1 ? d : d + 0.86; de('metal').caja(xe, xe + 0.04, e.alto + 0.96, e.alto + 1, z0, z1);
      for (const [x, z] of [[d, z0], [d + 0.86, z0], [xe, z1 - 0.04]] as const) de('metal').caja(x, x + 0.04, e.alto, e.alto + 0.98, z, z + 0.04);
    }
  }
  for (const [k, l] of lotes) if (!l.vacio) { const r = k.split(':')[0] as Ranura, m = l.malla(mats.de[r], r !== 'vidrio'); m.name = `exteriores:${k}`; if (r === 'vidrio') { m.receiveShadow = false; m.renderOrder = 2; } g.add(m); }
  return g;
}
