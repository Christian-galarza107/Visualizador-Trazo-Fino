/**
 * Circulación interior: por dónde puede caminar una persona dentro de un módulo. Funciones puras, en el marco local.
 * Los módulos no se comunican mientras su unión no esté validada: el recorrido nunca sale del que se está visitando.
 */
import { distribucion, type Zona } from '../catalogo';
import type { ModuloResuelto } from './composicion';
import { murosMacizos } from './plano';

/** Medio ancho de una persona. */
export const RADIO = 0.22;
export const ALTURAS = [1.5, 1.6, 1.7] as const;
export type Lugar = [x: number, z: number];

/** Todo lo que no se puede atravesar: muros con sus aberturas cerradas, tabiques, hojas de puerta y muebles. */
export function obstaculos(m: ModuloResuelto, conMobiliario = true): Zona[] {
  const d = distribucion(m.distribucion), g = 0.02;
  const hojas = d.puertas.flatMap(({ bisagra, hoja }): Zona[] => {
    if (!bisagra || !hoja) return [];
    const [a, b] = bisagra, [c, e] = hoja;
    return [{ x0: Math.min(a, c) - (a === c ? g : 0), x1: Math.max(a, c) + (a === c ? g : 0), z0: Math.min(b, e) - (b === e ? g : 0), z1: Math.max(b, e) + (b === e ? g : 0) }];
  });
  return [
    ...murosMacizos(m, 99).map((q) => q.zona), ...d.tabiques, ...hojas,
    ...d.muebles.filter((q) => !q.apoyado && (q.fijo || conMobiliario)).map(({ x0, x1, z0, z1 }) => ({ x0, x1, z0, z1 })),
  ];
}
const dentro = (m: { largo: number; ancho: number }, [x, z]: Lugar, r: number) => x > r && z > r && x < m.largo - r && z < m.ancho - r;
const choca = ([x, z]: Lugar, q: Zona, r: number) => { const dx = x - Math.min(q.x1, Math.max(q.x0, x)), dz = z - Math.min(q.z1, Math.max(q.z0, z)); return dx * dx + dz * dz < r * r - 1e-9; };
export const libre = (m: { largo: number; ancho: number }, obs: Zona[], p: Lugar, r = RADIO) => dentro(m, p, r) && !obs.some((q) => choca(p, q, r));

/** Avanza en pasos cortos. Contra un obstáculo se desliza a lo largo; nunca lo atraviesa, por rápido que sea el movimiento. */
export function mover(m: { largo: number; ancho: number }, obs: Zona[], desde: Lugar, dx: number, dz: number, r = RADIO): Lugar {
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) return desde;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.04)); let [x, z] = desde;
  for (let i = 0; i < Math.min(n, 400); i++) {
    const a = x + dx / n, b = z + dz / n;
    if (libre(m, obs, [a, b], r)) { x = a; z = b; } else if (libre(m, obs, [a, z], r)) x = a; else if (libre(m, obs, [x, b], r)) z = b; else break;
  }
  return [x, z];
}

/** ¿Se puede ir en línea recta? */
function directo(m: { largo: number; ancho: number }, obs: Zona[], a: Lugar, b: Lugar, r: number): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.04));
  for (let i = 0; i <= n; i++) if (!libre(m, obs, [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], r)) return false;
  return true;
}
const PASO = 0.06;
/** Camino a pie entre dos lugares, por las puertas. `null` si no hay cómo llegar. */
export function camino(m: { largo: number; ancho: number }, obs: Zona[], desde: Lugar, hasta: Lugar, r = RADIO - 0.01): Lugar[] | null {
  if (directo(m, obs, desde, hasta, r)) return [desde, hasta];
  const nx = Math.round(m.largo / PASO) + 1, nz = Math.round(m.ancho / PASO) + 1, id = (i: number, j: number) => j * nx + i, en = (k: number): Lugar => [(k % nx) * PASO, Math.floor(k / nx) * PASO];
  const paso = new Uint8Array(nx * nz); for (let k = 0; k < paso.length; k++) paso[k] = libre(m, obs, en(k), r) ? 1 : 0;
  const cercano = (p: Lugar) => { let mejor = -1, d = 0.25; for (let k = 0; k < paso.length; k++) if (paso[k]) { const [x, z] = en(k), e = Math.hypot(x - p[0], z - p[1]); if (e < d) { d = e; mejor = k; } } return mejor; };
  const a = cercano(desde), b = cercano(hasta); if (a < 0 || b < 0) return null;
  // Dijkstra con cubetas: las distancias son enteras (10 recto, 14 en diagonal).
  const dist = new Int32Array(paso.length).fill(1e9), previo = new Int32Array(paso.length).fill(-1), cubetas: number[][] = [[a]]; dist[a] = 0;
  for (let d = 0; d < cubetas.length; d++) for (const k of cubetas[d] ?? []) {
    if (dist[k] !== d) continue; if (k === b) { cubetas.length = 0; break; }
    const i = k % nx, j = Math.floor(k / nx);
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const p = i + u, q = j + v; if (p < 0 || q < 0 || p >= nx || q >= nz || !paso[id(p, q)]) continue;
      if (u && v && !(paso[id(p, j)] && paso[id(i, q)])) continue;
      const e = d + (u && v ? 14 : 10); if (e < dist[id(p, q)]!) { dist[id(p, q)] = e; previo[id(p, q)] = k; (cubetas[e] ??= []).push(id(p, q)); }
    }
  }
  if (dist[b] === 1e9) return null;
  const puntos: Lugar[] = [hasta]; for (let k = b; k >= 0; k = previo[k]!) puntos.push(en(k)); puntos.push(desde); puntos.reverse();
  // Estira la cuerda: deja solo los quiebres necesarios.
  const r2: Lugar[] = [desde]; let i = 0;
  while (i < puntos.length - 1) { let j = puntos.length - 1; while (j > i + 1 && !directo(m, obs, puntos[i]!, puntos[j]!, r)) j--; r2.push(puntos[j]!); i = j; }
  return r2;
}
/** Ambiente donde está parada la persona. */
export function ambienteEn(m: ModuloResuelto, [x, z]: Lugar): string | null {
  return distribucion(m.distribucion).ambientes.find((a) => a.zonas.some((q) => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1))?.id ?? null;
}
