import { useMemo } from 'preact/hooks';
import type { ModuloConfigurado } from '../catalogo';
import { componer, type ModuloResuelto } from '../reglas/composicion';

/** El rótulo va sobre la parte del módulo que no queda tapada por el de arriba. */
function rotulo(m: ModuloResuelto, todos: ModuloResuelto[]) {
  const u = m.nivel ? undefined : todos.find((o) => o.nivel > 0 && o.x0 < m.x1 && o.x1 > m.x0 && o.z0 < m.z1 && o.z1 > m.z0);
  const base = m.nivel ? todos.find((o) => o.nivel === 0 && o.x0 >= m.x0 - 0.01 && o.x1 <= m.x1 + 0.01 && o.z0 >= m.z0 - 0.01 && o.z1 <= m.z1 + 0.01) : undefined;
  let x = m.x, z = m.z;
  if (u) {
    const huecos: [number, number, number][] = [[u.x0 - m.x0, (m.x0 + u.x0) / 2, m.z], [m.x1 - u.x1, (u.x1 + m.x1) / 2, m.z], [u.z0 - m.z0, m.x, (m.z0 + u.z0) / 2], [m.z1 - u.z1, m.x, (u.z1 + m.z1) / 2]];
    const [libre, hx, hz] = huecos.sort((a, b) => b[0] - a[0])[0]!;
    if (libre < 0.9) return null;
    x = hx; z = hz;
  }
  return <text x={x} y={z + (m.nivel ? -0.6 : 0.35)}>{base ? `${m.tipo} sobre ${base.tipo}` : m.tipo}</text>;
}

/** Dibujo de la planta a escala, desde los mismos datos que usa el 3D. `escala`: píxeles por metro (fija la proporción entre dibujos). */
export function Planta({ modulos, escala, detalle = false }: { modulos: ModuloConfigurado[]; escala?: number; detalle?: boolean }) {
  const c = useMemo(() => componer(modulos), [modulos]);
  const r = [...c.modulos, ...(detalle ? c.decks : [])];
  const x0 = Math.min(...r.map((q) => q.x0)) - 0.2, x1 = Math.max(...r.map((q) => q.x1)) + 0.2, z0 = Math.min(...r.map((q) => q.z0)) - 0.2, z1 = Math.max(...r.map((q) => q.z1)) + 0.2;
  const w = x1 - x0, h = z1 - z0;
  return (
    <svg class="planta" viewBox={`${x0} ${z0} ${w} ${h}`} {...(escala ? { width: w * escala, height: h * escala } : {})} aria-hidden="true">
      {detalle && c.decks.map((d) => <rect class="planta-deck" x={d.x0} y={d.z0} width={d.x1 - d.x0} height={d.z1 - d.z0} />)}
      {c.modulos.map((m) => (
        <g class={m.nivel ? 'planta-alta' : 'planta-baja'}>
          <rect x={m.x0} y={m.z0} width={m.x1 - m.x0} height={m.z1 - m.z0} />
          {m.nivel > 0 && <path d={`M${m.x0} ${m.z0}L${m.x1} ${m.z1}M${m.x0} ${m.z1}L${m.x1} ${m.z0}`} />}
          {detalle && rotulo(m, c.modulos)}
        </g>
      ))}
    </svg>
  );
}
