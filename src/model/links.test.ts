import { describe, expect, it } from 'vitest';
import { dragSide, editCopy, moveRoom, takeChosen } from './edit';
import { addWall, movePoints, resizeWall, syncRooms, wallLen } from './geometry';
import { linkAligned, linkedFloors, linkWalls, syncLinks, unlink, type LinkMode } from './links';
import { blankProject, newFloor, newOpening } from './templates';
import type { Floor, Project, Wall } from './types';

const rect = (f: Floor, x: number, y: number, w: number, h: number, t = 15) => { const c = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]; c.forEach((a, i) => addWall(f, a, c[(i + 1) % 4], t)); syncRooms(f); };
/** Dois andares com os retângulos dados. */
const house = (a: [number, number, number, number], b: [number, number, number, number], ...more: [number, number, number, number][]) => { const p = blankProject('x'); rect(p.floors[0], ...a); for (const [k, r] of [b, ...more].entries()) { const f = newFloor(`${k + 1}º andar`); rect(f, ...r); p.floors.push(f); } return p; };
const edit = (p: Project, n: number, fn: (f: Floor) => void, mode?: LinkMode) => syncLinks(p, { ...p, floors: p.floors.map((f, k) => (k === n ? editCopy(f, fn) : f)) }, p.floors[n].id, mode);
const ok = (r: ReturnType<typeof syncLinks>) => { if (!('project' in r)) throw new Error(`sem espaço em ${r.stuck}`); return r.project; };
const box = (f: Floor) => { const x = f.walls.flatMap((w) => [w.a.x, w.b.x]), y = f.walls.flatMap((w) => [w.a.y, w.b.y]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)].map(Math.round); };
const right = (f: Floor) => f.walls.filter((w) => w.a.x === w.b.x).sort((a, b) => b.a.x - a.a.x)[0];
const link = (p: Project, n: number, w: Wall, to: 'baixo' | 'cima') => { const r = linkWalls(p, p.floors[n].id, (f) => takeChosen(f, w.id), w, to); if ('why' in r) throw new Error(r.why); return r; };

describe('paredes ligadas entre andares', () => {
  it('a de cima vai para cima da de baixo ao ligar', () => {
    const p = house([0, 0, 500, 400], [0, 0, 460, 400]), r = link(p, 1, right(p.floors[1]), 'baixo');
    expect(r.moved).toBeCloseTo(40);
    expect(box(r.project.floors[1])).toEqual([0, 0, 500, 400]);
    expect(box(p.floors[1])).toEqual([0, 0, 460, 400]);
    // Pedido feito na de baixo: continua sendo a de cima que anda.
    const q = link(p, 0, right(p.floors[0]), 'cima').project;
    expect([box(q.floors[0]), box(q.floors[1])]).toEqual([[0, 0, 500, 400], [0, 0, 500, 400]]);
    expect(linkedFloors(q, q.floors[0].id, [right(q.floors[0])])).toHaveLength(1);
  });
  it('mover uma move a outra, nos dois sentidos', () => {
    const p = house([0, 0, 500, 400], [0, 0, 500, 400]), q = link(p, 1, right(p.floors[1]), 'baixo').project;
    for (const n of [0, 1]) {
      const w = right(q.floors[n]), dir = w.b.y > w.a.y ? -1 : 1, r = ok(edit(q, n, (f) => { dragSide(f, w.a, w.b, 60 * dir); }));
      expect([box(r.floors[0]), box(r.floors[1])]).toEqual([[0, 0, 560, 400], [0, 0, 560, 400]]);
      expect(r.floors.every((f) => f.rooms.length === 1)).toBe(true);
    }
  });
  it('parede sem ligação não mexe no outro andar', () => {
    const p = house([0, 0, 500, 400], [0, 0, 500, 400]), w = right(p.floors[0]);
    expect(box(ok(edit(p, 0, (f) => { dragSide(f, w.a, w.b, 60); })).floors[1])).toEqual([0, 0, 500, 400]);
  });
  it('três andares andam juntos', () => {
    const p = house([0, 0, 500, 400], [0, 0, 500, 400], [0, 0, 500, 400]);
    expect(linkAligned(p)).toBe(8);
    const w = right(p.floors[1]), r = ok(edit(p, 1, (f) => { dragSide(f, w.a, w.b, w.b.y > w.a.y ? -50 : 50); }));
    expect(r.floors.map((f) => box(f)[2])).toEqual([550, 550, 550]);
  });
  it('sem espaço no outro andar, a edição toda não vale', () => {
    const p = house([0, 0, 500, 400], [300, 0, 200, 400]), q = link(p, 1, right(p.floors[1]), 'baixo').project, w = right(q.floors[0]);
    expect(edit(q, 0, (f) => { dragSide(f, w.a, w.b, w.b.y > w.a.y ? 250 : -250); })).toEqual({ stuck: '1º andar' });
  });
  it('mover o cômodo inteiro leva o de cima', () => {
    const p = house([0, 0, 300, 300], [0, 0, 300, 300]);
    linkAligned(p);
    const r = ok(edit(p, 0, (f) => { moveRoom(f, f.rooms[0].id, { x: 500, y: -400 }); }));
    expect([box(r.floors[0]), box(r.floors[1])]).toEqual([[500, -400, 800, -100], [500, -400, 800, -100]]);
  });
  it('quina e comprimento valem nos dois', () => {
    const p = house([0, 0, 500, 400], [0, 0, 500, 400]);
    linkAligned(p);
    const c = ok(edit(p, 0, (f) => movePoints(f, [{ from: { x: 500, y: 400 }, to: { x: 560, y: 450 } }]), 'quina'));
    expect(c.floors[1].walls.some((w) => [w.a, w.b].some((q) => q.x === 560 && q.y === 450))).toBe(true);
    const w = p.floors[1].walls[0], r = ok(edit(p, 1, (f) => resizeWall(f, w.id, 580), 'tamanho'));
    expect(r.floors.map((f) => box(f)[2])).toEqual([580, 580]);
    expect(r.floors.map((f) => Math.round(wallLen(f.walls[0])))).toEqual([580, 580]);
  });
  it('espessura e material também passam; cor e portas ficam', () => {
    const p = house([0, 0, 500, 400], [0, 0, 500, 400]);
    linkAligned(p);
    const id = p.floors[0].walls[0].id; p.floors[1].openings.push(newOpening('janela', p.floors[1].walls[0].id, 0.5));
    const r = ok(edit(p, 0, (f) => { Object.assign(f.walls.find((w) => w.id === id)!, { thickness: 20, made: 'concreto', fbk: 6, colorA: '#ff0000' }); }));
    expect(r.floors[1].walls[0]).toMatchObject({ thickness: 20, made: 'concreto', fbk: 6 });
    expect(r.floors[1].walls[0].colorA).toBeUndefined();
    expect(r.floors[1].walls[1].thickness).toBe(15);
    expect(r.floors[1].openings).toHaveLength(1);
  });
  it('arrastar só um trecho leva só esse trecho', () => {
    const p = house([0, 0, 600, 400], [0, 0, 600, 400]);
    for (const f of p.floors) { addWall(f, { x: 300, y: 0 }, { x: 300, y: 400 }, 15); syncRooms(f); }
    linkAligned(p);
    const r = ok(edit(p, 0, (f) => { dragSide(f, { x: 0, y: 0 }, { x: 300, y: 0 }, -80); }));
    for (const f of r.floors) { const at = (y: number) => f.walls.filter((w) => Math.round(w.a.y) === y && Math.round(w.b.y) === y); expect(at(-80).map((w) => Math.round(wallLen(w)))).toEqual([300]); expect(at(0).map((w) => Math.round(wallLen(w)))).toEqual([300]); }
    const code = (f: Floor, y: number) => f.walls.find((w) => Math.round(w.a.y) === y && Math.round(w.b.y) === y)!.link;
    expect(code(r.floors[0], -80)).toBe(code(r.floors[1], -80));
    expect(code(r.floors[0], -80)).not.toBe(code(r.floors[0], 0));
  });
  it('soltar desfaz a ligação', () => {
    const p = house([0, 0, 500, 400], [0, 0, 500, 400]); linkAligned(p);
    const w = right(p.floors[0]); unlink(p, [w.link!]);
    expect(linkedFloors(p, p.floors[0].id, [w])).toEqual([]);
    expect(box(ok(edit(p, 0, (f) => { dragSide(f, w.a, w.b, w.b.y > w.a.y ? -50 : 50); })).floors[1])[2]).toBe(500);
  });
});
