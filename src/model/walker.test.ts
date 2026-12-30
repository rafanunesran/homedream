import { describe, expect, it } from 'vitest';
import type { Floor, Item, Project, RoofExtra } from './types';
import { ROOF } from './types';
import { overStair } from './access';
import { ROOF_EXTRAS, skyHoles, roofTop } from './roof';
import { newFloor, newItem, newOpening, sampleHouse } from './templates';
import { syncRooms } from './geometry';
import { fitStair } from './stairwell';
import { World, type Climb, type Spot } from './walker';

const square = (f: Floor, w = 900, d = 700) => { const p = [[0, 0], [w, 0], [w, d], [0, d]]; p.forEach(([x, y], i) => { const q = p[(i + 1) % 4]; f.walls.push({ id: `${f.name}${i}`, a: { x, y }, b: { x: q[0], y: q[1] }, thickness: 15 }); }); syncRooms(f); return f; };
const tower = (n: number, roof = {}): Project => { const p = sampleHouse('T'); p.floors = Array.from({ length: n }, (_, k) => square(newFloor(`A${k}`))); p.floors.at(-1)!.roof = { ...ROOF, kind: 'plana', ...roof }; return p; };
const put = (f: Floor, type: string, x: number, y: number, more: Partial<Item> = {}) => { const i = { ...newItem(type, x, y), ...more }; f.items.push(i); return i; };
const walk = (w: World, p: Spot, to: Spot, open: (id: string) => void = () => {}) => { const l = w.route(p, to); for (const q of l) for (let k = 0; k < 400; k++) { const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy); if (L < 3) break; const v = Math.min(L, 4), n = w.move(p, (dx * v) / L, (dy * v) / L); if (Math.hypot(n.x - p.x, n.y - p.y) < 0.5) { const d = w.doorAt(p.x, p.y, p.z); if (d) open(d.id); break; } p = n; } return p; };
const extra = (kind: RoofExtra['kind'], v: Partial<RoofExtra>): RoofExtra => ({ id: kind, kind, x: 0, y: 0, w: ROOF_EXTRAS[kind].w, d: ROOF_EXTRAS[kind].d, h: ROOF_EXTRAS[kind].h, ...v });

describe('corpo que passeia', () => {
  it('não atravessa parede e escorrega por ela', () => {
    const w = new World(tower(1)); let p: Spot = { x: 450, y: 100, z: 0 };
    for (let k = 0; k < 100; k++) p = w.move(p, 3, -4);
    expect(p.y).toBeGreaterThan(26); expect(p.y).toBeLessThan(30); expect(p.x).toBeGreaterThan(700);
  });
  it('porta fechada segura, aberta deixa passar', () => {
    const p = tower(1), f = p.floors[0]; f.openings.push({ ...newOpening('porta', 'A02', 0.5), open: 0 });
    const go = () => { const w = new World(p); let s: Spot = { x: 450, y: 600, z: 0 }; for (let k = 0; k < 60; k++) s = w.move(s, 0, 4); return { w, s }; };
    const shut = go(); expect(shut.s.y).toBeLessThan(680); expect(shut.w.doorAt(shut.s.x, shut.s.y, 0)?.kind).toBe('porta');
    expect(shut.w.actions(shut.s, Math.PI)[0].label).toBe('Abrir porta');
    f.openings[0].open = 1; expect(go().s.y).toBeGreaterThan(780);
  });
  it('na casa pronta, chega ao outro quarto passando pelas portas', () => {
    const w = new World(sampleHouse('T')), to = { x: 660, y: 200, z: 0 }, p = walk(w, w.enter(0, { x: 420, y: 480 }), to);
    expect(Math.hypot(p.x - to.x, p.y - to.y)).toBeLessThan(40);
  });
  for (const type of ['escada', 'escadaL', 'escadaU', 'escadaLeque', 'escadaCaracol', 'escadaCurva', 'escadaFlutuante', 'escadaSotao', 'escadaSantosDumont', 'escadaMarinheiro', 'elevador']) it(`${type}: chega ao andar de cima e volta`, () => {
    const p = tower(2), i = put(p.floors[0], type, 450, 350); fitStair(i, p.floors[0]);
    const w = new World(p), c = w.climbs[0] as Climb;
    expect(c.top?.z).toBe(285); expect(w.free(c.top!.x, c.top!.y, 285)).toBe(true);
    expect(w.storeyAt(c.top!.z)).toBe(1);
    expect(w.actions(c.foot, 0).some((a) => a.to === 'subir')).toBe(true); expect(w.actions(c.top!, 0).some((a) => a.to === 'descer')).toBe(true);
  });
  it('sobe a escada reta só andando, sem botão', () => {
    const p = tower(2), i = put(p.floors[0], 'escada', 450, 380); fitStair(i, p.floors[0]);
    const w = new World(p); let s: Spot = { x: 450, y: 380 + i.d / 2 + 40, z: 0 };
    for (let k = 0; k < 140; k++) s = w.move(s, 0, -4);
    expect(s.z).toBe(285);
    // Do alto, não cai no furo pela lateral.
    let q: Spot = { x: 450 + 80, y: 420, z: 285 }; for (let k = 0; k < 40; k++) q = w.move(q, -4, 0);
    expect(q.z).toBe(285);
  });
  it('sem passagem na laje, a escada avisa; com a saída da escada, sobe e sai pela porta', () => {
    const p = tower(1), f = p.floors[0], i = put(f, 'escada', 450, 380); fitStair(i, f);
    let w = new World(p); expect(w.climbs[0].top).toBeNull(); expect(w.climbs[0].needs).toContain('Alçapão');
    const e = extra('casaEscada', overStair(f, 'casaEscada', { x: 500, y: 300 })!); f.roof!.extras = [e];
    expect(skyHoles(roofTop(f), [e], f)).toHaveLength(1);
    w = new World(p); const top = w.climbs[0].top!; expect(top.z).toBe(284);
    const out = { x: 100, y: 600, z: 284 }; let s = walk(w, top, out); expect(Math.hypot(s.x - out.x, s.y - out.y)).toBeGreaterThan(100);
    e.open = true; s = walk(new World(p), top, out); expect(Math.hypot(s.x - out.x, s.y - out.y)).toBeLessThan(40);
  });
  it('marinheiro com alçapão chega ao telhado', () => {
    const p = tower(1), f = p.floors[0]; put(f, 'escadaMarinheiro', 200, 60);
    f.roof!.extras = [extra('alcapao', overStair(f, 'alcapao', { x: 260, y: 100 })!)];
    const c = new World(p).climbs[0]; expect(c.hatch?.kind).toBe('alcapao'); expect(c.top?.z).toBe(284);
  });
  it('não cai da laje', () => {
    const w = new World(tower(1)); let s: Spot = { x: 450, y: 350, z: 284 };
    for (let k = 0; k < 300; k++) s = w.move(s, 4, 0);
    expect(s.z).toBe(284);
  });
  it('entra na casa elevada vindo do terreno e volta', () => {
    const p = tower(1), f = p.floors[0]; p.base = 60; f.openings.push({ ...newOpening('vao', 'A02', 0.5) });
    const w = new World(p); let s: Spot = { x: 450, y: 900, z: 0 };
    for (let k = 0; k < 100; k++) s = w.move(s, 0, -4); expect(s.z).toBe(60);
    for (let k = 0; k < 100; k++) s = w.move(s, 0, 4); expect(s.z).toBe(0);
  });
});
