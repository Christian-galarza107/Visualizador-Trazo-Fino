import { LAMINA } from './texturas';
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Vector3, type Material } from 'three';

/** Dirección de la única cara que se dibuja, cuando el resto queda siempre oculto. */
export type Cara = readonly [number, number, number];

/** Ubica una tabla dentro de la lámina de madera: cuál es, si va espejada y dónde empieza. */
export interface Veta { tabla: number; fu: boolean; fv: boolean; eje: 0 | 1 | 2; ancho: 0 | 1 | 2; borde: number; base: number }

/** Junta muchas piezas en una sola malla: una llamada de dibujo por material en vez de cientos. */
export class Lote {
  private p: number[] = [];
  private n: number[] = [];
  private u: number[] = [];
  private c: number[] = [];
  private i: number[] = [];

  get vacio(): boolean { return this.i.length === 0; }

  /** Caja por sus límites. UV en metros, con la veta (v) a lo largo del eje más largo. */
  caja(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tono = 1, du = 0, dv = 0, solo?: Cara, veta?: Veta): this {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    if (dx < 1e-4 || dy < 1e-4 || dz < 1e-4) return this;
    const min = [x0, y0, z0];
    const eje = veta ? veta.eje : dy >= dx && dy >= dz ? 1 : dx >= dz ? 0 : 2;
    const cara = (nx: number, ny: number, nz: number, v: [number, number, number][]) => {
      if (solo && (nx !== solo[0] || ny !== solo[1] || nz !== solo[2])) return;
      const b = this.p.length / 3;
      for (const q of v) {
        this.p.push(...q); this.n.push(nx, ny, nz); this.c.push(tono, tono, tono);
        const largo = q[eje];
        const otros = [0, 1, 2].filter((k) => k !== eje && [nx, ny, nz][k] === 0);
        const traves = otros.length ? q[otros[0]!]! : q[(eje + 1) % 3]!;
        const enTapa = [nx, ny, nz][eje] !== 0;
        if (veta) {
          const k = otros[0] ?? (eje + 1) % 3, l = Math.min(LAMINA.ancho - 0.002, Math.max(0, q[k]! - (k === veta.ancho ? veta.borde : min[k]!))), v = largo - veta.base;
          this.u.push(veta.tabla * LAMINA.ancho + (veta.fu ? LAMINA.ancho - 0.001 - l : l + 0.001), veta.fv ? LAMINA.largo - v - 0.01 : v + 0.01);
          continue;
        }
        this.u.push((enTapa ? q[(eje + 1) % 3]! : traves) + du, (enTapa ? q[(eje + 2) % 3]! : largo) + dv);
      }
      this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    cara(1, 0, 0, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]);
    cara(-1, 0, 0, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]);
    cara(0, 1, 0, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]);
    cara(0, -1, 0, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
    cara(0, 0, 1, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
    cara(0, 0, -1, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]);
    return this;
  }

  /** Agrega una geometría cualquiera transformada. */
  pieza(g: BufferGeometry, m: Matrix4, tono = 1): this {
    const b = this.p.length / 3, pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv');
    const v = new Vector3(), nm = new Matrix4().extractRotation(m);
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nor, k).applyMatrix4(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.u.push(uv?.getX(k) ?? 0, uv?.getY(k) ?? 0); this.c.push(tono, tono, tono);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(b + g.index.getX(k));
    else for (let k = 0; k < pos.count; k++) this.i.push(b + k);
    return this;
  }

  geometria(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.u), 2));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 3));
    g.setIndex(this.p.length / 3 > 65535 ? new BufferAttribute(new Uint32Array(this.i), 1) : new BufferAttribute(new Uint16Array(this.i), 1));
    return g;
  }
  malla(material: Material, sombra = true): Mesh {
    const m = new Mesh(this.geometria(), material);
    m.castShadow = sombra; m.receiveShadow = true;
    return m;
  }
}
