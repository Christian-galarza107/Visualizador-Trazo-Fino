/** Reglas de compatibilidad. Devuelven siempre un motivo en lenguaje claro. */
import { distribucion, type ModuloConfigurado, type TipoModulo, type Union, MODULOS, type Giro, PROPUESTAS, type Propuesta } from '../catalogo';
import { componer, type Composicion } from './composicion';
import { areaSolape, caja, EPS, seSuperponen, ubicar, type Ubicado } from './geometria';

export const MAX_MODULOS = 4;
export const MAX_NIVELES = 2;

export interface Hallazgo {
  regla: 'estructura' | 'superposicion' | 'niveles' | 'apoyo' | 'voladizo' | 'cantidad' | 'acceso' | 'ventana' | 'union' | 'planta-alta' | 'dimensiones';
  gravedad: 'bloqueo' | 'revision' | 'dato';
  texto: string;
  modulos: string[];
}
/** `base`: un módulo solo. `experimental`: combinación sin validar. `bloqueada`: no se ofrece. */
export type Resultado = 'base' | 'experimental' | 'bloqueada';
export interface Evaluacion { resultado: Resultado; hallazgos: Hallazgo[] }

const m2 = (v: number) => v.toFixed(2).replace('.', ',');

export function evaluar(config: ModuloConfigurado[]): Evaluacion {
  const h: Hallazgo[] = [];
  const bloqueo = (regla: Hallazgo['regla'], texto: string, modulos: string[] = []) => h.push({ regla, gravedad: 'bloqueo', texto, modulos });
  const cerrar = (): Evaluacion => ({
    resultado: h.some((x) => x.gravedad === 'bloqueo') ? 'bloqueada' : config.length > 1 ? 'experimental' : 'base',
    hallazgos: h,
  });

  if (!config.length) { bloqueo('estructura', 'La casa necesita al menos un módulo.'); return cerrar(); }
  if (config.length > MAX_MODULOS) bloqueo('cantidad', `Este prototipo admite hasta ${MAX_MODULOS} módulos.`);
  let u: Ubicado[];
  try {
    for (const m of config) if (distribucion(m.distribucion).modulo !== m.tipo) throw new Error(`La distribución ${m.distribucion} no corresponde al módulo ${m.tipo}`);
    u = ubicar(config);
  } catch (e) { bloqueo('estructura', (e as Error).message); return cerrar(); }

  for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) {
    if (seSuperponen(u[i]!, u[j]!)) bloqueo('superposicion', 'Ese lugar ya está ocupado por otro módulo.', [u[i]!.id, u[j]!.id]);
  }
  if (u.some((m) => m.nivel >= MAX_NIVELES)) bloqueo('niveles', 'La casa puede tener planta baja y un piso más.', u.filter((m) => m.nivel >= MAX_NIVELES).map((m) => m.id));
  for (const m of u.filter((x) => x.nivel > 0)) {
    const apoyos = u.filter((o) => o.id !== m.id && Math.abs(o.tope - m.y) < 0.01 && areaSolape(o, m) > EPS);
    if (!apoyos.length) { bloqueo('apoyo', 'El módulo de arriba quedaría sin apoyo.', [m.id]); continue; }
    const c = caja(apoyos);
    const vuelo = Math.max(c.x0 - m.x0, m.x1 - c.x1, c.z0 - m.z0, m.z1 - c.z1, 0);
    if (vuelo > 0.05) bloqueo('voladizo', `Quedarían ${m2(vuelo)} m en el aire, sin apoyo debajo.`, [m.id]);
  }
  if (h.length) return cerrar();

  const c: Composicion = componer(config);
  const planta = c.modulos.filter((m) => m.nivel === 0);
  if (!planta.some((m) => m.aberturas.some((a) => a.clase === 'puerta'))) bloqueo('acceso', 'La casa se quedaría sin puerta de entrada.');

  const revision = (regla: Hallazgo['regla'], texto: string, modulos: string[] = []) => h.push({ regla, gravedad: 'revision', texto, modulos });
  if (c.modulos.some((m) => m.union?.relacion === 'lado')) revision('union', 'El encuentro entre módulos todavía no tiene detalle constructivo validado: no se muestra un paso interior.');
  if (c.superficie.plantaAlta > 0) {
    revision('planta-alta', 'La planta alta necesita verificación estructural.');
    if (!c.escalera) revision('planta-alta', 'Falta resolver la escalera: esta combinación no deja lugar para una exterior.');
  }
  for (const m of c.modulos) for (const a of m.sinVentana) {
    const nombre = distribucion(m.distribucion).ambientes.find((x) => x.id === a)?.nombre ?? a;
    revision('ventana', `${nombre}: queda sin ventana y hay que ubicarle una nueva.`, [m.id]);
  }
  h.push({ regla: 'dimensiones', gravedad: 'dato', texto: `Medidas y distribución leídas de los planos entregados. La altura del módulo S y el cielorraso son provisionales.`, modulos: [] });
  return cerrar();
}

export interface Lugar { id: string; nombre: string; union: Omit<Union, 'a'>; giro: Giro }
export const LUGARES: Lugar[] = [
  { id: 'derecha', nombre: 'A la derecha', union: { relacion: 'lado', lado: 'este', alineacion: 'inicio' }, giro: 0 },
  { id: 'izquierda', nombre: 'A la izquierda', union: { relacion: 'lado', lado: 'oeste', alineacion: 'inicio' }, giro: 0 },
  { id: 'ala', nombre: 'Hacia adelante, en L', union: { relacion: 'lado', lado: 'sur', alineacion: 'inicio' }, giro: 90 },
  { id: 'arriba', nombre: 'Arriba', union: { relacion: 'arriba', alineacion: 'inicio' }, giro: 0 },
];

export interface OpcionSumar { lugar: Lugar; tipo: TipoModulo; modulos: ModuloConfigurado[]; evaluacion: Evaluacion }

/** Evalúa cada lugar posible alrededor del primer módulo que lo admita; si ninguno lo admite, explica por qué. */
export function opcionesParaSumar(config: ModuloConfigurado[], tipo: TipoModulo): OpcionSumar[] {
  const id = 'abcdefgh'.split('').find((x) => !config.some((m) => m.id === x))!;
  return LUGARES.map((lugar) => {
    const intentos = config.map((base) => {
      const modulos = [...config, { id, tipo, distribucion: MODULOS[tipo].distribucion, giro: lugar.giro, union: { ...lugar.union, a: base.id } }];
      return { lugar, tipo, modulos, evaluacion: evaluar(modulos) };
    });
    return intentos.find((o) => o.evaluacion.resultado !== 'bloqueada') ?? intentos[0]!;
  });
}

/** Quita un módulo y todos los que dependían de él. */
export function quitar(config: ModuloConfigurado[], id: string): ModuloConfigurado[] {
  const fuera = new Set([id]);
  for (const m of config) if (m.union && fuera.has(m.union.a)) fuera.add(m.id);
  return config.filter((m) => !fuera.has(m.id));
}

const firma = (l: ModuloConfigurado[]) => JSON.stringify(ubicar(l).map((m) => [m.tipo, m.distribucion, m.giro, m.x, m.y, m.z]));
export function propuestaActual(config: ModuloConfigurado[]): Propuesta | undefined {
  const f = firma(config);
  return PROPUESTAS.find((p) => firma(p.modulos) === f);
}
