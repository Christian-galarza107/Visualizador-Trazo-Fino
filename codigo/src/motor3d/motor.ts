/** Motor 3D. Recibe una composición ya resuelta por las reglas y la dibuja; no decide nada sobre el producto. */
import {
  Color, DataUtils, DirectionalLight, EquirectangularReflectionMapping, Fog, Group, HemisphereLight, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, Plane, PMREMGenerator, PointLight, Scene, SpotLight, Vector3, WebGLRenderer, type WebGLRenderTarget,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { distribucion, terminacion, terminacionInterior, type Modelo, type Muro, type TipoModulo } from '../catalogo';
import { MUROS, type Composicion, type ModuloResuelto } from '../reglas/composicion';
import { aMundo, rectAMundo } from '../reglas/geometria';
import { Acumulador } from './acumulador';
import { halton } from './azar';
import { CALIDADES, type Calidad } from './calidad';
import { Encuadre, type Margenes, type Vista, type Volumen } from './camara';
import { Caminata } from './caminata';
import { Cotas } from './cotas';
import { construirExteriores } from './exteriores';
import { Materiales, type Exterior, type Interior } from './materiales';
import { CIELO, CORTE, liberarGrupo, PISO, type OpcionesModulo } from './modulo';
import { Paisaje } from './paisaje';
import { crearModulo } from './proveedor';
import { TONOS } from './tonos';
import { cadaTextura, cargarTexturas, liberarTexturas, type Texturas } from './texturas';
import { CIELOS, LUZ, type Entorno, type Momento } from './ambientes';
import { Cielo } from './cielo';
import { BRUMA } from './niebla';

const BLANCO = new Color('#fff');
const traerCielo = (m: 'dia' | 'atardecer') => Promise.all([import('three/addons/loaders/EXRLoader.js'), m === 'dia' ? import('@pmndrs/assets/hdri/park.exr.js') : import('@pmndrs/assets/hdri/sunset.exr.js')]);
export type Modo = 'exterior' | 'seccion' | 'recorrido';
/** Qué se ve en la casa sin techo. `null` es "todos". */
export interface Seccion { nivel: 0 | 1; modulo: string | null; ambiente: string | null; muros: 'auto' | 'completos' | 'bajos'; mobiliario: boolean; medidas: boolean }
export type Persona = Caminata['persona'];
type Adentro = typeof import('./interior');

export interface Opciones {
  calidad: Calidad;
  momento?: Momento;
  entorno?: Entorno;
  capaCotas: HTMLElement;
  /** Baja la calidad si el equipo no llega. */
  automatica?: boolean;
  reducirMovimiento?: boolean;
  /** Solo para pruebas: cantidad de pasadas del refinado. */
  muestras?: number;
  /** Solo para pruebas: fracción de la resolución normal, para equipos sin placa gráfica. */
  escala?: number;
  modelos?: Partial<Record<TipoModulo, Modelo>>;
  alCambiarCalidad?: (c: Calidad) => void;
  alPerderContexto?: (perdido: boolean) => void;
  /** Avisa dónde está la persona durante el recorrido. */
  alCaminar?: (p: Persona) => void;
}

/** El cielo del HDRI es muy azul: se lleva hacia un gris neutro para no teñir los revestimientos. */
function atenuarColor(d: Uint16Array | Float32Array, k: number) {
  const medio = d instanceof Uint16Array, lee = (v: number) => (medio ? DataUtils.fromHalfFloat(v) : v), pone = (v: number) => (medio ? DataUtils.toHalfFloat(v) : v);
  for (let i = 0; i < d.length; i += 4) {
    const r = lee(d[i]!), g = lee(d[i + 1]!), b = lee(d[i + 2]!), l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    d[i] = pone(r + (l - r) * k); d[i + 1] = pone(g + (l - g) * k); d[i + 2] = pone(b + (l - b) * k);
  }
}

export class Motor {
  private r: WebGLRenderer;
  private escena = new Scene();
  private camara = new PerspectiveCamera(28, 1, 0.5, 220);
  private controles: OrbitControls;
  private encuadre: Encuadre;
  private mats: Materiales;
  private paisaje: Paisaje;
  private cotas: Cotas;
  private sol = new DirectionalLight();
  private cielo = new DirectionalLight();
  private lamparas: SpotLight[] = [];
  private casa = new Group();
  private acum: Acumulador | null = null;
  private env: Partial<Record<Momento, WebGLRenderTarget>> = {};
  private reflejo: WebGLRenderTarget | null = null;
  private reflejoSucio = true;
  /** El reflejo puede esperar a que la cámara se quede quieta. */
  private reflejoPuedeEsperar = false;
  private quietoDesde = 0;
  private cielo3d = new Cielo();
  private bruma = new Fog('#fff', BRUMA.cerca, BRUMA.lejos);
  private entorno: Entorno;
  private comp: Composicion | null = null;
  private exterior: Exterior | null = null;
  private terminaciones: Interior | null = null;
  private modo: Modo = 'exterior';
  private seccion: Seccion = { nivel: 0, modulo: null, ambiente: null, muros: 'auto', mobiliario: true, medidas: false };
  private caminata: Caminata | null = null;
  private adentro: Adentro | null = null;
  private texInt: Awaited<ReturnType<Adentro['texturasInterior']>> | null = null;
  private luces: PointLight[] = [];
  /** Rebote de la luz de día en pisos y paredes: el motor no lo calcula. No genera brillos. */
  private rebote = new HemisphereLight('#fffaf0', '#b9a88f', 0);
  private corte = new Plane(new Vector3(0, -1, 0), 1);
  private ocultos = '-';
  private sonda: WebGLRenderTarget | null = null;
  private sondaDe = '';
  private giroSolo = 0;
  private resolucion = 1;
  private general = false;
  private volumen: Volumen = { min: new Vector3(-6, 0, -2), max: new Vector3(6, 3.2, 2) };
  private momento: Momento;
  private calidad: Calidad;
  private vista: Vista | null = 'perspectiva';
  private margenes: Margenes = { arriba: 0, derecha: 0, abajo: 0, izquierda: 0 };
  private w = 1;
  private h = 1;
  private cuadro = 0;
  private sucio = true;
  private sombras = true;
  private n = 0;
  private turno = 0;
  private entrada = 0;
  private muerto = false;
  private perdido = false;
  private ultimo = 0;
  private tiempos: number[] = [];
  readonly medidas = { cuadros: 0, llamadas: 0, triangulos: 0, msActualizar: 0, msCuadro: 0 };

  /** Los mapas se descargan antes de crear la escena, para que la casa aparezca terminada. */
  static async crear(lienzo: HTMLCanvasElement, op: Opciones): Promise<Motor> {
    // El cielo baja a la par de las texturas. Si falla, `cargarEntorno` lo vuelve a pedir y avisa.
    const m = op.momento ?? 'dia'; if (m !== 'noche') traerCielo(m).catch(() => {});
    return new Motor(lienzo, op, await cargarTexturas(CALIDADES[op.calidad].textura, CALIDADES[op.calidad].aniso));
  }

  private constructor(private lienzo: HTMLCanvasElement, private op: Opciones, private tex: Texturas) {
    this.calidad = op.calidad; this.momento = op.momento ?? 'dia'; this.entorno = op.entorno ?? 'jardin';
    this.r = new WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.r.setClearColor(0, 0);
    this.r.toneMapping = TONOS;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = PCFShadowMap; this.r.shadowMap.autoUpdate = false;
    this.r.info.autoReset = false; this.r.localClippingEnabled = true;
    this.mats = new Materiales(this.tex);
    this.paisaje = new Paisaje(this.tex);
    this.cotas = new Cotas(op.capaCotas);
    for (const l of [this.sol, this.cielo]) { l.castShadow = true; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.025; this.escena.add(l, l.target); }
    this.sol.shadow.radius = 2.5;
    for (let i = 0; i < 5; i++) { const s = new SpotLight('#ffb871', 0, i < 3 ? 11 : 6, i < 3 ? 1.12 : 1.05, i < 3 ? 0.65 : 0.9, i < 3 ? 1.6 : 1.4); s.castShadow = i < 3; s.shadow.mapSize.set(512, 512); s.shadow.bias = -0.0003; s.shadow.normalBias = 0.01; s.shadow.camera.near = 0.2; s.visible = false; this.lamparas.push(s); this.escena.add(s, s.target); }
    for (let i = 0; i < 6; i++) { const p = new PointLight('#fff', 0, 7, 1.6); p.visible = false; this.luces.push(p); this.escena.add(p); }
    this.escena.add(this.rebote);
    this.casa.name = 'casa';
    this.escena.fog = this.bruma;
    this.escena.add(this.cielo3d.malla, this.casa, this.paisaje.grupo, this.cotas.lineas);

    this.controles = new OrbitControls(this.camara, lienzo);
    Object.assign(this.controles, { enableDamping: !op.reducirMovimiento, dampingFactor: 0.07, rotateSpeed: 0.55, zoomSpeed: 0.7, panSpeed: 0.6, maxPolarAngle: 1.53, minPolarAngle: 0.02, screenSpacePanning: false });
    this.encuadre = new Encuadre(this.camara, this.controles);
    this.camara.position.set(14, 6, 18);
    this.controles.addEventListener('start', () => { this.encuadre.cancelar(); this.vista = null; this.giroSolo = 0; });
    this.controles.addEventListener('change', () => {
      if (this.modo === 'recorrido') return;
      const t = this.controles.target, { min, max } = this.volumen; // el desplazamiento no pierde la casa de vista
      t.set(Math.min(max.x, Math.max(min.x, t.x)), Math.min(max.y, Math.max(0, t.y)), Math.min(max.z, Math.max(min.z, t.z)));
      this.invalidar();
    });
    lienzo.addEventListener('pointerdown', this.agarrar); lienzo.addEventListener('pointermove', this.arrastrar);
    for (const e of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) lienzo.addEventListener(e, this.soltar);
    lienzo.addEventListener('webglcontextlost', this.alPerder);
    lienzo.addEventListener('webglcontextrestored', this.alVolver);
    this.prepararCalidad();
    this.luz();
    void this.cargarEntorno(this.momento);
  }

  // Durante el recorrido, arrastrar gira la mirada.
  private dedo: { id: number; x: number; y: number } | null = null;
  private agarrar = (e: PointerEvent) => { if (this.modo !== 'recorrido' || this.dedo) return; this.dedo = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { this.lienzo.setPointerCapture(e.pointerId); } catch { /* puntero sintético */ } };
  private arrastrar = (e: PointerEvent) => { const d = this.dedo; if (!d || d.id !== e.pointerId || !this.caminata) return; const k = 1.5 / Math.min(this.h, 900); this.caminata.mirar((e.clientX - d.x) * k, (e.clientY - d.y) * k); d.x = e.clientX; d.y = e.clientY; this.invalidar(); };
  private soltar = (e: PointerEvent) => { if (this.dedo?.id === e.pointerId) this.dedo = null; };

  private alPerder = (e: Event) => { e.preventDefault(); this.perdido = true; cancelAnimationFrame(this.cuadro); this.cuadro = 0; this.op.alPerderContexto?.(true); };
  private alVolver = () => {
    this.perdido = false; this.env = {}; this.reflejo = null; this.sonda = null; this.sondaDe = ''; this.mats.sonda(null); this.reflejoSucio = true; this.escena.environment = null; this.mats.reflejo(null, 1);
    this.acum?.liberar(); this.acum = null; this.prepararCalidad(); this.luz();
    void this.cargarEntorno(this.momento); if (this.comp && this.exterior && this.terminaciones) void this.actualizar(this.comp, this.exterior, this.terminaciones);
    this.op.alPerderContexto?.(false);
  };

  private prepararCalidad() {
    const q = CALIDADES[this.calidad];
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, q.pixeles) * (this.op.escala ?? 1));
    for (const l of [this.sol, this.cielo]) { l.shadow.mapSize.setScalar(l === this.cielo ? Math.min(1024, q.sombra) : q.sombra); l.shadow.map?.dispose(); l.shadow.map = null; }
    this.reflejoSucio = true;
    this.acum?.liberar(); this.acum = new Acumulador(q.msaa);
    this.medir();
  }

  /** HDRI (CC0, @pmndrs/assets) para la luz de día y de atardecer. De noche ilumina el propio cielo de la escena. */
  private async cargarEntorno(m: Momento) {
    if (m === 'noche') return;
    try {
      const [{ EXRLoader }, hdr] = await traerCielo(m);
      const t = await new EXRLoader().loadAsync(hdr.default as string);
      if (this.muerto || this.env[m]) { t.dispose(); return; }
      atenuarColor(t.image.data as Uint16Array | Float32Array, m === 'dia' ? 0.92 : 0.6);
      t.mapping = EquirectangularReflectionMapping;
      const g = new PMREMGenerator(this.r); this.env[m] = g.fromEquirectangular(t); g.dispose(); t.dispose();
      if (m === this.momento) this.luz();
    } catch (e) { console.warn('No se pudo cargar la luz ambiente; se sigue con la del cielo.', e); }
  }

  /** Lo que se ve en los vidrios: el cielo, el terreno y los árboles de esta escena, vistos desde la casa. */
  private reflejar() {
    this.reflejoSucio = this.reflejoPuedeEsperar = false;
    const v = this.volumen, visibles = [this.casa, this.cotas.lineas, ...this.lamparas].map((o) => [o, o.visible] as const);
    for (const [o] of visibles) o.visible = false;
    this.paisaje.ver(this.camara, this.controles.target, 0); this.paisaje.grupo.traverse((o) => { if (o.name === 'jardin') o.updateMatrixWorld(); });
    this.r.shadowMap.needsUpdate = true;
    const g = new PMREMGenerator(this.r), nuevo = g.fromScene(this.escena, 0, 0.2, 300, { size: CALIDADES[this.calidad].reflejo, position: new Vector3((v.min.x + v.max.x) / 2, 1.7, v.max.z + 0.5) }); g.dispose();
    for (const [o, si] of visibles) o.visible = si;
    this.reflejo?.dispose(); this.reflejo = nuevo; this.sombras = true;
    this.mats.reflejo(nuevo.texture, LUZ[this.momento].reflejo);
    this.ambiente();
  }
  /** Una sonda por ambiente: se actualiza con la persona quieta, o antes del primer cuadro al entrar. */
  private get sondaVieja() { return this.modo === 'recorrido' && !!this.caminata && this.sondaDe !== this.claveSonda; }
  private get claveSonda() { return `${this.caminata?.m.id}:${this.caminata?.persona.ambiente ?? this.sondaDe.split(':')[1]}:${this.momento}:${this.entorno}:${this.versionMat}`; }
  private versionMat = 0;
  private sondear() {
    const c = this.caminata!, d = distribucion(c.m.distribucion), a = d.ambientes.find((q) => q.id === c.persona.ambiente) ?? d.ambientes.at(-1)!, z = a.zonas[0]!, [x, zz] = aMundo(c.m, (z.x0 + z.x1) / 2, (z.z0 + z.z1) / 2), clave = this.claveSonda;
    this.paisaje.ver(this.camara, this.controles.target, 0, true); this.r.shadowMap.needsUpdate = true;
    // Se mide solo la luz directa: si la sonda se viera a sí misma, cada medición aclararía más el ambiente.
    const amb = this.escena.environmentIntensity; this.escena.environmentIntensity = 0; if (this.sonda) this.mats.sonda(this.sonda.texture, 0);
    const g = new PMREMGenerator(this.r), nuevo = g.fromScene(this.escena, 0, 0.06, 260, { size: this.calidad === 'esencial' ? 128 : 256, position: new Vector3(x, c.m.y + PISO + 1.45, zz) }); g.dispose(); this.escena.environmentIntensity = amb;
    this.mats.sonda(nuevo.texture, this.momento === 'dia' ? 1.25 : 1.1); this.sonda?.dispose(); this.sonda = nuevo; this.sondaDe = clave; this.sombras = true;
  }
  private soltarSonda() { if (!this.sonda) return; this.mats.sonda(null); this.sonda.dispose(); this.sonda = null; this.sondaDe = ''; }
  private ambiente() { const t = this.env[this.momento]?.texture ?? this.reflejo?.texture ?? null; this.escena.environment = t; this.escena.environmentRotation.y = this.env[this.momento] ? 1.9 : 0; }

  private luz() {
    const l = LUZ[this.momento], c = CIELOS[this.entorno][this.momento];
    this.sol.color.set(l.color); this.sol.intensity = l.fuerza; this.orientar(this.sol, l.sol);
    this.cielo.color.set(l.cieloColor); this.cielo.intensity = 0;
    this.cielo3d.poner(this.entorno, this.momento); this.bruma.color.set(c.horizonte);
    this.ambiente(); this.escena.environmentIntensity = l.ambiente;
    this.exponer(); this.mats.interior(l.interior); this.iluminarAdentro(); this.paisaje.entorno(this.entorno, c.suelo, l.interior); this.cotas.noche(this.momento === 'noche');
    this.ubicarLamparas();
    this.reflejoSucio = this.sombras = true; this.reflejoPuedeEsperar = false; this.invalidar();
  }

  /** Con la luz encendida, cada ventanal ilumina el deck y cada entrada tiene su aplique. */
  private ubicarLamparas() {
    const k = LUZ[this.momento].interior, mods = this.comp?.modulos ?? [];
    const de = (clase: string) => mods.flatMap((m) => m.aberturas.filter((a) => a.clase === clase).slice(0, 1).map((a) => ({ m, a })));
    const punto = ({ m, a }: { m: ModuloResuelto; a: { muro: string } }, c: number, d: number) => (a.muro === 'frente' ? aMundo(m, c, m.ancho - d) : a.muro === 'fondo' ? aMundo(m, c, d) : a.muro === 'izq' ? aMundo(m, d, c) : aMundo(m, m.largo - d, c));
    const ventanales = de('corrediza'), puertas = de('puerta').filter(({ a }) => a.desde > 0.35);
    this.lamparas.forEach((s, i) => {
      const interior = i < 3, f = interior ? ventanales[i] : puertas[i - 3]; s.visible = k > 0 && !!f;
      if (!f) return;
      if (interior) {
        const c = (f.a.desde + f.a.hasta) / 2, [x, z] = punto(f, c, 1.5), [tx, tz] = punto(f, c, -1.6);
        s.intensity = 26 * k; s.position.set(x, f.m.y + PISO + 2.25, z); s.target.position.set(tx, f.m.y - 0.1, tz);
      } else {
        const c = f.a.desde - 0.2, [x, z] = punto(f, c, -0.11), [tx, tz] = punto(f, c, 0.02);
        s.intensity = 5 * k; s.position.set(x, f.m.y + PISO + 1.7, z); s.target.position.set(tx, f.m.y, tz);
      }
      s.target.updateMatrixWorld();
    });
  }
  /** Puertas adentro el ojo se acostumbra: sube la exposición, y lo de afuera se ve más claro. */
  private exponer() { const l = LUZ[this.momento]; this.r.toneMappingExposure = l.exposicion * (this.modo !== 'recorrido' ? 1 : l.interior === 0 ? 1.12 : 1); }
  /** Artefactos del interior: solo existen mirando adentro. */
  private iluminarAdentro() {
    const mods = this.modo === 'seccion' ? this.aLaVista : this.modo === 'recorrido' && this.caminata ? [this.caminata.m] : [], n = this.calidad === 'esencial' ? 3 : 6, k = LUZ[this.momento].interior;
    const todas = mods.flatMap((m) => distribucion(m.distribucion).luces.map((l) => ({ m, l }))), paso = Math.max(1, todas.length / n);
    this.rebote.intensity = this.modo === 'recorrido' ? 0.75 * (1 - k) : 0;
    this.luces.forEach((p, i) => {
      p.visible = mods.length > 0 && i < n; const q = todas[Math.floor(i * paso)]; if (!p.visible || !q || i >= todas.length) { p.intensity = 0; return; }
      const [x, z] = aMundo(q.m, q.l.x, q.l.z); p.position.set(x, q.m.y + (q.l.tipo === 'colgante' ? PISO + 1.55 : CIELO - 0.35), z);
      p.color.copy(this.mats.tonoLuz).lerp(BLANCO, 0.6); p.intensity = 2.7 * k * Math.sqrt(paso) * (this.modo === 'seccion' ? 0.7 : 1);
    });
  }

  /** Baja una sola vez los muebles detallados y las texturas de adentro. */
  private async traerInterior() {
    if (this.adentro) return;
    const a = await import('./interior'), t = await a.texturasInterior(CALIDADES[this.calidad].textura); if (this.muerto) return;
    if (this.adentro) { for (const x of a.cadaTexturaInterior(t)) x.dispose(); return; } // dos pedidos a la vez
    this.adentro = a; this.texInt = t;
  }

  async actualizar(c: Composicion, exterior: Exterior, interior: Interior): Promise<void> {
    const turno = ++this.turno, t0 = performance.now();
    this.exterior = exterior; this.terminaciones = interior;
    this.mats.aplicar(exterior); this.mats.aplicarInterior(interior, this.texInt); this.versionMat++;
    const piel = terminacion('revestimiento', exterior.revestimiento).acabado, fr = exterior.frente === 'frente-igual' ? piel : terminacion('frente', exterior.frente).acabado;
    const visitado = this.caminata?.m.id, piso = terminacionInterior('piso', interior.piso).acabado === 'tabla' ? 'tabla' : 'ceramico', cielo = terminacionInterior('cielorraso', interior.cielorraso).acabado === 'tabla' ? 'tabla' : 'liso', alacenas = terminacionInterior('alacena', interior.alacena).acabado !== 'sin';
    const firma = JSON.stringify([c.modulos, piel, fr, piso, cielo, alacenas, this.modo, visitado]);
    if (firma !== this.firma) {
      const ac = { revestimiento: piel === 'tabla' ? 'tabla' : 'chapa', frente: fr === 'tabla' ? 'tabla' : 'chapa', piso, cielo, alacenas } as const;
      const op = (m: ModuloResuelto): OpcionesModulo => ({ ...ac, abrible: this.modo === 'seccion', ...(this.adentro && (this.modo === 'seccion' || m.id === visitado) ? { amueblar: this.adentro.amueblar } : {}) });
      const grupos = await Promise.all(c.modulos.map((m) => crearModulo(m, op(m), this.mats.de, this.op.modelos)));
      if (turno !== this.turno || this.muerto) { grupos.forEach(liberarGrupo); return; } // llegó un pedido más nuevo
      const mismas = this.comp && JSON.stringify(this.comp.modulos) === JSON.stringify(c.modulos);
      for (const o of [...this.casa.children]) { this.casa.remove(o); liberarGrupo(o as Group); }
      grupos.forEach((g, i) => { g.name = `modulo_${c.modulos[i]!.id}`; this.casa.add(g); });
      this.casa.add(construirExteriores(c, this.mats));
      this.firma = firma;
      if (!mismas) {
        const primera = !this.comp;
        this.comp = c;
        this.paisaje.actualizar(c, CALIDADES[this.calidad].vegetacion);
        const todo = [...c.modulos, ...c.decks, ...c.escalones], x0 = Math.min(...todo.map((r) => r.x0)), x1 = Math.max(...todo.map((r) => r.x1)), z0 = Math.min(...todo.map((r) => r.z0)), z1 = Math.max(...todo.map((r) => r.z1));
        this.volumenCasa = { min: new Vector3(x0, 0, z0), max: new Vector3(x1, c.altura, z1) }; this.volumen = this.volumenCasa;
        if (!c.modulos.some((m) => m.nivel === this.seccion.nivel)) this.seccion = { ...this.seccion, nivel: 0 };
        if (!c.modulos.some((m) => m.id === this.seccion.modulo && m.nivel === this.seccion.nivel)) this.seccion = { ...this.seccion, modulo: null, ambiente: null };
        if (this.modo === 'seccion') this.volumen = this.volumenSeccion();
        const centro = new Vector3((x0 + x1) / 2, 1, (z0 + z1) / 2), radio = Math.hypot(x1 - x0, z1 - z0) / 2 + 6.5;
        for (const l of [this.sol, this.cielo]) { l.target.position.copy(centro); l.target.updateMatrixWorld(); Object.assign(l.shadow.camera, { left: -radio, right: radio, top: radio, bottom: -radio, near: 1, far: 90 }); l.shadow.camera.updateProjectionMatrix(); }
        this.orientar(this.sol, LUZ[this.momento].sol); this.ubicarLamparas();
        if (this.modo !== 'recorrido') this.encuadre.ir(this.vista, this.volumen, performance.now(), primera || this.op.reducirMovimiento ? 0 : 1100);
        if (!this.reflejoSucio) this.reflejoSucio = this.reflejoPuedeEsperar = true;
        this.entrada = primera || this.op.reducirMovimiento || this.modo !== 'exterior' ? 0 : performance.now();
      }
      this.sombras = true; this.comp = c; this.aplicarSeccion(); this.medir3d();
    }
    this.comp = c;
    this.medidas.msActualizar = performance.now() - t0;
    this.invalidar();
  }
  private firma = '';
  private volumenCasa: Volumen = this.volumen;

  // --- modos -----------------------------------------------------------------------------------------------------
  private async rehacer() { if (this.comp && this.exterior && this.terminaciones) await this.actualizar(this.comp, this.exterior, this.terminaciones); }
  /** Módulos que se están mirando sin techo. */
  private get aLaVista() { return (this.comp?.modulos ?? []).filter((m) => m.nivel === this.seccion.nivel && (!this.seccion.modulo || m.id === this.seccion.modulo)); }
  private volumenSeccion(): Volumen {
    const v = { min: new Vector3(1e9, 0, 1e9), max: new Vector3(-1e9, 0, -1e9) }, { ambiente } = this.seccion;
    for (const m of this.aLaVista) {
      const zonas = distribucion(m.distribucion).ambientes.find((a) => a.id === ambiente)?.zonas ?? [{ x0: 0, x1: m.largo, z0: 0, z1: m.ancho }];
      for (const z of zonas) { const r = rectAMundo(m, z); v.min.min(new Vector3(r.x0, 0, r.z0)); v.max.max(new Vector3(r.x1, 0, r.z1)); }
      v.min.y = m.y + (ambiente ? PISO : 0); v.max.y = m.y + PISO + (ambiente ? 1.5 : 2.2);
    }
    return v;
  }
  /** Muestra u oculta componentes según el modo. Los muros que tapan la vista los resuelve `despejarMuros` en cada cuadro. */
  private aplicarSeccion() {
    const s = this.seccion, si = this.modo === 'seccion', vis = new Set(this.aLaVista.map((m) => m.id));
    for (const g of this.casa.children) {
      if (g.name === 'exteriores') { for (const o of g.children) o.visible = !(si && o.name.endsWith(':alta') && (s.nivel === 0 || !!s.modulo)); continue; }
      const m = this.comp!.modulos.find((q) => g.name === `modulo_${q.id}`)!, abierto = si && vis.has(m.id);
      g.visible = !si || abierto || (s.nivel === 1 && m.nivel === 0);
      for (const o of g.children) {
        if (o.name === 'cubierta') o.visible = !abierto; if (o.name === 'mobiliario') o.visible = !si || s.mobiliario; if (o.name === 'altos') o.visible = !(abierto && s.muros === 'bajos');
        for (const q of o.children) if (q.name.startsWith('corte_')) q.visible = abierto && q.name === (s.muros === 'bajos' ? 'corte_bajo' : 'corte_alto');
      }
    }
    const y = (this.aLaVista[0]?.y ?? 0) + PISO + (s.muros === 'bajos' ? CORTE.bajo : CORTE.alto); this.corte.constant = y - 0.006;
    this.mats.cortar(si ? [this.corte] : null); this.ocultos = '-'; this.despejarMuros(); this.iluminarAdentro(); this.exponer(); this.sombras = true;
  }
  /** Quita los muros que quedan entre la cámara y el interior; deja su arranque para que se entienda el recinto. */
  private despejarMuros() {
    if (this.modo !== 'seccion' || !this.comp) return;
    const s = this.seccion, cam = this.camara.position, clave: string[] = [], quitar = new Map<string, Set<Muro>>();
    const mira = new Vector3().subVectors(cam, this.controles.target).normalize(), auto = s.muros === 'auto' && mira.y < 0.93;
    for (const m of this.aLaVista) {
      const fuera = new Set<Muro>(); quitar.set(m.id, fuera); if (!auto) continue;
      const [ox, oz] = aMundo(m, m.largo / 2, m.ancho / 2);
      for (const w of MUROS) {
        const [px, pz] = aMundo(m, w === 'izq' ? 0 : w === 'der' ? m.largo : m.largo / 2, w === 'fondo' ? 0 : w === 'frente' ? m.ancho : m.ancho / 2), l = Math.hypot(px - ox, pz - oz);
        if (((px - ox) * mira.x + (pz - oz) * mira.z) / l > 0.12 || (m.compartidos[w].length && !s.modulo)) { fuera.add(w); clave.push(m.id + w); }
      }
    }
    const k = clave.join(); if (k === this.ocultos) return; this.ocultos = k;
    for (const m of this.aLaVista) {
      const g = this.casa.children.find((o) => o.name === `modulo_${m.id}`), fuera = quitar.get(m.id)!; if (!g) continue;
      for (const o of g.children) {
        const [clase, a, b] = o.name.split('_') as [string, Muro, Muro];
        if (clase === 'muro') o.visible = !fuera.has(a); else if (clase === 'bajo') o.visible = fuera.has(a); else if (clase === 'esquina') o.visible = !fuera.has(a) && !fuera.has(b);
        // En un modelo externo las aberturas van aparte: acompañan a su muro.
        else if (clase === 'aberturas') for (const q of o.children) { const v = m.aberturas.find((w) => q.name === `abertura_${w.id}`); if (v) q.visible = !fuera.has(v.muro); }
      }
    }
    this.sombras = true;
  }
  /** Cotas del exterior o del interior, según lo que se esté mirando. */
  private medir3d() {
    if (!this.comp) return;
    if (this.modo === 'seccion') this.cotas.interior(this.aLaVista, this.seccion.ambiente); else this.cotas.actualizar(this.comp);
    this.cotas.mostrar(this.modo === 'seccion' ? this.seccion.medidas : this.modo === 'exterior' && this.general);
  }

  /** Cada cambio de modo anula al anterior: si el interior tarda en bajar y se elige otra cosa, gana lo último. */
  private cambio = 0;
  private seccionLista = false;
  async verExterior(v: Vista = 'perspectiva') {
    this.cambio++;
    if (this.modo === 'exterior') return;
    this.modo = 'exterior'; this.seccionLista = false; this.soltarSonda(); this.caminata = null; this.dedo = null; this.controles.enabled = true; this.encuadre.salir(); this.volumen = this.volumenCasa; this.mats.modoInterior(false); this.vista = v;
    this.encuadre.ir(v, this.volumen, performance.now(), 0); await this.rehacer(); this.reflejoSucio = true; this.invalidar();
  }
  /** Casa sin techo. Se puede llamar de nuevo para cambiar qué se muestra. */
  async verSeccion(cambio: Partial<Seccion> = {}, v?: Vista) {
    const cambioN = ++this.cambio, antes = this.seccion, entra = this.modo !== 'seccion' || !this.seccionLista, s = { ...antes, ...cambio };
    if (cambio.nivel !== undefined && cambio.nivel !== antes.nivel && !cambio.modulo) s.modulo = null; if (s.modulo !== antes.modulo && !cambio.ambiente) s.ambiente = null;
    if (!this.comp?.modulos.some((m) => m.nivel === s.nivel)) s.nivel = 0;
    const venia = this.modo === 'seccion' ? 'exterior' : this.modo; this.seccion = s; this.modo = 'seccion';
    if (entra) {
      try { await this.traerInterior(); } catch (e) { if (cambioN === this.cambio) this.modo = venia; throw e; }
      if (cambioN !== this.cambio || this.muerto) return;
      this.soltarSonda(); this.caminata = null; this.dedo = null; this.controles.enabled = true; this.encuadre.salir(); this.mats.modoInterior(true); this.seccionLista = true; await this.rehacer(); if (cambioN !== this.cambio) return;
    } else { this.aplicarSeccion(); this.medir3d(); }
    const mueve = entra || s.nivel !== antes.nivel || s.modulo !== antes.modulo || s.ambiente !== antes.ambiente; this.volumen = this.volumenSeccion();
    if (v || mueve) { this.vista = v ?? (entra || !this.vista ? 'corte' : this.vista); this.encuadre.ir(this.vista, this.volumen, performance.now(), this.op.reducirMovimiento || venia === 'recorrido' ? 0 : 1200); }
    this.invalidar();
  }
  /** Entra a un módulo a la altura de los ojos, o camina hasta otro punto si ya está adentro. */
  async recorrer(modulo: string, punto?: string, directo = false): Promise<boolean> {
    const cambioN = ++this.cambio, buscar = () => this.comp?.modulos.find((q) => q.id === modulo); let m = buscar(); if (!m) return false;
    if (this.modo === 'recorrido' && this.caminata?.m.id === modulo) { const ok = this.caminata.ir(Caminata.punto(m, punto), directo || !!this.op.reducirMovimiento); this.invalidar(); this.avisar(true); return ok; }
    await this.traerInterior(); m = buscar(); if (this.muerto || !m || cambioN !== this.cambio) return false;
    this.caminata = new Caminata(m, this.caminata?.altura ?? this.alturaOjos, Caminata.punto(m, punto)); this.modo = 'recorrido'; this.seccionLista = false; this.vista = null; this.controles.enabled = false; this.giroSolo = 0; this.encuadre.cancelar(); this.encuadre.adentro = true;
    this.mats.modoInterior(true); await this.rehacer(); if (cambioN !== this.cambio) return false; this.pararse(); this.invalidar(); this.avisar(true); return true;
  }
  private alturaOjos = 1.6;
  setAltura(h: number) { this.alturaOjos = h; if (this.caminata) this.caminata.altura = h; this.invalidar(); }
  tecla(codigo: string, abajo: boolean) { const si = this.caminata?.tecla(codigo, abajo) ?? false; if (si) this.pedirMovimiento(); return si; }
  empujar(x: number, y: number) { this.caminata?.empujar(x, y); this.pedirMovimiento(); }
  soltarControles() { this.caminata?.soltar(); }
  private pedirMovimiento() { this.sucio = true; this.pedir(); }
  private pararse() { const c = this.caminata; if (!c) return; const o = c.ojo; this.camara.position.copy(o); this.controles.target.copy(o).add(c.rumbo); this.camara.lookAt(this.controles.target); }
  private aviso = 0;
  private avisar(ya = false) { const t = performance.now(); if (!this.caminata || (!ya && t - this.aviso < 90)) return; this.aviso = t; this.op.alCaminar?.(this.caminata.persona); }
  /** Giro lento alrededor de la casa, en radianes por segundo. 0 lo detiene. */
  girarSolo(v: number) { this.giroSolo = v; this.pedir(); }

  private orientar(l: DirectionalLight, d: Vector3) { l.position.copy(l.target.position).addScaledVector(d, 45); }

  setVista(v: Vista) { if (this.modo === 'recorrido') return; this.vista = v; this.encuadre.ir(v, this.volumen, performance.now(), this.op.reducirMovimiento ? 0 : 1300); this.invalidar(); }
  girar(h: number, v: number, zoom = 1) { if (this.modo === 'recorrido') return; this.vista = null; this.encuadre.girar(h, v, zoom); this.invalidar(); }
  setAmbiente(m: Momento, e: Entorno) { if (m === this.momento && e === this.entorno) return; this.momento = m; this.entorno = e; this.luz(); if (!this.env[m]) void this.cargarEntorno(m); }
  setCotas(si: boolean) { this.general = si; this.medir3d(); this.invalidar(); }
  setCalidad(c: Calidad) { if (c === this.calidad) return; this.calidad = c; this.op.automatica = false; this.aplicarCalidad(); }
  private aplicarCalidad() { this.prepararCalidad(); if (this.comp) this.paisaje.actualizar(this.comp, CALIDADES[this.calidad].vegetacion); this.luz(); }
  /** Oculta un componente en toda la casa. */
  setVisible(componente: 'cubierta' | 'equipamiento' | 'tabiques' | 'muro_frente' | 'muro_fondo', si: boolean) { this.casa.traverse((o) => { if (o.name === componente) o.visible = si; }); this.sombras = true; this.invalidar(); }

  setMargenes(m: Margenes) { this.margenes = m; this.medir(); if (this.vista) this.encuadre.ir(this.vista, this.volumen, performance.now(), this.op.reducirMovimiento || !this.medidas.cuadros ? 0 : 500); }
  medir() {
    this.w = Math.max(1, this.lienzo.clientWidth); this.h = Math.max(1, this.lienzo.clientHeight);
    this.r.setSize(this.w, this.h, false);
    const pr = this.r.getPixelRatio(); this.acum?.tamano(Math.floor(this.w * pr), Math.floor(this.h * pr), this.resolucion);
    this.encuadre.tamano(this.w, this.h, this.margenes); this.invalidar();
  }

  invalidar() { this.sucio = true; this.pedir(); }
  private pedir() { if (!this.cuadro && !this.muerto && !this.perdido) this.cuadro = requestAnimationFrame(this.paso); }

  private paso = (ahora: number) => {
    this.cuadro = 0;
    if (!this.comp) return;
    const viajando = this.encuadre.avanzar(ahora);
    if (this.caminata) { if (this.caminata.avanzar(ahora)) { this.sucio = true; this.avisar(); this.seMovia = true; } else if (this.seMovia) { this.seMovia = false; this.avisar(true); } this.pararse(); }
    else {
      if (this.giroSolo && !viajando && !this.entrada) { const dt = this.ultimo ? Math.min(0.1, (ahora - this.ultimo) / 1000) : 0; this.encuadre.girar(this.giroSolo * dt, 0); this.sucio = true; }
      if (this.controles.update()) this.sucio = true;
    }
    if (viajando) this.sucio = true;
    if (this.entrada) {
      const k = Math.min(1, (ahora - this.entrada) / 700), e = 1 - Math.pow(1 - k, 3);
      this.casa.position.y = (1 - e) * 0.35; this.sombras = this.sucio = true;
      if (k >= 1) this.entrada = 0;
    }
    if (this.sucio) {
      this.sucio = false; this.n = 0; this.quietoDesde = ahora;
      this.dibujar();
      this.vigilar(ahora, viajando);
      this.pedir();
      return;
    }
    this.ultimo = 0;
    // Tras un cambio espera un instante: si vienen varios seguidos, el reflejo se calcula una sola vez.
    if ((this.reflejoSucio || this.sondaVieja) && ahora - this.quietoDesde < 250) { this.pedir(); return; }
    // Con la sonda nueva cambia la luz del ambiente: se dibuja de nuevo y recién después se refina.
    if (this.sondaVieja) { this.sondear(); this.sucio = true; this.pedir(); return; }
    if (this.acum && this.n < this.muestras) { this.refinar(); this.pedir(); }
  };

  private seMovia = false;

  /** Cuadro en tiempo real. */
  private dibujar() {
    const t0 = performance.now();
    this.r.info.reset();
    this.encuadre.proyectar(); this.despejarMuros();
    if (this.reflejoSucio && !this.reflejoPuedeEsperar) this.reflejar();
    if (this.sondaVieja && !this.sonda) this.sondear();
    this.paisaje.ver(this.camara, this.controles.target, 0, this.modo === 'recorrido'); this.paisaje.contacto(1);
    const l = LUZ[this.momento];
    this.orientar(this.sol, l.sol); this.cielo.intensity = 0; this.escena.environmentIntensity = l.ambiente;
    if (this.sombras) { this.r.shadowMap.needsUpdate = true; this.sombras = false; }
    if (this.acum) { this.r.setRenderTarget(this.acum.base); this.r.clear(); this.r.render(this.escena, this.camara); this.r.setRenderTarget(null); this.acum.mostrar(this.r, 0); }
    else this.r.render(this.escena, this.camara);
    this.cotas.ubicar(this.camara, this.w, this.h);
    this.medidas.cuadros++; this.medidas.llamadas = this.r.info.render.calls; this.medidas.triangulos = this.r.info.render.triangles; this.medidas.msCuadro = performance.now() - t0;
  }

  /** Una pasada de luz con sol y cielo corridos. */
  private refinar() {
    if (this.reflejoSucio) this.reflejar();
    const i = ++this.n, l = LUZ[this.momento], a = this.acum!;
    const u = halton(i, 2), v = halton(i, 3), ang = u * Math.PI * 2, rad = Math.sqrt(v) * l.disco;
    const t1 = new Vector3(-l.sol.z, 0, l.sol.x).normalize(), t2 = new Vector3().crossVectors(l.sol, t1);
    this.orientar(this.sol, l.sol.clone().addScaledVector(t1, Math.cos(ang) * rad).addScaledVector(t2, Math.sin(ang) * rad).normalize());
    const h1 = halton(i, 5), h2 = halton(i, 7) * Math.PI * 2, y = Math.max(0.12, Math.sqrt(1 - h1 * 0.98)), s = Math.sqrt(1 - y * y);
    this.orientar(this.cielo, new Vector3(Math.cos(h2) * s, y, Math.sin(h2) * s));
    this.cielo.intensity = l.cielo; this.escena.environmentIntensity = l.ambiente * 0.42;
    this.encuadre.proyectar(halton(i, 2) - 0.5, halton(i, 3) - 0.5);
    this.paisaje.ver(this.camara, this.controles.target, halton(i, 11), this.modo === 'recorrido'); this.paisaje.contacto(0.35);
    this.r.shadowMap.needsUpdate = true;
    this.r.setRenderTarget(a.muestra); this.r.clear(); this.r.render(this.escena, this.camara); this.r.setRenderTarget(null);
    a.sumar(this.r, i);
    const total = this.muestras, k = Math.min(1, Math.max(0, (i - Math.min(6, total * 0.2)) / Math.min(18, total * 0.5))); a.mostrar(this.r, k * k * (3 - 2 * k));
    this.sombras = true; // la próxima vez que se mueva, la sombra vuelve a su lugar
    if (i === this.muestras) this.encuadre.proyectar();
  }
  private get muestras() { const m = CALIDADES[this.calidad].muestras; return m && this.op.muestras ? this.op.muestras : m; }
  get refinado(): boolean { return !this.sucio && !this.sondaVieja && this.n >= this.muestras; }

  /** Si el movimiento va por debajo de ~28 cuadros por segundo de forma sostenida, baja un nivel. */
  private vigilar(ahora: number, viajando: boolean) {
    if (this.ultimo && ahora - this.ultimo < 1000 && (viajando || this.controles.enabled || this.caminata)) this.tiempos.push(ahora - this.ultimo);
    this.ultimo = ahora;
    if (this.tiempos.length < 40) return;
    const medio = [...this.tiempos].sort((a, b) => a - b)[20]!; this.tiempos = [];
    if (!this.op.automatica || medio < 36) return;
    // Primero menos resolución solo mientras se mueve; si no alcanza, un nivel menos de calidad.
    if (this.resolucion > 0.6) { this.resolucion = this.resolucion > 0.8 ? 0.75 : 0.55; this.medir(); return; }
    if (this.calidad === 'esencial') return;
    this.resolucion = 1;
    this.calidad = this.calidad === 'maxima' ? 'alta' : 'esencial'; this.aplicarCalidad(); this.op.alCambiarCalidad?.(this.calidad);
  }

  /** Imagen del encuadre actual sobre el fondo de la escena. `ancho`: en píxeles; sin indicar, el de la pantalla. */
  async captura(ancho?: number): Promise<Blob> {
    const pr = this.r.getPixelRatio(), limite = this.r.capabilities.maxTextureSize, k = ancho ? Math.min(ancho, limite) / this.w : pr, grande = k > pr * 1.01, previo = this.acum;
    const c = document.createElement('canvas');
    try {
      if (grande) { this.r.setPixelRatio(k); this.r.setSize(this.w, this.h, false); this.acum = new Acumulador(0); this.acum.tamano(this.lienzo.width, this.lienzo.height); }
      this.dibujar(); this.n = 0; for (let i = 0, n = Math.min(grande ? 40 : 32, this.muestras); i < n; i++) { this.refinar(); if (grande && i % 4 === 3) await new Promise((ok) => setTimeout(ok)); if (this.perdido) throw new Error('Se interrumpió el dibujo'); }
      this.acum!.mostrar(this.r, 1);
      c.width = this.lienzo.width; c.height = this.lienzo.height; c.getContext('2d')!.drawImage(this.lienzo, 0, 0);
    } finally { if (grande) { this.acum!.liberar(); this.acum = previo; this.r.setPixelRatio(pr); this.medir(); } this.invalidar(); }
    const x = c.getContext('2d')!;
    x.fillStyle = this.modo === 'recorrido' ? '#6b665c' : this.momento === 'noche' ? '#d5c9b6' : '#62665a'; const px = Math.max(12, Math.round(c.width / 90)); x.font = `500 ${px}px "Manrope Variable", sans-serif`;
    x.fillText('TRAZOFINO Studio · Prototipo con terminaciones y combinaciones provisionales', px * 2, c.height - px * 2);
    return new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('Sin imagen'))), 'image/png'));
  }

  get memoria() { const m = this.r.info.memory; return { geometrias: m.geometries, texturas: m.textures }; }
  /** Memoria gráfica calculada desde el tamaño de cada recurso, en MB. No es una lectura de la placa. */
  get memoriaGpu() {
    let mapas = 0, mallas = 0, sombras = 0;
    for (const t of [...cadaTextura(this.tex), ...this.paisaje.texturas, ...(this.adentro && this.texInt ? this.adentro.cadaTexturaInterior(this.texInt) : [])]) { const i = t.image as { width: number; height: number }; mapas += i.width * i.height * 4 * 1.333; }
    const vistas = new Set<unknown>();
    this.escena.traverse((o) => { if (!(o instanceof Mesh)) return; const g = o.geometry; if (!vistas.has(g)) { vistas.add(g); for (const a of [...Object.values(g.attributes), g.index]) if (a) mallas += (a as { array: ArrayLike<number> & { byteLength: number } }).array.byteLength; } const im = (o as unknown as { instanceMatrix?: { array: Float32Array } }).instanceMatrix; if (im) mallas += im.array.byteLength; });
    for (const l of [this.sol, this.cielo, ...this.lamparas]) if (l.shadow?.map) sombras += l.shadow.map.width * l.shadow.map.height * 4;
    const px = this.lienzo.width * this.lienzo.height, ms = Math.max(1, CALIDADES[this.calidad].msaa), buffers = px * (4 * 8 + 4 + ms * 12 + 8), q = CALIDADES[this.calidad].reflejo, reflejos = q * q * 6 * 8 * 1.4 + Object.keys(this.env).length * 256 * 256 * 6 * 8 * 1.4;
    const mb = (v: number) => Math.round(v / 104857.6) / 10;
    return { mapas: mb(mapas), mallas: mb(mallas), sombras: mb(sombras), buffers: mb(buffers), reflejos: mb(reflejos), total: mb(mapas + mallas + sombras + buffers + reflejos) };
  }
  get estado() { return { calidad: this.calidad, momento: this.momento, entorno: this.entorno, vista: this.vista, posicion: this.camara.position.toArray(), objetivo: this.controles.target.toArray(), muestras: this.n, modo: this.modo, seccion: this.seccion, persona: this.caminata?.persona ?? null, resolucion: this.resolucion, ocultos: this.ocultos }; }
  get objeto() { return this.casa; }
  get composicion() { return this.comp; }

  /** Primer módulo como GLB (base64), sin texturas: los materiales viajan solo como nombre de ranura. */
  async exportarGlb(): Promise<string> {
    const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
    const g = this.casa.children[0]!.clone(true); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
    const mats = new Map<string, MeshStandardMaterial>();
    g.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const n = (o.material as MeshStandardMaterial).name; if (!mats.has(n)) { const m = new MeshStandardMaterial({ color: (o.material as MeshStandardMaterial).color, vertexColors: true }); m.name = n; mats.set(n, m); }
      o.material = mats.get(n)!;
    });
    const buf = new Uint8Array((await new GLTFExporter().parseAsync(g, { binary: true })) as ArrayBuffer);
    let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192));
    return btoa(s);
  }

  liberar() {
    this.muerto = true; cancelAnimationFrame(this.cuadro);
    this.lienzo.removeEventListener('pointerdown', this.agarrar); this.lienzo.removeEventListener('pointermove', this.arrastrar); for (const e of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.lienzo.removeEventListener(e, this.soltar);
    if (this.adentro && this.texInt) for (const x of this.adentro.cadaTexturaInterior(this.texInt)) { (x.image as { close?: () => void })?.close?.(); x.dispose(); }
    this.lienzo.removeEventListener('webglcontextlost', this.alPerder); this.lienzo.removeEventListener('webglcontextrestored', this.alVolver);
    this.controles.dispose(); for (const o of this.casa.children) liberarGrupo(o as Group);
    this.paisaje.liberar(); this.cielo3d.liberar(); this.reflejo?.dispose(); this.sonda?.dispose(); this.cotas.liberar(); this.mats.liberar(); liberarTexturas(this.tex); this.acum?.liberar();
    for (const l of [this.sol, this.cielo, ...this.lamparas, ...this.luces]) l.dispose(); for (const e of Object.values(this.env)) e?.dispose(); this.r.dispose();
  }
}
