/**
 * Pincel de malhas: monta folhas, caules, tornos e superfícies curvas por código, em centímetros
 * (x para o lado, y para cima, z para a frente), com cor em cada vértice.
 */
import * as THREE from 'three';
import { pack } from '../pack';
import { SIMPLE } from '../batch';

export type V = [number, number, number];
/** Tom: número multiplica a cor da peça; três números também, um por canal; texto é uma cor fixa. */
export type Tone = number | [number, number, number] | string;
export const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mixV = (a: V, b: V, t: number): V => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** Sorteio que sempre dá o mesmo resultado para a mesma semente. */
export function dice(seed: number) { let s = seed * 2654435761 >>> 0 || 1; return (a = 1, b?: number) => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; const v = s / 4294967296; return b === undefined ? v * a : a + v * (b - a); }; }
/** Curva suave pelos pontos. */
export function curve(pts: V[], t: number): V {
  const n = pts.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), f = x - i, g = (j: number) => pts[Math.max(0, Math.min(n, j))];
  return [0, 1, 2].map((e) => { const a = g(i - 1)[e], b = g(i)[e], c = g(i + 1)[e], d = g(i + 2)[e]; return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); }) as V;
}

const tmp = new THREE.Color();
/** Cor guardada no vértice: com `a` = 1 os três valores somam-se a 1 e multiplicam a cor da peça; com `a` <= 0 são a cor pronta. */
export function ink(t: Tone, gloss = 0): [number, number, number, number] {
  if (typeof t === 'string') { tmp.set(t); return [tmp.r, tmp.g, tmp.b, -gloss]; }
  const [r, g, b] = typeof t === 'number' ? [t, t, t] : t, k = (v: number) => Math.max(-1, Math.min(1, v - 1));
  return [k(r), k(g), k(b), 1];
}

export interface Leaf {
  at: V; /** Direção em que a folha sai, em radianos (0 = para a frente). */ turn: number; /** Subida no pé da folha, em radianos. */ rise: number; /** Quanto ela se curva para baixo até a ponta. */ droop?: number;
  len: number; wide: number; tone?: Tone; /** Largura ao longo da folha, de 0 a 1. */ shape?: (t: number) => number; /** Dobra ao longo da nervura: positivo levanta as bordas. */ fold?: number;
  steps?: number; roll?: number; /** Ondulado da borda. */ wave?: number; /** Escurece o pé. */ base?: number; /** Clareia a nervura. */ rib?: number; tip?: Tone;
  /** Cor por ponto: `t` ao longo da folha e lado (-1, 0 ou 1). */ paint?: (t: number, e: -1 | 0 | 1) => Tone;
}
export const oval = (t: number) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.8);
export const spear = (t: number) => Math.pow(Math.min(1, t * 5 + 0.35), 0.7) * Math.pow(1 - t, 0.55);
export const heart = (t: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.28) / 0.72), 1.7)), 0.8) * Math.min(1, 0.55 + t * 2.4);
const tint = (t: Tone, k: number): Tone => (typeof t === 'string' ? t : typeof t === 'number' ? t * k : [t[0] * k, t[1] * k, t[2] * k]);

export class Brush {
  pos: number[] = []; nor: number[] = []; ink: number[] = []; idx: number[] = [];
  get size() { return this.pos.length / 3; }
  point(p: V, n: V, tone: Tone = 1, gloss = 0) { this.pos.push(...p); this.nor.push(...norm(n)); this.ink.push(...ink(tone, gloss)); return this.size - 1; }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  /** Superfície de nu por nv quadros. A normal sai de du × dv. */
  grid(nu: number, nv: number, f: (u: number, v: number) => V, tone: (u: number, v: number) => Tone = () => 1, gloss = 0) {
    const o = this.size, e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, a = Math.min(1, u + e), b = Math.max(0, u - e), c = Math.min(1, v + e), d = Math.max(0, v - e);
      let n = cross(sub(f(a, v), f(b, v)), sub(f(u, c), f(u, d)));
      if (Math.hypot(...n) < 1e-9) { const q = Math.min(0.98, Math.max(0.02, v)), h = Math.min(0.98, Math.max(0.02, u)); n = cross(sub(f(Math.min(1, h + 0.01), q), f(h - 0.01, q)), sub(f(h, q + 0.01), f(h, q - 0.01))); }
      this.point(f(u, v), n, tone(u, v), gloss);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; this.idx.push(a, b, d, a, d, c); }
    return this;
  }
  leaf(l: Leaf) {
    const { len, wide, droop = 0.6, shape = oval, fold = 0.35, steps = 4, roll = 0, wave = 0, base = 0.8, rib = 1.18, tone = 1 } = l, o = this.size, s = [Math.sin(l.turn), 0, Math.cos(l.turn)] as V, side: V = [Math.cos(l.turn), 0, -Math.sin(l.turn)];
    let p = l.at;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, a = l.rise - droop * t * t, d: V = [s[0] * Math.cos(a), Math.sin(a), s[2] * Math.cos(a)], up = cross(d, side).map((v) => v) as V, f = fold * (1 - 0.4 * t);
      if (k) { const q = l.rise - droop * (t - 0.5 / steps) ** 2; p = add(p, [s[0] * Math.cos(q), Math.sin(q), s[2] * Math.cos(q)], len / steps); }
      const w = (Math.max(0, shape(t)) * wide) / 2, r = roll, sd = add(mul(side, Math.cos(r)), up, Math.sin(r)), un = norm(cross(d, sd)), lift = Math.sin(f) * w, tn = l.tip !== undefined && k === steps ? l.tip : tint(tone, base + (1 - base) * Math.min(1, t * 2));
      const wv = wave ? Math.sin(t * 17 + l.turn * 5) * wave * w : 0;
      const ink = (e: -1 | 0 | 1) => l.paint?.(t, e) ?? (e ? tn : tint(tn, rib));
      if (k === steps && shape(1) < 0.05) { this.point(p, un, l.paint?.(1, 0) ?? tn); continue; }
      this.point(add(add(p, sd, -w * Math.cos(f)), un, lift + wv), add(un, sd, Math.sin(f)), ink(-1));
      this.point(p, un, ink(0));
      this.point(add(add(p, sd, w * Math.cos(f)), un, lift - wv), add(un, sd, -Math.sin(f)), ink(1));
    }
    for (let k = 0; k < steps; k++) {
      const a = o + k * 3, b = a + 3;
      if (b + 2 < this.size) this.idx.push(a, a + 1, b + 1, a, b + 1, b, a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
      else this.idx.push(a, a + 1, b, a + 1, a + 2, b);
    }
    return this;
  }
  /** Folhinha de dois triângulos, dobrada no meio, para copas com milhares delas. */
  chip(p: V, d: V, up: V, len: number, wide: number, tone: Tone = 1, puff?: V) {
    const s = norm(cross(d, up)), n = norm(cross(s, d)), m = add(p, d, len * 0.45), o = this.size, N = puff ?? n;
    this.point(p, N, tint(tone, 0.82)); this.point(add(add(m, s, wide / 2), n, wide * 0.16), N, tone); this.point(add(p, d, len), N, tint(tone, 1.08)); this.point(add(add(m, s, -wide / 2), n, wide * 0.16), N, tone);
    this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  tube(pts: V[], r: (t: number) => number, tone: (t: number, a: number) => Tone = () => 1, sides = 7, steps = Math.max(2, (pts.length - 1) * 3), gloss = 0) {
    const o = this.size; let ref: V = [0, 0, 1];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, p = curve(pts, t), d = norm(sub(curve(pts, Math.min(1, t + 0.01)), curve(pts, Math.max(0, t - 0.01))));
      let a = cross(d, ref); if (Math.hypot(...a) < 0.05) a = cross(d, [1, 0, 0]);
      a = norm(a); const b = norm(cross(d, a)); ref = b.map((v) => -v) as V; ref = cross(a, d);
      for (let i = 0; i <= sides; i++) { const g = (i / sides) * Math.PI * 2, n = add(mul(a, Math.cos(g)), b, Math.sin(g)); this.point(add(p, n, r(t)), n, tone(t, i / sides), gloss); }
    }
    for (let k = 0; k < steps; k++) for (let i = 0; i < sides; i++) { const a = o + k * (sides + 1) + i, c = a + sides + 1; this.idx.push(a, a + 1, c + 1, a, c + 1, c); }
    return this;
  }
  /** Torno em volta do eixo y. Pontos (raio, altura), de baixo para cima por fora. `flat` achata em z. Pontos repetidos fazem quina viva. */
  lathe(prof: [number, number][], sides = 24, tone: (k: number, a: number) => Tone = () => 1, at: V = [0, 0, 0], flat = 1, gloss = 0, squash?: (a: number, k: number) => number) {
    const n = prof.length;
    for (let k = 0; k < n - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1];
      if (r0 === r1 && y0 === y1) continue;
      const slope = (i: number): [number, number] => { const [a, b] = [prof[i], prof[i + 1]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
      const same = (i: number) => i >= 0 && i < n - 1 && !(prof[i][0] === prof[i + 1][0] && prof[i][1] === prof[i + 1][1]);
      const me = slope(k), soft = (i: number): [number, number] => { if (!same(i)) return me; const q = slope(i); return me[0] * q[0] + me[1] * q[1] > 0.55 ? [me[0] + q[0], me[1] + q[1]] : me; };
      const na = soft(k - 1), nb = soft(k + 1), o = this.size;
      for (const [r, y, m, j] of [[r0, y0, na, k], [r1, y1, nb, k + 1]] as const) for (let i = 0; i <= sides; i++) { const a = (i / sides) * Math.PI * 2, q = squash?.(a, j) ?? 1, c = Math.cos(a), s = Math.sin(a); this.point([at[0] + c * r * q, at[1] + y, at[2] + s * r * flat * q], [c * m[0], m[1], (s * m[0]) / flat], tone(j, i / sides), gloss); }
      for (let i = 0; i < sides; i++) { const a = o + i, c = a + sides + 1; this.idx.push(a, c, c + 1, a, c + 1, a + 1); }
    }
    return this;
  }
  ball(p: V, w: number, h = w, d = w, tone: Tone = 1, n = 8, gloss = 0) {
    return this.grid(n, Math.max(4, n >> 1), (u, v) => { const a = -u * Math.PI * 2, b = (v - 0.5) * Math.PI; return [p[0] + (Math.cos(a) * Math.cos(b) * w) / 2, p[1] + (Math.sin(b) * h) / 2, p[2] + (Math.sin(a) * Math.cos(b) * d) / 2]; }, () => tone, gloss);
  }
  /** Caixa de cantos arredondados, com `n` quadros por lado. `soft` de 0 (reta) a 1 (redonda). */
  block(c: V, w: number, h: number, d: number, soft = 0.2, n = 4, tone: Tone | ((p: V) => Tone) = 1, warp: (p: V) => V = (p) => p, gloss = 0) {
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) this.grid(n, n, (u, v) => {
      // Mais pontos perto da borda, onde ela vira.
      const e = (x: number) => { const y = x * 2 - 1; return Math.sign(y) * Math.pow(Math.abs(y), 0.7); }, q: V = [0, 0, 0]; q[a] = s; q[(a + 1) % 3] = e(s > 0 ? u : 1 - u); q[(a + 2) % 3] = e(v);
      const [x, y, z] = q, r: V = [x * Math.sqrt(1 - y * y / 2 - z * z / 2 + (y * y * z * z) / 3), y * Math.sqrt(1 - z * z / 2 - x * x / 2 + (z * z * x * x) / 3), z * Math.sqrt(1 - x * x / 2 - y * y / 2 + (x * x * y * y) / 3)];
      const m = mixV(q, r, soft); return warp([c[0] + (m[0] * w) / 2, c[1] + (m[1] * h) / 2, c[2] + (m[2] * d) / 2]);
    }, typeof tone === 'function' ? (u, v) => { void u; void v; return tone([0, 0, 0]); } : () => tone, gloss);
    return this;
  }
  /** Junta outra malha, deslocada, girada em torno de y e em outra escala. */
  join(b: Brush, at: V = [0, 0, 0], turn = 0, k = 1) {
    const o = this.size, c = Math.cos(turn), s = Math.sin(turn);
    for (let i = 0; i < b.size; i++) { const [x, y, z] = b.pos.slice(i * 3, i * 3 + 3), [p, q, r] = b.nor.slice(i * 3, i * 3 + 3); this.pos.push(at[0] + (x * c + z * s) * k, at[1] + y * k, at[2] + (z * c - x * s) * k); this.nor.push(p * c + r * s, q, r * c - p * s); }
    for (const v of b.ink) this.ink.push(v);
    for (const v of b.idx) this.idx.push(v + o);
    return this;
  }
  geometry() { return shape(this.pos, this.nor, this.ink, this.idx); }
}

/** Geometria compacta com o lado maior valendo 1. O tamanho e o centro de verdade ficam em `userData`. */
export function shape(pos: ArrayLike<number>, nor: ArrayLike<number>, col: ArrayLike<number> | null, idx: ArrayLike<number>) {
  const n = pos.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < pos.length; i++) { const e = i % 3; if (pos[i] < lo[e]) lo[e] = pos[i]; if (pos[i] > hi[e]) hi[e] = pos[i]; }
  const size = lo.map((v, e) => Math.max(1e-4, hi[e] - v)) as V, mid = lo.map((v, e) => (v + hi[e]) / 2) as V, big = Math.max(...size), P = new Float32Array(n * 3);
  for (let i = 0; i < pos.length; i++) P[i] = (pos[i] - mid[i % 3]) / big;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  if (col) { const c = new Int16Array(n * 4); for (let i = 0; i < c.length; i++) c[i] = Math.round(col[i] * 32767); g.setAttribute('hdC', new THREE.BufferAttribute(c, 4, true)); }
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  pack(g, 1);
  Object.assign(g.userData, { form: true, unit: size.map((v) => v / big), size, mid });
  return g;
}
/** Liga a versão simples, usada quando a peça fica com menos de `far` pontos de raio na tela. */
export function withFar(g: THREE.BufferGeometry, low: THREE.BufferGeometry | null, far: number) { if (low) { SIMPLE.set(g, low); g.userData.far = far; } return g; }
