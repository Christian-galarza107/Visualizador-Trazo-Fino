import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MODULOS, PROPUESTAS, pendientes, type Alineacion, type Lado, type ModuloConfigurado, type TipoModulo } from '../../src/catalogo';
import { componer } from '../../src/reglas/composicion';
import { evaluar, opcionesParaSumar, propuestaActual, quitar } from '../../src/reglas/evaluar';
import { area, areaSolape, aMundo, descomponer, rectALocal, rectAMundo, ubicar } from '../../src/reglas/geometria';

const TF = createRequire(import.meta.url)('../referencia/studio2-motor.cjs');
const mod = (id: string, tipo: TipoModulo, extra: Partial<ModuloConfigurado> = {}): ModuloConfigurado => ({ id, tipo, distribucion: MODULOS[tipo].distribucion, giro: 0, ...extra });
const arriba = (a: string, alineacion: Alineacion = 'inicio') => ({ a, relacion: 'arriba' as const, alineacion });
const lado = (a: string, l: Lado, alineacion: Alineacion = 'inicio') => ({ a, relacion: 'lado' as const, lado: l, alineacion });
const reglas = (c: ModuloConfigurado[], g = 'bloqueo') => evaluar(c).hallazgos.filter((h) => h.gravedad === g).map((h) => h.regla);

describe('paridad con el motor de Studio 2.0', () => {
  const L = { norte: 'n', sur: 's', este: 'e', oeste: 'o' }, A = { inicio: 'start', centro: 'center', fin: 'end' };
  const original = (c: ModuloConfigurado[]) => TF.computeLayout(c.map((m) => ({ id: m.id, chasis: m.tipo, ...TF.CHASIS[m.tipo], gama: 'basico', rot: m.giro % 180, parent: m.union?.a ?? null, rel: m.union?.relacion === 'arriba' ? 'stack' : 'line', side: m.union?.lado ? L[m.union.lado] : undefined, align: m.union ? A[m.union.alineacion] : undefined })));
  const casos: ModuloConfigurado[][] = [];
  for (const base of ['S', 'M'] as const) for (const t of ['S', 'M'] as const) for (const giro of [0, 90] as const) for (const al of ['inicio', 'centro', 'fin'] as const) {
    casos.push([mod('a', base), mod('b', t, { giro, union: arriba('a', al) })]);
    for (const l of ['norte', 'sur', 'este', 'oeste'] as const) casos.push([mod('a', base), mod('b', t, { giro, union: lado('a', l, al) })]);
  }
  it(`da la misma posición y superficie en ${casos.length} combinaciones`, () => {
    for (const c of casos) {
      const o = original(c), n = ubicar(c);
      // El plano nuevo cambió la altura y el zócalo: la planta sigue siendo la misma y el nivel se controla aparte.
      n.forEach((m, i) => { expect(m.nivel > 0).toBe(o[i].y > o[0].y + 1); for (const k of ['x', 'z', 'x0', 'x1', 'z0', 'z1'] as const) expect(m[k]).toBeCloseTo(o[i][k], 5); });
      const s = TF.analyze(o, { openings: false }).summary, r = componer(c).superficie;
      expect([r.cubierta, r.plantaBaja, r.plantaAlta]).toEqual([s.total, s.pb, s.pa]);
      expect(r.huella).toBeCloseTo(s.huella, 5);
    }
  });
  it('bloquea todo lo que el original marca como error o voladizo', () => {
    let n = 0;
    for (const c of casos) {
      const malo = TF.analyze(original(c), {}).checks.some((x: { level: string; title: string }) => x.level === 'err' || x.title.startsWith('Voladizo'));
      if (malo) { n++; expect(evaluar(c).resultado).toBe('bloqueada'); }
    }
    expect(n).toBeGreaterThan(5);
  });
});

describe('reglas de combinación', () => {
  it('un módulo solo es base; toda combinación es experimental', () => {
    for (const p of PROPUESTAS) expect(evaluar(p.modulos).resultado, p.id).toBe(p.modulos.length === 1 ? 'base' : 'experimental');
  });
  it('bloquea superposición', () => expect(reglas([mod('a', 'M'), mod('b', 'S', { union: lado('a', 'este') }), mod('c', 'S', { union: lado('a', 'este') })])).toContain('superposicion'));
  it('bloquea tres niveles', () => expect(reglas([mod('a', 'S'), mod('b', 'S', { union: arriba('a') }), mod('c', 'S', { union: arriba('b') })])).toContain('niveles'));
  it('bloquea un M sobre un S', () => {
    const e = evaluar([mod('a', 'S'), mod('b', 'M', { union: arriba('a') })]);
    expect(e.resultado).toBe('bloqueada');
    expect(e.hallazgos[0]!.texto).toContain('6,00 m');
  });
  it('bloquea más de cuatro módulos y cero módulos', () => {
    const cinco = ['a', 'b', 'c', 'd', 'e'].map((id, i, l) => mod(id, 'S', i ? { union: lado(l[i - 1]!, 'este') } : {}));
    expect(reglas(cinco)).toContain('cantidad');
    expect(evaluar([]).resultado).toBe('bloqueada');
  });
  it('bloquea una casa sin puerta de entrada', () => {
    expect(reglas([mod('a', 'S'), mod('b', 'S', { giro: 180, union: lado('a', 'sur') })])).toContain('acceso');
  });
  it('bloquea uniones rotas, ids repetidos y distribución ajena', () => {
    expect(reglas([mod('a', 'S'), mod('b', 'S', { union: lado('z', 'este') })])).toEqual(['estructura']);
    expect(reglas([mod('a', 'S'), mod('a', 'S', { union: lado('a', 'este') })])).toEqual(['estructura']);
    expect(reglas([mod('a', 'S', { distribucion: 'm-01' })])).toEqual(['estructura']);
  });
  it('avisa si un ambiente pierde su ventana', () => {
    const u = evaluar(PROPUESTAS.find((p) => p.id === 'u')!.modulos);
    expect(u.hallazgos.some((h) => h.regla === 'ventana' && h.texto.startsWith('Dormitorio'))).toBe(true);
  });
  it('sumar ofrece solo lugares válidos o explica el motivo', () => {
    const op = opcionesParaSumar([mod('a', 'S')], 'M');
    expect(op.find((o) => o.lugar.id === 'arriba')!.evaluacion.resultado).toBe('bloqueada');
    expect(op.find((o) => o.lugar.id === 'derecha')!.evaluacion.resultado).toBe('experimental');
    for (const o of op.filter((x) => x.evaluacion.resultado === 'bloqueada')) expect(o.evaluacion.hallazgos[0]!.texto.length).toBeGreaterThan(10);
  });
  it('quitar arrastra a los dependientes', () => {
    const c = [mod('a', 'M'), mod('b', 'S', { union: lado('a', 'este') }), mod('c', 'S', { union: arriba('b') })];
    expect(quitar(c, 'b').map((m) => m.id)).toEqual(['a']);
  });
  it('reconoce la propuesta aunque cambien los identificadores', () => {
    expect(propuestaActual([mod('x', 'M'), mod('y', 'S', { union: lado('x', 'este') })])?.id).toBe('m-s');
  });
});

describe('composición', () => {
  it('superficies de las propuestas', () => {
    const s = Object.fromEntries(PROPUESTAS.map((p) => [p.id, componer(p.modulos).superficie.cubierta]));
    expect(s).toEqual({ s: 24, m: 48, 's-s': 48, 'm-s': 72, l: 72, u: 96, alto: 72 });
  });
  it('marco local y general son inversos en los cuatro giros', () => {
    for (const giro of [0, 90, 180, 270] as const) {
      const [m] = ubicar([mod('a', 'S', { giro })]);
      const r = { x0: 1, x1: 2.5, z0: 0.5, z1: 3 };
      const v = rectALocal(m!, rectAMundo(m!, r));
      for (const k of ['x0', 'x1', 'z0', 'z1'] as const) expect(v[k]).toBeCloseTo(r[k], 5);
    }
    const [g] = ubicar([mod('a', 'S', { giro: 90 })]);
    expect(aMundo(g!, 3, 4)).toEqual([2, 0]); // el frente mira al este
  });
  it('ninguna abertura exterior queda contra otro módulo y los pasos coinciden', () => {
    for (const p of PROPUESTAS) {
      const c = componer(p.modulos, true);
      for (const m of c.modulos) for (const a of m.aberturas) {
        const tapada = m.compartidos[a.muro].some(([s, e]) => Math.min(e, a.hasta) - Math.max(s, a.desde) > 0.01);
        expect(tapada, `${p.id}/${m.id}/${a.id}`).toBe(a.clase === 'paso');
      }
      const pasos = c.modulos.flatMap((m) => m.aberturas.filter((a) => a.clase === 'paso'));
      expect(pasos.length).toBe(2 * p.modulos.filter((m) => m.union?.relacion === 'lado').length);
    }
  });
  it('sin unión validada no se abre ningún paso y cada módulo conserva su muro', () => {
    for (const p of PROPUESTAS) for (const m of componer(p.modulos).modulos) expect(m.aberturas.some((a) => a.clase === 'paso'), p.id).toBe(false);
  });
  it('las aberturas de un mismo muro no se pisan', () => {
    for (const p of PROPUESTAS) for (const m of componer(p.modulos).modulos) for (const a of m.aberturas) for (const b of m.aberturas) {
      if (a !== b && a.muro === b.muro) expect(Math.min(a.hasta, b.hasta) - Math.max(a.desde, b.desde), `${p.id} ${a.id} ${b.id}`).toBeLessThan(0.01);
    }
  });
  it('los decks no se pisan entre sí ni con los módulos', () => {
    for (const p of PROPUESTAS) {
      const c = componer(p.modulos);
      c.decks.forEach((d, i) => { for (const o of [...c.decks.slice(i + 1), ...c.modulos.filter((m) => m.nivel === 0)]) expect(areaSolape(d, o)).toBe(0); });
    }
  });
  it('dos niveles: terraza de 24 m², escalera que entra y sin puertas al vacío', () => {
    const c = componer(PROPUESTAS.find((p) => p.id === 'alto')!.modulos);
    expect(c.superficie.terraza).toBeCloseTo(24);
    expect(c.escalera!.alzada).toBeLessThanOrEqual(0.175);
    const alto = c.modulos[1]!;
    expect(alto.aberturas.some((a) => a.clase === 'puerta')).toBe(false);
    expect(alto.aberturas.filter((a) => a.clase === 'corrediza' && !a.baranda).map((a) => a.muro)).toEqual(['der']);
  });
  it('descomponer calcula uniones', () => expect(area(descomponer([{ x0: 0, x1: 2, z0: 0, z1: 2 }, { x0: 1, x1: 3, z0: 1, z1: 3 }]))).toBeCloseTo(7));
});

describe('arquitectura', () => {
  it('catálogo, reglas y estado no dependen de la interfaz ni de three.js', () => {
    for (const d of ['catalogo', 'reglas', 'estado']) for (const f of readdirSync(`src/${d}`)) {
      expect(readFileSync(`src/${d}/${f}`, 'utf8'), f).not.toMatch(/from '(three|preact|\.\.\/(motor3d|interfaz))/);
    }
  });
  it('no hay precios en el código', () => {
    for (const d of ['catalogo', 'reglas', 'estado', 'interfaz']) for (const f of readdirSync(`src/${d}`)) expect(readFileSync(`src/${d}/${f}`, 'utf8'), f).not.toMatch(/USD|U\$S|ARS|\bprecio:/);
  });
  it('lo provisional está declarado', () => expect(pendientes().length).toBeGreaterThan(15));
});
