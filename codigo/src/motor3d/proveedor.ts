/**
 * Origen de los modelos. El motor pide "el módulo resuelto" y no sabe si salió de código o de un GLB.
 * Para reemplazar la geometría de prueba alcanza con cambiar `modelo` en el catálogo.
 */
import { Group, Mesh, type Material } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MODULOS, type Modelo, type TipoModulo } from '../catalogo';
import type { ModuloResuelto } from '../reglas/composicion';
import { RANURAS, type Ranura } from './materiales';
import { construirModulo, type OpcionesModulo } from './modulo';

const cache = new Map<string, Promise<GLTF>>();

async function cargarGlb(url: string): Promise<GLTF> {
  let p = cache.get(url);
  if (!p) {
    p = (async () => {
      const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
      return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
    })();
    p.catch(() => cache.delete(url)); // un error de red no queda guardado
    cache.set(url, p);
  }
  return p;
}

export async function crearModulo(m: ModuloResuelto, ac: OpcionesModulo, mats: Record<Ranura, Material>, reemplazos: Partial<Record<TipoModulo, Modelo>> = {}): Promise<Group> {
  const modelo = reemplazos[m.tipo] ?? MODULOS[m.tipo].modelo;
  if (modelo.clase === 'generado') return construirModulo(m, ac, mats);

  const g = (await cargarGlb(modelo.url)).scene.clone(true);
  g.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry = o.geometry.clone(); // cada módulo libera lo suyo
    const nombre = (o.material as Material).name as Ranura;
    if ((RANURAS as readonly string[]).includes(nombre)) o.material = mats[nombre];
    if (!o.geometry.getAttribute('color')) { const c = (o.material = (o.material as Material).clone()); (c as Material).vertexColors = false; }
    o.castShadow = nombre !== 'vidrio'; o.receiveShadow = true;
  });
  // Un muro tapado por otro módulo pierde los nodos marcados con su nombre (muro_der, abertura_d1, ...).
  const visibles = new Set(m.aberturas.map((a) => a.id));
  g.traverse((o) => { if (o.name.startsWith('abertura_')) o.visible = visibles.has(o.name.slice(9)); });
  // El archivo puede traer niveles de más: los componentes (cubierta, muros…) suben a la raíz, donde la sección los busca.
  const raiz = new Group(), cuerpo = g.getObjectByName('cubierta')?.parent; g.updateMatrixWorld(true);
  if (cuerpo) for (const o of [...cuerpo.children]) raiz.attach(o); if (g !== cuerpo || g.children.length) raiz.add(g);
  raiz.position.set(m.x, m.y, m.z); raiz.rotation.y = (m.giro * Math.PI) / 180;
  return raiz;
}
