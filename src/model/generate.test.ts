import { describe, expect, it } from 'vitest';
import { BRIEF, furnishRoom, generateHouse, addRoom, shapePoints, SHAPES, applyStyle, STYLES, type Shape } from './generate';
import { newFloor, newItem } from './templates';
import { roomFaces } from './geometry';
import { align, arcPoints, clearance, corners, climbs, distribute, fitItem, hasSides, mirrorItem, overlap, transformFloor } from './arrange';
import { CATALOG, itemDef, partsOf } from './catalog';
import { coverRects, roofFaces } from './roof';
import { csv, dxf, quantities } from './report';
import { inside } from './geometry';

describe('casa gerada', () => {
  for (const quartos of [1, 2, 3, 4]) for (const andares of [1, 2] as const) for (const seed of [1, 2, 3, 4])
    it(`${quartos} quartos, ${andares} andar(es), variação ${seed}`, () => {
      const suites = Math.min(1, quartos - 1);
      const p = generateHouse('x', { ...BRIEF, quartos, suites, andares, seed, area: 60 * andares + quartos * 20, garagem: seed > 2, varanda: true });
      const names = p.floors.flatMap((f) => f.rooms.map((r) => r.name));
      expect(names.filter((n) => /Suíte|Quarto/.test(n) && !/Banheiro/.test(n))).toHaveLength(quartos);
      expect(names.some((n) => /^Cômodo/.test(n))).toBe(false);
      expect(new Set(names).size).toBe(names.length);
      for (const f of p.floors) {
        const faces = roomFaces(f);
        // Todo cômodo tem ao menos uma porta ou vão.
        for (const { room, face } of faces) {
          const door = f.openings.some((o) => o.sill === 0 && (() => { const w = f.walls.find((k) => k.id === o.wallId)!; const c = { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t }; return [[12, 0], [-12, 0], [0, 12], [0, -12]].some(([x, y]) => inside({ x: c.x + x, y: c.y + y }, face.poly)); })());
          expect(door, room.name).toBe(true);
        }
        // Móveis não se atravessam.
        const solid = f.items.filter((i) => !itemDef(i.type).under && i.type !== 'tv');
        solid.forEach((a, n) => solid.slice(n + 1).forEach((b) => {
          if (a.elev < b.elev + b.h && b.elev < a.elev + a.h) expect(overlap(a, b, 2), `${a.type} × ${b.type}`).toBe(false);
        }));
      }
    });
  it('todo quarto recebe cama e guarda-roupa', () => {
    const p = generateHouse('x', { ...BRIEF, quartos: 3, area: 100 });
    for (const { room, face } of roomFaces(p.floors[0])) if (/^(Suíte|Quarto)/.test(room.name)) {
      const inIt = p.floors[0].items.filter((i) => inside(i, face.poly)).map((i) => i.type);
      expect(inIt.some((t) => t.startsWith('cama')), room.name).toBe(true);
      expect(inIt).toContain('guardaRoupa');
    }
  });
});

describe('formas, móveis e contas', () => {
  it('cada forma vira um cômodo só', () => {
    for (const s of Object.keys(SHAPES) as Shape[]) {
      const f = newFloor('t');
      expect(addRoom(f, shapePoints(s, 500, 400), { x: 0, y: 0 }, 'Sala', 'sala'), s).toBeTruthy();
      expect(f.rooms, s).toHaveLength(1);
      const { room, face } = roomFaces(f)[0];
      expect(furnishRoom(f, room, face, 'sala'), s).toBeGreaterThan(1);
    }
  });
  it('ajusta a largura ao vão e mede distâncias', () => {
    const f = newFloor('t');
    addRoom(f, shapePoints('ret', 400, 300), { x: 0, y: 0 }, '', null, 20);
    const i = newItem('bancada', 200, 40);
    f.items.push(i);
    expect(clearance(f, i).esquerda.d).toBeCloseTo(140);
    expect(fitItem(f, i, 'w')).toBe(true);
    expect(i.w).toBeCloseTo(380); expect(i.x).toBeCloseTo(200);
  });
  it('alinha e distribui', () => {
    const l = [0, 100, 330].map((x) => newItem('criado', x, x));
    align(l, 'topo'); expect(new Set(l.map((i) => i.y)).size).toBe(1);
    distribute(l, 'x'); expect(l[1].x).toBeCloseTo(165);
  });
  it('girar quatro vezes volta ao início', () => {
    const f = generateHouse('x', BRIEF).floors[0], g = structuredClone(f);
    for (let i = 0; i < 4; i++) transformFloor(g, 'girar', { x: 10, y: 20 });
    expect(g.walls[3].a.x).toBeCloseTo(f.walls[3].a.x); expect(g.items[2].rot).toBe(f.items[2].rot);
  });
  it('espelha escadas no lugar, e duas vezes volta ao começo', () => {
    const has = (t: string) => hasSides(newItem(t, 0, 0));
    expect([has('escada'), has('escadaL'), has('escadaU'), has('escadaVidro'), has('escadaCaracol')]).toEqual([false, true, true, true, true]);
    const low = (i: ReturnType<typeof newItem>) => { const p = partsOf(i).reduce((a, b) => (b.h < a.h ? b : a)), t = (i.rot * Math.PI) / 180; return { x: p.x * Math.cos(t) - p.y * Math.sin(t), y: p.x * Math.sin(t) + p.y * Math.cos(t) }; };
    const a = newItem('escadaL', 0, 0), l = structuredClone(a), s = structuredClone(a);
    mirrorItem(l, 'lados'); mirrorItem(s, 'subida');
    expect(low(l).x).toBeCloseTo(-low(a).x); expect(low(l).y).toBeCloseTo(low(a).y);
    expect(low(s).x).toBeCloseTo(low(a).x); expect(low(s).y).toBeCloseTo(-low(a).y);
    mirrorItem(s, 'subida'); expect([s.rot, s.flip]).toEqual([a.rot, a.flip]);
    expect(CATALOG.filter(climbs).map((c) => c.type)).toEqual(expect.arrayContaining(['escada', 'escadaCurva', 'escadaEntrada', 'rampa', 'rampaL']));
  });
  it('arco passa pela flecha pedida', () => {
    const l = arcPoints({ x: 0, y: 0 }, { x: 200, y: 0 }, 60);
    expect(l[8].y).toBeCloseTo(60); expect(l[8].x).toBeCloseTo(100);
  });
  it('estilo muda cores e mantém lugares', () => {
    const f = generateHouse('x', BRIEF).floors[0], at = f.items.map((i) => [i.x, i.y]);
    applyStyle(f, STYLES.industrial);
    expect(f.items.map((i) => [i.x, i.y])).toEqual(at);
    expect(f.rooms.find((r) => r.name === 'Sala')!.floor).toBe('cimento');
  });
  it('telhado em L tem dois retângulos', () => {
    const f = newFloor('t');
    addRoom(f, shapePoints('L', 600, 600), { x: 0, y: 0 }, '', null);
    expect(coverRects(f)).toHaveLength(2);
    for (const kind of ['plana', 'uma', 'duas', 'quatro'] as const) expect(roofFaces(f, { kind, pitch: 30, over: 40, color: '#000000', turn: false }).top.length).toBeGreaterThan(0);
  });
  it('quantidades, CSV e DXF', () => {
    const p = generateHouse('x', BRIEF), q = quantities(p);
    expect(q.works.find((w) => w.key === 'piso:madeira')!.qty).toBeGreaterThan(20);
    expect(csv(p).split('\r\n').length).toBe(4 + q.items.length + q.works.length);
    const d = dxf(p.floors[0]);
    expect(d.endsWith('EOF')).toBe(true); expect(/^[\x00-\x7f]*$/.test(d)).toBe(true);
  });
  it('cantos giram com o móvel', () => { expect(corners({ x: 0, y: 0, w: 10, d: 20, rot: 90 })[0].x).toBeCloseTo(10); });
});
