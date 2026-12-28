import { describe, expect, it } from 'vitest';
import type { Floor, Pt } from './types';
import { dragSide, editCopy, moveRoom, removeRoom, resizeRoom, roomSides, roomSize, splitWall } from './edit';
import { addWall, detectFaces, roomFaces, signedArea, syncRooms, wallLen } from './geometry';
import { newFloor, newOpening, sampleHouse } from './templates';

function rect(f: Floor, x0: number, y0: number, x1: number, y1: number) {
  const q = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  q.forEach((p, i) => addWall(f, p, q[(i + 1) % 4], 10));
}
const named = (f: Floor, name: string) => roomFaces(f).find((r) => r.room.name === name)!;
const gross = (f: Floor) => Object.fromEntries(roomFaces(f).map(({ room, face }) => [room.name, Math.round(signedArea(face.poly)) / 1e4]));
const side = (f: Floor, name: string, at: Pt) => roomSides(named(f, name).face).find((s) => Math.hypot((s.a.x + s.b.x) / 2 - at.x, (s.a.y + s.b.y) / 2 - at.y) < 1)!;
const drag = (f: Floor, name: string, at: Pt, off: number) => { const s = side(f, name, at); return editCopy(f, (k) => { dragSide(k, s.a, s.b, off); }); };
/** Dois cômodos lado a lado, com a mesma altura. */
function pair() {
  const f = newFloor('t');
  rect(f, 0, 0, 400, 300); rect(f, 400, 0, 700, 300);
  syncRooms(f);
  f.rooms.forEach((r) => { r.name = r.x < 400 ? 'A' : 'B'; });
  return f;
}
const house = () => sampleHouse('x').floors[0];
const sane = (f: Floor) => {
  for (const o of f.openings) expect(f.walls.some((w) => w.id === o.wallId)).toBe(true);
  for (const w of f.walls) expect(Math.min(Math.abs(w.a.x - w.b.x), Math.abs(w.a.y - w.b.y))).toBeLessThan(0.01);
};

describe('arrastar um lado', () => {
  it('aumenta só o cômodo escolhido, sem entortar o vizinho', () => {
    const f = drag(pair(), 'A', { x: 200, y: 0 }, -100);
    expect(gross(f)).toEqual({ A: 16, B: 9 });
    sane(f);
  });
  it('diminui só o cômodo escolhido e o vizinho continua fechado', () => {
    const f = drag(pair(), 'A', { x: 200, y: 0 }, 100);
    expect(gross(f)).toEqual({ A: 8, B: 9 });
    sane(f);
  });
  it('a divisória passa o espaço de um para o outro e mantém os nomes', () => {
    const s = pair();
    expect(gross(drag(s, 'A', { x: 400, y: 150 }, 250))).toEqual({ A: 4.5, B: 16.5 });
    expect(gross(drag(s, 'A', { x: 400, y: 150 }, -200))).toEqual({ A: 18, B: 3 });
  });
  it('não deixa a parede atravessar a do outro lado', () => {
    expect(gross(drag(pair(), 'A', { x: 0, y: 150 }, -900)).A).toBe(39);
    expect(gross(drag(pair(), 'A', { x: 400, y: 150 }, 900))).toEqual({ A: 0.6, B: 20.4 });
  });
  it('separa o trecho certo de uma parede comprida', () => {
    const f = drag(house(), 'Banheiro', { x: 460, y: 320 }, -60);
    expect(gross(f)).toEqual({ 'Quarto do casal': 11.52, Banheiro: 7.6, Quarto: 14.08, Sala: 23.5, Cozinha: 13.3 });
    expect(f.openings).toHaveLength(house().openings.length);
    sane(f);
  });
  it('une a parede que chega em cima de outra', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 400, 300); rect(f, 500, 0, 700, 300);
    syncRooms(f);
    f.rooms.forEach((r) => { r.name = r.x < 400 ? 'A' : 'B'; });
    const g = drag(f, 'A', { x: 400, y: 150 }, -100);
    expect(g.walls).toHaveLength(7);
    expect(gross(g)).toEqual({ A: 15, B: 6 });
  });
  it('acompanha a parede inclinada', () => {
    const f = newFloor('t');
    const q = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 300, y: 300 }, { x: 0, y: 300 }];
    q.forEach((p, i) => addWall(f, p, q[(i + 1) % 4], 10));
    dragSide(f, q[2], q[3], 150);
    expect(f.walls[1].b.x).toBeCloseTo(350); expect(f.walls[1].b.y).toBeCloseTo(150);
  });
  it('muda a largura pelo lado livre', () => {
    const f = pair();
    resizeRoom(f, named(f, 'A').room.id, 'x', 500);
    syncRooms(f);
    expect(gross(f)).toEqual({ A: 15, B: 9 });
    expect(roomSize(named(f, 'A').face)).toEqual({ x: 500, y: 300 });
  });
});

describe('mover cômodo', () => {
  it('solta do vizinho, que fica com a divisória', () => {
    const f = pair(), id = named(f, 'A').room.id;
    f.openings.push(newOpening('porta', f.walls.find((w) => w.a.x === 400 && w.b.x === 400)!.id, 0.5));
    f.openings.push(newOpening('janela', f.walls.find((w) => w.a.x === 0 && w.b.x === 0)!.id, 0.5));
    const g = editCopy(f, (k) => { expect(moveRoom(k, id, { x: -100, y: 50 })).toBe(true); });
    expect(gross(g)).toEqual({ A: 12, B: 9 });
    expect(g.walls).toHaveLength(8);
    expect(g.openings).toHaveLength(3);
    sane(g);
  });
  it('volta a dividir a parede quando encosta', () => {
    const f = pair(), id = named(f, 'A').room.id;
    f.openings.push(newOpening('porta', f.walls.find((w) => w.a.x === 400 && w.b.x === 400)!.id, 0.5));
    const away = editCopy(f, (k) => { moveRoom(k, id, { x: -100, y: 0 }); });
    const back = editCopy(away, (k) => { moveRoom(k, id, { x: 100, y: 0 }); });
    expect(back.walls).toHaveLength(7);
    expect(back.openings).toHaveLength(1);
    expect(gross(back)).toEqual({ A: 12, B: 9 });
  });
  it('leva os móveis e avisa quando não cabe', () => {
    const f = house(), id = named(f, 'Quarto').room.id;
    const bed = f.items.find((i) => i.type === 'camaSolteiro')!;
    const g = editCopy(f, (k) => { expect(moveRoom(k, id, { x: 200, y: -50 })).toBe(true); });
    expect(g.items.find((i) => i.id === bed.id)).toMatchObject({ x: bed.x + 200, y: bed.y - 50 });
    expect(gross(g).Quarto).toBe(14.08);
    editCopy(f, (k) => { expect(moveRoom(k, id, { x: 0, y: 150 })).toBe(false); });
  });
  it('um cômodo solto dentro de outro não troca de nome com ele', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 1000, 1000); rect(f, 1200, 0, 1400, 200);
    syncRooms(f);
    f.rooms.forEach((r) => { r.name = r.x < 1000 ? 'Salão' : 'Closet'; });
    const g = editCopy(f, (k) => { moveRoom(k, named(k, 'Closet').room.id, { x: -800, y: 400 }); });
    expect(gross(g)).toEqual({ Salão: 100, Closet: 4 });
  });
});

describe('excluir', () => {
  it('o vizinho continua fechado', () => {
    const f = pair();
    removeRoom(f, named(f, 'A').room.id, false);
    syncRooms(f);
    expect(gross(f)).toEqual({ B: 9 });
    expect(f.walls).toHaveLength(4);
  });
  it('tira só o trecho do cômodo nas paredes compridas', () => {
    for (const name of ['Banheiro', 'Quarto', 'Sala', 'Cozinha', 'Quarto do casal']) {
      const f = house(), before = gross(f);
      removeRoom(f, named(f, name).room.id, true);
      syncRooms(f);
      delete before[name];
      expect(gross(f)).toEqual(before);
      sane(f);
    }
  });
  it('cercado por todos os lados, passa o espaço ao vizinho', () => {
    const f = newFloor('t');
    rect(f, 0, 0, 900, 900); rect(f, 300, 300, 600, 600);
    addWall(f, { x: 0, y: 300 }, { x: 300, y: 300 }, 10); addWall(f, { x: 600, y: 600 }, { x: 900, y: 600 }, 10);
    syncRooms(f);
    expect(f.rooms).toHaveLength(3);
    const mid = roomFaces(f).find(({ face }) => signedArea(face.poly) === 9e4)!.room.id;
    removeRoom(f, mid, false);
    syncRooms(f);
    expect(f.rooms.some((r) => r.id === mid)).toBe(false);
    expect(detectFaces(f.walls)).toHaveLength(2);
  });
  it('divide a parede nos encontros e mantém as portas', () => {
    const f = house(), w = f.walls[4];
    splitWall(f, w.id);
    expect(f.walls).toHaveLength(11);
    expect(wallLen(w)).toBe(360);
    expect(f.openings).toHaveLength(house().openings.length);
    expect(gross(f)).toEqual(gross(house()));
    sane(f);
  });
});
