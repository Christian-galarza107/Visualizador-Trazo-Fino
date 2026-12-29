/**
 * Biblioteca de materiales PBR por "ranura". Los modelos (generados o GLB) solo nombran la ranura; el color y el
 * acabado salen del catálogo. Así se cambia un revestimiento sin tocar la geometría.
 */
import { AddEquation, Color, CustomBlending, DoubleSide, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, Vector2, type Plane, type Texture } from 'three';
import { terminacion, terminacionInterior, type GrupoInterior, type Terminacion } from '../catalogo';
import type { TexturasInterior } from './interior/texturas';
import { calculada, MEDIA_MADERA, type Texturas } from './texturas';

export const RANURAS = ['revestimiento', 'frente', 'carpinteria', 'vidrio', 'interior', 'piso', 'deck', 'cubierta', 'hormigon', 'sombra', 'tela', 'mueble', 'blanco', 'oscuro', 'cortina', 'lampara', 'metal',
  'cielorraso', 'ceramica', 'bajo', 'alacena', 'mesada', 'loza', 'griferia', 'electro', 'espejo', 'poche', 'contacto'] as const;
export type Ranura = (typeof RANURAS)[number];
export interface Exterior { revestimiento: string; frente: string; carpinteria: string }
export type Interior = Record<GrupoInterior, string>;
/** Superficies interiores que reciben luz de rebote simulada, con su valor de noche. */
const REBOTE: Partial<Record<Ranura, number>> = { interior: 0.5, piso: 0.2, tela: 0.26, mueble: 0.26, blanco: 0.36, cortina: 0.52, oscuro: 0.05, lampara: 3.4, cielorraso: 0.42, ceramica: 0.34, bajo: 0.22, alacena: 0.26, mesada: 0.26, loza: 0.36, electro: 0.12 };
const DE_ADENTRO: Ranura[] = ['interior', 'piso', 'tela', 'mueble', 'blanco', 'cortina', 'cielorraso', 'ceramica', 'bajo', 'alacena', 'mesada', 'loza', 'griferia', 'electro', 'espejo', 'oscuro', 'metal', 'carpinteria'];
/** Muros: lo único que recorta el plano de corte. */
export const DE_MURO: Ranura[] = ['interior', 'revestimiento', 'frente', 'carpinteria', 'cortina', 'ceramica', 'blanco', 'sombra', 'metal', 'vidrio'];

/** Mancha suave de bordes difusos. */
function sombraDeContacto() {
  const n = 64, t = calculada(n, (i) => { const f = (v: number) => { const d = Math.min(v, n - 1 - v) / 13; return d >= 1 ? 1 : d * d * (3 - 2 * d); }, v = 255 * f(i % n) * f((i / n) | 0); return [v, v, v]; }, false, [1, 1]);
  return t;
}

export class Materiales {
  readonly de: Record<Ranura, MeshStandardMaterial>;

  constructor(private tex: Texturas) {
    const M = (o: ConstructorParameters<typeof MeshStandardMaterial>[0]) => new MeshStandardMaterial({ vertexColors: true, ...o });
    const madera = (color: string, relieve = 0.7, r = 0.85) => ({ color: new Color(color).multiplyScalar(1 / MEDIA_MADERA), map: tex.madera.color!, normalMap: tex.madera.relieve, normalScale: new Vector2(relieve, relieve), roughnessMap: tex.madera.rugosidad!, roughness: r });
    this.de = {
      revestimiento: M({}),
      frente: M({}),
      carpinteria: M({ roughness: 0.42, metalness: 0.1 }),
      // Doble vidriado: refleja cerca del 9 % de frente y mucho más de costado.
      vidrio: new MeshPhysicalMaterial({ vertexColors: true, color: '#0b1112', roughness: 0.015, metalness: 0, ior: 1.85, transparent: true, opacity: 0.09, depthWrite: false }),
      interior: M({ color: '#efebe3', roughness: 0.92 }),
      piso: M(madera('#c4a27a', 0.4, 0.62)),
      deck: M(madera('#a9835c', 1, 0.95)),
      cubierta: M({ color: '#6d6a64', roughness: 0.95, normalMap: tex.hormigon.relieve }),
      hormigon: M({ color: '#b9b3a8', roughness: 0.92, map: tex.hormigon.color!, normalMap: tex.hormigon.relieve }),
      sombra: M({ color: '#17171a', roughness: 0.95 }),
      tela: M({ color: '#cfc4b1', roughness: 1, map: tex.tela.color!, normalMap: tex.tela.relieve }),
      mueble: M({ color: '#b98f63', roughness: 0.6 }),
      blanco: M({ color: '#f2f0ea', roughness: 0.55 }),
      oscuro: M({ color: '#2b2b29', roughness: 0.6 }),
      cortina: M({ color: '#f4efe4', roughness: 1, side: DoubleSide, map: tex.tela.color! }),
      lampara: M({ color: '#fff4e0', roughness: 0.6 }),
      metal: M({ color: '#2a2b2c', roughness: 0.4, metalness: 0.6 }),
      cielorraso: M({ color: '#f4f2ec', roughness: 0.95 }),
      ceramica: M({ color: '#eceae4', roughness: 0.3 }),
      bajo: M({ color: '#b98f63', roughness: 0.6 }),
      alacena: M({ color: '#ebe8e1', roughness: 0.5 }),
      mesada: M({ color: '#e4e0d7', roughness: 0.32 }),
      loza: M({ color: '#f3f2ee', roughness: 0.14 }),
      griferia: M({ color: '#c9ccce', roughness: 0.14, metalness: 0.9 }),
      electro: M({ color: '#a9acad', roughness: 0.38, metalness: 0.55 }),
      espejo: M({ color: '#dfe4e4', roughness: 0.03, metalness: 1 }),
      poche: new MeshBasicMaterial({ color: '#3b3c38' }) as unknown as MeshStandardMaterial,
      contacto: new MeshBasicMaterial({ color: '#1b1712', transparent: true, opacity: 0.55, depthWrite: false, alphaMap: sombraDeContacto() }) as unknown as MeshStandardMaterial,
    };
    for (const k of RANURAS) this.de[k].name = k;
    // Las caras interiores vistas de canto pierden precisión de profundidad y se colaban como hilos claros.
    for (const k of ['interior', 'cortina'] as const) Object.assign(this.de[k], { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 0 });
    const v = this.de.vidrio;
    // El reflejo se suma entero aunque el vidrio sea casi transparente.
    v.blending = CustomBlending; v.blendEquation = AddEquation; v.blendSrc = OneFactor; v.blendDst = OneMinusSrcAlphaFactor;
    v.blendSrcAlpha = OneFactor; v.blendDstAlpha = OneMinusSrcAlphaFactor;
  }

  private acabado(m: MeshStandardMaterial, t: Terminacion) {
    const tabla = t.acabado === 'tabla', j = tabla ? this.tex.madera : this.tex.chapa, mapa = j.color ?? null;
    m.color.set(t.color); if (tabla) m.color.multiplyScalar(1 / MEDIA_MADERA);
    if (m.map !== mapa || !m.normalMap) { m.map = mapa; m.needsUpdate = true; }
    m.normalMap = j.relieve ?? null; m.roughnessMap = j.rugosidad!;
    m.normalScale.setScalar(tabla ? 0.9 : 0.5);
    // Chapa prepintada: pintura satinada, no metal a la vista.
    m.roughness = tabla ? 0.95 : 0.5; m.metalness = 0;
    this.reflejar(m, !tabla);
  }
  aplicar(e: Exterior) {
    const piel = terminacion('revestimiento', e.revestimiento);
    this.acabado(this.de.revestimiento, piel);
    this.acabado(this.de.frente, e.frente === 'frente-igual' ? piel : terminacion('frente', e.frente));
    this.de.carpinteria.color.set(terminacion('carpinteria', e.carpinteria).color);
  }

  /** Aplica las terminaciones interiores. Los mapas propios del interior llegan después: mientras tanto, color liso. */
  aplicarInterior(e: Interior, tex: TexturasInterior | null) {
    const poner = (r: Ranura, g: GrupoInterior) => {
      const t = terminacionInterior(g, e[g]), m = this.de[r]; if (t.acabado === 'sin') return;
      const j = t.acabado === 'tabla' ? (g === 'piso' || g === 'cielorraso' ? this.tex.madera : tex?.enchapado) : t.acabado === 'ceramico' ? tex?.ceramico : t.acabado === 'azulejo' ? tex?.azulejo : t.acabado === 'piedra' ? tex?.piedra : t.acabado === 'tela' ? this.tex.tela : undefined;
      const mapa = j?.color ?? null, rel = j?.relieve ?? null; if (!m.map !== !mapa || !m.normalMap !== !rel) m.needsUpdate = true;
      m.map = mapa; m.normalMap = rel; m.normalScale.setScalar({ tabla: 0.4, ceramico: 0.5, azulejo: 0.7, piedra: 0, tela: 0.4 }[t.acabado as string] ?? 0);
      m.color.set(t.color); m.userData.base = m.color.clone(); if (j) m.color.multiplyScalar(1 / (j.media ?? 1));
      m.roughness = t.rugosidad ?? { tabla: 0.58, ceramico: 0.5, azulejo: 0.2, piedra: 0.28, tela: 1, liso: 0.92 }[t.acabado as string] ?? 0.6;
    };
    poner('piso', 'piso'); poner('interior', 'pared'); poner('cielorraso', 'cielorraso'); poner('ceramica', 'ceramica'); poner('bajo', 'bajo'); poner('mueble', 'bajo'); poner('alacena', 'alacena'); poner('mesada', 'mesada'); poner('griferia', 'sanitario'); poner('tela', 'mobiliario');
    this.calida.set(terminacionInterior('luz', e.luz).color); this.interior(this.encendido);
  }
  private calida = new Color('#ffc890');
  private encendido = 0;
  get tonoLuz() { return this.calida; }

  /** Luz interior de 0 a 1. De día queda un mínimo: compensa el rebote que el motor no calcula. */
  interior(k: number) {
    this.encendido = k;
    for (const [n, v] of Object.entries(REBOTE)) {
      const m = this.de[n as Ranura], base = ((m.userData.base as Color | undefined) ?? m.color).clone();
      m.emissive = n === 'lampara' ? this.calida.clone().lerp(new Color('#fff'), 0.35) : base.lerp(new Color('#fff'), 0.25 * k).multiply(new Color('#fff').lerp(this.calida, k));
      m.emissiveIntensity = n === 'oscuro' || n === 'lampara' ? v * k : Math.max((n === 'cielorraso' && this.adentro < 0.2 ? 0.08 : this.adentro) * (1 - k), v * k * this.nocturno);
      if (n === 'lampara' && !k) { m.emissiveIntensity = 0.25; }
    }
  }
  /** Mirando desde adentro hay luces propias: baja la luz pareja para que se lean los volúmenes. */
  private adentro = 0.24;
  private nocturno = 1;
  modoInterior(si: boolean) { this.adentro = si ? 0.1 : 0.24; this.nocturno = si ? 0.12 : 1; for (const r of ['interior', 'cortina'] as const) this.de[r].polygonOffset = !si; this.interior(this.encendido); }
  cortar(planos: Plane[] | null) { for (const r of DE_MURO) { const m = this.de[r]; if ((m.clippingPlanes?.length ?? 0) !== (planos?.length ?? 0)) m.needsUpdate = true; m.clippingPlanes = planos; } }
  /** Luz y reflejos tomados desde el centro del ambiente que se recorre: rebote del sol, espejo y brillos creíbles. */
  sonda(t: Texture | null, k = 1) { for (const r of DE_ADENTRO) { const m = this.de[r]; if (!m.envMap !== !t) m.needsUpdate = true; m.envMap = t; m.envMapIntensity = !t ? 1 : k * (r === 'espejo' ? 1.7 : r === 'cielorraso' ? 0.7 : 1); } }
  private mapa: Texture | null = null;
  /** La chapa oscura casi no devuelve luz difusa: lo que dibuja sus juntas es el reflejo del cielo y del terreno. */
  private reflejar(m: MeshStandardMaterial, chapa: boolean) {
    const t = chapa ? this.mapa : null; if (!m.envMap !== !t) m.needsUpdate = true;
    const c = m.color; m.envMap = t; m.envMapIntensity = t ? 0.5 - 0.2 * Math.min(1, 9 * (0.3 * c.r + 0.6 * c.g + 0.1 * c.b)) : 1;
  }
  /** El vidrio refleja el entorno real de la escena, no el de iluminación. */
  reflejo(t: Texture | null, k: number) { const v = this.de.vidrio; if (!v.envMap !== !t) v.needsUpdate = true; v.envMap = t; v.envMapIntensity = k; this.mapa = t; for (const n of ['revestimiento', 'frente'] as const) this.reflejar(this.de[n], this.de[n].map === null); }
  liberar() { this.de.contacto.alphaMap?.dispose(); for (const m of Object.values(this.de)) m.dispose(); }
}
