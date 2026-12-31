/**
 * Formas dos itens da caixa de desejos: instrumentos de corda e sopro e bicicletas penduradas ou estacionadas.
 * O lugar de cada um vem de catalog/desejos.ts; aqui ficam as malhas, em centímetros (y para cima, frente em +z).
 */
import { ShapeUtils, Vector2 } from 'three';
import type { Item } from '../../model/types';
import { itemDef } from '../../model/catalog';
import { WISHED, type Pose, type Spot } from '../../model/catalog/desejos';
import { cycle } from './cars';
import { SLIM, SPOKES } from './refine';
import { Brush, ink, lerp, norm, type Tone, type V } from './brush';
import { fit, form, type Piece } from './index';

const TAU = Math.PI * 2, STEEL = '#c3c9cd', IVORY = '#ece4d2', EBONY = '#2a1f1a', GOLD = '#d0a545', NOIR = '#1b1c1f';
type XY = [number, number];
/** Contorno fechado e suave pelos pontos, no sentido anti-horário. */
function loop(pts: XY[], n: number): XY[] {
  const k = pts.length, at = (i: number) => pts[((i % k) + k) % k], out: XY[] = [];
  for (let i = 0; i < k; i++) for (let s = 0; s < n; s++) { const f = s / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; out.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * f + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * f * f + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * f ** 3)) as XY); }
  return ShapeUtils.isClockWise(out.map(([x, y]) => new Vector2(x, y))) ? out.reverse() : out;
}
/** Metade direita, de baixo para cima, espelhada. */
const twin = (half: XY[]): XY[] => [...half, ...half.filter(([x]) => x > 0.01).reverse().map(([x, y]): XY => [-x, y])];
/** Chapa recortada em pé, com quina arredondada. */
function plank(b: Brush, l: XY[], z0: number, z1: number, soft: number, face: Tone, side: Tone, gloss = 0) {
  const n = l.length, out = l.map((_, i): XY => { const p = l[(i + n - 1) % n], q = l[(i + 1) % n], h = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / h, -(q[0] - p[0]) / h]; });
  const inner = l.map(([x, y], i): XY => [x - out[i][0] * soft, y - out[i][1] * soft]), tris = ShapeUtils.triangulateShape(inner.map(([x, y]) => new Vector2(x, y)), []);
  for (const s of [1, -1]) { const o = b.size, z = s > 0 ? z1 : z0; for (const [x, y] of inner) b.point([x, y, z], [0, 0, s], face, gloss); for (const [i, j, k] of tris) if (s > 0) b.tri(o + i, o + j, o + k); else b.tri(o + i, o + k, o + j); }
  const rings: [number, number, number][] = [[soft, z0, -1], [0, z0 + soft, 0], [0, z1 - soft, 0], [soft, z1, 1]], o = b.size;
  for (const [cut, z, lean] of rings) for (let i = 0; i <= n; i++) { const e = i % n; b.point([l[e][0] - out[e][0] * cut, l[e][1] - out[e][1] * cut, z], [out[e][0], out[e][1], lean], side, gloss); }
  for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) { const a = o + r * (n + 1) + i, c = a + n + 1; b.idx.push(a, a + 1, c + 1, a, c + 1, c); }
}
/** Anel chato virado para a frente. */
const disc = (b: Brush, x: number, y: number, z: number, r0: number, r1: number, tone: Tone, n = 28) => b.grid(n, 1, (u, v) => { const a = u * TAU, r = lerp(r1, r0, v); return [x + Math.cos(a) * r, y + Math.sin(a) * r, z]; }, () => tone);
/** Copia a malha `a` para `b` com outro lugar e direção. */
function put(b: Brush, a: Brush, f: (p: V) => V, at: V = [0, 0, 0], tone?: Tone) {
  const o = b.size;
  for (let i = 0; i < a.size; i++) { const p = f(a.pos.slice(i * 3, i * 3 + 3) as V), k = tone === undefined ? a.ink.slice(i * 4, i * 4 + 4) : ink(tone, 0.2); b.pos.push(p[0] + at[0], p[1] + at[1], p[2] + at[2]); b.nor.push(...norm(f(a.nor.slice(i * 3, i * 3 + 3) as V))); b.ink.push(...k); }
  for (const i of a.idx) b.idx.push(i + o);
}
/** Peça torneada deitada para a frente (de y para z). */
const ahead = ([x, y, z]: V): V => [x, -z, y];

/* ---------- Cordas ---------- */
interface Neck { bridge: number; nut: number; z: number; w0: number; w1: number; from: number; strings: number; wood: Tone; board: Tone; frets?: number; head: XY[]; headZ?: number; pegs: 'dois' | 'um'; pegTone?: Tone }
/** Braço, escala, trastes, mão, tarraxas e cordas. */
function neck(b: Brush, q: number, o: Neck) {
  const s = q < 1 ? 4 : 8, wide = (y: number) => lerp(o.w0, o.w1, Math.min(1, Math.max(0, (y - o.bridge) / (o.nut - o.bridge)))) / 2, top = Math.max(...o.head.map((p) => p[1]));
  b.grid(s, 6, (u, v) => { const y = lerp(o.from, o.nut + 2, v), a = Math.PI * (1 + u); return [Math.cos(a) * wide(y), y, o.z + Math.sin(a) * wide(y) * 0.8]; }, () => o.wood, 0.1);
  const low = o.from - (o.nut - o.from) * 0.22; b.block([0, (low + o.nut) / 2, o.z + 0.3], 2, o.nut - low, 0.7, 0.02, 2, o.board, ([x, y, z]) => [x * wide(y), y, z]);
  plank(b, o.head, o.z - 1.5, o.z, 0.25, o.wood, o.wood, 0.1);
  b.block([0, o.nut + 0.2, o.z + 0.55], o.w1, 0.5, 1.1, 0.1, 1, IVORY);
  const n = o.strings, at = (k: number, y: number) => (n < 2 ? 0 : (k / (n - 1) - 0.5) * 2 * wide(y) * 0.82), zs = o.z + 1.15, pegs: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const left = o.pegs === 'um' || k < n / 2, side = left ? -1 : 1, row = o.pegs === 'um' ? n - 1 - k : left ? n / 2 - 1 - k : k - n / 2, rows = o.pegs === 'um' ? n : n / 2, y = lerp(o.nut + (top - o.nut) * 0.26, o.nut + (top - o.nut) * 0.84, rows < 2 ? 0.5 : row / (rows - 1));
    const xs = o.head.filter((p) => Math.abs(p[1] - y) < (top - o.nut) * 0.14 && p[0] * side > 0).map((p) => Math.abs(p[0])), edge = xs.length ? Math.max(...xs) : wide(y); pegs.push([side * edge, y]);
    if (q === 1) b.tube([[at(k, o.bridge), o.bridge, zs], [at(k, o.nut), o.nut, zs - 0.2], [side * edge * 0.55, y, o.z + 0.5]], () => 0.07, () => '#d9dcdc', 3, 2, 0.4);
  }
  for (const [x, y] of pegs) { const d = Math.sign(x); b.tube([[x * 0.55, y, o.z - 0.7], [x + d * 1.5, y, o.z - 0.7]], () => 0.28, () => o.pegTone ?? STEEL, q < 1 ? 4 : 6, 1, 0.3); b.block([x + d * 2.1, y, o.z - 0.7], 1.6, 1.5, 0.8, 0.6, q < 1 ? 1 : 2, o.pegTone ?? IVORY); if (q === 1) b.tube([[x * 0.55, y, o.z], [x * 0.55, y, o.z + 0.7]], () => 0.35, () => STEEL, 6, 1, 0.3); }
  if (o.frets && q === 1) for (let k = 1; k <= o.frets; k++) { const y = o.nut - (o.nut - o.bridge) * (1 - 2 ** (-k / 12)); if (y < low) break; b.block([0, y, o.z + 0.68], wide(y) * 1.96, 0.2, 0.16, 0, 1, STEEL, undefined, 0.3); if ([3, 5, 7, 9, 12, 15].includes(k)) { const y1 = o.nut - (o.nut - o.bridge) * (1 - 2 ** (-(k - 0.5) / 12)); disc(b, 0, y1, o.z + 0.67, 0, 0.38, IVORY, 8); } }
}
const BOUT: XY[] = [[0, 0], [8, 0.5], [15.5, 4.2], [18.5, 12], [16.8, 20.5], [12.4, 27.5], [12.4, 33], [14.2, 38.5], [13, 44.4], [7.5, 47.6], [0, 48]];
const HEAD: XY[] = [[-2.7, -0.4], [2.7, -0.4], [3.6, 3.5], [3.8, 17], [1.9, 18.4], [0, 17.6], [-1.9, 18.4], [-3.8, 17], [-3.6, 3.5]];
/** Violão e cavaquinho: tampo claro com roseta, laterais escuras, cavalete e cordas. */
function acoustic(b: Brush, q: number, k: number, strings: number, side: Tone, topTone: Tone) {
  const S = (l: XY[]) => l.map(([x, y]): XY => [x * k, y * k]), l = S(loop(twin(BOUT), q < 1 ? 2 : 6)), D = k < 1 ? 6 : 9.5, n = q < 1 ? 12 : 32;
  plank(b, l, 0, D, 0.35, side, side, 0.2);
  // Tampo e filete em volta.
  plank(b, l.map(([x, y]): XY => [x * 0.985, y * 0.985 + 24 * k * 0.015]), D - 0.4, D + 0.12, 0.1, topTone, IVORY, 0.15);
  const hy = 31.5 * k, r = 4.9 * k; disc(b, 0, hy, D + 0.16, 0, r, '#1c1411', n); disc(b, 0, hy, D + 0.17, r, r * 1.08, EBONY, n); disc(b, 0, hy, D + 0.17, r * 1.16, r * 1.34, '#8c4b2b', n); disc(b, 0, hy, D + 0.17, r * 1.42, r * 1.48, EBONY, n);
  const bridge = 14 * k; b.block([0, bridge, D + 0.5], 17 * k, 2.8 * k, 0.9, 0.25, q < 1 ? 1 : 3, EBONY); b.block([0, bridge, D + 1.05], 7.4 * k, 0.4, 0.5, 0.1, 1, IVORY);
  const nut = k < 1 ? 49 : 79, h = k < 1 ? 0.72 : 1;
  neck(b, q, { bridge, nut, z: D + 0.2, w0: k < 1 ? 4.4 : 5.8, w1: k < 1 ? 3 : 4.6, from: 47.5 * k, strings, wood: side, board: EBONY, frets: 19, head: loop(HEAD, q < 1 ? 1 : 3).map(([x, y]): XY => [x * h, nut + y * h]), pegs: 'dois' });
}
const STRAT: XY[] = [[0, 0], [8, 0.6], [14.5, 5], [16.2, 12], [14, 18.5], [12.4, 24], [13.6, 31], [12.6, 36.6], [9.4, 38.2], [6.6, 34.4], [3.6, 31.6], [-3.4, 32.4], [-6.4, 36.8], [-9, 42], [-12.4, 42.6], [-14, 37], [-12.6, 28], [-12.2, 22], [-14.6, 15], [-15.6, 8], [-10, 1.4]];
const PADDLE: XY[] = [[-2.3, -0.6], [2.3, -0.6], [2.6, 2.6], [3.4, 7], [3.2, 14], [2.8, 17.4], [0.4, 18.4], [-2.4, 17.2], [-3.4, 13], [-3.6, 5], [-2.9, 2.4]];
/** Guitarra e baixo: corpo maciço com chifres, escudo, captadores, ponte e botões. */
function electric(b: Brush, q: number, bass: boolean, body: Tone) {
  const k = bass ? 1.1 : 1, l = loop(STRAT, q < 1 ? 2 : 5).map(([x, y]): XY => [x * k, y * k]), D = 4.4, Z = D + 0.05, maple = '#c99a5b', n = q < 1 ? 8 : 16;
  plank(b, l, 0, D, 0.9, body, body, bass ? 0.25 : 0);
  plank(b, loop([[-2, 13], [6, 10.5], [12, 11], [12.6, 15], [10.4, 20], [9.4, 25], [10, 31], [7.4, 32], [4, 29.4], [-4, 30], [-8, 33], [-10, 31], [-9.4, 24], [-6.4, 18]], q < 1 ? 1 : 4).map(([x, y]): XY => [x * k, y * k]), Z - 0.1, Z + 0.2, 0.05, bass ? '#2a2b2e' : '#f3efe4', bass ? '#2a2b2e' : '#d8d2c2', 0.1);
  for (const y of bass ? [17, 24] : [14, 19.5, 25]) { b.block([0, y * k, Z + 0.5], bass ? 9 : 8.2, bass ? 3 : 2.1, 0.8, 0.5, q < 1 ? 1 : 3, bass ? '#141516' : '#f8f6ef'); if (q === 1) for (let i = 0; i < (bass ? 4 : 6); i++) disc(b, (i - (bass ? 1.5 : 2.5)) * (bass ? 1.7 : 1.1), y * k, Z + 0.92, 0, 0.3, STEEL, 8); }
  const bridge = bass ? 8.5 : 9; b.block([0, bridge, Z + 0.4], bass ? 8.4 : 8, 4.4, 0.8, 0.12, q < 1 ? 1 : 2, STEEL, undefined, 0.35);
  for (const [x, y] of [[8.4, 17], [9.6, 13.4], [9.8, 9.6]]) { const t = new Brush(); t.lathe([[0.95, 0], [0.95, 0.6], [0.75, 1], [0.001, 1]], n); put(b, t, ahead, [x * k, y * k, Z + 0.1], bass ? STEEL : '#e9e4d6'); }
  const nut = bass ? 95 : 74; neck(b, q, { bridge: bridge + 1, nut, z: D + 0.4, w0: bass ? 6 : 5.4, w1: bass ? 4 : 4.2, from: 31 * k, strings: bass ? 4 : 6, wood: maple, board: bass ? '#3b241a' : '#d9b06f', frets: 21, head: loop(PADDLE, q < 1 ? 1 : 3).map(([x, y]): XY => [x * (bass ? 1.12 : 1), nut + y * (bass ? 1.12 : 1)]), pegs: 'um', pegTone: STEEL });
}
const VIOLIN: XY[] = [[0, 0], [5, 0.3], [9.2, 3], [10.4, 7.6], [9.3, 11.6], [8.7, 13.2], [6.6, 14.8], [5.6, 18], [6, 21.4], [7.6, 23.2], [8.3, 26], [7.9, 31], [4.8, 34.9], [0, 35.6]];
function violin(b: Brush, q: number) {
  const l = loop(twin(VIOLIN), q < 1 ? 2 : 5), D = 4, tone = '#9c4f22', n = q < 1 ? 6 : 12;
  plank(b, l, 0.4, D - 0.4, 0.3, '#7d3c1a', '#7d3c1a', 0.25);
  // Tampo abaulado, com filete escuro perto da borda.
  const N = l.length; b.grid(N, n, (u, v) => { const [x, y] = l[Math.round(u * N) % N], r = 1.03 * (1 - v), cy = 17; return [x * r, cy + (y - cy) * r, D - 0.4 + 1.3 * Math.sin(Math.min(1, v * 1.5) * Math.PI / 2)]; }, (_u, v) => (Math.abs(v - 1 / n) < 0.01 ? '#5a2a14' : tone), 0.3);
  for (const s of [-1, 1]) { b.tube([[s * 3.2, 19.8, D + 0.85], [s * 3.9, 19.2, D + 0.75], [s * 3.9, 17.4, D + 0.72], [s * 5, 14.6, D + 0.5], [s * 5.6, 13.6, D + 0.35]], () => 0.24, () => '#1d110b', 5, 12); b.ball([s * 3.2, 19.7, D + 0.85], 0.9, 0.9, 0.3, '#1d110b', 8); b.ball([s * 5.6, 13.6, D + 0.3], 1.1, 1.1, 0.3, '#1d110b', 8); }
  b.block([0, 16.4, D + 2], 4.2, 0.4, 2.6, 0.1, q < 1 ? 1 : 3, '#d8b07a', ([x, y, z]) => [x * lerp(1.1, 0.8, (z - D) / 3.4), y, z]);
  b.block([0, 6.4, D + 1.6], 4, 11, 0.7, 0.3, q < 1 ? 1 : 4, EBONY, ([x, y, z]) => [x * lerp(0.55, 1.1, y / 12), y, z]); b.ball([-5, 3.4, D + 1.4], 8.4, 7, 2, EBONY, 12, 0.2);
  const nut = 48.4, Z = D + 1.6; b.block([0, 37, Z], 1, 23.4, 0.8, 0.3, 2, EBONY, ([x, y, z]) => [x * lerp(4, 2.5, (y - 25) / 23.4), y, z]);
  b.grid(q < 1 ? 5 : 10, 4, (u, v) => { const a = Math.PI * (1 + u), y = lerp(34.4, nut + 1, v), r = lerp(1.7, 1.25, v); return [Math.cos(a) * r, y, Z + Math.sin(a) * r * 0.9]; }, () => tone, 0.2);
  b.block([0, nut + 3.6, Z - 1.1], 2.3, 7.6, 2, 0.3, 3, tone); 
  // Voluta.
  const roll: V[] = Array.from({ length: 14 }, (_, k) => { const a = -0.6 + k * 0.72, r = 2.1 * (1 - k / 16); return [0, nut + 8.6 + Math.sin(a) * r, Z - 1.4 - Math.cos(a) * r] as V; });
  b.tube(roll, (t) => 1.05 - t * 0.6, () => tone, q < 1 ? 5 : 9, q < 1 ? 12 : 36, 0.2);
  for (let k = 0; k < 4; k++) { const s = k % 2 ? 1 : -1, y = nut + 1.8 + k * 1.5; b.tube([[0, y, Z - 1], [s * 3.2, y, Z - 1]], () => 0.32, () => EBONY, 6, 1); b.ball([s * 4, y, Z - 1], 1.9, 1.3, 0.6, EBONY, 8); if (q === 1) { const x = (k - 1.5) * 0.62; b.tube([[x * 0.8, 11, D + 2.1], [x * 1.2, 16.4, D + 3.4], [x, nut, Z + 0.55]], () => 0.06, () => '#d9dcdc', 3, 2, 0.4); } }
}
/** Arco: vara fina, crina e talão. */
const bow = (b: Brush, q: number) => { b.tube([[0, 0, 1.4], [0.35, 25, 0.9], [0.35, 52, 0.9], [0, 73, 1.6]], (t) => lerp(0.45, 0.3, t), () => '#5b2a17', q < 1 ? 4 : 7, 10, 0.2); b.block([-0.9, 37, 1.4], 0.9, 68, 0.14, 0, 1, '#efe9da'); b.block([-0.5, 4.4, 1.4], 1.9, 4.6, 1.1, 0.2, 2, EBONY); b.block([-0.5, 72, 1.4], 1.6, 2.2, 0.8, 0.4, 2, '#5b2a17'); b.tube([[0, -1.4, 1.4], [0, 0.6, 1.4]], () => 0.5, () => STEEL, 8, 1, 0.3); };
/** Trompete deitado: campana para a direita. */
function trumpet(b: Brush, q: number) {
  const s = q < 1 ? 6 : 12, T = (p: V[], r = 0.6, n = 6, c: Tone = GOLD) => b.tube(p, () => r, () => c, s, n, 0.45), Z = 3, bell = new Brush();
  bell.lathe([[0.62, 0], [0.72, 6], [1, 11], [1.6, 15], [2.8, 18.4], [4.6, 20.4], [6.1, 21.2], [6.2, 21.4], [5.9, 21.4], [4.4, 20.6], [2.6, 18.5], [1.4, 15], [0.5, 11]], q < 1 ? 14 : 36, (k) => (k > 8 ? '#a8812f' : GOLD), [0, 0, 0], 1, 0.45); put(b, bell, ([x, y, z]) => [y, -x, z], [5, 9, Z]);
  T([[5, 9, Z], [-13, 9, Z]]); T([[-13, 9, Z], [-16.4, 8.4, Z], [-18, 5.5, Z], [-16.4, 2.6, Z], [-13, 2, Z]], 0.6, 14); T([[-13, 2, Z], [12, 2, Z]]); T([[12, 2, Z], [15.4, 2.6, Z + 0.5], [16.6, 5.4, Z + 1], [15.4, 8.2, Z + 1.6], [12, 8.8, Z + 2]], 0.6, 14); T([[12, 8.8, Z + 2], [-24, 8.8, Z + 2]], 0.5);
  T([[-24, 8.8, Z + 2], [-26.4, 8.8, Z + 2]], 0.75, 2, STEEL); T([[-26.4, 8.8, Z + 2], [-27.4, 8.8, Z + 2]], 1.2, 2, STEEL);
  for (let k = 0; k < 3; k++) { const x = -4.4 + k * 2.9; b.lathe([[0.001, 0], [1.15, 0], [1.25, 0.6], [1.25, 11.4], [1.1, 12], [0.35, 12], [0.35, 14], [0.95, 14.1], [0.95, 14.6], [0.001, 14.7]], q < 1 ? 8 : 16, () => GOLD, [x, -1.4, Z + 0.9], 1, 0.45); }
}
/** Flauta transversal: tubo prateado com chaves. */
function flute(b: Brush, q: number) {
  const n = q < 1 ? 6 : 12; b.tube([[-33, 0, 2], [33, 0, 2]], () => 0.95, () => STEEL, n, 2, 0.5); for (const x of [-33, -17, 22]) b.tube([[x, 0, 2], [x + 1.4, 0, 2]], () => 1.15, () => GOLD, n, 1, 0.4); b.ball([-24, 0.4, 2.9], 3.4, 1.9, 0.9, STEEL, 10, 0.5); b.tube([[-14, 0.9, 2.4], [30, 0.9, 2.4]], () => 0.22, () => STEEL, 5, 1, 0.5);
  for (let k = 0; k < 13; k++) { const t = new Brush(); t.lathe([[0.85, 0], [0.9, 0.3], [0.6, 0.45], [0.001, 0.4]], q < 1 ? 6 : 14); put(b, t, ahead, [-12 + k * 3 + (k > 5 ? 1.4 : 0), 0, 2.85], STEEL); }
}
/** Pandeiro virado para a frente: aro de madeira, pele e cinco pares de platinelas. */
function pandeiro(b: Brush, q: number) {
  const n = q < 1 ? 16 : 44, r = new Brush(), R = 13; r.lathe([[R - 0.7, 0], [R, 0], [R, 0], [R, 4.6], [R, 4.6], [R - 0.7, 4.6], [R - 0.7, 0]], n, () => '#a8682f', [0, 0, 0], 1, 0.15); put(b, r, ahead, [0, R, 0]);
  const e = new Brush(); e.lathe([[R - 0.4, 0], [R + 0.35, 0], [R + 0.35, 0.8], [R - 0.4, 0.8]], n); put(b, e, ahead, [0, R, 4], STEEL); disc(b, 0, R, 4.5, 0, R - 0.5, '#efe8d8', n); disc(b, 0, R, 4.52, 3.4, 3.7, '#2f6ea8', n); disc(b, 0, R, 0.4, 0, R - 0.7, '#d9d0bc', n);
  for (let k = 0; k < 5; k++) for (const z of [1.7, 2.6]) { const a = (k / 5) * TAU + 0.3; const t = new Brush(); t.lathe([[0.001, 0.12], [1, 0.14], [2.3, 0.02], [2.3, -0.06], [0.001, 0]], q < 1 ? 8 : 16); put(b, t, ahead, [Math.cos(a) * (R - 0.2), R + Math.sin(a) * (R - 0.2), z], GOLD); }
}

/* ---------- Bicicleta ---------- */
/** Bicicleta inteira, com as rodas, já virada para a posição em que fica. A de origem tem a frente em -z. */
const bicycle = (turn: (p: V) => V, at: V) => (b: Brush, q: number) => {
  const own = new Brush(), wheel = (draw: typeof SLIM, dia: number, thick: number, z: number, tone: Tone) => { const w = new Brush(); draw(w, q); put(own, w, ([x, y, e]) => [x * thick, y * dia, e * dia], [0, 33, z], tone); };
  cycle(own, 60, 170, 100, q); for (const z of [-51, 51]) { wheel(SLIM, 66, 4, z, NOIR); wheel(SPOKES, 57, 4.6, z, '#c9ced2'); }
  put(b, own, turn, at);
};
const DRAW: Record<Pose, (b: Brush, q: number) => void> = {
  violao: (b, q) => acoustic(b, q, 1, 6, '#7a3f22', 1), cavaquinho: (b, q) => acoustic(b, q, 0.62, 4, '#5b2c1a', '#e2b873'),
  guitarra: (b, q) => electric(b, q, false, 1), baixo: (b, q) => electric(b, q, true, '#24506b'), violino: violin, arco: bow, trompete: trumpet, flauta: flute, pandeiro,
  lado: bicycle(([x, y, z]) => [-z, y, x], [0, 0, 0]), frente: bicycle((p) => p, [0, 0, 0]), pe: bicycle(([x, y, z]) => [x, -z, y], [0, 85, -50]),
};

/** Formas do item, esticadas junto com ele. */
export function wished(i: Item): Piece[] {
  const def = itemDef(i.type), kx = i.w / def.w, ky = i.d / def.d, kz = i.h / def.h, side = i.flip ? -1 : 1;
  return WISHED[i.type].map((s: Spot) => { const p = fit(form(`desejo:${s.pose}`, 70, DRAW[s.pose]), s.c, kx, ky, kz, 'louca'); return { ...p, x: (p.x + s.x * kx) * side, y: p.y + s.y * ky, z: p.z + s.z * kz }; });
}
