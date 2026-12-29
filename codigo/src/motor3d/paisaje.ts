/** Terreno y vegetación. "Jardín": césped, camino de grava, canteros y árboles. "Estudio": suelo mineral, sin plantas. */
import { BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector2, Vector3, type Camera, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import type { Composicion } from '../reglas/composicion';
import type { Rect } from '../reglas/geometria';
import type { Entorno } from './ambientes';
import { azar } from './azar';
import { Lote } from './lote';
import type { Texturas } from './texturas';

const LADO_MASCARA = 44, N = 1024;
const ARRIBA = new Vector3(0, 1, 0);

/** Uniformes compartidos: qué parte de la vegetación queda entre la cámara y la casa. */
interface Despeje { ojo: { value: Vector2 }; casa: { value: Vector2 }; medio: { value: number }; altura: { value: number }; fase: { value: number } }

export class Paisaje {
  readonly grupo = new Group();
  private jardin = new Group();
  private suelo: Mesh<CircleGeometry, MeshStandardMaterial>;
  private mascara = document.createElement('canvas');
  private tMascara: CanvasTexture;
  private u: Record<string, { value: unknown }>;
  private despeje: Despeje = { ojo: { value: new Vector2(0, 100) }, casa: { value: new Vector2() }, medio: { value: 5 }, altura: { value: 3 }, fase: { value: 0 } };
  private hoja: MeshStandardMaterial;
  private arbusto: MeshStandardMaterial;
  private pasto: MeshStandardMaterial;
  private corteza: MeshStandardMaterial;
  private arboles = [arbol(11, 6.2), arbol(29, 5.4), arbol(47, 7)];
  /** Los del fondo se ven chicos y con bruma: menos ramas y menos hojas, más grandes. */
  private lejanos = [arbol(11, 6.2, true), arbol(29, 5.4, true), arbol(47, 7, true)];
  private gArbusto = copa(5, 70, 0.5, 0.42, new Vector3(0, 0.42, 0));
  private gPasto = mata();
  private caja: Rect = { x0: -6, x1: 6, z0: -2, z1: 4 };
  private alto = 3;

  constructor(private tex: Texturas) {
    this.grupo.name = 'paisaje';
    this.mascara.width = this.mascara.height = N;
    this.tMascara = new CanvasTexture(this.mascara); this.tMascara.anisotropy = 4;
    this.u = {
      gravaC: { value: tex.grava.color }, gravaN: { value: tex.grava.relieve }, sueloC: { value: tex.suelo.color }, sueloN: { value: tex.suelo.relieve },
      mascara: { value: this.tMascara }, centro: { value: new Vector2() }, estudio: { value: 0 }, contacto: { value: 1 },
    };
    const m = new MeshStandardMaterial({ map: tex.cesped.color!, normalMap: tex.cesped.relieve, roughness: 0.96 });
    m.onBeforeCompile = (s) => this.terreno(s);
    const geo = new CircleGeometry(190, 72); geo.rotateX(-Math.PI / 2);
    const p = geo.getAttribute('position'), uv = geo.getAttribute('uv'); for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), -p.getZ(i)); // UV en metros
    this.suelo = new Mesh(geo, m); this.suelo.receiveShadow = true; this.suelo.renderOrder = 5; this.suelo.name = 'suelo';

    this.hoja = this.follaje(tex.rama.color!, '#ffffff'); this.arbusto = this.follaje(tex.rama.color!, '#dfe6cf'); this.pasto = this.follaje(tex.pastos.color!, '#ffffff', false);
    this.corteza = new MeshStandardMaterial({ color: '#a39686', roughness: 0.95, vertexColors: true, normalMap: tex.madera.relieve }); this.corteza.onBeforeCompile = (s) => this.despejar(s);
    this.jardin.name = 'jardin'; this.grupo.add(this.suelo, this.jardin);
  }

  /** Mezcla césped, grava, tierra de canteros y suelo mineral, y oscurece el contacto con la casa. */
  private terreno(s: WebGLProgramParametersWithUniforms) {
    Object.assign(s.uniforms, this.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPiso;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPiso = (modelMatrix * vec4(position, 1.)).xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vPiso; uniform sampler2D gravaC, gravaN, sueloC, sueloN, mascara; uniform vec2 centro; uniform float estudio, contacto;
float azP(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float ruP(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(azP(i), azP(i+vec2(1,0)), f.x), mix(azP(i+vec2(0,1)), azP(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `
vec2 uvM = (vPiso - centro) / ${LADO_MASCARA.toFixed(1)} + .5; uvM.y = 1. - uvM.y;
vec4 zona = texture2D(mascara, uvM) * step(abs(uvM.x - .5), .499) * step(abs(uvM.y - .5), .499);
vec2 pg = vPiso / 1.5, ps = vPiso / 3.2; vec3 cFin; float kG = 0., kT = 0.;
if (estudio > .5) cFin = texture2D(sueloC, ps).rgb;
else {
vec2 uv2 = mat2(.8, -.6, .6, .8) * vMapUv * .37 + .31;
float lento = ruP(vPiso * .16) * .6 + ruP(vPiso * .55) * .4;
vec3 cG = texture2D(gravaC, pg).rgb * vec3(1.62, 1.6, 1.55);
float borde = (dot(cG, vec3(.33)) - .35) * .5;
kG = smoothstep(.38, .62, zona.r + borde * zona.r * (1. - zona.r) * 4.); kT = smoothstep(.3, .7, zona.b);
vec3 cC = mix(texture2D(map, vMapUv).rgb, texture2D(map, uv2).rgb, .45) * mix(vec3(2.0, 1.85, 1.75), vec3(3.0, 2.6, 2.4), lento);
cFin = mix(mix(cC, cG * vec3(.4, .33, .27), kT), cG, kG);
}
diffuseColor.rgb *= cFin * (1. - zona.g * .72 * contacto);`)
      .replace('#include <normal_fragment_maps>', `
vec3 nC = (estudio > .5 ? texture2D(sueloN, ps).xyz : mix(texture2D(normalMap, vNormalMapUv).xyz, texture2D(gravaN, pg).xyz, max(kG, kT))) * 2. - 1.;
nC.xy *= mix(.8, .5, estudio); normal = normalize(tbn * nC);`);
  }

  /** Disuelve las plantas que quedan entre la cámara y la casa, por planta entera y sin borrar su sombra. */
  private despejar(s: WebGLProgramParametersWithUniforms) {
    Object.assign(s.uniforms, this.despeje);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
uniform vec2 ojo, casa; uniform float medio, altura; varying float vVer;`).replace('#include <begin_vertex>', `#include <begin_vertex>
mat4 mP = modelMatrix;
#ifdef USE_INSTANCING
mP = modelMatrix * instanceMatrix;
#endif
vec2 eje = casa - ojo, q = mP[3].xz - ojo; float largo = length(eje), av = dot(q, eje) / largo; float fuera = abs(q.x * eje.y - q.y * eje.x) / largo; float radio = 2.3 * length(mP[1].xyz);
vVer = av > largo - .4 ? 1. : smoothstep(-.6, .9, fuera - radio - medio * max(av, 0.) / largo);
// Cerca de la cámara tampoco: solo serían manchas en primer plano.
vVer = min(vVer, max(smoothstep(.55, .7, av / largo), smoothstep(22., 30., length(vec3(q, altura)))));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vVer; uniform float fase;')
      .replace('#include <map_fragment>', `if (vVer < .999 && vVer <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + fase)) discard;
#include <map_fragment>`);
  }
  private follaje(mapa: Texture, color: string, despejar = true) {
    const m = new MeshStandardMaterial({ map: mapa, color, roughness: 0.82, alphaTest: 0.42, side: DoubleSide, emissiveMap: mapa });
    m.onBeforeCompile = (s) => {
      if (despejar) this.despejar(s);
      // La normal apunta hacia afuera de la copa en ambas caras: volumen suave en lugar de cartones.
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => `follaje-${despejar}`;
    return m;
  }

  ver(cam: Camera, objetivo: Vector3, fase: number, adentro = false) {
    // Desde adentro no se esconde ninguna planta.
    if (adentro) { this.despeje.ojo.value.set(1e4, 1e4); this.despeje.casa.value.set(1e4, 1e4 + 1); this.despeje.medio.value = 0; this.despeje.altura.value = 1e3; return; }
    const o = this.despeje.ojo.value.set(cam.position.x, cam.position.z), c = this.despeje.casa.value.set((this.caja.x0 + this.caja.x1) / 2, (this.caja.z0 + this.caja.z1) / 2);
    const d = new Vector2(c.x - o.x, c.y - o.y), l = d.length();
    // Desde arriba nada tapa la casa salvo las copas que la cubren.
    if (l < 0.5) o.set(objetivo.x, objetivo.z + 0.5);
    d.normalize(); this.despeje.medio.value = Math.abs(d.y) * (this.caja.x1 - this.caja.x0) / 2 + Math.abs(d.x) * (this.caja.z1 - this.caja.z0) / 2; this.despeje.altura.value = cam.position.y; this.despeje.fase.value = fase;
  }
  contacto(k: number) { this.u.contacto!.value = k; }
  entorno(e: Entorno, suelo: string, interior: number) {
    this.jardin.visible = e === 'jardin'; this.u.estudio!.value = e === 'estudio' ? 1 : 0; this.suelo.material.color.set(suelo);
    // Algo de luz atraviesa las hojas de día.
    for (const m of [this.hoja, this.arbusto, this.pasto]) m.emissive.setScalar(interior === 1 ? 0.006 : 0.09);
  }

  actualizar(c: Composicion, densidad: number) {
    this.limpiar();
    const base = c.modulos.filter((m) => m.nivel === 0), ocupado: Rect[] = [...base, ...c.decks, ...c.escalones, ...(c.escalera ? [c.escalera] : [])], t = (this.caja = abarcar(ocupado)); this.alto = c.altura;
    const cx = (t.x0 + t.x1) / 2, cz = (t.z0 + t.z1) / 2;
    (this.u.centro!.value as Vector2).set(cx, cz);
    const mayor = [...c.decks].sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0))[0];
    // El camino llega a la escalinata del deck principal
    const area = (q: Rect) => (q.x1 - q.x0) * (q.z1 - q.z0), e = [...c.escalones].filter((q) => q.sube[1] <= 0).sort((a, b) => Math.abs(b.sube[1]) - Math.abs(a.sube[1]) || area(b) - area(a))[0];
    const sx = !e ? (mayor ? mayor.x0 + 1.35 : cx) : e.sube[0] > 0 ? e.x0 - 0.62 : e.sube[0] < 0 ? e.x1 + 0.62 : (e.x0 + e.x1) / 2, sz = !e ? (mayor ? mayor.z1 : t.z1) + 0.3 : e.sube[1] ? e.z1 + 0.2 : e.z0 + 0.7;
    const camino = (k: number): [number, number] => [sx + 3.2 * Math.sin(k * 1.9) * k, sz + k * 17];
    const libre = (x: number, z: number, m: number) => !ocupado.some((r) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m);
    const enCamino = (x: number, z: number, m: number) => { for (let k = 0; k <= 1; k += 0.05) { const [a, b] = camino(k); if (Math.hypot(x - a, z - b) < 0.8 + m) return true; } return false; };

    // Canteros
    const canteros = [
      [t.x0 - 1.15, t.z1 - 0.9, 0.75, 1.7], [t.x1 + 1.15, t.z0 + 1.3, 0.75, 1.6], [cx + 2.6, t.z0 - 1.25, 2.5, 0.7], [t.x0 + 1.2, t.z1 + 1.05, 1.9, 0.62], [t.x1 + 0.9, t.z1 + 0.5, 1.2, 0.75], [t.x0 - 0.4, t.z0 - 1.1, 1.3, 0.7],
    ] as const;
    this.pintar(ocupado, canteros, camino, cx, cz);

    const r = azar(5), m1: Matrix4[] = [], c1: Color[] = [], m2: Matrix4[] = [], c2: Color[] = [];
    const planta = (x: number, z: number, s: number, h: number) => new Matrix4().compose(new Vector3(x, -0.02, z), new Quaternion().setFromAxisAngle(ARRIBA, r() * 6.28), new Vector3(s, s * h, s));
    for (const [px, pz, rx, rz] of canteros) {
      const n = Math.round(rx * rz * 24 * densidad);
      for (let i = 0; i < n; i++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * 0.9, x = px + Math.cos(a) * d * rx, z = pz + Math.sin(a) * d * rz, q = r();
        if (!libre(x, z, 0.32) || enCamino(x, z, 0.15)) continue;
        if (q > 0.8) { const s = 0.55 + r() * 0.5; if (libre(x, z, 0.5 * s + 0.1)) { m2.push(planta(x, z, s, 0.8 + r() * 0.35)); c2.push(new Color().setHSL(0.2 + r() * 0.07, 0.12 + r() * 0.12, 0.62 + r() * 0.2)); } }
        else { m1.push(planta(x, z, 0.55 + r() * 0.5, 0.75 + r() * 0.5)); c1.push(new Color(q > 0.55 ? '#fff0d0' : '#e8efd8').multiplyScalar(0.85 + r() * 0.3)); }
      }
    }
    // Pasto alto en el borde de la grava y del camino: la transición nunca es una línea recortada.
    const borde = (x: number, z: number) => { if (!libre(x, z, 0.5)) return; const s = 0.09 + r() * r() * 0.26; m1.push(planta(x, z, s, 0.6 + r() * 0.5)); c1.push(new Color('#dbe6b4').multiplyScalar(0.8 + r() * 0.4)); };
    for (let i = 0, n = Math.round(480 * densidad); i < n; i++) {
      if (i % 2) { const [x, z] = camino(r() * 0.75), l = r() > 0.5 ? 1 : -1, d = 0.74 + r() * r() * 0.4; if (libre(x + l * d, z, 0.55)) borde(x + l * d, z); continue; }
      const q = ocupado[Math.floor(r() * ocupado.length)]!, d = 0.5 + r() * r() * 0.5, k = r(), a = r();
      const [x, z] = a < 0.25 ? [q.x0 - d, q.z0 + k * (q.z1 - q.z0)] : a < 0.5 ? [q.x1 + d, q.z0 + k * (q.z1 - q.z0)] : [q.x0 + k * (q.x1 - q.x0), a < 0.75 ? q.z0 - d : q.z1 + d];
      if (!enCamino(x, z, 0)) borde(x, z);
    }
    this.jardin.add(instanciar(this.gPasto, this.pasto, m1, c1), instanciar(this.gArbusto, this.arbusto, m2, c2));

    // Árboles cercanos, siempre detrás o a los lados del frente
    const cerca = [[t.x0 - 3.4, t.z0 - 1.4, 0, 0.95], [t.x1 + 4.2, t.z0 - 2.4, 1, 1], [cx - 0.5, t.z0 - 6.5, 2, 1], [t.x0 - 5.6, t.z1 + 4.4, 0, 0.8]] as const;
    const lejos: [number, number, number, number][] = []; const f = azar(91);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283 + f() * 0.2, d = 30 + f() * 26; lejos.push([cx + Math.cos(a) * d, cz + Math.sin(a) * d * 0.9, Math.floor(f() * 3), 1 + f() * 0.75]); }
    for (let k = 0; k < 3; k++) {
      const matriz = ([x, z, , s]: readonly [number, number, number, number]) => new Matrix4().compose(new Vector3(x, 0, z), new Quaternion().setFromAxisAngle(ARRIBA, x * 1.7 + k), new Vector3(s, s, s));
      for (const [grupo, sombra] of [[cerca.filter((q) => q[2] === k), true], [lejos.filter((q) => q[2] === k).slice(0, Math.ceil(9 * densidad)), false]] as const) {
        const a = (sombra && densidad >= 0.5 ? this.arboles : this.lejanos)[k]!, ms = grupo.map(matriz), cs = ms.map((_, i) => new Color().setScalar(0.92 + ((i * 7) % 5) * 0.04));
        for (const [g, mat] of [[a.tronco, this.corteza], [a.copa, this.hoja]] as const) { const o = instanciar(g, mat, ms, cs); o.castShadow = o.receiveShadow = sombra; this.jardin.add(o); }
      }
    }
  }

  /** Rojo: grava. Verde: sombra de contacto. Azul: tierra. */
  private pintar(ocupado: Rect[], canteros: readonly (readonly [number, number, number, number])[], camino: (k: number) => [number, number], cx: number, cz: number) {
    const g = this.mascara.getContext('2d')!, e = N / LADO_MASCARA, X = (x: number) => (x - cx) * e + N / 2, Z = (z: number) => (z - cz) * e + N / 2;
    g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'lighter';
    g.filter = 'blur(3px)'; g.fillStyle = '#00f';
    for (const [x, z, a, b] of canteros) { g.beginPath(); g.ellipse(X(x), Z(z), a * e * 1.12, b * e * 1.15, 0, 0, 7); g.fill(); }
    g.fillStyle = g.strokeStyle = '#f00'; g.filter = 'blur(2px)';
    for (const r of ocupado) g.fillRect(X(r.x0 - 0.42), Z(r.z0 - 0.42), (r.x1 - r.x0 + 0.84) * e, (r.z1 - r.z0 + 0.84) * e);
    g.lineWidth = 1.45 * e; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); for (let k = 0; k <= 1.001; k += 0.04) { const [x, z] = camino(k); g.lineTo(X(x), Z(z)); } g.stroke();
    for (const [borde, fuerza, b] of [[0.0, 0.6, 9], [-0.12, 0.4, 3]] as const) { g.filter = `blur(${b}px)`; g.fillStyle = `rgba(0,255,0,${fuerza})`; for (const r of ocupado) g.fillRect(X(r.x0 - borde), Z(r.z0 - borde), (r.x1 - r.x0 + 2 * borde) * e, (r.z1 - r.z0 + 2 * borde) * e); }
    g.filter = 'none'; this.tMascara.needsUpdate = true;
  }
  get texturas(): Texture[] { return [this.tMascara]; }
  get alturaCasa() { return this.alto; }
  private limpiar() { for (const o of [...this.jardin.children]) { if (o instanceof InstancedMesh) o.dispose(); this.jardin.remove(o); } }
  liberar() {
    this.limpiar(); this.tMascara.dispose(); this.suelo.geometry.dispose();
    for (const m of [this.suelo.material, this.hoja, this.arbusto, this.pasto, this.corteza]) m.dispose();
    this.gPasto.dispose(); this.gArbusto.dispose(); for (const a of [...this.arboles, ...this.lejanos]) { a.tronco.dispose(); a.copa.dispose(); }
    void this.tex;
  }
}

function abarcar(r: Rect[]): Rect { return { x0: Math.min(...r.map((q) => q.x0)), x1: Math.max(...r.map((q) => q.x1)), z0: Math.min(...r.map((q) => q.z0)), z1: Math.max(...r.map((q) => q.z1)) }; }

function instanciar(g: BufferGeometry, m: MeshStandardMaterial, ms: Matrix4[], cs: Color[]): InstancedMesh {
  const i = new InstancedMesh(g, m, ms.length);
  ms.forEach((x, k) => { i.setMatrixAt(k, x); i.setColorAt(k, cs[k]!); });
  i.castShadow = i.receiveShadow = true; i.frustumCulled = false;
  return i;
}

/** Junta láminas con transparencia; `normal` permite sombrear el conjunto como un volumen. */
class Laminas {
  private p: number[] = []; private n: number[] = []; private u: number[] = []; private i: number[] = [];
  poner(base: Vector3, sube: Vector3, lado: Vector3, normal: (p: Vector3) => Vector3) {
    const b = this.p.length / 3;
    for (const [s, t] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] as const) { const q = base.clone().addScaledVector(lado, s).addScaledVector(sube, t), n = normal(q); this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.u.push(s + 0.5, t); }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geometria() { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(this.u), 2)); g.setIndex(this.i); return g; }
}
function mata(): BufferGeometry {
  const l = new Laminas(), r = azar(3);
  for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI + r() * 0.3; l.poner(new Vector3(0, 0, 0), new Vector3((r() - 0.5) * 0.25, 1, (r() - 0.5) * 0.25), new Vector3(Math.cos(a), 0, Math.sin(a)), (p) => new Vector3(p.x * 0.7, 1, p.z * 0.7).normalize()); }
  return l.geometria();
}
const esfera = (r: () => number) => { const z = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - z * z); return new Vector3(s * Math.cos(a), z, s * Math.sin(a)); };
function copa(semilla: number, n: number, radio: number, tam: number, centro: Vector3): BufferGeometry {
  const l = new Laminas(), r = azar(semilla);
  for (let i = 0; i < n; i++) {
    const d = esfera(r); if (d.y < -0.5) d.y *= -0.6; const p = centro.clone().addScaledVector(d, radio * (0.35 + 0.45 * r())), s = tam * (0.75 + r() * 0.5);
    const sube = d.clone().addScaledVector(ARRIBA, 0.5).add(esfera(r).multiplyScalar(0.45)).normalize(), lado = new Vector3().crossVectors(sube, esfera(r)).normalize();
    l.poner(p.addScaledVector(sube, -s * 0.3), sube.multiplyScalar(s), lado.multiplyScalar(s), (q) => q.clone().sub(centro).normalize().addScaledVector(ARRIBA, 0.25).normalize());
  }
  return l.geometria();
}

function arbol(semilla: number, alto: number, simple = false) {
  const r = azar(semilla), l = new Lote(), puntas: { p: Vector3; d: Vector3 }[] = [];
  const rama = (desde: Vector3, dir: Vector3, largo: number, radio: number, nivel: number) => {
    const tramos = 3; let p = desde.clone(); const d = dir.clone();
    for (let i = 0; i < tramos; i++) {
      const q = p.clone().addScaledVector(d, largo / tramos), r0 = radio * (1 - i * 0.2), r1 = radio * (1 - (i + 1) * 0.2);
      if (nivel < (simple ? 1 : 3)) { const g = new CylinderGeometry(r1, r0, (largo / tramos) * 1.03, nivel ? 5 : 8, 1, true); l.pieza(g, new Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(ARRIBA, d), new Vector3(1, 1, 1)), 0.85 + r() * 0.25); g.dispose(); }
      p = q; d.add(new Vector3((r() - 0.5) * 0.28, 0.08, (r() - 0.5) * 0.28)).normalize();
      if (nivel < 3 && (i > 0 || nivel > 0)) for (let k = 0; k < (nivel === 0 ? 4 : 2); k++) { const a = r() * 6.283, ab = 0.5 + r() * 0.5; rama(p, d.clone().multiplyScalar(1 - ab * 0.45).add(new Vector3(Math.cos(a) * ab, 0.12, Math.sin(a) * ab)).normalize(), largo * (0.48 + r() * 0.16), r1 * 0.58, nivel + 1); }
      if (nivel >= 2) puntas.push({ p: p.clone(), d: d.clone() });
    }
  };
  rama(new Vector3(0, -0.05, 0), new Vector3(0.05, 1, 0.03).normalize(), alto * 0.52, 0.1, 0);
  const centro = puntas.reduce((s, q) => s.add(q.p), new Vector3()).divideScalar(puntas.length), h = new Laminas(), cada = Math.max(1, puntas.length / (simple ? 90 : 420));
  for (let k = 0; k < puntas.length; k += cada) {
    const { p, d } = puntas[Math.floor(k)]!;
    for (let j = 0; j < 2; j++) {
      const s = (0.62 + r() * 0.45) * (simple ? 1.9 : 1), sube = d.clone().multiplyScalar(0.8).add(esfera(r).multiplyScalar(0.7)).normalize(), lado = new Vector3().crossVectors(sube, esfera(r)).normalize();
      h.poner(p.clone().addScaledVector(sube, -s * 0.35), sube.multiplyScalar(s), lado.multiplyScalar(s), (q) => q.clone().sub(centro).normalize().addScaledVector(ARRIBA, 0.3).normalize());
    }
  }
  return { tronco: l.geometria(), copa: h.geometria() };
}
