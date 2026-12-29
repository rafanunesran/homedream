import { beforeEach, describe, expect, it } from 'vitest';
import type { Floor, Pt } from './types';
import { chosenWalls } from './edit';
import { addWall, wallLen } from './geometry';
import { blankProject, sampleHouse } from './templates';
import { currentFloor, editWalls, followWall, openProject, pickRun, removeSelected, select, undo, useEditor } from '../store';

const floor = () => currentFloor(useEditor.getState());
const now = () => { const s = useEditor.getState().selection!; return chosenWalls(floor(), s.id, s.pick)!; };
/** Toca na parede que passa pelo ponto. */
const touch = (at: Pt) => {
  const w = floor().walls.find((k) => { const x0 = Math.min(k.a.x, k.b.x), x1 = Math.max(k.a.x, k.b.x), y0 = Math.min(k.a.y, k.b.y), y1 = Math.max(k.a.y, k.b.y); return at.x >= x0 && at.x <= x1 && at.y >= y0 && at.y <= y1; })!;
  select({ type: 'wall', id: w.id, pick: { key: 'k', at } });
};
const line = (y: number, f: Floor = floor()) => f.walls.filter((w) => w.a.y === y && w.b.y === y).sort((p, q) => Math.min(p.a.x, p.b.x) - Math.min(q.a.x, q.b.x));
const ends = () => { const { a, b } = now(); return [Math.min(a.x, b.x), Math.max(a.x, b.x)]; };

beforeEach(() => openProject(sampleHouse('x')));

describe('parede inteira ou trecho', () => {
  it('alterna entre a reta e o trecho entre as paredes que cruzam', () => {
    touch({ x: 450, y: 320 });
    expect(now()).toMatchObject({ now: 'reta', exact: true, plain: false });
    expect(pickRun()).toBe(true);
    expect(now()).toMatchObject({ now: 'trecho', partial: true, exact: false });
    expect(ends()).toEqual([360, 560]);
    pickRun();
    expect(ends()).toEqual([0, 1000]);
  });
  it('a espessura do trecho não muda o resto da parede', () => {
    touch({ x: 450, y: 320 }); pickRun();
    editWalls({ thickness: 25, bearing: true });
    expect(line(320).map((w) => [wallLen(w), w.thickness, !!w.bearing])).toEqual([[360, 15, false], [200, 25, true], [440, 15, false]]);
    expect(ends()).toEqual([360, 560]);
    // De volta à reta inteira, a mudança vale para os três pedaços.
    pickRun();
    expect(now()).toMatchObject({ now: 'reta', exact: false, partial: false });
    editWalls({ thickness: 20 });
    expect(line(320).map((w) => w.thickness)).toEqual([20, 20, 20]);
    expect(floor().openings).toHaveLength(sampleHouse('x').floors[0].openings.length);
    undo(); undo();
    expect(line(320)).toHaveLength(1);
  });
  it('exclui só o trecho, ou a reta inteira', () => {
    touch({ x: 450, y: 320 }); pickRun(); removeSelected();
    expect(line(320).map(wallLen)).toEqual([360, 440]);
    undo();
    touch({ x: 450, y: 320 }); pickRun('reta'); removeSelected();
    expect(line(320)).toHaveLength(0);
  });
  it('conta paredes que se cruzam no meio e as desenhadas em pedaços', () => {
    openProject(blankProject('x'));
    useEditor.setState((s) => { const p = structuredClone(s.project!), f = p.floors[0]; addWall(f, { x: 0, y: 0 }, { x: 300, y: 0 }, 10); addWall(f, { x: 600, y: 0 }, { x: 300, y: 0 }, 10); addWall(f, { x: 900, y: 0 }, { x: 1200, y: 0 }, 10); addWall(f, { x: 450, y: -100 }, { x: 450, y: 100 }, 10); return { project: p }; });
    touch({ x: 100, y: 0 });
    expect(now()).toMatchObject({ now: null, plain: false });
    pickRun('reta'); expect(ends()).toEqual([0, 600]);
    pickRun('trecho'); expect(ends()).toEqual([0, 450]);
    // A segunda parede foi desenhada ao contrário: a cor continua do mesmo lado.
    editWalls({ colorA: '#111111' });
    expect(line(0).slice(0, 3).map((w) => [w.colorA, w.colorB])).toEqual([['#111111', undefined], [undefined, '#111111'], [undefined, undefined]]);
  });
  it('sem cruzamento não há o que alternar', () => {
    openProject(blankProject('x'));
    useEditor.setState((s) => { const p = structuredClone(s.project!); addWall(p.floors[0], { x: 0, y: 0 }, { x: 300, y: 0 }, 10); return { project: p }; });
    touch({ x: 100, y: 0 });
    expect(pickRun()).toBe(false);
    followWall();
    expect(now().exact).toBe(true);
  });
});
