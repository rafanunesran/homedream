import { describe, expect, it } from 'vitest';
import { corners } from './arrange';
import { addWall, project as onto, syncRooms } from './geometry';
import { itemDef } from './catalog';
import { floorAbove } from './newFloor';
import { canFix, reinforce } from './reinforce';
import { STRUCT, type StructResult } from './structure';
import { blankProject, newFloor, newItem, newOpening, sampleHouse } from './templates';
import type { Floor, Project, StructOpts } from './types';

const rect = (f: Floor, w: number, h: number, t = 15) => { const c = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]; c.forEach((a, i) => addWall(f, a, c[(i + 1) % 4], t)); syncRooms(f); };
const box = (w: number, h: number) => { const p = blankProject('x'); rect(p.floors[0], w, h); return p; };
const run = (p: Project, o: Partial<StructOpts> = {}) => reinforce(p, { ...STRUCT, ...o });
const bad = (r: StructResult) => r.issues.filter((i) => i.level !== 'dica');
const pillars = (f: Floor) => f.items.filter((i) => i.type === 'coluna');
const beams = (f: Floor) => f.items.filter((i) => i.type.startsWith('viga'));
/** Nenhum pilar na frente de porta ou janela. */
const clear = (p: Project) => p.floors.every((f) => pillars(f).every((c) => f.openings.every((o) => { const w = f.walls.find((k) => k.id === o.wallId)!, h = onto(c, w.a, w.b), L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y); return h.d > w.thickness / 2 + (o.sill < 30 ? 80 : 10) || Math.abs(h.t - o.t) * L > o.width / 2; })));

describe('correção com vigas e pilares', () => {
  it('não mexe em casa sem problema', async () => {
    const p = sampleHouse('a'), r = await run(p);
    expect(r.changes).toEqual([]);
    expect(r.project).toEqual(p);
  });
  it('divide a laje de um salão grande e não altera a planta original', async () => {
    const p = box(1000, 800), copy = structuredClone(p), r = await run(p);
    expect(bad(r.before).length).toBeGreaterThan(0);
    expect(bad(r.after)).toEqual([]);
    expect(beams(r.project.floors[0]).length).toBeGreaterThan(0);
    expect(p).toEqual(copy);
    expect(r.ids.length).toBe(r.changes.reduce((s, c) => s + c.n, 0));
  });
  it('segura o andar de cima que avança', async () => {
    const p = box(600, 500), up = newFloor('1º andar');
    rect(up, 600, 700); addWall(up, { x: 300, y: 0 }, { x: 300, y: 700 }, 15); syncRooms(up); p.floors.push(up);
    const r = await run(p);
    expect(bad(r.before).length).toBeGreaterThan(0);
    expect(bad(r.after)).toEqual([]);
    expect(pillars(r.project.floors[0]).length).toBeGreaterThan(0);
  });
  it('leva os pilares até o chão, sem tapar portas nem escadas', async () => {
    const p = sampleHouse('t'), ids = p.floors[0].rooms.map((k) => k.id);
    p.floors.push(floorAbove(p.floors[0], { name: '1º', roomIds: ids, partitions: true })!, floorAbove(p.floors[0], { name: '2º', roomIds: ids, partitions: false })!);
    const r = await run(p), [a, b, c] = r.project.floors;
    expect(bad(r.after)).toEqual([]);
    for (const [high, low] of [[c, b], [b, a]]) for (const i of pillars(high)) expect(pillars(low).some((k) => Math.hypot(k.x - i.x, k.y - i.y) < 31)).toBe(true);
    expect(clear(r.project)).toBe(true);
    for (const f of r.project.floors) for (const s of f.items.filter((i) => itemDef(i.type).stairs)) { const q = corners(s), x = q.map((k) => k.x), y = q.map((k) => k.y); expect(pillars(f).some((k) => k.x > Math.min(...x) && k.x < Math.max(...x) && k.y > Math.min(...y) && k.y < Math.max(...y))).toBe(false); }
  });
  it('usa viga de aço quando a de concreto não cabe em cima do portão', async () => {
    const p = box(800, 500), f = p.floors[0];
    f.openings.push({ ...newOpening('garagem', f.walls[0].id, 0.5), width: 500, height: 230 });
    const r = await run(p);
    expect(r.project.floors[0].items.some((i) => i.type === 'vigaMetalica')).toBe(true);
    expect(clear(r.project)).toBe(true);
  });
  it('diz o que não conseguiu resolver, sem inventar viga', async () => {
    const p = box(800, 500), f = p.floors[0];
    f.openings.push({ ...newOpening('vao', f.walls[0].id, 0.5), width: 400, height: 265 });
    const r = await run(p);
    expect(bad(r.after).length).toBe(1);
    expect(r.changes).toEqual([]);
  });
  it('estica até o teto o pilar baixo que já existe', async () => {
    const p = box(1000, 800), f = p.floors[0];
    f.items.push({ ...newItem('coluna', 500, 400), h: 200 });
    const r = await run(p), i = r.project.floors[0].items[0];
    if (r.before.issues.some((k) => k.key.startsWith('pilarBaixo'))) expect(i.h).toBe(f.height);
    expect(bad(r.after)).toEqual([]);
  });
  it('não promete corrigir quando falta marcar as paredes', async () => {
    const r = await run(sampleHouse('m'), { bearing: 'marcadas' });
    expect(bad(r.before).some(canFix)).toBe(false);
    expect(r.changes).toEqual([]);
  });
});
