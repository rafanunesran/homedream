import { describe, expect, it } from 'vitest';
import { addWall, syncRooms } from './geometry';
import { applySizes, MAX_WALL, partText, sizeParts } from './sizing';
import { simulate, STRUCT } from './structure';
import { blankProject, newFloor, newItem, newOpening, sampleHouse } from './templates';
import type { Floor, Project, StructOpts } from './types';

const rect = (f: Floor, w: number, h: number, t = 15) => { const c = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]; c.forEach((a, i) => addWall(f, a, c[(i + 1) % 4], t)); syncRooms(f); };
/** Prédio de `n` andares iguais. */
const tower = (n: number, w: number, h: number, t: number) => { const p = blankProject('x'); rect(p.floors[0], w, h, t); for (let k = 1; k < n; k++) { const f = newFloor(`${k}º`); rect(f, w, h, t); p.floors.push(f); } return p; };
const run = (p: Project, o: Partial<StructOpts> = {}) => sizeParts(p, { ...STRUCT, ...o });

describe('medidas das peças estruturais', () => {
  it('casa comum não precisa engrossar', async () => {
    const r = await run(sampleHouse('a'));
    expect(r.parts.length).toBeGreaterThan(3);
    expect(r.parts.filter((k) => k.need || k.fail)).toEqual([]);
  });
  it('engrossa a parede sobrecarregada e a nova medida aguenta', async () => {
    const p = tower(4, 500, 400, 14), copy = structuredClone(p);
    // Quatro andares sobre uma parede quase toda aberta.
    const w = p.floors[0].walls[0]; p.floors[0].openings.push({ ...newOpening('janela', w.id, 0.5), width: 330, height: 100, sill: 100 });
    copy.floors[0].openings = structuredClone(p.floors[0].openings);
    const r = await run(p), k = r.parts.find((q) => q.id === w.id)!;
    expect(k.use).toBeGreaterThan(1);
    expect(k.need).toBeTruthy();
    expect(k.after).toBeLessThanOrEqual(1);
    expect(p.floors[0].walls).toEqual(copy.floors[0].walls);
    applySizes(p, r);
    const again = await run(p);
    expect(again.parts.filter((q) => q.need)).toEqual([]);
    expect((await simulate(p, STRUCT)).issues.some((i) => i.key.startsWith('carga'))).toBe(false);
  });
  it('aplica só na peça pedida', async () => {
    const p = tower(2, 500, 400, 10), r = await run(p), id = p.floors[0].walls[0].id;
    expect(r.parts.filter((k) => k.need).length).toBeGreaterThan(1);
    applySizes(p, r, [id]);
    expect(p.floors[0].walls.map((w) => w.thickness)).toEqual([15, 10, 10, 10]);
  });
  it('parede marcada como vedação deixa de sustentar', async () => {
    const p = blankProject('x'), f = p.floors[0];
    rect(f, 800, 400); const mid = addWall(f, { x: 400, y: 0 }, { x: 400, y: 400 }, 15)!; syncRooms(f);
    const w = f.walls.find((k) => k.a.x === 400 && k.b.x === 400)!; expect(mid).toBeTruthy();
    const a = await simulate(p, STRUCT); w.bearing = false; const b = await simulate(p, STRUCT);
    expect(b.levels[0].holds.some((h) => h.id === w.id)).toBe(false);
    expect(b.levels[0].most).toBeGreaterThan(a.levels[0].most * 2);
  });
  it('parede marcada conta mesmo fina, e ganha a espessura mínima', async () => {
    const p = tower(2, 400, 300, 15), w = p.floors[0].walls[0];
    w.thickness = 7; w.bearing = true;
    const r = await run(p), k = r.parts.find((q) => q.id === w.id)!;
    expect(k.need).toBe('15 cm');
  });
  it('engrossa pilar e viga pelo peso que recebem', async () => {
    const p = blankProject('x'), f = p.floors[0];
    rect(f, 1000, 600);
    const post = { ...newItem('coluna', 500, 300), w: 12, d: 12, h: f.height }, beam = (x: number) => ({ ...newItem('vigaConcreto', x, 300), w: 500, d: 12, h: 20, elev: f.height - 20 });
    f.items.push(post, beam(250), beam(750));
    const r = await run(p), g = r.project.floors[0];
    expect(r.parts.filter((k) => k.type !== 'wall').every((k) => k.need && k.after <= 1)).toBe(true);
    for (const i of g.items.slice(1)) expect(i.elev + i.h).toBeCloseTo(f.height);
    f.items[1].bearing = false;
    expect((await run(p)).parts.some((k) => k.id === f.items[1].id)).toBe(false);
  });
  it('avisa quando engrossar não resolve', async () => {
    const p = tower(8, 900, 600, 15), w = p.floors[0].walls[0];
    p.floors[0].openings.push({ ...newOpening('janela', w.id, 0.5), width: 860, height: 100, sill: 100 });
    const k = (await run(p)).parts.find((q) => q.id === w.id)!;
    expect(k.need).toBeUndefined();
    expect(partText(k)).toContain(`${MAX_WALL} cm`);
    const glass = tower(1, 400, 300, 15); Object.assign(glass.floors[0].walls[0], { glass: true, bearing: true });
    expect((await run(glass)).parts.find((q) => q.id === glass.floors[0].walls[0].id)!.fail).toContain('Vidro');
  });
});
