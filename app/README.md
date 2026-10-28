# TRAZOFINO Studio — Diseñá tu hogar (prototipo)

Fase 1: **solo la pantalla de bienvenida**. Es un proyecto aislado (Vite + TypeScript): no modifica `index.html` ni `home-studio.html` de la raíz del repositorio.

## Qué incluye

- Pantalla de bienvenida con tres caminos: Viviendas modulares, Viviendas a medida y Servicios de arquitectura.
- Las acciones **no navegan**: los destinos todavía no existen, así que cada botón muestra un aviso de "en preparación" dentro de su tarjeta. No hay enlaces falsos, formularios, precios, configurador 3D ni conexión con Supabase o el CRM.
- Las imágenes de `apps/disena/public/ilustrativas/` son **ilustraciones temporales**, marcadas como tales en la página. Se reemplazan por fotografías reales cambiando los archivos y los `alt` en `apps/disena/index.html`.
- Las fuentes son autoalojadas (Cormorant Garamond para títulos y Barlow para textos), sin CDN externos.

## Cómo abrirlo

Requiere Node 20 o superior. Desde esta carpeta (`app/`):

```bash
npm install
```

```bash
npm run dev
```

Luego abrir `http://127.0.0.1:5173/` en el navegador. Para ver el build de producción:

```bash
npm run build
```

```bash
npm run preview
```

y abrir `http://127.0.0.1:4173/`.

## Prueba visual y de accesibilidad básica

Usa la librería Playwright y el Chromium preinstalados en el entorno de Claude Code. No están declarados como dependencias del proyecto.

```bash
npm run build && npm run test:visual
```

Genera capturas de escritorio y celular, y un `reporte.json` en `tests/visual/output/`. La prueba **falla** si encuentra:

- mensajes de consola;
- desplazamiento horizontal;
- fuentes no cargadas;
- imágenes sin texto alternativo, o enlaces falsos;
- texto de precios;
- objetivos táctiles de menos de 44 px;
- contraste menor a 4,5:1;
- fallas de teclado o de toque.

## Estructura

```
app/
├─ apps/disena/            # configurador público (por ahora, solo la bienvenida)
│  ├─ index.html
│  ├─ src/main.ts          # avisos de prototipo (sin navegación)
│  ├─ src/styles.css       # identidad: marfil, blanco, grafito, bronce
│  └─ public/ilustrativas/ # imágenes temporales
├─ tests/visual/           # prueba con Playwright
└─ vite.config.ts
```
