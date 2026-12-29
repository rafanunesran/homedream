import { beforeEach, describe, expect, it } from 'vitest';
import { CATALOG, itemDef, partsOf } from './catalog';
import { GEARED, gearFit, gearParts, gearSize } from './gear';
import { checkFloor } from './check';
import { newItem, sampleHouse } from './templates';
import { currentFloor, editFloor, openProject, swapItem, useEditor } from '../store';
import type { Gear } from './types';

const car = (type: string, gear?: Gear) => ({ ...newItem(type, 0, 0), gear });
describe('acessórios de carro', () => {
  beforeEach(() => openProject(sampleHouse('Teste')));
  it('valem para os carros do catálogo e para mais nada', () => {
    for (const t of GEARED) expect(itemDef(t).type).toBe(t);
    for (const c of CATALOG.filter((k) => /^(Carro|Picape|Van|Trailer|Motorhome)( |$)/.test(k.name))) expect(gearFit(car(c.type)), c.name).not.toBeNull();
    expect(gearFit(car('sofa3'))).toBeNull();
    expect(partsOf(car('sofa3', { rear: 2 }))).toEqual(partsOf(car('sofa3')));
  });
  it('cada opção acrescenta peças, sem mexer nas do carro', () => {
    for (const t of GEARED) {
      const base = partsOf(car(t)), fit = gearFit(car(t))!;
      const options: Gear[] = [{ rear: 0 }, { rear: 1 }, { rear: 3 }, ...(fit.roof ? [{ rack: 'aberto' }, { rack: 'malas' }, { rack: 'bau' }, { roof: 0 }, { roof: 2 }, { rack: 'bau', roof: 1, rear: 2 }] as Gear[] : [])];
      for (const g of options) {
        const l = partsOf(car(t, g));
        expect(l.slice(0, base.length)).toEqual(base);
        expect(l.length, t + JSON.stringify(g)).toBeGreaterThan(base.length + 5);
        for (const p of l) expect([p.x, p.y, p.z].every(Number.isFinite) && p.w > 0 && p.d > 0 && p.h > 0).toBe(true);
      }
      // O que vai atrás fica atrás; o que vai em cima não entra na lataria.
      const c = car(t), side = Math.sign(gearSize(car(t, { rear: 2 })).dy);
      for (const p of gearParts(car(t, { rear: 2 }))) expect(p.y * side).toBeGreaterThan(c.d / 2 - 32);
    }
  });
  it('divide o teto entre bagageiro e bicicletas', () => {
    expect(gearFit(car('carro'))!.roofBikes).toBe(3);
    expect(gearFit(car('carro', { rack: 'bau' }))!.roofBikes).toBe(1);
    expect(gearParts(car('carro', { rack: 'bau', roof: 3 }))).toEqual(gearParts(car('carro', { rack: 'bau', roof: 1 })));
    for (const t of GEARED.filter((k) => gearFit(car(k))!.roof)) expect(gearFit(car(t, { rack: 'bau' }))!.roofBikes, t).toBeGreaterThan(0);
  });
  it('conta na altura, no comprimento e na conferência da planta', () => {
    expect(gearSize(car('carro'))).toEqual({ h: 148, d: 430, dy: 0 });
    expect(gearSize(car('carro', { roof: 1 })).h).toBeGreaterThan(230);
    expect(gearSize(car('carro', { rear: 2 })).d).toBeGreaterThan(490);
    const c = car('carroHatch'), hit = () => checkFloor({ ...sampleHouse('x').floors[0], walls: [{ id: 'w', a: { x: -300, y: -230 }, b: { x: 300, y: -230 }, thickness: 15 }], openings: [], rooms: [], items: [c] }).some((k) => k.key === `parede:${c.id}`);
    expect(hit()).toBe(false);
    c.gear = { rear: 3 };
    expect(hit()).toBe(true);
  });
  it('acompanha a troca de modelo', () => {
    const i = car('carro', { rack: 'bau', rear: 1 });
    editFloor((f) => { f.items.push(i); });
    swapItem(i.id, 'carroSuv');
    expect(currentFloor(useEditor.getState()).items.find((k) => k.id === i.id)).toMatchObject({ type: 'carroSuv', gear: { rack: 'bau', rear: 1 } });
  });
});
