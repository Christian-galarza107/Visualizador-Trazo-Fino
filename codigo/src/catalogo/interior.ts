/**
 * Terminaciones interiores. TRAZOFINO todavía no definió su catálogo: todas son muestras para explorar, no productos
 * disponibles. Para agregar o reemplazar una alcanza con editar esta lista (docs/07_MANUAL_DE_ACTUALIZACION.md).
 */
import type { GrupoInterior, GrupoTerminacion, Terminacion } from './tipos';

const MUESTRA = 'Muestra provisional del visualizador, sin producto asignado';
const PLANO = 'Detalle constructivo de MODULO 1-Model.pdf';
type Op = [id: string, nombre: string, detalle: string, color: string, acabado: Terminacion['acabado'], extra?: Partial<Terminacion>];
const grupo = (id: GrupoInterior, nombre: string, ayuda: string, ops: Op[]): GrupoTerminacion<GrupoInterior> => ({
  id, nombre, ayuda, opciones: ops.map(([i, n, d, color, acabado, x]) => ({ id: i, nombre: n, detalle: d, color, acabado, estado: 'provisional', fuente: MUESTRA, ...x })),
});

export const INTERIORES: GrupoTerminacion<GrupoInterior>[] = [
  grupo('piso', 'Piso', 'El plano indica cerámico; la madera es una alternativa para explorar.', [
    ['piso-arena', 'Arena', 'Cerámico', '#cbbfae', 'ceramico', { fuente: `${PLANO}: indica cerámico, sin modelo` }],
    ['piso-cemento', 'Cemento', 'Cerámico', '#a5a29b', 'ceramico', { fuente: `${PLANO}: indica cerámico, sin modelo` }],
    ['piso-roble', 'Roble', 'Madera', '#bf9a70', 'tabla'],
    ['piso-nogal', 'Nogal', 'Madera', '#7d5b41', 'tabla'],
  ]),
  grupo('pared', 'Paredes', 'Pintura sobre placa de yeso.', [
    ['pared-blanco', 'Blanco cálido', 'Pintura', '#efebe3', 'liso'],
    ['pared-lino', 'Lino', 'Pintura', '#ddd2c0', 'liso'],
    ['pared-salvia', 'Salvia', 'Pintura', '#b9bfae', 'liso'],
    ['pared-arcilla', 'Arcilla', 'Pintura', '#cda78f', 'liso'],
  ]),
  grupo('cielorraso', 'Cielorraso', 'Cambia mucho la sensación de altura.', [
    ['cielo-blanco', 'Blanco', 'Pintura', '#f4f2ec', 'liso'],
    ['cielo-pino', 'Pino', 'Madera', '#cfa877', 'tabla'],
    ['cielo-grafito', 'Grafito', 'Pintura', '#5a5b58', 'liso'],
  ]),
  grupo('ceramica', 'Revestimientos', 'Baño y salpicadero de cocina.', [
    ['azulejo-blanco', 'Blanco', 'Azulejo', '#eceae4', 'azulejo'],
    ['azulejo-arena', 'Arena', 'Azulejo', '#cdbda5', 'azulejo'],
    ['azulejo-oliva', 'Oliva', 'Azulejo', '#7c826b', 'azulejo'],
    ['azulejo-grafito', 'Grafito', 'Azulejo', '#4b4d4b', 'azulejo'],
  ]),
  grupo('bajo', 'Bajo mesada', 'También viste el vanitory, los placares y los muebles.', [
    ['bajo-roble', 'Roble', 'Madera', '#b98f63', 'tabla'],
    ['bajo-nogal', 'Nogal', 'Madera', '#74533a', 'tabla'],
    ['bajo-blanco', 'Blanco', 'Laqueado', '#ebe8e1', 'liso', { rugosidad: 0.45 }],
    ['bajo-oliva', 'Oliva', 'Laqueado', '#6c705f', 'liso', { rugosidad: 0.45 }],
    ['bajo-grafito', 'Grafito', 'Laqueado', '#3d3e3c', 'liso', { rugosidad: 0.45 }],
  ]),
  grupo('alacena', 'Alacenas', 'Los planos no las dibujan: son un agregado para evaluar.', [
    ['alacena-sin', 'Sin alacenas', 'Como el plano', '#e6ddce', 'sin', { estado: 'documentado', fuente: 'MODULO S.pdf y MODULO 1-Model.pdf no las muestran' }],
    ['alacena-blanco', 'Blanco', 'Laqueado', '#ebe8e1', 'liso', { rugosidad: 0.45 }],
    ['alacena-roble', 'Roble', 'Madera', '#b98f63', 'tabla'],
    ['alacena-grafito', 'Grafito', 'Laqueado', '#3d3e3c', 'liso', { rugosidad: 0.45 }],
  ]),
  grupo('mesada', 'Mesadas', 'Cocina, península y baño.', [
    ['mesada-clara', 'Clara', 'Piedra', '#e4e0d7', 'piedra'],
    ['mesada-arena', 'Arena', 'Piedra', '#c4b39a', 'piedra'],
    ['mesada-negra', 'Negra', 'Piedra', '#2f302f', 'piedra'],
    ['mesada-madera', 'Madera', 'Madera', '#a87c52', 'tabla'],
  ]),
  grupo('sanitario', 'Equipamiento sanitario', 'Loza blanca; cambia la grifería y sus accesorios.', [
    ['griferia-cromo', 'Cromo', 'Grifería', '#c9ccce', 'metal', { rugosidad: 0.12 }],
    ['griferia-negra', 'Negra', 'Grifería', '#232424', 'metal', { rugosidad: 0.45 }],
    ['griferia-bronce', 'Bronce', 'Grifería', '#a07f52', 'metal', { rugosidad: 0.28 }],
  ]),
  grupo('luz', 'Iluminación', 'El tono de la luz artificial. Se aprecia al atardecer y de noche.', [
    ['luz-calida', 'Cálida', '2700 K', '#ffc890', 'liso'],
    ['luz-neutra', 'Neutra', '4000 K', '#ffe6cd', 'liso'],
  ]),
  grupo('mobiliario', 'Mobiliario', 'Telas de sillones y ropa de cama.', [
    ['tela-lino', 'Lino', 'Tela', '#cfc4b1', 'tela'],
    ['tela-oliva', 'Oliva', 'Tela', '#83876f', 'tela'],
    ['tela-terracota', 'Terracota', 'Tela', '#b27a5d', 'tela'],
    ['tela-gris', 'Gris', 'Tela', '#8d8d89', 'tela'],
  ]),
];
