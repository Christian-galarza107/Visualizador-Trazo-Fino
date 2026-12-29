/**
 * Mapas PBR. Los de madera, terreno, chapa y vegetación son archivos propios (herramientas/generar-texturas.py);
 * hormigón, tela y suelo mineral se calculan al iniciar. Se reemplazan por fotografías cuando haya materiales aprobados.
 */
import { ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace, Texture, UnsignedByteType } from 'three';
import { azar } from './azar';
import cespedColor from './mapas/cesped-color.webp';
import cespedRelieve from './mapas/cesped-relieve.webp';
import chapaRelieve from './mapas/chapa-relieve.webp';
import chapaRugosidad from './mapas/chapa-rugosidad.webp';
import gravaColor from './mapas/grava-color.webp';
import gravaRelieve from './mapas/grava-relieve.webp';
import maderaColor from './mapas/madera-color.webp';
import maderaRelieve from './mapas/madera-relieve.webp';
import maderaRugosidad from './mapas/madera-rugosidad.webp';
import cespedColor2 from './mapas/medias/cesped-color.webp';
import cespedRelieve2 from './mapas/medias/cesped-relieve.webp';
import gravaColor2 from './mapas/medias/grava-color.webp';
import gravaRelieve2 from './mapas/medias/grava-relieve.webp';
import maderaColor2 from './mapas/medias/madera-color.webp';
import maderaRelieve2 from './mapas/medias/madera-relieve.webp';
import maderaRugosidad2 from './mapas/medias/madera-rugosidad.webp';
import pastos from './mapas/pastos.webp';
import rama from './mapas/rama.webp';

/** Lámina de madera: 8 tablas de 0,14 m por 3 m. */
export const LAMINA = { tablas: 8, ancho: 0.14, largo: 3 };
/** Valor medio (lineal) de la lámina: el material lo compensa para que el color final sea el de la muestra. */
export const MEDIA_MADERA = 0.72;
let ANISO = 8;

/** Ruido de valor que se repite sin costura cada `px` × `py` celdas. */
export function ruido(semilla: number, px: number, py: number): (x: number, y: number) => number {
  const r = azar(semilla), t = new Float32Array(px * py).map(() => r());
  const s = (v: number) => v * v * (3 - 2 * v);
  return (x, y) => {
    const X = x * px, Y = y * py, i = Math.floor(X), j = Math.floor(Y), fx = s(X - i), fy = s(Y - j);
    const g = (a: number, b: number) => t[(((b % py) + py) % py) * px + (((a % px) + px) % px)]!;
    return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy;
  };
}
function preparar<T extends Texture>(t: T, srgb: boolean, tam: [number, number] | null): T {
  t.wrapS = t.wrapT = tam ? RepeatWrapping : ClampToEdgeWrapping; if (tam) t.repeat.set(1 / tam[0], 1 / tam[1]);
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = ANISO;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace; t.needsUpdate = true;
  return t;
}
export function calculada(n: number, f: (i: number) => [number, number, number], srgb: boolean, tam: [number, number]): DataTexture {
  const d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const [a, b, c] = f(i); d[i * 4] = a; d[i * 4 + 1] = b; d[i * 4 + 2] = c; d[i * 4 + 3] = 255; }
  return preparar(new DataTexture(d, n, n, RGBAFormat, UnsignedByteType), srgb, tam);
}
/** `media`: valor medio lineal del mapa de color, para que el resultado sea el de la muestra. */
export interface Juego { color?: Texture; relieve?: Texture; rugosidad?: Texture; media?: number }

export function juego(n: number, altura: (u: number, v: number) => number, tono: (h: number) => number, fuerza: number, tam: [number, number]): Juego {
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = altura(x / n, y / n);
  const en = (x: number, y: number) => h[((y + n) % n) * n + ((x + n) % n)]!;
  return {
    relieve: calculada(n, (i) => {
      const x = i % n, y = (i / n) | 0, dx = (en(x - 1, y) - en(x + 1, y)) * fuerza, dy = (en(x, y - 1) - en(x, y + 1)) * fuerza, l = Math.hypot(dx, dy, 1);
      return [(dx / l * 0.5 + 0.5) * 255, (dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255];
    }, false, tam),
    color: calculada(n, (i) => { const v = Math.max(0, Math.min(1, tono(h[i]!))) * 255; return [v, v, v]; }, true, tam),
  };
}

export async function cargar(url: string, factor: number, srgb: boolean, tam: [number, number] | null): Promise<Texture> {
  const b = await (await fetch(url)).blob(), op: ImageBitmapOptions = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  let img = await createImageBitmap(b, op);
  if (factor !== 1) { const [w, h] = [img.width * factor, img.height * factor]; img.close(); img = await createImageBitmap(b, { ...op, resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }); }
  const t = new Texture(img); t.flipY = false;
  return preparar(t, srgb, tam);
}

export async function cargarTexturas(factor: number, aniso: number) {
  ANISO = aniso; const m = factor === 0.5; // la calidad Esencial baja archivos a la mitad
  const L: [number, number] = [LAMINA.tablas * LAMINA.ancho, LAMINA.largo], C: [number, number] = [2.6, 2.6], G: [number, number] = [1.5, 1.5], P: [number, number] = [1.6, 1.6];
  const [mc, mr, mg, cc, cr, gc, gr, pr, pg, ra, pa] = await Promise.all([
    cargar(m ? maderaColor2 : maderaColor, m ? 1 : factor, true, L), cargar(m ? maderaRelieve2 : maderaRelieve, m ? 1 : factor, false, L), cargar(m ? maderaRugosidad2 : maderaRugosidad, m ? 1 : factor, false, L),
    cargar(m ? cespedColor2 : cespedColor, m ? 1 : factor, true, C), cargar(m ? cespedRelieve2 : cespedRelieve, m ? 1 : factor, false, C), cargar(m ? gravaColor2 : gravaColor, m ? 1 : factor, true, G), cargar(m ? gravaRelieve2 : gravaRelieve, m ? 1 : factor, false, G),
    cargar(chapaRelieve, factor, false, P), cargar(chapaRugosidad, factor, false, P), cargar(rama, 1, true, null), cargar(pastos, 1, true, null),
  ]);
  const c1 = ruido(6, 60, 60), c2 = ruido(7, 140, 140), c4 = ruido(9, 17, 17), t1 = ruido(10, 170, 170), t2 = ruido(11, 40, 40);
  return {
    madera: { color: mc, relieve: mr, rugosidad: mg, media: MEDIA_MADERA } as Juego, cesped: { color: cc, relieve: cr } as Juego, grava: { color: gc, relieve: gr } as Juego,
    chapa: { relieve: pr, rugosidad: pg } as Juego, rama: { color: ra, relieve: ra } as Juego, pastos: { color: pa, relieve: pa } as Juego,
    suelo: juego(256, (u, v) => 0.5 * c2(u, v) + 0.3 * c1(u, v) + 0.2 * c4(u, v), (h) => 0.92 + 0.08 * h, 1, [3.2, 3.2]),
    hormigon: juego(256, (u, v) => 0.4 * c2(u, v) + 0.6 * c4(u, v), (h) => 0.82 + 0.16 * h, 0.5, [2, 2]),
    tela: juego(256, (u, v) => 0.7 * t1(u, v) + 0.3 * t2(u, v), (h) => 0.82 + 0.2 * h, 1.4, [0.5, 0.5]),
  };
}
export type Texturas = Awaited<ReturnType<typeof cargarTexturas>>;
export const cadaTextura = (t: Texturas): Texture[] => [...new Set((Object.values(t) as Juego[]).flatMap((j) => [j.color, j.relieve, j.rugosidad]).filter((x): x is Texture => !!x))];
export function liberarTexturas(t: Texturas) { for (const x of cadaTextura(t)) { (x.image as { close?: () => void })?.close?.(); x.dispose(); } }
