/** Recorrido en primera persona. Las reglas dicen por dónde se puede pasar; acá solo se mueve la mirada. */
import { Vector3 } from 'three';
import { distribucion, type Punto, type Zona } from '../catalogo';
import type { ModuloResuelto } from '../reglas/composicion';
import { aMundo } from '../reglas/geometria';
import { ambienteEn, camino, mover, obstaculos, type Lugar } from '../reglas/recorrido';
import { PISO } from './modulo';

const giroCorto = (a: number) => { a %= 2 * Math.PI; return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a; };
const VELOCIDAD = 1.35, CABECEO = -0.07;

export class Caminata {
  private pos: Lugar = [0, 0];
  private yaw = 0;
  private pitch = 0;
  private vel: Lugar = [0, 0];
  private alturaVista: number;
  private viaje: { ruta: Lugar[]; mira: number; cabeceo: number; ritmo: number } | null = null;
  private obs: Zona[];
  private teclas = new Set<string>();
  private palanca: Lugar = [0, 0];
  private antes = 0;

  constructor(readonly m: ModuloResuelto, public altura: number, punto: Punto) {
    this.obs = obstaculos(m); this.alturaVista = altura; this.pos = [punto.x, punto.z]; this.yaw = this.hacia(this.pos, punto.mira); this.pitch = punto.cabeceo ?? CABECEO;
  }
  /** El módulo puede estar girado: pasa una dirección del plano al ángulo general. */
  private hacia(d: Lugar, h: Lugar) { const [x0, z0] = aMundo(this.m, ...d), [x1, z1] = aMundo(this.m, ...h); return Math.atan2(x1 - x0, z1 - z0); }

  tecla(codigo: string, abajo: boolean): boolean {
    if (!/^(Key[WASDQE]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(codigo)) return false;
    if (abajo) this.teclas.add(codigo); else this.teclas.delete(codigo); return true;
  }
  /** Palanca táctil: x a la derecha, y hacia adelante, de -1 a 1. */
  empujar(x: number, y: number) { this.palanca = [x, y]; }
  soltar() { this.teclas.clear(); this.palanca = [0, 0]; }
  mirar(dx: number, dy: number) { this.yaw += dx; this.pitch = Math.min(1.1, Math.max(-1.1, this.pitch + dy)); if (this.viaje) this.viaje = null; }
  ir(p: Punto, directo: boolean): boolean {
    const ruta = camino(this.m, this.obs, this.pos, [p.x, p.z]); if (!ruta) return false;
    this.vel = [0, 0];
    if (directo) { this.pos = [p.x, p.z]; this.yaw = this.hacia(this.pos, p.mira); this.pitch = p.cabeceo ?? CABECEO; this.viaje = null; return true; }
    const largo = ruta.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - ruta[i - 1]![0], q[1] - ruta[i - 1]![1]) : 0), 0);
    this.viaje = { ruta: ruta.slice(1), mira: this.hacia([p.x, p.z], p.mira), cabeceo: p.cabeceo ?? CABECEO, ritmo: Math.min(2.6, Math.max(1.3, largo / 3.6)) }; return true;
  }
  get activo() { return this.viaje !== null || this.teclas.size > 0 || !!this.palanca[0] || !!this.palanca[1] || Math.hypot(...this.vel) > 0.01 || Math.abs(this.altura - this.alturaVista) > 0.002; }

  /** Devuelve true si algo cambió. */
  avanzar(ahora: number): boolean {
    if (!this.activo) { this.antes = 0; return false; }
    const dt = this.antes ? Math.min(0.1, (ahora - this.antes) / 1000) : 1 / 60; this.antes = ahora;
    this.alturaVista += (this.altura - this.alturaVista) * Math.min(1, dt * 8);
    const k = (...c: string[]) => (c.some((x) => this.teclas.has(x)) ? 1 : 0);
    const giro = k('ArrowLeft', 'KeyQ') - k('ArrowRight', 'KeyE'); if (giro) { this.yaw += giro * dt * 1.5; this.viaje = null; }
    let ad = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.palanca[1], la = k('KeyD') - k('KeyA') + this.palanca[0];
    if (ad || la) this.viaje = null;
    if (this.viaje) { this.seguir(this.viaje, dt); return true; }
    const n = Math.hypot(ad, la); if (n > 1) { ad /= n; la /= n; }
    const v = VELOCIDAD * (k('ShiftLeft', 'ShiftRight') ? 1.7 : 1), s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const quiero: Lugar = [(s * ad - c * la) * v, (c * ad + s * la) * v], f = Math.min(1, dt * 9);
    this.vel = [this.vel[0] + (quiero[0] - this.vel[0]) * f, this.vel[1] + (quiero[1] - this.vel[1]) * f];
    if (!n && Math.hypot(...this.vel) < 0.02) this.vel = [0, 0];
    const [ox, oz] = aMundo(this.m, 0, 0), [ax, az] = aMundo(this.m, 1, 0), [bx, bz] = aMundo(this.m, 0, 1), [dx, dz] = [this.vel[0] * dt, this.vel[1] * dt];
    this.pos = mover(this.m, this.obs, this.pos, dx * (ax - ox) + dz * (az - oz), dx * (bx - ox) + dz * (bz - oz));
    return true;
  }
  private seguir(v: NonNullable<Caminata['viaje']>, dt: number) {
    let resto = v.ritmo * dt;
    while (resto > 0 && v.ruta.length) {
      const [x, z] = v.ruta[0]!, d = Math.hypot(x - this.pos[0], z - this.pos[1]);
      if (d <= resto) { this.pos = [x, z]; v.ruta.shift(); resto -= d; } else { this.pos = [this.pos[0] + ((x - this.pos[0]) * resto) / d, this.pos[1] + ((z - this.pos[1]) * resto) / d]; resto = 0; }
    }
    const falta = v.ruta.reduce((s, q, i) => s + Math.hypot(q[0] - (v.ruta[i - 1] ?? this.pos)[0], q[1] - (v.ruta[i - 1] ?? this.pos)[1]), 0);
    const meta = falta > 0.7 ? this.hacia(this.pos, v.ruta[0]!) : v.mira, dy = giroCorto(meta - this.yaw), f = Math.min(1, dt * 3.4);
    this.yaw += dy * f; this.pitch += ((falta > 0.7 ? CABECEO : v.cabeceo) - this.pitch) * f;
    if (!v.ruta.length && Math.abs(dy) < 0.004) { this.yaw = v.mira; this.pitch = v.cabeceo; this.viaje = null; }
  }
  get ojo(): Vector3 { const [x, z] = aMundo(this.m, ...this.pos); return new Vector3(x, this.m.y + PISO + this.alturaVista, z); }
  get rumbo(): Vector3 { return new Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); }
  /** Posición y dirección en el plano del módulo, para la planta de referencia. */
  get persona() { return { modulo: this.m.id, x: this.pos[0], z: this.pos[1], giro: this.yaw - (this.m.giro * Math.PI) / 180, ambiente: ambienteEn(this.m, this.pos), viajando: this.viaje !== null, altura: this.altura }; }
  static punto(m: ModuloResuelto, id?: string): Punto { const p = distribucion(m.distribucion).puntos; return p.find((x) => x.id === id) ?? p[0]!; }
}
