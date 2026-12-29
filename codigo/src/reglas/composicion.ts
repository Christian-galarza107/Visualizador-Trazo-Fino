/**
 * Resuelve lo que cambia cuando los módulos se juntan: muros compartidos, aberturas que se anulan,
 * pasos interiores, decks, terraza y escalera. El motor 3D dibuja este resultado sin tomar decisiones.
 */
import { distribucion, UNION_VALIDADA, type Abertura, type ModuloConfigurado, type Muro } from '../catalogo';
import { aMundo, area, areaSolape, caja, descomponer, EPS, franja, largoMuro, rectALocal, rectAMundo, seSuperponen, solape, ubicar, type Rect, type Ubicado } from './geometria';

export const MUROS: Muro[] = ['frente', 'fondo', 'izq', 'der'];

export interface AberturaResuelta extends Abertura {
  /** En planta alta sin terraza delante: no se puede salir, lleva baranda. */
  baranda?: boolean;
}
export interface ModuloResuelto extends Ubicado {
  aberturas: AberturaResuelta[];
  /** Tramos de cada muro tapados por otro módulo. */
  compartidos: Record<Muro, [number, number][]>;
  /** Ambientes que perdieron todas sus ventanas. */
  sinVentana: string[];
  /** Tiene otro módulo o una terraza encima: el techo es plano en lugar de tener pendiente. */
  cubierto: boolean;
}
export interface Escalera { x0: number; x1: number; z0: number; z1: number; alzadas: number; alzada: number; pedada: number; alto: number; sube: 1 | -1; descanso: number }
/** Escalinata de acceso a un deck. `sube` es hacia dónde se sube, en coordenadas generales. */
export interface Escalones extends Rect { sube: [number, number]; peldanos: number }
export interface Composicion {
  modulos: ModuloResuelto[];
  decks: Rect[];
  escalones: Escalones[];
  terraza: { rects: Rect[]; y: number } | null;
  escalera: Escalera | null;
  caja: Rect;
  altura: number;
  superficie: { cubierta: number; plantaBaja: number; plantaAlta: number; huella: number; deck: number; terraza: number };
}

const PEDADA = 0.28, ALZADA_MAX = 0.175, ANCHO_ESCALERA = 0.9;

function compartidosDe(m: Ubicado, todos: Ubicado[]): ModuloResuelto['compartidos'] {
  const r: ModuloResuelto['compartidos'] = { frente: [], fondo: [], izq: [], der: [] };
  for (const o of todos) {
    if (o.id === m.id || solape(m.y, m.tope, o.y, o.tope) <= 0.5) continue;
    const local = rectALocal(m, o);
    for (const muro of MUROS) {
      const f = franja(m, muro, 0, largoMuro(m, muro));
      if (areaSolape(f, local) <= 0) continue;
      const h = muro === 'frente' || muro === 'fondo';
      const a = Math.max(0, h ? local.x0 : local.z0), b = Math.min(largoMuro(m, muro), h ? local.x1 : local.z1);
      if (b - a > EPS) r[muro].push([a, b]);
    }
  }
  return r;
}

function resolver(m: Ubicado, todos: Ubicado[], terraza: Rect[]): ModuloResuelto {
  const d = distribucion(m.distribucion);
  const compartidos = compartidosDe(m, todos);
  const libre = (a: { muro: Muro; desde: number; hasta: number }) => !compartidos[a.muro].some(([s, e]) => solape(a.desde, a.hasta, s, e) > EPS);
  let aberturas: AberturaResuelta[] = d.aberturas.filter(libre).map((a) => ({ ...a }));

  if (m.nivel > 0) {
    const daATerraza = (muro: Muro) => terraza.some((t) => areaSolape(rectALocal(m, t), franja(m, muro, 0, largoMuro(m, muro))) > EPS);
    aberturas = aberturas.flatMap((a) => {
      if (daATerraza(a.muro)) return [];
      if (a.clase === 'puerta') return [];
      return a.clase === 'corrediza' ? [{ ...a, baranda: true }] : [a];
    });
    for (const muro of MUROS) {
      if (!daATerraza(muro)) continue;
      const c = largoMuro(m, muro) / 2;
      aberturas.push({ id: `terraza-${muro}`, muro, desde: c - 1.1, hasta: c + 1.1, antepecho: 0, dintel: 2, clase: 'corrediza', ambiente: d.ambientes[0]?.id });
    }
  }
  const conVentana = new Set(aberturas.map((a) => a.ambiente));
  const sinVentana = [...new Set(d.aberturas.map((a) => a.ambiente))].filter((x): x is string => !!x && !conVentana.has(x));
  return { ...m, aberturas, compartidos, sinVentana, cubierto: todos.some((o) => o.nivel > m.nivel && areaSolape(o, m) > EPS) };
}

/** Abre un paso entre dos módulos unidos en la misma planta, en ambos muros. */
function abrirPasos(modulos: ModuloResuelto[]): void {
  for (const m of modulos) {
    if (m.union?.relacion !== 'lado') continue;
    const p = modulos.find((x) => x.id === m.union!.a);
    if (!p) continue;
    const buscar = (a: ModuloResuelto, b: ModuloResuelto) => MUROS.find((w) => areaSolape(rectAMundo(a, franja(a, w, 0, largoMuro(a, w))), b) > EPS);
    const wp = buscar(p, m), wm = buscar(m, p);
    if (!wp || !wm) continue;
    const comun = rectALocal(p, m);
    const h = wp === 'frente' || wp === 'fondo';
    const a = Math.max(0, h ? comun.x0 : comun.z0), b = Math.min(largoMuro(p, wp), h ? comun.x1 : comun.z1);
    const ancho = 1.1;
    if (b - a < ancho + 0.3) continue;
    const c = Math.min(b - ancho / 2 - 0.12, Math.max(a + ancho / 2 + 0.12, distribucion(p.distribucion).pasos[wp] ?? (a + b) / 2));
    const base = { antepecho: 0, dintel: 2.1, clase: 'paso' as const };
    p.aberturas.push({ id: `paso-${m.id}`, muro: wp, desde: c - ancho / 2, hasta: c + ancho / 2, ...base });
    const local = rectALocal(m, rectAMundo(p, franja(p, wp, c - ancho / 2, c + ancho / 2)));
    const hm = wm === 'frente' || wm === 'fondo';
    m.aberturas.push({ id: `paso-${p.id}`, muro: wm, desde: hm ? local.x0 : local.z0, hasta: hm ? local.x1 : local.z1, ...base });
  }
}

function buscarEscalera(rects: Rect[], y: number, ubicados: Ubicado[]): Escalera | null {
  const alto = y;
  const alzadas = Math.ceil(alto / ALZADA_MAX - 1e-6);
  const desarrollo = (alzadas - 1) * PEDADA;
  for (const t of rects) {
    for (const sube of [-1, 1] as const) {
      // Paralela al fondo de la terraza; el descanso toca el extremo más alto.
      const descanso = sube === -1 ? t.x0 : t.x1 - ANCHO_ESCALERA;
      const x0 = sube === -1 ? descanso : descanso - desarrollo;
      const x1 = sube === -1 ? descanso + ANCHO_ESCALERA + desarrollo : t.x1;
      const r = { x0, x1, z0: t.z0 - ANCHO_ESCALERA, z1: t.z0 };
      if (ubicados.some((u) => areaSolape(u, r) > EPS)) continue;
      return { ...r, alzadas, alzada: alto / alzadas, pedada: PEDADA, alto, sube, descanso };
    }
  }
  return null;
}

export function componer(config: ModuloConfigurado[], unionValidada = UNION_VALIDADA): Composicion {
  const ubicados = ubicar(config);
  const altos = ubicados.filter((u) => u.nivel === 1);
  const bases = ubicados.filter((u) => u.nivel === 0 && altos.some((a) => areaSolape(a, u) > EPS));
  const libres = descomponer(bases, altos).filter((r) => r.x1 - r.x0 > 0.8 && r.z1 - r.z0 > 0.8);
  const y = bases[0]?.tope ?? 0;

  const modulos = ubicados.map((u) => resolver(u, ubicados, libres));
  // Con superposición no hay encuentros que resolver: la evaluación ya la bloquea.
  if (!ubicados.some((a, i) => ubicados.some((b, j) => j > i && seSuperponen(a, b)))) { if (unionValidada) abrirPasos(modulos); }

  const planta = ubicados.filter((u) => u.nivel === 0);
  const decks = descomponer(
    planta.flatMap((u) => {
      const d = distribucion(u.distribucion).deck;
      return modulos.find((m) => m.id === u.id)!.compartidos.frente.length && d.x0 < 1 ? [] : [rectAMundo(u, { x0: d.x0, x1: d.x1, z0: u.ancho, z1: u.ancho + d.fondo })];
    }),
    planta,
  ).filter((r) => r.x1 - r.x0 > 0.4 && r.z1 - r.z0 > 0.4);

  // Escalinata al costado del deck, como en el plano del módulo M; si otro módulo la tapa, pasa al frente.
  const escalones = planta.flatMap((u): Escalones[] => {
    const d = distribucion(u.distribucion).deck, w = d.escalones, z0 = u.ancho, z1 = z0 + d.fondo;
    const ocupado = (r: Rect) => [...planta, ...decks].some((o) => areaSolape(o, r) > EPS);
    const opciones: [Rect, Rect, [number, number]][] = [[{ x0: d.x0 - w, x1: d.x0, z0, z1 }, { x0: d.x0, x1: d.x0 + 0.1, z0, z1 }, [1, 0]], [{ x0: d.x0 + 0.1, x1: d.x0 + 1.5, z0: z1, z1: z1 + w }, { x0: d.x0 + 0.1, x1: d.x0 + 1.5, z0: z1 - 0.1, z1 }, [0, -1]]];
    for (const [r, apoyo, [dx, dz]] of opciones) {
      const g = rectAMundo(u, r), a = rectAMundo(u, apoyo); if (ocupado(g) || !decks.some((k) => areaSolape(k, a) > 0.9 * (a.x1 - a.x0) * (a.z1 - a.z0))) continue;
      const [ox, oz] = aMundo(u, 0, 0), [px, pz] = aMundo(u, dx, dz);
      return [{ ...g, sube: [Math.round(px - ox), Math.round(pz - oz)], peldanos: 2 }];
    }
    return [];
  }).filter((e, i, l) => !l.slice(0, i).some((o) => areaSolape(o, e) > EPS));

  const sup = (u: Ubicado) => u.largo * u.ancho;
  const suma = (l: Ubicado[]) => l.reduce((s, u) => s + sup(u), 0);
  return {
    modulos, decks, escalones,
    terraza: libres.length ? { rects: libres, y } : null,
    escalera: libres.length ? buscarEscalera(libres, y + 0.1, ubicados) : null,
    caja: caja(ubicados),
    altura: Math.max(...ubicados.map((u) => u.tope)),
    superficie: {
      cubierta: suma(ubicados), plantaBaja: suma(planta), plantaAlta: suma(ubicados.filter((u) => u.nivel > 0)),
      huella: area(descomponer(ubicados)), deck: area(decks), terraza: area(libres),
    },
  };
}
