/**
 * Geometría en planta de un módulo ya resuelto. Es la única fuente para el plano 2D, la tapa de los muros cortados,
 * el 3D y las colisiones: si cambia el catálogo, cambian todos. Coordenadas locales, desde la esquina fondo-izquierda.
 */
import { distribucion, OBRA, type Muro, type Zona } from '../catalogo';
import { MUROS, type AberturaResuelta, type ModuloResuelto } from './composicion';
import { largoMuro } from './geometria';

export const MURO = OBRA.muro.valor;
type Base = Pick<ModuloResuelto, 'largo' | 'ancho' | 'aberturas' | 'distribucion'>;

/** Tramo de muro como rectángulo en planta. */
export function tramo(m: { largo: number; ancho: number }, w: Muro, a: number, b: number, prof = MURO): Zona {
  switch (w) {
    case 'frente': return { x0: a, x1: b, z0: m.ancho - prof, z1: m.ancho };
    case 'fondo': return { x0: a, x1: b, z0: 0, z1: prof };
    case 'izq': return { x0: 0, x1: prof, z0: a, z1: b };
    case 'der': return { x0: m.largo - prof, x1: m.largo, z0: a, z1: b };
  }
}
/** Tramos macizos de cada muro exterior a una altura sobre el piso. `alto` por encima de los dinteles: muro entero. */
export function murosMacizos(m: Base, alto: number): { muro: Muro; zona: Zona }[] {
  return MUROS.flatMap((w) => {
    const l = largoMuro(m, w), lado = w === 'izq' || w === 'der', r: { muro: Muro; zona: Zona }[] = [];
    let s = lado ? MURO : 0; const fin = lado ? l - MURO : l;
    for (const a of m.aberturas.filter((x) => x.muro === w && x.antepecho < alto && x.dintel > alto).sort((p, q) => p.desde - q.desde)) {
      if (a.desde - s > 0.004) r.push({ muro: w, zona: tramo(m, w, s, a.desde) });
      s = Math.max(s, a.hasta);
    }
    if (fin - s > 0.004) r.push({ muro: w, zona: tramo(m, w, s, fin) });
    return r;
  });
}
export const areaZonas = (z: Zona[]) => z.reduce((s, q) => s + (q.x1 - q.x0) * (q.z1 - q.z0), 0);

export interface AmbientePlano { id: string; nombre: string; x: number; z: number; zonas: Zona[]; area: number }
export interface PlanoModulo {
  muros: Zona[];
  tabiques: Zona[];
  aberturas: { a: AberturaResuelta; zona: Zona }[];
  ambientes: AmbientePlano[];
  /** Superficie interior, sin muros. */
  util: number;
}
export function planoDe(m: ModuloResuelto): PlanoModulo {
  const d = distribucion(m.distribucion);
  const ambientes = d.ambientes.map(({ id, nombre, x, z, zonas }) => ({ id, nombre, x, z, zonas, area: areaZonas(zonas) }));
  return { muros: murosMacizos(m, 1.2).map((q) => q.zona), tabiques: d.tabiques, aberturas: m.aberturas.map((a) => ({ a, zona: tramo(m, a.muro, a.desde, a.hasta) })), ambientes, util: ambientes.reduce((s, a) => s + a.area, 0) };
}
