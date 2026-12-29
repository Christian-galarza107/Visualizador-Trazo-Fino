/** Configuración serializable. Guarda identificadores del catálogo, nunca geometría, precios ni datos personales. */
import { z } from 'zod';
import { DISTRIBUCION_NUEVA, DISTRIBUCIONES, INTERIORES, PROPUESTAS, TERMINACIONES, VERSION_CATALOGO, type GrupoExterior, type GrupoInterior, type ModuloConfigurado } from '../catalogo';
import { evaluar } from '../reglas/evaluar';

/** v2 agrega las terminaciones interiores. Los archivos v1 se siguen abriendo. */
export const ESQUEMA = 'tf-studio.v2', ESQUEMA_1 = 'tf-studio.v1';

const ids = (g: GrupoExterior) => z.enum(TERMINACIONES.find((t) => t.id === g)!.opciones.map((o) => o.id) as [string, ...string[]]);
const idsInt = (g: GrupoInterior) => z.enum(INTERIORES.find((t) => t.id === g)!.opciones.map((o) => o.id) as [string, ...string[]]);
const corto = z.string().regex(/^[a-z0-9-]{1,24}$/);

const Modulo = z.strictObject({
  id: corto,
  tipo: z.enum(['S', 'M']),
  distribucion: z.preprocess((v) => DISTRIBUCION_NUEVA[v as string] ?? v, z.enum(DISTRIBUCIONES.map((d) => d.id) as [string, ...string[]])),
  giro: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
  union: z.strictObject({
    a: corto,
    relacion: z.enum(['lado', 'arriba']),
    lado: z.enum(['norte', 'sur', 'este', 'oeste']).optional(),
    alineacion: z.enum(['inicio', 'centro', 'fin']),
  }).optional(),
});

const Interior = z.strictObject(Object.fromEntries(INTERIORES.map((g) => [g.id, idsInt(g.id)])) as Record<GrupoInterior, ReturnType<typeof idsInt>>);
const comun = {
  catalogo: z.string().max(40),
  aviso: z.string().max(300).optional(),
  modulos: z.array(Modulo).min(1).max(8),
  exterior: z.strictObject({ revestimiento: ids('revestimiento'), frente: ids('frente'), carpinteria: ids('carpinteria') }),
};
const Archivo = z.discriminatedUnion('esquema', [z.strictObject({ esquema: z.literal(ESQUEMA), ...comun, interior: Interior }), z.strictObject({ esquema: z.literal(ESQUEMA_1), ...comun })]);

export interface Configuracion {
  modulos: ModuloConfigurado[];
  exterior: Record<GrupoExterior, string>;
  interior: Record<GrupoInterior, string>;
}

export const INTERIOR_INICIAL = Object.fromEntries(INTERIORES.map((g) => [g.id, g.opciones[0]!.id])) as Record<GrupoInterior, string>;

export const INICIAL: Configuracion = {
  modulos: PROPUESTAS.find((p) => p.id === 'm')!.modulos,
  exterior: { revestimiento: 'chapa-negra', frente: 'frente-cedro', carpinteria: 'aluminio-negro' },
  interior: INTERIOR_INICIAL,
};

export const AVISO = 'Prototipo interno. Terminaciones y combinaciones provisionales. No es una propuesta constructiva ni una cotización.';

export function serializar(c: Configuracion): string {
  return JSON.stringify({ esquema: ESQUEMA, catalogo: VERSION_CATALOGO, aviso: AVISO, ...c }, null, 2);
}

export type Lectura = { ok: true; config: Configuracion; nota?: string } | { ok: false; error: string };

/** Todo lo que viene de afuera (archivo, enlace, navegador) pasa por acá: formato, catálogo y reglas. */
export function leer(texto: string): Lectura {
  if (texto.length > 50_000) return { ok: false, error: 'El archivo es demasiado grande para ser un proyecto de TRAZOFINO Studio.' };
  let crudo: unknown;
  try { crudo = JSON.parse(texto); } catch { return { ok: false, error: 'El archivo no se puede leer. Elegí uno guardado desde TRAZOFINO Studio.' }; }
  const r = Archivo.safeParse(crudo);
  if (!r.success) {
    const otra = typeof crudo === 'object' && crudo !== null && 'esquema' in crudo && crudo.esquema !== ESQUEMA && crudo.esquema !== ESQUEMA_1;
    return { ok: false, error: otra ? 'El proyecto se guardó con otra versión de TRAZOFINO Studio.' : 'El archivo no corresponde a un proyecto de TRAZOFINO Studio o está incompleto.' };
  }
  const config: Configuracion = { modulos: r.data.modulos as ModuloConfigurado[], exterior: r.data.exterior, interior: r.data.esquema === ESQUEMA ? r.data.interior : { ...INTERIOR_INICIAL } };
  const e = evaluar(config.modulos);
  if (e.resultado === 'bloqueada') return { ok: false, error: `Ese proyecto no se puede armar. ${e.hallazgos.find((h) => h.gravedad === 'bloqueo')!.texto}` };
  const vieja = r.data.esquema === ESQUEMA_1;
  return { ok: true, config, ...(vieja ? { nota: 'Es un proyecto de una versión anterior: ahora se muestra con las plantas nuevas y las terminaciones interiores iniciales.' } : {}) };
}

export function aEnlace(c: Configuracion): string {
  const { aviso: _a, ...resto } = JSON.parse(serializar(c));
  return btoa(JSON.stringify(resto)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
export function deEnlace(codigo: string): Lectura {
  try { return leer(atob(codigo.replaceAll('-', '+').replaceAll('_', '/'))); } catch { return { ok: false, error: 'El enlace está incompleto.' }; }
}
