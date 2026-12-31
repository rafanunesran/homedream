import { describe, expect, it } from 'vitest';
import type { Floor } from './types';
import { addWall, detectFaces, movePoints, resizeWall, roomFaces, snapPoint, syncRooms, wallLen, wallShape } from './geometry';
import { newItem } from './templates';
import { hug } from './hug';
import { newFloor, newOpening, sampleHouse } from './templates';

function rect(f: Floor, x0: number, y0: number, x1: number, y1: number) {
  addWall(f, { x: x0, y: y0 }, { x: x1, y: y0 }, 10);
  addWall(f, { x: x1, y: y0 }, { x: x1, y: y1 }, 10);
  addWall(f, { x: x1, y: y1 }, { x: x0, y: y1 }, 10);
  addWall(f, { x: x0, y: y1 }, { x: x0, y: y0 }, 10);
}

describe('cômodos', () => {
  it('desconta a espessura das paredes na área', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 400, 300);
    const faces = detectFaces(f.walls);
    expect(faces).toHaveLength(1);
    expect(faces[0].area).toBeCloseTo(390 * 290);
  });
  it('divide em dois quando uma parede encosta no meio de outra', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 400, 300);
    addWall(f, { x: 200, y: 0 }, { x: 200, y: 300 }, 10);
    expect(detectFaces(f.walls).map((a) => Math.round(a.area))).toEqual([190 * 290, 190 * 290]);
  });
  it('não duplica a parede entre cômodos vizinhos', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 400, 300);
    rect(f, 400, 0, 700, 200);
    expect(f.walls).toHaveLength(7);
    expect(detectFaces(f.walls)).toHaveLength(2);
  });
  it('ignora parede solta e desconta a ilha', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 1000, 1000);
    addWall(f, { x: 0, y: 500 }, { x: 100, y: 500 }, 10);
    rect(f, 400, 400, 600, 600);
    const big = detectFaces(f.walls).sort((a, b) => b.area - a.area)[0];
    expect(big.holes).toHaveLength(1);
    expect(big.area).toBeCloseTo(990 * 990 - 200 * 200);
  });
  it('conta separado dois cômodos que se cruzam', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 400, 400);
    rect(f, 200, 200, 600, 600);
    expect(detectFaces(f.walls)).toHaveLength(3);
  });
  it('mantém nome e piso ao mover paredes', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 400, 300);
    syncRooms(f);
    f.rooms[0].name = 'Sala';
    movePoints(f, [{ from: { x: 400, y: 0 }, to: { x: 500, y: 0 } }, { from: { x: 400, y: 300 }, to: { x: 500, y: 300 } }]);
    syncRooms(f);
    expect(f.rooms.map((r) => r.name)).toEqual(['Sala']);
    expect(roomFaces(f)[0].face.area).toBeCloseTo(490 * 290);
  });
});

describe('edição', () => {
  it('muda o comprimento mantendo o cômodo no esquadro', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 400, 300);
    resizeWall(f, f.walls[0].id, 550);
    expect(f.walls.map(wallLen)).toEqual([550, 300, 550, 300]);
  });
  it('leva junto a parede apoiada no meio', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 400, 300);
    const [id] = addWall(f, { x: 200, y: 0 }, { x: 200, y: 300 }, 10);
    movePoints(f, [{ from: { x: 0, y: 0 }, to: { x: 0, y: -50 } }, { from: { x: 400, y: 0 }, to: { x: 400, y: -50 } }]);
    expect(f.walls.find((w) => w.id === id)!.a).toEqual({ x: 200, y: -50 });
  });
  it('esticar a parede não entorta a divisória nem arrasta a porta', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 400, 300);
    const [id] = addWall(f, { x: 200, y: 0 }, { x: 200, y: 300 }, 10);
    f.openings.push(newOpening('porta', f.walls[0].id, 0.25));
    resizeWall(f, f.walls[0].id, 800);
    const w = f.walls.find((k) => k.id === id)!;
    expect([w.a.x, w.b.x]).toEqual([200, 200]);
    expect(f.openings[0].t).toBeCloseTo(0.125);
  });
  it('faz a quina em esquadria', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 400, 300);
    const s = wallShape(f.walls[0], f.walls);
    expect(s.aL.x).toBeCloseTo(5); expect(s.aL.y).toBeCloseTo(5);
    expect(s.aR.x).toBeCloseTo(-5); expect(s.aR.y).toBeCloseTo(-5);
    expect(s.bR.x).toBeCloseTo(405);
  });
  it('encaixa em quinas e no eixo', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 400, 300);
    expect(snapPoint({ x: 397, y: 4 }, f.walls, 14, null).p).toEqual({ x: 400, y: 0 });
    const s = snapPoint({ x: 903, y: 603 }, [], 14, { x: 500, y: 600 });
    expect(s.p.x).toBeCloseTo(905); expect(s.p.y).toBeCloseTo(600);
  });
  it('encosta o fundo do móvel na parede', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 400, 300);
    const at = (p: { x: number; y: number }) => hug({ ...newItem('escrivaninha', 0, 0), d: 60, w: 60 }, p, f.walls);
    expect(at({ x: 200, y: 40 })).toMatchObject({ x: 200, y: 35, rot: 0 });
    expect(at({ x: 360, y: 150 })).toMatchObject({ x: 365, y: 150, rot: 90 });
    expect(at({ x: 200, y: 260 })).toMatchObject({ y: 265, rot: 180 });
  });
});

it('a casa de exemplo tem cinco cômodos com nome', () => {
  const f = sampleHouse('x').floors[0];
  expect(roomFaces(f)).toHaveLength(5);
  expect(f.rooms.map((r) => r.name).sort()).toEqual(['Banheiro', 'Cozinha', 'Quarto', 'Quarto do casal', 'Sala']);
});
