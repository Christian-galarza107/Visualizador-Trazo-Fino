import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { deEnlace, aEnlace, leer, serializar, type Configuracion, type Lectura } from '../estado/config';
import { Tienda } from '../estado/tienda';
import { distribucion, type ModuloConfigurado } from '../catalogo';
import { calidadInicial, CALIDADES, type Calidad } from '../motor3d/calidad';
import { ENTORNOS, MOMENTOS, type Entorno, type Momento } from '../motor3d/ambientes';
import type { Motor, Persona } from '../motor3d/motor';
import { direccionPublica } from '../estado/enlace';
import { componer, type ModuloResuelto } from '../reglas/composicion';
import { evaluar, propuestaActual } from '../reglas/evaluar';
import isotipo from '../marca/isotipo.png';
import { Composicion, Escala, Exterior, Interior, TuCasa, type PropsCapitulo } from './Capitulos';
import { Icono } from './Iconos';
import { Palanca } from './Palanca';
import { Planta } from './Planta';
import { PlanoArq } from './PlanoArq';
import { guion, Presentacion, type Paso } from './Presentacion';

const CAPITULOS = [
  { id: 'modulos', nombre: 'Módulos', Vista: Escala }, { id: 'composicion', nombre: 'Composición', Vista: Composicion },
  { id: 'exterior', nombre: 'Exterior', Vista: Exterior }, { id: 'interior', nombre: 'Interior', Vista: Interior }, { id: 'proyecto', nombre: 'Mi proyecto', Vista: TuCasa },
] as const;
/** Las cuatro formas de mirar la casa. */
type Mirar = 'exterior' | 'seccion' | 'planta' | 'recorrido';
const MODOS: [Mirar, string][] = [['exterior', 'Exterior'], ['seccion', 'Sin techo'], ['planta', 'Planta'], ['recorrido', 'Recorrido']];
const VISTAS = [['perspectiva', 'Perspectiva'], ['frente', 'Frente'], ['lateral', 'Lateral'], ['contrafrente', 'Contrafrente'], ['superior', 'Superior']] as const;
const VISTAS_SECCION = [['corte', 'Perspectiva'], ['axonometrica', 'Axonométrica'], ['superior', 'Superior']] as const;
type Vista = (typeof VISTAS)[number][0] | (typeof VISTAS_SECCION)[number][0];
interface Dentro { nivel: 0 | 1; modulo: string | null; ambiente: string | null; muros: 'auto' | 'completos' | 'bajos'; mobiliario: boolean }
/** Los PDF de los planos son opcionales: si no están, el acceso no se muestra. */
const PDF = import.meta.glob<{ default: string }>('../planos/*.pdf', { query: '?url' });
const PLANOS = { S: PDF['../planos/modulo-s.pdf'], M: PDF['../planos/modulo-m.pdf'] };
/** "Módulo S 2" cuando hay más de uno del mismo tipo. */
const nombreDe = (m: ModuloResuelto, todos: ModuloResuelto[]) => { const i = todos.filter((q) => q.tipo === m.tipo); return `${m.tipo}${i.length > 1 ? ` ${i.indexOf(m) + 1}` : ''}`; };
const CLAVE = 'trazofino-studio.v1';

const params = new URLSearchParams(location.search);
function recuperar(): { config?: Configuracion; error?: string; nota?: string } {
  const cod = /^#p=([\w-]+)$/.exec(location.hash)?.[1];
  const de = (l: Lectura) => (l.ok ? { config: l.config, nota: l.nota } : { error: l.error });
  if (cod) return de(deEnlace(cod));
  try { const t = localStorage.getItem(CLAVE); if (t) { const l = leer(t); if (l.ok) return { config: l.config, nota: l.nota }; } } catch { /* sin almacenamiento */ }
  return {};
}
const calidadPedida = params.get('calidad') as Calidad | null;

/** Hoja inferior del teléfono. En pantallas grandes el panel siempre está completo. */
type Hoja = 'cerrada' | 'media' | 'completa';
const publica = direccionPublica(location);

function useNumero(v: number): number {
  const [x, setX] = useState(v), de = useRef(v);
  useEffect(() => {
    if (de.current === v || matchMedia('(prefers-reduced-motion: reduce)').matches) { de.current = v; setX(v); return; }
    const a = de.current, t0 = performance.now(); let id = 0;
    const paso = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / 700)), e = 1 - (1 - k) ** 3; de.current = a + (v - a) * e; setX(de.current); if (k < 1) id = requestAnimationFrame(paso); };
    id = requestAnimationFrame(paso); return () => cancelAnimationFrame(id);
  }, [v]);
  return Math.round(x);
}

export function App() {
  const inicio = useMemo(recuperar, []);
  const tienda = useMemo(() => new Tienda(inicio.config), []);
  const [config, setConfig] = useState(tienda.config);
  const [cap, setCap] = useState(0);
  const [vista, setVista] = useState<Vista | null>('perspectiva');
  const [mirar, setMirar] = useState<Mirar>('exterior');
  const [dentro, setDentro] = useState<Dentro>({ nivel: 0, modulo: null, ambiente: null, muros: 'auto', mobiliario: true });
  const [persona, setPersona] = useState<Persona | null>(null);
  const [altura, setAltura] = useState(1.6);
  const [opciones, setOpciones] = useState(false);
  const [telon, setTelon] = useState(false);
  const [oculta, setOculta] = useState(false);
  const [pasos, setPasos] = useState<Paso[] | null>(null);
  const [giro, setGiro] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [a, setA] = useState<Pick<Configuracion, 'exterior' | 'interior'> | null>(null);
  const [lado, setLado] = useState<'a' | 'b'>('b');
  const [momento, setMomento] = useState<Momento>('dia');
  const [entorno, setEntorno] = useState<Entorno>('jardin');
  const [ambiente, setAmbiente] = useState(false);
  const [cotas, setCotas] = useState<Record<Mirar, boolean>>({ exterior: false, seccion: false, planta: true, recorrido: false });
  const [calidad, setCalidad] = useState<Calidad>(calidadPedida && calidadPedida in CALIDADES ? calidadPedida : calidadInicial());
  const [listo, setListo] = useState(false);
  const [sin3d, setSin3d] = useState<'no' | 'incompatible' | 'pausado'>('no');
  const [menu, setMenu] = useState(false);
  const [hoja, setHoja] = useState<Hoja>('media');
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(inicio.error ? { texto: inicio.error, error: true } : inicio.nota ? { texto: inicio.nota } : null);
  const [dicho, setDicho] = useState('');

  const lienzo = useRef<HTMLCanvasElement>(null), capa = useRef<HTMLDivElement>(null), panel = useRef<HTMLElement>(null), cuerpo = useRef<HTMLDivElement>(null), archivo = useRef<HTMLInputElement>(null), motor = useRef<Motor | null>(null), menuRef = useRef<HTMLDivElement>(null), ambRef = useRef<HTMLDivElement>(null), opcRef = useRef<HTMLDivElement>(null), estudio = useRef<HTMLDivElement>(null), pedido = useRef(0), hojaRef = useRef<Hoja>('media'), arrastre = useRef<{ y: number; alto: number; movio: boolean } | null>(null);
  hojaRef.current = hoja;
  const libre = oculta || !!pasos, libreRef = useRef(false); libreRef.current = libre;
  const comp = useMemo(() => componer(config.modulos), [config.modulos]);
  const evaluacion = useMemo(() => evaluar(config.modulos), [config.modulos]);
  const m2 = useNumero(comp.superficie.cubierta);

  useEffect(() => tienda.suscribir((c) => { setConfig(c); setLado('b'); try { localStorage.setItem(CLAVE, serializar(c)); } catch { /* privado */ } }), []);
  useEffect(() => { if (!aviso) return; const id = setTimeout(() => setAviso(null), aviso.error || aviso.texto.length > 80 ? 9000 : 4000); return () => clearTimeout(id); }, [aviso]);

  const margenes = useCallback(() => {
    const p = panel.current, l = lienzo.current; if (!p || !l) return;
    if (libreRef.current) { motor.current?.setMargenes({ arriba: 0, derecha: 0, abajo: 0, izquierda: 0 }); return; }
    // Con la hoja completa la casa queda tapada: no se reencuadra, así al bajarla sigue donde estaba.
    if (hojaRef.current === 'completa') return;
    const r = p.getBoundingClientRect(), w = l.clientWidth, h = l.clientHeight, movil = matchMedia('(max-width: 899px)').matches;
    motor.current?.setMargenes(movil ? { arriba: 116, derecha: 0, abajo: Math.max(0, h - r.top) + 60, izquierda: 0 } : { arriba: 76, derecha: w - r.left, abajo: l.clientWidth < 1181 ? 190 : 150, izquierda: 0 });
  }, []);

  // El motor se carga aparte: la interfaz aparece antes que el 3D.
  useEffect(() => {
    let vivo = true, ro: ResizeObserver | undefined;
    void (async () => {
      const prueba = document.createElement('canvas');
      if (params.has('sin3d') || !prueba.getContext('webgl2')) { setSin3d('incompatible'); return; }
      prueba.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
      try {
        const { Motor } = await import('../motor3d/motor');
        if (!vivo) return;
        const glb = params.get('modelo') === 'glb' ? { S: { clase: 'glb' as const, url: './modelos/prueba-s.glb' } } : undefined;
        const m = await Motor.crear(lienzo.current!, {
          calidad, momento, entorno, capaCotas: capa.current!, automatica: !calidadPedida, reducirMovimiento: matchMedia('(prefers-reduced-motion: reduce)').matches, modelos: glb, escala: params.has('prueba') ? Number(params.get('escala')) || undefined : undefined, muestras: params.has('prueba') ? Number(params.get('muestras')) || undefined : undefined,
          alCambiarCalidad: setCalidad, alPerderContexto: (p) => setSin3d(p ? 'pausado' : 'no'), alCaminar: setPersona,
        });
        if (!vivo) { m.liberar(); return; }
        motor.current = m; if (import.meta.env.DEV || params.has('prueba')) Object.assign(window, { __motor: m });
        margenes();
        await m.actualizar(componer(tienda.config.modulos), tienda.config.exterior, tienda.config.interior);
        if (!vivo) return;
        setListo(true);
        ro = new ResizeObserver(() => { m.medir(); margenes(); }); ro.observe(lienzo.current!);
      } catch (e) { console.error(e); setSin3d('incompatible'); }
    })();
    return () => { vivo = false; ro?.disconnect(); motor.current?.liberar(); motor.current = null; };
  }, []);

  const materiales = lado === 'a' && a ? a : config;
  useEffect(() => { if (listo) motor.current?.actualizar(comp, materiales.exterior, materiales.interior).catch(() => setAviso({ texto: 'No se pudo cargar el modelo 3D. Revisá la conexión y volvé a intentar.', error: true })); }, [comp, materiales, listo]);
  useEffect(() => { Object.assign(document.documentElement.dataset, { momento, entorno }); motor.current?.setAmbiente(momento, entorno); }, [momento, entorno, listo]);
  useEffect(() => { if (mirar === 'exterior') motor.current?.setCotas(cotas.exterior); else if (mirar === 'seccion') void motor.current?.verSeccion({ medidas: cotas.seccion }); }, [cotas, listo]);
  useEffect(() => margenes(), [libre]);
  // Reencuadra cuando el panel termina de cambiar de tamaño, tarde lo que tarde el equipo.
  useEffect(() => {
    let id = 0; const o = new ResizeObserver(() => { clearTimeout(id); id = window.setTimeout(margenes, 90); });
    o.observe(panel.current!); return () => { clearTimeout(id); o.disconnect(); };
  }, []);
  useEffect(() => { cuerpo.current?.scrollTo(0, 0); }, [cap]);
  useLayoutEffect(() => {
    if (!menu && !ambiente && !opciones) return;
    const fuera = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(menu ? menuRef : ambiente ? ambRef : opcRef).current?.contains(e.target as Node)) { setMenu(false); setAmbiente(false); setOpciones(false); } };
    addEventListener('pointerdown', fuera); addEventListener('keydown', fuera);
    return () => { removeEventListener('pointerdown', fuera); removeEventListener('keydown', fuera); };
  }, [menu, ambiente, opciones]);

  // --- formas de mirar -------------------------------------------------------------------------------------------
  const dentroRef = useRef(dentro); dentroRef.current = dentro; const mirarRef = useRef(mirar); mirarRef.current = mirar;
  /** Telón breve entre afuera y adentro: evita que la cámara atraviese la casa. */
  const conTelon = async (hacer: () => Promise<unknown>) => { setTelon(true); await new Promise((ok) => setTimeout(ok, 230)); try { await hacer(); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); } finally { setTelon(false); } };
  const ir = async (que: Mirar, op: { vista?: Vista; dentro?: Partial<Dentro>; modulo?: string; punto?: string } = {}) => {
    const m = motor.current, de = mirarRef.current, turno = ++pedido.current, vigente = () => turno === pedido.current;
    const d = { ...dentroRef.current, ...op.dentro }; if (op.dentro?.nivel !== undefined && op.dentro.nivel !== dentroRef.current.nivel) { d.modulo = op.dentro.modulo ?? null; d.ambiente = null; } if (op.dentro && 'modulo' in op.dentro && !op.dentro.ambiente) d.ambiente = null;
    setDentro(d); dentroRef.current = d; setMirar(que); mirarRef.current = que; setOpciones(false);
    if (que !== 'recorrido') setPersona(null);
    // En el teléfono, caminar necesita la pantalla: la hoja se pliega sola y vuelve al salir.
    if (matchMedia('(max-width: 899px)').matches && (que === 'recorrido') !== (de === 'recorrido')) setHoja(que === 'recorrido' ? 'cerrada' : 'media');
    if (!m) return;
    try {
      if (que === 'exterior') { const v = (op.vista ?? 'perspectiva') as (typeof VISTAS)[number][0]; if (de === 'recorrido' || de === 'planta') await conTelon(async () => { await m.verExterior(v); m.setVista(v); }); else { await m.verExterior(v); if (vigente()) m.setVista(v); } if (vigente()) setVista(v); }
      else if (que === 'seccion') { const v = op.vista ?? (de === 'seccion' ? undefined : 'corte'), hacer = () => m.verSeccion({ ...d, medidas: cotas.seccion }, v); if (de === 'recorrido' || de === 'planta') await conTelon(hacer); else await hacer(); if (vigente() && v) setVista(v); }
      else if (que === 'recorrido') {
        const mods = m.composicion?.modulos ?? comp.modulos, id = op.modulo ?? (de === 'recorrido' ? m.estado.persona?.modulo : undefined) ?? d.modulo ?? mods.find((q) => q.nivel === d.nivel)?.id ?? mods[0]!.id;
        if (de === 'recorrido' && m.estado.persona?.modulo === id) await m.recorrer(id, op.punto); else { const q = distribucion(mods.find((x) => x.id === id)!.distribucion), p = op.punto ?? q.puntos.find((x) => x.ambiente === d.ambiente)?.id; await conTelon(() => m.recorrer(id, p)); }
        if (vigente()) { setVista(null); lienzo.current?.focus({ preventScroll: true }); }
      }
    } catch (e) { console.warn(e); if (vigente()) { setMirar('exterior'); mirarRef.current = 'exterior'; void m.verExterior(); setAviso({ texto: 'No se pudo cargar el interior. Revisá la conexión y volvé a intentar.', error: true }); } }
  };
  const irRef = useRef(ir); irRef.current = ir;
  // Al cambiar los módulos, el recorrido y la planta no pueden quedar en uno que ya no está.
  useEffect(() => {
    const d = dentroRef.current, ok = comp.modulos.some((m) => m.nivel === d.nivel && (!d.modulo || m.id === d.modulo));
    if (!ok) { const n = { ...d, nivel: 0 as const, modulo: null, ambiente: null }; setDentro(n); dentroRef.current = n; }
    if (mirarRef.current === 'recorrido') void irRef.current('exterior');
  }, [comp]);
  const elegirCap = (i: number) => { setCap(i); const id = CAPITULOS[i]!.id; if (id === 'interior' && mirarRef.current === 'exterior') void ir('seccion'); if (id === 'exterior' && mirarRef.current !== 'exterior') void ir('exterior'); };
  const restablecer = () => { if (mirar === 'recorrido') { const m = comp.modulos.find((q) => q.id === persona?.modulo); if (m) void motor.current?.recorrer(m.id, distribucion(m.distribucion).puntos[0]!.id, true); } else if (mirar === 'planta') setZoomPlanta((k) => k + 1); else void ir(mirar, { vista: mirar === 'seccion' ? 'corte' : 'perspectiva', ...(mirar === 'seccion' ? { dentro: { modulo: null, ambiente: null } } : {}) }); };
  const [zoomPlanta, setZoomPlanta] = useState(0);
  // Con un menú abierto, Escape cierra el menú y no saca a la persona del recorrido.
  const abiertoRef = useRef(false); abiertoRef.current = menu || ambiente || opciones;
  // Caminar con el teclado
  useEffect(() => {
    if (mirar !== 'recorrido') return;
    const t = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement, m = motor.current; if (!m || e.ctrlKey || e.metaKey || e.altKey || el.closest?.('[role=tablist], input')) return;
      if (e.type === 'keydown' && e.key === 'Escape' && !libreRef.current && !abiertoRef.current) { void irRef.current('exterior'); return; }
      if (m.tecla(e.code, e.type === 'keydown')) e.preventDefault();
    }, suelta = () => motor.current?.soltarControles();
    addEventListener('keydown', t); addEventListener('keyup', t); addEventListener('blur', suelta); return () => { suelta(); removeEventListener('keydown', t); removeEventListener('keyup', t); removeEventListener('blur', suelta); };
  }, [mirar]);
  useEffect(() => { motor.current?.setAltura(altura); }, [altura, listo]);
  useEffect(() => { if (!oculta) return; const t = (e: KeyboardEvent) => { if (e.key === 'Escape') setOculta(false); }; addEventListener('keydown', t); return () => removeEventListener('keydown', t); }, [oculta]);

  // --- presentación ----------------------------------------------------------------------------------------------
  const previo = useRef<{ mirar: Mirar; momento: Momento; dentro: Dentro } | null>(null), propuesta = propuestaActual(config.modulos), nombre = propuesta?.nombre ?? 'Tu composición';
  const pantalla = async (si: boolean) => { const e = estudio.current!; try { if (si && !document.fullscreenElement) await e.requestFullscreen?.(); else if (!si && document.fullscreenElement) await document.exitFullscreen(); } catch { /* el navegador puede no permitirlo: la presentación sigue igual */ } };
  const presentar = () => { previo.current = { mirar, momento, dentro }; setMenu(false); setPasos(guion(comp, nombre)); void pantalla(true); };
  const terminar = () => { const p = previo.current; motor.current?.girarSolo(0); setPasos(null); void pantalla(false); if (p) { setMomento(p.momento); void ir(p.mirar === 'recorrido' ? 'exterior' : p.mirar, { dentro: p.dentro }); } };
  const giroRef = useRef(giro); giroRef.current = giro; const rueda = useRef(false);
  const girar = () => motor.current?.girarSolo(rueda.current && giroRef.current && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.045 : 0);
  const aplicarPaso = async ({ escena: e }: Paso) => {
    const m = motor.current; rueda.current = e.que === 'exterior' || e.que === 'seccion'; m?.girarSolo(0); setMomento(e.momento);
    const todo: Partial<Dentro> = { modulo: null, ambiente: null, muros: 'auto', mobiliario: true };
    if (e.que === 'exterior') await ir('exterior', { vista: e.vista, dentro: { ...todo, nivel: 0 } }); else if (e.que === 'recorrido') await ir('recorrido', { modulo: e.modulo, punto: e.punto }); else if (e.que === 'planta') await ir('planta', { dentro: { ...todo, nivel: e.nivel } }); else await ir('seccion', { vista: e.vista, dentro: { ...todo, nivel: e.nivel } });
    girar();
  };
  useEffect(girar, [giro]);

  const abrirHoja = () => { if (hojaRef.current === 'cerrada') setHoja('media'); };
  // El asa se arrastra o se toca: sube o baja la hoja entre sus tres alturas.
  const asa = {
    onPointerDown: (e: PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); arrastre.current = { y: e.clientY, alto: panel.current!.offsetHeight, movio: false }; },
    onPointerMove: (e: PointerEvent) => {
      const a = arrastre.current, p = panel.current!; if (!a) return;
      const dy = a.y - e.clientY; if (!a.movio && Math.abs(dy) < 6) return;
      a.movio = true; p.style.transition = 'none'; p.style.height = `${Math.min(innerHeight * 0.88, Math.max(64, a.alto + dy))}px`;
    },
    onPointerUp: (e: PointerEvent) => {
      const a = arrastre.current, p = panel.current!; if (!a) return; if (!a.movio) return;
      const f = p.offsetHeight / innerHeight, dy = a.y - e.clientY, orden: Hoja[] = ['cerrada', 'media', 'completa'];
      p.style.transition = p.style.height = '';
      const cerca: Hoja = f < 0.25 ? 'cerrada' : f < 0.64 ? 'media' : 'completa';
      // Un gesto corto y decidido también cambia de altura.
      setHoja(cerca !== hojaRef.current ? cerca : Math.abs(dy) > 44 ? orden[Math.min(2, Math.max(0, orden.indexOf(hojaRef.current) + Math.sign(dy)))]! : cerca);
    },
    onPointerCancel: () => { arrastre.current = null; panel.current!.style.height = panel.current!.style.transition = ''; },
    onClick: () => { const movio = arrastre.current?.movio; arrastre.current = null; if (!movio) setHoja(hojaRef.current === 'media' ? 'completa' : 'media'); },
  };

  const irVista = (v: Vista) => { setVista(v); motor.current?.setVista(v); setOpciones(false); };
  const bajar = (b: Blob, nombre: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const sacar = async (ancho?: number) => {
    setMenu(false); if (!motor.current || ocupado) return; if (mirar === 'planta') { bajarPlanta(); return; }
    setOcupado(true); if (ancho) setAviso({ texto: 'Preparando la imagen en alta resolución…' });
    try { bajar(await motor.current.captura(ancho), 'trazofino-studio.png'); setAviso({ texto: 'Imagen guardada.' }); } catch { setAviso({ texto: 'No se pudo guardar la imagen.', error: true }); } finally { setOcupado(false); }
  };
  /** La planta se guarda como dibujo vectorial, con los estilos adentro. */
  const bajarPlanta = () => {
    const o = document.querySelector('.plano-arq svg'); if (!o) return; const c = o.cloneNode(true) as SVGElement, de = o.querySelectorAll('*'); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    c.querySelectorAll('*').forEach((e, i) => { const s = getComputedStyle(de[i]!); e.setAttribute('style', ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'vector-effect', 'font-family', 'font-weight', 'text-anchor', 'opacity', 'paint-order'].map((k) => `${k}:${s.getPropertyValue(k)}`).join(';')); });
    bajar(new Blob([new XMLSerializer().serializeToString(c)], { type: 'image/svg+xml' }), `trazofino-planta-${dentro.nivel ? 'alta' : 'baja'}.svg`); setAviso({ texto: 'Planta guardada.' });
  };
  const acciones = {
    hayPlanos: !!PLANOS.S && !!PLANOS.M,
    guardar: () => { bajar(new Blob([serializar(tienda.config)], { type: 'application/json' }), 'trazofino-proyecto.json'); setAviso({ texto: 'Proyecto guardado en tu equipo.' }); setMenu(false); },
    abrir: () => { archivo.current?.click(); setMenu(false); },
    compartir: !publica ? undefined : async () => {
      setMenu(false); const u = `${location.href.replace(/[?#].*/, '')}#p=${aEnlace(tienda.config)}`;
      try { await navigator.clipboard.writeText(u); setAviso({ texto: 'Enlace copiado.' }); } catch { history.replaceState(null, '', u); setAviso({ texto: 'El enlace quedó en la barra de direcciones: copialo desde ahí.' }); }
    },
    imagen: () => sacar(),
    // En teléfonos la memoria no alcanza para 4K: se baja a un ancho seguro.
    imagenGrande: () => sacar(matchMedia('(pointer: coarse)').matches ? 2400 : 3840),
    planos: async (cual: 'S' | 'M') => {
      const traer = PLANOS[cual]; if (!traer) return;
      const v = open('', '_blank'); // antes de esperar: si no, el navegador lo toma como ventana emergente
      try { const b = await (await fetch((await traer()).default)).blob(), u = URL.createObjectURL(new Blob([b], { type: 'application/pdf' })); if (v) v.location.href = u; else bajar(b, `plano-modulo-${cual.toLowerCase()}.pdf`); setTimeout(() => URL.revokeObjectURL(u), 60_000); }
      catch { v?.close(); setAviso({ texto: 'No se pudo abrir el plano.', error: true }); }
    },
  };
  const abrirArchivo = async (e: Event) => {
    const i = e.currentTarget as HTMLInputElement, f = i.files?.[0]; if (!f) return;
    const l = f.size > 60_000 ? leer('x'.repeat(50_001)) : leer(await f.text()); i.value = '';
    if (!l.ok) { setAviso({ texto: l.error, error: true }); return; }
    tienda.reemplazar(l.config); setA(null); setAviso({ texto: l.nota ?? 'Proyecto abierto.' });
  };
  const elegirModulos = (m: ModuloConfigurado[], d: string) => { const r = tienda.modulos(m); if (r.ok) setDicho(`${d}. Superficie: ${componer(m).superficie.cubierta} metros cuadrados.`); else setAviso({ texto: r.motivo, error: true }); };
  const enPiso = comp.modulos.filter((m) => m.nivel === dentro.nivel), foco = mirar === 'recorrido' ? comp.modulos.find((m) => m.id === persona?.modulo) : enPiso.find((m) => m.id === dentro.modulo) ?? enPiso[0];
  const irAmbiente = (id: string | null) => { if (!foco) return; if (mirar === 'recorrido') { const p = distribucion(foco.distribucion).puntos.find((q) => q.ambiente === id); if (p) void ir('recorrido', { modulo: foco.id, punto: p.id }); else void ir('seccion', { dentro: { ambiente: id, modulo: id ? foco.id : null } }); } else void ir(mirar === 'planta' ? 'planta' : 'seccion', { dentro: { ambiente: id, modulo: id ? foco.id : comp.modulos.length > 1 ? dentro.modulo : null } }); };
  const props: PropsCapitulo = {
    config, evaluacion, elegirModulos, elegirTerminacion: (g, id) => { tienda.terminacion(g, id); setLado('b'); }, elegirInterior: (g, id) => { tienda.interior(g, id); setLado('b'); }, acciones,
    comparar: { guardada: !!a, mirando: lado, fijar: () => { setA({ exterior: config.exterior, interior: config.interior }); setLado('b'); setAviso({ texto: 'Guardada como A. Cambiá materiales y alterná entre A y B.' }); }, mirar: setLado, quitar: () => { setA(null); setLado('b'); } },
    adentro: foco && mirar !== 'exterior' && listo ? { modulo: foco, ambiente: mirar === 'recorrido' ? persona?.ambiente ?? null : dentro.ambiente, mirar: irAmbiente } : null,
  };
  const Cap = CAPITULOS[cap]!.Vista;
  const teclas = (e: KeyboardEvent) => {
    const m = motor.current, p = 0.14; if (!m || mirar === 'recorrido') return;
    const k: Record<string, () => void> = { ArrowLeft: () => m.girar(-p, 0), ArrowRight: () => m.girar(p, 0), ArrowUp: () => m.girar(0, -p / 2), ArrowDown: () => m.girar(0, p / 2), '+': () => m.girar(0, 0, 0.9), '-': () => m.girar(0, 0, 1.1) };
    if (k[e.key]) { e.preventDefault(); k[e.key]!(); setVista(null); }
  };

  return (
    <div class={`studio hoja-${hoja} mira-${mirar} ${libre ? 'libre' : ''}`} ref={estudio}>
      <main class="escena">
        <div class="velo" />
        <canvas ref={lienzo} class={listo ? 'visible' : ''} tabIndex={0} role="img" aria-label={mirar === 'recorrido' ? 'Recorrido por el interior. Usá las flechas o W, A, S y D para caminar y arrastrá para mirar. Escape vuelve al exterior.' : 'Modelo 3D de la casa. Usá las flechas para girar y las teclas más y menos para acercar o alejar.'} onKeyDown={teclas} onPointerDown={() => setVista(null)} onWheel={() => setVista(null)} />
        {mirar === 'planta' && <div class="hoja-plano"><PlanoArq key={zoomPlanta} comp={comp} nivel={dentro.nivel} modulo={dentro.modulo} ambiente={dentro.ambiente} mobiliario={dentro.mobiliario} medidas={cotas.planta} elegirAmbiente={(m, id) => ir('planta', { dentro: { ambiente: dentro.ambiente === id ? null : id, ...(comp.modulos.length > 1 ? {} : { modulo: m }) } })} /></div>}
        <div class={`telon ${telon ? 'visible' : ''}`} aria-hidden="true" />
        <div class="cotas" ref={capa} hidden aria-hidden="true" />
        {!listo && sin3d === 'no' && <div class="espera" role="status"><i /><span>Preparando la casa</span></div>}
        {sin3d === 'pausado' && <div class="espera" role="status"><span>El 3D se pausó. Enseguida vuelve.</span></div>}
        {sin3d === 'incompatible' && <div class="plano"><Planta modulos={config.modulos} detalle /><p>Este dispositivo no puede mostrar el 3D. Podés configurar la casa igual, sobre la planta.</p></div>}
      </main>

      <header class="cabecera">
        <a class="marca" href="./" aria-label="TRAZOFINO Studio" onClick={(e) => e.preventDefault()}><img src={isotipo} alt="" width="24" height="34" /><span>TRAZOFINO<small>Studio</small></span></a>
        <span class="sello">Prototipo · {config.modulos.length > 1 ? 'combinación experimental' : 'terminaciones provisionales'}</span>
        <div class="herramientas" ref={menuRef}>
          <button class="redondo" aria-label="Deshacer" disabled={!tienda.puedeDeshacer} onClick={() => tienda.deshacer()}><Icono de="deshacer" /></button>
          <button class="redondo" aria-label="Rehacer" disabled={!tienda.puedeRehacer} onClick={() => tienda.rehacer()}><Icono de="rehacer" /></button>
          {listo && <button class="redondo presentar" aria-label="Presentación" onClick={presentar}><Icono de="presentar" /></button>}
          <button class="redondo" aria-label="Proyecto" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icono de={menu ? 'cerrar' : 'menu'} /></button>
          {menu && (
            <div class="menu">
              <button onClick={acciones.guardar}>Guardar proyecto</button><button onClick={acciones.abrir}>Abrir proyecto</button>{acciones.compartir && <button onClick={acciones.compartir}>Copiar enlace</button>}{listo && <><button onClick={presentar}>Presentación</button><button onClick={acciones.imagen}>{mirar === 'planta' ? 'Guardar planta' : 'Guardar imagen'}</button>{mirar !== 'planta' && <button onClick={acciones.imagenGrande}>Imagen en alta resolución</button>}<button onClick={() => { setMenu(false); setOculta(true); }}>Ocultar la interfaz</button></>}
              {document.fullscreenEnabled && <button onClick={() => { setMenu(false); void pantalla(!document.fullscreenElement); }}>Pantalla completa</button>}
              {listo && <div class="menu-calidad"><span id="cal">Calidad de imagen</span><span class="alternar" role="group" aria-labelledby="cal">{(Object.keys(CALIDADES) as Calidad[]).map((c) => <button aria-pressed={calidad === c} onClick={() => { setCalidad(c); motor.current?.setCalidad(c); }}>{CALIDADES[c].nombre}</button>)}</span></div>}
            </div>
          )}
        </div>
      </header>

      {mirar === 'recorrido' && foco ? (
        <div class="superficie ubicacion"><PlanoArq mini comp={comp} nivel={foco.nivel as 0 | 1} modulo={foco.id} mobiliario={false} persona={persona} /><span class="etiqueta">{distribucion(foco.distribucion).ambientes.find((q) => q.id === persona?.ambiente)?.nombre ?? 'Paso'}{comp.modulos.length > 1 && ` · Módulo ${nombreDe(foco, comp.modulos)}`}</span></div>
      ) : (
        <div class="superficie">
          <span class="cifra">{m2}<small> m²</small></span>
          <span class={`etiqueta ${evaluacion.resultado}`}>{evaluacion.resultado === 'experimental' ? 'Propuesta experimental' : `Módulo ${config.modulos[0]!.tipo}`}</span>
        </div>
      )}
      {mirar === 'recorrido' && listo && !pasos && <Palanca empujar={(x, y) => motor.current?.empujar(x, y)} />}

      {(sin3d !== 'incompatible') && (
        <nav class="vistas" aria-label="Vistas">
          <div class="modos" role="group" aria-label="Forma de mirar">{MODOS.map(([id, n]) => <button aria-pressed={mirar === id} disabled={!listo} onClick={() => void ir(id)}>{n}</button>)}</div>
          <div class="vistas-lista">
            {mirar === 'exterior' && VISTAS.map(([id, n]) => <button aria-pressed={vista === id} onClick={() => irVista(id)}>{n}</button>)}
            {mirar === 'seccion' && VISTAS_SECCION.map(([id, n]) => <button aria-pressed={vista === id} onClick={() => irVista(id)}>{n}</button>)}
            {mirar === 'planta' && ([0, 1] as const).filter((n) => n === 0 || comp.modulos.some((m) => m.nivel === 1)).map((n) => <button aria-pressed={dentro.nivel === n} onClick={() => ir('planta', { dentro: { nivel: n } })}>{n ? 'Planta alta' : 'Planta baja'}</button>)}
            {mirar === 'recorrido' && foco && distribucion(foco.distribucion).puntos.map((p) => <button aria-pressed={persona?.ambiente === p.ambiente && !distribucion(foco.distribucion).puntos.some((q) => q !== p && q.ambiente === p.ambiente && Math.hypot(q.x - persona.x, q.z - persona.z) < Math.hypot(p.x - persona.x, p.z - persona.z))} onClick={() => ir('recorrido', { modulo: foco.id, punto: p.id })}>{p.nombre}</button>)}
          </div>
          <div class="vistas-extra">
            <div class="ambiente opciones" ref={opcRef}>
              <button class="redondo" aria-label="Opciones de vista" aria-expanded={opciones} onClick={() => setOpciones(!opciones)}><Icono de="ajustes" /></button>
              {opciones && (
                <div class="menu menu-ambiente">
                  {(mirar === 'exterior' || mirar === 'seccion') && <div class="solo-movil"><span id="op-v">Perspectiva</span><div class="fichas" role="group" aria-labelledby="op-v">{(mirar === 'exterior' ? VISTAS : VISTAS_SECCION).map(([id, n]) => <button aria-pressed={vista === id} onClick={() => irVista(id)}>{n}</button>)}</div></div>}
                  {mirar === 'exterior' && <p class="solo-ancho">Elegí una vista abajo, o arrastrá la casa para girarla.</p>}
                  {(mirar === 'seccion' || mirar === 'planta') && comp.modulos.some((m) => m.nivel === 1) && <><span id="op-n">Nivel</span><span class="alternar" role="group" aria-labelledby="op-n">{([0, 1] as const).map((n) => <button aria-pressed={dentro.nivel === n} onClick={() => ir(mirar, { dentro: { nivel: n } })}>{n ? 'Planta alta' : 'Planta baja'}</button>)}</span></>}
                  {(mirar === 'seccion' || mirar === 'planta') && enPiso.length > 1 && <><span id="op-m">Módulo</span><div class="fichas" role="group" aria-labelledby="op-m"><button aria-pressed={!dentro.modulo} onClick={() => ir(mirar, { dentro: { modulo: null } })}>Todos</button>{enPiso.map((m) => <button aria-pressed={dentro.modulo === m.id} onClick={() => ir(mirar, { dentro: { modulo: m.id } })}>Módulo {nombreDe(m, comp.modulos)}</button>)}</div></>}
                  {mirar === 'recorrido' && comp.modulos.length > 1 && <><span id="op-r">Módulo que recorrés</span><div class="fichas" role="group" aria-labelledby="op-r">{comp.modulos.map((m) => <button aria-pressed={persona?.modulo === m.id} onClick={() => ir('recorrido', { modulo: m.id })}>Módulo {nombreDe(m, comp.modulos)}</button>)}</div><p>No hay paso entre módulos: su unión todavía no está definida.</p></>}
                  {mirar === 'recorrido' && <><span id="op-h">Altura de los ojos</span><span class="alternar" role="group" aria-labelledby="op-h">{[1.5, 1.6, 1.7].map((h) => <button aria-pressed={altura === h} onClick={() => setAltura(h)}>{h.toFixed(2).replace('.', ',')} m</button>)}</span></>}
                  {mirar === 'seccion' && <><span id="op-w">Muros</span><span class="alternar" role="group" aria-labelledby="op-w">{([['auto', 'Despejar'], ['completos', 'Todos'], ['bajos', 'Bajos']] as const).map(([id, n]) => <button aria-pressed={dentro.muros === id} onClick={() => ir('seccion', { dentro: { muros: id, ambiente: dentro.ambiente } })}>{n}</button>)}</span></>}
                  {(mirar === 'seccion' || mirar === 'planta') && <button class="llave" role="switch" aria-checked={dentro.mobiliario} onClick={() => ir(mirar, { dentro: { mobiliario: !dentro.mobiliario, ambiente: dentro.ambiente } })}><span>Mobiliario</span><i /></button>}
                  <button class="texto" onClick={() => { setOpciones(false); restablecer(); }}>Restablecer cámara</button>
                </div>
              )}
            </div>
            {mirar !== 'recorrido' && <button class="redondo" aria-label="Mostrar medidas" aria-pressed={cotas[mirar]} onClick={() => setCotas({ ...cotas, [mirar]: !cotas[mirar] })}><Icono de="cota" /></button>}
            <div class="ambiente" ref={ambRef}>
              <button class="redondo" aria-label="Luz y entorno" aria-expanded={ambiente} onClick={() => setAmbiente(!ambiente)}><Icono de={({ dia: 'sol', atardecer: 'ocaso', noche: 'luna' } as const)[momento]} /></button>
              {ambiente && (
                <div class="menu menu-ambiente">
                  <span id="amb-luz">Luz</span><span class="alternar" role="group" aria-labelledby="amb-luz">{MOMENTOS.map((m) => <button aria-pressed={momento === m.id} onClick={() => setMomento(m.id)}>{m.nombre}</button>)}</span>
                  <span id="amb-ent">Entorno</span><span class="alternar" role="group" aria-labelledby="amb-ent">{ENTORNOS.map((m) => <button aria-pressed={entorno === m.id} onClick={() => setEntorno(m.id)}>{m.nombre}</button>)}</span>
                </div>
              )}
            </div>
          </div>
        </nav>
      )}

      <aside class="panel" ref={panel} aria-label="Configuración">
        <button class="asa" aria-label={hoja === 'completa' ? 'Reducir opciones' : 'Ampliar opciones'} {...asa}><i /></button>
        <div class="capitulos" role="tablist" aria-label="Pasos" onKeyDown={(e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const i = (cap + d + CAPITULOS.length) % CAPITULOS.length; elegirCap(i); abrirHoja(); document.getElementById(`tab-${CAPITULOS[i]!.id}`)?.focus(); } }}>
          {CAPITULOS.map((c, i) => <button role="tab" id={`tab-${c.id}`} aria-controls="cuerpo" aria-selected={cap === i} tabIndex={cap === i ? 0 : -1} onClick={() => { if (cap === i) setHoja(hoja === 'cerrada' ? 'media' : hoja === 'media' ? 'completa' : 'media'); else { elegirCap(i); abrirHoja(); } }}>{c.nombre}</button>)}
          <button class="plegar" aria-label={hoja === 'cerrada' ? 'Mostrar opciones' : 'Ver la casa completa'} aria-expanded={hoja !== 'cerrada'} onClick={() => setHoja(hoja === 'cerrada' ? 'media' : 'cerrada')}><Icono de="bajar" /></button>
        </div>
        <div class="cuerpo" id="cuerpo" role="tabpanel" aria-labelledby={`tab-${CAPITULOS[cap]!.id}`} ref={cuerpo}>
          <Cap {...props} />
          {cap < CAPITULOS.length - 1 && <button class="seguir" onClick={() => elegirCap(cap + 1)}><span>Seguir con <b>{CAPITULOS[cap + 1]!.nombre}</b></span><Icono de="flecha" /></button>}
        </div>
      </aside>

      {oculta && !pasos && <button class="mostrar" onClick={() => setOculta(false)}>Mostrar la interfaz</button>}
      {pasos && <Presentacion pasos={pasos} aplicar={aplicarPaso} salir={terminar} giro={giro} setGiro={setGiro} claro={mirar === 'planta'} />}
      <input ref={archivo} type="file" accept="application/json,.json" hidden onChange={abrirArchivo} aria-label="Abrir proyecto" />
      <div class={`aviso ${aviso?.error ? 'aviso-error' : ''}`} role="status" aria-live="polite">{aviso?.texto}</div>
      <div class="solo-lector" aria-live="polite">{dicho}</div>
    </div>
  );
}
