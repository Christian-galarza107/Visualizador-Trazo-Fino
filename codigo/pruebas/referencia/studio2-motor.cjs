/* Copia sin cambios del motor de cálculo de Studio 2.0 (Visualizador-Trazo-Fino, index.html, 09/10/2026).
   Solo se usa en las pruebas de paridad. No forma parte de la aplicación. */
/* Trazo Fino · Visualizador — motor de cálculo (sin DOM, testeable en Node) */
(function (root) {
  'use strict';

  const EPS = 0.005;

  // Constantes constructivas (metros)
  const C = {
    PLINTH: 0.30,        // zócalo / pilotes sobre terreno
    DECK_T: 0.10,        // espesor del deck sobre cubierta
    STAIR_W: 0.90,       // ancho útil de escalera exterior
    TREAD: 0.28,         // pedada
    RISER_MAX: 0.175,    // alzada máxima
    RAIL_H: 1.00,        // altura de baranda
    BALCONY_D: 1.50,     // profundidad de balcón cuando no hay cubierta libre
    BALCONY_MAX: 4.50,   // largo máximo de balcón
    MAX_LEVEL: 1,        // 0 = planta baja, 1 = planta alta
    ROAD_W: 2.60,        // ancho general máximo por ruta (Ley 24.449)
    ROAD_H: 4.10,        // alto general máximo por ruta (Ley 24.449)
    TRAILER_BED: 1.00,   // altura de plataforma de semirremolque (orientativa)
    PLATFORM_L: 13.50,   // largo útil de plataforma estándar (orientativo)
    MIN_CLEAR: 2.40,     // altura libre interior mínima de referencia
    FLOOR_ROOF: 0.30     // piso + cubierta que restan a la altura exterior
  };

  const CHASIS = {
    S: { w: 4.00, l: 6.00, h: 2.90 },   // Catálogo 2.0: 6,00 × 4,00 = 24 m²
    M: { w: 4.00, l: 12.00, h: 2.90 }   // Catálogo 2.0: 12,00 × 4,00 = 48 m²
  };

  const LIMITS = { w: [2.40, 4.50], l: [2.40, 15.00], h: [2.40, 4.00] };

  const GAMAS = [
    { key: 'basico', name: 'Básico', color: '#E4E0D6', text: '#15233B' },
    { key: 'premium', name: 'Premium', color: '#B98A5C', text: '#15233B' },
    { key: 'signature', name: 'Signature', color: '#2F3845', text: '#FFFFFF', aPedido: true }
  ];

  const SIDES = {
    n: { dx: 0, dz: -1, name: 'norte' },
    s: { dx: 0, dz: 1, name: 'sur' },
    e: { dx: 1, dz: 0, name: 'este' },
    o: { dx: -1, dz: 0, name: 'oeste' }
  };

  // ---------- utilidades geométricas ----------
  const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 0.01 : t);
  const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
  function areaOv(a, b) {
    const x = ov(a.x0, a.x1, b.x0, b.x1), z = ov(a.z0, a.z1, b.z0, b.z1);
    return (x > EPS && z > EPS) ? x * z : 0;
  }
  function touches(a, b) {
    const x = ov(a.x0, a.x1, b.x0, b.x1), z = ov(a.z0, a.z1, b.z0, b.z1);
    return (Math.abs(x) <= EPS && z > 0.3) || (Math.abs(z) <= EPS && x > 0.3);
  }
  function inside(r, x, z) { return x > r.x0 + EPS && x < r.x1 - EPS && z > r.z0 + EPS && z < r.z1 - EPS; }
  function volOv(a, b) { return areaOv(a, b) > EPS && ov(a.y, a.y + a.h, b.y, b.y + b.h) > EPS; }
  function uniq(arr) {
    const s = arr.slice().sort((p, q) => p - q); const o = [];
    for (const v of s) if (!o.length || v - o[o.length - 1] > EPS) o.push(v);
    return o;
  }
  const r6 = v => Math.round(v * 1e6) / 1e6;
  function subtract(a, b, blocks) {
    let segs = [[a, b]];
    for (const [c, d] of blocks) {
      const n = [];
      for (const [s, e] of segs) {
        if (d <= s + EPS || c >= e - EPS) { n.push([s, e]); continue; }
        if (c > s + EPS) n.push([s, c]);
        if (d < e - EPS) n.push([d, e]);
      }
      segs = n;
    }
    return segs.filter(([s, e]) => e - s > EPS);
  }
  function bbox(rects) {
    if (!rects.length) return { x0: 0, x1: 0, z0: 0, z1: 0 };
    return {
      x0: Math.min(...rects.map(r => r.x0)), x1: Math.max(...rects.map(r => r.x1)),
      z0: Math.min(...rects.map(r => r.z0)), z1: Math.max(...rects.map(r => r.z1))
    };
  }
  function unionArea(rects) {
    if (!rects.length) return 0;
    const xs = uniq(rects.flatMap(r => [r.x0, r.x1])), zs = uniq(rects.flatMap(r => [r.z0, r.z1]));
    let a = 0;
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
      if (rects.some(r => inside(r, cx, cz))) a += (xs[i + 1] - xs[i]) * (zs[j + 1] - zs[j]);
    }
    return a;
  }
  function alignPos(pc, ps, cs, align) {
    if (align === 'start') return pc - ps / 2 + cs / 2;
    if (align === 'end') return pc + ps / 2 - cs / 2;
    return pc;
  }

  // ---------- layout: posición de cada módulo a partir de su relación ----------
  function computeLayout(modules) {
    const byId = Object.create(null);
    const out = [];
    modules.forEach((m, idx) => {
      const sx = m.rot === 90 ? m.w : m.l;
      const sz = m.rot === 90 ? m.l : m.w;
      let x = 0, z = 0, y = C.PLINTH, level = 0;
      const p = m.parent ? byId[m.parent] : null;
      if (p) {
        if (m.rel === 'stack') {
          y = p.y + p.h; level = p.level + 1;
          if (p.sx >= p.sz) { x = alignPos(p.x, p.sx, sx, m.align); z = p.z; }
          else { z = alignPos(p.z, p.sz, sz, m.align); x = p.x; }
        } else {
          y = p.y; level = p.level;
          const s = SIDES[m.side] || SIDES.e;
          if (s.dx) { x = p.x + s.dx * (p.sx / 2 + sx / 2); z = alignPos(p.z, p.sz, sz, m.align); }
          else { z = p.z + s.dz * (p.sz / 2 + sz / 2); x = alignPos(p.x, p.sx, sx, m.align); }
        }
      }
      x = r6(x); z = r6(z); y = r6(y);
      const L = {
        id: m.id, num: idx + 1, chasis: m.chasis, gama: m.gama,
        w: m.w, l: m.l, h: m.h, rot: m.rot, parent: m.parent || null,
        rel: m.rel, side: m.side, align: m.align, interior: m.interior || null,
        x, z, y, sx, sz, level, top: r6(y + m.h),
        x0: r6(x - sx / 2), x1: r6(x + sx / 2), z0: r6(z - sz / 2), z1: r6(z + sz / 2)
      };
      byId[m.id] = L; out.push(L);
    });
    return out;
  }

  function supporters(c, L) { return L.filter(o => o !== c && o.id !== c.id && near(o.top, c.y) && areaOv(o, c) > EPS); }
  function isSupported(c, L) { return c.level === 0 || supporters(c, L).length > 0; }

  function facesOf(m) {
    return [
      { f: 'n', axis: 'x', c: m.z0, a: m.x0, b: m.x1, out: -1 },
      { f: 'e', axis: 'z', c: m.x1, a: m.z0, b: m.z1, out: 1 },
      { f: 's', axis: 'x', c: m.z1, a: m.x0, b: m.x1, out: 1 },
      { f: 'o', axis: 'z', c: m.x0, a: m.z0, b: m.z1, out: -1 }
    ];
  }

  // ---------- deck, baranda y escalera ----------
  function grid(regions, uppers) {
    const xs = uniq([...regions.flatMap(r => [r.x0, r.x1]), ...uppers.flatMap(u => [u.x0, u.x1])]);
    const zs = uniq([...regions.flatMap(r => [r.z0, r.z1]), ...uppers.flatMap(u => [u.z0, u.z1])]);
    const nx = Math.max(0, xs.length - 1), nz = Math.max(0, zs.length - 1);
    const deck = [], wall = [];
    let count = 0;
    for (let i = 0; i < nx; i++) {
      deck.push([]); wall.push([]);
      for (let j = 0; j < nz; j++) {
        const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
        const up = uppers.find(u => inside(u, cx, cz));
        wall[i].push(up ? up.id : null);
        const d = !up && regions.some(r => inside(r, cx, cz));
        deck[i].push(d); if (d) count++;
      }
    }
    return { xs, zs, nx, nz, deck, wall, count };
  }

  function mergeCells(g) {
    // corridas por franja z, luego fusión vertical de corridas idénticas
    const runs = [];
    for (let j = 0; j < g.nz; j++) {
      let i = 0;
      while (i < g.nx) {
        if (!g.deck[i][j]) { i++; continue; }
        let k = i; while (k < g.nx && g.deck[k][j]) k++;
        runs.push({ x0: g.xs[i], x1: g.xs[k], z0: g.zs[j], z1: g.zs[j + 1] });
        i = k;
      }
    }
    const out = [];
    for (const r of runs) {
      const prev = out.find(o => near(o.x0, r.x0, EPS) && near(o.x1, r.x1, EPS) && near(o.z1, r.z0, EPS));
      if (prev) prev.z1 = r.z1; else out.push({ ...r });
    }
    return out;
  }

  function mergeEdges(list, keyFn) {
    const groups = {};
    for (const e of list) { const k = keyFn(e); (groups[k] = groups[k] || []).push(e); }
    const out = [];
    for (const k of Object.keys(groups)) {
      const arr = groups[k].sort((p, q) => p.a - q.a);
      let cur = { ...arr[0] };
      for (let i = 1; i < arr.length; i++) {
        const e = arr[i];
        if (e.a <= cur.b + EPS) cur.b = Math.max(cur.b, e.b);
        else { out.push(cur); cur = { ...e }; }
      }
      out.push(cur);
    }
    return out;
  }

  function edgesOf(g) {
    const rails = [], doors = [];
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (let i = 0; i < g.nx; i++) for (let j = 0; j < g.nz; j++) {
      if (!g.deck[i][j]) continue;
      for (const [di, dj] of dirs) {
        const ni = i + di, nj = j + dj;
        const oob = ni < 0 || nj < 0 || ni >= g.nx || nj >= g.nz;
        if (!oob && g.deck[ni][nj]) continue;
        let e;
        if (di !== 0) e = { axis: 'z', c: di < 0 ? g.xs[i] : g.xs[i + 1], a: g.zs[j], b: g.zs[j + 1], n: di };
        else e = { axis: 'x', c: dj < 0 ? g.zs[j] : g.zs[j + 1], a: g.xs[i], b: g.xs[i + 1], n: dj };
        if (!oob && g.wall[ni][nj]) {
          e.up = g.wall[ni][nj];
          e.face = di > 0 ? 'o' : di < 0 ? 'e' : dj > 0 ? 'n' : 's';
          doors.push(e);
        } else rails.push(e);
      }
    }
    return {
      rails: mergeEdges(rails, e => e.axis + '|' + e.c.toFixed(3) + '|' + e.n),
      doors: mergeEdges(doors, e => e.up + '|' + e.face + '|' + e.c.toFixed(3))
    };
  }

  function stairSpec(top) {
    const N = Math.max(2, Math.ceil(top / C.RISER_MAX - 1e-6));
    const riser = top / N;
    return { N, riser, tread: C.TREAD, run: (N - 1) * C.TREAD, blondel: 2 * riser + C.TREAD };
  }

  function findStair(rails, L, top, others) {
    const sp = stairSpec(top);
    const W = C.STAIR_W;
    const bb = bbox(L);
    let best = null;
    for (const e of rails) {
      if (e.b - e.a < W + 0.05) continue;
      for (const end of ['b', 'a']) {
        const land = end === 'b' ? [e.b - W, e.b] : [e.a, e.a + W];
        const flight = end === 'b' ? [land[0] - sp.run, land[0]] : [land[1], land[1] + sp.run];
        const perp = e.n > 0 ? [e.c, e.c + W] : [e.c - W, e.c];
        const along = [Math.min(land[0], flight[0]), Math.max(land[1], flight[1])];
        const rect = e.axis === 'x'
          ? { x0: along[0], x1: along[1], z0: perp[0], z1: perp[1] }
          : { x0: perp[0], x1: perp[1], z0: along[0], z1: along[1] };
        if (L.some(m => areaOv(m, rect) > EPS)) continue;
        if (others.some(o => areaOv(o, rect) > EPS)) continue;
        const lo = e.axis === 'x' ? bb.x0 : bb.z0, hi = e.axis === 'x' ? bb.x1 : bb.z1;
        let score = e.b - e.a;
        if (along[0] >= lo - EPS && along[1] <= hi + EPS) score += 20;          // no sobresale del conjunto
        if ((e.axis === 'x' && e.n < 0) || (e.axis === 'z' && e.n > 0)) score += 6; // visible en vista por defecto
        if (!best || score > best.score) best = { score, e, end, land, flight, perp, rect };
      }
    }
    if (!best) return null;
    return Object.assign({}, sp, {
      width: W, top, axis: best.e.axis, c: best.e.c, n: best.e.n,
      land: best.land, flight: best.flight, perp: best.perp,
      rise: best.end === 'b' ? 1 : -1, rect: best.rect, edge: best.e
    });
  }

  function cutOpening(rails, st) {
    const out = [];
    for (const e of rails) {
      if (e === st.edge || (e.axis === st.edge.axis && near(e.c, st.edge.c, EPS) && e.n === st.edge.n && near(e.a, st.edge.a, EPS) && near(e.b, st.edge.b, EPS))) {
        if (st.land[0] - e.a > 0.05) out.push({ ...e, b: st.land[0] });
        if (e.b - st.land[1] > 0.05) out.push({ ...e, a: st.land[1] });
      } else out.push(e);
    }
    return out;
  }

  function findBalcony(uppers, L, Y) {
    const pref = { n: 0, e: 1, s: 2, o: 3 };
    for (const up of uppers) {
      const faces = facesOf(up).sort((p, q) => ((q.b - q.a) - (p.b - p.a)) || (pref[p.f] - pref[q.f]));
      for (const f of faces) {
        const len = f.b - f.a; const bl = Math.min(len, C.BALCONY_MAX);
        for (const pos of ['end', 'start']) {
          const a = pos === 'start' ? f.a : f.b - bl, b = a + bl;
          const perp = f.out > 0 ? [f.c, f.c + C.BALCONY_D] : [f.c - C.BALCONY_D, f.c];
          const rect = f.axis === 'x' ? { x0: a, x1: b, z0: perp[0], z1: perp[1] } : { x0: perp[0], x1: perp[1], z0: a, z1: b };
          if (L.some(m => areaOv(m, rect) > EPS)) continue;
          const outer = f.out > 0 ? perp[1] - 0.08 : perp[0] + 0.08;
          const ps = [a + 0.08, b - 0.08];
          if (bl > 3.2) ps.splice(1, 0, (a + b) / 2);
          const posts = ps.map(u => f.axis === 'x' ? { x: u, z: outer } : { x: outer, z: u });
          return Object.assign(rect, { kind: 'balcony', face: f.f, up: up.id, posts });
        }
      }
    }
    return null;
  }

  function computeDecks(L, opts) {
    const out = [];
    if (!opts.deck) return out;
    const Ys = uniq(L.filter(m => m.level > 0).map(m => m.y));
    const taken = [];
    for (const Y of Ys) {
      const uppers = L.filter(m => m.level > 0 && near(m.y, Y));
      const lowers = L.filter(m => near(m.top, Y));
      const regions = lowers
        .filter(lo => uppers.some(up => areaOv(lo, up) > 0 || touches(lo, up)))
        .map(lo => ({ x0: lo.x0, x1: lo.x1, z0: lo.z0, z1: lo.z1, kind: 'roof' }));
      let g = grid(regions, uppers);
      let balcony = null;
      if (!g.count && uppers.length) {
        balcony = findBalcony(uppers, L, Y);
        if (balcony) { regions.push(balcony); g = grid(regions, uppers); taken.push(balcony); }
      }
      const d = { Y, top: r6(Y + C.DECK_T), uppers: uppers.map(u => u.id), rects: [], area: 0, rails: [], doors: [], balcony, stair: null };
      if (!g.count) { out.push(d); continue; }
      d.rects = mergeCells(g);
      d.area = d.rects.reduce((s, r) => s + (r.x1 - r.x0) * (r.z1 - r.z0), 0);
      const ed = edgesOf(g);
      d.doors = ed.doors;
      d.rails = ed.rails;
      if (opts.stair) {
        const st = findStair(ed.rails, L, d.top, taken);
        if (st) { d.stair = st; taken.push(st.rect); d.rails = cutOpening(ed.rails, st); }
        else d.stairSpec = stairSpec(d.top);
      }
      out.push(d);
    }
    return out;
  }

  // ---------- aberturas (ventanas, puerta de acceso y puertas al deck) ----------
  function computeOpenings(L, decks) {
    const doorMap = {};
    for (const d of decks) for (const e of d.doors) (doorMap[e.up + '|' + e.face] = doorMap[e.up + '|' + e.face] || []).push([e.a, e.b]);
    const res = [];
    let entryPlaced = false;
    const root = L[0];
    for (const m of L) {
      const longest = Math.max(m.sx, m.sz);
      for (const f of facesOf(m)) {
        const blocks = [];
        for (const o of L) {
          if (o === m || ov(m.y, m.top, o.y, o.top) <= 0.5) continue;
          if (f.axis === 'x') {
            const oc = f.out < 0 ? o.z1 : o.z0;
            if (near(oc, f.c, 0.02)) { const s = Math.max(f.a, o.x0), e = Math.min(f.b, o.x1); if (e - s > EPS) blocks.push([s, e]); }
          } else {
            const oc = f.out < 0 ? o.x1 : o.x0;
            if (near(oc, f.c, 0.02)) { const s = Math.max(f.a, o.z0), e = Math.min(f.b, o.z1); if (e - s > EPS) blocks.push([s, e]); }
          }
        }
        const exposed = subtract(f.a, f.b, blocks);
        const doorSegs = doorMap[m.id + '|' + f.f] || [];
        const push = (kind, u0, u1, y0, y1) => res.push({ id: m.id, face: f.f, axis: f.axis, c: f.c, out: f.out, kind, u0, u1, y0, y1 });
        const doorTop = m.y + Math.min(2.10, m.h - 0.35);
        for (const [s, e] of exposed) {
          if (e - s < 1.2) continue;
          const ds = doorSegs.map(([p, q]) => [Math.max(s, p), Math.min(e, q)]).filter(([p, q]) => q - p >= 1.2);
          if (ds.length) {
            for (const [p, q] of ds) {
              const w = Math.min(2.4, q - p - 0.6); if (w < 0.8) continue;
              const c = (p + q) / 2; push('door', c - w / 2, c + w / 2, m.y, doorTop);
            }
            continue;
          }
          let ws = s;
          if (m === root && !entryPlaced && (f.b - f.a) >= longest - EPS && e - s >= 2.6) {
            push('entry', s + 0.6, s + 1.6, m.y, doorTop); entryPlaced = true; ws = s + 2.1;
          }
          const wl = e - ws;
          if (wl < 1.2) continue;
          const n = Math.max(1, Math.round(wl / 3.2)), seg = wl / n, ww = Math.min(1.6, seg - 0.9);
          const sill = 0.9, wh = Math.min(1.2, m.h - 0.35 - sill);
          if (ww < 0.6 || wh < 0.5) continue;
          for (let k = 0; k < n; k++) { const c = ws + seg * (k + 0.5); push('window', c - ww / 2, c + ww / 2, m.y + sill, m.y + sill + wh); }
        }
      }
    }
    // paso automático entre un módulo en línea y su base (misma planta)
    const OPP = { e: 'o', o: 'e', n: 's', s: 'n' };
    for (const m of L) {
      if (!m.parent || m.rel !== 'line') continue;
      const p = L.find(x => x.id === m.parent);
      if (!p || p.level !== m.level) continue;
      const f = facesOf(m).find(ff => ff.f === OPP[m.side]);
      if (!f) continue;
      const s = Math.max(f.a, f.axis === 'x' ? p.x0 : p.z0), e = Math.min(f.b, f.axis === 'x' ? p.x1 : p.z1);
      if (e - s >= 1.3) { const c = (s + e) / 2; res.push({ id: m.id, face: f.f, axis: f.axis, c: f.c, out: f.out, kind: 'pass', u0: c - 0.45, u1: c + 0.45, y0: m.y, y1: m.y + 2.1 }); }
    }
    return res;
  }

  // ---------- superficies ----------
  function computeSummary(L, decks) {
    const s = { total: 0, pb: 0, pa: 0, deck: 0, huella: 0, height: 0, count: L.length, S: 0, M: 0, levels: 0, gama: {} };
    GAMAS.forEach(g => { s.gama[g.key] = 0; });
    for (const m of L) {
      const a = m.w * m.l;
      s.total += a; if (m.level === 0) s.pb += a; else s.pa += a;
      s.gama[m.gama] = (s.gama[m.gama] || 0) + a;
      s[m.chasis] = (s[m.chasis] || 0) + 1;
      s.height = Math.max(s.height, m.top);
      s.levels = Math.max(s.levels, m.level + 1);
    }
    s.deck = decks.reduce((t, d) => t + d.area, 0);
    s.huella = unionArea(L);
    return s;
  }

  // ---------- verificaciones ----------
  const f2 = v => v.toFixed(2).replace('.', ',');
  const f1 = v => v.toFixed(1).replace('.', ',');
  const numOf = (L, id) => { const m = L.find(x => x.id === id); return m ? String(m.num).padStart(2, '0') : '?'; };

  function computeChecks(L, decks, opts) {
    const out = [];
    if (!L.length) return out;
    // 1. Superposición
    const pairs = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (volOv(L[i], L[j])) pairs.push([L[i], L[j]]);
    if (pairs.length) pairs.forEach(([a, b]) => out.push({ level: 'err', ids: [a.id, b.id], title: `Los módulos ${numOf(L, a.id)} y ${numOf(L, b.id)} se superponen`, detail: 'Cambiá el lado, la alineación o las medidas de uno de los dos.' }));
    else out.push({ level: 'ok', ids: [], title: 'Sin superposiciones entre módulos', detail: '' });

    // 2. Apoyo y voladizos en planta alta
    const ups = L.filter(m => m.level > 0);
    let upIssues = 0;
    for (const m of ups) {
      const sup = supporters(m, L);
      if (!sup.length) { upIssues++; out.push({ level: 'err', ids: [m.id], title: `El módulo ${numOf(L, m.id)} no tiene apoyo`, detail: 'Está en planta alta sin un módulo debajo. Apilalo sobre otro o movelo a planta baja.' }); continue; }
      const sb = bbox(sup);
      const oh = Math.max(sb.x0 - m.x0, m.x1 - sb.x1, sb.z0 - m.z0, m.z1 - sb.z1, 0);
      if (oh > 0.05) { upIssues++; out.push({ level: 'warn', ids: [m.id], title: `Voladizo de ${f2(oh)} m en el módulo ${numOf(L, m.id)}`, detail: 'Requiere verificación estructural del chasis y de los apoyos.' }); }
    }
    if (ups.length && !upIssues) out.push({ level: 'ok', ids: [], title: 'Planta alta apoyada sobre planta baja', detail: 'Sin voladizos.' });
    if (L.some(m => m.level > C.MAX_LEVEL)) out.push({ level: 'err', ids: L.filter(m => m.level > C.MAX_LEVEL).map(m => m.id), title: 'Más de dos niveles', detail: 'El visualizador contempla planta baja y planta alta.' });

    // 3. Deck y escalera
    if (ups.length && !opts.deck) out.push({ level: 'info', ids: [], title: 'Deck entre niveles desactivado', detail: 'La planta alta queda sin terraza ni escalera exterior dibujadas.' });
    for (const d of decks) {
      if (!d.area) { out.push({ level: 'warn', ids: d.uppers, title: 'No hay lugar para el deck de planta alta', detail: 'No queda cubierta libre ni un lateral despejado para un balcón.' }); continue; }
      const where = d.balcony ? 'Balcón' : 'Deck';
      if (d.stair) {
        const st = d.stair;
        const ok = st.blondel >= 0.60 - 1e-6 && st.blondel <= 0.645;
        out.push({
          level: ok ? 'ok' : 'warn', ids: [],
          title: `${where} de ${f2(d.area)} m² con escalera de ${st.N} alzadas`,
          detail: `Alzada ${f1(st.riser * 100)} cm, pedada ${f1(st.tread * 100)} cm, 2a + p = ${f1(st.blondel * 100)} cm (Blondel, rango cómodo 60 a 64 cm). Ancho ${f2(st.width)} m, baranda de ${f2(C.RAIL_H)} m.` + (st.N > 21 ? ' Tramo largo: conviene un descanso intermedio.' : '')
        });
      } else if (opts.stair) {
        out.push({ level: 'warn', ids: d.uppers, title: `${where} de ${f2(d.area)} m² sin lugar para la escalera`, detail: 'Ningún lateral del deck tiene suelo libre para una escalera recta de ' + f2(d.stairSpec.run + C.STAIR_W) + ' m. Liberá un costado o resolvé el acceso por dentro.' });
      } else {
        out.push({ level: 'info', ids: [], title: `${where} de ${f2(d.area)} m² sin escalera exterior`, detail: 'El acceso a planta alta se resuelve por dentro.' });
      }
    }

    // 4. Altura libre interior
    const clear = Math.min(...L.map(m => m.h - C.FLOOR_ROOF));
    const low = L.filter(m => m.h - C.FLOOR_ROOF < C.MIN_CLEAR - 1e-6);
    if (low.length) out.push({ level: 'warn', ids: low.map(m => m.id), title: `Altura libre interior estimada de ${f2(clear)} m`, detail: `Por debajo de ${f2(C.MIN_CLEAR)} m en ${low.map(m => numOf(L, m.id)).join(', ')}. Verificar con el código de edificación local.` });
    else out.push({ level: 'ok', ids: [], title: `Altura libre interior estimada de ${f2(clear)} m o más`, detail: `Altura exterior menos ${f2(C.FLOOR_ROOF)} m de piso y cubierta.` });

    // 5. Traslado por ruta (orientativo)
    const wide = L.filter(m => Math.min(m.w, m.l) > C.ROAD_W + 1e-6);
    if (wide.length) out.push({ level: 'info', ids: [], title: `Traslado: ${f2(Math.max(...wide.map(m => Math.min(m.w, m.l))))} m de ancho`, detail: `Supera el ancho general de ${f2(C.ROAD_W)} m (Ley 24.449): el flete requiere permiso de carga de dimensiones excepcionales. Dato orientativo; flete excluido por cláusula Paredes Afuera.` });
    const longM = L.filter(m => Math.max(m.w, m.l) > C.PLATFORM_L + 1e-6);
    if (longM.length) out.push({ level: 'warn', ids: longM.map(m => m.id), title: 'Largo mayor al de una plataforma estándar', detail: `Más de ${f2(C.PLATFORM_L)} m en ${longM.map(m => numOf(L, m.id)).join(', ')}. Consultar transporte especial.` });
    const tall = L.filter(m => m.h + C.TRAILER_BED > C.ROAD_H + 1e-6);
    if (tall.length) out.push({ level: 'warn', ids: tall.map(m => m.id), title: 'Altura de traslado mayor a 4,10 m', detail: `Con ${f2(C.TRAILER_BED)} m de plataforma, ${tall.map(m => numOf(L, m.id)).join(', ')} supera el alto general permitido. Considerar carretón bajo.` });
    return out;
  }

  function analyze(L, opts) {
    const decks = computeDecks(L, opts);
    const openings = opts.openings ? computeOpenings(L, decks) : [];
    const summary = computeSummary(L, decks);
    const checks = computeChecks(L, decks, opts);
    return { decks, openings, summary, checks };
  }

  const api = { EPS, C, CHASIS, LIMITS, GAMAS, SIDES, near, ov, areaOv, touches, inside, volOv, uniq, bbox, unionArea, subtract,
    computeLayout, supporters, isSupported, facesOf, computeDecks, computeOpenings, computeSummary, computeChecks, analyze, stairSpec };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.TF = api;
})(typeof window !== 'undefined' ? window : globalThis);
