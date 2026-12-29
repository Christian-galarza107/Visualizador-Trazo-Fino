/** Mapas que solo hacen falta puertas adentro. Llegan con la carga diferida del interior; casi todos se calculan. */
import type { Texture } from 'three';
import enchapado from '../mapas/enchapado-color.webp';
import { calculada, cargar, MEDIA_MADERA, ruido, type Juego } from '../texturas';

/** Piezas con junta: `nx` × `ny` por lámina, `junta` como fracción de la lámina. Devuelve color y relieve. */
function piezas(n: number, nx: number, ny: number, junta: number, tam: [number, number], variacion: number, veteado: number, semilla: number): Juego {
  const r1 = ruido(semilla, 9, 9), r2 = ruido(semilla + 1, 38, 38), tono = Array.from({ length: nx * ny }, (_, i) => 1 - variacion * (((i * 7 + semilla) % 5) / 4));
  const borde = (i: number) => { const x = (i % n) / n, y = ((i / n) | 0) / n, u = (x * nx) % 1, v = (y * ny) % 1; return Math.min(Math.min(u, 1 - u) / nx, Math.min(v, 1 - v) / ny); };
  const alto = (i: number) => Math.min(1, Math.max(0, (borde(i) - junta * 0.5) / (junta * 0.7))); let suma = 0;
  const color = calculada(n, (i) => {
    const x = (i % n) / n, y = ((i / n) | 0) / n, p = Math.floor(x * nx) + nx * Math.floor(y * ny), h = alto(i);
    const v = (tono[p]! - veteado * (0.65 * r1(x, y) + 0.35 * r2(x, y))) * (0.66 + 0.34 * h), b = Math.min(255, 255 * v); suma += (b / 255) ** 2.2; return [b, b, b];
  }, true, tam);
  const relieve = calculada(n, (i) => { const x = i % n, y = (i / n) | 0, e = (a: number, b: number) => alto(((b + n) % n) * n + ((a + n) % n)), dx = e(x - 1, y) - e(x + 1, y), dy = e(x, y - 1) - e(x, y + 1), l = Math.hypot(dx, dy, 1); return [(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255]; }, false, tam);
  return { color, relieve, media: suma / (n * n) };
}
function piedra(): Juego {
  const n = 512, a = ruido(41, 3, 3), b = ruido(42, 7, 7), c = ruido(43, 18, 18), g = ruido(44, 170, 170); let suma = 0;
  const color = calculada(n, (i) => { const x = (i % n) / n, y = ((i / n) | 0) / n, w = 0.6 * a(x, y) + 0.27 * b(x, y) + 0.13 * c(x, y), vena = Math.max(0, 1 - Math.abs(w - 0.5) * 34) * (0.35 + 0.65 * b(y, x)), v = 0.93 - 0.17 * vena - 0.07 * a(y, x) + 0.05 * (g(x, y) - 0.5); suma += v ** 2.2; return [v * 255, v * 255, v * 254]; }, true, [1.4, 1.4]);
  return { color, media: suma / (n * n) };
}

export async function texturasInterior(factor: number) {
  const n = factor < 1 ? 256 : 512;
  return {
    enchapado: { color: await cargar(enchapado, factor, true, [0.9, 1.8]), media: MEDIA_MADERA } as Juego,
    ceramico: piezas(n, 2, 2, 0.0035, [1.2, 1.2], 0.035, 0.09, 3),
    azulejo: piezas(n, 4, 2, 0.007, [0.4, 0.4], 0.05, 0.03, 5),
    piedra: piedra(),
  };
}
export type TexturasInterior = Awaited<ReturnType<typeof texturasInterior>>;
export const cadaTexturaInterior = (t: TexturasInterior): Texture[] => Object.values(t).flatMap((j) => [j.color, j.relieve]).filter((x): x is Texture => !!x);
