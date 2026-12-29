/**
 * Equipamiento y mobiliario detallado. Ubicación y tamaño en planta salen del catálogo; el diseño de cada pieza es
 * genérico, porque los planos no especifican modelos. Se descarga recién al mirar adentro.
 */
import { BufferAttribute, CylinderGeometry, LatheGeometry, Matrix4, PlaneGeometry, Quaternion, TorusGeometry, Vector2, Vector3, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { distribucion, type Mueble, type Zona } from '../../catalogo';
import type { ModuloResuelto } from '../../reglas/composicion';
import type { Ranura } from '../materiales';
import { CIELO, PISO, type Amueblador, type Nodo } from '../modulo';

const ARRIBA = new Vector3(0, 1, 0);
/** Marco de trabajo de un mueble: `a` a lo ancho, `y` altura desde el piso, `p` del fondo hacia el frente. */
class Marco {
  readonly ancho: number;
  readonly prof: number;
  private enX: boolean;
  constructor(private n: Nodo, readonly q: Mueble, private X: number, private Z: number) {
    this.enX = q.mira === 's' || q.mira === 'n'; const dx = q.x1 - q.x0, dz = q.z1 - q.z0; [this.ancho, this.prof] = this.enX ? [dx, dz] : [dz, dx];
  }
  en(n: Nodo): Marco { return new Marco(n, this.q, this.X, this.Z); }
  punto(a: number, y: number, p: number): Vector3 {
    const { q } = this, x = this.enX ? q.x0 + a : q.mira === 'e' ? q.x0 + p : q.x1 - p, z = !this.enX ? q.z0 + a : q.mira === 's' ? q.z0 + p : q.z1 - p;
    return new Vector3(x - this.X, PISO + y, z - this.Z);
  }
  caja(r: Ranura, a0: number, a1: number, y0: number, y1: number, p0: number, p1: number, tono = 1) {
    const u = this.punto(a0, y0, p0), v = this.punto(a1, y1, p1), l = Math.floor((u.x + u.z) * 7) * 0.137;
    this.n.de(r).caja(Math.min(u.x, v.x), Math.max(u.x, v.x), u.y, v.y, Math.min(u.z, v.z), Math.max(u.z, v.z), tono, l, l); return this;
  }
  /** Coordenada absoluta del plano (x o z según la orientación) a posición a lo ancho. */
  a(abs: number) { return abs - (this.enX ? this.q.x0 : this.q.z0); }
  pieza(r: Ranura, g: BufferGeometry, m: Matrix4, tono = 1) {
    // UV en metros según la cara: las texturas quedan a la misma escala que en el resto de la casa.
    const p = g.getAttribute('position'), nn = g.getAttribute('normal'), uv = new Float32Array(p.count * 2), v = new Vector3(), w = new Vector3(), rot = new Matrix4().extractRotation(m);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); w.fromBufferAttribute(nn, i).applyMatrix4(rot); const [x, y, z] = [Math.abs(w.x), Math.abs(w.y), Math.abs(w.z)]; uv.set(y >= x && y >= z ? [v.x, v.z] : x >= z ? [v.z, v.y] : [v.x, v.y], i * 2); }
    g.setAttribute('uv', new BufferAttribute(uv, 2)); this.n.de(r).pieza(g, m, tono); g.dispose(); return this;
  }
  suave(r: Ranura, a0: number, a1: number, y0: number, y1: number, p0: number, p1: number, radio: number, tono = 1) {
    const u = this.punto(a0, y0, p0), v = this.punto(a1, y1, p1), d = v.clone().sub(u), [x, y, z] = [Math.abs(d.x), d.y, Math.abs(d.z)];
    return this.pieza(r, new RoundedBoxGeometry(x, y, z, 3, Math.min(radio, x / 2.01, y / 2.01, z / 2.01)), new Matrix4().setPosition(u.add(v).multiplyScalar(0.5)), tono);
  }
  contacto(v: number) {
    const u = this.punto(-v, 0.002, -v), w = this.punto(this.ancho + v, 0.002, this.prof + v), g = new PlaneGeometry(Math.abs(w.x - u.x), Math.abs(w.z - u.z)).rotateX(-Math.PI / 2);
    this.n.de('contacto').pieza(g, new Matrix4().setPosition(u.add(w).multiplyScalar(0.5))); g.dispose();
  }
  disco(r: Ranura, a: number, y0: number, y1: number, p: number, radio: number, radio2 = radio, ea = 1, ep = 1, lados = 24) {
    const c = this.punto(a, (y0 + y1) / 2, p); return this.pieza(r, new CylinderGeometry(radio2, radio, y1 - y0, lados), new Matrix4().makeScale(this.enX ? ea : ep, 1, this.enX ? ep : ea).setPosition(c));
  }
  /** Caño entre dos puntos. */
  cano(r: Ranura, d: [number, number, number], h: [number, number, number], radio: number) {
    const u = this.punto(...d), v = this.punto(...h), e = v.clone().sub(u), l = e.length();
    return this.pieza(r, new CylinderGeometry(radio, radio, l, 10), new Matrix4().compose(u.add(v).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(ARRIBA, e.normalize()), new Vector3(1, 1, 1)));
  }
  torno(r: Ranura, perfil: [number, number][], a: number, y: number, p: number, ea = 1, ep = 1) {
    const g = new LatheGeometry(perfil.map(([x, z]) => new Vector2(x, z)), 32); return this.pieza(r, g, new Matrix4().makeScale(this.enX ? ea : ep, 1, this.enX ? ep : ea).setPosition(this.punto(a, y, p)));
  }
}

/** Frentes de mueble con junta y tirador de canto. */
function frentes(f: Marco, r: Ranura, a0: number, a1: number, y0: number, y1: number, p: number, modulo = 0.5, filas = 1) {
  const n = Math.max(1, Math.round((a1 - a0) / modulo)), w = (a1 - a0) / n, h = (y1 - y0) / filas;
  f.caja('sombra', a0 + 0.002, a1 - 0.002, y0 + 0.002, y1 - 0.002, p - 0.006, p - 0.001);
  for (let i = 0; i < n; i++) for (let j = 0; j < filas; j++) f.caja(r, a0 + i * w + 0.0018, a0 + (i + 1) * w - 0.0018, y0 + j * h + 0.0018, y0 + (j + 1) * h - 0.0018, p - 0.001, p + 0.018, 0.97 + ((i * 3 + j) % 4) * 0.02);
}
function bajoMesada(f: Marco, bachas: Zona[], frente: [number, number], cajones?: number) {
  const W = f.ancho, D = f.prof, [a0, a1] = [f.a(frente[0]), f.a(frente[1])];
  f.caja('sombra', 0, W, 0, 0.1, 0, D - 0.07);
  f.caja('bajo', 0, 0.018, 0.1, 0.87, 0, D - 0.022).caja('bajo', W - 0.018, W, 0.1, 0.87, 0, D - 0.022).caja('sombra', 0, W, 0.1, 0.12, 0, D - 0.024);
  f.caja('sombra', a0, a1, 0.835, 0.87, D - 0.05, D - 0.03);
  frentes(f, 'bajo', a0, a1, 0.1, 0.835, D - 0.02, 0.5, cajones ? 3 : 1);
  mesada(f, bachas, 0.87);
}
/** Tapa con el hueco de la bacha calado. */
function mesada(f: Marco, huecos: Zona[], y: number, r: Ranura = 'mesada') {
  const W = f.ancho, D = f.prof, h = huecos.find((z) => z.x0 > f.q.x0 - 0.01 && z.x1 < f.q.x1 + 0.01 && z.z0 > f.q.z0 - 0.01 && z.z1 < f.q.z1 + 0.01);
  if (!h) { f.caja(r, 0, W, y, y + 0.03, 0, D); return; }
  const enX = f.q.mira === 's' || f.q.mira === 'n', a0 = f.a(enX ? h.x0 : h.z0), a1 = f.a(enX ? h.x1 : h.z1), p = (v: number) => (f.q.mira === 's' ? v - f.q.z0 : f.q.mira === 'n' ? f.q.z1 - v : f.q.mira === 'e' ? v - f.q.x0 : f.q.x1 - v), ps = [p(enX ? h.z0 : h.x0), p(enX ? h.z1 : h.x1)].sort((u, v) => u - v) as [number, number];
  f.caja(r, 0, a0, y, y + 0.03, 0, D).caja(r, a1, W, y, y + 0.03, 0, D).caja(r, a0, a1, y, y + 0.03, 0, ps[0]).caja(r, a0, a1, y, y + 0.03, ps[1], D);
}
function bacha(f: Marco) {
  const W = f.ancho, D = f.prof, y1 = 0.898, y0 = 0.72, t = 0.008, medio = W / 2;
  for (const [a, b] of [[0, medio - 0.012], [medio + 0.012, W]] as const) {
    f.caja('electro', a, b, y0, y0 + t, 0, D, 0.8).caja('electro', a, a + t, y0, y1, 0, D).caja('electro', b - t, b, y0, y1, 0, D).caja('electro', a, b, y0, y1, 0, t).caja('electro', a, b, y0, y1, D - t, D);
    f.disco('sombra', (a + b) / 2, y0 + t, y0 + t + 0.003, D / 2, 0.035);
  }
  f.caja('electro', medio - 0.014, medio + 0.014, y1 - 0.03, y1, 0, D);
  const p = -0.06; // grifería monocomando sobre la mesada, del lado del muro
  f.disco('griferia', medio, 0.9, 0.915, p, 0.026).cano('griferia', [medio, 0.9, p], [medio, 1.17, p], 0.012);
  const c = f.punto(medio, 1.17, p + 0.09), arco = new TorusGeometry(0.09, 0.011, 8, 18, Math.PI), giro = f.q.mira === 's' || f.q.mira === 'n' ? Math.PI / 2 : 0;
  f.pieza('griferia', arco, new Matrix4().makeRotationY(giro).setPosition(c)); f.cano('griferia', [medio, 1.17, p + 0.18], [medio, 1.08, p + 0.18], 0.011); f.cano('griferia', [medio + 0.012, 0.95, p], [medio + 0.075, 0.975, p], 0.006);
}
function cocina(f: Marco) {
  const W = f.ancho, D = f.prof, p = D + 0.032;
  f.caja('electro', 0.002, W - 0.002, 0.11, 0.868, D - 0.02, p + 0.012).caja('oscuro', 0.05, W - 0.05, 0.22, 0.6, p + 0.012, p + 0.018);
  f.caja('griferia', 0.06, W - 0.06, 0.655, 0.667, p + 0.035, p + 0.047); for (const a of [0.08, W - 0.08]) f.caja('griferia', a - 0.006, a + 0.006, 0.655, 0.667, p + 0.01, p + 0.036);
  for (let i = 0; i < 5; i++) { const c = f.punto(0.08 + (i * (W - 0.16)) / 4, 0.775, p + 0.024), g = new CylinderGeometry(0.016, 0.018, 0.024, 16); f.pieza('griferia', g, new Matrix4().compose(c, new Quaternion().setFromUnitVectors(ARRIBA, f.punto(0, 0, 1).sub(f.punto(0, 0, 0)).normalize()), new Vector3(1, 1, 1))); }
  f.suave('electro', 0, W, 0.896, 0.912, 0, D, 0.005);
  for (const a of [W * 0.27, W * 0.73]) for (const q of [D * 0.28, D * 0.72]) { f.disco('oscuro', a, 0.912, 0.922, q, 0.05).disco('oscuro', a, 0.922, 0.928, q, 0.032); f.caja('oscuro', a - 0.095, a + 0.095, 0.934, 0.943, q - 0.004, q + 0.004).caja('oscuro', a - 0.004, a + 0.004, 0.934, 0.943, q - 0.095, q + 0.095); for (const s of [-0.09, 0.09]) f.caja('oscuro', a + s - 0.004, a + s + 0.004, 0.912, 0.943, q - 0.004, q + 0.004); }
}
function peninsula(f: Marco) {
  const W = f.ancho, D = f.prof, d = f.q.dato!, a1 = f.a(d.frente![1]), fondo = 0.24;
  f.caja('sombra', 0, a1, 0, 0.1, fondo, D - 0.07).caja('bajo', 0, a1, 0.1, 0.87, fondo, fondo + 0.02).caja('bajo', a1 - 0.02, a1, 0.1, 0.87, fondo, D - 0.022);
  f.caja('sombra', 0, a1, 0.835, 0.87, D - 0.05, D - 0.03); frentes(f, 'bajo', 0, a1 - 0.02, 0.1, 0.835, D - 0.02, 0.48);
  f.caja('mesada', 0, W, 0.87, 0.9, 0, D).caja('mesada', W - 0.03, W, 0, 0.87, 0, D);
  // Barra sobreelevada
  f.caja('bajo', 0, a1, 0.9, 1.05, 0.27, 0.3).caja('mesada', 0, a1, 1.05, 1.08, 0, 0.3);
}
function heladera(f: Marco) {
  const W = f.ancho, D = f.prof; f.caja('oscuro', 0.03, W - 0.03, 0, 0.04, 0.04, D - 0.08); f.suave('electro', 0.005, W - 0.005, 0.04, 1.75, 0.01, D - 0.06, 0.012);
  for (const [y0, y1] of [[0.05, 0.6], [0.612, 1.745]] as const) f.suave('electro', 0.006, W - 0.006, y0, y1, D - 0.055, D, 0.012);
  for (const [y0, y1] of [[0.36, 0.57], [0.65, 1.05]] as const) f.caja('metal', 0.045, 0.062, y0, y1, D + 0.022, D + 0.036).caja('metal', 0.045, 0.062, y0 + 0.02, y0 + 0.035, D, D + 0.024).caja('metal', 0.045, 0.062, y1 - 0.035, y1 - 0.02, D, D + 0.024);
}
function alacena(f: Marco) { const W = f.ancho, D = f.prof; f.caja('alacena', 0, W, 1.5, 2.2, 0, D - 0.022); frentes(f, 'alacena', 0, W, 1.485, 2.2, D - 0.02, 0.5); }
function placard(f: Marco) {
  const W = f.ancho, D = f.prof, n = Math.max(1, Math.round(W / 0.5)), w = W / n; f.caja('sombra', 0, W, 0, 0.06, 0, D - 0.04).caja('bajo', 0, W, 0.06, 2.4, 0, D - 0.022); frentes(f, 'bajo', 0, W, 0.06, 2.4, D - 0.02, w);
  for (let i = 0; i < n; i++) { const a = (i % 2 ? i : i + 1) * w + (i % 2 ? 0.04 : -0.04); if (n === 1) f.caja('griferia', W - 0.05, W - 0.04, 0.95, 1.2, D, D + 0.022); else f.caja('griferia', a - 0.005, a + 0.005, 0.95, 1.2, D, D + 0.022); }
}
function ducha(f: Marco, altos: Marco) {
  const W = f.ancho, D = f.prof, [g0, g1] = f.q.dato!.frente!.map((v) => f.a(v)) as [number, number], enFin = g0 < 0.01, y1 = 2;
  // La ducha va contra el extremo que no tiene mampara.
  f.caja('loza', 0, W, 0, 0.035, 0, D - 0.002).caja('ceramica', 0, W, 0.035, 0.04, 0.03, D - 0.05, 0.93); f.caja('griferia', W / 2 - 0.05, W / 2 + 0.05, 0.04, 0.043, D / 2 - 0.05, D / 2 + 0.05);
  const p = D - 0.03, corte = enFin ? g1 - 0.62 : g0 + 0.62; // hoja de entrada junto a la grifería
  for (const [a, b] of [[g0, corte - 0.003], [corte + 0.003, g1]] as const) f.caja('vidrio', a + 0.006, b - 0.006, 0.05, y1, p, p + 0.008);
  f.caja('griferia', g0, g1, 0.035, 0.05, p - 0.006, p + 0.014); altos.caja('griferia', g0, g1, y1, y1 + 0.022, p - 0.007, p + 0.015); for (const a of [g0, g1 - 0.014]) f.caja('griferia', a, a + 0.014, 0.035, y1, p - 0.006, p + 0.014);
  const m = corte + (enFin ? 0.07 : -0.07); f.caja('griferia', m - 0.007, m + 0.007, 0.95, 1.25, p + 0.03, p + 0.042).caja('griferia', m - 0.007, m + 0.007, 1, 1.014, p, p + 0.032).caja('griferia', m - 0.007, m + 0.007, 1.186, 1.2, p, p + 0.032);
  const s = enFin ? -1 : 1, e = enFin ? W : 0, c = D * 0.42, q = (d: number) => e + s * d;
  altos.cano('griferia', [q(0.05), 1.05, c], [q(0.05), 2.08, c], 0.009).cano('griferia', [q(0.05), 2.08, c], [q(0.34), 2.08, c], 0.009).disco('griferia', q(0.34), 2.045, 2.07, c, 0.11).cano('griferia', [q(0), 1.35, c], [q(0.05), 1.35, c], 0.008);
  f.cano('griferia', [q(0.045), 1.05, c - 0.1], [q(0.045), 1.05, c + 0.1], 0.021);
}
function vanitory(f: Marco, altos: Marco) {
  const W = f.ancho, D = f.prof, c = W / 2;
  f.caja('bajo', 0.02, W - 0.02, 0.36, 0.8, 0, D - 0.032); frentes(f, 'bajo', 0.02, W - 0.02, 0.36, 0.8, D - 0.03, 2, 2); f.caja('mesada', 0, W, 0.8, 0.83, 0, D);
  f.torno('loza', [[0, 0.02], [0.1, 0.022], [0.15, 0.05], [0.172, 0.115], [0.18, 0.118], [0.182, 0.11], [0.165, 0.045], [0.12, 0.004], [0, 0]], c, 0.83, D * 0.52).disco('griferia', c, 0.852, 0.856, D * 0.52, 0.018);
  f.disco('griferia', c, 0.83, 0.84, 0.045, 0.022).cano('griferia', [c, 0.83, 0.045], [c, 1.06, 0.045], 0.011).cano('griferia', [c, 1.05, 0.045], [c, 1.03, 0.17], 0.009).cano('griferia', [c, 1.06, 0.045], [c + 0.05, 1.085, 0.045], 0.005);
  const w = Math.min(0.9, W - 0.1); altos.caja('griferia', c - w / 2 - 0.006, c + w / 2 + 0.006, 1.144, 1.956, 0.008, 0.02).caja('espejo', c - w / 2, c + w / 2, 1.15, 1.95, 0.012, 0.024).caja('metal', c - 0.26, c + 0.26, 2.0, 2.03, 0.008, 0.06).caja('lampara', c - 0.255, c + 0.255, 1.994, 2.001, 0.014, 0.056);
}
function inodoro(f: Marco, bide: boolean) {
  const W = f.ancho, D = f.prof, c = W / 2, r = W * 0.46, atras = bide ? 0.1 : 0.2, largo = D - atras, ep = largo / 2 / r, p = atras + largo / 2;
  f.torno('loza', [[0, 0], [r * 0.62, 0], [r * 0.66, 0.08], [r * 0.78, 0.24], [r * 0.98, 0.37], [r, 0.395], [r * 0.97, 0.4], [r * 0.78, 0.4], [r * 0.7, 0.35], [r * 0.4, 0.27], [0, 0.25]], c, 0, p, 1, ep);
  f.suave('loza', c - W * 0.38, c + W * 0.38, 0, 0.4, 0.01, atras + 0.1, 0.03);
  if (bide) { f.disco('griferia', c, 0.4, 0.41, 0.09, 0.02).cano('griferia', [c, 0.4, 0.09], [c, 0.52, 0.09], 0.011).cano('griferia', [c, 0.51, 0.09], [c, 0.49, 0.2], 0.009); return; }
  f.disco('loza', c, 0.402, 0.426, p, r, r * 0.985, 1, ep, 36).suave('loza', c - W * 0.46, c + W * 0.46, 0.4, 0.78, 0.005, 0.175, 0.025).suave('loza', c - W * 0.475, c + W * 0.475, 0.782, 0.808, 0, 0.18, 0.01).disco('griferia', c, 0.808, 0.813, 0.09, 0.02);
}
function cama(f: Marco) {
  const W = f.ancho, D = f.prof; f.suave('bajo', 0.01, W - 0.01, 0.14, 0.27, 0.05, D - 0.02, 0.012).caja('bajo', -0.02, W + 0.02, 0.1, 1.02, 0, 0.045); for (const a of [0.1, W - 0.1]) for (const p of [0.15, D - 0.15]) f.caja('metal', a - 0.02, a + 0.02, 0, 0.14, p - 0.02, p + 0.02);
  f.suave('blanco', 0.02, W - 0.02, 0.26, 0.5, 0.05, D - 0.02, 0.05).suave('tela', -0.012, W + 0.012, 0.33, 0.56, D * 0.38, D + 0.005, 0.045).suave('blanco', -0.01, W + 0.01, 0.4, 0.572, D * 0.32, D * 0.43, 0.03);
  for (const k of [0, 1]) { const a = W * 0.04 + k * W * 0.47; f.suave('blanco', a, a + W * 0.45, 0.48, 0.62, 0.09, 0.5, 0.065); } f.suave('tela', W * 0.3, W * 0.7, 0.55, 0.7, 0.36, 0.52, 0.06, 0.86);
}
function sofa(f: Marco, plazas: number) {
  const W = f.ancho, D = f.prof, b = 0.15, w = (W - 2 * b) / plazas;
  for (const a of [0.08, W - 0.08]) for (const p of [0.08, D - 0.08]) f.caja('bajo', a - 0.02, a + 0.02, 0, 0.12, p - 0.02, p + 0.02);
  f.suave('tela', 0.02, W - 0.02, 0.11, 0.3, 0.02, D - 0.02, 0.03).suave('tela', 0, W, 0.2, 0.74, 0, 0.2, 0.05); for (const a of [0, W - b]) f.suave('tela', a, a + b, 0.12, 0.58, 0.01, D, 0.045);
  for (let i = 0; i < plazas; i++) { const a = b + i * w; f.suave('tela', a + 0.004, a + w - 0.004, 0.28, 0.45, 0.16, D + 0.01, 0.045, 1.04).suave('tela', a + 0.012, a + w - 0.012, 0.42, 0.82, 0.13, 0.31, 0.07, 1.02); }
}
function banqueta(f: Marco) {
  const W = f.ancho, D = f.prof, c = W / 2, p = D / 2; f.disco('bajo', c, 0.62, 0.655, p, 0.165, 0.17); for (const s of [-1, 1]) for (const t of [-1, 1]) f.cano('metal', [c + s * 0.145, 0, p + t * 0.145], [c + s * 0.09, 0.62, p + t * 0.09], 0.009);
  f.pieza('metal', new TorusGeometry(0.17, 0.007, 6, 24), new Matrix4().makeRotationX(Math.PI / 2).setPosition(f.punto(c, 0.24, p)));
}
function ratona(f: Marco) { const W = f.ancho, D = f.prof, c = W / 2, p = D / 2; f.disco('bajo', c, 0.34, 0.37, p, D / 2 - 0.01, D / 2, W / D, 1, 40); for (const s of [-1, 1]) for (const t of [-1, 1]) f.cano('metal', [c + s * W * 0.3, 0, p + t * D * 0.26], [c + s * W * 0.24, 0.34, p + t * D * 0.2], 0.01); }
function tv(f: Marco, altos: Marco) { const W = f.ancho, D = f.prof; f.caja('sombra', 0.03, W - 0.03, 0, 0.1, 0.02, D - 0.05).caja('bajo', 0, W, 0.1, 0.48, 0, D - 0.022); frentes(f, 'bajo', 0, W, 0.1, 0.46, D - 0.02, 0.75); altos.suave('oscuro', W / 2 - 0.62, W / 2 + 0.62, 0.8, 1.5, 0.02, 0.055, 0.006, 0.3); }

export const amueblar: Amueblador = (n, m: ModuloResuelto, op) => {
  const d = distribucion(m.distribucion), X = m.largo / 2, Z = m.ancho / 2, huecos = d.muebles.filter((q) => q.tipo === 'bacha-cocina');
  for (const q of d.muebles) {
    const nodo = q.fijo ? n : op.suelto, f = new Marco(nodo, q, X, Z), alto = f.en(op.altos);
    switch (q.tipo) {
      case 'bajo-mesada': bajoMesada(f, huecos, q.dato?.frente ?? (q.mira === 's' || q.mira === 'n' ? [q.x0, q.x1] : [q.z0, q.z1]), q.dato?.cajones); break;
      case 'peninsula': peninsula(f); break;
      case 'bacha-cocina': bacha(f); break;
      case 'cocina': cocina(f); break;
      case 'heladera': heladera(f); break;
      case 'alacena': if (op.alacenas) alacena(alto); break;
      case 'placard': placard(f); break;
      case 'ducha': ducha(f, alto); break;
      case 'vanitory': vanitory(f, alto); break;
      case 'inodoro': inodoro(f, false); break;
      case 'bide': inodoro(f, true); break;
      case 'cama': cama(f); break;
      case 'sofa': sofa(f, 3); break;
      case 'sillon': sofa(f, 1); break;
      case 'banqueta': banqueta(f); break;
      case 'mesa-ratona': ratona(f); break;
      case 'mueble-tv': tv(f, alto); break;
    }
    // Sombra de contacto: apoya el mueble en el piso aun con la cámara en movimiento.
    if (!q.apoyado && q.tipo !== 'ducha') f.contacto(0.1);
  }
  const t = op.techo, h = CIELO - PISO;
  for (const l of d.luces) {
    const f = new Marco(t, { id: '', tipo: 'banqueta', mira: 's', fijo: true, x0: l.x, x1: l.x, z0: l.z, z1: l.z }, X, Z);
    if (l.tipo === 'plafon') f.disco('blanco', 0, h - 0.035, h, 0, 0.16).disco('lampara', 0, h - 0.039, h - 0.034, 0, 0.145);
    else for (const a of [-0.45, 0.45]) { const g = f; g.caja('metal', -0.003, 0.003, 1.78, h, a - 0.003, a + 0.003).disco('metal', 0, 1.62, 1.8, a, 0.13, 0.035).disco('lampara', 0, 1.615, 1.622, a, 0.115).disco('metal', 0, h - 0.02, h, a, 0.05); }
  }
};
