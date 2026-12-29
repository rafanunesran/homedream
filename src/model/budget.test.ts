import { describe, expect, it } from 'vitest';
import { budget } from './budget';
import { CATALOG } from './catalog';
import { MODS } from './kitchen';
import { BRIEF, generateHouse } from './generate';
import { itemPrice, MOD_PRICE, PRICED, ROOF_PRICE } from './prices';
import { ROOF_KINDS } from './roof';
import { newItem, sampleHouse } from './templates';
import { ROOF } from './types';

const row = (p: ReturnType<typeof sampleHouse>, key: string) => budget(p).rows.find((r) => r.key === key);

describe('estimativa de custo', () => {
  it('todo item do catálogo tem preço e lado, e não sobra preço sem item', () => {
    expect(CATALOG.filter((c) => !itemPrice(c).known).map((c) => c.type)).toEqual([]);
    const types = new Set(CATALOG.map((c) => c.type));
    expect(PRICED.filter((t) => !types.has(t))).toEqual([]);
    expect(PRICED.filter((t, i) => PRICED.indexOf(t) !== i)).toEqual([]);
    expect(ROOF_KINDS.filter((k) => ROOF_PRICE[k] === undefined)).toEqual([]);
    expect(Object.keys(MODS).filter((k) => !(k in MOD_PRICE))).toEqual([]);
    expect(itemPrice({ type: 'inventado', group: 'Sala', w: 100, d: 100, h: 100 }).price).toBeGreaterThan(0);
  });
  it('a casa de exemplo fica na faixa do mercado, em cada padrão', () => {
    const m2 = (level: 'simples' | 'medio' | 'alto') => { const p = sampleHouse('x'); p.floors[0].roof = { ...ROOF }; p.budget = { level }; const b = budget(p); return b.obra / b.built; };
    const [s, m, a] = [m2('simples'), m2('medio'), m2('alto')];
    expect(s).toBeGreaterThan(1700); expect(s).toBeLessThan(2400);
    expect(m).toBeGreaterThan(2100); expect(m).toBeLessThan(3100);
    expect(a).toBeGreaterThan(3200); expect(a).toBeLessThan(5500);
  });
  it('casas geradas, com um e dois andares', () => {
    for (const andares of [1, 2] as const) { const p = generateHouse('x', { ...BRIEF, andares, area: 100 * andares, garagem: true, varanda: true }), b = budget(p); expect(b.rows.every((r) => Number.isFinite(r.sum) && r.qty > 0)).toBe(true); expect(b.obra / b.built).toBeGreaterThan(1900); expect(b.obra / b.built).toBeLessThan(3300); }
  });
  it('separa obra de decoração, e a pessoa pode mudar de lado ou tirar', () => {
    const p = sampleHouse('x'), b = budget(p);
    expect([row(p, 'vaso')!.side, row(p, 'sofa3')!.side]).toEqual(['obra', 'decor']);
    expect(b.total).toBeCloseTo(b.obra + b.decor);
    p.budget = { side: { sofa3: 'obra', tv: 'fora' } };
    const c = budget(p), sofa = row(p, 'sofa3')!, tv = b.rows.find((r) => r.key === 'tv')!;
    expect(c.obra).toBeCloseTo(b.obra + sofa.sum); expect(c.decor).toBeCloseTo(b.decor - sofa.sum - tv.sum);
  });
  it('preço digitado vale mais que a estimativa, também quando é zero', () => {
    const p = sampleHouse('x'); p.prices = { sofa3: 5000, tv: 0 }; p.budget = { level: 'alto', uf: 'AC' };
    expect([row(p, 'sofa3')!.price, row(p, 'tv')!.price]).toEqual([5000, 0]);
  });
  it('o estado muda a obra e não os móveis', () => {
    const p = sampleHouse('x'), a = budget(p); p.budget = { uf: 'SC' }; const b = budget(p);
    expect(b.obra / a.obra).toBeCloseTo(2266.96 / 2101.3, 1); expect(b.decor).toBe(a.decor);
  });
  it('reforma não conta fundação, telhado nem parede que já existe', () => {
    const p = sampleHouse('x'); p.floors[0].items.push(newItem('tomada', 100, 100)); expect(row(p, 'tomada')!.price).toBe(0);
    p.budget = { work: 'reforma' }; const keys = budget(p).rows.map((r) => r.key);
    expect(keys.some((k) => /^(etapa|cobertura|parede):/.test(k))).toBe(false);
    expect(row(p, 'tomada')!.price).toBe(170);
    p.floors[0].walls[0].state = 'nova'; p.floors[0].walls[1].state = 'demolir';
    const k2 = budget(p).rows.map((r) => r.key); expect(k2).toContain('parede:15'); expect(k2).toContain('demolir');
  });
  it('planta vazia custa zero', () => { const p = sampleHouse('x'); Object.assign(p.floors[0], { walls: [], openings: [], items: [], rooms: [] }); expect(budget(p).total).toBe(0); });
});
