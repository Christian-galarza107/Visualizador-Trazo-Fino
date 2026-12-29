import { useMemo, useState } from 'preact/hooks';
import { distribucion, INTERIORES, MODULOS, PROPUESTAS, TERMINACIONES, terminacion, terminacionInterior, type GrupoInterior, type ModuloConfigurado, type TipoModulo } from '../catalogo';
import type { Configuracion } from '../estado/config';
import { componer, type ModuloResuelto } from '../reglas/composicion';
import { planoDe } from '../reglas/plano';
import { evaluar, opcionesParaSumar, propuestaActual, quitar, type Evaluacion } from '../reglas/evaluar';
import { Icono } from './Iconos';
import { Planta } from './Planta';

export interface PropsCapitulo {
  config: Configuracion;
  evaluacion: Evaluacion;
  elegirModulos: (m: ModuloConfigurado[], dicho: string) => void;
  elegirTerminacion: (g: (typeof TERMINACIONES)[number]['id'], id: string) => void;
  elegirInterior: (g: GrupoInterior, id: string) => void;
  acciones: { guardar: () => void; abrir: () => void; compartir?: () => void; imagen: () => void; imagenGrande: () => void; hayPlanos: boolean; planos: (cual: 'S' | 'M') => void };
  /** Comparación entre dos elecciones de materiales. */
  comparar: { guardada: boolean; mirando: 'a' | 'b'; fijar: () => void; mirar: (c: 'a' | 'b') => void; quitar: () => void };
  /** Lo que se está mirando por dentro. */
  adentro: { modulo: ModuloResuelto; ambiente: string | null; mirar: (id: string | null) => void } | null;
}
const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace('.', ','));

export function Escala({ config, elegirModulos }: PropsCapitulo) {
  const solo = config.modulos.length === 1 ? config.modulos[0]!.tipo : null;
  return (
    <>
      <h2>¿Cuánto espacio necesitás?</h2>
      <p class="bajada">Dos escalas para empezar. Después podés sumar más.</p>
      <div class="escalas" role="group" aria-label="Módulo base">
        {(['S', 'M'] as const).map((t) => {
          const m = MODULOS[t], p = PROPUESTAS.find((x) => x.modulos.length === 1 && x.modulos[0]!.tipo === t)!;
          return (
            <button class="escala" aria-pressed={solo === t} onClick={() => elegirModulos(p.modulos, `${m.nombre}, ${m.superficie.valor} metros cuadrados`)}>
              <Planta modulos={p.modulos} escala={13} />
              <span class="escala-datos"><span class="cifra">{m.superficie.valor}<small> m²</small></span><span><b>{m.nombre}</b><br />{m.largo.valor} × {m.ancho.valor} m</span></span>
              <span class="tenue">{m.lema}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}

const NOMBRE_LUGAR: Record<string, string> = { este: 'a la derecha', oeste: 'a la izquierda', sur: 'adelante', norte: 'atrás' };

export function Composicion({ config, elegirModulos }: PropsCapitulo) {
  const actual = propuestaActual(config.modulos);
  const [tipo, setTipo] = useState<TipoModulo>('S');
  const opciones = useMemo(() => opcionesParaSumar(config.modulos, tipo), [config.modulos, tipo]);
  return (
    <>
      <h2>Hacela crecer</h2>
      <p class="bajada">Combinaciones para explorar. Son <b>propuestas experimentales</b>: ninguna está validada para construir.</p>
      <div class="propuestas" role="group" aria-label="Combinaciones de prueba">
        {PROPUESTAS.filter((p) => p.modulos.length > 1).map((p) => (
          <button class="propuesta" aria-pressed={actual?.id === p.id} onClick={() => elegirModulos(p.modulos, `${p.nombre}, propuesta experimental`)}>
            <span class="lamina"><Planta modulos={p.modulos} escala={5.4} /></span>
            <b>{p.nombre}</b><span class="tenue">{n(componer(p.modulos).superficie.cubierta)} m²</span>
          </button>
        ))}
      </div>

      <h3>Armala a tu manera</h3>
      <ul class="modulos">
        {config.modulos.map((m, i) => (
          <li>
            <span><b>{MODULOS[m.tipo].nombre}</b> <span class="tenue">{!m.union ? 'base' : m.union.relacion === 'arriba' ? 'arriba' : NOMBRE_LUGAR[m.union.lado!]}</span></span>
            {i > 0 && <Quitar config={config.modulos} id={m.id} nombre={MODULOS[m.tipo].nombre} hacer={elegirModulos} />}
          </li>
        ))}
      </ul>
      <div class="sumar">
        <div class="sumar-cabeza"><span>Sumar un módulo</span>
          <span class="alternar" role="group" aria-label="Tamaño del módulo a sumar">{(['S', 'M'] as const).map((t) => <button aria-pressed={tipo === t} onClick={() => setTipo(t)}>{t}<span class="solo-lector">, {MODULOS[t].superficie.valor} metros cuadrados</span></button>)}</span>
        </div>
        {opciones.map((o) => {
          const no = o.evaluacion.resultado === 'bloqueada', motivo = o.evaluacion.hallazgos.find((h) => h.gravedad === 'bloqueo')?.texto;
          return (
            <button class="lugar" aria-disabled={no} onClick={() => !no && elegirModulos(o.modulos, `${MODULOS[tipo].nombre} sumado ${o.lugar.nombre.toLowerCase()}`)}>
              <span>{o.lugar.nombre}{no && <small>{motivo}</small>}</span>{!no && <Icono de="mas" />}
            </button>
          );
        })}
      </div>
    </>
  );
}
function Quitar({ config, id, nombre, hacer }: { config: ModuloConfigurado[]; id: string; nombre: string; hacer: PropsCapitulo['elegirModulos'] }) {
  const resto = quitar(config, id), no = evaluar(resto).resultado === 'bloqueada';
  return <button class="texto" disabled={no} onClick={() => hacer(resto, `${nombre} quitado`)}>Quitar</button>;
}

export function Exterior({ config, elegirTerminacion, comparar }: PropsCapitulo) {
  return (
    <>
      <h2>Dale carácter</h2>
      {TERMINACIONES.map((g) => {
        const e = terminacion(g.id, config.exterior[g.id]);
        return (
          <section class="grupo">
            <h3 id={`g-${g.id}`}>{g.nombre}<span class="tenue">{e.detalle === 'Como el resto' ? e.nombre : `${e.detalle} · ${e.nombre}`}</span></h3>
            <p class="tenue">{g.ayuda}</p>
            <div class="muestras" role="group" aria-labelledby={`g-${g.id}`}>
              {g.opciones.map((o) => (
                <button class="muestra" aria-pressed={e.id === o.id} aria-label={`${o.detalle}, ${o.nombre}`} onClick={() => elegirTerminacion(g.id, o.id)}>
                  <i class={o.id === 'frente-igual' ? 'continuo' : o.acabado} style={{ '--c': o.id === 'frente-igual' ? terminacion('revestimiento', config.exterior.revestimiento).color : o.color }} />
                  <span>{o.nombre}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      <Comparar {...comparar} />
      <p class="nota">Colores y materiales de muestra. La disponibilidad está por confirmar.</p>
    </>
  );
}

/** Guarda una elección como A y permite alternarla con la actual, sin tocar el proyecto. */
function Comparar({ guardada, mirando, fijar, mirar, quitar }: PropsCapitulo['comparar']) {
  if (!guardada) return <div class="comparar"><span>Comparar materiales</span><button class="texto" onClick={fijar}>Guardar esta como A</button></div>;
  return (
    <div class="comparar">
      <span class="alternar" role="group" aria-label="Comparar materiales"><button aria-pressed={mirando === 'a'} onClick={() => mirar('a')}>A guardada</button><button aria-pressed={mirando === 'b'} onClick={() => mirar('b')}>B actual</button></span>
      <button class="texto" onClick={quitar}>Terminar</button>
    </div>
  );
}

export function Interior({ config, elegirInterior, comparar, adentro }: PropsCapitulo) {
  const [abierto, setAbierto] = useState<GrupoInterior | null>('piso');
  return (
    <>
      <h2>Vestila por dentro</h2>
      {adentro && (
        <div class="fichas" role="group" aria-label="Ambiente">
          <button aria-pressed={!adentro.ambiente} onClick={() => adentro.mirar(null)}>Todo</button>
          {distribucion(adentro.modulo.distribucion).ambientes.map((a) => <button aria-pressed={adentro.ambiente === a.id} onClick={() => adentro.mirar(a.id)}>{a.nombre}</button>)}
        </div>
      )}
      <div class="acordeon">
        {INTERIORES.map((g) => {
          const e = terminacionInterior(g.id, config.interior[g.id]), si = abierto === g.id;
          return (
            <section>
              <h3><button aria-expanded={si} aria-controls={`i-${g.id}`} onClick={() => setAbierto(si ? null : g.id)}><i class={e.acabado} style={{ '--c': e.color }} /><span>{g.nombre}</span><span class="tenue">{e.nombre}</span></button></h3>
              {si && (
                <div id={`i-${g.id}`}>
                  <p class="tenue">{g.ayuda}</p>
                  <div class="muestras" role="group" aria-label={g.nombre}>
                    {g.opciones.map((o) => (
                      <button class="muestra" aria-pressed={e.id === o.id} aria-label={`${g.nombre}: ${o.detalle}, ${o.nombre}`} onClick={() => elegirInterior(g.id, o.id)}><i class={o.acabado} style={{ '--c': o.color }} /><span>{o.nombre}<small>{o.detalle}</small></span></button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>
      <Comparar {...comparar} />
      <p class="nota">Son muestras para explorar, no productos disponibles. TRAZOFINO todavía tiene que definir el catálogo interior.</p>
    </>
  );
}

export function TuCasa({ config, evaluacion, acciones }: PropsCapitulo) {
  const c = useMemo(() => componer(config.modulos), [config.modulos]);
  const s = c.superficie, p = propuestaActual(config.modulos);
  const filas: [string, string][] = [
    ['Superficie cubierta', `${n(s.cubierta)} m²`],
    ...(s.plantaAlta ? ([['Planta baja', `${n(s.plantaBaja)} m²`], ['Planta alta', `${n(s.plantaAlta)} m²`], ['Terraza', `${n(s.terraza)} m²`]] as [string, string][]) : []),
    ...(s.deck ? ([['Deck', `${n(s.deck)} m² *`]] as [string, string][]) : []),
    ['Módulos', config.modulos.map((m) => m.tipo).join(' + ')],
    ...TERMINACIONES.map((g): [string, string] => { const t = terminacion(g.id, config.exterior[g.id]); return [g.nombre, t.detalle === 'Como el resto' ? 'Continuo' : `${t.detalle} · ${t.nombre} *`]; }),
  ];
  const dentro = INTERIORES.map((g): [string, string] => { const t = terminacionInterior(g.id, config.interior[g.id]); return [g.nombre, t.acabado === 'sin' ? 'Sin alacenas' : `${t.nombre} *`]; });
  const tipos = [...new Set(config.modulos.map((m) => m.tipo))];
  return (
    <>
      <h2>{p?.nombre ?? 'Tu composición'}</h2>
      <div class="lamina lamina-grande"><Planta modulos={config.modulos} detalle /></div>
      <dl class="resumen">{filas.map(([a, b]) => <div><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
      <details class="desplegar"><summary>Terminaciones interiores</summary><dl class="resumen">{dentro.map(([a, b]) => <div><dt>{a}</dt><dd>{b}</dd></div>)}</dl></details>
      <details class="desplegar"><summary>Superficie por ambiente</summary>
        {tipos.map((t) => { const p = planoDe(c.modulos.find((m) => m.tipo === t)!); return <><p class="tenue">Módulo {t}, calculada desde el plano</p><dl class="resumen">{p.ambientes.map((a) => <div><dt>{a.nombre}</dt><dd>{a.area.toFixed(2).replace('.', ',')} m²</dd></div>)}<div><dt>Interior, sin muros</dt><dd>{p.util.toFixed(2).replace('.', ',')} m²</dd></div></dl></>; })}
      </details>
      {acciones.hayPlanos && <div class="originales"><span>Plano original en PDF</span>{tipos.map((t) => <button class="texto" onClick={() => acciones.planos(t)}>Módulo {t}</button>)}</div>}
      <h3>Para tener en cuenta</h3>
      <ul class="hallazgos">
        {evaluacion.resultado === 'experimental' && <li>Es una propuesta experimental, no una solución constructiva aprobada.</li>}
        {evaluacion.hallazgos.map((h) => <li>{h.texto}</li>)}
        <li>El valor se cotiza con el equipo de TRAZOFINO.</li>
      </ul>
      <p class="nota">* Dato provisional del prototipo.</p>
      <div class="acciones">
        <button class="boton" onClick={acciones.guardar}>Guardar proyecto</button>
        <button class="boton boton-linea" onClick={acciones.abrir}>Abrir</button>
        {acciones.compartir && <button class="texto" onClick={acciones.compartir}>Copiar enlace</button>}
        <button class="texto" onClick={acciones.imagen}>Guardar imagen</button>
        <button class="texto" onClick={acciones.imagenGrande}>Imagen en alta resolución</button>
      </div>
      {!acciones.compartir && <p class="nota">Para compartir la casa, guardá el proyecto y enviá el archivo: se abre con «Abrir».</p>}
    </>
  );
}
