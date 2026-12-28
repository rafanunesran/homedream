import { beforeEach, describe, expect, it } from 'vitest';
import { copyFloor, currentFloor, duplicateSelected, editFloor, moveFloor, openProject, removeFloor, select, undo, useEditor } from './store';
import { transformFloor } from './model/arrange';
import { sampleHouse } from './model/templates';
import { ROOF } from './model/types';

const s = () => useEditor.getState(), floors = () => s().project!.floors;
const roofs = () => floors().map((f) => !!f.roof);

describe('telhado', () => {
  beforeEach(() => {
    openProject(sampleHouse('Teste'));
    editFloor((f) => { f.roof = { ...ROOF, extras: [{ id: 'c', kind: 'chamine', x: 100, y: 50, w: 60, d: 60, h: 100 }] }; });
    copyFloor(floors()[0].id, false);
  });
  it('fica no último andar ao trocar a ordem', () => {
    expect(roofs()).toEqual([false, true]);
    moveFloor(floors()[1].id, -1);
    expect(roofs()).toEqual([false, true]);
  });
  it('desce quando o último andar é excluído, e a tela vai para o andar mais perto', () => {
    removeFloor(floors()[1].id);
    expect(roofs()).toEqual([true]);
    expect(s().floorId).toBe(floors()[0].id);
    undo();
    expect(roofs()).toEqual([false, true]);
  });
  it('gira e espelha as peças e a imagem de fundo junto com a planta', () => {
    const f = structuredClone(floors()[1]);
    f.backdrop = { src: '', pw: 10, ph: 10, x: 30, y: 0, scale: 1, rot: 0, opacity: 1 };
    transformFloor(f, 'girar', { x: 0, y: 0 });
    expect(f.roof!.extras![0]).toMatchObject({ x: -50, y: 100 });
    expect(f.backdrop).toMatchObject({ x: 0, y: 30, rot: 90 });
    transformFloor(f, 'espelhar', { x: 0, y: 0 });
    expect(f.roof!.extras![0]).toMatchObject({ x: 50, y: 100 });
    expect(f.backdrop).toMatchObject({ rot: 270, flip: true });
  });
});

it('duplicar um cômodo leva cor, altura e tipo das paredes', () => {
  openProject(sampleHouse('Teste'));
  const room = currentFloor(s()).rooms.find((r) => r.name === 'Quarto')!;
  editFloor((f) => { for (const w of f.walls) Object.assign(w, { colorA: '#111111', colorB: '#222222', height: 100, heightB: 200, bearing: true }); });
  const old = new Set(floors()[0].walls.map((w) => w.id));
  select({ type: 'room', id: room.id });
  duplicateSelected();
  const fresh = floors()[0].walls.filter((w) => !old.has(w.id));
  expect(fresh.length).toBeGreaterThan(3);
  for (const w of fresh) {
    expect(w.bearing).toBe(true);
    expect([w.colorA, w.colorB].sort()).toEqual(['#111111', '#222222']);
    expect([w.height, w.heightB].sort()).toEqual([100, 200]);
  }
});
