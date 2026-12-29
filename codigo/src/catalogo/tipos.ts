/** Contrato del catálogo. No conoce la interfaz ni three.js. */

/** `documentado`: leído de un plano entregado por TRAZOFINO, sin firma de aprobación para construir. */
export type Estado = 'aprobado' | 'documentado' | 'provisional';

/** Todo dato comercial o técnico declara de dónde sale y si está aprobado. */
export interface Dato<T> {
  valor: T;
  estado: Estado;
  fuente: string;
}

export type TipoModulo = 'S' | 'M';
/** Muros en el marco local del módulo: el frente mira a +z, "der" es el extremo +x. */
export type Muro = 'frente' | 'fondo' | 'izq' | 'der';
export type ClaseAbertura = 'ventana' | 'puerta' | 'corrediza' | 'paso';

export interface Abertura {
  id: string;
  muro: Muro;
  /** Posición a lo largo del muro, en metros. */
  desde: number;
  hasta: number;
  antepecho: number;
  dintel: number;
  clase: ClaseAbertura;
  /** Ambiente al que da luz. */
  ambiente?: string;
}

/** Rectángulo en planta, en metros, desde la esquina fondo-izquierda del módulo. */
export interface Zona { x0: number; x1: number; z0: number; z1: number }
export type Tabique = Zona;

/** Vano interior. `hoja` es la punta de la hoja abierta, tal como la dibuja el plano; sin hoja es un paso libre. */
export interface PuertaInterior extends Zona { id: string; dintel: number; bisagra?: [number, number]; hoja?: [number, number] }

export type TipoMueble =
  | 'cama' | 'placard' | 'bajo-mesada' | 'peninsula' | 'bacha-cocina' | 'cocina' | 'heladera' | 'alacena'
  | 'ducha' | 'vanitory' | 'inodoro' | 'bide' | 'banqueta' | 'sofa' | 'sillon' | 'mesa-ratona' | 'mueble-tv';
/** Hacia dónde mira el frente del mueble: s = +z (acceso), n = -z, e = +x, o = -x. */
export type Rumbo = 'n' | 's' | 'e' | 'o';
/** Una sola descripción para la planta, el 3D y las colisiones. La huella es la del plano. */
export interface Mueble extends Zona {
  id: string;
  tipo: TipoMueble;
  mira: Rumbo;
  /** Equipamiento fijo (cocina, baño, guardado). El resto es mobiliario suelto y se puede ocultar. */
  fijo: boolean;
  /** No ocupa el piso: queda sobre otro mueble o colgado. */
  apoyado?: boolean;
  /** Lados con tapa a la vista, para mesadas en L o en U. */
  dato?: { cajones?: number; barra?: Zona; frente?: [number, number] };
}
/** Paño revestido sobre un muro o tabique: `cara` es hacia dónde mira. */
export interface Revestido { cara: Rumbo; en: number; desde: number; hasta: number; h0: number; h1: number; uso: 'bano' | 'cocina' }
export interface Ambiente {
  id: string; nombre: string;
  /** Dónde va el rótulo. */
  x: number; z: number;
  zonas: Zona[];
  humedo?: boolean;
}
/** Punto de interés del recorrido: dónde se para la persona y hacia dónde mira. */
export interface Punto { id: string; nombre: string; ambiente: string; x: number; z: number; mira: [number, number]; /** Inclinación de la mirada, en radianes. */ cabeceo?: number }
export interface Cota { eje: 'x' | 'z'; en: number; desde: number; hasta: number }

export interface Distribucion {
  id: string;
  modulo: TipoModulo;
  nombre: string;
  ambientes: Ambiente[];
  aberturas: Abertura[];
  tabiques: Tabique[];
  puertas: PuertaInterior[];
  muebles: Mueble[];
  revestidos: Revestido[];
  puntos: Punto[];
  /** Cotas interiores del plano. */
  cotas: Cota[];
  luces: { x: number; z: number; tipo: 'plafon' | 'colgante' }[];
  /** Apoyos por lado largo. */
  pilotes: number;
  /** `escalones`: ancho de la escalinata sobre el lado izquierdo. */
  deck: { x0: number; x1: number; fondo: number; escalones: number };
  /** Dónde conviene abrir un paso si el muro se comparte con otro módulo. */
  pasos: Partial<Record<Muro, number>>;
  /** Plano entregado, disponible para consulta. */
  plano: 'S' | 'M';
  estado: Estado;
  fuente: string;
}

/** Cómo se obtiene la geometría 3D. Cambiar esto no afecta reglas ni interfaz. */
export type Modelo = { clase: 'generado' } | { clase: 'glb'; url: string };

export interface Modulo {
  tipo: TipoModulo;
  nombre: string;
  lema: string;
  largo: Dato<number>;
  ancho: Dato<number>;
  superficie: Dato<number>;
  alto: Dato<number>;
  distribucion: string;
  modelo: Modelo;
}

export type Tecnologia = 'iron_steel' | 'wood';

export type Acabado = 'chapa' | 'tabla' | 'aluminio' | 'liso' | 'ceramico' | 'azulejo' | 'piedra' | 'tela' | 'metal' | 'sin';
export interface Terminacion {
  id: string;
  nombre: string;
  detalle: string;
  color: string;
  acabado: Acabado;
  /** Rugosidad de 0 (espejo) a 1 (mate), cuando no alcanza con la del acabado. */
  rugosidad?: number;
  tecnologia?: Tecnologia;
  estado: Estado;
  fuente: string;
}

export type GrupoExterior = 'revestimiento' | 'frente' | 'carpinteria';
export type GrupoInterior = 'piso' | 'pared' | 'cielorraso' | 'ceramica' | 'bajo' | 'alacena' | 'mesada' | 'sanitario' | 'luz' | 'mobiliario';
export interface GrupoTerminacion<G extends string = GrupoExterior> {
  id: G;
  nombre: string;
  ayuda: string;
  opciones: Terminacion[];
}

export type Lado = 'norte' | 'sur' | 'este' | 'oeste';
export type Alineacion = 'inicio' | 'centro' | 'fin';
export type Giro = 0 | 90 | 180 | 270;

export interface Union {
  /** Módulo sobre el que se apoya o al que se une. */
  a: string;
  relacion: 'lado' | 'arriba';
  lado?: Lado;
  alineacion: Alineacion;
}

export interface ModuloConfigurado {
  id: string;
  tipo: TipoModulo;
  distribucion: string;
  giro: Giro;
  union?: Union;
}

/** Combinación de prueba. Ninguna está aprobada como solución constructiva. */
export interface Propuesta {
  id: string;
  nombre: string;
  descripcion: string;
  modulos: ModuloConfigurado[];
}
