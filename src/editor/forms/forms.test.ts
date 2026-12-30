import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { CATALOG, partsOf } from '../../model/catalog';
import { SCULPT } from '../../model/catalog/bichos';
import { newItem } from '../../model/templates';
import { detail, sketch, type Piece } from './index';

const tris = (g?: THREE.BufferGeometry) => (g ? (g.index?.count ?? g.attributes.position.count) / 3 : 12);
/** Confere números válidos em todas as peças e devolve quantos triângulos o item tem. */
function check(type: string, l: Piece[], seen: Set<THREE.BufferGeometry>) {
  expect(l.length, type).toBeGreaterThan(0);
  for (const p of l) {
    for (const v of [p.x, p.y, p.z, p.w, p.d, p.h]) expect(Number.isFinite(v), type).toBe(true);
    if (!p.geo || seen.has(p.geo)) continue;
    seen.add(p.geo);
    for (const k of ['position', 'normal', 'hdC']) { const a = p.geo.attributes[k]; for (let i = 0; i < a.count; i += 7) if (!Number.isFinite(a.getX(i) + a.getY(i) + a.getZ(i))) throw new Error(`${type}: ${k} inválido`); }
  }
  return l.reduce((s, p) => s + tris(p.geo), 0);
}

describe('modelos detalhados', () => {
  it('monta todos os itens do catálogo sem número inválido nem malha pesada demais', () => {
    const seen = new Set<THREE.BufferGeometry>(), heavy: string[] = [];
    for (const c of CATALOG) if (!SCULPT.has(c.type)) { const i = newItem(c.type, 0, 0), n = check(c.type, detail(i, partsOf(i)), seen); if (n > 60000) heavy.push(`${c.type} ${Math.round(n)}`); }
    expect(heavy).toEqual([]);
  }, 90000);
  it('esculpe os bichos perto da medida do catálogo', () => {
    const seen = new Set<THREE.BufferGeometry>();
    for (const type of SCULPT.keys()) {
      const i = newItem(type, 0, 0), l = sketch(() => detail(i, partsOf(i)));
      expect(check(type, l, seen), type).toBeLessThan(30000);
      // Com aquário ou poleiro, a altura do item conta tudo.
      const tall = Math.max(...l.map((p) => p.z + p.h)) / i.h; expect(tall, type).toBeGreaterThan(0.8); expect(tall, type).toBeLessThan(1.25);
    }
  }, 90000);
  it('estica a planta junto com o item e reaproveita a mesma malha', () => {
    const a = newItem('costelaAdao', 0, 0), b = { ...a, h: a.h * 2 }, A = detail(a, partsOf(a)), B = detail(b, partsOf(b)), top = (l: Piece[]) => Math.max(...l.filter((p) => p.geo).map((p) => p.z + p.h));
    expect(top(B) / top(A)).toBeCloseTo(2, 1);
    expect(B.at(-1)!.geo).toBe(A.at(-1)!.geo);
  });
});
