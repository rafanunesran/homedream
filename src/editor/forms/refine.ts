/**
 * Detalhes dos móveis e aparelhos. Cada regra reconhece uma peça simples do catálogo pela forma, pela cor e pelo lugar
 * (puxador, livro, pé de mesa, encosto, torneira, cuba, queimador, roda…) e põe uma malha caprichada no lugar dela, na mesma medida.
 * As peças do catálogo não mudam, então a planta, as portas que abrem e os preços continuam iguais.
 */
import type { Item } from '../../model/types';
import { BLACK, DARK, GLASS, METAL, STONE, WATER, WHITE, WOOD, type Part } from '../../model/catalog/parts';
import { Brush, curve, lerp, norm, type Tone, type V } from './brush';
import { itemDef } from '../../model/catalog';
import { fit, form, type Piece } from './index';

type Draw = (b: Brush, q: number) => void;
const near = (a: number, b: number, e = 0.6) => Math.abs(a - b) < e, TIRE = '#1d1f21', TAU = Math.PI * 2;
const HARD = new Set([METAL, DARK, BLACK, WHITE, '#c9a24a', '#8d9499', '#5b6063', '#b9c4c9']);
/** Malha feita na medida em cm, guardada por medida arredondada. */
const sized = (key: string, dims: number[], step: number, far: number, draw: (b: Brush, q: number, d: number[]) => void) => { const d = dims.map((v) => Math.max(step, Math.round(v / step) * step)); return form(`${key}:${d.join('x')}`, far, (b, q) => draw(b, q, d)); };
const swap = (p: Part, geo: Piece['geo'], more: Partial<Piece> = {}): Piece => ({ ...p, geo, ...more });
/** Caixa macia escrita pelo canto de baixo: centro x e z, base y. */
const slab = (b: Brush, x: number, y: number, z: number, w: number, h: number, d: number, soft = 0.12, n = 3, tone: Tone = 1) => b.block([x, y + h / 2, z], w, h, d, soft, n, tone);

/* ---------- Peças comuns ---------- */
const HANDLE: Draw = (b, q) => { const s = q < 1 ? 5 : 10; b.tube([[0, 0, 0.55], [0, 1, 0.55]], () => 0.045, () => 1, s, 1); for (const y of [0.1, 0.9]) b.tube([[0, y, 0], [0, y, 0.55]], () => 0.035, () => 0.92, s, 1); };
const LEG: Draw = (b, q) => { const n = q < 1 ? 1 : 3; b.block([0, 0.5, 0], 1, 1, 1, 0.12, n, 1, ([x, y, z]) => { const k = lerp(0.62, 1, Math.min(1, Math.max(0, y) * 1.25)); return [x * k, y, z * k]; }); };
const BOOK: Draw = (b) => {
  // Capa com lombada arredondada, folhas claras para dentro e um filete dourado.
  b.block([0, 0.5, -0.02], 0.8, 0.965, 0.94, 0, 1, '#efe7d4');
  for (const s of [-1, 1]) b.block([s * 0.45, 0.5, 0], 0.1, 1, 1, 0, 1, 1);
  b.grid(5, 1, (u, v) => { const a = Math.PI * (1 - u); return [Math.cos(a) * 0.5, v, 0.46 + Math.sin(a) * 0.06]; }, () => 0.94);
  for (const y of [0.16, 0.8]) b.grid(5, 1, (u, v) => { const a = Math.PI * (1 - u); return [Math.cos(a) * 0.505, y + v * 0.03, 0.465 + Math.sin(a) * 0.063]; }, () => '#d6b872');
};
const KNOB: Draw = (b, q) => { const s = q < 1 ? 8 : 20; const r = new Brush(); r.lathe([[0.5, 0], [0.5, 0.3], [0.5, 0.3], [0.4, 0.34], [0.38, 0.9], [0.33, 1], [0.001, 1]], s); for (let i = 0; i < r.size; i++) { b.pos.push(r.pos[i * 3], r.pos[i * 3 + 2], r.pos[i * 3 + 1]); b.nor.push(r.nor[i * 3], r.nor[i * 3 + 2], r.nor[i * 3 + 1]); b.ink.push(...r.ink.slice(i * 4, i * 4 + 4)); } for (let i = 0; i < r.idx.length; i += 3) b.idx.push(r.idx[i], r.idx[i + 2], r.idx[i + 1]); b.block([0, 0.18, 0.99], 0.07, 0.36, 0.05, 0, 1, '#1b1c1e'); };
/** Encosto: dois montantes e ripas curvas. */
const BACK: Draw = (b, q) => {
  const n = q < 1 ? 2 : 6, bend = (x: number) => (1 - 4 * x * x) * -0.5;
  for (const s of [-1, 1]) b.block([s * 0.46, 0.5, 0], 0.08, 1, 0.9, 0.2, q < 1 ? 1 : 3);
  for (const [y, h] of [[0.16, 0.1], [0.42, 0.1], [0.68, 0.1], [0.92, 0.15]]) b.grid(n, 1, (u, v) => { const x = (u - 0.5) * 0.88; return [x, y + (v - 0.5) * h, 0.26 + bend(x)]; }).grid(n, 1, (u, v) => { const x = (0.5 - u) * 0.88; return [x, y + (v - 0.5) * h, -0.1 + bend(x)]; }).grid(n, 1, (u, v) => { const x = (u - 0.5) * 0.88; return [x, y + h / 2, lerp(0.26, -0.1, v) + bend(x)]; }).grid(n, 1, (u, v) => { const x = (0.5 - u) * 0.88; return [x, y - h / 2, lerp(0.26, -0.1, v) + bend(x)]; });
};
const SEAT: Draw = (b, q) => { const n = q < 1 ? 1 : 6; b.block([0, 0.5, 0], 1, 1, 1, 0.12, n, 1, ([x, y, z]) => [x, y > 0.8 ? y - 0.32 * Math.max(0, 1 - 5 * x * x) * Math.max(0, 1 - 4 * (z - 0.05) ** 2) : y, z]); };
/** Queimador com espalhador, tampa e grade de quatro braços. */
const BURNER: Draw = (b, q) => {
  const s = q < 1 ? 8 : 22; b.lathe([[0.36, 0], [0.36, 0.12], [0.3, 0.16], [0.24, 0.2], [0.24, 0.42], [0.2, 0.5], [0.001, 0.5]], s, (k) => (k > 3 ? '#26282b' : '#8d9499'));
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4, c = Math.cos(a), z = Math.sin(a); b.tube([[c * 0.62, 0, z * 0.62], [c * 0.62, 0.78, z * 0.62], [c * 0.5, 0.9, z * 0.5], [c * 0.14, 0.9, z * 0.14]], () => 0.035, () => '#1c1d20', q < 1 ? 3 : 6, q < 1 ? 3 : 9); }
  b.lathe([[0.6, 0.86], [0.645, 0.9], [0.6, 0.94], [0.565, 0.9], [0.6, 0.86]], s, () => '#1c1d20');
};
const SPINES = new Set(['#8c3b3b', '#2f5d73', '#d3b25a', '#59705a', '#e4e0d6']);
const TYRE: Draw = (b, q) => { const s = q < 1 ? 14 : 40, r = new Brush(); r.lathe([[0.31, -0.42], [0.44, -0.5], [0.485, -0.4], [0.5, -0.24], [0.5, -0.08], [0.482, -0.07], [0.482, 0.07], [0.5, 0.08], [0.5, 0.24], [0.485, 0.4], [0.44, 0.5], [0.31, 0.42]], s, (k) => (k === 5 || k === 6 ? 0.6 : 1), [0, 0, 0], 1, 0, (a, k) => (q === 1 && k > 1 && k < 10 ? 1 - 0.008 * (Math.sin(a * 60) > 0.3 ? 1 : 0) : 1)); turnX(b, r); };
export const SLIM: Draw = (b, q) => { const r = new Brush(); r.lathe([[0.44, -0.35], [0.46, -0.5], [0.485, -0.42], [0.5, 0], [0.485, 0.42], [0.46, 0.5], [0.44, 0.35], [0.44, -0.35]], q < 1 ? 14 : 40); turnX(b, r); };
/** Deita um torno: o eixo vai de y para x. */
function turnX(b: Brush, r: Brush) { const o = b.size; for (let i = 0; i < r.size; i++) { b.pos.push(r.pos[i * 3 + 1], r.pos[i * 3], r.pos[i * 3 + 2]); b.nor.push(r.nor[i * 3 + 1], r.nor[i * 3], r.nor[i * 3 + 2]); b.ink.push(...r.ink.slice(i * 4, i * 4 + 4)); } for (let i = 0; i < r.idx.length; i += 3) b.idx.push(o + r.idx[i], o + r.idx[i + 2], o + r.idx[i + 1]); }
/** Roda de liga com raios duplos, igual dos dois lados. */
const RIM: Draw = (b, q) => {
  const s = q < 1 ? 10 : 30, r = new Brush(); r.lathe([[0.5, -0.5], [0.46, -0.5], [0.42, -0.2], [0.4, 0.2], [0.42, 0.2], [0.46, 0.5], [0.5, 0.5]], s, (k) => (k === 2 || k === 3 ? 0.35 : 1)); r.lathe([[0.001, -0.12], [0.42, -0.12]], s, () => '#33383d'); r.lathe([[0.42, 0.12], [0.001, 0.12]], s, () => '#33383d'); turnX(b, r);
  for (const f of [-1, 1]) { for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU, c = Math.cos(a), z = Math.sin(a); b.block([0, 0, 0], 0.2, 1, 1, 0.1, q < 1 ? 1 : 2, 1, ([x, y, w]) => { const t = y + 0.5, e = w * lerp(0.13, 0.2, t), h = lerp(0.05, 0.44, t); return [x + f * lerp(0.38, 0.34, t), c * h - z * e, z * h + c * e]; }); } const t = new Brush(); t.lathe(f > 0 ? [[0.1, 0.3], [0.09, 0.48], [0.001, 0.5]] : [[0.001, -0.5], [0.09, -0.48], [0.1, -0.3]], 12, () => 0.8); turnX(b, t); }
};
export const SPOKES: Draw = (b, q) => {
  const s = q < 1 ? 12 : 36, r = new Brush(); r.lathe([[0.47, -0.3], [0.5, -0.4], [0.5, 0.4], [0.47, 0.3], [0.46, 0], [0.47, -0.3]], s); r.lathe([[0.001, -0.5], [0.05, -0.5], [0.05, 0.5], [0.001, 0.5]], 10); turnX(b, r);
  for (let k = 0; k < (q < 1 ? 8 : 24); k++) { const a = (k / (q < 1 ? 8 : 24)) * TAU, g = a + (k % 2 ? 0.35 : -0.35), e = k % 4 < 2 ? 0.4 : -0.4; b.tube([[e, Math.cos(g) * 0.05, Math.sin(g) * 0.05], [0, Math.cos(a) * 0.47, Math.sin(a) * 0.47]], () => 0.0035, () => 1, 3, 1); }
};
/** Cúpula aberta, com parede fina e forro claro. */
const shadeForm = (top: number, bottom: number) => form(`cupula:${top.toFixed(2)}:${bottom.toFixed(2)}`, 24, (b, q) => { const s = q < 1 ? 12 : 36; b.lathe([[bottom, 0], [bottom * 1.012, 0.02], [bottom * 1.012, 0.02], [top * 1.012, 0.98], [top, 1], [top, 1], [top * 0.965, 0.98], [bottom * 0.965, 0.02], [bottom, 0]], s, (k) => (k < 2 || k === 3 || k === 4 ? 0.9 : k > 5 ? 1.12 : 1)); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; b.tube([[0, 0.9, 0], [Math.cos(a) * top, 0.94, Math.sin(a) * top]], () => 0.008, () => '#6d7378', 4, 1); } });
const FLAME: Draw = (b, q) => { const s = q < 1 ? 5 : 12; b.lathe([[0.2, 0], [0.42, 0.12], [0.5, 0.26], [0.42, 0.45], [0.26, 0.66], [0.11, 0.86], [0.001, 1]], s, (k) => (['#d9471b', '#f07a1f', '#f79a2c', '#fbc04a', '#fdd873', '#ffe9a0', '#fff3c4'][k]), [0, 0, 0], 1, 0, (a, k) => 1 + 0.16 * Math.sin(a * 3 + k)); };
const LOG: Draw = (b, q) => { const r = new Brush(); r.lathe([[0.001, -0.5], [0.46, -0.5], [0.46, -0.5], [0.5, -0.3], [0.47, 0], [0.5, 0.3], [0.46, 0.5], [0.46, 0.5], [0.001, 0.5]], q < 1 ? 7 : 14, (k) => (k < 2 || k > 6 ? '#c79a63' : 0.7), [0, 0, 0], 1, 0, (a, k) => 1 + 0.05 * Math.sin(a * 5 + k)); turnX(b, r); };
/** Teclado: brancas separadas por riscos e pretas em grupos de duas e três. */
const KEYS: Draw = (b, q) => { const n = 52; slab(b, 0, 0, 0, 1, 0.8, 1, 0, 1, '#f4f1ea'); if (q < 1) return; for (let k = 0; k < n; k++) { const x = -0.5 + (k + 0.5) / n; if (k) slab(b, x - 0.5 / n, 0.7, 0, 0.0011, 0.12, 1, 0, 1, '#77736b'); if (![2, 6].includes(k % 7) && k < n - 1) slab(b, x + 0.5 / n, 0.7, -0.2, 0.011, 0.5, 0.6, 0.1, 1, '#141416'); } };
/** Porta redonda de lavadora: aro cromado, borracha e vidro abaulado. */
const HATCH: Draw = (b, q) => {
  const s = q < 1 ? 14 : 40, r = new Brush(); r.lathe([[0.5, 0], [0.5, 0.35], [0.47, 0.55], [0.4, 0.6], [0.385, 0.5], [0.385, 0.5], [0.36, 0.42], [0.35, 0.3], [0.35, 0.3], [0.3, 0.62], [0.2, 0.86], [0.1, 0.97], [0.001, 1]], s, (k) => (k < 5 ? '#c3c9cd' : k < 8 ? '#2a2c2f' : k < 10 ? '#3d4b57' : '#5a6b78'), [0, 0, 0], 1, 0);
  const o = b.size; for (let i = 0; i < r.size; i++) { b.pos.push(r.pos[i * 3], r.pos[i * 3 + 2], r.pos[i * 3 + 1]); b.nor.push(r.nor[i * 3], r.nor[i * 3 + 2], r.nor[i * 3 + 1]); const k = r.ink.slice(i * 4, i * 4 + 4); b.ink.push(k[0], k[1], k[2], -0.12); } for (let i = 0; i < r.idx.length; i += 3) b.idx.push(o + r.idx[i], o + r.idx[i + 2], o + r.idx[i + 1]);
  slab(b, 0.42, -0.09, 0.62, 0.08, 0.18, 0.22, 0.3, 2, '#e9ecee');
};
const STAR: Draw = (b, q) => { for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU, c = Math.cos(a), z = Math.sin(a); b.tube([[0, 0.9, 0], [c * 0.2, 0.85, z * 0.2], [c * 0.45, 0.56, z * 0.45]], (t) => 0.06 - 0.022 * t, () => 1, q < 1 ? 4 : 8, 4); for (const e of [-1, 1]) { const t = new Brush(); t.lathe([[0.001, -0.5], [0.45, -0.5], [0.5, 0], [0.45, 0.5], [0.001, 0.5]], q < 1 ? 6 : 12, () => '#1c1d20'); for (let i = 0; i < t.size; i++) { const x = t.pos[i * 3 + 1] * 0.03 + e * 0.022, y = t.pos[i * 3] * 0.42 + 0.22, d = t.pos[i * 3 + 2] * 0.1; t.pos.splice(i * 3, 3, c * 0.45 - z * x + c * d, y, z * 0.45 + c * x + z * d); const N: V = [t.nor[i * 3 + 1], t.nor[i * 3], t.nor[i * 3 + 2]]; t.nor.splice(i * 3, 3, -z * N[0] + c * N[2], N[1], c * N[0] + z * N[2]); } b.join(t); } } b.lathe([[0.07, 0.5], [0.09, 0.8], [0.06, 1], [0.001, 1]], 10); };

/** Tomada de três pinos: espelho sextavado rebaixado com os furos. */
const PLUG = (dye: boolean): Draw => (b) => { const hex = (r: number, a: number): [number, number] => { const s = Math.sin(a), c = Math.cos(a), k = 1 / Math.max(Math.abs(s), Math.abs(c) * 0.72 + Math.abs(s) * 0.42); return [c * r * k, s * r * k]; }; for (const [r0, z0, r1, z1, t] of [[0.5, 0, 0.5, 1, '#e8e6e0'], [0.5, 1, 0.43, 1, '#f3f2ee'], [0.43, 1, 0.4, 0.2, '#c9c6be'], [0.4, 0.2, 0.001, 0.2, '#e3e0d9']] as const) b.grid(30, 1, (u, v) => { const a = u * TAU, [x, y] = hex(lerp(r0, r1, v), a); return [x, y, lerp(z0, z1, v)]; }, () => (dye ? 1 : t)); for (const [x, y] of [[-0.2, 0.03], [0, -0.06], [0.2, 0.03]]) b.grid(12, 1, (u, v) => [x + Math.cos(u * TAU) * 0.055 * (1 - v * 0.99), y + Math.sin(u * TAU) * 0.055 * (1 - v * 0.99), 0.24], () => '#1b1c1e'); };
/** Tecla de interruptor, com um lado mais alto. */
const ROCKER: Draw = (b, q) => { b.block([0, 0.5, 0.3], 1, 1, 0.6, 0.04, 1, '#dedcd6'); b.block([0, 0.5, 0.5], 0.9, 0.92, 0.6, 0.08, q < 1 ? 1 : 3, '#f6f5f2', ([x, y, z]) => [x, y, z + (z > 0.5 ? (y - 0.5) * 0.5 : 0)]); };
/** Split: corpo arredondado, aleta de saída, linha da tampa e visor. */
const SPLIT: Draw = (b, q) => { const n = q < 1 ? 3 : 10, prof: [number, number][] = [[-0.5, 0.02], [-0.5, 1], [0.2, 1], [0.42, 0.93], [0.5, 0.75], [0.5, 0.42], [0.44, 0.22], [0.3, 0.06], [0.1, 0]]; for (let k = 0; k < prof.length; k++) { const [a, y0] = prof[k], [c, y1] = prof[(k + 1) % prof.length]; b.grid(1, k === 2 || k > 4 ? 2 : 1, (u, v) => [0.5 - u, lerp(y0, y1, v), lerp(a, c, v)], () => (k === 6 ? 0.55 : 1)); } for (const s of [-1, 1]) b.grid(n, 1, (u, v) => { const e = (s > 0 ? u : 1 - u) * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(e)), f = e - i; return [s * 0.5, lerp(lerp(prof[i][1], prof[i + 1][1], f), 0.5, v * 0.999), lerp(lerp(prof[i][0], prof[i + 1][0], f), 0, v * 0.999)]; }); b.block([0, 0.13, 0.4], 0.9, 0.02, 0.22, 0.1, 1, 0.9, ([x, y, z]) => [x, y + (z - 0.4) * 0.7, z]); b.block([0, 0.36, 0.49], 0.98, 0.008, 0.03, 0, 1, '#9aa1a6'); b.block([0.36, 0.56, 0.497], 0.05, 0.06, 0.01, 0, 1, '#bfe3ea'); };
/** Ventilador da condensadora: grade de aros e hélice atrás. */
const FAN: Draw = (b, q) => { const s = q < 1 ? 12 : 36, flat = (f: (r: Brush) => void, z: number, d: number) => { const r = new Brush(); f(r); const o = b.size; for (let i = 0; i < r.size; i++) { b.pos.push(r.pos[i * 3], r.pos[i * 3 + 2] + 0.5, z + r.pos[i * 3 + 1] * d); b.nor.push(r.nor[i * 3], r.nor[i * 3 + 2], r.nor[i * 3 + 1]); b.ink.push(...r.ink.slice(i * 4, i * 4 + 4)); } for (let i = 0; i < r.idx.length; i += 3) b.idx.push(o + r.idx[i], o + r.idx[i + 2], o + r.idx[i + 1]); }; flat((r) => r.lathe([[0.5, 0], [0.5, 0.3], [0.47, 0.35], [0.46, 0.02], [0.001, 0.02]], s, (k) => (k > 2 ? '#24282b' : '#d5d9db')), 0, 1); for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; b.grid(4, 4, (u, v) => { const r = lerp(0.08, 0.44, v), g = a + (u - 0.5) * lerp(0.7, 1.25, v); return [Math.cos(g) * r, 0.5 + Math.sin(g) * r, 0.1 + (u - 0.5) * 0.14]; }, () => '#59636a'); } for (const r of q < 1 ? [0.2, 0.4] : [0.08, 0.14, 0.2, 0.26, 0.32, 0.38, 0.44]) { const p: V[] = []; for (let k = 0; k <= 16; k++) p.push([Math.cos((k / 16) * TAU) * r, 0.5 + Math.sin((k / 16) * TAU) * r, 0.92]); b.tube(p, () => 0.006, () => '#c3c9cd', 4, s); } for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI; b.tube([[-Math.cos(a) * 0.47, 0.5 - Math.sin(a) * 0.47, 0.86], [Math.cos(a) * 0.47, 0.5 + Math.sin(a) * 0.47, 0.86]], () => 0.007, () => '#c3c9cd', 4, 1); } };

/** Busto de costura: quadril, cintura, peito, ombros e pescoço numa curva só. */
const TORSO: Draw = (b, q) => {
  const prof: [number, number, number][] = [[0.3, 0, 1], [0.4, 0.03, 1], [0.455, 0.14, 1], [0.45, 0.22, 1], [0.38, 0.34, 1], [0.315, 0.44, 1], [0.35, 0.54, 1.05], [0.41, 0.63, 1.16], [0.43, 0.7, 1.12], [0.47, 0.79, 0.86], [0.42, 0.84, 0.76], [0.24, 0.875, 0.72], [0.145, 0.91, 0.9], [0.14, 1, 0.9]];
  b.grid(q < 1 ? 14 : 40, q < 1 ? 13 : 39, (u, v) => { const p = curve(prof as V[], v), a = -u * TAU, z = Math.sin(a); return [Math.cos(a) * p[0], p[1], z * p[0] * p[2] * (z > 0 ? 1 : 0.86)]; }, (u) => (Math.min(u % 0.25, 0.25 - (u % 0.25)) < 0.006 ? 0.78 : 1));
};
/* ---------- Curvas do tamanho da peça ---------- */
/** Pano pregueado: `n` ondas ao longo da largura. */
const waves = (n: number) => form(`onda:${n}`, 70, (b, q) => { const m = n * (q < 1 ? 4 : 10), h = q < 1 ? 1 : 5, z = (u: number, v: number) => Math.sin(u * TAU * n) * 0.36 * (0.72 + 0.28 * v) + Math.sin(u * TAU * n * 0.37 + 1) * 0.1; b.grid(m, h, (u, v) => [u - 0.5, v, z(u, 1 - v) + 0.04], (u) => 0.9 + 0.12 * Math.sin(u * TAU * n)); b.grid(m, h, (u, v) => [0.5 - u, v, z(1 - u, 1 - v) - 0.04], (u) => 0.9 - 0.12 * Math.sin((1 - u) * TAU * n)); });
/** Torneira de bica alta, com alavanca e base. A bica vai para +z. */
const spout = (h: number, reach: number) => sized('bica', [h, reach], 2, 26, (b, q, [H, R]) => { const s = q < 1 ? 6 : 12, r = 1.15, k = Math.min(R / 2, H * 0.4); b.lathe([[2.6, 0], [2.6, 0.7], [1.7, 1.1], [1.5, 2.2]], s * 2); b.tube([[0, 0, 0], [0, H - k, 0], [0, H - k * 0.3, k * 0.25], [0, H, k], [0, H - k * 0.3, R - k * 0.25], [0, H - k * 0.95, R]], () => r, () => 1, s, q < 1 ? 8 : 22); b.lathe([[1.0, H - k * 1.02], [1.45, H - k * 1.02], [1.45, H - k * 0.8]], s, () => 0.8, [0, 0, R]); b.tube([[r, H * 0.3, 0], [r + 2.2, H * 0.3 + 0.6, 0], [r + 4.6, H * 0.3 + 2.4, 0]], (t) => 0.62 - 0.2 * t, () => 1, s, 4); });
/** Porta ou gaveta de moldura, com o meio rebaixado. */
const panel = (w: number, h: number) => sized('moldura', [w, h], 5, 40, (b, q, [W, H]) => {
  const m = Math.min(7, W * 0.2, H * 0.24), ring = (a: number, za: number, c: number, zc: number, t: Tone) => { const P = (k: number, i: number, z: number): V => { const x = W / 2 - i, y = H / 2 - i; return [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]][k % 4] as V; }; for (let k = 0; k < 4; k++) b.grid(1, 1, (u, v) => { const p = P(k, a, za), r = P(k + 1, a, za), e = P(k, c, zc), f = P(k + 1, c, zc); return [lerp(lerp(p[0], r[0], u), lerp(e[0], f[0], u), v), lerp(lerp(p[1], r[1], u), lerp(e[1], f[1], u), v), lerp(za, zc, v)]; }, () => t); };
  ring(0, 0, 0, 0.75, 0.9); ring(0, 0.75, 0.25, 1, 1); ring(0.25, 1, m, 1, 1); ring(m, 1, m + 0.7, 0.45, 0.82); if (q === 1) { ring(m + 0.7, 0.45, m + 2.4, 0.45, 0.96); ring(m + 2.4, 0.45, m + 3.6, 0.75, 1.03); }
  const e = q === 1 ? m + 3.6 : m + 0.7, z = q === 1 ? 0.75 : 0.45; b.grid(1, 1, (u, v) => [(u - 0.5) * (W - 2 * e), (v - 0.5) * (H - 2 * e), z]); b.grid(1, 1, (u, v) => [(0.5 - u) * W, (v - 0.5) * H, 0]);
});

/* ---------- Cubas ---------- */
interface Hole { x: number; y: number; z: number; w: number; d: number; round: boolean; deep: number }
/** Contorno do buraco: elipse ou retângulo de cantos redondos. */
const rimAt = (h: Pick<Hole, 'w' | 'd' | 'round'>, a: number, grow = 0): [number, number] => { const c = Math.cos(a), s = Math.sin(a), n = h.round ? 2 : 7, r = Math.pow(Math.abs(c) ** n + Math.abs(s) ** n, -1 / n); return [c * r * (h.w / 2 + grow), s * r * (h.d / 2 + grow)]; };
/** Bacia com borda, fundo curvo, ralo e, se for o caso, água. */
function bowl(h: Hole, c: string, water: string | null): Piece[] {
  const g = sized(`bacia${h.round ? 'O' : 'Q'}`, [h.w, h.d, h.deep], 1, 60, (b, q, [W, D, Z]) => {
    const n = q < 1 ? 16 : 44, H = { w: W, d: D, round: h.round }, prof: [number, number, Tone][] = [[1.1, 0.05, 1], [0.7, 0.55, 1.02], [0, 0.6, 1.02], [-0.6, 0.1, 0.96], [-1.2, -Z * 0.3, 0.88], [-2.2, -Z * 0.7, 0.8], [-Math.min(W, D) * 0.16, -Z * 0.94, 0.78], [-Math.min(W, D) * 0.45, -Z, 0.8]];
    b.grid(n, (prof.length - 1) * (q < 1 ? 1 : 2), (u, v) => { const t = v * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(t)), f = t - i, [x, y] = rimAt(H, -u * TAU, lerp(prof[i][0], prof[i + 1][0], f)); return [x, lerp(prof[i][1], prof[i + 1][1], f), y]; }, (_u, v) => prof[Math.round(v * (prof.length - 1))][2]);
    // Fundo: fecha o miolo, que numa cuba comprida sobra dos lados do ralo.
    b.grid(n, 1, (u, v) => { const [x, y] = rimAt(H, -u * TAU, -Math.min(W, D) * 0.45); return [x * (1 - v), -Z, y * (1 - v)]; }, () => 0.8);
    b.lathe([[2.2, -Z + 0.1], [1.7, -Z + 0.35], [0.4, -Z + 0.2], [0.001, -Z + 0.2]], 14, () => '#9aa1a6');
  });
  const l: Piece[] = [{ ...fit(g, c), x: h.x + fit(g, c).x, y: h.y + fit(g, c).y, z: h.z + fit(g, c).z }];
  if (water) { const s = form(`agua${h.round ? 'O' : 'Q'}`, 0, (b) => { b.grid(40, 1, (u, v) => { const [x, y] = rimAt({ w: 1, d: 1, round: h.round }, -u * TAU); return [x * v, 0, y * v]; }); }); l.push({ s: 'caixa', geo: s, finish: 'agua', c: water, x: h.x, y: h.y, z: h.z - Math.min(9, h.deep * 0.28), w: h.w - 2.6, d: h.d - 2.6, h: 0.01 }); }
  return l;
}
/** A mesma peça com a boca da cuba recortada em cima. */
function carved(p: Part, h: Hole): Piece {
  const g = form(`furo:${[p.s, p.w, p.d, p.h, h.x - p.x, h.y - p.y, h.w, h.d, h.round].map((v) => (typeof v === 'number' ? Math.round(v * 2) / 2 : v)).join('|')}`, 0, (b) => {
    const cx = h.x - p.x, cy = h.y - p.y, box = p.s === 'caixa', k0 = p.s === 'taca' ? 0.66 : p.s === 'cupula' ? 1 : 1, set = new Set<number>(); for (let k = 0; k < 64; k++) set.add((k / 64) * TAU);
    if (box) for (const sx of [-1, 1]) for (const sy of [-1, 1]) set.add((Math.atan2((sy * p.d) / 2 - cy, (sx * p.w) / 2 - cx) + TAU) % TAU);
    const A = [...set].sort((a, z) => a - z); A.push(A[0] + TAU);
    /** Borda de fora na direção `a`, vista do centro do buraco. */
    const edge = (a: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a); if (box) { const t = Math.min(c > 1e-6 ? (p.w / 2 - cx) / c : c < -1e-6 ? (-p.w / 2 - cx) / c : 1e9, s > 1e-6 ? (p.d / 2 - cy) / s : s < -1e-6 ? (-p.d / 2 - cy) / s : 1e9); return [cx + c * t, cy + s * t]; } const X = p.w / 2, Y = p.d / 2, q = (c / X) ** 2 + (s / Y) ** 2, m = 2 * ((cx * c) / (X * X) + (cy * s) / (Y * Y)), n = (cx / X) ** 2 + (cy / Y) ** 2 - 1, t = (-m + Math.sqrt(Math.max(0, m * m - 4 * q * n))) / (2 * q); return [cx + c * t, cy + s * t]; };
    for (let i = 0; i < A.length - 1; i++) {
      const hole = (a: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a), n = h.round ? 2 : 7, X = h.w / 2, Y = h.d / 2, r = Math.pow(Math.abs(c / X) ** n + Math.abs(s / Y) ** n, -1 / n); return [cx + c * r, cy + s * r]; }, [a, z] = [A[i], A[i + 1]], e = edge(a), f = edge(z), m = hole(a), n = hole(z), o = b.size, t = p.h, nn: V = norm([(e[1] - f[1]) * -1, 0, (e[0] - f[0])]), side = nn[0] * (e[0] + f[0]) + nn[2] * (e[1] + f[1]) < 0 ? [-nn[0], 0, -nn[2]] as V : nn;
      for (const q of [e, f, n, m]) b.point([q[0], t, q[1]], [0, 1, 0]); b.idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
      const w = b.size; for (const [q, y, k] of [[e, 0, k0], [f, 0, k0], [f, t, 1], [e, t, 1]] as const) { const v: V = box ? side : norm([q[0] / p.w ** 2, 0, q[1] / p.d ** 2]); b.point([q[0] * k, y, q[1] * k], v); } b.idx.push(w, w + 2, w + 1, w, w + 3, w + 2);
    }
  });
  return swap(p, g);
}

/* ---------- Vaso sanitário ---------- */
const PAN: Draw = (b, q) => {
  // Bacia em gota: larga na frente, estreita atrás, com o pé recuado.
  const n = q < 1 ? 16 : 40, egg = (a: number, w: number, d: number, off: number): [number, number] => { const s = Math.sin(a), c = Math.cos(a); return [c * w * (1 - 0.13 * -s * (s < 0 ? 1 : 0.2)), s * d + off]; }, prof: [number, number, number, number][] = [[0.3, 0.3, 0, -0.1], [0.3, 0.31, 0.06, -0.1], [0.26, 0.28, 0.24, -0.11], [0.29, 0.32, 0.46, -0.1], [0.4, 0.42, 0.68, -0.05], [0.485, 0.49, 0.88, 0], [0.5, 0.5, 0.95, 0], [0.49, 0.49, 1, 0]];
  b.grid(n, (prof.length - 1) * 3, (u, v) => { const p = curve(prof.map((e) => [e[0], e[2], e[1]] as V), v), o = curve(prof.map((e) => [e[3], 0, 0] as V), v)[0], [x, z] = egg(-u * TAU, p[0], p[2], o); return [x, p[1], z]; });
  b.grid(n, 1, (u, v) => { const [x, z] = egg(-u * TAU, 0.49 * (1 - v), 0.49 * (1 - v), 0); return [x, 1, z]; });
};
const LID: Draw = (b, q) => {
  const n = q < 1 ? 16 : 40, egg = (a: number, k: number): [number, number] => { const s = Math.sin(a), c = Math.cos(a); return [c * k * (1 - 0.13 * Math.max(0, -s)), Math.max(-0.93, s) * k]; };
  const prof: [number, number, Tone][] = [[0.47, 0, 0.7], [0.5, 0.06, 1], [0.5, 0.36, 1], [0.485, 0.4, 0.6], [0.485, 0.46, 0.6], [0.5, 0.5, 1], [0.5, 0.78, 1], [0.47, 0.93, 1], [0.3, 1, 1], [0.001, 1, 1]];
  const at = (v: number) => { const t = v * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(t)), f = t - i; return [lerp(prof[i][0], prof[i + 1][0], f), lerp(prof[i][1], prof[i + 1][1], f)]; };
  b.grid(n, prof.length - 1, (u, v) => { const [r, y] = at(v), [x, z] = egg(-u * TAU, r); return [x, y, z]; }, (_u, v) => prof[Math.round(v * (prof.length - 1))][2]);
  for (const s of [-1, 1]) b.lathe([[0.03, 0.2], [0.03, 0.9], [0.001, 0.95]], 8, () => '#aab1b6', [s * 0.16, 0, -0.46]);
};
const TANK: Draw = (b, q) => { const n = q < 1 ? 1 : 4; b.block([0, 0.45, -0.02], 0.94, 0.9, 0.92, 0.16, n, 1, ([x, y, z]) => [x * lerp(0.9, 1, y), y, z]); b.block([0, 0.95, 0], 1, 0.1, 1, 0.2, n); b.lathe([[0.07, 0.99], [0.07, 1.015], [0.06, 1.025], [0.001, 1.025]], q < 1 ? 8 : 18, () => '#b9c0c5', [0, 0, 0], 2.2); };

/* ---------- Regras ---------- */
const WET = /^(pia|lavatorio|cuba|gabinete|bancadaCuba|bancadaGourmet|ilhaPia|tanque(?!Areia)|banheira|bide|ofuro|hidromassagem|jacuzzi|lavaLoucasCuba|lavaPet|calhaUmida|lavanderia|trocador)/, POT = /^(vaso(Suspenso|CaixaAlta|Acessivel|Infantil|Inteligente|Monobloco|Preto)?|mictorioPiso)$/;
const CHAIRS = /^(cadeira(?!Esc|Gamer|Estofada|Suspensa|Rodas|Adirondack)|mesa(\d|Redonda|Oval|Copa|Infantil|GuardaSol|Bancos)|conjuntoMesa)/, FIRE = /lareira|fogueira|fogo|forno|churras|salamandra|braseiro/i, STOVE = /^(fogao(?!Lenha)|cooktop(?!Inducao|Domino)|ilhaCooktop)/, CARS = /^(carro|picape|van|trailer|motorhome|moto|quadriciclo|trator|kart|buggy)/;
const CLASSIC = /^(guardaRoupa(?!Espelho|Correr|PortaVidro)|comoda|buffet|cristaleira(?!Vidro|Industrial|Espelhada)|gabineteClassico|armarioLouca|estanteBiblioteca|trocador|paneleiro|penteadeira|criado$|secretaria|lareiraEstante|sapateira)/, LIGHTS = /^(lumin|abajur|pendente|lustre|arandela|espetoLuz|plafon|luz(?!Lava|Poste|Solar|Pedra|Spot|Tocha|Estrelas|Fume|Tambor))/;
const SEE = new Set(['#dfe7ea', GLASS, WATER, METAL, '#dfe6e8', '#cfc8ba', '#b9c4c9', '#8a5230', '#5b6063', '#4fb0c6']);

export function refine(i: Item, parts: Part[]): Piece[] {
  const t = i.type, out: Piece[] = [], skip = new Set<Part>(), front = Math.max(...parts.map((p) => p.y + p.d / 2)), swapped = new Map<Part, Piece>();
  // Cuba: abre a boca nas peças que ela atravessa e põe a bacia no lugar da lâmina.
  if (WET.test(t)) {
    const flat = parts.filter((p) => p.h <= 1.6 && p.w > 18 && p.d > 12 && !p.r && !p.tilt && SEE.has(p.c) && (p.s === 'caixa' || p.s === 'cilindro'));
    // Bancada com duas cubas: divide a peça entre elas, para cada metade ganhar a sua boca.
    const spots = [...new Set(flat.filter((f) => flat.some((q) => q !== f && near(q.w, f.w, 1) && near(q.d, f.d, 1))).map((f) => Math.round(f.x)))].sort((x, y) => x - y).filter((x, k, l) => !k || x - l[k - 1] > 20);
    if (spots.length > 1) parts = parts.flatMap((p) => {
      if (p.s !== 'caixa' || p.r || p.tilt || flat.includes(p) || !flat.some((f) => p.z < f.z + 1 && p.z + p.h > f.z - 16)) return [p];
      const cuts = spots.slice(1).map((x, k) => (x + spots[k]) / 2).filter((x) => spots.filter((e) => Math.abs(e - p.x) < p.w / 2).length > 1 && Math.abs(x - p.x) < p.w / 2), ends = [p.x - p.w / 2, ...cuts, p.x + p.w / 2];
      return cuts.length ? cuts.concat(0).map((_, k) => ({ ...p, x: (ends[k] + ends[k + 1]) / 2, w: ends[k + 1] - ends[k] })) : [p];
    });
    const done: Part[] = [];
    for (const f of flat) {
      if (done.some((q) => near(q.x, f.x, 4) && near(q.y, f.y, 6))) { skip.add(f); continue; }
      const under = parts.filter((p) => p !== f && !flat.includes(p) && !p.r && !p.tilt && p.z < f.z + 1 && p.z + p.h > f.z - 40 && Math.abs(p.x - f.x) < (p.w - f.w) / 2 + 1.5 && Math.abs(p.y - f.y) < (p.d - f.d) / 2 + 1.5 && ['caixa', 'cilindro', 'taca', 'cupula'].includes(p.s)), top = under.filter((p) => near(p.z + p.h, f.z, 2.6));
      if (!top.length) continue;
      const wet = flat.find((q) => q.c === WATER && near(q.x, f.x, 4) && near(q.y, f.y, 6)), z = Math.max(...top.map((p) => p.z + p.h)), floor = Math.min(...under.map((p) => p.z)), H: Hole = { x: f.x, y: f.y, z, w: f.w, d: f.d, round: f.s === 'cilindro', deep: Math.min(z - floor - 1, wet || /^banheira|ofuro|hidro|jacuzzi/.test(t) ? 42 : 16) };
      // Cuba de apoio termina em cima da bancada, sem furar o tampo.
      const cup = top.find((p) => p.s === 'taca'); if (cup) H.deep = Math.min(H.deep, cup.h - 1.6);
      if (H.deep < 2.5 || top.some((p) => swapped.has(p))) continue;
      for (const p of under) if (p.z + p.h > z - H.deep) { if (swapped.has(p) || p.w - f.w < 1 || p.d - f.d < 1) continue; swapped.set(p, carved(p, { ...H, w: f.w - 0.4, d: f.d - 0.4 })); }
      done.push(f); skip.add(f); out.push(...bowl(H, f.c === METAL ? METAL : top[0].c === 'c' ? 'c' : top[0].c === STONE ? METAL : top[0].c, wet ? WATER : null));
    }
    for (const p of parts) if (p.s === 'cilindro' && HARD.has(p.c) && p.w <= 4.5 && p.h >= 9 && p.h <= 45 && !skip.has(p)) {
      const arm = parts.find((q) => q.s === 'caixa' && q.c === p.c && q.w < 5 && near(q.x, p.x, 1.5) && near(q.z + q.h, p.z + p.h, 3) && q.d > 8), aside = !arm && Math.abs(p.x) > i.w * 0.35 && i.w > 100, g = spout(p.h, arm ? arm.d * 0.95 : 13), k = fit(g, p.c);
      if (arm) skip.add(arm); skip.add(p); const r = aside ? (p.x < 0 ? -90 : 90) : 0; out.push(r ? { ...k, r, x: p.x - Math.sign(p.x) * k.y + 0, y: p.y, z: p.z } : { ...k, x: p.x + k.x, y: p.y + k.y, z: p.z });
    }
  }
  if (POT.test(t)) {
    const seat = parts.filter((p) => p.s === 'cilindro' && p.w > 24 && p.d > 24 && p.h <= 4 && p.z > 15).sort((a, b) => a.z - b.z);
    if (seat.length) {
      const s = seat[0], z1 = s.z, mine = parts.filter((p) => p !== s && !seat.includes(p) && p.z + p.h <= z1 + 1.5 && Math.abs(p.x - s.x) < 4 && p.w <= s.w * 1.12 && p.y > s.y - s.d * 0.55 && p.w > 12 && p.h > 4), z0 = mine.length ? Math.min(...mine.map((p) => p.z)) : z1 - 30;
      if (mine.length) { mine.forEach((p) => skip.add(p)); seat.forEach((p) => skip.add(p)); out.push({ s: 'caixa', geo: form('bacia-vaso', 40, PAN), x: s.x, y: s.y, z: z0, w: s.w, d: s.d * 1.03, h: z1 - z0, c: 'c' }, { s: 'caixa', geo: form('assento-vaso', 30, LID), x: s.x, y: s.y, z: z1, w: s.w * 0.99, d: s.d, h: 4.4, c: s.c }); }
    }
    for (const p of parts) if (!skip.has(p) && p.s === 'caixa' && p.c === 'c' && p.w > 25 && p.h > 18 && p.h < 60 && p.z > 12 && p.d < 24) swapped.set(p, swap(p, form('caixa-vaso', 40, TANK)));
  }
  for (const p of parts) {
    if (skip.has(p)) continue;
    const s = (p as Piece).geo ? p : swapped.get(p); out.push(s ?? one(i, p, parts, front));
  }
  return out;
}
/** Uma peça só, reconhecida pela forma. */
function one(i: Item, p: Part, all: Part[], front: number): Piece {
  const t = i.type, decor = ['Decoração', 'Pet', 'Elétrica', 'Iluminação', 'Estrutura', 'Arte e ateliê', 'Oficina', 'Impressão 3D'].includes(itemDef(t).group), thin = Math.min(p.w, p.d), hard = HARD.has(p.c);
  if (p.s === 'caixa' && /^(skateBike|patinete|cortadorGrama|triciclo)/.test(t) && [p.w, p.d, p.h].filter((v) => v <= 6).length === 2) return { ...p, s: p.h > 6 ? 'cilindro' : p.d > 6 ? 'tuboY' : 'tuboX' };
  if (p.s === 'caixa' && /^(lavadora|secadora)$/.test(t) && p.c !== 'c' && p.d < 6 && p.h > 22 && p.w > 22) return swap(p, form('escotilha', 60, HATCH), { d: 6 });
  if (p.s === 'caixa' && !p.tilt) {
    // Puxadores: barra fina perto da frente.
    if (hard && !decor && p.d <= 4.5 && p.y + p.d / 2 > front - 6 && !p.r && !/^(tv|persiana|grade|portao|cerca|escada)/.test(t)) {
      if (p.w <= 3 && p.h >= 7 && p.h <= 70) return swap(p, sized('puxador', [p.h, p.w], 2, 12, (b, q, [h]) => stretch(b, HANDLE, q, h * 0.1, h, 2.6, 1.2)), { d: Math.max(p.d, 2.6), w: Math.max(1.1, p.w * 0.85), y: p.y - p.d / 2 + Math.max(p.d, 2.6) / 2 });
      if (p.h <= 3 && p.w >= 7 && p.w <= 90 && p.w > p.h * 3) return swap(p, sized('puxadorX', [p.w], 2, 12, (b, q, [w]) => { const v = new Brush(); stretch(v, HANDLE, q, w * 0.1, w, 2.6, 1.2); lay(b, v); }), { d: Math.max(p.d, 2.6), h: Math.max(1.1, p.h * 0.85), y: p.y - p.d / 2 + Math.max(p.d, 2.6) / 2 });
    }
    // Livros em pé nas prateleiras.
    if ((near(p.w, 4.4, 0.05) || (SPINES.has(p.c) && p.w < 9 && p.w > 2.5)) && p.h > 9 && p.h < 45 && p.d > 8 && p.d < 40) return swap(p, form('livro', 13, BOOK));
    if (near(p.d, 4.4, 0.05) && p.h > 9 && p.h < 45 && p.w > 8 && p.w < 40) return { ...swap(p, form('livro', 13, BOOK)), w: p.d, d: p.w, r: (p.x > 0 ? 90 : -90) + (p.r ?? 0) };
    // Cadeiras de madeira: assento escavado e encosto de ripas.
    if (CHAIRS.test(t) && !p.r) {
      const w = Math.max(p.w, p.d);
      if (near(thin, 4, 0.05) && p.h > 24 && p.h < 60 && w > 26 && w < 60 && p.z > 20) { const turn = p.w < p.d ? (all.some((q) => near(q.h, 5, 0.01) && near(q.y, p.y, 2) && q.x > p.x + 5 && q.x < p.x + 40) ? 270 : 90) : all.some((q) => near(q.h, 5, 0.01) && near(q.x, p.x, 2) && q.y < p.y - 5 && q.y > p.y - 40) ? 180 : 0; return { ...swap(p, form('encosto', 34, BACK)), w, d: 4.6, r: turn }; }
      if (near(p.h, 5, 0.01) && p.w > 26 && p.w < 60 && near(p.w, p.d, 14) && p.z > 20) return swap(p, form('assento', 30, SEAT));
    }
    // Pés de madeira afinam para baixo.
    if (p.z < 0.5 && p.h > 10 && p.h < 95 && thin >= 2.5 && Math.max(p.w, p.d) <= 9 && near(p.w, p.d, 0.5) && (p.c === WOOD || p.c === 'c') && !/^(pergolado|cerca|portao|playground|balanco|deck|gazebo|quiosque|carport|escada|pallet|varal|beliche|treliche|camaDossel|camaAlta|camaMontessori)/.test(t) && i.h < 130) return swap(p, form('pe', 16, LEG));
    if (/^(cortina|persianaTecido|dossel|voil)/.test(t) && p.h > 60 && p.w > 6 && p.d < 16 && !/Rolo|Romana|Bambu|Painel/.test(t)) return swap(p, waves(Math.max(1, Math.round(p.w / 11))), { d: Math.max(p.d, 6) });
    if (/^piano/.test(t) && p.c === WHITE && p.w > 80) return swap(p, form('teclas', 60, KEYS), { h: Math.max(p.h, 2) });
    if (CLASSIC.test(t) && near(p.d, 2, 0.05) && p.h > 12 && p.w > 16 && p.c !== GLASS && !p.r && p.y + p.d / 2 > front - 6 && p.w < 120) return swap(p, panel(p.w, p.h));
    if (FIRE.test(t) && p.c === '#e08a3c' && p.w > 20) return swap({ ...p, s: 'tuboX' }, form('lenha', 20, LOG));
  }
  if (/^tomada(?!Piso|Externa)/.test(t) && p.s === 'caixa' && p.c !== 'c' && p.w < 9) { const m = Math.min(p.w * 1.5, p.h * 1.15); const dye = p.c === '#c33a32' || p.c === '#2f6ea8'; return swap(p, form(dye ? 'plugueCor' : 'plugue', 12, PLUG(dye)), { w: m, h: m * 0.72, z: p.z + (p.h - m * 0.72) / 2, y: p.y + p.d / 2 }); }
  if (/^interruptor(?!Smart)/.test(t) && p.s === 'caixa' && p.c !== 'c') return swap(p, form('tecla', 12, ROCKER), { y: p.y + p.d / 2 });
  if (t === 'ar' && p.c === 'c' && p.w > 40) return swap(p, form('split', 40, SPLIT));
  if (t === 'condensadora' && p.s === 'caixa' && p.c !== 'c') return swap(p, form('ventoinha', 50, FAN), { d: 5, y: p.y + 2.5 });
  if (t === 'artManequim' && p.s === 'cupula') return swap(p, form('busto-costura', 50, TORSO));
  if (p.s === 'cone' && FIRE.test(t) && ['#e08a3c', '#f0cd5a', '#f7e6b8', '#f2e2b8'].includes(p.c)) return swap(p, form('chama', 16, FLAME));
  if (p.s === 'tuboX' && FIRE.test(t) && p.w > p.h * 2 && /^#(7a|8a|6b|a9|5b|4a)/.test(p.c)) return swap(p, form('lenha', 20, LOG));
  if (p.s === 'cupula' && LIGHTS.test(t) && p.h > 7 && p.w > 9) return swap(p, shadeForm(0.34, 0.5));
  if (p.s === 'cilindro' && LIGHTS.test(t) && p.c === 'c' && p.w > 16 && p.h > 10 && all.length > 1) return swap(p, shadeForm(0.5, 0.5));
  if (p.s === 'cilindro' && STOVE.test(t) && p.h <= 4 && p.w >= 10 && p.w <= 32 && p.z > 1 && p.z + p.h > i.h * 0.6) { const big = all.some((q) => q !== p && q.s === 'cilindro' && near(q.x, p.x, 1) && near(q.y, p.y, 1) && q.w > p.w && q.h <= 4); return big ? { ...p } : swap(p, form('queimador', 26, BURNER), { w: p.w * 1.08, d: p.d * 1.08, h: Math.max(3.4, p.h) }); }
  if (p.s === 'cilindro' && t === 'cadeiraEsc' && p.z < 4 && p.w > 30) return swap(p, form('estrela', 40, STAR), { z: 0, h: 13 });
  if (p.s === 'tuboY' && !decor && p.d <= 6 && p.w >= 2 && p.w <= 8 && p.y > front - 14) return swap(p, form('botao', 9, KNOB));
  if (p.s === 'tuboY' && p.d <= 8 && p.w > 22 && /^(lava|secadora|torreLav)/.test(t) && p.c !== WHITE) return swap(p, form('escotilha', 60, HATCH), { d: Math.max(p.d, 6), y: p.y - p.d / 2 + Math.max(p.d, 6) / 2 });
  if (p.s === 'tuboX' && p.c === TIRE && p.h >= 9 && p.w < p.h) return swap(p, p.w < p.h * 0.13 ? form('pneuFino', 40, SLIM) : form('pneu', 40, TYRE));
  if (p.s === 'tuboX' && p.h >= 9 && p.w < p.h * 0.8 && all.some((q) => q.c === TIRE && q.s === 'tuboX' && near(q.x, p.x, 1) && near(q.y, p.y, 1) && q.h > p.h)) return swap(p, p.h > 20 && p.w > 8 || CARS.test(t) ? form('liga', 34, RIM) : form('raios', 34, SPOKES));
  return p;
}
/** Desenha uma forma unitária em pé numa medida em cm. */
function stretch(b: Brush, f: Draw, q: number, unit: number, h: number, d: number, w: number) { void unit; const v = new Brush(); f(v, q); for (let k = 0; k < v.size; k++) { const [x, y, z] = v.pos.slice(k * 3, k * 3 + 3); b.pos.push((x / 0.09) * w, y * h, (z / 0.6) * d); b.nor.push(...v.nor.slice(k * 3, k * 3 + 3)); b.ink.push(...v.ink.slice(k * 4, k * 4 + 4)); } b.idx.push(...v.idx); }
/** Deita uma forma em pé: y vira x. */
function lay(b: Brush, v: Brush) { for (let k = 0; k < v.size; k++) { const [x, y, z] = v.pos.slice(k * 3, k * 3 + 3), [a, c, e] = v.nor.slice(k * 3, k * 3 + 3); b.pos.push(y, -x, z); b.nor.push(c, -a, e); b.ink.push(...v.ink.slice(k * 4, k * 4 + 4)); } b.idx.push(...v.idx); }
