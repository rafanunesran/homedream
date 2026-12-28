import { describe, expect, it } from 'vitest';
import { addWall, syncRooms } from './geometry';
import { floorAbove } from './newFloor';
import { simulate, STRUCT } from './structure';
import { blankProject, newFloor, newItem, newOpening, sampleHouse } from './templates';
import type { Floor, Project, StructOpts } from './types';

const rect = (f: Floor, x: number, y: number, w: number, h: number) => {
  const c = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
  c.forEach((a, i) => addWall(f, a, c[(i + 1) % 4], 15));
  syncRooms(f);
};
const house = (w: number, h: number): Project => { const p = blankProject('x'); rect(p.floors[0], 0, 0, w, h); return p; };
const run = (p: Project, o: Partial<StructOpts> = {}) => simulate(p, { ...STRUCT, ...o });
const kinds = async (p: Project, o = {}) => (await run(p, o)).issues.map((i) => `${i.level} ${i.kind}`);

describe('simulação estrutural', () => {
  it('casa térrea comum não tem problema de laje nem de parede', async () => {
    expect((await run(sampleHouse('x'))).issues.filter((i) => i.level !== 'dica')).toEqual([]);
  });
  it('o peso que chega ao chão é o que foi posto', async () => {
    const r = await run(house(400, 400));
    // Laje de 12 cm (3 kN/m²) mais 0,5 de uso em 16 m², e 16 m de parede de 2,7 m a 2,9 kN/m².
    expect(r.tons * 10).toBeCloseTo(16 * 3.5 + 16 * 2.7 * 2.9, 0);
  });
  it('salão grande acusa o vão, e um pilar no meio resolve', async () => {
    const p = house(1000, 800);
    expect(await kinds(p)).toContain('erro laje');
    p.floors[0].items.push(newItem('coluna', 500, 400));
    expect(await kinds(p)).not.toContain('erro laje');
  });
  it('viga com as pontas nas paredes encurta o vão; solta no meio, avisa', async () => {
    const p = house(1000, 500), sag = (await run(p)).levels[0].most;
    p.floors[0].items.push({ ...newItem('vigaMetalica', 500, 250, 90), w: 490, h: 30, elev: 240 });
    expect((await run(p)).levels[0].most).toBeLessThan(sag / 2);
    p.floors[0].items[0].w = 200;
    expect(await kinds(p)).toContain('aviso apoio');
  });
  it('andar de cima que avança mostra o balanço e as paredes no ar', async () => {
    const p = house(600, 500), up = newFloor('1º andar');
    rect(up, 0, 0, 600, 700);
    p.floors.push(up);
    const l = await kinds(p), b = (await run(p)).issues.find((i) => i.kind === 'balanco')!;
    expect([b.sel, b.selFloor]).toEqual([{ type: 'room', id: up.rooms[0].id }, up.id]);
    expect(l).toContain('erro balanco');
    expect(l).toContain('erro paredeSolta');
  });
  it('sobrado com paredes alinhadas não acusa parede solta, e recuar uma fachada acusa', async () => {
    const p = sampleHouse('x'), base = p.floors[0], ids = base.rooms.map((r) => r.id);
    p.floors = [base, floorAbove(base, { name: 'a', roomIds: ids, partitions: true })!];
    expect((await run(p)).issues.filter((i) => i.kind === 'paredeSolta')).toEqual([]);
    p.floors = [base, floorAbove(base, { name: 'a', roomIds: ids, partitions: false, setback: { side: 'frente', depth: 200 } })!];
    expect((await run(p)).issues.some((i) => i.kind === 'paredeSolta')).toBe(true);
  });
  it('térreo maior que o subsolo se apoia no terreno', async () => {
    const p = house(400, 400), up = newFloor('Térreo');
    p.floors[0].sub = true;
    rect(up, 0, 0, 800, 400);
    p.floors.push(up);
    expect((await run(p)).issues.filter((i) => ['balanco', 'paredeSolta'].includes(i.kind))).toEqual([]);
  });
  it('só as paredes marcadas: sem nenhuma, nada segura a laje', async () => {
    const p = house(400, 400);
    expect(await kinds(p, { bearing: 'marcadas' })).toEqual(['erro apoio']);
    p.floors[0].walls.forEach((w) => { w.bearing = true; });
    expect(await kinds(p, { bearing: 'marcadas' })).toEqual([]);
  });
  it('abertura muito larga pede viga', async () => {
    const p = house(800, 400), f = p.floors[0], w = f.walls.find((k) => k.a.y === 0 && k.b.y === 0)!;
    f.openings.push({ ...newOpening('vao', w.id, 0.5), width: 500, height: 255 });
    expect(await kinds(p)).toContain('erro abertura');
  });
  it('banheira cheia e laje mais fina pioram a descida; planta vazia não quebra', async () => {
    const p = house(500, 500), up = newFloor('1º andar');
    rect(up, 0, 0, 500, 500);
    p.floors.push(up);
    const a = (await run(p)).levels[0].most;
    expect((await run(p, { slab: 9 })).levels[0].most).toBeGreaterThan(a);
    up.items.push(newItem('jacuzzi', 250, 250));
    expect((await run(p)).levels[0].most).toBeGreaterThan(a);
    expect((await run(blankProject('x'))).issues).toEqual([]);
  });
});
