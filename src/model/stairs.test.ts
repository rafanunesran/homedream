import { describe, expect, it } from 'vitest';
import { inside } from './geometry';
import { roomFaces, signedArea, SLAB } from './geometry';
import { CATALOG, itemDef } from './catalog';
import { checkStair, kindOfStair, opening, rightSize, stair, treads } from './stairs';
import { checkFloor } from './check';
import { beneath, fitStair, onTread, riseOf, roomBelow, roomiest, setFloorHeight, stairCheck, stairHoles } from './stairwell';
import { generateHouse, BRIEF } from './generate';
import { newFloor, newItem } from './templates';
import { asVariant } from './variants';

const TYPES = CATALOG.filter((c) => kindOfStair(c.type)).map((c) => c.type);
const area = (l: { x: number; y: number }[]) => Math.abs(signedArea(l));

describe('degraus', () => {
  it('toda escada do catálogo já entra dentro da norma', () => {
    expect(TYPES.length).toBe(16);
    for (const t of TYPES) { const c = itemDef(t); expect([t, checkStair(t, c, 270 + SLAB)!.wrong]).toEqual([t, []]); }
  });
  it('ajusta para qualquer pé-direito, em qualquer tamanho de partida', () => {
    for (const t of TYPES) for (const H of [230, 250, 270, 285, 300]) for (const k of [0.7, 1, 1.4]) {
      const c = itemDef(t), rise = H + SLAB, to = rightSize(t, { w: c.w * k, d: c.d * k, h: 200 }, rise);
      expect([t, H, k, checkStair(t, to, rise)!.wrong]).toEqual([t, H, k, []]);
      const again = rightSize(t, to, rise);
      expect([Math.abs(again.w - to.w) < 1.5, Math.abs(again.d - to.d) < 1.5]).toEqual([true, true]);
    }
  });
  it('os degraus são iguais, um a menos que os espelhos, e cabem na escada', () => {
    for (const t of TYPES) {
      const c = itemDef(t), s = stair(t, c)!, l = treads(t, c);
      expect([t, l.length]).toEqual([t, s.n - 1]);
      l.forEach((k, i) => expect(k.top).toBeCloseTo(s.e * (i + 1)));
    }
  });
  it('muda a conta quando muda a extensão ou a altura', () => {
    const at = (d: number, h: number) => stair('escada', { w: 90, d, h })!;
    expect([at(420, 285).n, at(420, 285).p]).toEqual([16, 28]);
    expect(at(504, 335).n).toBe(19);
    expect(at(480, 285).n).toBe(17);
    expect(checkStair('escada', { w: 90, d: 300, h: 285 }, 285)!.wrong[0]).toContain('20 cm');
    expect(checkStair('escada', { w: 90, d: 560, h: 365 }, 365)!.wrong.join()).toContain('patamar');
  });
  it('mudar o pé-direito leva a escada junto, e a de mezanino fica', () => {
    const f = newFloor('x'), a = newItem('escada', 0, 0), b = { ...newItem('escada', 500, 0), h: 120 };
    f.items.push(a, b); setFloorHeight(f, 300);
    expect([a.h, b.h]).toEqual([315, 120]);
    expect(stairCheck(a, f)!.s.n).toBe(18);
    fitStair(a, f); expect(stairCheck(a, f)!.wrong).toEqual([]);
    expect(asVariant(f, a, 'escadaL').h).toBe(riseOf(a, f));
  });
});

describe('espaço embaixo', () => {
  const setup = (type: string, item: string, more = {}) => { const f = newFloor('x'), s = { ...newItem(type, 300, 300, 90), flip: true }, i = { ...newItem(item, 0, 0), ...roomiest(s), ...more }; f.items.push(s, i); return { f, s, i }; };
  const said = (f: ReturnType<typeof newFloor>) => checkFloor(f).map((k) => k.key.split(':')[0]).filter((k) => k !== 'longe');
  it('a escada em L flutuante libera o vão e avisa quando o móvel é alto', () => {
    const a = setup('escadaLFlutuante', 'comoda', { h: 80 });
    expect(beneath(a.i, a.s)).toMatchObject({ fits: true }); expect(said(a.f)).toEqual([]);
    a.i.h = 250; expect(beneath(a.i, a.s)!.fits).toBe(false); expect(said(a.f)).toEqual(['embaixo']);
    expect(roomBelow(a.s)!.landing).toBeGreaterThan(165); expect(roomBelow(a.s)!.high).toBeGreaterThan(185);
  });
  it('a cheia até o chão continua ocupada, mas o canto vazio do L é livre', () => {
    const a = setup('escadaL', 'comoda', { h: 80 }); expect(said(a.f)).toEqual(['junto']); expect(roomBelow(a.s)).toBeNull();
    // Girada 90 graus e espelhada, o canto vazio fica à esquerda e embaixo.
    const corner = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => ({ x: 300 + x * 130, y: 300 + y * 80 })).filter((p) => !onTread(p, a.s));
    expect(corner).toHaveLength(1); Object.assign(a.i, corner[0], { w: 60, d: 40 }); expect(said(a.f)).toEqual([]);
  });
});

describe('furo da laje', () => {
  it('só cobre os degraus sem altura livre', () => {
    for (const t of TYPES) {
      const c = itemDef(t), hole = opening(t, c, 270)!, whole = c.w * c.d;
      expect([t, area(hole) < whole * 0.95]).toEqual([t, true]);
      for (const k of treads(t, c)) {
        // Meio do degrau: aberto quando falta altura, fechado quando sobra.
        const under = k.top <= 60, turned = t.includes('Caracol');
        if (!turned || !under) expect([t, Math.round(k.top), inside(k, hole)]).toEqual([t, Math.round(k.top), !under]);
      }
    }
  });
  it('acompanha o giro e o espelho', () => {
    const f = newFloor('x'), i = { ...newItem('escadaL', 100, 50, 90), flip: true }; f.items.push(i);
    const [h] = stairHoles(f), xs = h.map((p) => p.x), ys = h.map((p) => p.y);
    expect(area(h)).toBeCloseTo(area(opening('escadaL', i, 270)!));
    expect(Math.max(...xs)).toBeCloseTo(100 + i.d / 2); expect([Math.min(...ys), Math.max(...ys)].map(Math.round)).toEqual([50 - i.w / 2, 50 + i.w / 2]);
    i.hidden = true; expect(stairHoles(f)).toEqual([]);
  });
  it('a casa gerada tem escada certa, com o furo dentro da circulação', () => {
    for (const seed of [0, 1, 2, 3]) for (const area of [90, 140, 220]) {
      const p = generateHouse("x", { ...BRIEF, andares: 2, area, seed }), f = p.floors[0], i = f.items.find((k) => k.type === 'escada')!;
      expect(stairCheck(i, f)!.wrong).toEqual([]);
      const hall = roomFaces(p.floors[1]).find((r) => r.room.name === 'Circulação')!;
      for (const q of stairHoles(f)[0]) expect(inside(q, hall.face.poly)).toBe(true);
    }
  });
});
