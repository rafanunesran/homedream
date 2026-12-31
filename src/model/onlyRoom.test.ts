import { describe, expect, it } from 'vitest';
import { addWall, lerp, roomFaces, syncRooms, wallLen } from './geometry';
import { backs, inRoom, liftOf, onlyRoom } from './onlyRoom';
import { newFloor, newItem, newOpening, sampleHouse } from './templates';

/** Dois cômodos lado a lado: a parede de cima (0 a 700) e a de baixo são uma peça só; x = 400 divide. */
function pair() {
  const f = newFloor('t');
  const q = [{ x: 0, y: 0 }, { x: 700, y: 0 }, { x: 700, y: 300 }, { x: 0, y: 300 }];
  q.forEach((p, i) => addWall(f, p, q[(i + 1) % 4], 10));
  addWall(f, { x: 400, y: 0 }, { x: 400, y: 300 }, 10);
  syncRooms(f);
  f.rooms.forEach((r) => { r.name = r.x < 400 ? 'A' : 'B'; });
  return f;
}
const id = (f: ReturnType<typeof pair>, n: string) => f.rooms.find((r) => r.name === n)!.id;

describe('cômodo isolado', () => {
  it('corta as paredes compridas e deixa só o que cerca o cômodo', () => {
    const f = pair(), before = JSON.stringify(f), a = onlyRoom(f, id(f, 'A'));
    expect(a.walls).toHaveLength(4);
    expect(a.walls.map((w) => Math.round(wallLen(w))).sort()).toEqual([300, 300, 400, 400]);
    expect(roomFaces(a).map((r) => r.room.name)).toEqual(['A']);
    expect(roomFaces(a)[0].face.area).toBeCloseTo(roomFaces(f).find((r) => r.room.name === 'A')!.face.area, 3);
    expect(JSON.stringify(f)).toBe(before);
  });
  it('mantém portas e janelas no mesmo ponto', () => {
    const f = pair(), top = f.walls[0];
    f.openings.push(newOpening('janela', top.id, 0.25), newOpening('janela', top.id, 0.8));
    const a = onlyRoom(f, id(f, 'A')), o = a.openings[0], w = a.walls.find((k) => k.id === o.wallId)!;
    expect(a.openings).toHaveLength(1);
    expect(lerp(w.a, w.b, o.t).x).toBeCloseTo(175);
    const b = onlyRoom(f, id(f, 'B')), o2 = b.openings[0], w2 = b.walls.find((k) => k.id === o2.wallId)!;
    expect(lerp(w2.a, w2.b, o2.t).x).toBeCloseTo(560);
  });
  it('mostra só os móveis de dentro, mais o que está escolhido', () => {
    const f = pair();
    f.items = [{ ...newItem('sofa3', 200, 150), id: 'a' }, { ...newItem('sofa3', 550, 150), id: 'b' }];
    expect(onlyRoom(f, id(f, 'A')).items.map((i) => i.id)).toEqual(['a']);
    expect(onlyRoom(f, id(f, 'A'), ['b']).items.map((i) => i.id)).toEqual(['a', 'b']);
    expect(inRoom(f, id(f, 'A'), { x: 550, y: 150 })).toBe(false);
  });
  it('não refaz as paredes quando só um móvel muda', () => {
    const f = pair(), g = { ...f, items: [newItem('sofa3', 200, 150)] };
    expect(onlyRoom(g, id(f, 'A')).walls).toBe(onlyRoom(f, id(f, 'A')).walls);
  });
  it('guarda a parede solta que fica dentro do cômodo', () => {
    const f = pair();
    addWall(f, { x: 200, y: 0 }, { x: 200, y: 120 }, 10); syncRooms(f);
    expect(onlyRoom(f, id(f, 'A')).walls).toHaveLength(5);
    expect(onlyRoom(f, id(f, 'B')).walls).toHaveLength(4);
  });
  it('acha a parede em que o móvel alto está encostado, pelo lado maior', () => {
    const f = pair();
    f.items = [{ ...newItem('sofa3', 0, 0), id: 'armario', x: 100, y: 36, w: 180, d: 60, h: 230, rot: 0 }, { ...newItem('sofa3', 200, 270), id: 'baixo', h: 80 }];
    const m = backs(f);
    expect(m.get('armario')).toBe(f.walls[0].id);
    expect(m.has('baixo')).toBe(false);
  });
  it('funciona em todos os cômodos da casa de exemplo', () => {
    const p = sampleHouse('Casa'), f = p.floors[0];
    for (const { room, face } of roomFaces(f)) {
      const only = roomFaces(onlyRoom(f, room.id));
      expect(only).toHaveLength(1);
      expect(only[0].face.area).toBeCloseTo(face.area, 2);
    }
    expect(liftOf(p, f.id)).toBe(p.base ?? 0);
  });
});
