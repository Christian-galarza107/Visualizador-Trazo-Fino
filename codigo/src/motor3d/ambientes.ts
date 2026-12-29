/** Luz de cada momento del día y color de cada entorno. Todo lo que se ajusta "a ojo" está acá. */
import { Vector3 } from 'three';

export type Momento = 'dia' | 'atardecer' | 'noche';
export type Entorno = 'jardin' | 'estudio';
export const MOMENTOS: { id: Momento; nombre: string }[] = [{ id: 'dia', nombre: 'Día' }, { id: 'atardecer', nombre: 'Atardecer' }, { id: 'noche', nombre: 'Noche' }];
export const ENTORNOS: { id: Entorno; nombre: string }[] = [{ id: 'jardin', nombre: 'Jardín' }, { id: 'estudio', nombre: 'Estudio' }];

export interface Luz {
  sol: Vector3; color: string; fuerza: number; disco: number;
  /** Luz ambiente en tiempo real, y su reparto cuando se acumula (cielo con sombra propia). */
  ambiente: number; cielo: number; cieloColor: string;
  reflejo: number;
  /** 0 apagado, 1 encendido: luz interior y artefactos exteriores. */
  interior: number;
  exposicion: number;
}
export const LUZ: Record<Momento, Luz> = {
  dia: { sol: new Vector3(-0.8, 0.66, 0.5).normalize(), color: '#fff4e8', fuerza: 4.5, disco: 0.03, ambiente: 0.72, cielo: 1.25, cieloColor: '#f1f3f3', reflejo: 1.7, interior: 0, exposicion: 1.14 },
  atardecer: { sol: new Vector3(-0.86, 0.3, 0.5).normalize(), color: '#ffb67c', fuerza: 4.4, disco: 0.035, ambiente: 0.4, cielo: 0.62, cieloColor: '#c3c9e4', reflejo: 1.5, interior: 0.75, exposicion: 1.12 },
  noche: { sol: new Vector3(-0.55, 0.7, 0.6).normalize(), color: '#a9bfe6', fuerza: 0.95, disco: 0.1, ambiente: 1.75, cielo: 0.46, cieloColor: '#93a8d0', reflejo: 1, interior: 1, exposicion: 1.05 },
};
export const CIELOS: Record<Entorno, Record<Momento, { horizonte: string; cenit: string; halo: string; suelo: string }>> = {
  jardin: {
    dia: { horizonte: '#ebe9e2', cenit: '#9fbccf', halo: '#fff3df', suelo: '#ffffff' },
    atardecer: { horizonte: '#ecc9a5', cenit: '#8d95ab', halo: '#ffc88f', suelo: '#ffffff' },
    noche: { horizonte: '#4b586c', cenit: '#1c2536', halo: '#5b6a82', suelo: '#ffffff' },
  },
  estudio: {
    dia: { horizonte: '#efe9df', cenit: '#f4f1ea', halo: '#fbf7ef', suelo: '#dcdcdb' },
    atardecer: { horizonte: '#e8d3bc', cenit: '#d8cfc8', halo: '#f6dcbd', suelo: '#f1ebdf' },
    noche: { horizonte: '#363b46', cenit: '#23272f', halo: '#3f4653', suelo: '#f1ebdf' },
  },
};
