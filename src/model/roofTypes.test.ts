import { describe, expect, it } from 'vitest';
import { roofAt, roofFaces } from './roof';
import { ROOF_TYPE_LIST, ROOF_TYPES, switchKind } from './roofTypes';
import { roofArea, within } from './roofArea';
import { addRoom } from './generate';
import { transformFloor } from './arrange';
import { newFloor, newOpening } from './templates';
import { quantities } from './report';
import { sampleHouse } from './templates';
import { ROOF, type Floor, type Pt, type RoofKind } from './types';

const P = (l: number[][]): Pt[] => l.map(([x, y]) => ({ x, y }));
const make = (l: [string, number[][]][]) => { const f = newFloor('t'); for (const [n, p] of l) addRoom(f, P(p), { x: 0, y: 0 }, n, null); return f; };
const box = (x: number, y: number, w: number, h: number) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const BAY = [[0, 0], [150, 0], [260, -130], [460, -130], [560, 0], [1100, 0], [1100, 520], [0, 520]];
/** Pontos cobertos no papel que ficaram sem telhado. */
const holes = (f: Floor, kind: RoofKind, over: number, up: Floor[] = []) => {
  const { area, above } = roofArea(f, up), { top } = roofFaces(f, { ...ROOF, ...switchKind(undefined, kind), over }, up), out: string[] = [];
  for (let x = -297; x < 1500; x += 13) for (let y = -497; y < 1200; y += 17) if (within({ x, y }, area) && !within({ x, y: y - 9 }, above) && !within({ x, y: y + 9 }, above) && !roofAt(top, x + 0.37, y)) out.push(`${x},${y}`);
  return out;
};

describe('tipos de telhado', () => {
  it('são 15, com nome e preço próprios', () => {
    expect(ROOF_TYPE_LIST).toHaveLength(15);
    expect(new Set(ROOF_TYPE_LIST.map((k) => ROOF_TYPES[k].name)).size).toBe(15);
    for (const kind of ROOF_TYPE_LIST) {
      const p = sampleHouse('T'); p.floors[0].roof = { ...ROOF, ...switchKind(undefined, kind) };
      const row = quantities(p).works.find((r) => r.key === `cobertura:${kind === 'plana' ? 'laje' : kind}`)!;
      expect(row.guess, kind).toBe(ROOF_TYPES[kind].price);
      expect(row.qty, kind).toBeGreaterThan(40);
    }
  });
  it.each(ROOF_TYPE_LIST)('%s: cobre a ponta da janela avançada ao lado de um jardim', (kind) => {
    const f = make([['Sala', BAY], ['Jardim', [[150, 0], [260, -130], [460, -130], [560, 0], [560, -160], [150, -160]]]]);
    for (const over of [0, 50, 100]) expect(holes(f, kind, over), `beiral ${over}`).toEqual([]);
  });
  it.each(ROOF_TYPE_LIST)('%s: a parede fecha até o telhado e nada desce abaixo do beiral', (kind) => {
    const f = make([['Sala', box(0, 0, 900, 600)]]), { top, gable, rise } = roofFaces(f, { ...ROOF, ...switchKind(undefined, kind) });
    for (const p of [...top, ...gable].flat()) { expect(p.every(Number.isFinite)).toBe(true); expect(p[1]).toBeLessThanOrEqual(rise + 40); expect(p[1]).toBeGreaterThan(-90); }
    for (let x = 20; x < 900; x += 40) for (let y = 20; y < 600; y += 40) expect(roofAt(top, x + 0.3, y + 0.7)!.z).toBeGreaterThan(-1);
  });
  it.each(ROOF_TYPE_LIST)('%s: girar ou espelhar a casa leva o telhado junto', (kind) => {
    for (const [w, d] of [[900, 600], [600, 900], [700, 700]]) for (const turn of [false, true]) for (const how of ['girar', 'espelhar'] as const) {
      const f = make([['Sala', box(0, 0, w, d)]]), c = { x: w / 2, y: d / 2 };
      f.roof = { ...ROOF, ...switchKind(undefined, kind), turn };
      const spots = P([[93, 71], [w - 141, 83], [111, d - 97], [w / 2 + 37, d / 2 + 61], [w / 3, d / 4]]), old = spots.map((p) => roofAt(roofFaces(f, f.roof!).top, p.x, p.y)!.z);
      transformFloor(f, how, c);
      const top = roofFaces(f, f.roof).top;
      spots.forEach((p, i) => { const q = how === 'girar' ? { x: c.x - (p.y - c.y), y: c.y + (p.x - c.x) } : { x: 2 * c.x - p.x, y: p.y }; expect(roofAt(top, q.x, q.y)!.z, `${w}x${d} ${turn} ${how}`).toBeCloseTo(old[i], 1); });
    }
  });
  it('trocar o tipo mantém a cor escolhida e ajusta a inclinação só quando precisa', () => {
    const r = { ...ROOF, pitch: 40, color: '#7f9a86' };
    expect(switchKind(r, 'quatro')).toEqual({ kind: 'quatro', pitch: 40 });
    expect(switchKind(r, 'borboleta')).toMatchObject({ pitch: 12, color: '#7f9a86' });
    expect(switchKind({ ...r, ...switchKind(r, 'embutido') }, 'duas')).toMatchObject({ pitch: 30, color: '#7f9a86' });
    expect(switchKind(ROOF, 'serra').color).not.toBe(ROOF.color);
  });
});

describe('ponta que sobra embaixo do andar de cima', () => {
  const up = () => make([['Quarto', box(0, 0, 1100, 520)]]);
  it.each(ROOF_TYPE_LIST)('%s: ganha telhado sozinha', (kind) => {
    const f = make([['Sala', BAY]]), u = up();
    expect(roofArea(f, [u]).area).toHaveLength(1);
    expect(holes(f, kind, 50, [u])).toEqual([]);
  });
  it('vale mesmo num cômodo muito grande, mas não para a fresta entre paredes', () => {
    const big = make([['Sala', [...BAY.slice(0, 5), [2400, 0], [2400, 1500], [0, 1500]]]]);
    expect(roofArea(big, [make([['Q', box(0, 0, 2400, 1500)]])]).area).toHaveLength(1);
    expect(roofArea(make([['Sala', box(0, 0, 1100, 530)]]), [up()]).rooms).toHaveLength(0);
  });
  it('continua sacada quando há porta para ela', () => {
    const f = make([['Sala', BAY]]), u = up(), w = u.walls.find((k) => k.a.y === 0 && k.b.y === 0)!;
    u.openings.push(newOpening('porta', w.id, 0.33));
    expect(roofArea(f, [u]).rooms[0].on).toBe(false);
  });
});
