export type Calidad = 'esencial' | 'alta' | 'maxima';
export interface Nivel { nombre: string; pixeles: number; sombra: number; muestras: number; textura: number; vegetacion: number; msaa: number; reflejo: number; aniso: number }
/** `muestras`: pasadas de luz que se acumulan con la cámara quieta. `textura`: factor sobre el tamaño original de los mapas. */
export const CALIDADES: Record<Calidad, Nivel> = {
  esencial: { nombre: 'Esencial', pixeles: 1.25, sombra: 1024, muestras: 16, textura: 0.5, vegetacion: 0.4, msaa: 0, reflejo: 128, aniso: 2 },
  alta: { nombre: 'Alta', pixeles: 1.75, sombra: 2048, muestras: 48, textura: 1, vegetacion: 0.75, msaa: 4, reflejo: 256, aniso: 4 },
  maxima: { nombre: 'Máxima', pixeles: 2, sombra: 2048, muestras: 128, textura: 1, vegetacion: 1, msaa: 4, reflejo: 512, aniso: 8 },
};
/** Punto de partida según el equipo; después se corrige con la fluidez medida. */
export function calidadInicial(): Calidad {
  const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 8, tactil = matchMedia('(pointer: coarse)').matches;
  if (mem <= 3 || (navigator.hardwareConcurrency ?? 8) <= 3) return 'esencial';
  return tactil ? 'alta' : 'maxima';
}
