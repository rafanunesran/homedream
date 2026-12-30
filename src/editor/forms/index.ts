/**
 * Modelos detalhados do 3D. A planta continua desenhada com as peças simples do catálogo; aqui, na hora de montar
 * a cena, cada item troca ou completa essas peças por formas esculpidas (plantas, bichos, pessoas, estofados, louças…).
 */
import type * as THREE from 'three';
import type { Item } from '../../model/types';
import { itemDef } from '../../model/catalog';
import type { Part } from '../../model/catalog/parts';
import type { Finish } from '../surface';
import { partColor } from '../ItemSymbol';
import { Brush, dice, withFar, type V } from './brush';
import { SCULPT } from '../../model/catalog/bichos';
import { animal } from './animals';
import { Bunch, florzinha, GREENS, moita, PLANTS } from './plants';

/** Peça do 3D: a do catálogo ou uma malha pronta, com o mesmo jeito de guardar lugar e tamanho. */
export interface Piece extends Part { geo?: THREE.BufferGeometry; finish?: Finish }

const made = new Map<string, THREE.BufferGeometry>();
/** Malha guardada pelo nome, com a versão simples para longe. */
export function form(key: string, far: number, draw: (b: Brush, q: number) => void) {
  let g = made.get(key);
  if (!g) { const a = new Brush(), z = new Brush(); draw(a, 1); if (far) draw(z, 0.25); made.set(key, (g = withFar(a.geometry(), far ? z.geometry() : null, far))); }
  return g;
}
const sets = new Map<string, [string, THREE.BufferGeometry][]>();
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;
/** Conjunto de malhas de um item, uma por cor, na medida padrão dele. */
function bunch(type: string, w: number, d: number, h: number) {
  let l = sets.get(type);
  if (!l) {
    const hi = new Bunch(1), lo = new Bunch(0.25), p = PLANTS[type]; p.gen(hi, w, h, d, dice(hash(type))); p.gen(lo, w, h, d, dice(hash(type)));
    l = [...hi.by].map(([c, b]) => { const z = lo.by.get(c); return [c, withFar(b.geometry(), z?.size ? z.geometry() : null, 85)] as [string, THREE.BufferGeometry]; });
    sets.set(type, l);
  }
  return l;
}
/** Peça para uma malha feita na medida `w0 × d0 × h0`, esticada para a do item. */
export function fit(geo: THREE.BufferGeometry, c: string, kx = 1, ky = 1, kz = 1, finish?: Finish): Piece {
  const [w, h, d] = geo.userData.size as number[], [x, y, z] = geo.userData.mid as number[];
  return { s: 'caixa', geo, c, finish, x: x * kx, y: z * ky, z: (y - h / 2) * kz, w: w * kx, d: d * ky, h: h * kz };
}

/** Bichos genéricos do catálogo emprestam o corpo de uma raça. */
const ALIAS: Record<string, string> = { cachorro: 'caoCaramelo', gato: 'gatoBombaim' };
const zoo = new Map<string, { geo: THREE.BufferGeometry; rest: Part[]; at: V }>();
/** Bicho esculpido na cor pedida. Guarda os últimos, porque cada cor é outra malha. */
function creature(i: Item, parts: Part[]): Piece[] {
  const type = ALIAS[i.type] ?? i.type, own = SCULPT.get(type)!, hue = (c: string) => partColor(i, c), key = `${i.type}|${i.color}|${JSON.stringify(i.tint ?? '')}`;
  let k = zoo.get(key);
  if (k) zoo.delete(key);
  else {
    const size = Math.max(...own.size), hi = animal(type, own.parts, size, hue, 1), lo = animal(type, own.parts, size, hue, 0.3), geo = withFar(hi.b.geometry(), lo.b.geometry(), 48);
    k = { geo, rest: hi.rest, at: geo.userData.mid as V };
  }
  zoo.set(key, k);
  if (zoo.size > 90) zoo.delete(zoo.keys().next().value!);
  const [W, D, H] = own.size, kx = i.w / W, ky = i.d / D, kz = i.h / H, p = fit(k.geo, '#ffffff', kx, ky, kz, /^(ave|galinha|peixe)/.test(type) ? 'pele' : /^(tartaruga|lagarto)/.test(type) ? 'escama' : /Sphynx|Skinny/.test(type) ? 'pele' : 'pelagem'), side = i.flip ? -1 : 1;
  void parts;
  return [{ ...p, x: p.x * side, y: p.y - own.my * ky, z: p.z - own.lo * kz }, ...k.rest.map((q) => ({ ...q, x: q.x * kx, w: q.w * kx, y: (q.y - own.my) * ky, d: q.d * ky, z: (q.z - own.lo) * kz, h: q.h * kz }))];
}

export function detail(i: Item, parts: Part[]): Piece[] {
  if (SCULPT.has(ALIAS[i.type] ?? i.type)) return creature(i, parts);
  const def = itemDef(i.type), plant = i.mod ? undefined : PLANTS[i.type];
  if (plant) {
    const drop = plant.drop ?? ((p) => GREENS.has(p.c)), side = i.flip ? -1 : 1;
    return [...parts.filter((p) => !drop(p)).map((p) => potted(p)), ...bunch(i.type, def.w, def.d, def.h).map(([c, g]) => { const k = fit(g, c, i.w / def.w, i.d / def.d, i.h / def.h, /^#(7a5a|a979|9a7b|7550|5b46|8a5a)/.test(c) ? 'madeira' : undefined); return { ...k, x: k.x * side }; })];
  }
  return parts.map((p) => leafy(p));
}
/** Vaso com borda e boca aberta no lugar do cone cheio. */
function potted(p: Part): Piece {
  if (p.c !== 'c' || p.z > 0.1 && p.s !== 'taca' || !['taca', 'cilindro'].includes(p.s) || p.w < 9) return leafy(p);
  const k = p.s === 'taca' ? 0.33 : 0.46;
  return { ...p, geo: form(`cachepo${k}`, 40, (b, q) => { b.lathe([[0.01, 0], [k - 0.03, 0], [k, 0.03], [0.465, 0.8], [0.465, 0.8], [0.5, 0.815], [0.5, 0.985], [0.49, 1], [0.45, 1], [0.44, 0.985], [0.43, 0.82], [0.01, 0.82]], q < 1 ? 10 : 32); }) };
}
/** Bola verde vira moita de folhas; o resto fica como está. */
function leafy(p: Part): Piece {
  if (p.s === 'esfera' && GREENS.has(p.c) && Math.min(p.w, p.h) > 5) { const big = Math.max(p.w, p.h) > 70; return { ...p, geo: form(big ? 'copa' : 'moita', 60, (b, q) => moita(b, q, big)) }; }
  return p;
}
void florzinha;
