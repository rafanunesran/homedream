/**
 * Corpo do boneco: anatomia, roupas e calçados esculpidos numa pose de descanso, com os braços um pouco abertos.
 * Medidas em partes da altura: x para o lado, y para a frente, z para cima. A malha sai em metros, com y para cima.
 */
import * as THREE from 'three';
import type { Avatar } from '../../model/avatar';
import { norm, type V } from '../forms/brush';
import { far, field, noise, skin, type Prim, type Skin } from '../forms/sculpt';

/** Altura em que o boneco é esculpido, em metros. */
export const TALL = 1.7;
/** Abertura dos braços na pose de descanso. */
export const OPEN = 0.66;
export const HIP = 0.515, KNEE = 0.283, ANKLE = 0.045, UPPER = 0.163, FORE = 0.147, WAIST = 0.6, NECK = 0.835, HEADJ = 0.875, LEGX = 0.051;
/** Quanto cada porte alarga o tronco (t), os ombros (s) e os membros (m). */
const BUILD: Record<Avatar['build'], { t: number; s: number; m: number; belly?: boolean }> = { magro: { t: 0.9, s: 0.95, m: 0.86 }, medio: { t: 1, s: 1, m: 1 }, forte: { t: 1.08, s: 1.12, m: 1.2 }, cheio: { t: 1.24, s: 1.08, m: 1.18, belly: true } };
export interface Fit { t: number; s: number; m: number; belly?: boolean; curvy: boolean; /** Meia largura dos ombros. */ sx: number }
export const fitOf = (a: Avatar): Fit => { const b = BUILD[a.build], curvy = a.shape === 'curvas'; return { ...b, curvy, sx: 0.0975 * b.s * (curvy ? 0.93 : 1) }; };

export type Add = (a: V, b: V, ra: number, rb: number, k?: number, sq?: V, cut?: boolean) => void;
export const prims = (draw: (P: Add) => void) => { const l: Prim[] = []; draw((a, b, ra, rb, k = 0.012, sq, cut) => l.push({ a, b, ra, rb, k, sq, cut, c: 1 })); return l; };
const S = Math.sin(OPEN), C = Math.cos(OPEN);
/** Ponto do braço: `t` ao longo dele, `n` para dentro do corpo e `y` para a frente. */
const arm = (f: Fit, k: number, t: number, n = 0, y = 0): V => [k * (f.sx + t * S - n * C), -0.008 + y, 0.79 - t * C - n * S];

/** Tronco, com folga `e` para a roupa. */
function torso(P: Add, f: Fit, e: number) {
  const { t, curvy, belly, sx } = f, ts = (t + f.s) / 2;
  P([0, -0.006, 0.742], [0, -0.004, 0.675], 0.0735 * ts + e, 0.067 * t + e, 0.012, [1.13, 0.8, 1]);
  P([0, -0.002, 0.64], [0, 0, 0.6], (curvy ? 0.054 : 0.063) * t + e, (curvy ? 0.057 : 0.0635) * t + e, 0.016, [1.14, 0.84, 1]);
  P([0, -0.004, 0.555], [0, -0.004, 0.53], (curvy ? 0.071 : 0.066) * t + e, (curvy ? 0.073 : 0.066) * t + e, 0.016, [1.18, 0.86, 0.9]);
  for (const k of [-1, 1]) {
    P([k * 0.03, -0.012, 0.8], [k * (sx - 0.008), -0.008, 0.789], 0.0275 + e * 0.8, 0.026 * f.m ** 0.5 + e, 0.022);
    if (curvy) P([k * 0.037 * t, 0.036, 0.728], [k * 0.038 * t, 0.044, 0.716], 0.031 * t + e, 0.033 * t + e, 0.022); else P([k * 0.03 * ts, 0.028, 0.752], [k * 0.05 * ts, 0.022, 0.745], 0.028 * ts + e, 0.027 * ts + e, 0.02, [1, 0.8, 1]);
    P([k * 0.036 * t, -0.03, 0.525], [k * 0.038 * t, -0.03, 0.515], 0.037 * t + e, 0.037 * t + e, 0.02);
  }
  if (belly) P([0, 0.03, 0.6], [0, 0.028, 0.63], 0.066 + e, 0.06 + e, 0.05, [1.15, 0.85, 1]);
}
const neck = (P: Add, f: Fit, e = 0, slim = 0) => {
  const g = (f.curvy ? 0.88 : 1) * (1 + (f.m - 1) * 0.5);
  // Nuca: a roupa sobe reta atrás.
  if (e) P([0, -0.024, 0.838], [0, -0.028, 0.79], 0.021, 0.024, 0.014, [1.3, 1, 1]);
  if (!e) P([0, slim ? -0.006 : -0.01, 0.81], [0, -0.007, 0.884], (slim ? 0.027 : 0.029) * g, 0.0275 * g, 0.012);
  for (const k of [-1, 1]) P([k * 0.012, -0.018, 0.846], [k * 0.072, -0.013, 0.811], 0.0165 * g + e - slim, 0.0125 + e - slim, 0.018);
  // Clavículas e o vão entre elas.
  if (!e) { for (const k of [-1, 1]) P([k * 0.012, 0.024, 0.8], [k * (slim ? 0.03 : 0.045), slim ? 0.019 : 0.018, slim ? 0.803 : 0.806], 0.0055, 0.0045, 0.012); P([0, 0.036, 0.81], [0, 0.034, 0.815], 0.006, 0.006, 0.014, undefined, true); }
};
const bareArm = (P: Add, f: Fit, k: number, from = 0) => {
  const m = f.m * (f.curvy ? 0.92 : 1);
  if (!from) { P(arm(f, k, 0), arm(f, k, 0.05), 0.0262 * m, 0.0255 * m, 0.002); P(arm(f, k, 0.05), arm(f, k, UPPER), 0.0255 * m, 0.0205 * m, 0.002); P(arm(f, k, 0.075, 0, 0.007), arm(f, k, 0.115, 0, 0.006), 0.0205 * m, 0.019 * m, 0.01); }
  P(arm(f, k, UPPER + from), arm(f, k, UPPER + 0.045, 0, 0.002), (from ? 0.02 : 0.0212) * m, 0.0215 * m, 0.002); P(arm(f, k, UPPER + 0.045, 0, 0.002), arm(f, k, UPPER + FORE + 0.004), 0.0215 * m, 0.0145 * (m + 1) / 2, 0.002);
};
const bareLeg = (P: Add, f: Fit, k: number) => {
  const m = f.m, w = f.curvy ? 1.05 : 1;
  P([k * LEGX, 0, HIP - 0.02], [k * LEGX, 0.002, KNEE + 0.02], 0.049 * m * w, 0.0335 * m, 0.002);
  P([k * LEGX, 0.006, KNEE + 0.008], [k * LEGX, 0.006, KNEE - 0.012], 0.0315 * m, 0.0295 * m, 0.004);
  P([k * LEGX, 0, KNEE - 0.02], [k * LEGX, -0.01, 0.1], 0.029 * m, 0.0205 * m, 0.002); P([k * LEGX, -0.013, 0.235], [k * LEGX, -0.014, 0.17], 0.0295 * m, 0.023 * m, 0.014);
  P([k * LEGX, -0.01, 0.1], [k * LEGX, -0.012, 0.03], 0.0205 * m, 0.0165, 0.002);
};

/* ---------- Pesos ---------- */

export const BONES = ['quadril', 'peito', 'cabeca', 'bracoE', 'anteE', 'coxaE', 'canelaE', 'peE', 'bracoD', 'anteD', 'coxaD', 'canelaD', 'peD'] as const;
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Quanto cada osso puxa um ponto do corpo. */
export function weigh(p: V, f: Fit, split = 0.012): number[] {
  const w = new Array<number>(13).fill(0), k = p[0] < 0 ? 0 : 1, o = 3 + k * 5, sh = arm(f, k ? 1 : -1, 0), dx = (p[0] - sh[0]) * (k ? 1 : -1), t = dx * S - (p[2] - sh[2]) * C, side = Math.hypot(dx - t * S, p[1] - sh[1], p[2] - sh[2] + t * C);
  // Braço: perto do eixo dele e depois do ombro; a axila fica no meio-termo.
  const ribs = Math.hypot(Math.max(0, Math.abs(p[0]) - 0.055 * f.t), p[1] * 0.9) - 0.03 * f.t, a = (p[2] > 0.5 || Math.abs(p[0]) > 0.17) && t > -0.03 ? step(-0.028, 0.04, t) * step(-0.022, 0.022, ribs - (side - 0.026 * f.m)) : 0;
  const e = step(-0.022, 0.022, t - UPPER);
  w[o] = a * (1 - e); w[o + 1] = a * e;
  const rest = 1 - a, leg = step(HIP + 0.035, HIP - 0.055, p[2]), right = step(-split, split, p[0]), up = step(0.57, 0.67, p[2]), head = step(0.835, 0.885, p[2]);
  w[0] = rest * (1 - leg) * (1 - up); w[1] = rest * (1 - leg) * up * (1 - head); w[2] = rest * (1 - leg) * up * head;
  const knee = step(KNEE + 0.028, KNEE - 0.028, p[2]), foot = step(ANKLE + 0.025, ANKLE - 0.005, p[2]);
  for (const s of [0, 1]) { const q = rest * leg * (s ? right : 1 - right), i = 5 + s * 5; w[i] = q * (1 - knee); w[i + 1] = q * knee * (1 - foot); w[i + 2] = q * knee * foot; }
  return w;
}

/** Está no braço, e não no tronco? */
const onArm = (p: V, f: Fit) => { const w = weigh(p, f); return w[3] + w[4] + w[8] + w[9] > 0.5; };

/* ---------- Malhas ---------- */

/** Tom por canal (1 não muda a cor) e o uv que o acabamento lê. */
export interface Dab { tone?: number | V; uv?: [number, number] }
/** Monta a geometria a partir da pele esculpida. */
export function geometry(s: Skin, dab: (p: V, n: V) => Dab, w?: (p: V) => number[], scale = TALL) {
  const n = s.pos.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Int16Array(n * 4), U = new Float32Array(n * 2), I = new Uint16Array(n * 4), W = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const p = s.pos[i], m = s.nor[i], { tone = 1, uv = [9, 9] } = dab(p, m), c = typeof tone === 'number' ? [tone, tone, tone] : tone;
    P.set([p[0] * scale, p[2] * scale, p[1] * scale], i * 3); N.set([m[0], m[2], m[1]], i * 3); U.set(uv, i * 2);
    K.set([...c.map((v) => Math.max(-1, Math.min(1, v - 1)) * 32767), 32767], i * 4);
    if (w) { const l = w(p).map((v, b) => [v, b]).filter((v) => v[0] > 0.002).sort((q, r) => r[0] - q[0]).slice(0, 4), sum = l.reduce((q, r) => q + r[0], 0) || 1; l.forEach(([v, b], j) => { I[i * 4 + j] = b; W[i * 4 + j] = v / sum; }); }
  }
  const g = new THREE.BufferGeometry(), idx = new Uint32Array(s.tris.length);
  // A troca de eixos espelha a malha, e cada superfície vem com uma volta: acerta todas pela direção da pele.
  let turn = true;
  for (let t = 0; t < idx.length; t += 3) {
    const [i, j, k] = [s.tris[t], s.tris[t + 1], s.tris[t + 2]], a = s.pos[i], b = s.pos[j], c = s.pos[k], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [0, 1, 2].map((q) => s.nor[i][q] + s.nor[j][q] + s.nor[k][q]);
    const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], d = m[0] * n[0] + m[1] * n[1] + m[2] * n[2];
    // Na quina fina a conta fica incerta: segue o triângulo anterior.
    if (Math.abs(d) > 0.35 * Math.hypot(...m) * Math.hypot(...n)) turn = d > 0;
    const out = turn; idx[t] = i; idx[t + 1] = out ? k : j; idx[t + 2] = out ? j : k;
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('hdC', new THREE.BufferAttribute(K, 4, true));
  if (w) { g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); }
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
export const sculpt = (l: Prim[], cell: number, fine?: [V, V], tiny?: number, bump?: (p: V, n: V) => number) => skin(l, [], cell, fine, bump, tiny);
/** O outro lado do corpo, espelhado. */
export function mirror(s: Skin): Skin { const f = (v: V): V => [-v[0], v[1], v[2]], tris: number[] = []; for (let t = 0; t < s.tris.length; t += 3) tris.push(s.tris[t], s.tris[t + 2], s.tris[t + 1]); return { pos: s.pos.map(f), nor: s.nor.map(f), col: s.col, tris }; }
export function merge(...l: Skin[]): Skin { const o: Skin = { pos: [], nor: [], col: [], tris: [] }; for (const s of l) { const n = o.pos.length; for (const p of s.pos) o.pos.push(p); for (const p of s.nor) o.nor.push(p); for (const p of s.col) o.col.push(p); for (const t of s.tris) o.tris.push(t + n); } return o; }
/** Quem está quase no corte também vai para ele, senão a borda sairia serrilhada. */
const SNAP = 0.0032;
/** Corta reto: o que passa do plano encosta nele, e a borda fica nítida. `at` devolve quanto o ponto passou, para onde o plano olha e o meio da abertura. */
function trimTo(s: Skin, at: (p: V) => [number, V, V?]) {
  s.pos.forEach((p, i) => {
    const [d, n, c] = at(p); if (d <= -SNAP) return;
    for (let q = 0; q < 3; q++) p[q] -= n[q] * d;
    // A tampa encolhe para dentro, senão uma barra que abre deixaria rebarba.
    if (d > 0) { s.nor[i] = n; if (c) { const k = Math.min(0.5, d * 14); for (let q = 0; q < 3; q++) p[q] += (c[q] - p[q]) * k; } }
  });
  return s;
}

/**
 * Tesoura: tira o que passa da linha (`at` > 0), corta os triângulos no meio e dobra a barra para dentro,
 * com `thick` de espessura e `deep` de profundidade.
 */
function snip(s: Skin, at: (p: V) => number, thick = 0.0016, deep = 0.006): Skin {
  const d = s.pos.map(at), tris: number[] = [], mid = new Map<number, number>(), rims: [number, number][] = [], n0 = s.pos.length;
  const cross = (i: number, j: number) => {
    const key = Math.min(i, j) * n0 + Math.max(i, j), had = mid.get(key); if (had !== undefined) return had;
    const a = s.pos[i], b = s.pos[j]; let lo = 0, hi = 1, da = d[i], db = d[j], t = 0.5, p = a;
    for (let q = 0; q < 6; q++) { t = lo + (hi - lo) * Math.min(0.95, Math.max(0.05, da / (da - db))); p = [0, 1, 2].map((e) => a[e] + (b[e] - a[e]) * t) as V; const v = at(p); if (Math.abs(v) < 2e-5) break; if (v < 0 === da < 0) { lo = t; da = v; } else { hi = t; db = v; } }
    const o = s.pos.length; s.pos.push(p); s.nor.push(norm([0, 1, 2].map((e) => s.nor[i][e] * (1 - t) + s.nor[j][e] * t) as V)); s.col.push([1, 1, 1]); mid.set(key, o); return o;
  };
  for (let t = 0; t < s.tris.length; t += 3) {
    const v = [s.tris[t], s.tris[t + 1], s.tris[t + 2]], out = v.filter((q) => d[q] > 0).length;
    if (!out) tris.push(...v); if (!out || out === 3) continue;
    // Gira o triângulo até o ponto que está sozinho do seu lado ficar primeiro.
    while (d[v[0]] > 0 !== (out === 1)) v.push(v.shift()!);
    if (d[v[1]] > 0 === d[v[0]] > 0) v.push(v.shift()!); if (d[v[2]] > 0 === d[v[0]] > 0) v.unshift(v.pop()!);
    const [a, b, c] = v, x = cross(a, b), y = cross(a, c);
    if (out === 1) { tris.push(x, b, c, x, c, y); rims.push([y, x]); } else { tris.push(a, x, y); rims.push([x, y]); }
  }
  const fold = new Map<number, number>(), edge = (i: number) => {
    let o = fold.get(i); if (o !== undefined) return o; o = s.pos.length; fold.set(i, o);
    const p = s.pos[i], n = s.nor[i], e = 6e-4, g = norm([0, 1, 2].map((q) => { const a: V = [...p], b: V = [...p]; a[q] += e; b[q] -= e; return at(a) - at(b); }) as V), put = (h: number, l: number, m: V) => { s.pos.push([0, 1, 2].map((q) => p[q] - n[q] * h - g[q] * l) as V); s.nor.push(m); s.col.push([1, 1, 1]); };
    const back: V = [-n[0], -n[1], -n[2]]; put(0, 0, norm([0, 1, 2].map((q) => g[q] + n[q] * 0.5) as V)); put(thick, 0, norm([0, 1, 2].map((q) => g[q] - n[q] * 0.5) as V)); put(thick, deep, back); return o;
  };
  for (const [i, j] of rims) { const a = edge(i), b = edge(j); for (let q = 0; q < 2; q++) tris.push(a + q, a + q + 1, b + q, b + q, a + q + 1, b + q + 1); }
  s.tris = tris; return s;
}

/** Braços, pescoço e colo, sem emenda. As mãos entram à parte, com mais detalhe. */
export function skinGeo(a: Avatar) {
  const f = fitOf(a), bare = a.top === 'regata', from = a.top === 'longa' ? 0.09 : 0;
  const l = prims((P) => { if (bare) torso(P, f, 0); else { P([0, -0.006, 0.77], [0, -0.006, 0.75], 0.055, 0.055, 0.03, [1.1, 0.75, 1]); for (const k of [-1, 1]) P([k * 0.02, -0.01, 0.797], [k * 0.066, -0.009, 0.79], 0.0245, 0.022, 0.02); } neck(P, f, 0, bare ? 0 : 0.006); if (!from) for (const k of [-1, 1]) bareArm(P, f, k); });
  let s = snip(sculpt(l, 0.0062), (p) => onArm(p, f) ? -1 : (bare ? 0.67 : 0.74) - p[2]);
  if (from) { const q = sculpt(prims((P) => bareArm(P, f, 1, from)), 0.0055); s = merge(s, q, mirror(q)); }
  const h = hand(f); s = merge(s, h, mirror(h));
  if (a.bottom !== 'calca') { const q = sculpt(prims((P) => bareLeg(P, f, 1)), 0.0068); s = merge(s, q, mirror(q)); }
  return geometry(s, (p) => {
    // Nós dos dedos, cotovelos e joelhos mais avermelhados.
    const red = Math.max(step(0.03, 0, Math.abs(p[2] - KNEE)) * (p[1] > 0.015 ? 0.6 : 0), p[2] < 0.6 && Math.abs(p[0]) > 0.17 ? 0.5 : 0);
    return { tone: [1 + red * 0.02, 1 - red * 0.09, 1 - red * 0.09], uv: [0, 9] };
  }, (p) => weigh(p, f));
}
/** Mão direita relaxada, com a palma para a coxa. */
function hand(f: Fit): Skin {
  const g = f.curvy ? 0.92 : 1, L = UPPER + FORE, at = (h: number, n: number, y: number) => arm(f, 1, L + h * g, n * g, y * g + 0.001);
  const l = prims((P) => {
    P(at(-0.022, 0, 0), at(0.012, 0, 0), 0.0147 * (f.m + 1) / 2, 0.0145, 0.01, [0.92, 1.05, 1]);
    const y = [0.0155, 0.0052, -0.005, -0.0145], r = [0.0054, 0.0056, 0.0053, 0.0046], len = [0.043, 0.048, 0.044, 0.034];
    for (let i = 0; i < 4; i++) {
      const c = 0.12 + i * 0.07, b = 0.054 - Math.abs(i - 1) * 0.002, p1 = len[i] * 0.46, p2 = len[i] * 0.3, p3 = len[i] * 0.24;
      P(at(0.008, 0, y[i] * 0.6), at(b, -0.001, y[i]), 0.0095, 0.0072, 0.007);
      let h = b, n = 0, ang = c, yy = y[i];
      for (const [q, ra, rb] of [[p1, 1.05, 0.98], [p2, 1, 0.92], [p3, 0.93, 0.8]]) { const h2 = h + q * Math.cos(ang), n2 = n + q * Math.sin(ang), y2 = yy + y[i] * 0.06; P(at(h, n, yy), at(h2, n2, y2), r[i] * ra, r[i] * rb, 0.0012); h = h2; n = n2; yy = y2; ang += c * 1.1 + 0.12; }
    }
    P(at(0.008, 0.003, 0.008), at(0.03, 0.006, 0.0215), 0.0095, 0.0075, 0.008); P(at(0.03, 0.006, 0.0215), at(0.05, 0.007, 0.0265), 0.0067, 0.0059, 0.0018); P(at(0.05, 0.007, 0.0265), at(0.066, 0.008, 0.0265), 0.0058, 0.0048, 0.0015);
  });
  return sculpt(l, 0.00235);
}

/** Dobras do pano: ondas compridas, tortas pelo ruído. */
const folds = (x: number, y: number, z: number, n: number) => { const a = noise(x * n + 7, y * n, z * n * 0.45), b = noise(x * n * 2.1, y * n * 2.1 + 3, z * n); return 1 - Math.abs(a * 2 - 1) * 0.75 - Math.abs(b * 2 - 1) * 0.25; };
/** Camisa ou regata. */
export function shirtGeo(a: Avatar) {
  const f = fitOf(a), bare = a.top === 'regata', skirt = a.bottom === 'saia' || a.bottom === 'vestido', long = a.top === 'longa', e = bare ? 0.0042 : 0.0065, end = long ? UPPER + FORE - 0.006 : 0.105, hem = skirt ? 0.574 : 0.497, hole = 0.05;
  const cut = prims((P) => {
    if (bare) P([0, 0.004, 0.9], [0, 0.016, 0.812], hole * 1.05, hole, 0.004, [1, 0.95, 1], true);
    if (bare) for (const k of [-1, 1]) P([k * (f.sx + 0.03), -0.008, 0.9], [k * (f.sx + 0.021), -0.006, 0.752], 0.044, 0.04, 0.004, undefined, true);
  });
  const l = prims((P) => {
    torso((p, q, ...o) => { if (!skirt || Math.max(p[2], q[2]) > 0.56) P(p, q, ...o); }, f, e);
    if (!skirt) { const w = 0.052 + 0.0505 * f.m * (f.curvy ? 1.05 : 1) + (f.t - 1) * 0.02 + (a.bottom === 'short' ? 0.0125 : 0.009); P([0, 0, 0.72], [0, -0.001, 0.47], (f.curvy ? 0.066 : 0.0715) * f.t, w / 1.16, 0.012, [1.16, f.curvy ? 0.84 : 0.88, 1]); }
    neck(P, f, e * 0.6);
    if (!bare) { for (const k of [-1, 1]) { const m = f.m * (f.curvy ? 0.92 : 1); P(arm(f, k, 0), arm(f, k, 0.06), 0.0262 * m + e, 0.026 * m + e + (long ? 0 : 0.002), 0.012); P(arm(f, k, 0.06), arm(f, k, long ? UPPER : 0.13), 0.026 * m + e, (long ? 0.0215 : 0.0275) * m + e, 0.002); if (long) { P(arm(f, k, UPPER), arm(f, k, UPPER + 0.05), 0.0215 * m + e, 0.0218 * m + e * 0.9, 0.002); P(arm(f, k, UPPER + 0.05), arm(f, k, end + 0.02), 0.0218 * m + e * 0.9, 0.016 * m + e * 0.6, 0.002); } } }
  });
  /** Quanto falta para a gola: positivo é pele à mostra. */
  const scoop = (p: V) => bare ? -Math.min(...cut.map((c) => far(c, ...p))) : Math.min(ring(p), p[2] - 0.77);
  const along = (p: V) => { const k = p[0] < 0 ? -1 : 1; return (p[0] * k - f.sx) * S - (p[2] - 0.79) * C; };
  const sk = sculpt(l, bare ? 0.0052 : 0.0066, undefined, undefined, (p) => {
    const t = along(p), arms = !bare && t > 0.02 && Math.abs(p[0]) > f.sx * 0.9 ? 1 : 0, low = step(0.78, 0.6, p[2]);
    // Pano mais solto na cintura, no cotovelo e na axila.
    const amp = arms ? 0.0018 + 0.0032 * step(0.05, 0, Math.abs(t - UPPER)) * (long ? 1 : 0.4) + (long ? 0.0022 * step(0.07, 0, end - t) : 0) : (bare ? 0.0014 : 0.0022) + 0.0032 * low;
    return (arms ? folds(p[0] * 0.6 + p[2], p[1] * 0.7, p[2] * 2.2, 26) : folds(p[0], p[1], p[2], 17)) * amp - amp * 0.5;
  });
  snip(sk, (p) => onArm(p, f) ? -1 : hem - p[2]);
  if (!bare) snip(sk, (p) => Math.abs(p[0]) > f.sx + 0.01 && onArm(p, f) ? along(p) - end : -0.05);
  snip(sk, scoop);
  return geometry(sk, (p) => {
    const t = along(p), sleeve = !bare && Math.abs(p[0]) > f.sx && t > 0.02 ? end - t : 9, rim = -scoop(p);
    const pit = step(0.05, 0, Math.hypot(Math.abs(p[0]) - f.sx * 0.92, p[2] - 0.735)) * (bare ? 0 : 0.16);
    return { tone: (0.9 + 0.12 * folds(p[0], p[1], p[2], 17)) * (1 - pit), uv: [Math.min(sleeve, skirt ? 9 : p[2] - hem) * TALL, rim * TALL] };
  }, (p) => weigh(p, f, 0.075));
}
/** Decote redondo visto de cima: negativo do lado do pano. */
const ring = (p: V) => 0.0405 - Math.hypot(p[0], p[1] - 0.004);
/** Gola: uma tira canelada que segue a linha onde o decote encontra a camisa. */
export function collarGeo(a: Avatar) {
  const f = fitOf(a), bare = a.top === 'regata', e = bare ? 0.0042 : 0.0065, l = prims((P) => { torso(P, f, e); neck(P, f, e * 0.6); }), s: Skin = { pos: [], nor: [], col: [], tris: [] };
  const line: V[] = [], n = 72;
  for (let i = 0; i < n; i++) {
    // Desce pela parede do decote até encostar no pano.
    const w = (i / n) * Math.PI * 2, at = (h: number): V => [Math.sin(w) * 0.0405, 0.004 + Math.cos(w) * 0.0405, h]; let z = 0.9;
    for (let j = 0; j < 80 && z > 0.77; j++) { const d = field(l, ...at(z)); if (d < 0.0002) break; z -= Math.max(0.0003, d * 0.6); }
    line.push(at(z));
  }
  const m = 10;
  for (let i = 0; i <= n; i++) {
    const p = line[i % n], b = line[(i + 1) % n], c = line[(i + n - 1) % n], t = norm([b[0] - c[0], b[1] - c[1], b[2] - c[2]]), o = norm([p[0], p[1] - 0.004, 0.012]), h = norm([t[1] * o[2] - t[2] * o[1], t[2] * o[0] - t[0] * o[2], t[0] * o[1] - t[1] * o[0]]), up: V = h[2] < 0 ? [-h[0], -h[1], -h[2]] : h;
    for (let j = 0; j <= m; j++) { const q = (j / m) * Math.PI * 2, x = Math.cos(q), y = Math.sin(q), u = s.pos.length; s.pos.push([0, 1, 2].map((v) => p[v] + o[v] * (x * 0.0019 + 0.0012 - y * 0.0012) + up[v] * y * 0.0058) as V); s.nor.push(norm([0, 1, 2].map((v) => o[v] * x + up[v] * y * 0.4) as V)); s.col.push([1, 1, 1]); if (i < n && j < m) s.tris.push(u, u + m + 1, u + 1, u + 1, u + m + 1, u + m + 2); }
  }
  return geometry(s, () => ({ tone: 0.93, uv: [9, 0.004] }), (p) => weigh(p, f));
}
/** Calça ou short. */
export function pantsGeo(a: Avatar) {
  const f = fitOf(a), short = a.bottom === 'short', e = short ? 0.008 : 0.0055, end = short ? 0.335 : 0.03, m = f.m, w = f.curvy ? 1.05 : 1;
  const l = prims((P) => {
    torso((p, q, ra, rb, k, sq, c) => { if (p[2] < 0.62) P(p, q, ra - 0.004, rb - 0.004, k, sq, c); }, f, 0.0045);
    for (const k of [-1, 1]) {
      const x = k * LEGX;
      if (short) { const r = 0.0455 * m + e; P([x, 0, HIP - 0.02], [k * Math.max(LEGX * 1.04, r + 0.003), 0.002, 0.3], 0.05 * m * w + e, r, 0.006); continue; }
      P([x, 0, HIP - 0.02], [x, 0.002, KNEE + 0.01], 0.049 * m * w + e, 0.0355 * m + e, 0.005); P([x, 0.002, KNEE + 0.01], [x, -0.005, 0.15], 0.0355 * m + e, 0.0305 * m + e, 0.005); P([x, -0.005, 0.15], [x, -0.004, 0.01], 0.0305 * m + e, 0.0285 * m + e, 0.005);
    }
  });
  const crease = (p: V) => short ? 0.0022 : 0.0014 + 0.0045 * step(0.13, 0.03, p[2]) + 0.0028 * step(0.055, 0, Math.abs(p[2] - KNEE)) * (p[1] < 0.01 ? 1 : 0.35) + 0.0025 * step(0.06, 0, Math.abs(p[2] - 0.47)) * (p[1] > 0 ? 1 : 0.4);
  const ply = (p: V) => folds(p[0] * 0.55 + p[2] * 0.25, p[1] * 0.55, p[2] * (p[2] < 0.14 ? 4.4 : 3), 21);
  const s = snip(trimTo(sculpt(l, 0.0068, undefined, undefined, (p) => (ply(p) - 0.5) * crease(p)), (p) => [p[2] - 0.615, [0, 0, 1]]), (p) => end - p[2], 0.0018, 0.012);
  return geometry(s, (p, n) => {
    const fade = short ? 0 : step(0.045, 0, Math.hypot(Math.abs(p[0]) - LEGX, (p[2] - 0.4) * 0.35)) * (n[1] > 0.3 ? 0.13 : 0) + step(0.03, 0, Math.abs(p[2] - KNEE)) * (n[1] > 0.4 ? 0.07 : 0);
    return { tone: (0.88 + 0.14 * ply(p)) * (1 + fade), uv: [(p[2] - end) * TALL, Math.abs(n[0]) > 0.55 && p[0] * n[0] > 0 ? Math.abs(p[1] + 0.004) * TALL : 9] };
  }, (p) => weigh(p, f));
}
/** Saia rodada, com cós e pregas que se abrem para baixo. */
export function skirtGeo(a: Avatar) {
  const f = fitOf(a), dress = a.bottom === 'vestido', top = 0.606, end = dress ? 0.3 : 0.325, nu = 120, nv = 34, s: Skin = { pos: [], nor: [], col: [], tris: [] };
  // O cós veste a camisa, e dali para baixo o pano só abre: desce da parte mais larga.
  const body = prims((P) => { torso(P, f, 0.0065); for (const k of [-1, 1]) P([k * LEGX, 0, HIP - 0.02], [k * LEGX, 0.001, 0.42], 0.0505 * f.m + 0.0065, 0.046 * f.m + 0.0065, 0.012); }), na = 72, nz = 22, low = 0.43, wrap: number[][] = [];
  for (let j = 0; j <= nz; j++) {
    const z = top - ((top - low) * j) / nz, row: number[] = [];
    for (let i = 0; i < na; i++) { const w = (i / na) * Math.PI * 2, x = Math.sin(w), y = Math.cos(w); let q = 0.16; for (let n = 0; n < 40; n++) { const d = field(body, x * q, y * q - 0.002, z); if (d < 2e-4) break; q -= Math.max(2e-4, d * 0.8); } row.push(Math.max(q + 0.0042, j ? wrap[j - 1][i] : 0)); }
    wrap.push(row);
  }
  for (const row of wrap) for (let n = 0; n < 3; n++) { const o = [...row]; o.forEach((q, i) => { row[i] = Math.max(q, (o[(i + 1) % na] + o[(i + na - 1) % na]) / 2); }); }
  const around = (u: number, z: number) => { const a = (((u % 1) + 1) % 1) * na, i = Math.floor(a) % na, x = a - Math.floor(a), b = Math.min(1, (top - z) / (top - low)) * nz, j = Math.min(nz - 1, Math.floor(b)), y = b - j, g = (r: number[]) => r[i] * (1 - x) + r[(i + 1) % na] * x; return g(wrap[j]) * (1 - y) + g(wrap[j + 1]) * y; };
  const at = (u: number, v: number): V => {
    const out = v < 0.9, q = out ? v / 0.9 : 1 - ((v - 0.9) / 0.1) * 0.25, z = top + (end - top) * q, w = u * Math.PI * 2, g = Math.max(0, q - 0.28) / 0.72;
    const wave = (Math.cos(w * 11 + Math.sin(w * 3) * 1.1) * 0.6 + Math.cos(w * 5 + 1) * 0.4) * (0.004 + 0.075 * g) * Math.min(1, q * 5), k = (1 + 0.32 * g + Math.max(wave, -0.32 * g)) * (out ? 1 : 0.975) * around(u, z);
    return [Math.sin(w) * k, Math.cos(w) * k - 0.002, z];
  };
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, d = 1e-3, p = at(u, v), a1 = at(u + d, v), a0 = at(u - d, v), b1 = at(u, Math.min(1, v + d)), b0 = at(u, Math.max(0, v - d)), x = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]], y = [b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]];
    s.pos.push(p); s.nor.push(norm([x[2] * y[1] - x[1] * y[2], x[0] * y[2] - x[2] * y[0], x[1] * y[0] - x[0] * y[1]].map((q) => -q) as V)); s.col.push([1, 1, 1]);
    if (i < nu && j < nv) { const o = j * (nu + 1) + i, n = o + nu + 1; s.tris.push(o, n, o + 1, o + 1, n, n + 1); }
  }
  return geometry(s, (p) => { const w = Math.atan2(p[0], p[1]), g = Math.max(0, top - 0.09 - p[2]) / 0.2; return { tone: 0.93 + 0.09 * Math.cos(w * 11 + Math.sin(w * 3) * 1.1) * Math.min(1, g * 2), uv: [(p[2] - end) * TALL, p[2] > top - 0.02 ? 0.001 + (top - p[2]) * TALL * 0.5 : 9] }; }, (p) => {
    // O pano acompanha as coxas, cada vez mais para baixo, sem dobrar no joelho.
    const l = step(HIP + 0.03, end, p[2]) * 0.92, r = step(-0.05, 0.05, p[0]), out = new Array<number>(13).fill(0); out[0] = 1 - l; out[5] = l * (1 - r); out[10] = l * r; return out;
  });
}
/** Tênis direito e esquerdo: cabedal e, à parte, solado e cadarço. */
export function shoeGeo(f: Fit) {
  const g = f.curvy ? 0.93 : 1, turn = 0.1, put = (s: Skin): Skin => { const c = Math.cos(turn), d = Math.sin(turn), r = (v: V, o = 0): V => [v[0] * c + v[1] * d + o, v[1] * c - v[0] * d, v[2]]; return { ...s, pos: s.pos.map((p) => r([p[0] * g, p[1] * g, p[2]], LEGX)), nor: s.nor.map((p) => r(p)) }; };
  const upper = sculpt(prims((P) => {
    P([0, -0.036, 0.026], [0.001, 0.04, 0.0225], 0.0235, 0.0255, 0.012, [1, 1, 0.95]); P([0.001, 0.04, 0.021], [-0.002, 0.079, 0.0165], 0.0255, 0.0205, 0.014, [1, 1, 0.88]);
    P([0, -0.034, 0.05], [0, -0.012, 0.058], 0.0235, 0.0255, 0.016); P([0, 0.004, 0.056], [0, 0.034, 0.036], 0.018, 0.0165, 0.012);
  }), 0.0036);
  trimTo(upper, (p) => p[2] < 0.009 ? [0.009 - p[2], [0, 0, -1]] : [-1, [0, 0, 1]]);
  // Boca do tênis, mais baixa nos lados do tornozelo e com a beirada acolchoada.
  snip(upper, (p) => p[2] - (0.0625 + 9 * (p[1] + 0.014) ** 2), 0.0028, 0.012);
  const slab = (r: number, lo: number, hi: number) => trimTo(sculpt(prims((P) => { P([0, -0.036, 0.008], [0.001, 0.042, 0.008], r * 0.96, r * 1.06, 0.01); P([0.001, 0.042, 0.008], [-0.002, 0.081, 0.008], r * 1.06, r * 0.86, 0.01); }), 0.0042), (p) => p[2] < lo ? [lo - p[2], [0, 0, -1]] : [p[2] - hi, [0, 0, 1]]);
  const sole = slab(0.0262, 0, 0.0145), top = prims((P) => { P([0, 0.004, 0.056], [0, 0.034, 0.036], 0.018, 0.0165, 0.012); P([0.001, 0.04, 0.021], [-0.002, 0.079, 0.0165], 0.0255, 0.0205, 0.014, [1, 1, 0.88]); }), laces: Skin = { pos: [], nor: [], col: [], tris: [] };
  for (let r = 0; r < 5; r++) {
    // Cada cadarço é um tubo fino que atravessa a língua do tênis.
    const y = 0.017 + r * 0.0085, n = 12, m = 6, o = laces.pos.length, high = (x: number) => { let z = 0.09; for (let i = 0; i < 60 && Math.min(...top.map((q) => far(q, x, y, z))) > 0.0002; i++) z -= Math.max(0.0004, Math.min(...top.map((q) => far(q, x, y, z))) * 0.6); return z; };
    for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * (0.021 + r * 0.0012), z = high(x); for (let j = 0; j <= m; j++) { const q = (j / m) * Math.PI * 2, d: V = [0, Math.cos(q), Math.sin(q)]; laces.pos.push([x, y + d[1] * 0.0021 + x * (r % 2 ? 0.12 : -0.12), z + d[2] * 0.0012 + 0.0006]); laces.nor.push(d); laces.col.push([1, 1, 1]); if (i < n && j < m) { const u = o + i * (m + 1) + j; laces.tris.push(u, u + m + 1, u + 1, u + 1, u + m + 1, u + m + 2); } } }
  }
  const pair = (s: Skin, dab: (p: V, n: V) => Dab) => { const q = put(s); return geometry(merge(q, mirror(q)), dab, (p) => weigh(p, f)); };
  return { upper: pair(upper, (p) => ({ tone: 0.94 + 0.1 * step(0.02, 0.05, p[2]) - 0.25 * step(0.017, 0.0145, p[2]) })), sole: pair(merge(sole, laces), (p) => ({ tone: p[2] < 0.0004 ? 0.55 : 1 })) };
}
