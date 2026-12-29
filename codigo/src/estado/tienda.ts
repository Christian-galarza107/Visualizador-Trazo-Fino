/** Única puerta para cambiar la configuración. Una combinación bloqueada nunca llega al estado. */
import { terminacion, terminacionInterior, type GrupoExterior, type GrupoInterior, type ModuloConfigurado } from '../catalogo';
import { evaluar, type Evaluacion } from '../reglas/evaluar';
import { INICIAL, type Configuracion } from './config';

export type Cambio = { ok: true } | { ok: false; motivo: string };

export class Tienda {
  private actual: Configuracion;
  private antes: Configuracion[] = [];
  private despues: Configuracion[] = [];
  private oyentes = new Set<(c: Configuracion) => void>();

  constructor(inicial: Configuracion = INICIAL) {
    if (evaluar(inicial.modulos).resultado === 'bloqueada') throw new Error('Configuración inicial inválida');
    this.actual = structuredClone(inicial);
  }

  get config(): Configuracion { return this.actual; }
  get evaluacion(): Evaluacion { return evaluar(this.actual.modulos); }
  get puedeDeshacer(): boolean { return this.antes.length > 0; }
  get puedeRehacer(): boolean { return this.despues.length > 0; }

  suscribir(f: (c: Configuracion) => void): () => void { this.oyentes.add(f); return () => this.oyentes.delete(f); }

  private aplicar(c: Configuracion): Cambio {
    const e = evaluar(c.modulos);
    if (e.resultado === 'bloqueada') return { ok: false, motivo: e.hallazgos.find((h) => h.gravedad === 'bloqueo')!.texto };
    if (JSON.stringify(c) === JSON.stringify(this.actual)) return { ok: true };
    this.antes = [...this.antes.slice(-49), this.actual];
    this.despues = [];
    this.actual = structuredClone(c);
    this.avisar();
    return { ok: true };
  }
  private avisar() { for (const f of this.oyentes) f(this.actual); }

  modulos(m: ModuloConfigurado[]): Cambio { return this.aplicar({ ...this.actual, modulos: m }); }
  terminacion(grupo: GrupoExterior, id: string): Cambio {
    try { terminacion(grupo, id); } catch { return { ok: false, motivo: 'Esa terminación no está en el catálogo.' }; }
    return this.aplicar({ ...this.actual, exterior: { ...this.actual.exterior, [grupo]: id } });
  }
  interior(grupo: GrupoInterior, id: string): Cambio {
    try { terminacionInterior(grupo, id); } catch { return { ok: false, motivo: 'Esa terminación no está en el catálogo.' }; }
    return this.aplicar({ ...this.actual, interior: { ...this.actual.interior, [grupo]: id } });
  }
  reemplazar(c: Configuracion): Cambio { return this.aplicar(c); }
  deshacer() { const c = this.antes.pop(); if (c) { this.despues.push(this.actual); this.actual = c; this.avisar(); } }
  rehacer() { const c = this.despues.pop(); if (c) { this.antes.push(this.actual); this.actual = c; this.avisar(); } }
}
