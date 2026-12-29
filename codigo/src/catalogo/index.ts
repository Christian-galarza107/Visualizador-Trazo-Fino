import { DISTRIBUCIONES, MODULOS, OBRA, TERMINACIONES } from './datos';
import { INTERIORES } from './interior';
import type { Dato, Distribucion, GrupoInterior, GrupoTerminacion, Terminacion } from './tipos';

export * from './tipos';
export * from './datos';
export { INTERIORES } from './interior';

export function distribucion(id: string): Distribucion {
  const d = DISTRIBUCIONES.find((x) => x.id === id);
  if (!d) throw new Error(`Distribución desconocida: ${id}`);
  return d;
}

export function terminacion(grupo: GrupoTerminacion['id'], id: string): Terminacion {
  const t = TERMINACIONES.find((g) => g.id === grupo)?.opciones.find((o) => o.id === id);
  if (!t) throw new Error(`Terminación desconocida: ${grupo}/${id}`);
  return t;
}

export function terminacionInterior(grupo: GrupoInterior, id: string): Terminacion {
  const t = INTERIORES.find((g) => g.id === grupo)?.opciones.find((o) => o.id === id);
  if (!t) throw new Error(`Terminación interior desconocida: ${grupo}/${id}`);
  return t;
}
/** Identificadores que cambiaron: los proyectos guardados con versiones anteriores siguen abriendo. */
export const DISTRIBUCION_NUEVA: Record<string, string> = { 's-libre': 's-01' };

/** Lista de datos sin aprobar: alimenta los avisos y bloquea una futura versión pública. */
export function pendientes(): { que: string; fuente: string }[] {
  const r: { que: string; fuente: string }[] = [];
  for (const m of Object.values(MODULOS)) {
    for (const k of ['largo', 'ancho', 'superficie', 'alto'] as const) {
      if (m[k].estado === 'provisional') r.push({ que: `${m.nombre}: ${k}`, fuente: m[k].fuente });
    }
    if (m.modelo.clase === 'generado') r.push({ que: `${m.nombre}: modelo 3D`, fuente: 'Geometría de prueba generada por código' });
  }
  for (const d of DISTRIBUCIONES) if (d.estado === 'provisional') r.push({ que: `Distribución "${d.nombre}" (${d.modulo})`, fuente: d.fuente });
  for (const [k, d] of Object.entries(OBRA as Record<string, Dato<number>>)) if (d.estado === 'provisional') r.push({ que: `Nivel o espesor: ${k}`, fuente: d.fuente });
  for (const g of [...TERMINACIONES, ...INTERIORES]) for (const o of g.opciones) if (o.estado === 'provisional') r.push({ que: `${g.nombre}: ${o.nombre} (${o.detalle})`, fuente: o.fuente });
  return r;
}
