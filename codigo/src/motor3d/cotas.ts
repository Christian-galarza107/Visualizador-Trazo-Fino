/** Cotas generales: la "línea fina" de la marca aplicada a las medidas de la casa. */
import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments, Vector3, type PerspectiveCamera } from 'three';
import { distribucion } from '../catalogo';
import type { Composicion, ModuloResuelto } from '../reglas/composicion';
import { aMundo } from '../reglas/geometria';
import { planoDe } from '../reglas/plano';
import { PISO } from './modulo';

const m = (v: number) => `${v.toFixed(2).replace('.', ',')} m`;

export class Cotas {
  readonly lineas = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: '#62665a', transparent: true, opacity: 0.9 }));
  private etiquetas: { el: HTMLElement; en: Vector3; w: number; h: number }[] = [];
  constructor(private capa: HTMLElement) { this.lineas.name = 'cotas'; this.lineas.visible = false; this.lineas.frustumCulled = false; }

  actualizar(c: Composicion) {
    const t = [...c.modulos.filter((x) => x.nivel === 0), ...c.decks], fz = Math.max(...t.map((r) => r.z1)) + 0.75, { x0, x1, z0, z1 } = c.caja, lx = x1 + 0.75, p: number[] = [];
    const seg = (...v: number[]) => p.push(...v), y = 0.03, k = 0.14;
    seg(x0, y, fz, x1, y, fz); for (const x of [x0, x1]) seg(x, y, fz - k, x, y, fz + k);
    seg(lx, y, z0, lx, y, z1); for (const z of [z0, z1]) seg(lx - k, y, z, lx + k, y, z);
    seg(lx, 0, z0, lx, c.altura, z0); seg(lx - k, c.altura, z0, lx + k, c.altura, z0);
    this.poner(p, [[m(x1 - x0), (x0 + x1) / 2, y, fz, 'cota'], [m(z1 - z0), lx, y, (z0 + z1) / 2, 'cota'], [`${m(c.altura)}${c.modulos.some((q) => q.tipo === 'S') || c.modulos.length > 1 ? ' *' : ''}`, lx, c.altura / 2, z0, 'cota']]);
  }
  /** Medidas y superficies puertas adentro, para la vista sin techo. */
  interior(mods: ModuloResuelto[], ambiente: string | null) {
    const p: number[] = [], et: [string, number, number, number, string][] = [];
    for (const q of mods) {
      const y = q.y + PISO + 0.03, w = (x: number, z: number) => aMundo(q, x, z), seg = (a: [number, number], b: [number, number]) => { const [ax, az] = w(...a), [bx, bz] = w(...b); p.push(ax, y, az, bx, y, bz); };
      for (const a of planoDe(q).ambientes) if (!ambiente || a.id === ambiente) { const [x, z] = w(a.x, a.z); et.push([`${a.nombre}\n${a.area.toFixed(1).replace('.', ',')} m²`, x, y, z, 'cota cota-ambiente']); }
      const d = distribucion(q.distribucion), zonas = d.ambientes.find((a) => a.id === ambiente)?.zonas;
      for (const c of d.cotas) {
        const med = (c.desde + c.hasta) / 2, [mx, mz] = c.eje === 'x' ? [med, c.en] : [c.en, med]; if (zonas && !zonas.some((z) => mx >= z.x0 && mx <= z.x1 && mz >= z.z0 && mz <= z.z1)) continue;
        const k = 0.07, pt = (s: number, o = 0): [number, number] => (c.eje === 'x' ? [s, c.en + o] : [c.en + o, s]); seg(pt(c.desde), pt(c.hasta)); for (const s of [c.desde, c.hasta]) seg(pt(s, -k), pt(s, k));
        const [x, z] = w(mx, mz); et.push([(c.hasta - c.desde).toFixed(2).replace('.', ','), x, y, z, 'cota cota-corta']);
      }
    }
    this.poner(p, et.sort((a, b) => Number(b[4].includes('ambiente')) - Number(a[4].includes('ambiente'))));
  }
  private poner(p: number[], et: [string, number, number, number, string][]) {
    this.lineas.geometry.dispose(); this.lineas.geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
    this.capa.replaceChildren(); this.etiquetas = et.map(([txt, a, b, d, clase]) => { const el = document.createElement('span'); el.className = clase; el.textContent = txt; this.capa.append(el); return { el, en: new Vector3(a, b, d), w: 0, h: 0 }; });
  }
  mostrar(si: boolean) { this.lineas.visible = si; this.capa.hidden = !si; }
  noche(si: boolean) { (this.lineas.material as LineBasicMaterial).color.set(si ? '#d5c9b6' : '#62665a'); }
  ubicar(cam: PerspectiveCamera, w: number, h: number) {
    if (!this.lineas.visible) return;
    const v = new Vector3();
    // Si dos rótulos se pisan queda el primero: los ambientes tienen prioridad sobre las medidas.
    const puestos: [number, number, number, number][] = [];
    for (const q of this.etiquetas) {
      v.copy(q.en).project(cam); const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h; q.w ||= q.el.offsetWidth; q.h ||= q.el.offsetHeight;
      const c: [number, number, number, number] = [x - q.w / 2 - 3, y - q.h / 2 - 2, x + q.w / 2 + 3, y + q.h / 2 + 2], si = v.z < 1 && !puestos.some((o) => c[0] < o[2] && c[2] > o[0] && c[1] < o[3] && c[3] > o[1]);
      q.el.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px)`; q.el.style.visibility = si ? 'visible' : 'hidden'; if (si) puestos.push(c);
    }
  }
  liberar() { this.lineas.geometry.dispose(); (this.lineas.material as LineBasicMaterial).dispose(); this.capa.replaceChildren(); }
}
