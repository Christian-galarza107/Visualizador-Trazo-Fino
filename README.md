# TRAZOFINO Studio

Visualizador 3D de los módulos habitacionales de Trazo Fino Arquitectura. Versión 0.3.0.

**Abrir:** https://christian-galarza107.github.io/Visualizador-Trazo-Fino/

- Módulos S (6 × 4 m, 24 m²) y M (12 × 4 m, 48 m²), y combinaciones de hasta cuatro módulos.
- Vista exterior, casa sin techo, planta con medidas y recorrido por dentro.
- Terminaciones exteriores e interiores, presentación guiada e imágenes descargables.

**Es un prototipo.** Las terminaciones son muestras provisionales y las combinaciones son propuestas experimentales, no soluciones constructivas aprobadas. No hay precios ni se envían datos.

## Contenido

| Ruta | Qué es |
|---|---|
| `index.html`, `assets/`, `modelos/` | El sitio publicado. Se genera; no se edita a mano |
| `home-studio.html` | Lleva los enlaces viejos a la versión nueva |
| `capturas/` | Imágenes de la aplicación |
| `codigo/` | Código fuente y pruebas |
| `codigo/docs/` | Recursos y licencias |

## Actualizar el sitio

Requiere Node 22. Dentro de `codigo/`:

```bash
npm ci
```

```bash
npm run build
```

Después, copiar el contenido de `codigo/dist/` a la raíz del repositorio, reemplazando `index.html`, `assets/` y `modelos/`.
