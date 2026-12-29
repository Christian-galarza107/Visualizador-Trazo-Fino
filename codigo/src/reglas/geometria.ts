/**
 * Posición de los módulos y utilidades geométricas. Funciones puras, en metros.
 * Portado del motor de cálculo de Studio 2.0 (computeLayout, unionArea, mergeCells); pruebas/unidad/paridad
 * compara los resultados con el original.
 * Ejes: x hacia el este, z hacia el sur, y hacia arriba.
 */
import { MODULOS, OBRA, type Alineacion, type Giro, type Lado, type ModuloConfigurado, type Muro, type TipoModulo } from '../catalogo';

export const EPS = 0.005;
export const ZOCALO: number = OBRA.zocalo.valor;

export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Ubicado extends Rect {
  id: string;
  tipo: TipoModulo;
  distribucion: string;
  giro: Giro;
  union: ModuloConfigurado['union'];
  largo: number;
  ancho: number;
  alto: number;
  x: number;
  z: number;
  y: number;
  tope: number;
  nivel: number;
}

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
export const solape = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);
export function areaSolape(a: Rect, b: Rect): number {
  const x = solape(a.x0, a.x1, b.x0, b.x1), z = solape(a.z0, a.z1, b.z0, b.z1);
  return x > EPS && z > EPS ? x * z : 0;
}
export const seSuperponen = (a: Ubicado, b: Ubicado) => areaSolape(a, b) > EPS && solape(a.y, a.tope, b.y, b.tope) > EPS;

const DIR: Record<Lado, [number, number]> = { norte: [0, -1], sur: [0, 1], este: [1, 0], oeste: [-1, 0] };
function alinear(centro: number, base: number, propio: number, al: Alineacion): number {
  if (al === 'inicio') return centro - base / 2 + propio / 2;
  if (al === 'fin') return centro + base / 2 - propio / 2;
  return centro;
}

/** Ubica cada módulo a partir de su unión. Una unión a un módulo inexistente o posterior es un error. */
export function ubicar(modulos: ModuloConfigurado[]): Ubicado[] {
  const por = new Map<string, Ubicado>();
  return modulos.map((m) => {
    const d = MODULOS[m.tipo];
    const largo = d.largo.valor, ancho = d.ancho.valor, alto = d.alto.valor;
    const girado = m.giro === 90 || m.giro === 270;
    const sx = girado ? ancho : largo, sz = girado ? largo : ancho;
    let x = 0, z = 0, y = ZOCALO, nivel = 0;
    if (m.union) {
      const p = por.get(m.union.a);
      if (!p) throw new Error(`El módulo ${m.id} se une a ${m.union.a}, que no existe antes que él`);
      const px = p.x1 - p.x0, pz = p.z1 - p.z0;
      if (m.union.relacion === 'arriba') {
        y = p.tope; nivel = p.nivel + 1;
        if (px >= pz) { x = alinear(p.x, px, sx, m.union.alineacion); z = p.z; }
        else { z = alinear(p.z, pz, sz, m.union.alineacion); x = p.x; }
      } else {
        y = p.y; nivel = p.nivel;
        const [dx, dz] = DIR[m.union.lado ?? 'este'];
        if (dx) { x = p.x + dx * (px / 2 + sx / 2); z = alinear(p.z, pz, sz, m.union.alineacion); }
        else { z = p.z + dz * (pz / 2 + sz / 2); x = alinear(p.x, px, sx, m.union.alineacion); }
      }
    }
    if (por.has(m.id)) throw new Error(`Identificador repetido: ${m.id}`);
    const u: Ubicado = {
      id: m.id, tipo: m.tipo, distribucion: m.distribucion, giro: m.giro, union: m.union, largo, ancho, alto,
      x: r6(x), z: r6(z), y: r6(y), tope: r6(y + alto), nivel,
      x0: r6(x - sx / 2), x1: r6(x + sx / 2), z0: r6(z - sz / 2), z1: r6(z + sz / 2),
    };
    por.set(m.id, u);
    return u;
  });
}

const unicos = (v: number[]) => v.slice().sort((a, b) => a - b).filter((x, i, a) => i === 0 || x - a[i - 1]! > EPS);

/** Descompone la unión de `suma` menos `resta` en rectángulos que no se pisan. */
export function descomponer(suma: Rect[], resta: Rect[] = []): Rect[] {
  if (!suma.length) return [];
  const todos = [...suma, ...resta];
  const xs = unicos(todos.flatMap((r) => [r.x0, r.x1])), zs = unicos(todos.flatMap((r) => [r.z0, r.z1]));
  const dentro = (r: Rect, x: number, z: number) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
  const out: Rect[] = [];
  for (let j = 0; j < zs.length - 1; j++) {
    let abierto: Rect | null = null;
    for (let i = 0; i < xs.length - 1; i++) {
      const cx = (xs[i]! + xs[i + 1]!) / 2, cz = (zs[j]! + zs[j + 1]!) / 2;
      const lleno = suma.some((r) => dentro(r, cx, cz)) && !resta.some((r) => dentro(r, cx, cz));
      if (lleno && abierto) abierto.x1 = xs[i + 1]!;
      else if (lleno) abierto = { x0: xs[i]!, x1: xs[i + 1]!, z0: zs[j]!, z1: zs[j + 1]! };
      if ((!lleno || i === xs.length - 2) && abierto) { out.push(abierto); abierto = null; }
    }
  }
  const unidos: Rect[] = [];
  for (const r of out) {
    const arriba = unidos.find((o) => Math.abs(o.x0 - r.x0) < EPS && Math.abs(o.x1 - r.x1) < EPS && Math.abs(o.z1 - r.z0) < EPS);
    if (arriba) arriba.z1 = r.z1; else unidos.push({ ...r });
  }
  return unidos;
}
export const area = (r: Rect[]) => r.reduce((s, q) => s + (q.x1 - q.x0) * (q.z1 - q.z0), 0);

export function caja(r: Rect[]): Rect {
  return { x0: Math.min(...r.map((q) => q.x0)), x1: Math.max(...r.map((q) => q.x1)), z0: Math.min(...r.map((q) => q.z0)), z1: Math.max(...r.map((q) => q.z1)) };
}

/** Punto local (origen en la esquina fondo-izquierda del módulo) a coordenadas generales. */
export function aMundo(m: Ubicado, lx: number, lz: number): [number, number] {
  const x = lx - m.largo / 2, z = lz - m.ancho / 2;
  switch (m.giro) {
    case 90: return [r6(m.x + z), r6(m.z - x)];
    case 180: return [r6(m.x - x), r6(m.z - z)];
    case 270: return [r6(m.x - z), r6(m.z + x)];
    default: return [r6(m.x + x), r6(m.z + z)];
  }
}
export function rectAMundo(m: Ubicado, r: Rect): Rect {
  const [ax, az] = aMundo(m, r.x0, r.z0), [bx, bz] = aMundo(m, r.x1, r.z1);
  return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
}
export function rectALocal(m: Ubicado, r: Rect): Rect {
  const inv = (wx: number, wz: number): [number, number] => {
    const x = wx - m.x, z = wz - m.z;
    const [lx, lz] = m.giro === 90 ? [-z, x] : m.giro === 180 ? [-x, -z] : m.giro === 270 ? [z, -x] : [x, z];
    return [r6(lx + m.largo / 2), r6(lz + m.ancho / 2)];
  };
  const [ax, az] = inv(r.x0, r.z0), [bx, bz] = inv(r.x1, r.z1);
  return { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
}

export const largoMuro = (m: { largo: number; ancho: number }, muro: Muro) => (muro === 'frente' || muro === 'fondo' ? m.largo : m.ancho);
/** Franja de 10 cm por fuera de un tramo de muro, en coordenadas locales. */
export function franja(m: { largo: number; ancho: number }, muro: Muro, desde: number, hasta: number, fondo = 0.1): Rect {
  switch (muro) {
    case 'frente': return { x0: desde, x1: hasta, z0: m.ancho, z1: m.ancho + fondo };
    case 'fondo': return { x0: desde, x1: hasta, z0: -fondo, z1: 0 };
    case 'izq': return { x0: -fondo, x1: 0, z0: desde, z1: hasta };
    case 'der': return { x0: m.largo, x1: m.largo + fondo, z0: desde, z1: hasta };
  }
}
