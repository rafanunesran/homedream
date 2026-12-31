/**
 * Escultura: junta elipsoides e cones numa pele só, sem emendas (campo de distância), e a transforma em malha.
 * Cada ponto da pele recebe a cor da parte mais próxima e, por cima, as manchas da pelagem.
 */
import { Brush, ink, lerp, norm, type Tone, type V } from './brush';

/** Cone de pontas redondas de `a` até `b`, achatado por `sq`. As medidas são do bicho: x para o lado, y para a frente, z para cima. */
export interface Prim { a: V; b: V; ra: number; rb: number; sq?: V; /** Raio da mistura com o resto. */ k: number; /** Cava em vez de somar. Vale para as peças que vêm antes dela. */ cut?: boolean; c: Tone; /** Giro no piso e inclinação, para peças soltas do catálogo. */ rot?: [number, number] }
/** Devolve a força da mancha, de 0 a 1. */
export interface Paint { at: (p: V, n: V) => number; c: string }

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const step = smooth;
const fract = (v: number) => v - Math.floor(v), hash = (x: number, y: number, z: number) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
export function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (v: number) => v * v * (3 - 2 * v), f = s(x - i), g = s(y - j), h = s(z - k), c = (a: number, b: number, d: number) => hash(i + a, j + b, k + d);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), f), lerp(c(0, 1, 0), c(1, 1, 0), f), g), lerp(lerp(c(0, 0, 1), c(1, 0, 1), f), lerp(c(0, 1, 1), c(1, 1, 1), f), g), h);
}
/** Distância de um ponto à peça. */
export function far(p: Prim, x: number, y: number, z: number) {
  let sx = 1, sy = 1, sz = 1;
  let dx = x - p.a[0], dy = y - p.a[1], dz = z - p.a[2];
  if (p.rot) {
    // Desfaz o giro no piso e depois a inclinação, em volta do meio da peça.
    const cx = (p.b[0] - p.a[0]) / 2, cy = (p.b[1] - p.a[1]) / 2, cz = (p.b[2] - p.a[2]) / 2, c = Math.cos(-p.rot[0]), s = Math.sin(-p.rot[0]), u = Math.cos(-p.rot[1]), v = Math.sin(-p.rot[1]);
    const X = dx - cx, Y = dy - cy, Z = dz - cz, x1 = X * c - Y * s, y1 = X * s + Y * c;
    dx = x1 + cx; dy = y1 * u + Z * v + cy; dz = Z * u - y1 * v + cz;
  }
  if (p.sq) { [sx, sy, sz] = p.sq; dx /= sx; dy /= sy; dz /= sz; }
  const bx = (p.b[0] - p.a[0]) / sx, by = (p.b[1] - p.a[1]) / sy, bz = (p.b[2] - p.a[2]) / sz, l2 = bx * bx + by * by + bz * bz, t = l2 > 1e-9 ? Math.min(1, Math.max(0, (dx * bx + dy * by + dz * bz) / l2)) : 0;
  const q = Math.hypot(dx - bx * t, dy - by * t, dz - bz * t), r = p.ra + (p.rb - p.ra) * t;
  if (!p.sq) return q - r;
  // Fora do comum achatada: corrige a distância pela direção em que se mede.
  const ex = (dx - bx * t) / (q || 1), ey = (dy - by * t) / (q || 1), ez = (dz - bz * t) / (q || 1);
  return (q - r) / Math.hypot(ex / sx, ey / sy, ez / sz);
}
/** Soma (ou cava) uma peça, com a emenda arredondada. */
const join = (p: Prim, d: number, e: number) => { if (p.cut) { const h = Math.max(p.k - Math.abs(d + e), 0) / p.k; return Math.max(d, -e) + h * h * p.k * 0.25; } const h = Math.max(p.k - Math.abs(d - e), 0) / p.k; return Math.min(d, e) - h * h * p.k * 0.25; };
export const field = (l: Prim[], x: number, y: number, z: number) => { let d = 1e3; for (const p of l) d = join(p, d, far(p, x, y, z)); return d; };
/** Até onde a peça vai, em cada eixo. */
const reach = (p: Prim): [V, V] => { const r = Math.max(p.ra, p.rb), s = p.sq ?? [1, 1, 1], lo: V = [0, 0, 0], hi: V = [0, 0, 0]; for (let e = 0; e < 3; e++) { lo[e] = Math.min(p.a[e], p.b[e]) - r * s[e]; hi[e] = Math.max(p.a[e], p.b[e]) + r * s[e]; } if (p.rot) { const c = lo.map((v, e) => (v + hi[e]) / 2), q = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2; for (let e = 0; e < 3; e++) { lo[e] = c[e] - q; hi[e] = c[e] + q; } } return [lo, hi]; };

export interface Skin { pos: V[]; nor: V[]; col: [number, number, number][]; tris: number[] }
/**
 * Pele das peças. `cell` é o tamanho do quadro; dentro de `fine` (caixa do rosto) ele cai para `tiny`.
 * `bump` empurra a pele, para pelo enrolado ou escamas.
 */
export function skin(l: Prim[], paints: Paint[], cell: number, fine?: [V, V], bump?: (p: V, n: V) => number, tiny = cell / 2, blur = 0.45): Skin {
  // Nada mais fino que o quadro: ponta de rabo e orelha sumiriam em pedaços.
  l = l.map((p) => { const [x, y, z] = p.sq ?? [1, 1, 1], m = cell * 0.62, r = Math.max(p.ra, p.rb), g = (v: number) => Math.max(v, Math.min(1.4, m / r)); return p.ra < m || p.rb < m || r * Math.min(x, y, z) < m ? { ...p, ra: Math.max(p.ra, m), rb: Math.max(p.rb, m), sq: p.sq && [g(x), g(y), g(z)] } : p; });
  const lo: V = [1e9, 1e9, 1e9], hi: V = [-1e9, -1e9, -1e9], boxes = l.map(reach);
  for (const [a, b] of boxes) for (let e = 0; e < 3; e++) { lo[e] = Math.min(lo[e], a[e]); hi[e] = Math.max(hi[e], b[e]); }
  const ax = [0, 1, 2].map((e) => { const v: number[] = []; for (let x = lo[e] - cell * 1.6; ; ) { v.push(x); if (x > hi[e] + cell * 1.6) break; x += fine && x > fine[0][e] - cell && x < fine[1][e] + cell ? tiny : cell; } return Float64Array.from(v); });
  const [X, Y, Z] = ax, nx = X.length, ny = Y.length, nz = Z.length, D = new Float32Array(nx * ny * nz).fill(1e3), at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const find = (a: Float64Array, v: number) => { let i = 0; while (i < a.length && a[i] < v) i++; return i; };
  l.forEach((p, n) => {
    const m = p.k + cell * 2.2, [a, b] = boxes[n], r = [0, 1, 2].map((e) => [Math.max(0, find(ax[e], a[e] - m) - 1), Math.min(ax[e].length - 1, find(ax[e], b[e] + m))]);
    for (let k = r[2][0]; k <= r[2][1]; k++) for (let j = r[1][0]; j <= r[1][1]; j++) for (let i = r[0][0], o = at(i, j, k); i <= r[0][1]; i++, o++) { D[o] = join(p, D[o], far(p, X[i], Y[j], Z[k])); }
  });
  // Redes de superfície: um ponto por célula cruzada pela pele, na média das travessias.
  const id = new Int32Array(nx * ny * nz).fill(-1), pos: V[] = [], tris: number[] = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = at(i, j, k), v = [0, 1, nx, nx + 1].flatMap((q) => [D[o + q], D[o + q + nx * ny]]); // ordem: (x,y) e z alternado
    let s = 0; for (const q of v) if (q < 0) s++;
    if (!s || s === 8) continue;
    let x = 0, y = 0, z = 0, c = 0; const g = (a: number, b: number, e: number) => v[(a + b * 2) * 2 + e];
    for (let b = 0; b < 2; b++) for (let e = 0; e < 2; e++) {
      let p = g(0, b, e), q = g(1, b, e); if (p < 0 !== q < 0) { x += p / (p - q); y += b; z += e; c++; }
      p = g(b, 0, e); q = g(b, 1, e); if (p < 0 !== q < 0) { x += b; y += p / (p - q); z += e; c++; }
      p = g(b, e, 0); q = g(b, e, 1); if (p < 0 !== q < 0) { x += b; y += e; z += p / (p - q); c++; }
    }
    id[o] = pos.length; pos.push([lerp(X[i], X[i + 1], x / c), lerp(Y[j], Y[j + 1], y / c), lerp(Z[k], Z[k + 1], z / c)]);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) tris.push(a, c, b, a, d, c); else tris.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = at(i, j, k), s = D[o] < 0, N = nx * ny;
    if (s !== D[o + 1] < 0) quad(id[o - nx - N], id[o - N], id[o], id[o - nx], !s);
    if (s !== D[o + nx] < 0) quad(id[o - 1 - N], id[o - 1], id[o], id[o - N], !s);
    if (s !== D[o + N] < 0) quad(id[o - 1 - nx], id[o - nx], id[o], id[o - 1], !s);
  }
  const nor: V[] = [], col: [number, number, number][] = [], e = cell * 0.35, cols = l.map((p) => ink(p.c)), sp = paints.map((p) => ink(p.c)), near: Prim[] = [], nearC: number[][] = [];
  // Agrupa por vizinhança para não medir todas as peças em cada ponto.
  const bin = new Map<number, number[]>(), S = cell * 5, plain = !paints.length && l.every((p) => p.c === 1);
  for (let n = 0; n < pos.length; n++) {
    const p = pos[n], key = (Math.floor(p[0] / S) + 2048) * 16777216 + (Math.floor(p[1] / S) + 2048) * 4096 + Math.floor(p[2] / S) + 2048;
    let list = bin.get(key);
    if (!list) { const c = [0, 1, 2].map((q) => (Math.floor(p[q] / S) + 0.5) * S); list = l.map((_, q) => q).filter((q) => boxes[q][0].every((v, w) => c[w] > v - l[q].k - S && c[w] < boxes[q][1][w] + l[q].k + S)); bin.set(key, list); }
    near.length = nearC.length = 0; for (const q of list) { near.push(l[q]); nearC.push(cols[q]); }
    if (plain) {
      // Sem cor por peça: quatro medidas bastam para a direção da pele.
      const a = field(near, p[0] + e, p[1] - e, p[2] - e), b = field(near, p[0] - e, p[1] - e, p[2] + e), c = field(near, p[0] - e, p[1] + e, p[2] - e), d = field(near, p[0] + e, p[1] + e, p[2] + e), m = norm([a - b - c + d, -a - b + c + d, -a + b - c + d]), off = (a + b + c + d) / 4;
      if (Math.abs(off) < cell) for (let q = 0; q < 3; q++) p[q] -= m[q] * off;
      nor.push(m); col.push([1, 1, 1]); continue;
    }
    const m = norm([field(near, p[0] + e, p[1], p[2]) - field(near, p[0] - e, p[1], p[2]), field(near, p[0], p[1] + e, p[2]) - field(near, p[0], p[1] - e, p[2]), field(near, p[0], p[1], p[2] + e) - field(near, p[0], p[1], p[2] - e)]);
    // Encosta o ponto na pele de verdade.
    const off = field(near, ...p); if (Math.abs(off) < cell) for (let q = 0; q < 3; q++) p[q] -= m[q] * off;
    let r = 0, g = 0, b = 0, w = 0; near.forEach((q, i) => { if (q.cut) return; const f = Math.exp(-Math.max(-2, far(q, ...p)) / (cell * blur)); r += nearC[i][0] * f; g += nearC[i][1] * f; b += nearC[i][2] * f; w += f; });
    const c: [number, number, number] = [r / w, g / w, b / w];
    paints.forEach((q, i) => { const f = q.at(p, m); if (f > 0) for (let h = 0; h < 3; h++) c[h] = lerp(c[h], sp[i][h], Math.min(1, f)); });
    nor.push(m); col.push(c);
  }
  if (bump) {
    for (let n = 0; n < pos.length; n++) { const b = bump(pos[n], nor[n]); for (let q = 0; q < 3; q++) pos[n][q] += nor[n][q] * b; }
    // A normal volta a sair da malha, para o relevo aparecer na luz.
    const acc = pos.map((): V => [0, 0, 0]);
    for (let t = 0; t < tris.length; t += 3) { const [a, b, c] = [pos[tris[t]], pos[tris[t + 1]], pos[tris[t + 2]]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (let q = 0; q < 3; q++) for (let h = 0; h < 3; h++) acc[tris[t + q]][h] += x[h]; }
    acc.forEach((a, n) => { nor[n] = norm(a); });
  }
  return { pos, nor, col, tris };
}
/** Passa a pele para o pincel, trocando os eixos do catálogo pelos do 3D. */
export function lay(b: Brush, s: Skin) {
  const o = b.size;
  s.pos.forEach((p, n) => { b.pos.push(p[0], p[2], p[1]); b.nor.push(s.nor[n][0], s.nor[n][2], s.nor[n][1]); b.ink.push(...s.col[n], 0); });
  // A troca de eixos espelha a malha: inverte a volta dos triângulos.
  for (let t = 0; t < s.tris.length; t += 3) b.idx.push(o + s.tris[t], o + s.tris[t + 2], o + s.tris[t + 1]);
}
/** Tamanho do quadro para uma pele com perto de `n` quadros, na caixa que as peças ocupam. */
export function mesh(l: Prim[], n: number) { const lo: V = [1e9, 1e9, 1e9], hi: V = [-1e9, -1e9, -1e9]; for (const [a, b] of l.map(reach)) for (let e = 0; e < 3; e++) { lo[e] = Math.min(lo[e], a[e]); hi[e] = Math.max(hi[e], b[e]); } const [w, d, h] = lo.map((v, e) => hi[e] - v); return Math.sqrt((1.6 * (w * d + d * h + w * h)) / n); }
