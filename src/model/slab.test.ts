import { describe, expect, it } from 'vitest';
import { budget } from './budget';
import { addWall, syncRooms } from './geometry';
import { applySlabs, SLAB_MAX, slabIssue, slabNeeds } from './slab';
import { simulate, STRUCT } from './structure';
import { blankProject, newFloor } from './templates';
import type { Floor, Project } from './types';

const rect = (f: Floor, w: number, h: number) => { const c = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]; c.forEach((a, i) => addWall(f, a, c[(i + 1) % 4], 15)); syncRooms(f); };
const tower = (n: number, w: number, h: number): Project => { const p = blankProject('x'); rect(p.floors[0], w, h); for (let k = 1; k < n; k++) { const f = newFloor(`${k}`); rect(f, w, h); p.floors.push(f); } return p; };
const load = (r: Awaited<ReturnType<typeof simulate>>, n: number) => r.levels[n].holds.reduce((s, h) => s + h.load, 0);

describe('espessura da laje', () => {
  it('cada andar tem a sua, e o peso extra desce até as paredes de baixo', async () => {
    const p = tower(2, 400, 400), a = await simulate(p, STRUCT);
    p.floors[1].slab = 20;
    const b = await simulate(p, STRUCT);
    // 8 cm a mais de concreto em 16 m².
    expect(load(b, 1) - load(a, 1)).toBeCloseTo(0.08 * 25 * 16, 0);
    expect(load(b, 0) - load(a, 0)).toBeCloseTo(0.08 * 25 * 16, 0);
    expect((b.tons - a.tons) * 10).toBeCloseTo(0.08 * 25 * 16, 0);
    expect(b.levels[1].most).toBeLessThan(a.levels[1].most);
  });
  it('acha a menor espessura que tira o aviso, e só mexe no andar que precisa', async () => {
    const p = tower(2, 700, 650);
    p.floors[1].slab = 24;
    const r = await slabNeeds(p, STRUCT), k = r.needs[0], bad = async () => (await simulate(p, STRUCT)).issues.some((i) => slabIssue(i) && i.level !== 'dica');
    expect(r.needs.map((q) => q.floorId)).toEqual([p.floors[0].id]);
    expect(k.fail).toBeUndefined(); expect(k.to).toBeGreaterThan(12);
    applySlabs(p, r.needs);
    expect([p.floors[0].slab, p.floors[1].slab]).toEqual([k.to, 24]);
    expect(await bad()).toBe(false);
    p.floors[0].slab = k.to - 2;
    expect(await bad()).toBe(true);
  });
  it('vão grande demais: diz que engrossar não resolve e não muda nada', async () => {
    const p = tower(1, 1600, 1600), r = await slabNeeds(p, STRUCT);
    expect(r.needs[0].fail).toBe(true);
    applySlabs(p, r.needs);
    expect(p.floors[0].slab).toBeUndefined();
    expect(SLAB_MAX).toBe(30);
  });
  it('casa sem problema de laje não pede nada', async () => { expect((await slabNeeds(tower(1, 400, 400), STRUCT)).needs).toEqual([]); });
  it('laje mais grossa custa mais', () => {
    const p = tower(1, 400, 400), cost = () => budget(p).rows.find((r) => r.key === 'etapa:laje')!.sum, a = cost();
    p.floors[0].slab = 24;
    expect(cost() / a).toBeCloseTo(1.5, 1);
  });
});
