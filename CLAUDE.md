# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Static site, no build system, no server, no package.json, no credentials. Two self-contained single-file HTML apps (UI text and code comments are in Spanish, Argentine voseo — keep that style). Prices, gamas and finishes are sample data pending validation.

- `index.html` — **Trazo Fino Studio 2.0**: 3D design tool for modular units (Wood / Iron Steel tech; chasis S 4×6 m and M 4×12 m).
- `home-studio.html` — **Home Studio 3D**: client-facing configurator and quoter (exterior/interior/plan views, PDF budget, JSON config download, share link via `location.hash`, GLB export).

To run: open either file in a browser, or `python3 -m http.server` and browse to it. Both files are ~1 MB because three.js, fonts and images are inlined (base64); avoid reading them whole — use `grep -n` / `sed -n` with line ranges and filter out very long lines (`awk 'length($0)<300'`).

## `index.html` structure (readable, hand-edited source)

Four `<script>` blocks, in order:

1. **three.js** (minified, inlined, exposes global `THREE`). Don't edit.
2. **Calculation engine** (`/* motor de cálculo (sin DOM, testeable en Node) */`) — IIFE that defines `window.TF` / `module.exports`. Holds constants (`C`: construction and road-transport limits, `CHASIS`, `LIMITS`, `GAMAS`, `SIDES`) and pure functions: `computeLayout` (positions each module from its `parent`/`rel`/`side`/`align` relation), decks/rails/stairs/balconies (`computeDecks`), openings, surface summary and `computeChecks` (warnings), orchestrated by `analyze(L, opts)`.
3. **Interiors engine** (`/* motor de interiores */`) — also DOM-free; `Object.assign`s onto `TF` (walls/tabiques, doors, exterior openings, furniture `FURN`, collision/magnet helpers, `interiorChecks`). It **wraps** `TF.analyze`: the original is kept as `TF._analyzeBase` and replaced by `analyzeAll`, which adds `ext`, `openings` and `interiors` and appends interior checks.
4. **Application** (`/* aplicación */`) — DOM + THREE scene, camera/orbit/walk mode, panels (`#secAdd`, `#secList`, `#secInspector`, `#secChecks`, `#secOpts`), undo/redo history (JSON snapshots of `{ modules, idc }`), templates, PNG export. Prefs persist in `localStorage['tfstudio.prefs']`.

Keep scripts 2 and 3 free of DOM/THREE references so they stay testable in Node. Units are meters; geometric comparisons use `TF.EPS`.

### Testing the engines in Node

There is no test suite. Load the engine blocks directly from the HTML:

```bash
node -e '
const s=require("fs").readFileSync("index.html","utf8");
const b=[...s.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const vm=require("vm"),ctx={};vm.createContext(ctx);vm.runInContext(b[1]+b[2],ctx);
const TF=ctx.TF;
const L=TF.computeLayout([{id:1,chasis:"S",w:4,l:6,h:2.9,gama:"basico",parent:null}]);
console.log(TF.analyze(L,{openings:true}).checks);'
```

## `home-studio.html` structure (build output)

Minified bundle: one `<script>` containing three.js r169 (plus GLTFLoader/GLTFExporter) and the app code, with Barlow fonts inlined in `<style>`. Its unminified source is **not in this repo**; edits must be made surgically in the minified code. State persists in `localStorage['tfhs.t']`; downloadable config file is `trazo-fino-tarifario.json`.
