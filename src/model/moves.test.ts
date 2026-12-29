import { describe, expect, it } from 'vitest';
import { CATALOG, itemDef, partsOf } from './catalog';
import { newItem } from './templates';
import { ajar, isOpen, opened, RULED, toggled } from './moves';
import { MODS } from './kitchen';
import type { Item, ModKind } from './types';

const make = (type: string, more: Partial<Item> = {}): Item => ({ ...newItem(type, 0, 0), id: 'x', ...more });

describe('abrir e fechar', () => {
  it('toda regra é de um item que existe e tem folhas', () => {
    const types = new Set(CATALOG.map((c) => c.type));
    expect(RULED.filter((t) => !types.has(t))).toEqual([]);
    expect(RULED.filter((t) => !opened(make(t))?.leaves.length)).toEqual([]);
  });
  it('fechado, nenhuma peça some nem se repete', () => {
    // Estes são redesenhados para fechar, e a conta de peças muda.
    const redrawn = ['cristaleiraCanto', 'gabineteRipado', 'lavaLoucasAberta'];
    for (const t of RULED.filter((k) => !redrawn.includes(k))) {
      const i = make(t), o = opened(i)!;
      expect([t, o.fixed.length + o.leaves.reduce((n, l) => n + l.parts.length, 0)]).toEqual([t, partsOf(i).length]);
    }
  });
  it('aguenta outros tamanhos e espelhado', () => {
    for (const t of RULED) for (const k of [0.3, 0.6, 1.6]) {
      const c = itemDef(t), o = opened(make(t, { w: c.w * k, d: c.d * k, h: c.h * k, flip: true }));
      for (const p of [...(o?.hollow ?? []), ...(o?.leaves ?? []).flatMap((l) => l.inside)]) expect([t, [p.x, p.y, p.z, p.w, p.d, p.h].every(Number.isFinite), p.w > 0 && p.d > 0 && p.h > 0]).toEqual([t, true, true]);
    }
  });
  it('cada eletro abre do seu jeito', () => {
    const kinds = (t: string) => opened(make(t))!.leaves.map((l) => l.kind).join(' ');
    expect(kinds('fogao')).toBe('baixo');
    expect(kinds('geladeira')).toBe('porta porta');
    expect(kinds('geladeiraFrench')).toBe('porta porta gaveta gaveta');
    expect(kinds('comoda')).toBe('gaveta gaveta gaveta gaveta');
    expect(kinds('guardaRoupaCorrer')).toBe('corre corre corre');
    expect(kinds('aereoBasculante')).toBe('cima');
    expect(kinds('freezerHorizontal')).toBe('tampa tampa');
    expect(kinds('lavadora')).toBe('porta');
  });
  it('módulos da cozinha planejada', () => {
    const n = (kind: ModKind) => opened(make('planejado', { w: MODS[kind].w, d: 60, h: MODS[kind].high ? 75 : ['torre', 'geladeira'].includes(kind) ? 220 : 90, mod: { kind } }))?.leaves.length ?? 0;
    expect([n('porta'), n('gavetas'), n('forno'), n('geladeira'), n('lavaLoucas'), n('aereoVidro'), n('aberto')]).toEqual([2, 3, 1, 2, 1, 2, 0]);
  });
  it('abre uma folha, o móvel todo e fecha', () => {
    let i = make('guardaRoupa');
    i = { ...i, ...toggled(i, 2) }; expect(i.open).toEqual([2]);
    i = { ...i, ...toggled(i, 0) }; expect(i.open).toEqual([0, 2]);
    i = { ...i, ...toggled(i) }; expect(isOpen(i)).toBe(false);
    i = { ...i, ...toggled(i) }; expect(i.open).toEqual([0, 1, 2, 3]);
    const m = make('planejado', { w: 80, d: 60, h: 90, mod: { kind: 'porta', open: 0.5 } });
    expect(ajar(m, 1)).toBe(0.5);
    expect(toggled(m, 1)).toEqual({ open: [0], mod: { kind: 'porta', open: undefined } });
  });
  it('armários em L abrem dos dois lados, também espelhados', () => {
    for (const flip of [undefined, true]) for (const i of [{ ...make('balcaoCanto'), flip }, { ...make('planejado'), w: 90, d: 90, h: 90, mod: { kind: 'canto' as const }, flip }]) {
      const l = opened(i)!.leaves;
      expect(l.map((m) => m.kind)).toEqual(['porta', 'porta']);
      // A primeira porta gira no canto de fora da frente; a segunda, no fim da lateral.
      expect(Math.sign(l[0].at[0])).toBe(flip ? -1 : 1);
      expect(l[1].at[1]).toBeGreaterThan(40);
    }
  });
  it('itens desenhados abertos começam abertos, fecham e abrem de novo', () => {
    let i = make('lavaLoucasAberta');
    expect(isOpen(i)).toBe(true);
    i = { ...i, ...toggled(i) }; expect([isOpen(i), ajar(i, 0)]).toEqual([false, 0]);
    i = { ...i, ...toggled(i, 0) }; expect([isOpen(i), ajar(i, 0)]).toEqual([true, 1]);
  });
});
