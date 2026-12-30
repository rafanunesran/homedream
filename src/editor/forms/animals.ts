/**
 * Bichos esculpidos. Os de quatro patas nascem das medidas da raça (músculos, articulações, focinho, pálpebras);
 * os outros usam as peças do catálogo como miolo. Tudo vira uma pele só, com olhos, orelhas, penas e pelos por cima.
 */
import { SCULPT, type Four } from '../../model/catalog/bichos';
import type { Part } from '../../model/catalog/parts';
import { add, Brush, cross, curve, dice, ink, lerp, mixV, norm, sub, type Tone, type V } from './brush';
import { far, field, lay, mesh, noise, skin, step, type Paint, type Prim, type Skin } from './sculpt';

const NOIR = '#1b1c1e', PINK = '#d99a94';
type Hue = (c: string) => string;
/** Passa um ponto do bicho (z para cima) para o pincel (y para cima). */
const up = (p: V): V => [p[0], p[2], p[1]];
export const shade = (c: string, k: number) => { const [r, g, b] = ink(c), f = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v * k) ** (1 / 2.2))).toString(16).padStart(2, '0'); return `#${f(r)}${f(g)}${f(b)}`; };
const blend = (a: string, b: string, t: number) => { const p = ink(a), q = ink(b), f = (v: number) => Math.round(255 * v ** (1 / 2.2)).toString(16).padStart(2, '0'); return `#${[0, 1, 2].map((e) => f(lerp(p[e], q[e], t))).join('')}`; };
const slope = (l: Prim[], p: V, e: number): V => norm([field(l, p[0] + e, p[1], p[2]) - field(l, p[0] - e, p[1], p[2]), field(l, p[0], p[1] + e, p[2]) - field(l, p[0], p[1] - e, p[2]), field(l, p[0], p[1], p[2] + e) - field(l, p[0], p[1], p[2] - e)]);
/** Leva o ponto até a pele, com `deep` para dentro. */
export const settle = (l: Prim[], p: V, deep: number, e: number): [V, V] => { let q = p, n: V = [0, 1, 0]; for (let k = 0; k < 6; k++) { n = slope(l, q, e); q = add(q, n, -(field(l, ...q) + deep)); } return [q, n]; };

/** Olho com íris, pupila e brilho, virado para `d`. */
export function eye(b: Brush, p: V, d: V, r: number, iris: string, slit = false, white = '#e9e4da') {
  const n = norm(up(d)), a = norm(cross([0, 1, 0], n)), t = cross(n, a), at = up(p), dark = iris === NOIR || ink(iris).slice(0, 3).every((v) => v < 0.03), o = dark ? '#3b2415' : iris;
  b.grid(16, 9, (u, v) => { const g = u * Math.PI * 2, h = v * Math.PI * 0.62, s = Math.sin(h) * r, c = Math.cos(h) * r; return add(add(add(at, a, Math.cos(g) * s), t, Math.sin(g) * s), n, c); }, (u, v) => { const g = u * Math.PI * 2, q = v * (slit ? 1 + 1.4 * Math.abs(Math.cos(g)) : 1); return q < (slit ? 0.4 : dark ? 0.42 : 0.26) ? '#08080a' : v < 0.62 ? (v > 0.54 ? shade(o, 0.35) : o) : dark || slit ? shade(o, 0.4) : white; }, 0.06);
  b.ball(add(add(add(at, n, r * 0.92), a, r * 0.28), [0, 1, 0], r * 0.36), r * 0.3, r * 0.3, r * 0.3, '#ffffff', 6, 0.1);
}
/** Pálpebra e sombra em volta do olho. */
export const lid = (p: V, r: number, c: string, k = 1.5): Paint => ({ c, at: (q) => step(r * k, r * (k - 0.35), Math.hypot(q[0] - p[0], q[1] - p[1], (q[2] - p[2]) * 1.15)) * 0.85 });
/** Orelha em concha: duas folhas, a de trás com a cor do pelo e a da frente rosada. */
function ear(b: Brush, base: V, dir: V, face: V, w: number, len: number, round: number, out: string, inn: string, n = 8) {
  const d = norm(up(dir)), s = norm(cross(d, up(face))), f = cross(s, d), at = up(base);
  const half = (v: number) => (w / 2) * (round ? Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (v - 0.35) / 0.65), 2.4))) * Math.min(1, 0.7 + v) : Math.pow(1 - v, 0.72) * (1 + 0.35 * v));
  for (const k of [0, 1]) b.grid(n, n, (u, v) => { const e = (k ? u : 1 - u) * 2 - 1, h = half(v) * (k ? 0.86 : 1); return add(add(add(at, d, len * v * (k ? 0.95 : 1)), s, e * h), f, (e * e - 1) * w * 0.3 * (1 - v * 0.6) + (k ? w * 0.045 : 0)); }, (u, v) => { const e = Math.abs(u * 2 - 1); return k ? (e > 0.82 || v > 0.93 ? out : blend(inn, out, Math.min(1, v * 0.4 + e * 0.35))) : out; });
}
/** Tufos de pelo ou penas deitados sobre a pele, com a cor dela. */
function shag(b: Brush, s: Skin, n: number, len: number, wide: number, flow: (p: V, m: V) => V, keep: (p: V, m: V) => number, r: ReturnType<typeof dice>, lift = 0.3) {
  for (let k = 0; k < n; k++) {
    const i = Math.floor(r(s.pos.length)), p = s.pos[i], m = s.nor[i], g = keep(p, m); if (r() > g || !s.pos.length) continue;
    const f = flow(p, m), c = f[0] * m[0] + f[1] * m[1] + f[2] * m[2], d = norm(add(norm(add(f, m, -c)), m, lift * r(0.5, 1.4))), l = len * r(0.7, 1.25) * Math.max(0.45, g), o = b.size, t = r(0.92, 1.1), q = s.col[i], w = wide * r(0.8, 1.2);
    const P = up(add(p, m, -wide * 0.1)), D = up(d), N = norm(up(m)), S = norm(cross(D, N)), nn = norm(add(N, S, r(-0.25, 0.25)));
    const tone = (z: number) => q.map((v) => Math.min(1, v * t * z)) as V, put = (x: V, z: number) => { b.pos.push(...x); b.nor.push(...nn); b.ink.push(...tone(z), 0); };
    put(P, 0.9); put(add(add(P, D, l * 0.5), S, w * 0.5), 1); put(add(add(P, D, l), N, -l * 0.12), 1.06); put(add(add(P, D, l * 0.5), S, -w * 0.5), 1);
    b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
}

/** Elipsoide de uma peça do catálogo. */
function blob(p: Part, c: string, soft = 0.35): Prim {
  const z = p.z + p.h / 2, m = Math.max(p.w, p.d, p.h) / 2, sq: V = [p.w / 2 / m, p.d / 2 / m, p.h / 2 / m], k = Math.min(p.w, p.d, p.h) * soft, rot = p.r || p.tilt ? [(-(p.r ?? 0) * Math.PI) / 180, (-(p.tilt ?? 0) * Math.PI) / 180] as [number, number] : undefined;
  if ((p.s === 'cilindro' || p.s === 'taca' || p.s === 'cupula') && p.h > p.w) { const r = p.w / 2; return { a: [p.x, p.y, p.z + r * 0.7], b: [p.x, p.y, p.z + p.h - r * 0.7], ra: r, rb: r, k, c, rot }; }
  if (p.s === 'tuboX' || p.s === 'tuboY') { const r = p.h / 2, l = (p.s === 'tuboX' ? p.w : p.d) / 2 - r * 0.7, v: V = p.s === 'tuboX' ? [l, 0, 0] : [0, l, 0], o: V = [p.x, p.y, z]; return { a: sub(o, v), b: add(o, v), ra: r, rb: r, k, c, rot }; }
  return { a: [p.x, p.y, z], b: [p.x, p.y, z], ra: m, rb: m, sq, k, c, rot };
}
/** Mancha com a borda desfiada. */
const patch = (p: Part, c: string, size: number, grow = 1): Paint => { const q = blob(p, c), s = Math.min(p.w, p.d, p.h) * 0.22 + size * 0.0025; q.ra *= grow; q.rb *= grow; return { c, at: (v) => step(s, -s * 0.4, far(q, ...v) + (noise(v[0] * 26 / size, v[1] * 26 / size, v[2] * 26 / size) - 0.5) * s * 1.5) }; };

/** Raças de pelo comprido: comprimento dos tufos, em cm. */
const LONG: Record<string, number> = { caoGolden: 7, caoPastor: 5, caoHusky: 5, caoBorder: 7, caoShihTzu: 7, caoYorkshire: 5.5, caoLulu: 5.5, gatoPersa: 5, gatoMaineCoon: 6, gatoRagdoll: 4.6, gatoAngora: 4.4, gatoNoruegues: 5.6, coelhoAngora: 5.4, coelhoLeao: 4, hamsterAngora: 2, porquinhoPeruano: 5, porquinhoAbissinio: 2.4, porquinhoCoroado: 1.6 };

export interface Figure { b: Brush; rest: Part[] }

/* ---------- Quatro patas ---------- */
function four(type: string, o: Four, hue: Hue, b: Brush, q: number, size: number): void {
  const { L, T, B, G, leg } = o, pose = o.pose ?? 'pe', cat = type.startsWith('gato'), [hw, hd, hh] = o.head, [ml, mw, mh] = o.nose, es = o.es ?? 1, waist = o.waist ?? 0.95, w = G / T, C = hue('c'), H = (c: string | undefined) => hue(c ?? 'c');
  const hip: V = pose === 'pe' ? [0, -B * 0.32, L + T / 2] : [0, -B * (pose === 'senta' ? 0.2 : 0.3), T * 0.48], chest: V = pose === 'pe' ? [0, B * 0.3, L + T / 2] : pose === 'senta' ? [0, B * 0.14, L + T * 0.42] : [0, B * 0.28, T * 0.54], head = add(chest, [0, o.neck[0], o.neck[1]]);
  const l: Prim[] = [], P = (a: V, z: V, ra: number, rb: number, c = C, k = T * 0.18, sq?: V) => l.push({ a, b: z, ra, rb, c, k, sq }), both = (f: (k: 1 | -1) => void) => { f(1); f(-1); }, sock = H(o.sock);
  const mid = add(mixV(hip, chest, 0.42), [0, 0, T * (1 - waist) * 0.55]), hk = (o.hip ?? 0.9) * 0.5;
  // Tronco: tórax fundo, cintura e garupa.
  P(add(chest, [0, -T * 0.12, -T * 0.02]), mid, T * 0.5, T * 0.47 * waist, C, T * 0.2, [w, 1, 1]);
  P(mid, hip, T * 0.46 * waist, T * hk * 0.94, C, T * 0.2, [w * 0.96, 1, 1]);
  P(add(chest, [0, T * 0.2, -T * 0.06]), add(chest, [0, T * 0.05, T * 0.1]), T * 0.36, T * 0.4, C, T * 0.2, [w * 0.92, 1, 1]);
  const x = G * 0.29, fy = chest[1] + T * 0.05;
  const paw = (px: number, y: number, z = leg * 0.4) => { P([px, y - leg * 0.1, z], [px, y + leg * 0.55, z * 0.9], leg * 0.52, leg * 0.5, sock, leg * 0.25, [1.12, 1, 0.78]); paws.push([px, y + leg * 0.8, z]); }, paws: V[] = [];
  both((k) => {
    if (pose === 'deita') { P([k * x, chest[1] + T * 0.1, T * 0.4], [k * x * 1.06, chest[1] + T * 0.2, leg * 0.6], T * 0.3, leg * 0.6, C, T * 0.14, [0.55, 1, 1]); P([k * x * 1.05, chest[1] + T * 0.2, leg * 0.52], [k * x, chest[1] + T * 0.85, leg * 0.48], leg * 0.55, leg * 0.46, sock, leg * 0.4); paw(k * x, chest[1] + T * 0.9); return; }
    // Ombro, cotovelo, punho e pata.
    const top = chest[2] - T * 0.1, elb: V = [k * x * 1.02, fy - T * 0.1, Math.max(leg, L * 0.98)], wr: V = [k * x, fy + T * 0.01, L * 0.3 + leg * 0.2];
    P([k * G * 0.27, fy + T * 0.02, top + T * 0.12], elb, T * 0.27, leg * 0.66, C, T * 0.16, [0.5 + 0.1 * w, 1, 1]);
    P(elb, wr, leg * 0.6, leg * 0.43, C, leg * 0.4); P(wr, [k * x, fy + leg * 0.1, leg * 0.5], leg * 0.43, leg * 0.47, sock, leg * 0.4); if (o.sock) P(mixV(elb, wr, 0.6), wr, leg * 0.5, leg * 0.45, sock, leg * 0.3); paw(k * x, fy + leg * 0.2);
  });
  both((k) => {
    if (pose === 'pe') {
      // Coxa, joelho, jarrete e pé: a perna de trás faz um Z.
      const kn: V = [k * x * 1.08, hip[1] + T * 0.13, L * 0.86 + T * 0.05], hk2: V = [k * x, hip[1] - T * 0.24, L * 0.4 + leg * 0.2], ft: V = [k * x, hip[1] - T * 0.17, leg * 0.5];
      P([k * G * 0.25, hip[1] - T * 0.03, hip[2] - T * 0.02], kn, T * 0.36, leg * 0.78, C, T * 0.16, [0.42 + 0.16 * w, 1, 1]);
      P(kn, hk2, leg * 0.76, leg * 0.42, C, leg * 0.45); P(hk2, ft, leg * 0.42, leg * 0.42, o.sock ? sock : C, leg * 0.35); paw(k * x, hip[1] - T * 0.12);
    } else { P([k * G * 0.36, hip[1] + T * 0.06, T * 0.42], [k * G * 0.4, hip[1] + T * 0.36, T * 0.4], T * 0.4, T * 0.32, C, T * 0.12, [0.48, 1, 1]); P([k * G * 0.46, hip[1] + T * 0.1, leg * 0.5], [k * G * 0.46, hip[1] + T * 0.6, leg * 0.42], leg * 0.5, leg * 0.46, sock, leg * 0.3); paw(k * G * 0.46, hip[1] + T * 0.7); }
  });
  // Pescoço, crânio, bochechas, focinho e queixo.
  P(add(chest, [0, T * 0.08, T * 0.12]), add(head, [0, -hd * 0.2, -hh * 0.14]), Math.min(G * 0.46, T * 0.42), Math.min(hw * 0.37, G * 0.42), C, T * 0.2);
  P(add(head, [0, -hd * 0.1, hh * 0.02]), add(head, [0, hd * 0.12, 0]), hh * 0.46, hh * 0.42, C, hw * 0.14, [(hw / hh) * (cat ? 1 : 0.94), 1, 1]);
  both((k) => P(add(head, [k * hw * 0.24, hd * 0.12, -hh * 0.16]), add(head, [k * hw * 0.2, hd * 0.26, -hh * 0.18]), hw * 0.23, hw * 0.18, C, hw * 0.14));
  const ny = head[1] + hd * 0.3, nz = head[2] - hh * 0.15, mc = H(o.mask), tip = ny + ml * 0.92, sm: V = [1, 1, Math.min(1.1, mh / mw)];
  P([0, head[1] + hd * 0.22, nz + mh * 0.04], [0, tip - mw * 0.36, nz], mw * 0.52, mw * (cat ? 0.4 : 0.41), mc, hw * 0.12, sm);
  P([0, head[1] + hd * 0.16, nz - mh * 0.28], [0, tip - mw * 0.55, nz - mh * 0.4], mw * 0.36, mw * 0.25, mc, mw * 0.1);
  if (cat) both((k) => P([k * mw * 0.2, tip - mw * 0.34, nz - mh * 0.12], [k * mw * 0.2, tip - mw * 0.32, nz - mh * 0.12], mw * 0.27, mw * 0.27, mc, mw * 0.08));
  both((k) => P(add(head, [k * hw * 0.2, hd * 0.24, hh * 0.24]), add(head, [k * hw * 0.24, hd * 0.2, hh * 0.24]), hw * 0.12, hw * 0.1, C, hw * 0.14));
  const ec = H(o.earC);
  if (o.ear === 'cai') both((k) => P(add(head, [k * hw * 0.42, -hd * 0.08, hh * 0.24]), add(head, [k * hw * 0.55, hd * 0.02, hh * 0.12 - hh * 0.55 * es]), hw * 0.16, hd * 0.21, ec, hw * 0.07, [0.36, 1, 1]));
  if (o.ear === 'dobra') both((k) => { P(add(head, [k * hw * 0.32, -hd * 0.04, hh * 0.4]), add(head, [k * hw * 0.44, hd * 0.12, hh * 0.36]), hw * 0.15 * es, hw * 0.1 * es, ec, hw * 0.06, [1, 1, 0.45]); P(add(head, [k * hw * 0.42, hd * 0.08, hh * 0.38]), add(head, [k * hw * 0.48, hd * 0.24, hh * 0.24]), hw * 0.13 * es, hw * 0.05 * es, ec, hw * 0.05, [0.7, 0.6, 1]); });
  if (o.tail) {
    const root = add(hip, [0, -T * 0.36, T * 0.14]), pts: V[] = [add(hip, [0, -T * 0.18, T * 0.16]), root, ...o.tail.map(([y, z]) => add(root, [0, y, z]))], [ta, tb] = o.tw ?? [T * 0.2, T * 0.1], n = 12;
    for (let k = 0; k < n; k++) { const a = k / n, z = (k + 1) / n; P(curve(pts, a), curve(pts, z), lerp(ta, tb, a) / 2, (lerp(ta, tb, z) / 2) * (k === n - 1 ? 0.8 : 1), o.tip && a > 0.72 ? H(o.tip) : H(o.tailC), Math.min(ta, tb) * 0.3); }
  }
  // Complementos da raça: o que está enterrado no corpo só pinta; o que sai dele vira volume.
  const body = [...l], paints: Paint[] = [], spine = (y: number) => lerp(hip[2], chest[2], Math.min(1, Math.max(0, (y - hip[1]) / (chest[1] - hip[1] || 1))));
  const jag = (p: V, s: number) => (noise((p[0] * 14) / T, (p[1] * 14) / T, (p[2] * 14) / T) - 0.5) * s * T, trunk = (p: V) => step(L * 0.55, L * 0.85, pose === 'pe' ? p[2] : L) * step(head[2] - hh * 0.3, head[2] - hh * 0.6, p[1] > chest[1] + T * 0.2 ? p[2] : 0);
  if (o.coat) paints.push({ c: H(o.coat), at: (p) => step(-T * 0.02, T * 0.12, p[2] - spine(p[1]) + jag(p, 0.24)) * step(chest[1] + T * 0.6, chest[1] + T * 0.25, p[1]) });
  if (o.belly) paints.push({ c: H(o.belly), at: (p, n) => Math.max(step(-0.25, -0.6, n[2]) * step(0, -T * 0.16, p[2] - spine(p[1]) + jag(p, 0.1)), step(chest[1] + T * 0.12, chest[1] + T * 0.36, p[1] + jag(p, 0.12)) * step(G * 0.42, G * 0.26, Math.abs(p[0])) * step(head[2] - hh * 0.2, head[2] - hh * 0.55, p[2])) * trunk(p) });
  const loose: Part[] = [];
  for (const p of o.more?.({ hip, chest, head }) ?? []) {
    const c = hue(p.c), m = Math.min(p.w, p.d, p.h), z: V = [p.x, p.y, p.z + p.h / 2];
    if (p.as === 'mancha') { paints.push(patch(p, c, size)); continue; }
    if (p.s !== 'esfera' || m < size * 0.006) { if (p.s === 'esfera' || (p.s === 'cilindro' && p.c === '#4a2c18')) paints.push(patch(p, c, size, 1.1)); else if (p.s === 'taca') l.push(blob({ ...p, s: 'esfera' }, c)); else if (p.s === 'tuboX') { if (p.c !== '#ffffff') paints.push(patch({ ...p, d: p.h * 3, h: p.h * 0.8, s: 'esfera' }, c, size)); } else loose.push(p); continue; }
    if ((p.c === NOIR || p.c === o.eye) && p.w < hw * 0.19 && p.y > head[1] + hd * 0.3) continue;
    const deep = field(body, ...z);
    if (c !== C && Math.max(p.w, p.d, p.h) < hw * 0.55 && deep < m * 0.4) { paints.push(patch(p, c, size, 1.1)); continue; }
    if (LONG[type] && p.y > head[1] + hd * 0.3 && p.y < head[1] + hd && p.z < head[2]) { l.push(blob({ ...p, w: p.w * 0.7, d: p.d * 0.8, h: p.h * 0.72, z: p.z + p.h * 0.28 }, c, 0.8)); continue; }
    if (deep < -m * 0.12) { paints.push(patch(p, c, size, 1.04)); if (c === C || Math.max(p.w, p.h) > G * 0.8) l.push(blob(p, c)); } else l.push(blob(p, c, 0.5));
  }
  // Olhos: encostados na pele, olhando para a frente.
  const er = hw * (cat ? 0.09 : 0.075), noseC = H(o.noseC ?? NOIR), eyes = ([-1, 1] as const).map((k) => { const [p, n] = settle(body, add(head, [k * hw * (cat ? 0.25 : 0.24), hd * 0.42, hh * 0.1]), er * 0.5, size * 0.003); return { p, d: norm(add(n, [0, 1.1, 0.05])), k }; });
  const line = pose === 'pe' ? size * 0.004 : size * 0.0045, mz = nz - mh * (cat ? 0.32 : 0.24), dim = shade(mc, 0.35);
  for (const e of eyes) paints.push(lid(e.p, er, cat ? shade(C, 0.3) : '#1d1512'));
  // Boca, risco do focinho e dedos.
  paints.push({ c: ink(mc)[0] < 0.05 ? '#0b0a0a' : dim, at: (p) => (p[1] > head[1] + hd * 0.3 ? step(line * 1.5, line * 0.4, Math.abs(p[2] - mz + (cat ? Math.abs(p[0]) * 0.35 : -Math.abs(Math.max(0, tip - p[1] - mw * 0.4)) * 0.12))) * 0.8 : 0) }, { c: dim, at: (p) => (p[1] > tip - mw * 0.35 && p[2] > mz && p[2] < nz + mh * 0.2 ? step(line, line * 0.3, Math.abs(p[0])) * 0.7 : 0) });
  paints.push({ c: shade(sock, 0.32), at: (p, n) => { for (const t of paws) { const d = Math.abs(p[0] - t[0]); if (d < leg * 0.6 && p[2] < leg * 0.75 && p[1] > t[1] - leg * 0.35 && p[1] < t[1] + leg && n[1] > 0) { const g = Math.min(Math.abs(d - leg * 0.27), d); return step(leg * 0.09, leg * 0.03, g) * 0.75; } } return 0; } });
  const cell = mesh(l, q < 0.5 ? 700 : q < 1 ? 2000 : 4600), fine: [V, V] | undefined = q < 1 ? undefined : [[-hw * 0.6, head[1] - hd * 0.1, head[2] - hh * 0.6], [hw * 0.6, tip + mw * 0.2, head[2] + hh * 0.5]];
  const s = skin(l, paints, cell, fine, type === 'caoPoodle' ? (p) => (p[1] > head[1] + hd * 0.1 && p[2] < head[2] + hh * 0.3 ? 0 : (noise(p[0] * 0.42, p[1] * 0.42, p[2] * 0.42) - 0.5) * 2.2) : undefined, Math.min(cell, Math.max(cell / 2, hw / 19))); lay(b, s);
  for (const e of eyes) eye(b, e.p, e.d, er, o.eye ? hue(o.eye) : NOIR, cat);
  // Nariz com duas narinas.
  const np = settle(body, [0, tip, nz + mh * 0.24], 0, size * 0.003)[0], nw = mw * (cat ? 0.3 : 0.42);
  b.grid(14, 9, (u, v) => { const a = -u * Math.PI * 2, t = (v - 0.5) * Math.PI, c = Math.cos(t), y = Math.sin(t); return up(add(np, [(Math.cos(a) * c * nw * (0.78 + 0.22 * y)) / 2, Math.sin(a) * c * nw * 0.36, y * nw * 0.36])); }, (u, v) => (Math.abs(Math.abs(((u - 0.25 + 1.5) % 1) - 0.5) - 0.11) < 0.045 && v > 0.25 && v < 0.55 ? '#050505' : noseC), 0.3);
  const inn = blend(PINK, ec, 0.25);
  if (o.ear === 'pe') both((k) => ear(b, add(head, [k * hw * 0.3, -hd * 0.08, hh * 0.24]), [k * 0.2, -0.06, 1], [k * 0.35, 1, 0], hw * 0.46 * es, hw * 0.62 * es, 0, ec, inn, q < 1 ? 3 : 8));
  if (o.ear === 'morcego') both((k) => ear(b, add(head, [k * hw * 0.29, -hd * 0.06, hh * 0.22]), [k * 0.22, -0.04, 1], [k * 0.25, 1, 0], hw * 0.42 * es, hw * 0.78 * es, 1, ec, inn, q < 1 ? 3 : 8));
  if (q < 0.5) return;
  const long = LONG[type], r = dice(type.length * 77 + type.charCodeAt(type.length - 1));
  if (long) shag(b, s, 2600, long * 0.85, long * 0.17, (p) => (p[1] > head[1] - hd * 0.5 && p[2] > head[2] - hh * 0.9 ? [p[0] * 0.12, -1, -0.5] : [0, -0.75, p[2] > spine(p[1]) + T * 0.2 ? -0.1 : -1]), (p) => (p[1] > head[1] + hd * 0.02 && p[2] > head[2] - hh * 0.7 ? 0 : pose === 'pe' && p[2] < L * 0.6 && Math.abs(p[1] - hip[1]) < B ? (p[2] < L * 0.35 ? 0 : 0.2) : 1), r);
  if (cat || type === 'caoLulu' || long) both((k) => { for (let n = 0; n < 3; n++) { const a = add([0, tip, nz - mh * 0.1 + n * mh * 0.1], [k * mw * 0.36, -mw * 0.4, 0]); if (cat) b.tube([up(a), up(add(a, [k * hw * 0.42, mw * 0.1, (n - 0.7) * hh * 0.07])), up(add(a, [k * hw * 0.8, -mw * 0.3, (n - 1.4) * hh * 0.14]))], (t) => size * 0.0012 * (1 - t * 0.8), () => '#f4f1ea', 3, 5); } });
  for (const p of loose) solid(b, p, hue(p.c));
}
/** Peça dura (laço, espinho, elástico), desenhada à parte da pele. */
function solid(b: Brush, p: Part, c: string, gloss = 0) {
  const t = new Brush();
  if (p.s === 'cone') t.lathe([[0.5, 0], [0.42, 0.2], [0.24, 0.6], [0.001, 1]], 8, () => c, [0, 0, 0], 1, gloss);
  else if (p.s === 'cilindro' || p.s === 'taca') t.lathe([[p.s === 'taca' ? 0.33 : 0.46, 0], [0.5, 0.1], [0.5, 0.9], [0.44, 1], [0.001, 1]], 12, () => c, [0, 0, 0], 1, gloss);
  else if (p.s === 'tuboX') t.tube([[-0.5, 0.5, 0], [0.5, 0.5, 0]], () => 0.5, () => c, 6, 1);
  else if (p.s === 'tuboY') t.tube([[0, 0.5, -0.5], [0, 0.5, 0.5]], (k) => 0.5 - 0.3 * k * k, () => c, 10, 5, gloss);
  else if (p.s === 'esfera') t.ball([0, 0.5, 0], 1, 1, 1, c, 12, gloss);
  else t.block([0, 0.5, 0], 1, 1, 1, 0.25, 3, c, undefined, gloss);
  const a = (-(p.tilt ?? 0) * Math.PI) / 180, g = ((p.r ?? 0) * Math.PI) / 180, n = b.size;
  // Mesma ordem do 3D comum: estica, inclina no meio da peça e gira no piso.
  for (let i = 0; i < t.size; i++) {
    const turn = (x: number, y: number, z: number): V => { const y1 = y * Math.cos(a) + z * Math.sin(a), z1 = z * Math.cos(a) - y * Math.sin(a); return [x * Math.cos(g) - z1 * Math.sin(g), y1, x * Math.sin(g) + z1 * Math.cos(g)]; };
    const q = turn(t.pos[i * 3] * p.w, (t.pos[i * 3 + 1] - 0.5) * p.h, t.pos[i * 3 + 2] * p.d), m = turn(t.nor[i * 3] / p.w, t.nor[i * 3 + 1] / p.h, t.nor[i * 3 + 2] / p.d);
    b.pos.push(p.x + q[0], p.z + p.h / 2 + q[1], p.y + q[2]); b.nor.push(...norm(m)); b.ink.push(...t.ink.slice(i * 4, i * 4 + 4));
  }
  for (const i of t.idx) b.idx.push(i + n);
}

/* ---------- Os outros ---------- */
/** Nadadeira ondulada com raios. */
const fin = (b: Brush, p: Part, c: string, n: number) => b.grid(n * 2, Math.max(2, n >> 1), (u, v) => { const a = u * Math.PI * 2, r = v; return [p.x + (Math.cos(a) * r * p.w) / 2, p.z + p.h / 2 + (Math.sin(a) * r * p.h) / 2, p.y + Math.sin(a * 3 + r * 3) * r * Math.min(p.w, p.h) * 0.05]; }, (u, v) => shade(c, (Math.round(u * n * 2) % 2 ? 0.72 : 1.1) * (0.85 + 0.3 * v)), 0.35);
function fan(b: Brush, l: Part[], c: string, n: number) {
  const x1 = Math.max(...l.map((p) => p.x + p.w / 2)), x0 = Math.min(...l.map((p) => p.x - p.w / 2)), h0 = Math.min(...l.map((p) => p.h)), h1 = Math.max(...l.map((p) => p.h)), z = l[0].z + l[0].h / 2;
  b.grid(n * 3, n, (u, v) => { const e = u * 2 - 1, fork = 1 - 0.28 * (1 - Math.abs(e)), t = v * fork; return [lerp(x1, x0, t), z + e * lerp(h0 * 0.5, h1 * 0.62, Math.pow(v, 0.8)), l[0].y + Math.sin(u * 14 + v * 2) * v * h1 * 0.045]; }, (u, v) => shade(c, (Math.round(u * n * 3) % 2 ? 0.7 : 1.12) * (0.8 + 0.35 * v)), 0.35);
}
/** Penas de uma asa: três fileiras, das curtas em cima às compridas embaixo. */
function wing(b: Brush, p: Part, c: string, side: number, q: number) {
  const m = q < 1 ? 3 : 7, z0 = p.z + p.h, long = Math.max(p.d, p.h), flat = p.d > p.h;
  for (let row = 0; row < 3; row++) for (let k = 0; k < m; k++) {
    const t = k / (m - 1), y = flat ? lerp(p.y + p.d * 0.42, p.y - p.d * 0.25 - row * p.d * 0.05, t) : lerp(p.y + p.d * 0.34, p.y - p.d * 0.34, t), z = flat ? p.z + p.h * (0.82 - row * 0.2) : z0 - p.h * (0.12 + row * 0.2) - t * p.h * 0.06, rise = flat ? -0.35 - 0.5 * (1 - t) : -1.25 - 0.1 * t;
    b.leaf({ at: [p.x + side * p.w * (0.36 - row * 0.07), z, y], turn: Math.PI, rise, droop: flat ? -0.2 : -0.15, len: long * (0.3 + row * 0.13), wide: long * 0.17, tone: shade(c, 0.82 + row * 0.13 + (k % 2) * 0.1), roll: (side * Math.PI) / 2 * 0.9, fold: 0.12, steps: q < 1 ? 1 : 4, shape: (v) => Math.min(1, v * 4 + 0.4) * Math.sqrt(Math.max(0, 1 - v ** 5)), paint: (v, e) => shade(c, (e ? 0.8 : 1.15) * (0.75 + 0.35 * v) * (row === 2 ? 0.8 : 1)) });
  }
}
const quill = (b: Brush, p: Part, c: string, q: number) => {
  const a = (-(p.tilt ?? 0) * Math.PI) / 180, down = p.s === 'caixa', len = p.h, dir: V = [(p.x / p.h) * (down ? 0.6 : 1.5), Math.cos(a) * (down ? -1 : 1), -Math.sin(a) * (down ? -1 : 1)], root: V = [p.x, p.z + p.h / 2 - (dir[1] * len) / 2, p.y - (dir[2] * len) / 2], n = norm(dir);
  b.leaf({ at: root, turn: Math.atan2(n[0], n[2]), rise: Math.asin(n[1]), droop: down ? 0 : 0.5, len: len * 1.04, wide: Math.max(p.w, p.d * 0.7) * 1.15, fold: 0.2, steps: q < 1 ? 2 : 7, shape: (v) => Math.min(1, v * 3 + 0.3) * Math.sqrt(Math.max(0, 1 - v ** 4)), paint: (v, e) => shade(c, (e ? 0.82 : 1.2) * (0.8 + 0.25 * v)) });
};
function other(type: string, parts: Part[], hue: Hue, b: Brush, q: number, size: number): Part[] {
  const bird = /^(ave|galinha)/.test(type), fish = type.startsWith('peixe'), shell = type.startsWith('tartaruga'), plush = type === 'ursoPelucia', l: Prim[] = [], paints: Paint[] = [], rest: Part[] = [], eyes: Part[] = [], late: (() => void)[] = [], cell = size / 88, fans: Part[] = [], plates: Part[] = [];
  const swim = fish ? parts.slice(parts.findIndex((p) => p.as === 'leque') - 1) : parts;
  if (fish) rest.push(...parts.slice(0, parts.length - swim.length));
  // Cada peixe do aquário é uma pele à parte, para não se fundirem.
  if (fish) {
    const each: Part[][] = []; swim.forEach((p, i) => { if (swim[i + 1]?.as === 'leque' && p.as !== 'leque') each.push([]); each.at(-1)!.push(p); });
    const many = each.length > 3;
    for (const g of each) {
      const [m] = g, c = hue(m.c), body: Prim[] = [{ ...blob(m, c), k: m.h * 0.2 }, { a: [m.x - m.w * 0.2, m.y, m.z + m.h / 2], b: [m.x - m.w * 0.5, m.y, m.z + m.h / 2], ra: m.h * 0.28, rb: m.h * 0.1, sq: [1, 0.5, 1], k: m.h * 0.2, c }], pt: Paint[] = [{ c: shade(c, 0.35), at: (p) => step(m.w * 0.012, 0, Math.abs(Math.hypot(p[0] - (m.x + m.w * 0.32), p[2] - m.z - m.h / 2) - m.h * 0.34)) * (p[0] < m.x + m.w * 0.3 ? 0.6 : 0) }, { c: '#f4ead2', at: (p) => step(m.z + m.h * 0.34, m.z, p[2]) * 0.5 }], ff: Part[] = [];
      for (const p of g.slice(1)) { if (p.as === 'leque') ff.push(p); else if (p.as === 'olho') eyes.push(p); else if (p.as === 'nada') continue; else if (p.d <= 0.6 && p.s === 'esfera') fin(b, p, hue(p.c), q < 1 || many ? 3 : 9); else if (p.s === 'caixa') b.leaf({ at: [p.x, p.z + (p.z > m.z ? 0 : p.h), p.y], turn: -Math.PI / 2, rise: p.z > m.z ? 1.2 : -1.2, droop: 0.5, len: p.h * 1.15, wide: 1.5, tone: hue(p.c), steps: 4, roll: Math.PI / 2 }); else if (p.s === 'cilindro') rest.push(p); else if (p.w < m.w * 0.2) pt.push({ c: hue(p.c), at: (v) => step(p.w * 0.62, p.w * 0.42, Math.abs(v[0] - p.x + Math.sin(v[2] * 1.3) * p.w * 0.12)) }); else pt.push(patch(p, hue(p.c), m.w, 1.05)); }
      const s = skin(body, pt, m.w / (q < 1 ? 9 : many ? 15 : 28)); lay(b, s); if (ff.length) fan(b, ff, hue(ff[0].c), q < 1 ? 3 : many ? 3 : 9);
      for (const p of eyes.splice(0)) { const [at] = settle(body, [p.x, p.y, p.z + p.h / 2], p.w * 0.25, m.w * 0.01); eye(b, at, [0.25, Math.sign(p.y - m.y), 0.1], p.w * 0.55, '#d8b84a'); }
    }
    return rest;
  }
  const dull = (c: string) => hue(c);
  for (const p of swim) {
    const c = dull(p.c), m = Math.min(p.w, p.d, p.h), z: V = [p.x, p.y, p.z + p.h / 2];
    if (plush && p.c === '#26292c') { if (p.x) eyes.push(p); else late.push(() => solid(b, p, c, 0.3)); continue; }
    if (p.as === 'fora') rest.push(p);
    else if (p.as === 'olho') eyes.push(p);
    else if (p.as === 'nada') continue;
    else if (p.as === 'placa') plates.push(p);
    else if (p.as === 'mancha') paints.push(patch(p, c, size));
    else if (p.as === 'asa') { l.push({ ...blob(p, c, 0.6) }); late.push(() => wing(b, p, c, Math.sign(p.x), q)); }
    else if (p.as === 'orelha') late.push(() => { const k = Math.sign(p.x), long = p.h > p.w * 1.5, a = ((p.tilt ?? 0) * Math.PI) / 180; ear(b, [p.x * (long ? 1 : 0.92), p.y - (long ? Math.sin(a) * p.h * -0.42 : 0) , p.z + (long ? 0 : p.h * 0.1)], [k * 0.22, long ? Math.sin(a) : -0.2, 1], [k * 0.45, 1, 0], p.w * (long ? 1.35 : 1.15), p.h * (long ? 1 : 0.95), 1, c, blend(PINK, c, 0.2), q < 1 ? 3 : 8); });
    else if (p.as === 'bico') late.push(() => { const z = p.z + p.h / 2; b.tube([[0, z + p.h * 0.2, p.y - p.d * 0.5], [0, z + p.h * 0.18, p.y + p.d * 0.25], [0, z - p.h * 0.25, p.y + p.d * 0.62], [0, z - p.h * 0.85, p.y + p.d * 0.5]], (t) => p.w * 0.62 * Math.sqrt(1 - t * 0.98), () => c, 10, 9, 0.35); b.tube([[0, z - p.h * 0.25, p.y - p.d * 0.4], [0, z - p.h * 0.42, p.y + p.d * 0.3]], (t) => p.w * 0.42 * (1 - t * 0.6), () => shade(c, 0.6), 8, 3, 0.35); });
    else if (p.c === '#e3a3a0' && p.x === 0 && eyes.length + parts.filter((e) => e.as === 'olho').length && p.w < size * 0.09) late.push(() => { b.ball([0, z[2], p.y], p.w * 0.85, p.h * 0.8, p.d, c, 10, 0.3); });
    else if (p.s === 'cone' && LONG[type]) continue;
    else if (p.as === 'pena') late.push(() => quill(b, p, c, q));
    else if (p.s === 'cone' || p.s === 'caixa' || (p.s === 'cilindro' && bird) || (p.s === 'tuboY' && bird)) late.push(() => solid(b, p, c, bird && p.s !== 'cilindro' ? 0.4 : 0));
    else if (p.s !== 'esfera') { if (m < cell * 1.3) late.push(() => solid(b, p, c)); else l.push(blob(p, c, 0.4)); }
    else if (p.c === NOIR && p.w < size * 0.03 && l.some((e) => far(e, ...z) < 0)) continue;
    else {
      const inn = l.length ? field(l, ...z) : 1, same = l.length && c === hue('c');
      if (same && Math.max(p.w, p.d, p.h) < m * 1.3) { l.push(blob(p, c, 0.42)); continue; }
      if (m < cell * 1.4 && inn < m) paints.push(patch(p, c, size, 1.15));
      else if (m < cell * 1.4) late.push(() => solid(b, p, c, 0.35));
      else if (inn < -m * 0.25 && !same) { paints.push(patch(p, c, size, 1.04)); l.push(blob(p, c)); } else l.push(blob(p, c, bird || plush ? 0.3 : 0.42));
    }
  }
  if (fans.length) fan(b, fans, hue(fans[0].c), 8);
  let bump: ((p: V, n: V) => number) | undefined;
  if (shell) {
    const main = parts[1], c = hue('c'), top = main.z + main.h * 0.42, inShell = (p: V) => { const r = Math.hypot((p[0] - main.x) / main.w, (p[1] - main.y) / main.d) * 2; return r < 1.02 && p[2] > main.z + main.h * 0.3 * (1 - (1 - r) * 0.5) ? 1 : 0; };
    if (plates.length) {
      const pc = hue(plates[0].c), near = (p: V) => { let a = 1e9, z = 1e9; for (const q of plates) { const d = Math.hypot((p[0] - q.x) / main.w, (p[1] - q.y) / main.d) * (Math.abs(q.x) + Math.abs(q.y) > main.w * 0.32 ? 1.08 : 1); if (d < a) { z = a; a = d; } else if (d < z) z = d; } return [a, z - a]; };
      paints.unshift({ c: shade(c, 0.4), at: (p) => (inShell(p) ? step(0.03, 0.008, near(p)[1]) : 0) });
      paints.unshift({ c: pc, at: (p) => { if (!inShell(p)) return 0; const [a] = near(p); return step(0.1, 0.02, a) * 0.9 + (Math.sin(a * 190) > 0.4 ? 0.18 : 0); } });
      bump = (p) => (inShell(p) ? step(0, 0.05, near(p)[1]) * main.h * 0.035 : 0);
    }
    void top;
  }
  const s = skin(l, paints, mesh(l, q < 0.5 ? 600 : q < 1 ? 2200 : shell ? 6500 : 4600), undefined, bump); lay(b, s);
  for (const f of late) f();
  for (const p of eyes) { const [at, n] = settle(l, [p.x, p.y, p.z + p.h / 2], p.w * 0.22, size * 0.003); eye(b, at, norm(add(n, [0, 0.35, 0.1])), Math.max(p.w, p.h) * 0.56, hue(p.c), type.startsWith('lagarto')); }
  if (q < 0.5) return rest;
  const r = dice(type.length * 91 + type.charCodeAt(type.length - 1)), long = LONG[type];
  if (long) shag(b, s, 2200, long * 0.85, long * 0.18, (p) => [p[0] * 0.1, -0.7, -0.7], (p) => { const e = eyes[0]; return e && p[1] > e.y - size * 0.05 ? 0 : p[2] < size * 0.05 ? 0 : 1; }, r);
  if (type.startsWith('galinha')) { const T = parts[0].h, fluffy = type.endsWith('Sedosa'), e = eyes[0]; shag(b, s, fluffy ? 1500 : 1300, T * (fluffy ? 0.22 : 0.24), T * (fluffy ? 0.09 : 0.15), (p) => (p[1] > T * 0.3 ? [0, -0.25, -1] : [0, -1, -0.25]), (p) => (e && p[1] > e.y - T * 0.1 && p[2] > e.z - T * 0.25 ? 0 : p[2] < T * 0.62 ? 0.15 : 1), r, fluffy ? 0.7 : 0.16); }
  if (type.startsWith('ave')) { const w = parts[3].w, e = eyes[0]; shag(b, s, 700, w * 0.3, w * 0.17, () => [0, -0.35, -1], (p) => (e && p[1] > e.y - w * 0.12 && p[2] > e.z - w * 0.3 ? 0 : 0.9), r, 0.12); }
  return rest;
}

/** Monta o bicho inteiro. `rest` são as peças que continuam como estão (poleiro, aquário). */
export function animal(type: string, parts: Part[], size: number, hue: Hue, q: number): Figure {
  const b = new Brush(), body = SCULPT.get(type)?.four;
  if (body) { four(type, body, hue, b, q, size); return { b, rest: [] }; }
  return { b, rest: other(type, parts, hue, b, q, size) };
}
export { step };
export type { Tone };
