import { ROOF_TYPE_LIST } from './roofTypes';
import { describe, expect, it } from 'vitest';
import { checkFloor } from './check';
import { cutWall } from './edit';
import { readDxf } from './dxfIn';
import { repeatItems } from './arrange';
import { dxf } from './report';
import { roomFaces, wallLen } from './geometry';
import { roofAt, roofFaces } from './roof';
import { shrink } from './soffit';
import { KITCHEN, kitchenItems, kitchenSides, layout, readKitchen, total } from './kitchen';
import { newItem, sampleHouse } from './templates';
import { ROOF } from './types';

const house = () => sampleHouse('x').floors[0];
const room = (f = house()) => { const r = roomFaces(f).find((k) => /cozinha/i.test(k.room.name)) ?? roomFaces(f)[0]; return { f, r, sides: kitchenSides(f, r.face).filter((s) => s.length >= 60) }; };

describe('cozinha planejada', () => {
  it('nunca passa do espaço livre e não fica na frente de porta', () => {
    const { sides } = room();
    sides.forEach((s, i) => {
      for (const r of layout(sides, i, 'reta')) {
        expect(total(r.low)).toBeLessThanOrEqual(r.to - r.from + 0.5);
        expect(total(r.high)).toBeLessThanOrEqual(r.to - r.from + 0.5);
        for (const [a, b] of r.side.doors) expect(Math.min(b, r.to) - Math.max(a, r.from)).toBeLessThanOrEqual(0.5);
      }
      expect(s.length).toBeGreaterThan(0);
    });
  });
  it('volta para a mesma montagem depois de salva', () => {
    const { sides } = room();
    const i = sides.reduce((b, s, k) => (s.length > sides[b].length ? k : b), 0), runs = layout(sides, i, 'reta'), look = { ...KITCHEN, front: '#7f9a86', pull: 'cava' as const };
    const back = readKitchen(kitchenItems(runs, look), sides)!;
    expect(back.runs[0].low.map((c) => c.kind)).toEqual(runs[0].low.map((c) => c.kind));
    expect(back.runs[0].low.map((c) => Math.round(c.w))).toEqual(runs[0].low.map((c) => Math.round(c.w)));
    expect(back.look.front).toBe('#7f9a86');
    expect(back.look.pull).toBe('cava');
  });
});

it('repete em fila e em volta de um ponto', () => {
  const i = newItem('cadeira', 0, 0);
  const row = repeatItems([i], { kind: 'fila', n: 3, rows: 2, dx: 100, dy: 50 });
  expect(row).toHaveLength(5);
  expect(new Set(row.map((k) => k.id)).size).toBe(5);
  expect(row.some((k) => Math.round(k.x) === 200 && Math.round(k.y) === 50)).toBe(true);
  expect(repeatItems([i], { kind: 'roda', n: 6, r: 80 })).toHaveLength(5);
});

it('corta a parede ao meio sem perder comprimento', () => {
  const f = house(), w = f.walls.reduce((a, b) => (wallLen(a) > wallLen(b) ? a : b)), sum = f.walls.reduce((s, k) => s + wallLen(k), 0), n = f.walls.length;
  cutWall(f, w.id, 0.5);
  expect(f.walls.length).toBe(n + 1);
  expect(f.walls.reduce((s, k) => s + wallLen(k), 0)).toBeCloseTo(sum, 1);
  for (const o of f.openings) expect(f.walls.some((k) => k.id === o.wallId)).toBe(true);
});

it('a casa modelo não tem erros, e um móvel atravessado aparece', () => {
  const f = house();
  expect(checkFloor(f).filter((i) => i.level === 'erro')).toEqual([]);
  const w = f.walls.reduce((a, b) => (wallLen(a) > wallLen(b) ? a : b)), n = checkFloor(f).length;
  f.items.push(newItem('sofa', w.a.x + (w.b.x - w.a.x) * 0.37, w.a.y + (w.b.y - w.a.y) * 0.37));
  expect(checkFloor(f).length).toBeGreaterThan(n);
});

it('lê de volta o DXF que o próprio app gera, com o mesmo tamanho', () => {
  const f = house(), d = readDxf(dxf(f)), x = f.walls.flatMap((w) => [w.a.x, w.b.x]);
  expect(Math.abs(d.x1 - d.x0 - (Math.max(...x) - Math.min(...x)))).toBeLessThan(150);
  expect(() => readDxf('nada')).toThrow();
});

it.each(ROOF_TYPE_LIST)('acha a altura do telhado %s em cima da casa', (kind) => {
  const f = house(), { top, rise } = roofFaces(f, { ...ROOF, kind }), x = f.walls.flatMap((w) => [w.a.x, w.b.x]), y = f.walls.flatMap((w) => [w.a.y, w.b.y]);
  const at = roofAt(top, (Math.min(...x) + Math.max(...x)) / 2 + 7, (Math.min(...y) + Math.max(...y)) / 2 + 7)!;
  expect(at.z).toBeGreaterThan(0);
  expect(at.z).toBeLessThanOrEqual(rise + 1);
});

it('a faixa da sanca some quando não cabe', () => {
  const sq = [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }, { x: 0, y: 200 }];
  expect(shrink(sq, 50)).toHaveLength(4);
  expect(shrink(sq, 120)).toBeNull();
});
