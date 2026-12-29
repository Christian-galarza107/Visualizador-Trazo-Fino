/** Uso prolongado: la memoria de la gráfica tiene que quedar igual que al empezar. Son las pruebas más largas. */
import { assert, boton, correr, paso, quieto } from './base.mjs';
const caso = process.env.PARTE;
const casos = [
  ['100 cambios seguidos no acumulan memoria', {}, async (p) => {
    await paso(p, 'Composición'); const mem = async () => { await quieto(p); return p.evaluate(() => window.__motor.memoria); };
    const vuelta = async () => { for (const n of [/Dos S/, /M y S/, /Casa en L/, /Patio/, /Dos niveles/]) { await boton(p, n).click(); await p.waitForTimeout(40); } };
    await vuelta(); const a = await mem(); for (let i = 0; i < 20; i++) await vuelta(); const b = await mem(); assert.deepEqual(b, a);
  }],
  ['pasear 60 veces no acumula memoria', {}, async (p) => {
    const vuelta = async () => { for (const m of ['Exterior', 'Sin techo', 'Recorrido']) { await boton(p, m, true).click(); await p.waitForFunction((x) => window.__motor.estado.modo === { Exterior: 'exterior', 'Sin techo': 'seccion', Recorrido: 'recorrido' }[x] && window.__motor.refinado && !document.querySelector('.telon.visible'), m); } };
    await vuelta(); await vuelta(); const mem = () => p.evaluate(() => window.__motor.memoria), a = await mem(); for (let i = 0; i < 20; i++) await vuelta(); const b = await mem(); assert.ok(b.geometrias <= a.geometrias && b.texturas <= a.texturas, JSON.stringify([a, b]));
  }],
];
await correr('resistencia', caso ? [casos[Number(caso)]] : casos);
