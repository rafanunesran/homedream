import { describe, expect, it } from 'vitest';
import type { Floor, Item, Wall } from './types';
import { hug, hugTo } from './hug';
import { outline } from './bend';
import { inside, project } from './geometry';
import { curveWall, transformFloor } from './arrange';
import { newFloor, newItem } from './templates';

const wall = (ax: number, ay: number, bx: number, by: number): Wall => ({ id: `${ax},${ay},${bx},${by}`, a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness: 15 });
const ring = (l: [number, number][]) => { const f = newFloor('t'); f.walls = l.map((p, k) => wall(...p, ...l[(k + 1) % l.length])); return f; };
/** Sala com janela avançada no alto, como a do print do Rafael. */
const bay = () => ring([[0, 0], [150, 0], [250, -120], [450, -120], [550, 0], [800, 0], [800, 600], [0, 600]]);
/** Distância do fundo até a face das paredes: 0 é rente. */
const deep = (i: Item, f: Floor) => Math.max(...outline(i).flatMap((p, k, l) => { const q = l[(k + 1) % l.length]; return Array.from({ length: 40 }, (_, n) => ({ x: p.x + ((q.x - p.x) * n) / 40, y: p.y + ((q.y - p.y) * n) / 40 })); }).map((p) => Math.max(...f.walls.map((w) => w.thickness / 2 - project(p, w.a, w.b).d))));
const drag = (f: Floor, type: string, x: number, y: number, more: Partial<Item> = {}) => { const i = { ...newItem(type, x, y), ...more }; return { i, ok: hugTo(i, { x, y }, f.walls) }; };

describe('encostar na parede', () => {
  it('gira qualquer item na parede inclinada, só de tocar', () => {
    const f = bay();
    // Parede da direita da janela avançada: de (450,-120) a (550,0).
    for (const t of ['carrinhoCafe', 'poltrona', 'mesaCentro', 'geladeira', 'criado']) {
      const { i, ok } = drag(f, t, 465, -30);
      expect(ok, t).toBe(true);
      expect((i.rot % 90) - 50.2, t).toBeCloseTo(0, 0);
      expect(Math.abs(deep(i, f)), t).toBeLessThan(0.6);
    }
  });
  it('dobra o que faz sentido e mantém o resto reto', () => {
    const f = bay(), a = drag(f, 'sofa3', 350, -60).i, b = drag(f, 'estante', 350, -90, { w: 330 }).i, c = drag(f, 'camaCasal', 350, 0).i;
    expect(a.bend!.length).toBeGreaterThan(0);
    expect(Math.abs(deep(a, f))).toBeLessThan(0.6);
    expect(b.bend!.map((q) => Math.round(q.turn))).toEqual([50, 50]);
    expect(Math.abs(deep(b, f))).toBeLessThan(0.6);
    expect(c.bend).toBeUndefined();
    expect(deep(c, f)).toBeLessThan(0.6);
  });
  it('acompanha a parede curva, por dentro e por fora', () => {
    for (const sag of [-90, 90]) {
      const f = ring([[0, 0], [500, 0], [500, 500], [0, 500]]);
      curveWall(f, f.walls[0].id, sag);
      const y = sag < 0 ? -60 : 130, { i } = drag(f, 'bancada', 250, y, { w: 240 }), { i: r } = drag(f, 'piano', 250, y);
      expect(i.bend!.length, `${sag}`).toBeGreaterThan(4);
      expect(Math.abs(deep(i, f)), `${sag}`).toBeLessThan(1);
      expect(r.bend).toBeUndefined();
      expect(Math.abs(deep(r, f)), `${sag}`).toBeLessThan(1);
    }
  });
  it('para no canto reto sem atravessar e fica na parede em que está', () => {
    const f = ring([[0, 0], [400, 0], [400, 300], [0, 300]]), { i } = drag(f, 'sofa3', 330, 55);
    expect(i).toMatchObject({ rot: 0, x: 287.5, y: 52.5 });
    expect(i.bend).toBeUndefined();
    expect(hug(newItem('camaCasal', 0, 0), { x: 90, y: 110 }, f.walls)).toMatchObject({ rot: 0, y: 107.5 });
  });
  it('volta a ser reto longe da parede, e espelhar a planta mantém a dobra no lugar', () => {
    const f = bay(), { i } = drag(f, 'estante', 480, -20, { w: 200 });
    expect(i.bend).toHaveLength(1);
    f.items = [i];
    transformFloor(f, 'espelhar', { x: 400, y: 300 });
    expect(Math.abs(deep(i, f))).toBeLessThan(1);
    expect(outline(i).every((p) => inside(p, f.walls.map((w) => w.a)))).toBe(true);
    expect(hugTo(i, { x: 400, y: 300 }, f.walls)).toBe(false);
    expect(i).not.toHaveProperty('bend');
  });
  it('pega o item pelas pontas, com o meio dele longe da parede do fundo', () => {
    const f = bay();
    for (const x of [320, 350, 380]) expect(drag(f, 'sofa3', x, -50).i.bend, `${x}`).toHaveLength(1);
    // Largo e rígido, fica paralelo ao fundo da janela avançada.
    expect(drag(f, 'camaCasal', 350, 0, { w: 230 }).i).toMatchObject({ rot: 0 });
  });
  it('deixa de fora colunas, escadas e o que pende do teto', () => {
    const f = bay();
    for (const t of ['coluna', 'escada', 'pendente', 'ventilador']) expect(hug(newItem(t, 0, 0), { x: 100, y: 30 }, f.walls), t).toBeNull();
  });
});
