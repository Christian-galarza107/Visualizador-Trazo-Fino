import { describe, expect, it } from 'vitest';
import { DISTRIBUCIONES, INTERIORES, OBRA, PROPUESTAS, type Zona } from '../../src/catalogo';
import { componer, type ModuloResuelto } from '../../src/reglas/composicion';
import { ambienteEn, camino, libre, mover, obstaculos, RADIO, type Lugar } from '../../src/reglas/recorrido';
import { areaZonas, murosMacizos, planoDe } from '../../src/reglas/plano';
import { areaSolape } from '../../src/reglas/geometria';

const solo = (id: string) => componer(PROPUESTAS.find((p) => p.id === id)!.modulos).modulos[0]!;
const S = solo('s'), M = solo('m');
const ancho = (q: Zona) => q.x1 - q.x0;

describe('fidelidad con los planos', () => {
  it('módulo S: las cotas escritas cierran', () => {
    const p = planoDe(S), a = Object.fromEntries(p.ambientes.map((x) => [x.id, x]));
    expect([S.largo, S.ancho]).toEqual([6, 4]);
    expect(a.bano!.zonas[0]!.z1 - a.bano!.zonas[0]!.z0).toBeCloseTo(1.8); expect(a.cocina!.zonas[0]!.z1 - a.cocina!.zonas[0]!.z0).toBeCloseTo(1.84); expect(ancho(a.estar!.zonas[0]!)).toBeCloseTo(3.64);
    expect(2.12 + 3.64 + 2 * OBRA.muro.valor).toBeCloseTo(6); expect(1.8 + 1.84 + 3 * OBRA.muro.valor).toBeCloseTo(4);
  });
  it('módulo M: 2,50 + 1,80 + 2,60 + 4,62 y cuatro muros dan 12,00', () => {
    const a = Object.fromEntries(planoDe(M).ambientes.map((x) => [x.id, ancho(x.zonas[0]!)]));
    expect(a.dormitorio).toBeCloseTo(2.5); expect(a.bano).toBeCloseTo(1.8); expect(a.cocina).toBeCloseTo(2.6); expect(a.estar).toBeCloseTo(4.62);
    expect(2.5 + 1.8 + 2.6 + 4.62 + 4 * OBRA.muro.valor).toBeCloseTo(12);
  });
  it('equipamiento pedido: cocina en L, baño, cama, ventanal y dos ventanas a la derecha en S', () => {
    const d = DISTRIBUCIONES.find((x) => x.id === 's-01')!;
    expect(d.muebles.filter((q) => q.tipo === 'bajo-mesada').length).toBe(2);
    for (const t of ['ducha', 'inodoro', 'bide', 'vanitory', 'cama', 'cocina', 'bacha-cocina']) expect(d.muebles.some((q) => q.tipo === t), t).toBe(true);
    expect(d.aberturas.filter((a) => a.muro === 'der' && a.clase === 'ventana').length).toBe(2); expect(d.aberturas.filter((a) => a.muro === 'frente').map((a) => a.clase)).toEqual(['puerta', 'corrediza']);
    expect(d.aberturas.some((a) => a.muro === 'fondo' || a.muro === 'izq')).toBe(false);
  });
});

describe.each([['S', S], ['M', M]] as const)('geometría interior del módulo %s', (_n, m) => {
  const d = DISTRIBUCIONES.find((x) => x.id === m.distribucion)!, solidos = [...murosMacizos(m, 99).map((q) => q.zona), ...d.tabiques];
  it('muros, tabiques, puertas y ambientes no se pisan y cubren toda la planta', () => {
    const z = [...solidos, ...d.puertas, ...d.ambientes.flatMap((a) => a.zonas)];
    z.forEach((a, i) => z.slice(i + 1).forEach((b) => { const s = areaSolape(a, b); expect(s === 0 || (d.tabiques.includes(a) && s < 0.09), JSON.stringify([a, b])).toBe(true); }));
    const dentroDeAmbiente = d.tabiques.flatMap((t) => d.ambientes.flatMap((a) => a.zonas.map((q) => areaSolape(t, q)))).reduce((a, b) => a + b, 0);
    expect(areaZonas(z) - dentroDeAmbiente).toBeCloseTo(m.largo * m.ancho, 1);
  });
  it('los muebles están dentro del módulo y no atraviesan muros', () => {
    for (const q of d.muebles) { expect(q.x0 >= 0.12 - 1e-6 && q.z0 >= 0.12 - 1e-6 && q.x1 <= m.largo - 0.12 + 1e-6 && q.z1 <= m.ancho - 0.12 + 1e-6, q.id).toBe(true); for (const t of solidos) expect(q.tipo === 'ducha' ? 0 : areaSolape(q, t), q.id).toBe(0); }
    expect(new Set(d.muebles.map((q) => q.id)).size).toBe(d.muebles.length);
  });
  it('los revestimientos no tapan aberturas', () => {
    for (const r of d.revestidos) for (const a of m.aberturas) {
      const mira = { frente: 'n', fondo: 's', izq: 'e', der: 'o' }[a.muro]; const enMuro = (a.muro === 'fondo' || a.muro === 'izq') && r.en === 0.12;
      if (mira === r.cara && enMuro) expect(r.hasta <= a.desde || r.desde >= a.hasta || r.h1 <= a.antepecho || r.h0 >= a.dintel, a.id).toBe(true);
    }
  });

  const obs = obstaculos(m);
  it('se puede llegar caminando a cada punto de interés, sin atravesar nada', () => {
    for (const a of d.puntos) {
      expect(libre(m, obs, [a.x, a.z]), a.id).toBe(true); expect(ambienteEn(m, [a.x, a.z]), a.id).toBe(a.ambiente);
      for (const b of d.puntos) {
        const c = camino(m, obs, [a.x, a.z], [b.x, b.z]); expect(c, `${a.id} → ${b.id}`).not.toBeNull();
        for (let i = 1; i < c!.length; i++) { const [p, q] = [c![i - 1]!, c![i]!], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.02); for (let k = 0; k <= n; k++) expect(libre(m, obs, [p[0] + ((q[0] - p[0]) * k) / Math.max(1, n), p[1] + ((q[1] - p[1]) * k) / Math.max(1, n)], RADIO - 0.03), `${a.id} → ${b.id}`).toBe(true); }
      }
    }
  });
  it('100.000 movimientos al azar, algunos enormes, nunca atraviesan un obstáculo', () => {
    let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); let p: Lugar = [d.puntos[0]!.x, d.puntos[0]!.z]; const visto = new Set<string | null>();
    for (let i = 0; i < 100000; i++) { const a = r() * 6.283, l = i % 50 ? r() * 0.12 : r() * 12, q = mover(m, obs, p, Math.cos(a) * l, Math.sin(a) * l); if (!libre(m, obs, q)) throw new Error(`atravesó en ${q}`); p = q; visto.add(ambienteEn(m, p)); if (i % 500 === 0) { const k = d.puntos[(i / 500) % d.puntos.length]!; p = [k.x, k.z]; } }
    for (const k of d.puntos) expect(visto.has(k.ambiente)).toBe(true);
  });
  it('un movimiento inválido no mueve a nadie', () => expect(mover(m, obs, [1, 1], NaN, 0)).toEqual([1, 1]));
});

describe('composiciones', () => {
  it('sin unión validada, nadie sale del módulo: los muros exteriores siempre están cerrados', () => {
    for (const p of PROPUESTAS) for (const m of componer(p.modulos).modulos as ModuloResuelto[]) {
      const obs = obstaculos(m), q = DISTRIBUCIONES.find((x) => x.id === m.distribucion)!.puntos[0]!;
      for (let k = 0; k < 64; k++) { const [x, z] = mover(m, obs, [q.x, q.z], Math.cos(k / 10.2) * 30, Math.sin(k / 10.2) * 30); expect(x > 0.3 && z > 0.3 && x < m.largo - 0.3 && z < m.ancho - 0.3).toBe(true); }
    }
  });
  it('las escalinatas no pisan módulos ni decks y llegan a uno', () => {
    for (const p of PROPUESTAS) { const c = componer(p.modulos); expect(c.escalones.length, p.id).toBeGreaterThan(0); for (const e of c.escalones) for (const o of [...c.decks, ...c.modulos.filter((m) => m.nivel === 0)]) expect(areaSolape(e, o)).toBe(0); }
  });
});

describe('catálogo interior', () => {
  it('diez grupos, identificadores únicos y ninguno presentado como disponible', () => {
    expect(INTERIORES.length).toBe(10); const ids = INTERIORES.flatMap((g) => g.opciones.map((o) => o.id)); expect(new Set(ids).size).toBe(ids.length);
    for (const g of INTERIORES) for (const o of g.opciones) { expect(o.estado, o.id).not.toBe('aprobado'); expect(o.fuente.length).toBeGreaterThan(10); }
  });
});
