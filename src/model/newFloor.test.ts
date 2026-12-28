import { describe, expect, it } from 'vitest';
import type { Floor } from './types';
import { addWall, detectFaces, roomFaces, signedArea, syncRooms, wallLen } from './geometry';
import { floorAbove, nextFloorName, type FloorPlan } from './newFloor';
import { newFloor, sampleHouse } from './templates';

const base = sampleHouse('x').floors[0];
const ids = (...names: string[]) => base.rooms.filter((r) => !names.length || names.includes(r.name)).map((r) => r.id);
const make = (p: Partial<FloorPlan>, from: Floor = base) => floorAbove(from, { name: 'n', roomIds: ids(), partitions: false, ...p });
const gross = (f: Floor) => detectFaces(f.walls).reduce((s, k) => s + signedArea(k.poly), 0) / 1e4;
const sane = (f: Floor) => {
  expect(f.items).toEqual([]);
  for (const o of f.openings) {
    const w = f.walls.find((k) => k.id === o.wallId)!;
    expect(w).toBeTruthy();
    expect(o.width).toBeLessThanOrEqual(wallLen(w));
  }
  const old = new Set([...base.walls, ...base.openings, ...base.rooms].map((k) => k.id));
  for (const k of [...f.walls, ...f.openings, ...f.rooms]) expect(old.has(k.id)).toBe(false);
};

describe('andar novo', () => {
  it('contorno inteiro: um cômodo só, quatro paredes, sem móveis nem portas', () => {
    const f = make({})!;
    expect(f.walls).toHaveLength(4);
    expect(f.rooms).toHaveLength(1);
    expect(gross(f)).toBeCloseTo(70);
    expect(f.openings).toEqual([]);
    sane(f);
  });
  it('com divisórias: mesmos cômodos, portas de dentro e janelas, sem as portas da rua', () => {
    const f = make({ partitions: true })!;
    expect(f.rooms.map((r) => r.name).sort()).toEqual(base.rooms.map((r) => r.name).sort());
    expect(f.rooms.find((r) => r.name === 'Banheiro')!.floor).toBe('ladrilho');
    expect(f.openings).toHaveLength(base.openings.length - 2);
    expect(gross(f)).toBeCloseTo(70);
    sane(f);
  });
  it('só alguns cômodos: contorno da soma deles', () => {
    const f = make({ roomIds: ids('Quarto do casal', 'Banheiro') })!;
    expect(f.walls).toHaveLength(4);
    expect(gross(f)).toBeCloseTo(5.6 * 3.2);
    sane(f);
  });
  it('cômodos em L formam um contorno em L e perdem a porta que daria no vazio', () => {
    const f = make({ roomIds: ids('Quarto do casal', 'Sala'), partitions: true })!;
    expect(roomFaces(f)).toHaveLength(2);
    expect(gross(f)).toBeCloseTo(3.6 * 3.2 + 6.5 * 3.8);
    expect(f.openings.filter((o) => o.kind === 'vao')).toHaveLength(0);
    expect(f.openings.filter((o) => o.kind === 'porta')).toHaveLength(1);
    sane(f);
  });
  it('cômodos separados viram dois blocos', () => {
    expect(make({ roomIds: ids('Quarto do casal', 'Quarto') })!.rooms).toHaveLength(2);
  });
  it.each([['frente', 55], ['fundos', 55], ['esquerda', 59.5], ['direita', 59.5]] as const)('recuo na %s', (side, area) => {
    for (const partitions of [false, true]) {
      const f = make({ partitions, setback: { side, depth: 150 } })!;
      expect(gross(f)).toBeCloseTo(area);
      expect(f.rooms).toHaveLength(partitions ? 5 : 1);
      sane(f);
    }
  });
  it('recuo maior que a casa não é oferecido', () => {
    expect(make({ setback: { side: 'frente', depth: 690 } })).toBeNull();
    expect(make({ partitions: true, setback: { side: 'frente', depth: 370 } })).toBeNull();
  });
  it('em branco não traz paredes', () => {
    expect(make({ roomIds: [] })!.walls).toEqual([]);
  });
  it('mantém a meia parede de dentro e o vazio do pátio', () => {
    const f = newFloor('t');
    const rect = (a: number, b: number, c: number, d: number) => { addWall(f, { x: a, y: b }, { x: c, y: b }, 15); addWall(f, { x: c, y: b }, { x: c, y: d }, 15); addWall(f, { x: c, y: d }, { x: a, y: d }, 15); addWall(f, { x: a, y: d }, { x: a, y: b }, 15); };
    rect(0, 0, 900, 900); rect(300, 300, 600, 600);
    addWall(f, { x: 0, y: 100 }, { x: 150, y: 100 }, 10);
    syncRooms(f);
    const all = f.rooms.map((r) => r.id);
    expect(make({ roomIds: all }, f)!.walls).toHaveLength(4);
    expect(make({ roomIds: all, partitions: true }, f)!.walls).toHaveLength(9);
    const ring = roomFaces(f).find((r) => r.face.holes.length)!.room.id;
    expect(make({ roomIds: [ring] }, f)!.walls).toHaveLength(8);
  });
  it('não repete nome de andar', () => {
    expect(nextFloorName([newFloor('Térreo'), newFloor('2º andar')])).toBe('3º andar');
    expect(nextFloorName([newFloor('Térreo')])).toBe('1º andar');
  });
});
