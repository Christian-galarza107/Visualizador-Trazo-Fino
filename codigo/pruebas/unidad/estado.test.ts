import { direccionPublica } from '../../src/estado/enlace';
import { describe, expect, it } from 'vitest';
import { PROPUESTAS } from '../../src/catalogo';
import { aEnlace, deEnlace, INICIAL, INTERIOR_INICIAL, leer, serializar } from '../../src/estado/config';
import { Tienda } from '../../src/estado/tienda';

const con = (f: (o: any) => void) => { const o = JSON.parse(serializar(INICIAL)); f(o); return JSON.stringify(o); };

describe('JSON', () => {
  it('ida y vuelta de todas las propuestas, por archivo y por enlace', () => {
    for (const p of PROPUESTAS) {
      const c = { ...INICIAL, modulos: p.modulos };
      expect(leer(serializar(c))).toEqual({ ok: true, config: c });
      expect(deEnlace(aEnlace(c))).toEqual({ ok: true, config: c });
    }
  });
  it.each([
    ['texto roto', '{'], ['vacío', ''], ['otro JSON', '{"a":1}'], ['nulo', 'null'],
    ['otra versión', con((o) => { o.esquema = 'tf-studio.v9'; })],
    ['material inexistente', con((o) => { o.exterior.revestimiento = 'oro'; })],
    ['campo extra', con((o) => { o.precio = 1; })],
    ['sin módulos', con((o) => { o.modulos = []; })],
    ['giro inválido', con((o) => { o.modulos[0].giro = 45; })],
    ['id con marcado', con((o) => { o.modulos[0].id = '<img>'; })],
    ['demasiado grande', con((o) => { o.catalogo = 'x'.repeat(60000); })],
    ['prototipo', '{"__proto__":{"esquema":"tf-studio.v1"}}'],
  ])('rechaza: %s', (_n, t) => { const r = leer(t); expect(r.ok).toBe(false); if (!r.ok) expect(r.error).toMatch(/\.$/); });
  it('abre proyectos de la versión anterior: planta S nueva, interior inicial y aviso', () => {
    const viejo = JSON.stringify({ esquema: 'tf-studio.v1', catalogo: '2026-12-28.1', aviso: 'x', modulos: [{ id: 'a', tipo: 'M', distribucion: 'm-01', giro: 0 }, { id: 'b', tipo: 'S', distribucion: 's-libre', giro: 90, union: { a: 'a', relacion: 'lado', lado: 'sur', alineacion: 'inicio' } }], exterior: { revestimiento: 'chapa-verde', frente: 'frente-pino', carpinteria: 'aluminio-blanco' } });
    const r = leer(viejo); expect(r.ok).toBe(true); if (!r.ok) return;
    expect(r.config.modulos[1]!.distribucion).toBe('s-01'); expect(r.config.exterior.revestimiento).toBe('chapa-verde'); expect(r.config.interior).toEqual(INTERIOR_INICIAL); expect(r.nota).toMatch(/versión anterior/);
    expect(leer(serializar(r.config))).toEqual({ ok: true, config: r.config });
    expect(leer(JSON.stringify({ ...JSON.parse(viejo), interior: INTERIOR_INICIAL })).ok).toBe(false);
  });
  it('rechaza una combinación bloqueada con su motivo', () => {
    const r = leer(con((o) => { o.modulos = [{ id: 'a', tipo: 'S', distribucion: 's-libre', giro: 0 }, { id: 'b', tipo: 'M', distribucion: 'm-01', giro: 0, union: { a: 'a', relacion: 'arriba', alineacion: 'inicio' } }]; }));
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('sin apoyo') });
  });
  it('solo ofrece enlaces desde una dirección que otra persona pueda abrir', () => {
    const p = (u: string) => direccionPublica(new URL(u));
    for (const u of ['https://studio.trazofino.com.ar/', 'https://demo.pages.dev/x', 'http://200.1.2.3/']) expect(p(u), u).toBe(true);
    for (const u of ['file:///C:/Descargas/prototipo.html', 'http://localhost:5173/', 'http://127.0.0.1:4173/', 'http://192.168.0.10/', 'http://10.0.0.2/', 'http://172.20.1.1/', 'http://[::1]/', 'http://pc-estudio/', 'http://pc.local/', 'about:blank']) expect(p(u), u).toBe(false);
  });
  it('enlace dañado', () => expect(deEnlace('%%%').ok).toBe(false));
  it('no guarda precios ni datos personales', () => expect(Object.keys(JSON.parse(serializar(INICIAL))).sort()).toEqual(['aviso', 'catalogo', 'esquema', 'exterior', 'interior', 'modulos']));
});

describe('tienda', () => {
  it('deshacer y rehacer', () => {
    const t = new Tienda();
    t.terminacion('revestimiento', 'madera-cedro');
    t.modulos(PROPUESTAS[0]!.modulos);
    t.deshacer(); expect(t.config.modulos[0]!.tipo).toBe('M');
    t.deshacer(); expect(t.config.exterior.revestimiento).toBe('chapa-negra');
    t.rehacer(); t.rehacer(); expect(t.config.modulos[0]!.tipo).toBe('S');
    expect(t.puedeRehacer).toBe(false);
  });
  it('un cambio bloqueado no altera el estado ni avisa', () => {
    const t = new Tienda({ ...INICIAL, modulos: PROPUESTAS[0]!.modulos });
    let avisos = 0; t.suscribir(() => avisos++);
    const r = t.modulos([...PROPUESTAS[0]!.modulos, { id: 'b', tipo: 'M', distribucion: 'm-01', giro: 0, union: { a: 'a', relacion: 'arriba', alineacion: 'inicio' } }]);
    expect(r.ok).toBe(false); expect(avisos).toBe(0); expect(t.config.modulos.length).toBe(1); expect(t.puedeDeshacer).toBe(false);
  });
  it('el interior se elige por separado, se deshace y rechaza lo que no existe', () => {
    const t = new Tienda(); expect(t.interior('piso', 'piso-roble').ok).toBe(true); expect(t.config.interior.piso).toBe('piso-roble'); expect(t.config.interior.pared).toBe(INTERIOR_INICIAL.pared);
    t.deshacer(); expect(t.config.interior.piso).toBe(INTERIOR_INICIAL.piso); expect(t.interior('piso', 'azulejo-blanco').ok).toBe(false);
  });
  it('una terminación desconocida se rechaza', () => expect(new Tienda().terminacion('frente', 'x').ok).toBe(false));
});
