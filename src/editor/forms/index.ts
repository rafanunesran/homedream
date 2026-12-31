/**
 * Modelos detalhados do 3D. A planta continua desenhada com as peças simples do catálogo; aqui, na hora de montar
 * a cena, cada item troca ou completa essas peças por formas esculpidas (plantas, bichos, pessoas, estofados, louças…).
 */
import type * as THREE from 'three';
import type { Item } from '../../model/types';
import { itemDef, solid } from '../../model/catalog';
import type { Part } from '../../model/catalog/parts';
import type { Finish } from '../surface';
import { partColor } from '../ItemSymbol';
import { Brush, dice, withFar } from './brush';
import { SCULPT } from '../../model/catalog/bichos';
import { animal } from './animals';
import { PEOPLE, person, props } from './people';
import { car, CARS } from './cars';
import { refine } from './refine';
import { wished } from './wished';
import { WISHED } from '../../model/catalog/desejos';
import { Bunch, GREENS, moita, PLANTS } from './plants';
import { PRINTED, spoolSide } from './printed';
import { AMBER } from '../../model/catalog/impressao';
import { GLASS, METAL } from '../../model/catalog/parts';

/** Peça do 3D: a do catálogo ou uma malha pronta, com o mesmo jeito de guardar lugar e tamanho. */
export interface Piece extends Part { geo?: THREE.BufferGeometry; finish?: Finish | 'vidro' }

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
    const hi = new Bunch(1), lo = new Bunch(0.25), p = PLANTS[type] ?? PRINTED[type]; p.gen(hi, w, h, d, dice(hash(type))); p.gen(lo, w, h, d, dice(hash(type)));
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

/** Miniatura do catálogo: bicho e pessoa com malha grossa, que fica pronta muito mais rápido e não se nota em 176 pontos. */
let rough = false;
export function sketch<T>(make: () => T): T { rough = true; try { return make(); } finally { rough = false; } }
/** Bichos genéricos do catálogo emprestam o corpo de uma raça. */
const ALIAS: Record<string, string> = { cachorro: 'caoCaramelo', gato: 'gatoBombaim' };
type Kept = { geo: THREE.BufferGeometry; rest: Part[] };
const zoo = new Map<string, Kept>();
/** Guarda os últimos usados: cada cor é outra malha. */
function keep(key: string, k: Kept) { zoo.delete(key); zoo.set(key, k); if (zoo.size > 90) zoo.delete(zoo.keys().next().value!); }
/** Bicho esculpido na cor pedida. Guarda os últimos, porque cada cor é outra malha. */
function creature(i: Item, parts: Part[]): Piece[] {
  const type = ALIAS[i.type] ?? i.type, own = SCULPT.get(type)!, hue = (c: string) => partColor(i, c), key = `${i.type}|${i.color}|${JSON.stringify(i.tint ?? '')}${rough ? '|mini' : ''}`;
  let k = zoo.get(key);
  if (!k) {
    const size = Math.max(...own.size), hi = animal(type, own.parts, size, hue, rough ? 0.6 : 1), geo = withFar(hi.b.geometry(), rough ? null : animal(type, own.parts, size, hue, 0.3).b.geometry(), 48);
    k = { geo, rest: hi.rest };
  }
  if (!rough) keep(key, k);
  const [W, D, H] = own.size, kx = i.w / W, ky = i.d / D, kz = i.h / H, p = fit(k.geo, '#ffffff', kx, ky, kz, /^(ave|galinha|peixe)/.test(type) ? 'pele' : /^(tartaruga|lagarto)/.test(type) ? 'escama' : /Sphynx|Skinny/.test(type) ? 'pele' : 'pelagem'), side = i.flip ? -1 : 1;
  void parts;
  return [{ ...p, x: p.x * side, y: p.y - own.my * ky, z: p.z - own.lo * kz }, ...k.rest.map((q) => ({ ...q, x: q.x * kx, w: q.w * kx, y: (q.y - own.my) * ky, d: q.d * ky, z: (q.z - own.lo) * kz, h: q.h * kz }))];
}

/** Pessoa na cor de roupa pedida, com a mesma guarda dos bichos. */
function folk(i: Item, parts: Part[]): Piece[] {
  const def = itemDef(i.type), hue = (c: string) => partColor(i, c), key = `${i.type}|${i.color}|${JSON.stringify(i.tint ?? '')}${rough ? '|mini' : ''}`;
  let k = zoo.get(key);
  if (!k) { const [hi, lo] = [1, 0.3].map((q) => { const b = new Brush(); person(b, def, hue('c'), hue, q); return b.geometry(); }), geo = withFar(hi, lo, 60); k = { geo, rest: [] }; }
  if (!rough) keep(key, k);
  const p = fit(k.geo, '#ffffff', i.w / def.w, i.d / def.d, i.h / def.h, 'pele');
  return [{ ...p, x: p.x * (i.flip ? -1 : 1) }, ...refine(i, props(i.type, parts))];
}

/** Esculturas e pelúcias feitas de bolas viram uma forma só. */
const MOULD: Record<string, Finish> = { elefante: 'pintura', buda: 'pintura', busto: 'louca', ursoPelucia: 'boucle' };
function statue(i: Item): Piece[] {
  const def = itemDef(i.type), hue = (c: string) => partColor(i, c), key = `${i.type}|${i.color}|${JSON.stringify(i.tint ?? '')}${rough ? '|mini' : ''}`;
  let k = zoo.get(key);
  if (!k) { const l = def.build(def.w, def.d, def.h).filter(solid), hi = animal(i.type, l, Math.max(def.w, def.d, def.h), hue, rough ? 0.6 : 1), geo = withFar(hi.b.geometry(), rough ? null : animal(i.type, l, Math.max(def.w, def.d, def.h), hue, 0.3).b.geometry(), 40); k = { geo, rest: hi.rest }; }
  if (!rough) keep(key, k);
  const p = fit(k.geo, '#ffffff', i.w / def.w, i.d / def.d, i.h / def.h, MOULD[i.type]);
  return [{ ...p, x: p.x * (i.flip ? -1 : 1) }];
}

/** Nestes, só a cor principal é plástico impresso: o resto é livro, tempero, celular, terra… */
const MIXED = /^feito3(Torcido|Ondas|Facetado|Vazado|Chao|Celular|Notebook|Livros|Temperos|Canetas|Fone|Controles|Chaves)$/;
/** Objeto impresso: a forma da receita no lugar das peças simples, com as linhas de camada no plástico. */
function print(i: Item, parts: Part[]): Piece[] {
  const def = itemDef(i.type), p = PRINTED[i.type], side = i.flip ? -1 : 1, rest = refine(i, p ? parts.filter((k) => !p.drop(k)) : parts).map((k) => (k.geo ? k : leafy(k, i.type)));
  const made = p ? bunch(i.type, def.w, def.d, def.h).map(([c, g]) => { const k = fit(g, c, i.w / def.w, i.d / def.d, i.h / def.h); return { ...k, x: k.x * side }; }) : [];
  return [...rest, ...made].map((k) => (k.finish || k.c === METAL || GREENS.has(k.c) || (k.c !== 'c' && k.c !== GLASS && MIXED.test(i.type)) ? k : { ...k, finish: k.c === GLASS ? 'vidro' : 'camadas' }));
}

export function detail(i: Item, parts: Part[]): Piece[] {
  // Bicicletas e instrumentos dos desejos: as peças simples só servem à planta.
  if (WISHED[i.type]) return [...refine(i, parts.filter((p) => p.as !== 'nada')).map((p) => (p.geo ? p : leafy(p, i.type))), ...wished(i)];
  if (/^feito3/.test(i.type)) return print(i, parts);
  // Carretéis com janelas e tampas transparentes das impressoras.
  if (/^imp3/.test(i.type)) return refine(i, parts).map((p) => { const s = p.geo ? null : spoolSide(p); return s ? { ...p, geo: form(s.key, 26, s.draw) } : p.c === GLASS || p.c === AMBER ? { ...p, finish: 'vidro' } : p.geo ? p : leafy(p, i.type); });
  if (SCULPT.has(ALIAS[i.type] ?? i.type)) return creature(i, parts);
  if (MOULD[i.type]) return statue(i);
  if (PEOPLE[i.type]) return folk(i, parts);
  const def = itemDef(i.type), plant = i.mod ? undefined : PLANTS[i.type];
  if (plant) {
    const drop = plant.drop ?? ((p) => GREENS.has(p.c)), side = i.flip ? -1 : 1;
    return [...parts.filter((p) => !drop(p)).map((p) => potted(p)), ...bunch(i.type, def.w, def.d, def.h).map(([c, g]) => { const k = fit(g, c, i.w / def.w, i.d / def.d, i.h / def.h, /^#(7a5a|a979|9a7b|7550|5b46|8a5a)/.test(c) ? 'madeira' : undefined); return { ...k, x: k.x * side }; })];
  }
  if (CARS.has(i.type) && !i.mod) { const n = def.build(i.w, i.d, i.h).filter(solid).length; parts = [...car(i, parts.slice(0, n)), ...parts.slice(n)]; }
  return refine(i, parts).map((p) => (p.geo ? p : leafy(p, i.type)));
}
/** Vaso com borda e boca aberta no lugar do cone cheio. */
function potted(p: Part): Piece {
  if (p.c !== 'c' || p.z > 0.1 && p.s !== 'taca' || !['taca', 'cilindro'].includes(p.s) || p.w < 9) return leafy(p);
  const k = p.s === 'taca' ? 0.33 : 0.46;
  return { ...p, geo: form(`cachepo${k}`, 40, (b, q) => { b.lathe([[0.01, 0], [k - 0.03, 0], [k, 0.03], [0.465, 0.8], [0.465, 0.8], [0.5, 0.815], [0.5, 0.985], [0.49, 1], [0.45, 1], [0.44, 0.985], [0.43, 0.82], [0.01, 0.82]], q < 1 ? 10 : 32); }) };
}
/** Bola verde vira moita de folhas; o resto fica como está. */
export function leafy(p: Piece, type = ''): Piece {
  if (p.s === 'esfera' && (GREENS.has(p.c) || type === 'guirlanda' && p.c === 'c') && Math.min(p.w, p.h) > 5 - (type === 'guirlanda' ? 3 : 0) && type !== 'papelParede') { const big = Math.max(p.w, p.h) > 70; return { ...p, geo: form(big ? 'copa' : 'moita', 60, (b, q) => moita(b, q, big)) }; }
  // Bola miúda (lâmpada de cordão, miçanga) não precisa de tantos lados.
  if (p.s === 'esfera' && !p.geo && Math.max(p.w, p.d, p.h) < (/^art/.test(type) ? 14 : 9)) return { ...p, geo: form('bolinha', 0, (b) => b.grid(14, 9, (u, v) => { const a = u * Math.PI * 2, t = v * Math.PI, r = Math.sin(t) * 0.5; return [Math.cos(a) * r, 0.5 - Math.cos(t) * 0.5, Math.sin(a) * r]; })) };
  // Lata, pote e carretel aos montes: menos lados, mesma silhueta.
  if (p.s === 'cilindro' && !p.geo && /^(art|ofi|imp3|feito3)/.test(type) && Math.max(p.w, p.d) < 9 && near(p.w, p.d)) return { ...p, geo: form('rolinho', 0, (b) => b.lathe([[0.001, 0], [0.47, 0], [0.47, 0], [0.5, 0.03], [0.5, 0.97], [0.47, 1], [0.47, 1], [0.001, 1]], 14)) };
  return p;
}
const near = (a: number, b: number) => Math.abs(a - b) < 0.1;
