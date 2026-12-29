import type { Dato, Distribucion, GrupoTerminacion, Modulo, Propuesta, Terminacion, TipoModulo, Zona } from './tipos';

export const VERSION_CATALOGO = '2026-12-29.1';

const APROBADA = 'Memoria empresarial de TRAZOFINO (F-MOD-S / F-MOD-M)';
const PLANO_S = 'MODULO S.pdf', PLANO_M = 'MODULO 1-Model.pdf';
const HOME = 'Home Studio 3D, catálogo de muestra a validar';
const PROTOTIPO = 'Propuesta del prototipo, sin plano de respaldo';

/**
 * El arquitecto todavía no definió cómo se comunican dos módulos. Mientras sea `false`, cada uno conserva su muro y
 * no se dibuja ningún paso interior. Al validarla, `componer` abre los pasos en ambos muros.
 */
export const UNION_VALIDADA: boolean = false;

export const MODULOS: Record<TipoModulo, Modulo> = {
  S: {
    tipo: 'S',
    nombre: 'Módulo S',
    lema: 'Compacto, luminoso, completo.',
    largo: { valor: 6, estado: 'aprobado', fuente: APROBADA },
    ancho: { valor: 4, estado: 'aprobado', fuente: APROBADA },
    superficie: { valor: 24, estado: 'aprobado', fuente: APROBADA },
    alto: { valor: 3.2, estado: 'provisional', fuente: `El plano S no trae alturas: se usa la del corte de ${PLANO_M}` },
    distribucion: 's-01',
    modelo: { clase: 'generado' },
  },
  M: {
    tipo: 'M',
    nombre: 'Módulo M',
    lema: 'El doble de espacio para vivirlo.',
    largo: { valor: 12, estado: 'aprobado', fuente: APROBADA },
    ancho: { valor: 4, estado: 'aprobado', fuente: APROBADA },
    superficie: { valor: 48, estado: 'aprobado', fuente: APROBADA },
    alto: { valor: 3.2, estado: 'documentado', fuente: `Corte A-A de ${PLANO_M}: de +0,45 a +3,65` },
    distribucion: 'm-01',
    modelo: { clase: 'generado' },
  },
};

/**
 * Niveles y espesores que comparten todos los dibujos. Alturas en metros desde el terreno, según el corte A-A del módulo M.
 * Lo que el plano no define está marcado como provisional: se cambia acá y se actualizan la planta, el 3D y el recorrido.
 */
export const OBRA = {
  /** Base del módulo sobre el terreno (+0,45). */
  zocalo: { valor: 0.45, estado: 'documentado', fuente: PLANO_M },
  /** Piso terminado sobre la base (+0,65). */
  piso: { valor: 0.2, estado: 'documentado', fuente: PLANO_M },
  /** Nivel del deck (+0,55). */
  deck: { valor: 0.55, estado: 'documentado', fuente: PLANO_M },
  /** Muros en planta. El corte acota 0,19 y el detalle 0,20 con las capas exteriores. */
  muro: { valor: 0.12, estado: 'documentado', fuente: `Plantas de ${PLANO_S} y ${PLANO_M}` },
  /** Del piso al cielorraso. */
  interior: { valor: 2.6, estado: 'provisional', fuente: 'Sin cota en los planos; entra bajo la cubierta del corte A-A' },
  /** Mesadas. */
  mesada: { valor: 0.9, estado: 'documentado', fuente: `Vistas de amoblamiento de ${PLANO_M}` },
} as const satisfies Record<string, Dato<number>>;

const z = (x0: number, x1: number, z0: number, z1: number): Zona => ({ x0, x1, z0, z1 });

export const DISTRIBUCIONES: Distribucion[] = [
  {
    id: 's-01',
    modulo: 'S',
    nombre: 'Monoambiente con cocina en L',
    ambientes: [
      { id: 'bano', nombre: 'Baño', x: 1.42, z: 1.12, zonas: [z(0.12, 2.12, 0.12, 1.92)], humedo: true },
      { id: 'cocina', nombre: 'Cocina', x: 1.5, z: 3.05, zonas: [z(0.12, 2.12, 2.04, 3.88), z(2.12, 2.24, 2.64, 3.88)] },
      { id: 'estar', nombre: 'Dormitorio y estar', x: 4.2, z: 2.5, zonas: [z(2.24, 5.88, 0.12, 3.88)] },
    ],
    aberturas: [
      { id: 'f1', muro: 'frente', desde: 2.36, hasta: 3.26, antepecho: 0, dintel: 2, clase: 'puerta' },
      { id: 'f2', muro: 'frente', desde: 3.88, hasta: 5.88, antepecho: 0, dintel: 2, clase: 'corrediza', ambiente: 'estar' },
      { id: 'd1', muro: 'der', desde: 0.12, hasta: 0.72, antepecho: 0.5, dintel: 2, clase: 'ventana', ambiente: 'estar' },
      { id: 'd2', muro: 'der', desde: 3.28, hasta: 3.88, antepecho: 0.5, dintel: 2, clase: 'ventana', ambiente: 'estar' },
    ],
    tabiques: [z(2.12, 2.24, 0.12, 0.81), z(2.12, 2.24, 1.51, 2.64), z(0.12, 2.12, 1.92, 2.04), z(0.87, 0.92, 1.52, 1.92)],
    puertas: [{ id: 'bano', ...z(2.12, 2.24, 0.81, 1.51), dintel: 2.1, bisagra: [2.12, 0.83], hoja: [1.44, 0.83] }],
    muebles: [
      { id: 'cama', tipo: 'cama', ...z(3.64, 5.04, 0.12, 2.02), mira: 's', fijo: false },
      { id: 'mesada-1', tipo: 'bajo-mesada', ...z(0.12, 2.12, 2.04, 2.64), mira: 's', fijo: true, dato: { frente: [0.72, 2.12] } },
      { id: 'mesada-2', tipo: 'bajo-mesada', ...z(0.12, 0.72, 2.64, 3.88), mira: 'e', fijo: true },
      { id: 'cocina', tipo: 'cocina', ...z(0.85, 1.37, 2.09, 2.61), mira: 's', fijo: true, apoyado: true },
      { id: 'bacha', tipo: 'bacha-cocina', ...z(0.31, 0.65, 2.85, 3.55), mira: 'e', fijo: true, apoyado: true },
      { id: 'alacena-1', tipo: 'alacena', ...z(0.12, 2.12, 2.04, 2.39), mira: 's', fijo: true, apoyado: true },
      { id: 'ducha', tipo: 'ducha', ...z(0.12, 0.92, 0.12, 1.92), mira: 'e', fijo: true, dato: { frente: [0.12, 1.52] } },
      { id: 'vanitory', tipo: 'vanitory', ...z(0.92, 2.12, 1.52, 1.92), mira: 'n', fijo: true },
      { id: 'bide', tipo: 'bide', ...z(1.05, 1.41, 0.12, 0.65), mira: 's', fijo: true },
      { id: 'inodoro', tipo: 'inodoro', ...z(1.61, 2.02, 0.12, 0.78), mira: 's', fijo: true },
    ],
    revestidos: [
      { cara: 'e', en: 0.12, desde: 0.12, hasta: 1.92, h0: 0, h1: 2.1, uso: 'bano' }, { cara: 's', en: 0.12, desde: 0.12, hasta: 2.12, h0: 0, h1: 2.1, uso: 'bano' },
      { cara: 'n', en: 1.92, desde: 0.12, hasta: 0.87, h0: 0, h1: 2.1, uso: 'bano' }, { cara: 'n', en: 1.92, desde: 0.92, hasta: 2.12, h0: 0, h1: 1.1, uso: 'bano' }, { cara: 'o', en: 0.87, desde: 1.52, hasta: 1.92, h0: 0, h1: 2.1, uso: 'bano' },
      { cara: 's', en: 2.04, desde: 0.12, hasta: 2.12, h0: 0.9, h1: 1.5, uso: 'cocina' }, { cara: 'e', en: 0.12, desde: 2.04, hasta: 3.88, h0: 0.9, h1: 1.5, uso: 'cocina' },
    ],
    puntos: [
      { id: 'entrada', nombre: 'Entrada', ambiente: 'estar', x: 2.95, z: 3.35, mira: [4.4, 0.6] },
      { id: 'cocina', nombre: 'Cocina', ambiente: 'cocina', x: 2.15, z: 3.4, mira: [0.6, 2.5] },
      { id: 'dormitorio', nombre: 'Dormitorio', ambiente: 'estar', x: 2.8, z: 2.75, mira: [4.8, 0.7] },
      { id: 'estar', nombre: 'Estar', ambiente: 'estar', x: 2.75, z: 1.2, mira: [4.7, 3.9] },
      { id: 'bano', nombre: 'Baño', ambiente: 'bano', x: 1.17, z: 0.93, mira: [1.72, 1.8], cabeceo: -0.3 },
    ],
    cotas: [{ eje: 'x', en: 3.65, desde: 0.12, hasta: 2.24 }, { eje: 'x', en: 3.3, desde: 2.24, hasta: 5.88 }, { eje: 'z', en: 0.5, desde: 0.12, hasta: 1.92 }, { eje: 'z', en: 0.95, desde: 2.04, hasta: 3.88 }],
    luces: [{ x: 1.5, z: 1.05, tipo: 'plafon' }, { x: 1.45, z: 3.2, tipo: 'plafon' }, { x: 3.2, z: 2.3, tipo: 'plafon' }, { x: 5.2, z: 2.9, tipo: 'plafon' }],
    pilotes: 3,
    deck: { x0: 2.22, x1: 6, fondo: 1.5, escalones: 0.5 },
    pasos: { izq: 3, der: 2, fondo: 2.8, frente: 3.55 },
    plano: 'S',
    estado: 'documentado',
    fuente: `${PLANO_S}. Deck ilustrativo de TRAZOFINO_S_v2.pdf; alturas de ${PLANO_M}`,
  },
  {
    id: 'm-01',
    modulo: 'M',
    nombre: 'Un dormitorio',
    ambientes: [
      { id: 'dormitorio', nombre: 'Dormitorio', x: 1.25, z: 2.85, zonas: [z(0.12, 2.62, 0.12, 3.88)] },
      { id: 'bano', nombre: 'Baño', x: 3.62, z: 1.3, zonas: [z(2.74, 4.54, 0.12, 2.12)], humedo: true },
      { id: 'antebano', nombre: 'Guardado', x: 3.5, z: 2.6, zonas: [z(2.74, 4.54, 2.24, 2.96)] },
      { id: 'cocina', nombre: 'Cocina', x: 5.9, z: 1.75, zonas: [z(4.66, 7.26, 0.12, 3.08)] },
      { id: 'pasillo', nombre: 'Circulación', x: 4.6, z: 3.5, zonas: [z(2.74, 7.26, 3.08, 3.88)] },
      { id: 'estar', nombre: 'Estar comedor', x: 9.85, z: 2.95, zonas: [z(7.26, 11.88, 0.12, 3.88)] },
    ],
    aberturas: [
      { id: 'b1', muro: 'fondo', desde: 5.26, hasta: 6.66, antepecho: 1, dintel: 2, clase: 'ventana', ambiente: 'cocina' },
      { id: 'f1', muro: 'frente', desde: 5.46, hasta: 6.46, antepecho: 0.5, dintel: 2, clase: 'ventana', ambiente: 'cocina' },
      { id: 'f2', muro: 'frente', desde: 7.86, hasta: 8.76, antepecho: 0, dintel: 2, clase: 'puerta' },
      { id: 'f3', muro: 'frente', desde: 9.88, hasta: 11.88, antepecho: 0, dintel: 2, clase: 'corrediza', ambiente: 'estar' },
      { id: 'i1', muro: 'izq', desde: 1, hasta: 3, antepecho: 1, dintel: 2, clase: 'ventana', ambiente: 'dormitorio' },
      { id: 'd1', muro: 'der', desde: 0.12, hasta: 0.72, antepecho: 0.5, dintel: 2, clase: 'ventana', ambiente: 'estar' },
      { id: 'd2', muro: 'der', desde: 3.28, hasta: 3.88, antepecho: 0.5, dintel: 2, clase: 'ventana', ambiente: 'estar' },
    ],
    tabiques: [
      z(2.62, 2.74, 0.12, 3.13), z(2.62, 2.74, 3.83, 3.88), z(1.7, 1.82, 3.28, 3.88), z(4.54, 4.66, 0.12, 2.96), z(2.74, 3.14, 0.87, 0.92),
      z(2.74, 3.15, 2.12, 2.24), z(3.85, 4.54, 2.12, 2.24), z(2.74, 3.15, 2.96, 3.08), z(3.85, 5.26, 2.96, 3.08),
    ],
    puertas: [
      { id: 'dormitorio', ...z(2.62, 2.74, 3.13, 3.83), dintel: 2.1, bisagra: [2.62, 3.81], hoja: [1.94, 3.81] },
      { id: 'bano', ...z(3.15, 3.85, 2.12, 2.24), dintel: 2.1, bisagra: [3.83, 2.12], hoja: [3.83, 1.44] },
      { id: 'antebano', ...z(3.15, 3.85, 2.96, 3.08), dintel: 2.1 },
    ],
    muebles: [
      { id: 'cama', tipo: 'cama', ...z(0.67, 2.07, 0.12, 2.02), mira: 's', fijo: false },
      { id: 'placard', tipo: 'placard', ...z(0.12, 1.7, 3.28, 3.88), mira: 'n', fijo: true },
      { id: 'guardado-1', tipo: 'placard', ...z(2.74, 3.14, 2.24, 2.96), mira: 'e', fijo: true },
      { id: 'guardado-2', tipo: 'placard', ...z(3.94, 4.54, 2.24, 2.96), mira: 'o', fijo: true },
      { id: 'ducha', tipo: 'ducha', ...z(2.74, 4.54, 0.12, 0.92), mira: 's', fijo: true, dato: { frente: [3.14, 4.54] } },
      { id: 'vanitory', tipo: 'vanitory', ...z(2.74, 3.14, 0.92, 2.12), mira: 'e', fijo: true },
      { id: 'bide', tipo: 'bide', ...z(4.01, 4.54, 1.05, 1.41), mira: 'o', fijo: true },
      { id: 'inodoro', tipo: 'inodoro', ...z(3.88, 4.54, 1.61, 2.02), mira: 'o', fijo: true },
      { id: 'mesada-1', tipo: 'bajo-mesada', ...z(4.66, 6.66, 0.12, 0.72), mira: 's', fijo: true, dato: { frente: [5.26, 6.66] } },
      { id: 'mesada-2', tipo: 'bajo-mesada', ...z(4.66, 5.26, 0.72, 2.24), mira: 'e', fijo: true, dato: { cajones: 4 } },
      { id: 'peninsula', tipo: 'peninsula', ...z(6.66, 7.26, 0.12, 3.08), mira: 'o', fijo: true, dato: { barra: z(6.96, 7.26, 0.12, 1.58), frente: [0.12, 1.58] } },
      { id: 'cocina', tipo: 'cocina', ...z(4.7, 5.22, 1.48, 2), mira: 'e', fijo: true, apoyado: true },
      { id: 'bacha', tipo: 'bacha-cocina', ...z(5.61, 6.31, 0.27, 0.61), mira: 's', fijo: true, apoyado: true },
      { id: 'heladera', tipo: 'heladera', ...z(4.69, 5.29, 2.31, 2.91), mira: 'e', fijo: true },
      { id: 'alacena-1', tipo: 'alacena', ...z(4.66, 5.01, 0.12, 2.24), mira: 'e', fijo: true, apoyado: true },
      ...[0.615, 1.19, 2.037, 2.612].map((c, i) => ({ id: `banqueta-${i + 1}`, tipo: 'banqueta' as const, ...z(7.13, 7.53, c - 0.172, c + 0.172), mira: 'o' as const, fijo: false })),
      ...[2.037, 2.612].map((c, i) => ({ id: `banqueta-${i + 5}`, tipo: 'banqueta' as const, ...z(6.39, 6.79, c - 0.172, c + 0.172), mira: 'e' as const, fijo: false })),
      { id: 'sofa', tipo: 'sofa', ...z(8.65, 9.45, 0.81, 2.81), mira: 'e', fijo: false },
      { id: 'sillon', tipo: 'sillon', ...z(9.96, 10.82, 0.21, 1.01), mira: 's', fijo: false },
      { id: 'mesa-ratona', tipo: 'mesa-ratona', ...z(10.03, 10.77, 1.47, 2.46), mira: 'o', fijo: false },
      { id: 'tv', tipo: 'mueble-tv', ...z(11.63, 11.88, 1.25, 2.75), mira: 'o', fijo: false },
    ],
    revestidos: [
      { cara: 's', en: 0.12, desde: 2.74, hasta: 4.54, h0: 0, h1: 2.1, uso: 'bano' }, { cara: 'e', en: 2.74, desde: 0.12, hasta: 0.87, h0: 0, h1: 2.1, uso: 'bano' }, { cara: 'o', en: 4.54, desde: 0.12, hasta: 2.12, h0: 0, h1: 2.1, uso: 'bano' },
      { cara: 'n', en: 0.87, desde: 2.74, hasta: 3.14, h0: 0, h1: 2.1, uso: 'bano' }, { cara: 'e', en: 2.74, desde: 0.92, hasta: 2.12, h0: 0, h1: 1.1, uso: 'bano' },
      { cara: 's', en: 0.12, desde: 4.66, hasta: 5.24, h0: 0.9, h1: 1.5, uso: 'cocina' }, { cara: 's', en: 0.12, desde: 5.24, hasta: 6.68, h0: 0.9, h1: 0.985, uso: 'cocina' }, { cara: 's', en: 0.12, desde: 6.68, hasta: 7.26, h0: 0.9, h1: 1.5, uso: 'cocina' },
      { cara: 'e', en: 4.66, desde: 0.12, hasta: 2.24, h0: 0.9, h1: 1.5, uso: 'cocina' },
    ],
    puntos: [
      { id: 'entrada', nombre: 'Entrada', ambiente: 'estar', x: 8.25, z: 3.35, mira: [10.6, 1.2] },
      { id: 'cocina', nombre: 'Cocina', ambiente: 'cocina', x: 5.95, z: 2.85, mira: [5.6, 0.4] },
      { id: 'estar', nombre: 'Living', ambiente: 'estar', x: 7.95, z: 3.05, mira: [11.2, 1.7] },
      { id: 'comedor', nombre: 'Comedor', ambiente: 'estar', x: 9.75, z: 3.3, mira: [6.6, 1.3] },
      { id: 'dormitorio', nombre: 'Dormitorio', ambiente: 'dormitorio', x: 2.25, z: 2.75, mira: [0.8, 0.8] },
      { id: 'bano', nombre: 'Baño', ambiente: 'bano', x: 3.76, z: 1.15, mira: [2.8, 1.6], cabeceo: -0.28 },
    ],
    cotas: [
      { eje: 'x', en: 2.4, desde: 0.12, hasta: 2.62 }, { eje: 'x', en: 1.0, desde: 2.74, hasta: 4.54 }, { eje: 'x', en: 1.2, desde: 4.66, hasta: 7.26 }, { eje: 'x', en: 3.5, desde: 7.26, hasta: 11.88 },
      { eje: 'z', en: 2.35, desde: 0.12, hasta: 3.88 }, { eje: 'z', en: 4.32, desde: 0.12, hasta: 2.12 }, { eje: 'z', en: 5.6, desde: 3.08, hasta: 3.88 },
    ],
    luces: [{ x: 1.36, z: 2.4, tipo: 'plafon' }, { x: 3.5, z: 1.4, tipo: 'plafon' }, { x: 5.95, z: 1.6, tipo: 'plafon' }, { x: 6.96, z: 2.33, tipo: 'colgante' }, { x: 9.4, z: 2, tipo: 'plafon' }, { x: 4.4, z: 3.48, tipo: 'plafon' }],
    pilotes: 5,
    deck: { x0: 7.26, x1: 12, fondo: 2, escalones: 0.5 },
    pasos: { izq: 2.6, der: 2, fondo: 8, frente: 3.4 },
    plano: 'M',
    estado: 'documentado',
    fuente: PLANO_M,
  },
];

const chapa = (id: string, nombre: string, color: string): Terminacion => ({
  id, nombre, detalle: 'Chapa', color, acabado: 'chapa', tecnologia: 'iron_steel', estado: 'provisional', fuente: HOME,
});
const tabla = (id: string, nombre: string, color: string): Terminacion => ({
  id, nombre, detalle: 'Madera', color, acabado: 'tabla', tecnologia: 'wood', estado: 'provisional', fuente: HOME,
});

export const TERMINACIONES: GrupoTerminacion[] = [
  {
    id: 'revestimiento',
    nombre: 'Revestimiento',
    ayuda: 'La piel de la casa. Define su carácter desde lejos.',
    opciones: [
      chapa('chapa-negra', 'Negro', '#232527'),
      chapa('chapa-grafito', 'Grafito', '#5b6063'),
      chapa('chapa-blanca', 'Blanco', '#dedcd4'),
      chapa('chapa-verde', 'Verde', '#3f4b41'),
      tabla('madera-cedro', 'Cedro', '#a5683c'),
      tabla('madera-pino', 'Pino', '#c79c66'),
      tabla('madera-lapacho', 'Lapacho', '#6d432c'),
    ],
  },
  {
    id: 'frente',
    nombre: 'Frente',
    ayuda: 'Podés darle calidez al acceso con madera.',
    opciones: [
      { id: 'frente-igual', nombre: 'Continuo', detalle: 'Como el resto', color: '#d5c9b6', acabado: 'chapa', estado: 'provisional', fuente: PROTOTIPO },
      { ...tabla('frente-cedro', 'Cedro', '#a5683c'), tecnologia: undefined },
      { ...tabla('frente-pino', 'Pino', '#c79c66'), tecnologia: undefined },
      { ...tabla('frente-lapacho', 'Lapacho', '#6d432c'), tecnologia: undefined },
    ],
  },
  {
    id: 'carpinteria',
    nombre: 'Aberturas',
    ayuda: 'El marco de ventanas y puertas.',
    opciones: [
      { id: 'aluminio-negro', nombre: 'Negro', detalle: 'Aluminio', color: '#1b1c1d', acabado: 'aluminio', estado: 'provisional', fuente: HOME },
      { id: 'aluminio-blanco', nombre: 'Blanco', detalle: 'Aluminio', color: '#e9e8e3', acabado: 'aluminio', estado: 'provisional', fuente: HOME },
    ],
  },
];

const M = (id: string, extra: Partial<Propuesta['modulos'][number]> = {}) => ({ id, tipo: 'M' as const, distribucion: 'm-01', giro: 0 as const, ...extra });
const S = (id: string, extra: Partial<Propuesta['modulos'][number]> = {}) => ({ id, tipo: 'S' as const, distribucion: 's-01', giro: 0 as const, ...extra });

export const PROPUESTAS: Propuesta[] = [
  { id: 's', nombre: 'Un módulo S', descripcion: 'La escala esencial.', modulos: [S('a')] },
  { id: 'm', nombre: 'Un módulo M', descripcion: 'Dormitorio, cocina y estar.', modulos: [M('a')] },
  { id: 's-s', nombre: 'Dos S en línea', descripcion: 'Dos unidades completas, una al lado de la otra.', modulos: [S('a'), S('b', { union: { a: 'a', relacion: 'lado', lado: 'este', alineacion: 'inicio' } })] },
  { id: 'm-s', nombre: 'M y S en línea', descripcion: 'Un ambiente más, todo al frente.', modulos: [M('a'), S('b', { union: { a: 'a', relacion: 'lado', lado: 'este', alineacion: 'inicio' } })] },
  { id: 'l', nombre: 'Casa en L', descripcion: 'Un ala que abraza el patio.', modulos: [M('a'), S('b', { giro: 90, union: { a: 'a', relacion: 'lado', lado: 'sur', alineacion: 'inicio' } })] },
  {
    id: 'u', nombre: 'Patio central', descripcion: 'Dos alas, una a cada lado.',
    modulos: [
      M('a'),
      S('b', { giro: 270, union: { a: 'a', relacion: 'lado', lado: 'oeste', alineacion: 'inicio' } }),
      S('c', { giro: 90, union: { a: 'a', relacion: 'lado', lado: 'este', alineacion: 'inicio' } }),
    ],
  },
  { id: 'alto', nombre: 'Dos niveles', descripcion: 'Un S arriba y una terraza.', modulos: [M('a'), S('b', { union: { a: 'a', relacion: 'arriba', alineacion: 'inicio' } })] },
];
