import { describe, expect, it } from 'vitest';
import { BEAMS, fitHeight, touches } from './beams';
import { CATALOG } from './catalog';
import { addWall, syncRooms } from './geometry';
import { reinforce } from './reinforce';
import { sizeParts } from './sizing';
import { simulate, STRUCT } from './structure';
import { blankProject, newItem, newOpening } from './templates';
import type { Floor, Item, Project } from './types';

const house = (w: number, h: number): Project => {
  const p = blankProject('x'), f = p.floors[0], c = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
  c.forEach((a, i) => addWall(f, a, c[(i + 1) % 4], 15));
  syncRooms(f);
  return p;
};
/** Viga de `len` cm com o meio em `x`, `y`, encostada na laje. */
const beam = (f: Floor, x: number, y: number, len: number, rot = 0, more: Partial<Item> = {}) => { const i = { ...newItem('viga', x, y, rot), w: len, h: 40, ...more }; if (!('elev' in more)) fitHeight(i, f); f.items.push(i); return i; };
const post = (f: Floor, x: number, y: number) => { const i = newItem('coluna', x, y); fitHeight(i, f); f.items.push(i); return i; };
const run = (p: Project) => simulate(p, STRUCT, undefined, 1100);
const hold = async (p: Project, id: string) => (await run(p)).levels[0].holds.find((h) => h.id === id);

describe('vigas na conta', () => {
  it('toda viga do catálogo conta, inclusive a simples e a de tronco', async () => {
    const types = CATALOG.filter((c) => /^(viga|trelica)/.test(c.type)).map((c) => c.type);
    expect(types.filter((t) => !BEAMS.includes(t))).toEqual([]);
    for (const t of types) { const p = house(800, 400), i = beam(p.floors[0], 400, 200, 390, 90, { type: t }); expect((await hold(p, i.id))?.load, t).toBeGreaterThan(10); }
  });
  it('viga que passa das paredes conta com o vão entre elas', async () => {
    const p = house(800, 400), i = beam(p.floors[0], 400, 200, 540, 90), h = await hold(p, i.id);
    expect(h!.span).toBeCloseTo(400, -1);
  });
  it('pilar no meio encurta o vão da viga', async () => {
    const p = house(1000, 800), f = p.floors[0], i = beam(f, 500, 400, 790, 90), a = await hold(p, i.id);
    post(f, 500, 400);
    const b = await hold(p, i.id);
    expect(a!.span).toBeCloseTo(790, -1); expect(b!.span).toBeCloseTo(395, -1);
    expect(b!.use).toBeLessThan(a!.use / 2);
  });
  it('viga apoiada em outra viga conta, e a de baixo recebe o peso dela', async () => {
    const p = house(1000, 600), f = p.floors[0], main = beam(f, 500, 300, 590, 90), alone = await hold(p, main.id), second = beam(f, 250, 300, 490), r = await run(p);
    const h = (id: string) => r.levels[0].holds.find((k) => k.id === id);
    expect(h(second.id)?.load).toBeGreaterThan(0);
    expect(r.issues.some((k) => k.key.startsWith('vigaSolta'))).toBe(false);
    expect(h(main.id)!.moment).toBeGreaterThan(alone!.moment!);
    // O peso que chega ao chão não muda por causa do caminho que ele faz.
    const total = (l: typeof r) => l.levels[0].holds.filter((k) => k.type !== 'beam').reduce((s, k) => s + k.load, 0);
    const own = (0.15 * 0.4 * 25) * (5.9 + 4.9), bare = await run(house(1000, 600));
    expect(total(r)).toBeCloseTo(total(bare) + own, 0);
  });
  it('duas vigas soltas que só se apoiam uma na outra não contam', async () => {
    const p = house(1200, 1000), f = p.floors[0], a = beam(f, 500, 500, 300), b = beam(f, 650, 500, 300, 90);
    expect((await hold(p, a.id)) ?? (await hold(p, b.id))).toBeUndefined();
  });
  it('viga fora da conta diz por quê', async () => {
    const p = house(1000, 600), f = p.floors[0], low = beam(f, 300, 300, 590, 90, { elev: 200 }), short = beam(f, 700, 200, 390, 90);
    const parts = (await sizeParts(p, STRUCT)).parts, of = (i: Item) => parts.find((k) => k.id === i.id)!;
    expect(touches(low, f)).toBe(false);
    expect(of(low).loose).toBe('baixa'); expect(of(low).fail).toContain('2,4 m');
    expect(of(short).loose).toBe('solta'); expect(of(short).fail).toMatch(/faltam 2,0 m|faltam 2,1 m/);
    addWall(f, { x: 600, y: 395 }, { x: 800, y: 395 }, 15); f.walls.at(-1)!.bearing = false;
    expect((await run(p)).issues.find((k) => k.key === `vigaSolta:${short.id}`)!.text).toContain('só vedação');
  });
  it('apoia só a viga pedida e não mexe no resto', async () => {
    const p = house(1000, 600), f = p.floors[0], low = beam(f, 300, 300, 300, 90, { elev: 200 }), other = beam(f, 700, 200, 300, 90);
    const r = await reinforce(p, STRUCT, undefined, low.id), g = r.project.floors[0];
    expect(r.after.levels[0].holds.some((h) => h.id === low.id)).toBe(true);
    expect(g.items.find((k) => k.id === other.id)).toEqual(other);
  });
  it('a viga curta estica até a parede, sem pilar, mesmo em cima de uma janela', async () => {
    const p = house(1000, 600), f = p.floors[0], i = beam(f, 500, 200, 390, 90), w = f.walls.find((k) => k.a.y === 600 && k.b.y === 600)!;
    f.openings.push(newOpening('janela', w.id, 0.5));
    const g = (await reinforce(p, STRUCT, undefined, i.id)).project.floors[0];
    expect(g.items.length).toBe(1);
    expect(g.items[0].w).toBeCloseTo(600, -1);
  });
  it('viga e pilar novos seguem a altura do andar', () => {
    const f = { ...house(400, 400).floors[0], height: 320 }, v = newItem('viga', 0, 0), c = newItem('coluna', 0, 0);
    fitHeight(v, f); fitHeight(c, f);
    expect([v.elev + v.h, c.h]).toEqual([320, 320]);
  });
});
