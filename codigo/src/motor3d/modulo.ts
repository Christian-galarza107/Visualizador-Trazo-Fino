/**
 * Geometría de prueba de un módulo, generada desde el catálogo y la composición. PROTOTIPO: no es un modelo validado.
 * Marco local centrado en planta; y = 0 es la base del módulo. Los nodos llevan nombres fijos (ver docs/MODELOS_3D.md).
 */
import { BoxGeometry, Group, Matrix4, Mesh, PlaneGeometry, type Material } from 'three';
import { distribucion, OBRA, type Mueble, type Muro, type Zona } from '../catalogo';
import { MUROS, type AberturaResuelta, type ModuloResuelto } from '../reglas/composicion';
import { largoMuro } from '../reglas/geometria';
import { murosMacizos } from '../reglas/plano';
import { azar } from './azar';
import { Lote, type Cara, type Veta } from './lote';
import type { Ranura } from './materiales';

export const PISO = OBRA.piso.valor;
export const CIELO = PISO + OBRA.interior.valor;
/** Alturas de corte sobre el piso para mirar adentro: muros enteros o a media altura. */
export const CORTE = { alto: OBRA.interior.valor - 0.012, bajo: 1.1 };
const ESPESOR = OBRA.muro.valor, PIEL = 0.03;
/** El techo libre baja hacia el contrafrente, como en las vistas del plano M; el frente y los costados lo tapan. */
const CAIDA = 0.22;

export interface Acabados { revestimiento: 'chapa' | 'tabla'; frente: 'chapa' | 'tabla' }
export interface OpcionesModulo extends Acabados {
  piso: 'tabla' | 'ceramico'; cielo: 'tabla' | 'liso'; alacenas: boolean;
  /** Muros y aberturas en nodos separados, con tapas de corte: solo hace falta para mirar adentro. */
  abrible: boolean;
  /** Mobiliario detallado; llega con la carga diferida del interior. Sin él se dibujan volúmenes simples. */
  amueblar?: Amueblador;
}
export type Amueblador = (n: Nodo, m: ModuloResuelto, op: { alacenas: boolean; suelto: Nodo; altos: Nodo; techo: Nodo }) => void;
export type Mats = Record<Ranura, Material>;

/** Un lote por ranura dentro de un nodo. */
export class Nodo {
  private l = new Map<Ranura, Lote>();
  de(r: Ranura): Lote { let x = this.l.get(r); if (!x) this.l.set(r, (x = new Lote())); return x; }
  grupo(nombre: string, mats: Mats, g = new Group()): Group {
    g.name = nombre;
    for (const [r, l] of this.l) if (!l.vacio) {
      const m = l.malla(mats[r], r !== 'vidrio' && r !== 'lampara' && r !== 'cortina' && r !== 'contacto' && r !== 'poche');
      m.name = `${nombre}:${r}`; if (r === 'vidrio') { m.receiveShadow = false; m.renderOrder = 2; } if (r === 'contacto') m.renderOrder = 1;
      g.add(m);
    }
    return g;
  }
}

function restar(a: number, b: number, huecos: [number, number][]): [number, number][] {
  let r: [number, number][] = [[a, b]];
  for (const [s, e] of huecos) r = r.flatMap(([p, q]) => (e <= p || s >= q ? [[p, q]] : [[p, s], [e, q]].filter(([x, y]) => y! - x! > 0.002)) as [number, number][]);
  return r;
}

export function construirModulo(m: ModuloResuelto, ac: OpcionesModulo, mats: Mats): Group {
  const raiz = new Group();
  const L = m.largo, W = m.ancho, H = m.alto, X = L / 2, Z = W / 2;
  const d = distribucion(m.distribucion);
  const rnd = azar(m.id.charCodeAt(0) * 7919 + L * 13);

  const HACIA_ADENTRO: Record<Muro, Cara> = { frente: [0, 0, -1], fondo: [0, 0, 1], izq: [1, 0, 0], der: [-1, 0, 0] };
  /** Caja sobre un muro: s a lo largo, h en altura, p en profundidad desde la cara exterior hacia adentro. */
  const enMuro = (l: Lote, w: Muro, s0: number, s1: number, h0: number, h1: number, p0: number, p1: number, tono = 1, du = 0, dv = 0, solo?: Cara, veta?: Veta) => {
    if (w === 'frente') l.caja(s0 - X, s1 - X, h0, h1, Z - p1, Z - p0, tono, du, dv, solo, veta);
    else if (w === 'fondo') l.caja(s0 - X, s1 - X, h0, h1, -Z + p0, -Z + p1, tono, du, dv, solo, veta);
    else if (w === 'izq') l.caja(-X + p0, -X + p1, h0, h1, s0 - Z, s1 - Z, tono, du, dv, solo, veta);
    else l.caja(X - p1, X - p0, h0, h1, s0 - Z, s1 - Z, tono, du, dv, solo, veta);
  };
  const veta = () => ({ tabla: Math.floor(rnd() * 8), fu: rnd() > 0.5, fv: rnd() > 0.5 });
  const remate: Ranura = ac.revestimiento === 'tabla' ? 'metal' : 'revestimiento';
  const vano = (a: AberturaResuelta): [number, number] => [PISO + a.antepecho, PISO + a.dintel];

  // --- piso, base y cubierta
  const piso = new Nodo();
  piso.de('sombra').caja(-X + 0.06, X - 0.06, 0, PISO - 0.02, -Z + 0.06, Z - 0.06);
  if (ac.piso === 'ceramico') piso.de('piso').caja(-X + ESPESOR, X - ESPESOR, PISO - 0.02, PISO, -Z + ESPESOR, Z - ESPESOR, 1, X - ESPESOR, Z - ESPESOR, [0, 1, 0]);
  else for (let z = -Z + ESPESOR, k = 0; z < Z - ESPESOR - 0.01; z += 0.14, k++) {
    const z1 = Math.min(z + 0.1385, Z - ESPESOR);
    for (let x = -X + ESPESOR - (k % 3) * 0.6; x < X - ESPESOR; x += 1.8) piso.de('piso').caja(Math.max(x, -X + ESPESOR), Math.min(x + 1.798, X - ESPESOR), PISO - 0.02, PISO, z, z1, 0.88 + rnd() * 0.2, 0, 0, [0, 1, 0], { ...veta(), eje: 0, ancho: 2, borde: z, base: x });
  }
  raiz.add(piso.grupo('piso', mats));

  const estr = new Nodo();
  if (m.nivel === 0) {
    const y0 = -OBRA.zocalo.valor;
    estr.de('sombra').caja(-X + 0.42, X - 0.42, y0, 0, -Z + 0.42, Z - 0.42);
    estr.de('metal').caja(-X + 0.06, X - 0.06, -0.15, 0, -Z + 0.05, -Z + 0.15); estr.de('metal').caja(-X + 0.06, X - 0.06, -0.15, 0, Z - 0.15, Z - 0.05);
    for (let i = 0; i < d.pilotes; i++) for (const z of [-Z + 0.15, Z - 0.15]) { const x = -X + 0.15 + ((L - 0.3) * i) / (d.pilotes - 1); estr.de('hormigon').caja(x - 0.15, x + 0.15, y0, 0, z - 0.15, z + 0.15); }
    raiz.add(estr.grupo('estructura', mats));
  }

  const cub = new Nodo();
  if (ac.cielo === 'tabla') for (let z = -Z + ESPESOR, k = 0; z < Z - ESPESOR - 0.01; z += 0.14, k++) { const z1 = Math.min(z + 0.137, Z - ESPESOR), x0 = -X + ESPESOR - 0.01; for (let x = x0 - (k % 2) * 1.4; x < X - ESPESOR; x += 2.8) cub.de('cielorraso').caja(Math.max(x, x0), Math.min(x + 2.797, X - ESPESOR + 0.01), CIELO, CIELO + 0.02, z, z1, 0.9 + rnd() * 0.16, 0, 0, [0, -1, 0], { ...veta(), eje: 0, ancho: 2, borde: z, base: x }); }
  cub.de(ac.cielo === 'tabla' ? 'sombra' : 'cielorraso').caja(-X + ESPESOR - 0.01, X - ESPESOR + 0.01, CIELO + (ac.cielo === 'tabla' ? 0.004 : 0), CIELO + 0.05, -Z + ESPESOR - 0.01, Z - ESPESOR + 0.01, 1, 0, 0, [0, -1, 0]);
  if (m.cubierto) {
    cub.de('cubierta').caja(-X + 0.05, X - 0.05, H - 0.1, H - 0.05, -Z + 0.05, Z - 0.05);
  } else {
    // Cara interior del parapeto
    for (const [x0, x1, z0, z1] of [[-X + ESPESOR - 0.002, -X + ESPESOR + 0.012, -Z, Z - ESPESOR], [X - ESPESOR - 0.012, X - ESPESOR + 0.002, -Z, Z - ESPESOR], [-X + ESPESOR, X - ESPESOR, Z - ESPESOR - 0.012, Z - ESPESOR + 0.002]] as const) cub.de('metal').caja(x0, x1, H - 0.34, H - 0.09, z0, z1);
    // Chapa con pendiente hacia el contrafrente, detrás del parapeto, y canaleta
    const y1 = H - 0.1, y0 = H - CAIDA, largo = W + 0.02, ang = Math.atan2(y1 - y0, W), pieza = (r: Ranura, ancho: number, alto: number, x: number, dy: number) => { const g = new BoxGeometry(ancho, alto, largo); cub.de(r).pieza(g, new Matrix4().makeRotationX(-ang).setPosition(x, (y0 + y1) / 2 + dy, -0.05)); g.dispose(); };
    pieza('cubierta', L - 0.16, 0.04, 0, -0.02);
    for (let x = -X + 0.28; x < X - 0.1; x += 0.5) pieza('cubierta', 0.03, 0.03, x, 0.012);
    cub.de('metal').caja(-X + 0.12, X - 0.12, H - CAIDA - 0.1, H - CAIDA - 0.02, -Z - 0.11, -Z);
  }

  // --- muros
  const todas = new Nodo();
  for (const w of MUROS) {
    // Al mirar adentro cada muro lleva sus aberturas, para poder quitarlo entero.
    const n = new Nodo(), abert = ac.abrible ? n : todas, H = w === 'fondo' && !m.cubierto ? m.alto - CAIDA : m.alto, lm = largoMuro(m, w), lado = w === 'izq' || w === 'der';
    const ab = m.aberturas.filter((a) => a.muro === w).sort((a, b) => a.desde - b.desde);
    const ranura: Ranura = w === 'frente' ? 'frente' : 'revestimiento';
    const acabado = w === 'frente' ? ac.frente : ac.revestimiento;
    const s0 = lado ? ESPESOR : PIEL, s1 = lado ? lm - ESPESOR : lm - PIEL;

    // núcleo: tramos macizos entre vanos
    const cortes = [s0, ...ab.flatMap((a) => [a.desde, a.hasta]), s1];
    for (let i = 0; i < cortes.length; i += 2) enMuro(n.de('interior'), w, cortes[i]! - (i ? 0.003 : 0), cortes[i + 1]! + (i < cortes.length - 2 ? 0.003 : 0), 0, H - 0.1, 0.048, ESPESOR, 1, 0, 0, HACIA_ADENTRO[w]);
    for (const a of ab) {
      const [h0, h1] = vano(a);
      enMuro(n.de('interior'), w, a.desde, a.hasta, 0, h0, 0.048, ESPESOR, 1, 0, 0, HACIA_ADENTRO[w]);
      enMuro(n.de('interior'), w, a.desde, a.hasta, h1, H - 0.1, 0.048, ESPESOR, 1, 0, 0, HACIA_ADENTRO[w]);
    }

    // plano oscuro continuo detrás de la piel: tapa las juntas
    const fondo = n.de('sombra');
    for (let i = 0; i < cortes.length; i += 2) enMuro(fondo, w, cortes[i]! - (i ? 0.02 : 0), cortes[i + 1]! + (i < cortes.length - 2 ? 0.02 : 0), 0, H - 0.1, 0.026, 0.05);
    for (const a of ab) { const [h0, h1] = vano(a); enMuro(fondo, w, a.desde - 0.02, a.hasta + 0.02, 0, h0, 0.026, 0.05); enMuro(fondo, w, a.desde - 0.02, a.hasta + 0.02, h1, H - 0.1, 0.026, 0.05); }

    // piel: solo donde el muro está expuesto
    const libres = restar(lado ? PIEL : 0, lado ? lm - PIEL : lm, m.compartidos[w]);
    const alturas = (a: number, b: number): [number, number][] => restar(0, H - 0.04, ab.filter((x) => x.desde < b - 0.004 && x.hasta > a + 0.004).map(vano));
    for (const [a, b] of libres) {
      const corte = (p: number, q: number) => [p, ...ab.flatMap((x) => [x.desde, x.hasta]).filter((x) => x > p && x < q), q];
      if (acabado === 'chapa') {
        // Paneles de junta alzada: bandeja lisa, pie de la junta y nervio.
        const c = Math.max(1, Math.round((b - a) / 0.42)), paso = (b - a) / c;
        for (let i = 0; i < c; i++) {
          const tono = 0.955 + rnd() * 0.09, du = rnd() * 3, dv = rnd() * 3, t = corte(a + i * paso, a + (i + 1) * paso);
          for (let k = 0; k < t.length - 1; k++) for (const [h0, h1] of alturas(t[k]!, t[k + 1]!)) enMuro(n.de(ranura), w, t[k]! - (k ? 0.003 : 0), t[k + 1]! + (k < t.length - 2 ? 0.003 : 0), h0, h1, 0.016, PIEL + 0.001, tono, du, dv);
        }
        for (let i = 0; i <= c; i++) {
          const s = Math.min(b - 0.016, Math.max(a + 0.016, a + i * paso));
          for (const [m0, p0, p1] of [[0.016, 0.01, 0.017], [0.0055, -0.014, 0.012]] as const) for (const [h0, h1] of alturas(s - m0, s + m0)) enMuro(n.de(ranura), w, s - m0, s + m0, h0, h1, p0, p1);
        }
      } else {
        for (const [h0, h1] of [[0, H - 0.04]] as const) { const t = corte(a, b); for (let k = 0; k < t.length - 1; k++) for (const [p, q] of alturas(t[k]!, t[k + 1]!)) enMuro(n.de('sombra'), w, t[k]! - (k ? 0.003 : 0), t[k + 1]! + (k < t.length - 2 ? 0.003 : 0), Math.max(p, h0), Math.min(q, h1), 0.018, PIEL + 0.001); }
        const c = Math.max(1, Math.round((b - a) / 0.142)), paso = (b - a) / c;
        for (let i = 0; i < c; i++) {
          const p = a + i * paso + 0.003, q = a + (i + 1) * paso - 0.003, tono = 0.84 + rnd() * 0.3, prof = rnd() * 0.0025, t = corte(p, q);
          const v: Veta = { ...veta(), eje: 1, ancho: lado ? 2 : 0, borde: p - (lado ? Z : X), base: 0 };
          for (let k = 0; k < t.length - 1; k++) for (const [h0, h1] of alturas(t[k]!, t[k + 1]!)) enMuro(n.de(ranura), w, t[k]!, t[k + 1]!, h0, h1, prof, 0.02, tono, 0, 0, undefined, v);
        }
      }
      // Remates: babeta superior y zócalo de arranque
      const e0 = a - (a === 0 || a === PIEL ? 0.03 : 0), e1 = b + (b >= lm - PIEL ? 0.03 : 0);
      enMuro(n.de(remate), w, e0, e1, H - 0.1, H, -0.03, 0.09);
      for (const [h0, h1] of alturas(a, b).filter(([h]) => h === 0).slice(0, 1)) if (h1 > 0.05) { const t = corte(a, b); for (let k = 0; k < t.length - 1; k++) if (alturas(t[k]!, t[k + 1]!)[0]?.[0] === 0) enMuro(n.de(remate), w, t[k]!, t[k + 1]!, h0 - 0.02, h0 + 0.03, -0.022, 0.02); }
    }
    for (const q of d.revestidos) if (q.en === ESPESOR && ((q.cara === 's' && w === 'fondo') || (q.cara === 'e' && w === 'izq'))) revestir(n, q, X, Z);
    // Zócalo interior
    for (const { muro, zona } of murosMacizos(m, 0.05)) if (muro === w) { const [a, b] = lado ? [zona.z0, zona.z1] : [Math.max(ESPESOR, zona.x0), Math.min(lm - ESPESOR, zona.x1)]; enMuro(n.de('blanco'), w, a, b, PISO, PISO + 0.07, ESPESOR - 0.002, ESPESOR + 0.012); }
    const pared = new Group(); raiz.add(pared); const cerrar = () => n.grupo(`muro_${w}`, mats, pared);
    if (!ac.abrible) cerrar();

    // --- aberturas
    for (const a of ab) {
      const [h0, h1] = vano(a), s = a.desde, e = a.hasta, c = abert.de('carpinteria'), t = 0.045;
      if (a.clase === 'paso') { for (const [p, q] of [[s, s + 0.03], [e - 0.03, e]] as const) enMuro(abert.de('mueble'), w, p, q, PISO, h1, 0, ESPESOR); enMuro(abert.de('mueble'), w, s, e, h1 - 0.03, h1, 0, ESPESOR); enMuro(abert.de('mueble'), w, s, e, 0, PISO, 0, ESPESOR); continue; }
      const f0 = -0.012, f1 = ESPESOR + 0.012, abajo = h0 > PISO;
      // Marco, contramarco exterior fino y umbral o alféizar con vuelo
      enMuro(c, w, s, s + t, h0, h1, f0, f1); enMuro(c, w, e - t, e, h0, h1, f0, f1);
      enMuro(c, w, s, e, h1 - t, h1, f0, f1); enMuro(c, w, s, e, h0, h0 + (abajo ? t : 0.02), f0, f1);
      enMuro(c, w, s - 0.012, s + 0.012, h0 - (abajo ? 0.012 : 0), h1 + 0.012, -0.028, 0.02); enMuro(c, w, e - 0.012, e + 0.012, h0 - (abajo ? 0.012 : 0), h1 + 0.012, -0.028, 0.02);
      enMuro(c, w, s - 0.012, e + 0.012, h1 - 0.012, h1 + 0.012, -0.034, 0.02); if (abajo) enMuro(c, w, s - 0.02, e + 0.02, h0 - 0.018, h0 + 0.004, -0.055, 0.03);
      const goma = abert.de('sombra');
      if (a.clase === 'puerta') {
        const p0 = s + t + 0.004, p1 = e - t - 0.004, z0 = h0 + 0.024, z1 = h1 - t - 0.004;
        enMuro(goma, w, s + t, e - t, h0 + 0.02, h1 - t, 0.075, 0.095);
        enMuro(c, w, p0, p1 - 0.29, z0, z1, 0.045, 0.09); enMuro(c, w, p1 - 0.11, p1, z0, z1, 0.045, 0.09); enMuro(c, w, p1 - 0.29, p1 - 0.11, z0, z0 + 0.16, 0.045, 0.09); enMuro(c, w, p1 - 0.29, p1 - 0.11, z1 - 0.16, z1, 0.045, 0.09);
        enMuro(abert.de('vidrio'), w, p1 - 0.29, p1 - 0.11, z0 + 0.16, z1 - 0.16, 0.06, 0.066);
        for (const k of [0.25, 0.5, 0.75]) enMuro(goma, w, p0, p1 - 0.29, z0 + (z1 - z0) * k - 0.002, z0 + (z1 - z0) * k + 0.002, 0.0445, 0.046);
        enMuro(abert.de('metal'), w, p0 + 0.07, p0 + 0.092, h0 + 0.6, h0 + 1.6, -0.012, 0.01); for (const k of [0.7, 1.5]) enMuro(abert.de('metal'), w, p0 + 0.074, p0 + 0.088, h0 + k, h0 + k + 0.02, 0.01, 0.046);
        // Aplique exterior: luz de cortesía junto a la entrada
        const sa = s - 0.2; if (sa > 0.1) { enMuro(abert.de('metal'), w, sa - 0.035, sa + 0.035, h0 + 1.72, h0 + 1.94, -0.075, 0); enMuro(abert.de('lampara'), w, sa - 0.027, sa + 0.027, h0 + 1.712, h0 + 1.7205, -0.068, -0.01); }
        continue;
      }
      const corr = a.clase === 'corrediza', hojas = Math.max(1, Math.round((e - s) / (corr ? 1.35 : 1.05))), z0 = h0 + (abajo ? t : 0.02), z1 = h1 - t, ph = corr ? 0.055 : 0.042, sol = corr ? 0.03 : 0, ah = (e - s - 2 * t + sol * (hojas - 1)) / hojas;
      for (let i = 0; i < hojas; i++) {
        // Hojas en dos rieles: cada una con su perfil, burlete y vidrio
        const a0 = s + t + i * (ah - sol), a1 = a0 + ah, d = corr ? 0.04 + (i % 2) * 0.042 : 0.05, d1 = d + 0.036;
        enMuro(c, w, a0, a0 + ph, z0, z1, d, d1); enMuro(c, w, a1 - ph, a1, z0, z1, d, d1); enMuro(c, w, a0 + ph, a1 - ph, z1 - ph, z1, d, d1); enMuro(c, w, a0 + ph, a1 - ph, z0, z0 + ph + (corr ? 0.02 : 0), d, d1);
        const v0 = z0 + ph + (corr ? 0.02 : 0), v1 = z1 - ph, g = 0.007;
        for (const [q0, q1, r0, r1] of [[a0 + ph, a0 + ph + g, v0, v1], [a1 - ph - g, a1 - ph, v0, v1], [a0 + ph, a1 - ph, v0, v0 + g], [a0 + ph, a1 - ph, v1 - g, v1]] as const) enMuro(goma, w, q0, q1, r0, r1, d + 0.006, d + 0.026);
        enMuro(abert.de('vidrio'), w, a0 + ph, a1 - ph, v0, v1, d + 0.014, d + 0.02);
        if (corr && (i === 0 || i === hojas - 1)) { const m0 = i ? a0 + 0.02 : a1 - 0.034; enMuro(abert.de('metal'), w, m0, m0 + 0.014, h0 + 0.95, h0 + 1.2, d - 0.018, d); }
      }
      if (a.baranda) { enMuro(abert.de('vidrio'), w, s, e, PISO, PISO + 1, -0.06, -0.05); enMuro(c, w, s, e, PISO + 1, PISO + 1.03, -0.075, -0.035); }
      if (a.clase === 'corrediza') for (const [ini, dir] of [[s + 0.1, 1], [e - 0.1, -1]] as const) cortina(abert.de('cortina'), enMuroPunto(w, X, Z), ini, dir, h1 + 0.1);
    }
    if (ac.abrible) cerrar();
  }
  // cantoneras
  const cant = new Nodo();
  for (const [w, s] of [['frente', 0], ['frente', L], ['fondo', 0], ['fondo', L]] as const) {
    const otro: Muro = s === 0 ? 'izq' : 'der', zz = w === 'frente' ? W : 0, c = ac.abrible ? new Nodo() : cant;
    const tapado = m.compartidos[w].some(([a, b]) => s >= a - 0.01 && s <= b + 0.01) || m.compartidos[otro].some(([a, b]) => zz >= a - 0.01 && zz <= b + 0.01);
    // Junta a la vista donde se arriman dos módulos: la unión real todavía no está definida.
    if (tapado) enMuro(c.de('metal'), w, s === 0 ? -0.012 : L - 0.012, s === 0 ? 0.012 : L + 0.012, 0, H - 0.1, -0.004, 0.02);
    else enMuro(c.de(remate), w, s === 0 ? -0.006 : L - 0.045, s === 0 ? 0.045 : L + 0.006, 0, H - 0.1, -0.006, 0.045);
    if (ac.abrible) raiz.add(c.grupo(`esquina_${w}_${otro}`, mats));
  }
  if (!ac.abrible) { raiz.add(cant.grupo('cantoneras', mats)); raiz.add(todas.grupo('aberturas', mats)); }

  const tab = new Nodo();
  const tabique = (q: Zona, y0: number, y1: number) => tab.de('interior').caja(q.x0 - X, q.x1 - X, y0, y1, q.z0 - Z, q.z1 - Z);
  for (const q of d.tabiques) { tabique(q, PISO, CIELO); if (q.x1 - q.x0 > 0.06 && q.z1 - q.z0 > 0.06) tab.de('blanco').caja(q.x0 - X - 0.012, q.x1 - X + 0.012, PISO, PISO + 0.07, q.z0 - Z - (q.z0 > ESPESOR + 0.01 ? 0.012 : 0), q.z1 - Z + 0.012); }
  for (const p of d.puertas) puertaInterior(tab, p, tabique, X, Z);
  for (const q of d.revestidos) if (q.en !== ESPESOR || q.cara === 'n' || q.cara === 'o') revestir(tab, q, X, Z);
  raiz.add(tab.grupo('tabiques', mats));

  // `altos`: lo que cuelga por encima del corte bajo
  const eq = new Nodo(), suelto = new Nodo(), altos = new Nodo();
  if (ac.amueblar) ac.amueblar(eq, m, { alacenas: ac.alacenas, suelto, altos, techo: cub }); else for (const q of d.muebles) if (q.tipo !== 'alacena' || ac.alacenas) volumen(q.fijo ? eq : suelto, q, X, Z);
  raiz.add(cub.grupo('cubierta', mats), eq.grupo('equipamiento', mats), altos.grupo('altos', mats), suelto.grupo('mobiliario', mats));

  if (ac.abrible) {
    // Tapas oscuras de los muros cortados y muro bajo que reemplaza al que queda delante de la cámara
    for (const w of [...MUROS, null]) {
      const pared = raiz.getObjectByName(w ? `muro_${w}` : 'tabiques') as Group;
      for (const [k, h] of Object.entries(CORTE)) {
        const c = new Nodo(), y = PISO + h, zonas = w ? murosMacizos(m, k === 'alto' ? 99 : h).filter((q) => q.muro === w).map((q) => q.zona) : [...d.tabiques, ...(k === 'alto' ? d.puertas : [])];
        for (const q of zonas) c.de('poche').caja(q.x0 - X, q.x1 - X, y - 0.012, y, q.z0 - Z, q.z1 - Z, 1, 0, 0, [0, 1, 0]);
        const g = c.grupo(`corte_${k}`, mats); g.visible = false; pared.add(g);
      }
      if (!w) continue;
      const c = new Nodo(); for (const { muro, zona: q } of murosMacizos(m, 0.05)) if (muro === w) c.de('poche').caja(q.x0 - X, q.x1 - X, 0, PISO + 0.07, q.z0 - Z, q.z1 - Z); const g = c.grupo(`bajo_${w}`, mats); g.visible = false; raiz.add(g);
    }
  }

  raiz.position.set(m.x, m.y, m.z);
  raiz.rotation.y = (m.giro * Math.PI) / 180;
  return raiz;
}

type Punto = (s: number, p: number) => [number, number];
function enMuroPunto(w: Muro, X: number, Z: number): Punto {
  return (s, p) => (w === 'frente' ? [s - X, Z - p] : w === 'fondo' ? [s - X, -Z + p] : w === 'izq' ? [-X + p, s - Z] : [X - p, s - Z]);
}
function cortina(l: Lote, en: Punto, inicio: number, dir: 1 | -1, alto: number) {
  const n = 26, g = new PlaneGeometry(1, 1, n, 1), pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5, [x, z] = en(inicio + dir * u * 0.42, 0.24 + 0.032 * Math.sin(u * Math.PI * 12));
    pos.setXYZ(i, x, PISO + 0.01 + (pos.getY(i) + 0.5) * (alto - PISO), z);
  }
  g.computeVertexNormals(); l.pieza(g, new Matrix4()); g.dispose();
}

function revestir(n: Nodo, q: { cara: string; en: number; desde: number; hasta: number; h0: number; h1: number }, X: number, Z: number) {
  const e = 0.008, l = n.de('ceramica'), y0 = PISO + q.h0, y1 = PISO + q.h1;
  if (q.cara === 's') l.caja(q.desde - X, q.hasta - X, y0, y1, q.en - Z, q.en + e - Z); else if (q.cara === 'n') l.caja(q.desde - X, q.hasta - X, y0, y1, q.en - e - Z, q.en - Z);
  else if (q.cara === 'e') l.caja(q.en - X, q.en + e - X, y0, y1, q.desde - Z, q.hasta - Z); else l.caja(q.en - e - X, q.en - X, y0, y1, q.desde - Z, q.hasta - Z);
}

/** Dintel, marco y hoja abierta en la posición que dibuja el plano. */
function puertaInterior(n: Nodo, p: Zona & { dintel: number; bisagra?: [number, number]; hoja?: [number, number] }, tabique: (q: Zona, y0: number, y1: number) => void, X: number, Z: number) {
  const y = PISO + p.dintel, enX = p.x1 - p.x0 > p.z1 - p.z0, t = 0.03, v = 0.012, b = n.de('blanco');
  tabique(p, y, CIELO);
  const c = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => b.caja(x0 - X, x1 - X, y0, y1, z0 - Z, z1 - Z);
  if (enX) { c(p.x0, p.x0 + t, PISO, y, p.z0 - v, p.z1 + v); c(p.x1 - t, p.x1, PISO, y, p.z0 - v, p.z1 + v); c(p.x0, p.x1, y - t, y, p.z0 - v, p.z1 + v); }
  else { c(p.x0 - v, p.x1 + v, PISO, y, p.z0, p.z0 + t); c(p.x0 - v, p.x1 + v, PISO, y, p.z1 - t, p.z1); c(p.x0 - v, p.x1 + v, y - t, y, p.z0, p.z1); }
  if (!p.bisagra || !p.hoja) return;
  const [bx, bz] = p.bisagra, [hx, hz] = p.hoja, e = 0.018, x0 = Math.min(bx, hx), x1 = Math.max(bx, hx), z0 = Math.min(bz, hz), z1 = Math.max(bz, hz), ho = x1 - x0 > z1 - z0;
  c(x0 - (ho ? 0 : e), x1 + (ho ? 0 : e), PISO + 0.008, y - t - 0.004, z0 - (ho ? e : 0), z1 + (ho ? e : 0));
  const m = n.de('griferia'), mx = hx + Math.sign(bx - hx) * 0.07, mz = hz + Math.sign(bz - hz) * 0.07, g = 0.05;
  for (const s of [-1, 1]) if (ho) { m.caja(mx - 0.012 - X, mx + 0.012 - X, PISO + 1, PISO + 1.024, z0 + s * (e + 0.02) - 0.022 - Z, z0 + s * (e + 0.02) + 0.022 - Z); m.caja(mx - 0.012 - X, mx + 0.11 - X, PISO + 1, PISO + 1.02, z0 + s * g - 0.008 - Z, z0 + s * g + 0.008 - Z); }
  else { m.caja(x0 + s * (e + 0.02) - 0.022 - X, x0 + s * (e + 0.02) + 0.022 - X, PISO + 1, PISO + 1.024, mz - 0.012 - Z, mz + 0.012 - Z); m.caja(x0 + s * g - 0.008 - X, x0 + s * g + 0.008 - X, PISO + 1, PISO + 1.02, mz - 0.012 - Z, mz + 0.11 - Z); }
}

/** Volumen simple de cada mueble: lo que alcanza para verlo por la ventana desde el jardín. */
function volumen(n: Nodo, q: Mueble, X: number, Z: number) {
  const c = (r: Ranura, y0: number, y1: number, k = 0) => n.de(r).caja(q.x0 + k - X, q.x1 - k - X, PISO + y0, PISO + y1, q.z0 + k - Z, q.z1 - k - Z);
  switch (q.tipo) {
    case 'cama': c('bajo', 0.08, 0.3); c('blanco', 0.3, 0.5, 0.02); c('tela', 0.5, 0.56, 0.01); break;
    case 'placard': c('bajo', 0, 2.4); break;
    case 'bajo-mesada': c('bajo', 0.1, 0.87, 0.02); c('mesada', 0.87, 0.9); break;
    case 'peninsula': c('mesada', 0.86, 0.9); c('bajo', 0.1, 0.86, 0.14); break;
    case 'cocina': c('electro', 0.1, 0.915); break;
    case 'heladera': c('electro', 0.02, 1.75); break;
    case 'alacena': c('alacena', 1.5, 2.15); break;
    case 'ducha': c('loza', 0, 0.05); break;
    case 'vanitory': c('bajo', 0.32, 0.8); c('mesada', 0.8, 0.83); break;
    case 'inodoro': case 'bide': c('loza', 0, 0.4, 0.04); break;
    case 'banqueta': c('bajo', 0.6, 0.65); break;
    case 'sofa': case 'sillon': c('tela', 0.1, 0.44); break;
    case 'mesa-ratona': c('bajo', 0.34, 0.38, 0.05); break;
    case 'mueble-tv': c('bajo', 0.1, 0.48); break;
    case 'bacha-cocina': break;
  }
}

export function liberarGrupo(g: Group) { g.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); }); }
