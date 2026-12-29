import { PerspectiveCamera, Spherical, Vector3 } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export type Vista = 'perspectiva' | 'frente' | 'lateral' | 'contrafrente' | 'superior' | 'corte' | 'axonometrica';
export const VISTAS: { id: Vista; nombre: string }[] = [
  { id: 'perspectiva', nombre: 'Perspectiva' }, { id: 'frente', nombre: 'Frente' }, { id: 'lateral', nombre: 'Lateral' }, { id: 'contrafrente', nombre: 'Contrafrente' }, { id: 'superior', nombre: 'Superior' },
];
/** Ángulo horizontal desde el frente (+z) hacia el este, y desde la vertical. */
const ANGULOS: Record<Vista, [number, number]> = { perspectiva: [0.6, 1.415], frente: [0, 1.46], lateral: [Math.PI / 2, 1.42], contrafrente: [Math.PI - 0.5, 1.25], superior: [0, 0.02], corte: [0.42, 0.74], axonometrica: [Math.PI / 4, 0.9553] };
/** La axonometría es una perspectiva desde muy lejos: las paralelas quedan paralelas a la vista. */
const FOV = 28, FOV_AXO = 3;

export interface Volumen { min: Vector3; max: Vector3 }
export interface Margenes { arriba: number; derecha: number; abajo: number; izquierda: number }

export class Encuadre {
  private margenes: Margenes = { arriba: 0, derecha: 0, abajo: 0, izquierda: 0 };
  private w = 1;
  private h = 1;
  private viaje: { desde: Spherical; hasta: Spherical; t0: Vector3; t1: Vector3; ini: number; ms: number; f0: number; f1: number } | null = null;
  constructor(readonly camara: PerspectiveCamera, private controles: OrbitControls) {}

  /** Recorrido en primera persona: gran angular y plano cercano corto. */
  adentro = false;
  salir() { this.adentro = false; this.camara.fov = FOV; }

  tamano(w: number, h: number, m: Margenes) { this.w = w; this.h = h; this.margenes = m; this.proyectar(); }

  /** Corre el centro óptico al espacio que dejan libre los paneles. `jx`, `jy`: corrimiento en píxeles. */
  proyectar(jx = 0, jy = 0) {
    const { w, h, margenes: m } = this;
    const cx = (m.izquierda + w - m.derecha) / 2, cy = (m.arriba + h - m.abajo) / 2;
    const W = 2 * Math.max(cx, w - cx), H = 2 * Math.max(cy, h - cy);
    // Plano cercano según la distancia: evita que se mezclen capas separadas por milímetros.
    const d = this.camara.position.distanceTo(this.controles.target);
    this.camara.near = this.camara.fov < 12 ? d * 0.5 : Math.min(4, Math.max(0.3, d * 0.1)); this.camara.far = d + 230;
    if (this.adentro) { const w1 = w - m.izquierda - m.derecha, h1 = h - m.arriba - m.abajo, v = w1 > h1 * 1.1 ? 60 : 74; this.camara.fov = (360 / Math.PI) * Math.atan(Math.tan((v * Math.PI) / 360) * (H / Math.max(1, h1))); this.camara.near = 0.05; this.camara.far = 260; }
    this.camara.aspect = W / H;
    this.camara.setViewOffset(W, H, W / 2 - cx + jx, H / 2 - cy + jy, w, h);
  }

  /** Espacio libre más alto que ancho: conviene una mirada más de costado, que llena mejor el cuadro. */
  private get vertical() { const { w, h, margenes: m } = this; return w - m.derecha - m.izquierda < (h - m.arriba - m.abajo) * 1.45 && w < 900; }

  /** Distancia para que entre la casa y corrimiento del centro para que lo dibujado quede en el medio. */
  private distancia(theta: number, phi: number, v: Volumen, centro: Vector3, fov: number): number {
    const { w, h, margenes: m } = this;
    const cx = (m.izquierda + w - m.derecha) / 2, cy = (m.arriba + h - m.abajo) / 2;
    const W = 2 * Math.max(cx, w - cx), H = 2 * Math.max(cy, h - cy), vertical = this.vertical;
    const lx = Math.max(0.2, (w - m.derecha - m.izquierda) / W) * (vertical ? 0.97 : 0.9), ly = Math.max(0.2, (h - m.arriba - m.abajo) / H) * 0.84;
    const tv = Math.tan((fov * Math.PI) / 360), th = tv * (W / H);
    const atras = new Vector3().setFromSphericalCoords(1, phi, theta), der = new Vector3(Math.cos(theta), 0, -Math.sin(theta)), arr = new Vector3().crossVectors(atras, der);
    const esquinas = [v.min.x, v.max.x].flatMap((x) => [v.min.y, v.max.y].flatMap((y) => [v.min.z, v.max.z].map((z) => new Vector3(x, y, z))));
    let d = 0;
    for (let i = 0; i < 6; i++) {
      d = 0;
      for (const e of esquinas) { const p = e.clone().sub(centro), a = p.dot(atras); d = Math.max(d, a + Math.abs(p.dot(der)) / (th * lx), a + Math.abs(p.dot(arr)) / (tv * ly)); }
      for (const [eje, t] of [[der, th], [arr, tv]] as const) {
        const q = esquinas.map((e) => { const p = e.clone().sub(centro); return p.dot(eje) / ((d - p.dot(atras)) * t); });
        centro.addScaledVector(eje, ((Math.max(...q) + Math.min(...q)) / 2) * d * t * 0.8);
      }
    }
    return d;
  }

  ir(vista: Vista | null, v: Volumen, ahora: number, ms: number) {
    const c = new Vector3().addVectors(v.min, v.max).multiplyScalar(0.5);
    const act = new Spherical().setFromVector3(this.camara.position.clone().sub(this.controles.target));
    let [theta, phi] = vista ? ANGULOS[vista] : [act.theta, act.phi];
    if (vista === 'perspectiva' && this.vertical) [theta, phi] = [0.92, 1.36];
    if (vista === 'corte' && this.vertical) [theta, phi] = [1.02, 0.7];
    const f1 = vista === 'axonometrica' ? FOV_AXO : vista ? FOV : this.camara.fov, f0 = this.camara.fov;
    const hasta = new Spherical(this.distancia(theta, phi, v, c, f1), phi, theta);
    this.controles.maxDistance = hasta.radius * 2; this.controles.minDistance = Math.min(f1 < 12 ? 1e9 : 9, hasta.radius * 0.5);
    if (ms <= 0) { this.viaje = null; this.camara.fov = f1; this.poner(hasta, c); return; }
    // Por el camino corto
    let dt = (hasta.theta - act.theta) % (2 * Math.PI); if (dt > Math.PI) dt -= 2 * Math.PI; if (dt < -Math.PI) dt += 2 * Math.PI;
    hasta.theta = act.theta + dt;
    this.viaje = { desde: act, hasta, t0: this.controles.target.clone(), t1: c, ini: ahora, ms, f0, f1 };
  }
  private poner(s: Spherical, t: Vector3) { this.controles.target.copy(t); this.camara.position.setFromSpherical(s).add(t); this.camara.lookAt(t); }
  /** Devuelve true mientras la cámara viaja. */
  avanzar(ahora: number): boolean {
    const v = this.viaje; if (!v) return false;
    const k = Math.min(1, (ahora - v.ini) / v.ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, m = (a: number, b: number) => a + (b - a) * e;
    // Se interpola el tamaño aparente, no la distancia: el paso a axonometría no pega un salto.
    const tan = (f: number) => Math.tan((f * Math.PI) / 360), fov = Math.exp(m(Math.log(v.f0), Math.log(v.f1))), radio = m(v.desde.radius * tan(v.f0), v.hasta.radius * tan(v.f1)) / tan(fov); this.camara.fov = fov;
    this.poner(new Spherical(radio, m(v.desde.phi, v.hasta.phi), m(v.desde.theta, v.hasta.theta)), v.t0.clone().lerp(v.t1, e));
    if (k >= 1) this.viaje = null;
    return true;
  }
  cancelar() { this.viaje = null; }
  girar(dTheta: number, dPhi: number, zoom = 1) {
    this.viaje = null;
    const s = new Spherical().setFromVector3(this.camara.position.clone().sub(this.controles.target));
    s.theta += dTheta; s.phi = Math.min(this.controles.maxPolarAngle, Math.max(0.02, s.phi + dPhi));
    s.radius = Math.min(this.controles.maxDistance, Math.max(this.controles.minDistance, s.radius * zoom));
    this.poner(s, this.controles.target.clone());
  }
}
