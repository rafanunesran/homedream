import { describe, expect, it } from 'vitest';
import { roofAt, roofFaces } from './roof';
import { ROOF_TYPE_LIST } from './roofTypes';
import { roofArea } from './roofArea';
import { addRoom } from './generate';
import { floorAbove } from './newFloor';
import { newFloor } from './templates';
import { ROOF, type Floor, type Pt, type RoofKind } from './types';
import { openProject, roofRoom, undo, useEditor } from '../store';
import { sampleHouse } from './templates';

const KINDS = ROOF_TYPE_LIST;
const box = (x: number, y: number, w: number, h: number): Pt[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
const make = (l: [string, Pt[]][]) => { const f = newFloor('t'); for (const [n, p] of l) addRoom(f, p, { x: 0, y: 0 }, n, null); return f; };
const has = (f: Floor, x: number, y: number, kind: RoofKind = 'duas', over: Floor[] = []) => !!roofAt(roofFaces(f, { ...ROOF, kind }, over).top, x, y);
const L = () => make([['Sala', box(0, 0, 500, 500)], ['Cozinha', box(0, 500, 500, 400)], ['Quarto', box(500, 500, 500, 400)]]);
const id = (f: Floor, n: string) => f.rooms.find((r) => r.name === n)!.id;

describe('onde existe telhado', () => {
  it.each(KINDS)('%s: segue a casa em L e deixa o recorte livre', (kind) => {
    const f = L();
    for (const [x, y] of [[250, 250], [250, 700], [750, 700], [30, 41], [970, 855]]) expect(has(f, x, y, kind), `${x},${y}`).toBe(true);
    for (const [x, y] of [[750, 250], [950, 50], [600, 100]]) expect(has(f, x, y, kind), `${x},${y}`).toBe(false);
  });
  it.each(KINDS)('%s: não liga duas casas separadas', (kind) => {
    const f = make([['Casa', box(0, 0, 700, 500)], ['Edícula', box(1000, 300, 350, 400)]]);
    expect([has(f, 300, 200, kind), has(f, 1150, 500, kind), has(f, 850, 400, kind)]).toEqual([true, true, false]);
  });
  it.each(KINDS)('%s: parede torta ou curva e casa girada cobrem tudo e não sobram', (kind) => {
    const r = (a: number, b: number) => ({ x: a * 0.866 - b * 0.5, y: a * 0.5 + b * 0.866 }), n = 30;
    const shapes: Pt[][] = [
      [{ x: 0, y: 0 }, { x: 900, y: 0 }, { x: 900, y: 350 }, { x: 600, y: 700 }, { x: 0, y: 700 }],
      [{ x: 0, y: 0 }, ...Array.from({ length: n + 1 }, (_, i) => ({ x: 700 + Math.sin((i / n) * Math.PI) * 350, y: 350 - Math.cos((i / n) * Math.PI) * 350 })), { x: 0, y: 700 }],
      [r(0, 0), r(900, 0), r(900, 400), r(450, 400), r(450, 800), r(0, 800)],
    ];
    for (const s of shapes) {
      const f = make([['Sala', s]]), top = roofFaces(f, { ...ROOF, kind }).top;
      const far = (p: Pt) => Math.min(...s.map((a, i) => { const b = s[(i + 1) % s.length], L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2, t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2)); return Math.hypot(p.x - a.x - (b.x - a.x) * t, p.y - a.y - (b.y - a.y) * t); }));
      for (let x = -495; x < 1200; x += 47) for (let y = -195; y < 1300; y += 47) {
        const inn = pointIn({ x, y }, s);
        if (inn) expect(!!roofAt(top, x, y), `falta em ${x},${y}`).toBe(true);
        else if (far({ x, y }) > (ROOF.over + 10) * 1.42) expect(!!roofAt(top, x, y), `sobra em ${x},${y}`).toBe(false);
      }
    }
  });
  it('deixa livre o cômodo sem teto, o externo e o que a pessoa desligou', () => {
    const f = L(), sala = f.rooms.find((r) => r.name === 'Sala')!, quarto = f.rooms.find((r) => r.name === 'Quarto')!;
    sala.noCeiling = true;
    expect([has(f, 250, 250), has(f, 750, 700)]).toEqual([false, true]);
    sala.roof = true; quarto.name = 'Terraço';
    expect([has(f, 250, 250), has(f, 750, 700)]).toEqual([true, false]);
    quarto.roof = true; sala.roof = false;
    expect([has(f, 250, 250), has(f, 750, 700)]).toEqual([false, true]);
  });
  it.each(KINDS)('%s: cobre a garagem embaixo e não entra no andar de cima', (kind) => {
    const f = make([['Sala', box(0, 0, 500, 800)], ['Garagem', box(500, 200, 400, 600)]]), u = floorAbove(f, { name: 'u', roomIds: [id(f, 'Sala')], partitions: true })!;
    expect([has(f, 700, 500, kind, [u]), has(f, 250, 400, kind, [u]), has(f, 470, 500, kind, [u])]).toEqual([true, false, false]);
    if (kind !== 'plana') {
      const top = roofFaces(f, { ...ROOF, kind }, [u]).top;
      // Sobe para o lado do andar de cima, sem tapar as janelas.
      expect(roofAt(top, 520, 500)!.z).toBeGreaterThan(roofAt(top, 880, 500)!.z);
      expect(roofAt(top, 520, 500)!.z).toBeLessThan(110);
    }
  });
  it('no andar com varanda, o recuo continua terraço até a pessoa mudar', () => {
    const f = L(), u = floorAbove(f, { name: 'u', roomIds: f.rooms.map((r) => r.id), partitions: true, setback: { side: 'frente', depth: 150 } })!;
    expect(has(f, 250, 850, 'duas', [u])).toBe(false);
    f.rooms.find((r) => r.name === 'Cozinha')!.roof = true;
    expect([has(f, 250, 850, 'duas', [u]), has(f, 750, 850, 'duas', [u]), has(f, 250, 600, 'duas', [u])]).toEqual([true, false, false]);
  });
  it('dois telhados encostados se encontram na quina, sem degrau', () => {
    const f = make([['Sala', box(0, 0, 500, 450)], ['B', box(500, 0, 350, 450)], ['C', box(0, 450, 500, 300)], ['D', box(500, 450, 350, 300)]]);
    const top = roofFaces(f, ROOF, [floorAbove(f, { name: 'u', roomIds: [id(f, 'Sala')], partitions: true })!]).top;
    for (let t = 0; t < 300; t += 20) for (const [a, b] of [[[520 + t, 448], [520 + t, 452]], [[498, 470 + t], [502, 470 + t]]]) expect(Math.abs(roofAt(top, a[0], a[1])!.z - roofAt(top, b[0], b[1])!.z)).toBeLessThan(4);
  });
  it('o porão não ganha telhado', () => {
    const f = L(); f.sub = true;
    expect(roofArea(f, [newFloor('u')]).rooms).toHaveLength(0);
  });
  it('a escolha fica no cômodo e pode ser desfeita', () => {
    const p = sampleHouse('T'); p.floors[0].roof = { ...ROOF }; openProject(p);
    const floor = () => useEditor.getState().project!.floors[0], r = floor().rooms[0];
    expect(has(floor(), r.x, r.y)).toBe(true);
    roofRoom(floor().id, r.id, false);
    expect(has(floor(), r.x, r.y)).toBe(false);
    undo();
    expect(has(floor(), r.x, r.y)).toBe(true);
  });
});

function pointIn(p: Pt, l: Pt[]) { let on = false; l.forEach((a, i) => { const b = l[(i + 1) % l.length]; if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) on = !on; }); return on; }
