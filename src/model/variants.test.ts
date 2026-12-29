import { beforeEach, describe, expect, it } from 'vitest';
import { CATALOG } from './catalog';
import { corners } from './arrange';
import { openingVariants, variantsOf } from './variants';
import { newItem, sampleHouse } from './templates';
import { currentFloor, editFloor, openProject, swapItem, undo, useEditor } from '../store';

const names = (type: string) => variantsOf({ type })!.list.map((c) => c.name);
const floor = () => currentFloor(useEditor.getState()), get = (id: string) => floor().items.find((i) => i.id === id)!;
const put = (type: string, x: number, y: number, rot = 0) => { const i = newItem(type, x, y, rot); editFloor((f) => { f.items.push(i); }); return i.id; };

describe('variantes', () => {
  beforeEach(() => openProject(sampleHouse('Teste')));
  it('junta itens do mesmo tipo e não mistura os de nome parecido', () => {
    expect(names('estante')).toEqual(expect.arrayContaining(['Estante industrial', 'Biblioteca com escada']));
    expect(names('estante')).not.toContain('Cristaleira');
    expect(names('sofa3').length).toBeGreaterThan(8);
    expect(names('vaso')).not.toContain('Vaso de flores');
    expect(names('camaCasal')).not.toContain('Cama para pet');
    expect(names('carro')).not.toContain('Carrinho de mão');
    expect(names('tomada')).not.toContain('Ponto de gás');
    expect(variantsOf({ type: 'modelo' })).toBeNull();
    expect(variantsOf({ type: 'planejado' })).toBeNull();
  });
  it('quase todo o catálogo tem para o que trocar', () => {
    const alone = CATALOG.filter((c) => !variantsOf(c));
    expect(alone.length / CATALOG.length, alone.map((c) => c.name).join('; ')).toBeLessThan(0.2);
  });
  it('mantém o fundo na parede e volta igual ao que era', () => {
    const id = put('estante', 200, 23.5);
    editFloor((f) => { Object.assign(f.items.find((i) => i.id === id)!, { w: 120, color: '#ffffff' }); });
    const before = get(id);
    for (const c of variantsOf({ type: 'estante' })!.list) {
      swapItem(id, c.type);
      expect(get(id).y - get(id).d / 2, c.name).toBeCloseTo(7.5);
      expect(get(id).color).toBe('#ffffff');
    }
    swapItem(id, 'estante');
    expect(get(id)).toEqual(before);
    undo();
    expect(get(id).type).not.toBe('estante');
  });
  it('no canto, o modelo mais largo não atravessa a parede do lado', () => {
    const id = put('sofa2', 7.5 + 75, 50);
    for (const c of variantsOf({ type: 'sofa2' })!.list.filter((k) => k.w < 340)) {
      swapItem(id, c.type);
      expect(Math.min(...corners(get(id)).map((p) => p.x)), c.name).toBeGreaterThan(7);
    }
  });
  it('guarda a altura que a pessoa escolheu', () => {
    const id = put('cafeteira', 300, 300);
    const type = variantsOf({ type: get(id).type })!.list.find((c) => c.type !== get(id).type)!.type, def = CATALOG.find((c) => c.type === type)!;
    editFloor((f) => { f.items.find((i) => i.id === id)!.elev += 15; });
    swapItem(id, type);
    expect(get(id).elev).toBe((def.elev ?? 0) + 15);
  });
  it('portas trocam por portas e janelas por janelas', () => {
    expect(openingVariants({ kind: 'porta' })!.list.length).toBeGreaterThan(10);
    expect(openingVariants({ kind: 'porta' })!.list.some((o) => /janela/i.test(o.name))).toBe(false);
    expect(openingVariants({ kind: 'janela' })!.list.every((o) => /janela|bay/i.test(o.name))).toBe(true);
    expect(openingVariants({ kind: 'fixa', style: 'cobogo-quadrado' })!.list.every((o) => /cobog/i.test(o.name))).toBe(true);
  });
});
