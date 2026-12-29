# Recursos gráficos y licencias

29/12/2026. No se compró nada, no se contrató ningún servicio y no hay imágenes tomadas de otros sitios.

## Texturas propias

Se generan con `herramientas/generar-texturas.py`, sin fotos ni material de terceros. Están en `src/motor3d/mapas` y pesan 1,1 MB en total, más 0,5 MB de versiones livianas para celular (`mapas/medias`).

| Recurso | Archivos | Tamaño | Peso | Uso |
|---|---|---|---|---|
| Madera: 8 tablas de 0,14 × 3 m | color, relieve, rugosidad | 1024 × 2048 (rugosidad 512 × 1024) | 264 KB | Fachadas, deck, piso y muebles |
| Césped | color, relieve | 1024 × 1024 | 403 KB | Jardín |
| Grava | color, relieve | 1024 × 1024 | 343 KB | Camino, borde de la casa y tierra |
| Chapa | relieve, rugosidad | 512 × 512 | 5 KB | Revestimiento metálico |
| Enchapado de madera | color | 512 × 1024 | 10 KB | Muebles y puertas de adentro |
| Rama con hojas | color con transparencia | 512 × 512 | 28 KB | Árboles y arbustos |
| Mata de pasto | color con transparencia | 512 × 512 | 55 KB | Canteros y bordes |

En calidad Esencial se bajan las versiones a la mitad de tamaño, salvo las dos con transparencia, la chapa y el enchapado.

El hormigón, la tela, el suelo de estudio, el cerámico, el azulejo y la piedra se calculan al abrir la página (256 × 256).

## Geometría propia

Módulos, aberturas, muebles, sanitarios, cocina, grifería, árboles, arbustos y pastos se construyen por código. No hay modelos descargados. `public/modelos/prueba-s.glb` se exportó desde este mismo motor.

## Material de TRAZOFINO

Los planos originales no forman parte de este repositorio.

Del paquete recibido no se reutilizó código. El HTML compilado se usó solo como referencia.

## Recursos de terceros

| Recurso | Uso | Licencia |
|---|---|---|
| `park` y `sunset`, de `@pmndrs/assets` (origen: Poly Haven) | Luz ambiente de día y de atardecer | CC0 1.0 |
| Cormorant Garamond y Manrope | Tipografías | SIL Open Font License 1.1 |
| three.js, Preact y Zod | Motor 3D, interfaz y validación | MIT |
| Vite, Vitest y su complemento de archivo único | Herramientas de armado; no llegan al visitante | MIT |
| TypeScript | Herramienta de armado | Apache 2.0 |

El isotipo es de TRAZOFINO.

## Cuando lleguen los materiales reales

Cada textura se reemplaza cambiando su archivo. Para una terminación aprobada hacen falta fotos de frente, con luz pareja, y la medida real de lo fotografiado.
