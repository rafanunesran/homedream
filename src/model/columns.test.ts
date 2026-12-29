import { describe, expect, it } from 'vitest';
import { blocked, embedded, setColumns, snapToWallLine } from './columns';
import { dragSide, editCopy, splitWall } from './edit';
import { addWall, syncRooms, wallLen } from './geometry';
import { partText, sizeParts } from './sizing';
import { simulate, STRUCT, wallUse } from './structure';
import { blankProject, newFloor, newItem, newOpening } from './templates';
import type { Floor, Project } from './types';

const rect = (f: Floor, w: number, h: number, t = 15) => { const c = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]; c.forEach((a, i) => addWall(f, a, c[(i + 1) % 4], t)); syncRooms(f); };
const tower = (n: number, w: number, h: number, t: number) => { const p = blankProject('x'); rect(p.floors[0], w, h, t); for (let k = 1; k < n; k++) { const f = newFloor(`${k}º`); rect(f, w, h, t); p.floors.push(f); } return p; };
const put = (p: Project, n: number, k = 0) => setColumns(p, p.floors[0].id, p.floors[0].walls[k].id, n);

describe('colunas dentro da parede', () => {
  it('espalha por igual e não duplica ao mudar a quantidade', () => {
    const p = tower(1, 900, 400, 15), f = p.floors[0], w = f.walls[0];
    expect(put(p, 2)).toBe(2);
    expect(embedded(w, f).map((c) => c.s)).toEqual([300, 600]);
    const id = embedded(w, f)[0].item.id;
    expect(put(p, 3)).toBe(3);
    expect(f.items.length).toBe(3);
    expect(f.items.some((i) => i.id === id)).toBe(true);
    expect(put(p, 0)).toBe(0);
    expect(f.items).toEqual([]);
  });
  it('desvia de portas e janelas, e para quando não cabe mais', () => {
    const p = tower(1, 500, 400, 15), f = p.floors[0], w = f.walls[0];
    f.openings.push({ ...newOpening('janela', w.id, 0.5), width: 300, height: 100, sill: 100 });
    const got = put(p, 6);
    expect(got).toBeGreaterThan(0); expect(got).toBeLessThan(6);
    for (const c of embedded(w, f)) expect(blocked(f, c.item)).toBe(false);
  });
  it('não cai no encontro com outra parede, e o menos tira a última', () => {
    const p = tower(1, 900, 400, 15), f = p.floors[0], w = f.walls[0];
    addWall(f, { x: 450, y: 0 }, { x: 450, y: 400 }, 15);
    const one = f.walls.find((k) => k.id === w.id)!;
    for (const n of [1, 2, 3, 2, 1]) { setColumns(p, f.id, one.id, n); expect(embedded(one, f).every((c) => c.walls === 1)).toBe(true); }
    expect(setColumns(p, f.id, one.id, 0)).toBe(0);
  });
  it('não tira a coluna que segura uma viga', () => {
    const p = tower(1, 900, 400, 15), f = p.floors[0];
    put(p, 1);
    const c = f.items[0];
    f.items.push({ ...newItem('vigaConcreto', c.x, 200, 90), w: 400, h: 40, elev: f.height - 40 });
    expect(put(p, 0)).toBe(1);
    expect(f.items).toContainEqual(c);
    expect(put(p, 3)).toBe(3);
  });
  it('cada coluna alivia a parede', () => {
    const p = tower(1, 900, 400, 12), f = p.floors[0], w = f.walls[0], use = [wallUse(w, f, 900).use];
    for (const n of [1, 2, 4]) { put(p, n); use.push(wallUse(w, f, 900).use); }
    for (let k = 1; k < use.length; k++) expect(use[k]).toBeLessThan(use[k - 1]);
    expect(wallUse(w, f, 900).shares.length).toBe(4);
    f.items.forEach((i) => { i.bearing = false; });
    expect(wallUse(w, f, 900).use).toBeCloseTo(use[0]);
  });
  it('a sugestão de colunas resolve sem engrossar', async () => {
    const p = tower(4, 700, 400, 14), f = p.floors[0], w = f.walls[0];
    f.openings.push({ ...newOpening('janela', w.id, 0.5), width: 420, height: 100, sill: 100 });
    const k = (await sizeParts(p, STRUCT)).parts.find((q) => q.id === w.id)!;
    expect(k.use).toBeGreaterThan(1);
    expect(k.columns).toBeGreaterThan(0);
    expect(partText(k)).toContain('coluna');
    setColumns(p, f.id, w.id, k.columns!);
    const again = await sizeParts(p, STRUCT), m = again.parts.find((q) => q.id === w.id)!;
    expect(m.need).toBeUndefined(); expect(m.fail).toBeUndefined(); expect(m.has).toBe(k.columns);
    const r = await simulate(p, STRUCT);
    expect(r.issues.some((i) => i.key === `carga:${w.id}`)).toBe(false);
    for (const h of r.levels[0].holds.filter((q) => q.type === 'pillar')) { expect(h.share).toBeGreaterThan(0); expect(h.use).toBeLessThanOrEqual(1); }
  });
  it('acompanha a parede arrastada e sobrevive a uma divisão', () => {
    const p = tower(1, 900, 400, 15), f = p.floors[0], w = f.walls[0];
    put(p, 2);
    const g = editCopy(f, (k) => { dragSide(k, { x: 0, y: 0 }, { x: 900, y: 0 }, 50); }), y = g.walls.find((k) => k.id === w.id)!.a.y;
    expect(Math.abs(y)).toBe(50);
    expect(g.items.map((i) => Math.round(i.y))).toEqual([y, y]);
    addWall(f, { x: 450, y: 0 }, { x: 450, y: 400 }, 15); splitWall(f, w.id);
    expect(f.walls.filter((k) => Math.abs(k.a.y) < 1 && Math.abs(k.b.y) < 1).map((k) => [Math.round(wallLen(k)), embedded(k, f).length])).toEqual([[450, 1], [450, 1]]);
  });
  it('arrastar perto da parede encaixa a coluna na linha dela', () => {
    const f = tower(1, 900, 400, 15).floors[0], i = newItem('coluna', 0, 0);
    expect(snapToWallLine(i, { x: 200, y: 9 }, f)).toMatchObject({ x: 200, y: 0 });
    expect(snapToWallLine(i, { x: 200, y: 60 }, f)).toBeNull();
    expect(snapToWallLine(newItem('sofa', 0, 0), { x: 200, y: 9 }, f)).toBeNull();
  });
});
