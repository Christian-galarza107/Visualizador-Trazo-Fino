/** Planta arquitectónica interactiva. Se dibuja con la misma geometría que usan el 3D y las colisiones. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { distribucion, type Mueble } from '../catalogo';
import type { Composicion, ModuloResuelto } from '../reglas/composicion';
import { aMundo } from '../reglas/geometria';
import { MURO, planoDe } from '../reglas/plano';
import { Icono } from './Iconos';

const d2 = (v: number) => v.toFixed(2).replace('.', ',');
export interface PersonaEnPlano { modulo: string; x: number; z: number; giro: number }
interface Props {
  comp: Composicion; nivel: 0 | 1; modulo: string | null; ambiente?: string | null; mobiliario?: boolean; medidas?: boolean; persona?: PersonaEnPlano | null;
  /** Referencia chica durante el recorrido: sin textos ni gestos. */
  mini?: boolean;
  elegirAmbiente?: (modulo: string, ambiente: string) => void;
}
/** Transformación del marco del módulo al general. */
const matriz = (m: ModuloResuelto) => { const [ox, oz] = aMundo(m, 0, 0), [ax, az] = aMundo(m, 1, 0), [bx, bz] = aMundo(m, 0, 1); return `matrix(${ax - ox} ${az - oz} ${bx - ox} ${bz - oz} ${ox} ${oz})`; };

function Pieza({ q }: { q: Mueble }) {
  const w = q.x1 - q.x0, h = q.z1 - q.z0, cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, enX = q.mira === 's' || q.mira === 'n';
  const rect = (k = 0, r = 0) => <rect x={q.x0 + k} y={q.z0 + k} width={w - 2 * k} height={h - 2 * k} rx={r} />;
  switch (q.tipo) {
    case 'cama': return <g>{rect()}<path d={`M${q.x0} ${q.z0 + 0.62}H${q.x1}`} />{[0.06, 0.52].map((f) => <rect x={q.x0 + w * f} y={q.z0 + 0.12} width={w * 0.42} height={0.36} rx={0.06} />)}</g>;
    case 'inodoro': case 'bide': return <g><ellipse cx={enX ? cx : cx - w * 0.12} cy={enX ? cz + h * 0.14 : cz} rx={enX ? w * 0.45 : w * 0.36} ry={enX ? h * 0.36 : h * 0.45} />{q.tipo === 'inodoro' && (enX ? <rect x={q.x0} y={q.z0} width={w} height={0.17} /> : <rect x={q.x1 - 0.17} y={q.z0} width={0.17} height={h} />)}</g>;
    case 'vanitory': return <g>{rect()}<circle cx={cx} cy={cz} r={0.16} /></g>;
    case 'cocina': return <g>{rect()}{[0.28, 0.72].flatMap((a) => [0.28, 0.72].map((b) => <circle cx={q.x0 + w * a} cy={q.z0 + h * b} r={0.075} />))}</g>;
    case 'bacha-cocina': return enX ? <g>{[0, 0.52].map((f) => <rect x={q.x0 + w * f} y={q.z0} width={w * 0.48} height={h} rx={0.03} />)}</g> : <g>{[0, 0.52].map((f) => <rect x={q.x0} y={q.z0 + h * f} width={w} height={h * 0.48} rx={0.03} />)}</g>;
    case 'ducha': { const [a, b] = q.dato!.frente!; return <g>{rect()}<path d={`M${q.x0} ${q.z0}L${q.x1} ${q.z1}M${q.x1} ${q.z0}L${q.x0} ${q.z1}`} class="fina" /><path class="vidrio" d={enX ? `M${a} ${q.z1}H${b}` : `M${q.x1} ${a}V${b}`} /></g>; }
    case 'heladera': return <g>{rect()}<path d={`M${q.x0} ${q.z0}L${q.x1} ${q.z1}M${q.x1} ${q.z0}L${q.x0} ${q.z1}`} class="fina" /></g>;
    case 'placard': return <g>{rect()}<path class="fina" d={enX ? `M${q.x0} ${cz}H${q.x1}` : `M${cx} ${q.z0}V${q.z1}`} /></g>;
    case 'peninsula': { const b = q.dato!.barra!; return <g>{rect()}<rect x={b.x0} y={b.z0} width={b.x1 - b.x0} height={b.z1 - b.z0} /></g>; }
    case 'banqueta': return <circle cx={cx} cy={cz} r={0.17} />;
    case 'mesa-ratona': return <ellipse cx={cx} cy={cz} rx={w / 2} ry={h / 2} />;
    case 'sofa': case 'sillon': return <g>{rect(0, 0.06)}<path class="fina" d={q.mira === 'e' ? `M${q.x0 + 0.22} ${q.z0 + 0.15}V${q.z1 - 0.15}M${q.x0} ${q.z0 + 0.15}H${q.x1}M${q.x0} ${q.z1 - 0.15}H${q.x1}` : `M${q.x0 + 0.15} ${q.z0 + 0.22}H${q.x1 - 0.15}M${q.x0 + 0.15} ${q.z0}V${q.z1}M${q.x1 - 0.15} ${q.z0}V${q.z1}`} /></g>;
    case 'alacena': return null;
    default: return rect();
  }
}

function Modulo({ m, mobiliario }: { m: ModuloResuelto; mobiliario: boolean }) {
  const p = planoDe(m), d = distribucion(m.distribucion);
  return (
    <g transform={matriz(m)}>
      <rect class="pa-piso" x={0} y={0} width={m.largo} height={m.ancho} />
      <g class="pa-mueble">{d.muebles.filter((q) => mobiliario || q.fijo).map((q) => <Pieza q={q} />)}</g>
      <g class="pa-muro">{[...p.muros, ...p.tabiques].map((z) => <rect x={z.x0} y={z.z0} width={z.x1 - z.x0} height={z.z1 - z.z0} />)}</g>
      <g class="pa-abertura">
        {p.aberturas.map(({ a, zona: z }) => {
          const enX = a.muro === 'frente' || a.muro === 'fondo', c = enX ? (z.z0 + z.z1) / 2 : (z.x0 + z.x1) / 2, med = (a.desde + a.hasta) / 2, l = (s0: number, s1: number, o: number) => (enX ? `M${s0} ${c + o}H${s1}` : `M${c + o} ${s0}V${s1}`);
          const marco = <rect x={z.x0} y={z.z0} width={z.x1 - z.x0} height={z.z1 - z.z0} class="pa-vano" />;
          if (a.clase === 'puerta') { const r = a.hasta - a.desde, y = m.ancho - MURO; return <g>{marco}<path d={`M${a.desde} ${y}V${y - r}`} class="hoja" /><path class="fina" d={`M${a.desde} ${y - r}A${r} ${r} 0 0 1 ${a.hasta} ${y}`} /></g>; }
          if (a.clase === 'corrediza') return <g>{marco}<path class="vidrio" d={l(a.desde, med + 0.05, -0.02) + l(med - 0.05, a.hasta, 0.02)} /></g>;
          return <g>{marco}{a.clase !== 'paso' && <path class="vidrio" d={l(a.desde, a.hasta, 0)} />}</g>;
        })}
        {d.puertas.map((q) => {
          if (!q.bisagra || !q.hoja) return null;
          const [bx, bz] = q.bisagra, [hx, hz] = q.hoja, r = Math.hypot(hx - bx, hz - bz), enX = q.x1 - q.x0 > q.z1 - q.z0;
          // Del extremo de la hoja abierta al canto opuesto del vano
          const [fx, fz] = enX ? [Math.abs(bx - q.x0) < Math.abs(bx - q.x1) ? q.x1 : q.x0, bz] : [bx, Math.abs(bz - q.z0) < Math.abs(bz - q.z1) ? q.z1 : q.z0];
          const giro = (hx - bx) * (fz - bz) - (hz - bz) * (fx - bx) > 0 ? 1 : 0;
          return <g><path class="hoja" d={`M${bx} ${bz}L${hx} ${hz}`} /><path class="fina" d={`M${hx} ${hz}A${r} ${r} 0 0 ${giro} ${fx} ${fz}`} /></g>;
        })}
      </g>
    </g>
  );
}

export function PlanoArq({ comp, nivel, modulo, ambiente, mobiliario = true, medidas = true, persona, mini = false, elegirAmbiente }: Props) {
  const caja = useRef<HTMLDivElement>(null), [tam, setTam] = useState({ w: 600, h: 400 }), [v, setV] = useState({ k: 1, x: 0, y: 0 }), dedos = useRef(new Map<number, [number, number]>()), movio = useRef(false);
  useEffect(() => { const e = caja.current!, o = new ResizeObserver(() => setTam({ w: Math.max(40, e.clientWidth), h: Math.max(40, e.clientHeight) })); o.observe(e); return () => o.disconnect(); }, []);
  const mods = useMemo(() => comp.modulos.filter((m) => m.nivel === nivel && (!modulo || m.id === modulo)), [comp, nivel, modulo]);
  useEffect(() => setV({ k: 1, x: 0, y: 0 }), [mods, tam.w, tam.h]);
  const otros = [...(nivel === 0 && !modulo ? [...comp.decks, ...comp.escalones] : []), ...(nivel === 1 && !modulo ? comp.terraza?.rects ?? [] : [])];
  const x0 = Math.min(...mods.map((m) => m.x0)), x1 = Math.max(...mods.map((m) => m.x1)), z0 = Math.min(...mods.map((m) => m.z0)), z1 = Math.max(...mods.map((m) => m.z1));
  const T = [...mods, ...otros], a0 = Math.min(...T.map((r) => r.x0)), a1 = Math.max(...T.map((r) => r.x1)), b0 = Math.min(...T.map((r) => r.z0)), b1 = Math.max(...T.map((r) => r.z1));
  // Las cotas y los textos se dibujan siempre al mismo tamaño en pantalla, a cualquier escala.
  const borde = mini ? 6 : medidas ? 46 : 14, e = Math.max(4, Math.min((tam.w - 2 * borde) / (a1 - a0), (tam.h - 2 * borde) / (b1 - b0))) * v.k, px = (n: number) => n / e;
  const cx = (a0 + a1) / 2 - v.x / e, cz = (b0 + b1) / 2 - v.y / e, vista = `${cx - tam.w / 2 / e} ${cz - tam.h / 2 / e} ${tam.w / e} ${tam.h / e}`;
  const zoom = (f: number, en: [number, number] = [0, 0]) => setV((q) => { const k = Math.min(6, Math.max(1, q.k * f)), r = k / q.k; return { k, x: k === 1 ? 0 : en[0] + (q.x - en[0]) * r, y: k === 1 ? 0 : en[1] + (q.y - en[1]) * r }; });
  const centro = (c: number, d: number): [number, number] => { const r = caja.current!.getBoundingClientRect(); return [c - r.left - r.width / 2, d - r.top - r.height / 2]; };
  const gestos = mini ? {} : {
    onWheel: (ev: WheelEvent) => { ev.preventDefault(); zoom(Math.exp(-ev.deltaY * 0.0016), centro(ev.clientX, ev.clientY)); },
    onPointerDown: (ev: PointerEvent) => { dedos.current.set(ev.pointerId, [ev.clientX, ev.clientY]); movio.current = false; },
    onPointerMove: (ev: PointerEvent) => {
      const antes = dedos.current.get(ev.pointerId); if (!antes) return; const ahora: [number, number] = [ev.clientX, ev.clientY], otro = [...dedos.current].find(([id]) => id !== ev.pointerId)?.[1];
      if (Math.hypot(ahora[0] - antes[0], ahora[1] - antes[1]) < 3 && !movio.current) return; movio.current = true; try { (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId); } catch { /* puntero sintético */ }
      if (otro) zoom(Math.hypot(ahora[0] - otro[0], ahora[1] - otro[1]) / Math.max(1, Math.hypot(antes[0] - otro[0], antes[1] - otro[1])), centro((ahora[0] + otro[0]) / 2, (ahora[1] + otro[1]) / 2));
      else setV((q) => (q.k > 1 ? { ...q, x: q.x + ahora[0] - antes[0], y: q.y + ahora[1] - antes[1] } : q));
      dedos.current.set(ev.pointerId, ahora);
    },
    onPointerUp: (ev: PointerEvent) => { dedos.current.delete(ev.pointerId); }, onPointerCancel: (ev: PointerEvent) => { dedos.current.delete(ev.pointerId); },
  };
  const cota = (ax: number, az: number, bx: number, bz: number, clase = '') => {
    const h = Math.abs(bx - ax) > Math.abs(bz - az), l = h ? Math.abs(bx - ax) : Math.abs(bz - az), t = px(4), mx = (ax + bx) / 2, mz = (az + bz) / 2, texto = d2(l); if (l * e < texto.length * 6.6) return null;
    return <g class={`pa-cota ${clase}`}><path d={`M${ax} ${az}L${bx} ${bz}` + [[ax, az], [bx, bz]].map(([x, z]) => `M${x! - t} ${z! + t}L${x! + t} ${z! - t}`).join('')} /><text x={mx} y={mz} font-size={px(11)} stroke-width={px(3)} dy={px(-4)} transform={h ? undefined : `rotate(-90 ${mx} ${mz})`}>{texto}</text></g>;
  };
  // Cadena exterior: cada tramo entre bordes de módulos, y el total cuando hay más de uno.
  const cadena = (v0: number[]) => [...new Set(v0.map((n) => Math.round(n * 1000) / 1000))].sort((a, b) => a - b), ejesX = cadena(mods.flatMap((m) => [m.x0, m.x1])), ejesZ = cadena(mods.flatMap((m) => [m.z0, m.z1]));
  const afueraX = a1 + px(18), arriba = b0 - px(16);
  return (
    <div class={`plano-arq ${mini ? 'mini' : ''}`} ref={caja} {...gestos}>
      <svg viewBox={vista} width={tam.w} height={tam.h} role="img" aria-label={mini ? 'Dónde estás en la planta' : `Planta ${nivel ? 'alta' : 'baja'}: ${mods.map((m) => `módulo ${m.tipo}, ${planoDe(m).ambientes.map((a) => `${a.nombre} ${a.area.toFixed(1)} metros cuadrados`).join(', ')}`).join('; ')}`}>
        <g class="pa-exterior">{otros.map((r) => <rect x={r.x0} y={r.z0} width={r.x1 - r.x0} height={r.z1 - r.z0} />)}</g>
        {mods.map((m) => <Modulo m={m} mobiliario={mobiliario} />)}
        {!mini && mods.flatMap((m) => planoDe(m).ambientes.map((a) => {
          const [x, z] = aMundo(m, a.x, a.z), g = a.zonas.reduce((p, q) => (q.x1 - q.x0 > p.x1 - p.x0 ? q : p)), girado = m.giro % 180 !== 0, an = (girado ? g.z1 - g.z0 : g.x1 - g.x0) * e, al = (girado ? g.x1 - g.x0 : g.z1 - g.z0) * e, sup = `${a.area.toFixed(1).replace('.', ',')} m²`, una = al < 34;
          return (
            <g class={`pa-ambiente ${ambiente === a.id ? 'activo' : ''}`} onClick={() => !movio.current && elegirAmbiente?.(m.id, a.id)}>
              {a.zonas.map((q) => <rect transform={matriz(m)} x={q.x0} y={q.z0} width={q.x1 - q.x0} height={q.z1 - q.z0} />)}
              {an > a.nombre.length * 5.1 && <text x={x} y={z} font-size={px(tam.w < 480 ? 10 : 12)} stroke-width={px(3)}><tspan x={x} class="nombre">{una ? (an > 130 ? `${a.nombre} · ${sup}` : a.nombre) : a.nombre}</tspan>{!una && <tspan x={x} dy={px(tam.w < 480 ? 11 : 14)}>{sup}</tspan>}</text>}
            </g>
          );
        }))}
        {!mini && medidas && <g>
          {ejesX.slice(1).map((q, i) => cota(ejesX[i]!, arriba, q, arriba))}{ejesX.length > 2 && cota(x0, arriba - px(18), x1, arriba - px(18))}
          {ejesZ.slice(1).map((q, i) => cota(afueraX, ejesZ[i]!, afueraX, q))}{ejesZ.length > 2 && cota(afueraX + px(18), z0, afueraX + px(18), z1)}
          {/* Con el dibujo chico, las medidas interiores aparecen al acercar. */}
          {e >= 48 && (tam.w >= 480 || v.k > 1.4) && mods.flatMap((m) => distribucion(m.distribucion).cotas.map((c) => { const [ax, az] = aMundo(m, c.eje === 'x' ? c.desde : c.en, c.eje === 'x' ? c.en : c.desde), [bx, bz] = aMundo(m, c.eje === 'x' ? c.hasta : c.en, c.eje === 'x' ? c.en : c.hasta); return cota(ax, az, bx, bz, 'interior'); }))}
        </g>}
        {persona && mods.filter((m) => m.id === persona.modulo).map((m) => <g transform={matriz(m)}><g transform={`translate(${persona.x} ${persona.z}) rotate(${(-persona.giro * 180) / Math.PI})`} class="pa-persona"><path d={`M0 0L${px(13)} ${px(24)}A${px(27)} ${px(27)} 0 0 1 ${-px(13)} ${px(24)}Z`} class="cono" /><circle r={px(5)} /></g></g>)}
      </svg>
      {!mini && <div class="zoom"><button class="redondo" aria-label="Acercar la planta" onClick={() => zoom(1.5)}><Icono de="mas" /></button><button class="redondo" aria-label="Alejar la planta" disabled={v.k <= 1} onClick={() => zoom(1 / 1.5)}><Icono de="menos" /></button></div>}
    </div>
  );
}
