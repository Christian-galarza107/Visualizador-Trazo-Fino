/** Modo presentación: una secuencia guiada, sin controles secundarios. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { distribucion } from '../catalogo';
import type { Momento } from '../motor3d/ambientes';
import type { Composicion } from '../reglas/composicion';
import { planoDe } from '../reglas/plano';
import { Icono } from './Iconos';

export type Escena =
  | { que: 'exterior'; vista: 'perspectiva' | 'frente' | 'contrafrente'; momento: Momento }
  | { que: 'seccion'; vista: 'corte' | 'axonometrica'; nivel: 0 | 1; momento: Momento }
  | { que: 'planta'; nivel: 0 | 1; momento: Momento }
  | { que: 'recorrido'; modulo: string; punto: string; momento: Momento };
export interface Paso { titulo: string; texto: string; ms: number; escena: Escena }

const n = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace('.', ','));
export function guion(c: Composicion, nombre: string): Paso[] {
  const principal = [...c.modulos].sort((a, b) => a.nivel - b.nivel || b.largo - a.largo)[0]!, d = distribucion(principal.distribucion), alta = c.modulos.some((m) => m.nivel === 1);
  const sup = (id: string) => planoDe(principal).ambientes.find((a) => a.id === id)?.area ?? 0;
  const orden = ['estar', 'cocina', 'comedor', 'dormitorio', 'bano'].map((id) => d.puntos.find((p) => p.id === id)).filter((p) => p !== undefined);
  return [
    { titulo: nombre, texto: `${n(c.superficie.cubierta)} m² cubiertos`, ms: 8000, escena: { que: 'exterior', vista: 'perspectiva', momento: 'dia' } },
    { titulo: 'Atardecer', texto: 'La misma casa, con otra luz', ms: 7000, escena: { que: 'exterior', vista: 'frente', momento: 'atardecer' } },
    { titulo: 'Sin techo', texto: 'Cómo se organiza por dentro', ms: 8000, escena: { que: 'seccion', vista: 'corte', nivel: 0, momento: 'dia' } },
    ...(alta ? [{ titulo: 'Planta alta', texto: 'El nivel superior y su terraza', ms: 7000, escena: { que: 'seccion' as const, vista: 'corte' as const, nivel: 1 as const, momento: 'dia' as const } }] : []),
    { titulo: 'Planta', texto: `${n(c.superficie.plantaBaja)} m² en planta baja`, ms: 7000, escena: { que: 'planta', nivel: 0, momento: 'dia' } },
    ...orden.map((p): Paso => ({ titulo: p.nombre, texto: p.id === 'comedor' ? 'La barra, vista desde el living' : `${n(sup(p.ambiente))} m²${p.ambiente === 'estar' && principal.tipo === 'S' ? ' de dormitorio y estar' : ''}`, ms: 7500, escena: { que: 'recorrido', modulo: principal.id, punto: p.id, momento: 'dia' } })),
    { titulo: 'De noche', texto: nombre, ms: 9000, escena: { que: 'exterior', vista: 'perspectiva', momento: 'noche' } },
  ];
}

export function Presentacion({ pasos, aplicar, salir, giro, setGiro, claro }: { pasos: Paso[]; aplicar: (p: Paso) => Promise<void>; salir: () => void; giro: boolean; setGiro: (si: boolean) => void; claro: boolean }) {
  const [i, setI] = useState(0), [pausa, setPausa] = useState(false), [listo, setListo] = useState(false), [quieto, setQuieto] = useState(false), p = pasos[i]!, turno = useRef(0), raiz = useRef<HTMLDivElement>(null), fin = i === pasos.length - 1;
  const ref = useRef({ i, fin, pausa }); ref.current = { i, fin, pausa };
  useEffect(() => { const t = ++turno.current; setListo(false); void aplicar(p).finally(() => { if (t === turno.current) setListo(true); }); }, [i]);
  useEffect(() => { if (!listo || pausa) return; const id = setTimeout(() => (fin ? setPausa(true) : setI(i + 1)), p.ms); return () => clearTimeout(id); }, [listo, pausa, i]);
  const mover = (d: number) => setI((k) => Math.min(pasos.length - 1, Math.max(0, k + d))), seguir = () => { if (fin && pausa) { setI(0); setPausa(false); } else setPausa(!pausa); };
  const acc = useRef({ mover, seguir, salir }); acc.current = { mover, seguir, salir };
  useEffect(() => {
    raiz.current?.focus(); let id = 0;
    const vivo = () => { setQuieto(false); clearTimeout(id); id = window.setTimeout(() => setQuieto(true), 3200); };
    const t = (e: KeyboardEvent) => { vivo(); if (e.key === 'Escape') acc.current.salir(); else if (e.key === 'ArrowRight') acc.current.mover(1); else if (e.key === 'ArrowLeft') acc.current.mover(-1); else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); acc.current.seguir(); } };
    vivo(); addEventListener('keydown', t); addEventListener('pointermove', vivo); addEventListener('pointerdown', vivo);
    return () => { clearTimeout(id); removeEventListener('keydown', t); removeEventListener('pointermove', vivo); removeEventListener('pointerdown', vivo); };
  }, []);
  const pasosTxt = useMemo(() => pasos.map((q) => q.titulo), [pasos]);
  return (
    <div class={`presentacion ${quieto && !pausa ? 'quieta' : ''} ${claro ? 'clara' : ''}`} ref={raiz} tabIndex={-1} role="region" aria-label="Presentación">
      <div class="leyenda" key={i} aria-live="polite"><h2>{p.titulo}</h2><p>{p.texto}</p></div>
      <div class="controles">
        <button class="redondo" aria-label="Anterior" disabled={i === 0} onClick={() => mover(-1)}><Icono de="atras" /></button>
        <button class="redondo" aria-label={fin && pausa ? 'Volver a empezar' : pausa ? 'Continuar' : 'Pausar'} onClick={seguir}><Icono de={fin && pausa ? 'reiniciar' : pausa ? 'play' : 'pausa'} /></button>
        <button class="redondo" aria-label="Siguiente" disabled={fin} onClick={() => mover(1)}><Icono de="flecha" /></button>
        <button class="redondo" aria-label="Giro automático" aria-pressed={giro} onClick={() => setGiro(!giro)}><Icono de="giro" /></button>
        <ol class="progreso" aria-label="Escenas">{pasosTxt.map((t, k) => <li><button aria-label={t} aria-current={k === i ? 'step' : undefined} class={k < i ? 'hecha' : ''} onClick={() => setI(k)} /></li>)}</ol>
        <button class="texto" onClick={salir}>Salir</button>
      </div>
    </div>
  );
}
