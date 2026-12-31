import { beforeEach, describe, expect, it } from 'vitest';
import { levelOf, piecesOf, roofLevels } from './roof';
import { ROOF_TYPE_LIST } from './roofTypes';
import { addRoom } from './generate';
import { newFloor, sampleHouse } from './templates';
import { ROOF, type Pt, type RoofKind } from './types';
import { addFloor, addRoofExtra, duplicateSelected, editRoof, editRoofExtra, openProject, openRoof, removeFloor, removeSelected, rotateSelected, showFloor, turnFloor, undo, useEditor } from '../store';

const box = (x: number, y: number, w: number, h: number): Pt[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
const make = (n: string, l: [string, Pt[]][]) => { const f = newFloor(n); for (const [k, p] of l) addRoom(f, p, { x: 0, y: 0 }, k, null); return f; };
const s = () => useEditor.getState(), floors = () => s().project!.floors, extras = () => floors().at(-1)!.roof?.extras ?? [];
const at = (id: string) => levelOf(roofLevels(floors()), extras().find((e) => e.id === id)!)?.floor.name;
/** Sala de 800 × 600 com quarto em cima, e garagem de 600 × 600 só no térreo. */
const start = (kind: RoofKind) => {
  const p = sampleHouse('T'), low = make('Térreo', [['Sala', box(0, 0, 800, 600)], ['Garagem', box(800, 0, 600, 600)]]), up = make('Superior', [['Quarto', box(0, 0, 800, 600)]]);
  up.roof = { ...ROOF, kind };
  openProject({ ...p, floors: [low, up] });
  openRoof();
};

describe.each(ROOF_TYPE_LIST)('peças em dois telhados: %s', (kind) => {
  beforeEach(() => start(kind));
  const low = () => floors()[0].id, up = () => floors()[1].id;
  it('coloca em cada nível sem sair da vista do telhado', () => {
    expect(roofLevels(floors()).map((l) => l.floor.name)).toEqual(['Superior', 'Térreo']);
    expect(addRoofExtra('claraboia', { x: 1100, y: 200, floor: low() })).toBe(true);
    expect(addRoofExtra('solar', { x: 400, y: 200, floor: up() })).toBe(true);
    expect(extras().map((e) => at(e.id))).toEqual(['Térreo', 'Superior']);
    expect(s()).toMatchObject({ roofing: true, floorId: up() });
    const m = piecesOf(roofLevels(floors()), extras());
    expect([m.get(low())!.length, m.get(up())!.length]).toEqual([1, 1]);
  });
  it('gira, duplica, leva para o outro nível, apaga e desfaz', () => {
    addRoofExtra('claraboia', { x: 1100, y: 200, floor: low() });
    const { id } = extras()[0];
    rotateSelected(90);
    expect(extras()[0].rot).toBe(90);
    duplicateSelected();
    expect(extras().map((e) => at(e.id))).toEqual(['Térreo', 'Térreo']);
    removeSelected();
    expect(extras()).toHaveLength(1);
    expect(editRoofExtra(id, (e) => Object.assign(e, { x: 400, y: 200, floor: up() }))).toBe(true);
    expect(at(id)).toBe('Superior');
    undo();
    expect(at(id)).toBe('Térreo');
  });
  it('mudar o tipo mantém cada peça no seu nível', () => {
    addRoofExtra('claraboia', { x: 1100, y: 200, floor: low() });
    addRoofExtra('claraboia', { x: 400, y: 200, floor: up() });
    for (const k of ['quatro', 'mansarda', 'plana', 'duas'] as const) { editRoof({ kind: k }); expect(extras().map((e) => at(e.id))).toEqual(['Térreo', 'Superior']); }
  });
  it('girar o andar de cima não mexe na peça de baixo', () => {
    addRoofExtra('claraboia', { x: 1100, y: 200, floor: low() });
    addRoofExtra('claraboia', { x: 300, y: 200, floor: up() });
    const [a, b] = extras();
    turnFloor('espelhar', { x: 400, y: 300 });
    expect([extras()[0].x, extras()[1].x]).toEqual([a.x, 800 - b.x]);
    undo();
    expect(extras()).toEqual([a, b]);
    showFloor(low());
    turnFloor('espelhar', { x: 700, y: 300 });
    expect([extras()[0].x, extras()[1].x]).toEqual([1400 - a.x, b.x]);
    undo();
    expect(extras()).toEqual([a, b]);
  });
  it('tirar ou pôr um andar não perde peças', () => {
    addRoofExtra('claraboia', { x: 1100, y: 200, floor: low() });
    addRoofExtra('claraboia', { x: 300, y: 200, floor: up() });
    addFloor(newFloor('Terceiro'));
    expect(extras().map((e) => at(e.id))).toEqual(['Térreo', 'Superior']);
    undo();
    removeFloor(up());
    expect(extras().map((e) => at(e.id))).toEqual(['Térreo', 'Térreo']);
  });
});

it('peça de projeto antigo, sem andar marcado, continua no telhado mais alto', () => {
  start('duas');
  addRoofExtra('solar', { x: 400, y: 200 });
  editRoofExtra(extras()[0].id, (e) => { delete e.floor; });
  expect(at(extras()[0].id)).toBe('Superior');
});
