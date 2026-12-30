/** Os próprios bichos: raças de cachorro e de gato e outros oito tipos de pet. A frente de cada um é +y. */
import { ball, box, cone, cyl, rep, tilted, tubeX, tubeY, type CatalogItem, type Part } from './parts';

type P3 = [number, number, number];
const NOIR = '#1b1c1e', PINK = '#e3a3a0', CREAM = '#f1e6d0', SNOW = '#f7f5f0', BEAK = '#d99a3a', SAND = '#dccba4', LEAF = '#4f8f4a';
/** Elipsoide pelo centro. */
const at = ([x, y, z]: P3, w: number, d: number, h: number, c = 'c'): Part => ball(x, y, z - h / 2, w, h, c, d);
const add = (a: P3, x: number, y: number, z: number): P3 => [a[0] + x, a[1] + y, a[2] + z];
const mix = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const like = (as: Part['as'], p: Part): Part => ({ ...p, as });
const pair = (f: (k: 1 | -1) => Part | Part[]): Part[] => ([-1, 1] as const).flatMap((k) => f(k));
/** Fileira de bolas de um ponto a outro, afinando de `wa` para `wb`: vira pescoço, rabo ou corpo. */
const chain = (a: P3, b: P3, wa: number, wb: number, c = 'c', tall = 1, n = 0): Part[] => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = Math.max(2, n || Math.ceil(len / (Math.min(wa, wb) * 0.3)));
  return rep(Math.min(m, 14) + 1, (k) => { const t = k / Math.min(m, 14), s = wa + (wb - wa) * t; return at(mix(a, b, t), s, s * Math.max(1, tall * 0.9), s * tall, c); });
};
/** Curva suave pelos pontos (Catmull-Rom), afinando do começo ao fim. */
const path = (pts: P3[], wa: number, wb: number, c = 'c'): Part[] => {
  const n = pts.length - 1, len = pts.slice(1).reduce((t, p, k) => t + Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1], p[2] - pts[k][2]), 0), m = Math.min(26, Math.max(6, Math.ceil(len / (Math.min(wa, wb) * 0.32))));
  return rep(m + 1, (k) => {
    const t = (k / m) * n, i = Math.min(n - 1, Math.floor(t)), f = t - i, g = (j: number) => pts[Math.max(0, Math.min(n, j))];
    const q = [0, 1, 2].map((e) => { const [p0, p1, p2, p3] = [g(i - 1)[e], g(i)[e], g(i + 1)[e], g(i + 2)[e]]; return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); }) as P3;
    const s = wa + ((wb - wa) * k) / m;
    return at(q, s, s, s, c);
  });
};
/** Tufos espalhados sobre um elipsoide: pelo encaracolado ou muito cheio. */
const fleece = (p: P3, w: number, d: number, h: number, n: number, s: number, c = 'c'): Part[] => rep(n, (k) => {
  const v = 1 - (2 * (k + 0.5)) / n, r = Math.sqrt(1 - v * v), a = k * 2.39996;
  return at(add(p, (Math.cos(a) * r * w) / 2, (Math.sin(a) * r * d) / 2, (v * h) / 2), s, s, s, c);
});

export interface Four {
  /** Altura da perna, altura, comprimento e largura do corpo. */
  L: number; T: number; B: number; G: number;
  leg: number;
  /** Cabeça: avanço e subida a partir do peito; largura, fundo e altura. */
  neck: [number, number]; head: [number, number, number];
  /** Focinho: comprimento, largura e altura. */
  nose: [number, number, number];
  ear: 'pe' | 'cai' | 'dobra' | 'morcego' | 'nada'; es?: number;
  /** Pontos do rabo a partir do quadril, em cm, e as grossuras. */
  tail?: [number, number][]; tw?: [number, number];
  /** Barriga, manto, meias, focinho, orelhas, rabo, ponta do rabo, nariz e olhos. */
  belly?: string; coat?: string; sock?: string; mask?: string; earC?: string; tailC?: string; tip?: string; noseC?: string; eye?: string;
  /** Cintura fina (1 = reto) e quadril. */
  waist?: number; hip?: number;
  pose?: 'pe' | 'senta' | 'deita';
  more?: (b: { hip: P3; chest: P3; head: P3 }) => Part[];
}
/** Quadrúpede montado pelas medidas da raça. */
function four(o: Four): Part[] {
  const { L, T, B, G, leg } = o, pose = o.pose ?? 'pe', [hw, hd, hh] = o.head, [ml, mw, mh] = o.nose, es = o.es ?? 1, up = T / G;
  const hip: P3 = pose === 'pe' ? [0, -B * 0.32, L + T / 2] : [0, -B * (pose === 'senta' ? 0.2 : 0.3), T * 0.48];
  const chest: P3 = pose === 'pe' ? [0, B * 0.3, L + T / 2] : pose === 'senta' ? [0, B * 0.14, L + T * 0.42] : [0, B * 0.28, T * 0.54];
  const head = add(chest, 0, o.neck[0], o.neck[1]), gh = G * (o.hip ?? 0.9), waist = o.waist ?? 0.95, mid = mix(hip, chest, 0.42), body: Part[] = [];
  const barrel = (c: string, dz: number, k: number, a = 0, b = 1) => [...chain(add(mix(hip, chest, a), 0, 0, dz), add(mid, 0, 0, dz + T * (1 - waist) * 0.4), gh * k, G * waist * k, c, up, 8), ...chain(add(mid, 0, 0, dz + T * (1 - waist) * 0.4), add(mix(hip, chest, b), 0, 0, dz), G * waist * k, G * 1.04 * k, c, up, 8)];
  body.push(...barrel('c', 0, 1));
  if (o.belly) body.push(...barrel(o.belly, -T * 0.09, 0.88, 0.1), at(add(chest, 0, T * 0.16, -T * 0.04), G * 0.78, T * 0.8, T * 0.86, o.belly));
  if (o.coat) body.push(...barrel(o.coat, T * 0.07, 0.95, 0, 0.86));
  // Pernas: na frente sempre retas; atrás, dobradas quando o bicho está sentado ou deitado.
  const paw = (x: number, y: number): Part => at([x, y + leg * 0.35, leg * 0.36], leg * 1.2, leg * 1.75, leg * 0.8, o.sock ?? 'c');
  const post = (x: number, y: number, z: number): Part[] => [cyl(x, y, leg * 0.2, leg, z), ...(o.sock ? [cyl(x, y, leg * 0.2, leg * 1.06, z * 0.45, o.sock)] : []), paw(x, y)];
  body.push(...pair((k) => (pose === 'deita'
    ? [tubeY(k * G * 0.3, chest[1] + T * 0.45, 0, T * 0.9, leg, o.sock ?? 'c'), at([k * G * 0.3, chest[1] + T * 0.92, leg * 0.45], leg * 1.2, leg * 1.4, leg * 0.9, o.sock ?? 'c')]
    : post(k * G * 0.29, chest[1] + T * 0.05, chest[2] - T * 0.12))));
  body.push(...pair((k) => (pose === 'pe'
    ? [...post(k * G * 0.29, hip[1] - T * 0.05, L + T * 0.2), at([k * G * 0.27, hip[1], L + T * 0.22], leg * 1.7, T * 0.72, T * 0.8)]
    : [at([k * G * 0.4, hip[1] + T * 0.16, T * 0.4], G * 0.42, T * 1.05, T * 0.78), at([k * G * 0.46, hip[1] + T * 0.62, leg * 0.4], leg * 1.25, leg * 2.3, leg * 0.8, o.sock ?? 'c')])));
  body.push(...chain(add(chest, 0, T * 0.12, T * 0.12), add(head, 0, -hd * 0.12, -hh * 0.12), Math.min(G * 0.86, T * 0.8), Math.min(hw * 0.74, G * 0.8), 'c', 1, 6));
  body.push(at(head, hw, hd, hh));
  const ny = head[1] + hd * 0.3, nz = head[2] - hh * 0.15;
  body.push(at([0, ny + ml * 0.38, nz], mw, ml * 1.3, mh, o.mask ?? 'c'), at([0, ny + ml * 0.98, nz + mh * 0.22], mw * 0.42, mw * 0.32, mw * 0.32, o.noseC ?? NOIR));
  const e = Math.max(0.5, hw * 0.15);
  body.push(...pair((k) => [at([k * hw * 0.25, head[1] + hd * 0.4, head[2] + hh * 0.1], e, e, e * 1.1, o.eye ?? NOIR), ...(o.eye ? [at([k * hw * 0.25, head[1] + hd * 0.4 + e * 0.34, head[2] + hh * 0.1], e * 0.42, e * 0.5, e * 0.8, NOIR)] : [])]));
  const ec = o.earC ?? 'c';
  body.push(...pair((k): Part[] => {
    if (o.ear === 'pe') return [cone(k * hw * 0.31, head[1] - hd * 0.06, head[2] + hh * 0.24, hw * 0.4 * es, hw * 0.56 * es, ec, hw * 0.24 * es), cone(k * hw * 0.31, head[1] + hd * 0.01, head[2] + hh * 0.26, hw * 0.25 * es, hw * 0.4 * es, PINK, hw * 0.2 * es)];
    if (o.ear === 'morcego') return [at([k * hw * 0.34, head[1] - hd * 0.04, head[2] + hh * 0.36 + hw * 0.24 * es], hw * 0.32 * es, hw * 0.16 * es, hw * 0.74 * es, ec), at([k * hw * 0.34, head[1] + hd * 0.03, head[2] + hh * 0.36 + hw * 0.24 * es], hw * 0.2 * es, hw * 0.12 * es, hw * 0.54 * es, PINK)];
    if (o.ear === 'cai') return [at([k * hw * 0.5, head[1] - hd * 0.04, head[2] + hh * 0.14 - hh * 0.3 * es], hw * 0.17, hd * 0.44, hh * 0.76 * es, ec)];
    if (o.ear === 'dobra') return [at([k * hw * 0.38, head[1] + hd * 0.06, head[2] + hh * 0.38], hw * 0.3 * es, hw * 0.34 * es, hw * 0.16 * es, ec)];
    return [];
  }));
  if (o.tail) {
    const root = add(hip, 0, -T * 0.4, T * 0.16), pts = [root, ...o.tail.map(([y, z]) => add(root, 0, y, z))], [a, b] = o.tw ?? [T * 0.2, T * 0.1];
    body.push(...path(pts, a, b, o.tailC ?? 'c'));
    if (o.tip) body.push(at(pts.at(-1)!, b * 1.35, b * 1.5, b * 1.35, o.tip));
  }
  return [...body, ...(o.more?.({ hip, chest, head }) ?? [])];
}
/** Listras em volta do corpo. */
const stripes = (a: P3, b: P3, n: number, w: number, h: number, c: string, t = 1.2): Part[] => rep(n, (k) => ({ ...at(add(mix(a, b, (k + 0.5) / n), 0, 0, h * 0.05), w, t, h, c), as: 'mancha' as const }));
/** Pintas na superfície do corpo: ângulo, posição ao longo dele e tamanho. */
const spots = (a: P3, b: P3, w: number, h: number, list: [number, number, number][], c: string): Part[] => list.map(([g, t, s]) => { const r = (g * Math.PI) / 180, p = mix(a, b, t), k = 1 - (s * 0.42) / (w / 2); return { ...at(add(p, Math.cos(r) * (w / 2) * k, 0, Math.sin(r) * (h / 2) * k), s, s, s, c), as: 'mancha' as const }; });
const SCATTER: [number, number, number][] = [[20, 0.05, 1], [160, 0.1, 0.8], [60, 0.22, 0.9], [-10, 0.3, 0.8], [130, 0.34, 1], [185, 0.42, 0.9], [35, 0.5, 1], [95, 0.55, 0.8], [165, 0.66, 0.9], [5, 0.7, 1], [70, 0.8, 0.8], [140, 0.9, 1], [25, 0.95, 0.8], [200, 0.88, 0.8], [-20, 0.88, 0.7]];
const speck = (s: number) => SCATTER.map(([g, t, k]): [number, number, number] => [g, t, s * k]);

const LIST: CatalogItem[] = [];
/** O que o 3D precisa para esculpir cada bicho: as peças na medida original e, nos de quatro patas, as medidas da raça. */
export const SCULPT = new Map<string, { parts: Part[]; lo: number; my: number; size: P3; four?: Four }>();
/** Mede as peças prontas: o tamanho do item é o do bicho, e mudar a medida estica tudo junto. */
function pet(type: string, name: string, color: string, tags: string, parts: Part[], more: Partial<CatalogItem> = {}, body?: Four) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of parts) [[p.x - p.w / 2, p.x + p.w / 2], [p.y - p.d / 2, p.y + p.d / 2], [p.z, p.z + p.h]].forEach(([a, b], k) => { lo[k] = Math.min(lo[k], a); hi[k] = Math.max(hi[k], b); });
  const W = Math.max(-lo[0], hi[0]) * 2, D = hi[1] - lo[1], H = hi[2] - lo[2], my = (hi[1] + lo[1]) / 2, w0 = Math.max(1, Math.round(W)), d0 = Math.max(1, Math.round(D)), h0 = Math.max(1, Math.round(H));
  SCULPT.set(type, { parts, lo: lo[2], my, size: [W, D, H], four: body });
  LIST.push({
    type, name, group: 'Pet', color, w: w0, d: d0, h: h0, tags: `pet animal bicho ${tags}`, ...more,
    build: (w, d, h) => parts.map((p) => ({ ...p, x: (p.x * w) / W, w: (p.w * w) / W, y: ((p.y - my) * d) / D, d: (p.d * d) / D, z: ((p.z - lo[2]) * h) / H, h: (p.h * h) / H })),
  });
}
const dog = (type: string, name: string, color: string, o: Four, tags = '') => pet(`cao${type}`, `Cachorro ${name}`, color, `raça cão cachorra ${tags}`, four(o), {}, o);
const cat = (type: string, name: string, color: string, o: Partial<Four>, tags = '') => { const f: Four = { L: 13, T: 11, B: 34, G: 11, leg: 3.4, neck: [7, 8], head: [10, 9, 9], nose: [2.2, 4.6, 3.2], ear: 'pe', noseC: PINK, eye: '#7fae4f', tail: [[-6, 2], [-11, 9], [-12, 18]], tw: [2.8, 2.2], waist: 0.92, ...o }; pet(`gato${type}`, `Gato ${name}`, color, `raça gata felino ${tags}`, four(f), {}, f); };

/* ---------- Cachorros ---------- */
dog('Labrador', 'labrador', '#e2c48c', { L: 27, T: 26, B: 74, G: 23, leg: 7, neck: [17, 21], head: [19, 19, 18], nose: [12, 10.5, 9], ear: 'cai', es: 0.85, earC: '#cfa869', tail: [[-10, 0], [-20, 2], [-32, 8]], tw: [7, 3.4], mask: '#ead3a4' });
dog('Golden', 'golden retriever', '#d59a4a', { L: 26, T: 27, B: 74, G: 25, leg: 7.4, neck: [16, 21], head: [19, 19, 18], nose: [11, 10, 9], ear: 'cai', es: 0.95, earC: '#bd7f35', tail: [[-10, 0], [-20, 0], [-33, 6]], tw: [7, 6], mask: '#e2b26c', more: ({ hip, chest }) => [
  // Franjas claras no peito, na barriga e no rabo.
  at(add(chest, 0, 11, -5), 18, 14, 27, '#e6bb78'), ...rep(5, (k) => cone(0, chest[1] - 8 - k * 8, 19, 15, 10, '#e2b26c', 10)).map((p) => ({ ...p, s: 'taca' as const })), ...rep(5, (k) => at(add(hip, 0, -16 - k * 6, 2 + k * 0.6 - 4), 4.5, 7, 13 - k, '#e6bb78')), ...pair((k) => at([k * 7, hip[1] - 7, 24], 6, 9, 18, '#e2b26c'))] });
dog('Pastor', 'pastor alemão', '#b07a42', { L: 28, T: 26, B: 78, G: 22, leg: 6.6, neck: [16, 24], head: [17, 19, 16], nose: [14, 8.4, 8], ear: 'pe', es: 1.15, earC: '#3a2c22', coat: '#2a2523', mask: '#2a2523', belly: '#c4935a', hip: 0.82, waist: 0.88, tail: [[-9, -6], [-15, -18], [-22, -30]], tw: [8, 6], tailC: '#2a2523', more: ({ chest }) => [at(add(chest, 0, 6, 12), 15, 14, 16, '#2a2523'), at(add(chest, 0, 13, 0), 14, 8, 20, '#c4935a')] });
dog('Husky', 'husky siberiano', '#6d757d', { L: 27, T: 25, B: 68, G: 23, leg: 7, neck: [14, 22], head: [19, 18, 17], nose: [11, 9, 8], ear: 'pe', es: 1, belly: SNOW, sock: SNOW, mask: SNOW, eye: '#8fd0f0', tail: [[-6, 8], [-5, 20], [5, 25], [13, 19]], tw: [9, 10], tip: SNOW, more: ({ head }) => [...pair((k) => [at(add(head, k * 5, 5.6, 5.6), 5, 5, 3.4, SNOW), at(add(head, k * 6, 3.4, -4.4), 9, 11, 9, SNOW)])] });
dog('Dalmata', 'dálmata', '#f6f5f1', { L: 31, T: 23, B: 72, G: 19, leg: 6, neck: [16, 22], head: [16, 18, 15], nose: [12, 9, 8], ear: 'cai', es: 0.9, earC: NOIR, waist: 0.84, tail: [[-10, 0], [-20, 4], [-32, 13]], tw: [4.6, 2], more: ({ hip, chest, head }) => [...spots(hip, chest, 19, 23, speck(5.6), NOIR), ...spots(hip, chest, 19, 23, speck(4).map(([g, t, s]) => [g + 48, (t + 0.45) % 1, s]), NOIR), ...pair((k) => [at([k * 7.6, chest[1] + 1, 20], 3.4, 3.6, 3.6, NOIR), at([k * 7.8, hip[1] - 1, 24], 4, 4, 4, NOIR)]), at(add(head, 4, 4, 5.4), 4, 4, 3, NOIR), at(add(head, -3.6, 1, 6.6), 4, 4, 2.6, NOIR)] });
dog('Rottweiler', 'rottweiler', '#232326', { L: 28, T: 30, B: 74, G: 29, leg: 9, neck: [15, 21], head: [23, 21, 20], nose: [10, 13, 11], ear: 'cai', es: 0.62, sock: '#9c5a2b', mask: '#9c5a2b', tail: [[-5, 5], [-8, 11]], tw: [6, 4.4], more: ({ chest, head }) => [...pair((k) => [at(add(chest, k * 7, 13.6, 0), 8, 6, 8, '#9c5a2b'), at(add(head, k * 5, 9, 5.6), 3, 2.6, 2, '#9c5a2b')])] });
dog('Border', 'border collie', '#26272b', { L: 25, T: 23, B: 68, G: 21, leg: 6, neck: [16, 19], head: [16, 18, 15], nose: [12, 8, 7.4], ear: 'pe', es: 0.75, sock: SNOW, mask: SNOW, belly: SNOW, tail: [[-9, -4], [-17, -10], [-27, -8]], tw: [6, 8], tip: SNOW, more: ({ chest, head }) => [at(add(head, 0, 5, 3), 3.6, 9, 11, SNOW), ...chain(add(chest, 0, 6, 8), add(chest, 0, 11, -6), 20, 15, SNOW, 1, 4), at(add(chest, 0, 1, 9), 22.4, 9, 20, SNOW)] });
dog('Beagle', 'beagle', '#b9763c', { L: 17, T: 18, B: 52, G: 17, leg: 5.4, neck: [12, 14], head: [14.5, 15, 13.5], nose: [8.6, 8, 7], ear: 'cai', es: 1.35, earC: '#a3622d', coat: '#2b2523', belly: SNOW, sock: SNOW, mask: SNOW, tail: [[-4, 6], [-6, 15], [-5, 23]], tw: [4, 3], tip: SNOW, more: ({ head }) => [at(add(head, 0, 4.6, 3), 3, 7, 8.4, SNOW)] });
dog('Bulldog', 'buldogue francês', '#8f8274', { L: 11, T: 18, B: 40, G: 21, leg: 6.4, neck: [9, 13], head: [20, 15, 16], nose: [3.6, 14, 9], ear: 'morcego', es: 0.9, mask: '#5d534a', belly: SNOW, hip: 0.78, tail: [[-1.4, 1]], tw: [4, 3], more: ({ head }) => [...pair((k) => at(add(head, k * 4.6, 6, -6), 7.6, 6, 6.6, '#6f645a')), at(add(head, 0, 7, -1.4), 6, 3.4, 2.2, '#5d534a')] }, 'bulldog');
dog('Pug', 'pug', '#dcc29a', { L: 12, T: 17, B: 38, G: 19, leg: 5.4, neck: [8, 12], head: [17, 14, 15], nose: [2.6, 10, 8], ear: 'dobra', es: 1, earC: NOIR, mask: '#2b2523', tail: [[-2, 5], [0, 9], [4, 9], [4, 5]], tw: [4.4, 3.4], more: ({ head }) => [...rep(2, (k) => tubeX(0, head[1] + 5.6 - k * 1.4, head[2] + 3.2 + k * 2, 7 - k, 1.1, '#a98d66')), ...pair((k) => at(add(head, k * 4.2, 5.6, 1), 5, 3.4, 4.6, '#4a3d34')), ...pair((k) => at(add(head, k * 4.3, 6.9, 1.5), 2.6, 2.2, 2.6, NOIR))] });
dog('Poodle', 'poodle', '#efe9df', { L: 21, T: 17, B: 42, G: 17, leg: 4, neck: [9, 18], head: [12, 13, 12], nose: [9, 5, 5], ear: 'nada', tail: [[-3, 7], [-4, 13]], tw: [2.4, 2], more: ({ hip, chest, head }) => [
  // Tosa clássica: pompons na cabeça, no peito, nas patas e na ponta do rabo.
  ...fleece(add(chest, 0, -1, 1), 18, 19, 19, 34, 7.4), ...fleece(hip, 14, 13, 14, 20, 6), ...fleece(add(head, 0, -1.4, 6), 11, 11, 9, 18, 6), ...pair((k) => [...fleece(add(head, k * 7, -1, -2), 3, 5, 9, 9, 4.6), ...fleece([k * 5, chest[1] + 1, 5.6], 4, 4, 5, 8, 4.4), ...fleece([k * 5, hip[1] - 1, 5.6], 4, 4, 5, 8, 4.4)]), ...fleece([0, hip[1] - 11, hip[2] + 17], 5, 5, 5, 9, 4.6)] });
dog('ShihTzu', 'shih-tzu', '#f2ede2', { L: 9, T: 15, B: 38, G: 18, leg: 5, neck: [8, 12], head: [16, 14, 14], nose: [3, 9, 7], ear: 'cai', es: 1.2, earC: '#a8713f', coat: '#a8713f', mask: SNOW, tail: [[-3, 7], [2, 13], [9, 11]], tw: [6, 7], more: ({ hip, chest, head }) => [
  ...rep(8, (k) => pair((s) => at([s * 7.4, mix(hip, chest, k / 7)[1], 7.6], 5.4, 7, 14.4, k % 3 === 1 ? '#a8713f' : 'c'))), ...pair((k) => [at(add(head, k * 4, 7, -6), 6, 4, 9, SNOW), at(add(head, k * 5, 3.4, 4), 6, 8, 5, '#a8713f')]), cyl(0, head[1], head[2] + 6, 3, 3, '#c33a4a'), ...rep(3, (k) => at(add(head, (k - 1) * 1.8, 0, 11), 3, 3, 6, CREAM))] });
dog('Yorkshire', 'yorkshire', '#c98a45', { L: 8, T: 11, B: 28, G: 12, leg: 3.4, neck: [6, 10], head: [10.5, 10, 9.4], nose: [4, 4.6, 4], ear: 'pe', es: 1, coat: '#4b525c', tail: [[-3, 4], [-4, 9]], tw: [3.4, 3], tailC: '#4b525c', more: ({ hip, chest, head }) => [...rep(9, (k) => pair((s) => at([s * 4.8, mix(hip, chest, k / 8)[1] - 1, 6], 3, 4.4, 11.6, k > 6 ? 'c' : '#4b525c'))), at(add(chest, 0, 5, -2), 9, 6, 13), ...pair((k) => at(add(head, k * 2.6, 5, -4), 3.6, 3, 7.4)), box(0, head[1] + 1, head[2] + 4.6, 4.4, 1.6, 2, '#c33a4a'), ...rep(3, (k) => at(add(head, (k - 1) * 1.4, 0, 7.4), 2, 2, 4.6))] }, 'yorkie');
dog('Dachshund', 'dachshund (salsicha)', '#8a4a24', { L: 7, T: 14, B: 62, G: 13.5, leg: 4.6, neck: [11, 12], head: [11, 14, 10.5], nose: [10, 6, 5.4], ear: 'cai', es: 1.3, earC: '#6e381a', waist: 0.94, tail: [[-9, 1], [-18, 3], [-27, 7]], tw: [4, 1.6], sock: '#a8622f' }, 'linguiça teckel');
dog('Lulu', 'lulu da pomerânia', '#dd9448', { L: 9, T: 14, B: 26, G: 15, leg: 3.2, neck: [6, 10], head: [11, 10.4, 10], nose: [4.4, 4.4, 3.8], ear: 'pe', es: 0.72, mask: '#efc083', tail: [[-1, 7], [4, 12], [9, 12]], tw: [8, 9], tailC: '#efc083', more: ({ hip, chest, head }) => [...fleece(add(chest, 0, 0, 1), 15, 15, 17, 34, 6.4), ...fleece(hip, 13, 11, 14, 20, 6), ...fleece(add(chest, 0, 5, 2), 12, 6, 13, 14, 5.4, '#efc083'), ...fleece(add(head, 0, -2.6, -1), 13, 6, 12, 14, 4.4)] }, 'spitz alemão');
dog('Caramelo', 'vira-lata caramelo', '#c98540', { L: 26, T: 21, B: 62, G: 18, leg: 5.4, neck: [14, 20], head: [16, 16, 14.6], nose: [11, 8, 7.4], ear: 'dobra', es: 1.1, earC: '#a9682c', mask: '#3f2d22', waist: 0.86, tail: [[-6, 6], [-9, 17], [-3, 25]], tw: [4.4, 3], belly: '#ddab6c' }, 'srd');

/* ---------- Gatos ---------- */
/** Pelo comprido: gola, barriga e calças. */
const mane = (c: string, s = 1) => ({ hip, chest, head }: { hip: P3; chest: P3; head: P3 }): Part[] => [...fleece(add(chest, 0, 2, 2), 10 * s, 9 * s, 13 * s, 18, 5.4 * s, c), ...fleece(add(head, 0, -2.4, -2.4), 10 * s, 5, 8 * s, 10, 4.4 * s, c), ...pair((k) => at(add(hip, k * 4, -2, -4), 6 * s, 9 * s, 12 * s))];
const whisk = ({ head }: { head: P3 }): Part[] => pair((k) => [0, 1].map((n) => tubeX(k * 5, head[1] + 4.8, head[2] - 2.2 + n, 4.6, 0.22, '#ffffff')));
const POINT = '#4a372e';
cat('Siames', 'siamês', '#eadcc4', { L: 16, T: 9.4, B: 35, G: 8.6, leg: 2.7, neck: [6, 10], head: [8.6, 9.4, 8.2], nose: [3.2, 4.2, 3.4], es: 1.35, earC: POINT, mask: POINT, sock: POINT, tailC: POINT, noseC: NOIR, eye: '#5aa6e0', waist: 0.86, tail: [[-6, 2], [-12, 8], [-14, 19]], tw: [2.2, 1.4], more: (b) => [at(add(b.head, 0, 2.6, -0.4), 6, 6.4, 6.4, POINT), ...pair((k) => [at(add(b.head, k * 2.15, 4.9, 0.9), 1.5, 1.2, 1.6, '#5aa6e0'), at(add(b.head, k * 2.15, 5.4, 0.9), 0.6, 0.6, 1.2, NOIR)]), ...whisk(b)] });
cat('Persa', 'persa', '#f0ece4', { L: 8, T: 13, B: 30, G: 15, leg: 4.4, neck: [6, 8], head: [13, 10, 11.4], nose: [0.9, 5, 3], es: 0.62, eye: '#e08a2c', tail: [[-5, -1], [-11, 0], [-16, 4]], tw: [6, 7], more: (b) => [...mane('c', 1.25)(b), ...pair((k) => at(add(b.head, k * 4, 2.4, -2.6), 6, 6, 5.4)), ...whisk(b)] });
cat('MaineCoon', 'maine coon', '#8a6a4c', { L: 18, T: 15, B: 50, G: 15, leg: 5, neck: [9, 13], head: [12.4, 12.4, 11.4], nose: [4, 6.6, 5.4], es: 1.3, sock: '#a98a68', mask: CREAM, eye: '#c9b23c', tail: [[-8, 3], [-18, 5], [-30, 12]], tw: [8, 9], tailC: '#6b5038', more: (b) => [...stripes(b.hip, mix(b.hip, b.chest, 0.85), 6, 15, 16, '#4d392a', 2), ...mane('#c9ad88', 1.35)(b), ...pair((k) => cone(k * 4.2, b.head[1] - 0.6, b.head[2] + 11.6, 1, 3, '#4d392a')), ...whisk(b)] });
cat('Sphynx', 'sphynx', '#dfae9c', { L: 15, T: 10, B: 33, G: 9.4, leg: 2.6, neck: [6, 10], head: [8.8, 9, 8], nose: [2.4, 4.4, 3.4], es: 1.75, earC: '#d29a88', eye: '#8fc7c9', waist: 1.02, tail: [[-6, 1], [-12, 5], [-15, 15]], tw: [1.9, 0.9], pose: 'pe', more: ({ chest, head }) => [...rep(3, (k) => at(add(mix(chest, head, 0.3 + k * 0.2), 0, 0, 0), 7.4 - k * 0.4, 7.4 - k * 0.4, 0.8, '#c48e7e')), ...rep(3, (k) => tubeX(0, head[1] + 2.6 - k * 0.7, head[2] + 3 + k * 0.5, 4 - k * 0.5, 0.5, '#c48e7e'))] }, 'sem pelo');
cat('Bengal', 'bengal', '#d99a4e', { L: 16, T: 11.4, B: 40, G: 10.6, leg: 3.5, neck: [7, 9], head: [9.4, 9.6, 8.6], nose: [3, 4.8, 3.8], es: 0.95, belly: CREAM, mask: CREAM, eye: '#7fae4f', tail: [[-7, 2], [-14, 5], [-20, 14]], tw: [3, 2.4], tip: NOIR, more: (b) => [...spots(b.hip, b.chest, 10.6, 11.6, speck(3.2), '#4a2c18'), ...spots(b.hip, b.chest, 10.6, 11.6, speck(2.6).map(([g, t, s]) => [g + 42, (t + 0.5) % 1, s]), '#4a2c18'), ...pair((k) => rep(3, (n) => cyl(k * 3.1, b.chest[1] + 0.6, 5 + n * 3, 3.8, 0.9, '#4a2c18'))), ...rep(3, (k) => box((k - 1) * 1.8, b.head[1] + 1.4, b.head[2] + 3.6, 0.7, 4, 0.9, '#4a2c18')), ...whisk(b)] }, 'leopardo');
cat('Ragdoll', 'ragdoll', '#efe7da', { L: 12, T: 13, B: 42, G: 14, leg: 4.4, neck: [10, 9], head: [12, 11, 10.4], nose: [2.6, 5.4, 4], es: 0.85, earC: '#7d6a5c', tailC: '#7d6a5c', eye: '#5aa6e0', pose: 'deita', tail: [[-4, -3], [-12, -4], [-21, -3]], tw: [6, 7], more: (b) => [...mane(SNOW, 1.15)(b), ...pair((k) => at(add(b.head, k * 3.4, 2.4, 1.8), 4.8, 6, 6, '#7d6a5c')), ...pair((k) => [at(add(b.head, k * 3, 5, 1), 1.9, 1.4, 2, '#5aa6e0'), at(add(b.head, k * 3, 5.6, 1), 0.7, 0.7, 1.4, NOIR)]), ...whisk(b)] });
cat('British', 'british shorthair', '#7f8a96', { L: 11, T: 14, B: 33, G: 15, leg: 4.8, neck: [6, 8.6], head: [14, 12, 12], nose: [2, 6.4, 4.4], es: 0.6, noseC: '#59626c', eye: '#e08a2c', pose: 'senta', tail: [[-5, -4], [-9, -6], [-13, -6]], tw: [4.4, 4], more: (b) => [...pair((k) => at(add(b.head, k * 4, 2, -2.4), 7, 8, 7)), ...whisk(b)] });
cat('Fold', 'scottish fold', '#b5aca0', { L: 12, T: 13, B: 32, G: 13.4, leg: 4.2, neck: [6, 9], head: [13, 11.4, 12], nose: [1.8, 5.6, 4], ear: 'dobra', es: 0.72, eye: '#e0a02c', pose: 'senta', mask: SNOW, belly: SNOW, sock: SNOW, tail: [[-5, -4], [-10, -6], [-14, -4]], tw: [4, 3.6], more: (b) => [...stripes(b.hip, b.chest, 4, 12.6, 14, '#7f766b', 1.4), ...whisk(b)] }, 'orelha dobrada');
cat('AzulRusso', 'azul russo', '#6f7f92', { L: 17, T: 9.8, B: 36, G: 9, leg: 2.9, neck: [6, 11], head: [9, 9.4, 8.6], nose: [2.6, 4.6, 3.6], es: 1.1, noseC: '#4c5866', eye: '#5fc06a', waist: 0.86, tail: [[-7, 2], [-13, 7], [-15, 18]], tw: [2.6, 1.7], more: whisk });
cat('Abissinio', 'abissínio', '#b8693a', { L: 17, T: 9.8, B: 35, G: 8.8, leg: 2.8, neck: [6, 11], head: [8.6, 9.2, 8.2], nose: [2.8, 4.2, 3.4], es: 1.5, coat: '#8a4a28', belly: '#dda06c', mask: '#ecd0ac', eye: '#c9a23c', waist: 0.85, tail: [[-7, 2], [-13, 7], [-14, 18]], tw: [2.6, 1.6], tip: '#3a2218', more: whisk });
cat('Angora', 'angorá', '#f8f7f3', { L: 14, T: 11, B: 37, G: 11, leg: 3.3, neck: [7, 10], head: [9.4, 9.6, 8.8], nose: [2.4, 4.6, 3.6], es: 1.15, eye: '#5aa6e0', tail: [[-6, 4], [-13, 10], [-15, 20]], tw: [5, 8.4], more: (b) => [...mane('c')(b), ...whisk(b)] });
cat('Munchkin', 'munchkin', '#e0a05a', { L: 5, T: 11, B: 36, G: 11.4, leg: 3.6, neck: [6, 9], head: [10.6, 9.8, 9.6], nose: [2.2, 5, 3.8], es: 0.9, belly: SNOW, sock: SNOW, mask: SNOW, eye: '#c9a23c', tail: [[-4, 7], [-6, 16], [-9, 23]], tw: [3.2, 2.6], more: (b) => [...stripes(b.hip, mix(b.hip, b.chest, 0.9), 6, 11.6, 11.8, '#b56f2c', 1.3), ...whisk(b)] }, 'perna curta');
cat('Bobtail', 'bobtail japonês', '#f7f4ee', { L: 16, T: 10.6, B: 35, G: 10, leg: 3.1, neck: [6, 10], head: [9.6, 9.6, 8.8], nose: [2.6, 4.8, 3.8], es: 1.1, earC: '#d0803a', eye: '#c9a23c', tail: undefined, more: (b) => [...fleece(add(b.hip, 0, -6.2, 3.2), 4, 4, 4, 10, 3.4, NOIR), ...spots(b.hip, b.chest, 10, 11, [[60, 0.1, 9], [120, 0.55, 8], [30, 0.85, 6]], '#d0803a'), ...spots(b.hip, b.chest, 10, 11, [[130, 0.2, 7], [50, 0.62, 7]], NOIR), at(add(b.head, 2.4, 0.4, 2.8), 5, 6, 4, '#d0803a'), at(add(b.head, -2.4, 0.2, 2.8), 5, 6, 4, NOIR), ...whisk(b)] }, 'rabo curto');
cat('Noruegues', 'norueguês da floresta', '#595e66', { L: 16, T: 14, B: 43, G: 14, leg: 4.6, neck: [8, 12], head: [11.4, 11.4, 10.2], nose: [3.2, 5.6, 4.4], es: 1.15, sock: SNOW, mask: SNOW, eye: '#7fae4f', pose: 'senta', tail: [[-6, -4], [-14, -5], [-23, 0]], tw: [8, 9], more: (b) => [...mane(SNOW, 1.25)(b), ...stripes(b.hip, mix(b.hip, b.chest, 0.6), 3, 13.6, 15, '#3a3e45', 1.8), ...whisk(b)] });
cat('Bombaim', 'bombaim', '#1f2023', { L: 14, T: 11.4, B: 36, G: 11, leg: 3.6, neck: [6, 10], head: [10.6, 10, 9.6], nose: [2, 5, 3.8], es: 0.9, noseC: '#3a3b40', eye: '#e8a52c', pose: 'senta', tail: [[-5, -4], [-12, -5], [-19, 0]], tw: [3, 2.4], more: whisk }, 'preto pantera');
cat('Tricolor', 'vira-lata tricolor', '#f5f2ea', { L: 14, T: 11, B: 35, G: 11, leg: 3.5, neck: [7, 9], head: [10, 9.6, 9], nose: [2.4, 4.8, 3.6], earC: NOIR, eye: '#7fae4f', tailC: '#d0803a', tail: [[-6, 3], [-10, 11], [-8, 21]], tw: [3, 2.4], more: (b) => [...spots(b.hip, b.chest, 11, 11.4, [[70, 0.05, 9], [150, 0.5, 8], [20, 0.62, 7]], '#d0803a'), ...spots(b.hip, b.chest, 11, 11.4, [[120, 0.28, 8], [45, 0.36, 7], [100, 0.8, 7]], NOIR), at(add(b.head, 2.6, 0.6, 2.6), 5, 6.6, 4.4, '#d0803a'), ...whisk(b)] }, 'srd');

/* ---------- Coelhos ---------- */
interface Round { G: number; B: number; T: number; head: number; ear: number; lop?: boolean; earC?: string; belly?: string; face?: string; eye?: string; more?: (head: P3, mid: P3) => Part[] }
const rabbit = (type: string, name: string, color: string, o: Round) => {
  const { G, B, T, head: s, ear } = o, mid: P3 = [0, -B * 0.1, T * 0.5], head: P3 = [0, B * 0.36, T * 0.78], ec = o.earC ?? 'c';
  pet(`coelho${type}`, `Coelho ${name}`, color, 'coelha roedor', [at(mid, G, B * 0.8, T), at([0, B * 0.2, T * 0.44], G * 0.76, B * 0.42, T * 0.84, o.belly ?? 'c'), ...pair((k) => [at([k * G * 0.36, -B * 0.18, T * 0.36], G * 0.4, B * 0.46, T * 0.66), at([k * G * 0.38, B * 0.05, T * 0.08], G * 0.2, B * 0.34, T * 0.16, o.belly ?? 'c'), at([k * G * 0.2, B * 0.36, T * 0.08], G * 0.18, B * 0.18, T * 0.16, o.belly ?? 'c')]), at([0, -B * 0.5, T * 0.34], G * 0.36, G * 0.36, G * 0.36, SNOW), at(head, s, s * 1.2, s), at(add(head, 0, s * 0.42, -s * 0.16), s * 0.56, s * 0.5, s * 0.5, o.face ?? 'c'), at(add(head, 0, s * 0.68, -s * 0.06), s * 0.14, s * 0.1, s * 0.1, PINK), ...pair((k) => [like('olho', at(add(head, k * s * 0.38, s * 0.22, s * 0.12), s * 0.18, s * 0.2, s * 0.2, o.eye ?? NOIR)),
    ...(o.lop ? [at(add(head, k * s * 0.56, -s * 0.02, s * 0.2 - ear * 0.42), s * 0.22, s * 0.46, ear, ec)] : [like('orelha', tilted(at(add(head, k * s * 0.22, -s * 0.24, s * 0.4 + ear * 0.42), s * 0.28, s * 0.18, ear, ec), -14)), like('nada', tilted(at(add(head, k * s * 0.22, -s * 0.17, s * 0.42 + ear * 0.42), s * 0.17, s * 0.13, ear * 0.8, PINK), -14))])]), ...(o.more?.(head, mid) ?? [])]);
};
rabbit('Angora', 'angorá', '#f7f4ee', { G: 24, B: 34, T: 22, head: 12, ear: 9, eye: '#c0506a', more: (h, m) => [...fleece(m, 22, 26, 19, 46, 7.4), ...fleece(add(h, 0, -3, 1), 11, 7, 10, 14, 5), ...pair((k) => at(add(h, k * 2.8, -3.4, 13), 4, 4, 4))] });
rabbit('Lop', 'orelha caída', '#c49a6c', { G: 18, B: 34, T: 17, head: 11.4, ear: 15, lop: true, earC: '#a87d50', belly: CREAM, face: CREAM });
rabbit('Leao', 'cabeça de leão', '#a9835c', { G: 16, B: 28, T: 16, head: 10, ear: 8.6, belly: '#c9a47c', more: (h) => [...fleece(add(h, 0, -2.4, -0.6), 14, 6, 13, 30, 5, '#d8b88e'), ...rep(3, (k) => at(add(h, (k - 1) * 2, 1, 5), 3, 4, 3, '#d8b88e'))] });
rabbit('Holandes', 'holandês', '#2c2c30', { G: 15, B: 28, T: 15, head: 9.6, ear: 9, belly: SNOW, face: SNOW, more: (h) => [at([0, 5.4, 7.6], 14, 9, 14, SNOW), at(add(h, 0, 2.8, 2.4), 2.6, 7, 6, SNOW)] });
rabbit('Gigante', 'gigante de Flandres', '#8d8a86', { G: 27, B: 62, T: 28, head: 16, ear: 19, belly: '#a9a6a0' });

/* ---------- Hamsters e porquinhos-da-índia ---------- */
const rodent = (type: string, name: string, color: string, tags: string, G: number, B: number, T: number, o: { belly?: string; ear: number; earC?: string; tail?: number; stripe?: string; face?: string; more?: (head: P3, mid: P3) => Part[] }) => {
  const mid: P3 = [0, -B * 0.1, T * 0.52], head: P3 = [0, B * 0.27, T * 0.52], s = G * 0.84;
  pet(type, name, color, `roedor ${tags}`, [at(mid, G, B * 0.8, T), at([0, B * 0.02, T * 0.4], G * 0.9, B * 0.84, T * 0.74, o.belly ?? 'c'), at(head, s, B * 0.44, T * 0.84, 'c'), at(add(head, 0, B * 0.14, -T * 0.12), s * 0.7, B * 0.22, T * 0.46, o.face ?? o.belly ?? 'c'), at(add(head, 0, B * 0.235, -T * 0.02), s * 0.16, s * 0.13, s * 0.12, PINK),
    ...pair((k) => [like('olho', at(add(head, k * s * 0.33, B * 0.13, T * 0.14), s * 0.15, s * 0.15, s * 0.16, NOIR)), like('orelha', at(add(head, k * s * 0.36, -B * 0.06, T * 0.36), s * o.ear, s * 0.12, s * o.ear, o.earC ?? 'c')), like('nada', at(add(head, k * s * 0.36, -B * 0.045, T * 0.36), s * o.ear * 0.62, s * 0.1, s * o.ear * 0.62, PINK)), at([k * G * 0.24, B * 0.24, T * 0.05], G * 0.18, B * 0.12, T * 0.1, PINK), at([k * G * 0.3, -B * 0.26, T * 0.05], G * 0.2, B * 0.18, T * 0.1, PINK)]),
    ...(o.stripe ? rep(15, (k) => { const y = -B * 0.46 + k * B * 0.052; return at([0, y, T * 0.52 + (T / 2) * Math.sqrt(Math.max(0, 1 - ((y + B * 0.1) / (B * 0.4)) ** 2))], G * 0.16, B * 0.09, T * 0.07, o.stripe); }).map((p) => like('mancha', p)) : []), ...(o.tail ? chain([0, -B * 0.46, T * 0.24], [0, -B * 0.46 - o.tail, T * 0.12], G * 0.12, G * 0.07, PINK) : []), ...(o.more?.(head, mid) ?? [])]);
};
const HAM = 'hamster gaiola pequeno', PIG = 'porquinho da índia cobaia';
rodent('hamsterSirio', 'Hamster sírio', '#d8924a', HAM, 8, 15, 8, { belly: SNOW, ear: 0.3, more: (_h, m) => [at(add(m, 0, 2.4, 0.3), 8.1, 3, 8, SNOW)] });
rodent('hamsterRusso', 'Hamster anão russo', '#8f9298', HAM, 6.6, 9.4, 6.4, { belly: SNOW, ear: 0.26, stripe: '#3c3e44' });
rodent('hamsterChines', 'Hamster chinês', '#8a6a4a', HAM, 4.6, 12, 4.8, { belly: CREAM, ear: 0.36, stripe: '#3a2a20', tail: 3 });
rodent('hamsterRoborovski', 'Hamster roborovski', '#d9b07a', HAM, 4.6, 6, 4.4, { belly: SNOW, ear: 0.36, face: SNOW, more: (h) => pair((k) => at(add(h, k * 1.2, 0.95, 1.35), 0.9, 0.7, 0.5, SNOW)) });
rodent('hamsterAngora', 'Hamster angorá', '#efe6d6', HAM, 8, 15, 8, { ear: 0.28, more: (_h, m) => [...fleece(add(m, 0, -1.4, -0.6), 8, 10, 6.4, 30, 2.8), ...rep(6, (k) => tilted(cone((k - 2.5) * 1.3, -8, 0.4, 1.8, 5, 'c'), 20))] });
rodent('porquinhoIngles', 'Porquinho-da-índia inglês', '#a5683a', PIG, 13, 26, 12, { ear: 0.26, face: SNOW, more: (_h, m) => [at(add(m, 0, 4.4, 0), 13.2, 6, 12.2, SNOW), at(add(m, 0, -6.4, 0), 12, 8, 11.6, NOIR)] });
rodent('porquinhoAbissinio', 'Porquinho-da-índia abissínio', '#7a4a2c', PIG, 13, 25, 12, { ear: 0.26, more: (h, m) => [...fleece(add(m, 0, 0, 0.6), 12, 18, 11, 40, 3, '#7a4a2c').map((p, k) => (k % 3 ? { ...p, c: 'c' } : { ...p, c: '#d9a868' })), ...rep(6, (k) => cone(((k % 3) - 1) * 3.4, m[1] - 4 + Math.floor(k / 3) * 7, 11, 2.6, 4, k % 2 ? 'c' : '#d9a868')), ...rep(3, (k) => cone((k - 1) * 2, h[1] + 1, h[2] + 4, 2, 3.4, '#d9a868'))] });
rodent('porquinhoPeruano', 'Porquinho-da-índia peruano', '#e6cfa6', PIG, 14, 27, 12, { ear: 0.24, more: (h, m) => [...rep(9, (k) => pair((s) => tilted(at([s * 6.6, m[1] - 9 + k * 2.6, 5], 4.6, 4.4, 10.6, k % 3 ? 'c' : '#a5683a'), 0))), ...chain(add(m, 0, -9, 5.4), add(m, 0, 9, 5.4), 5, 5, '#f4e6cc', 1, 7), ...pair((k) => at(add(h, k * 2.6, 3, 3.6), 4, 6, 5, '#f4e6cc')), at([0, m[1] - 12, 5], 11, 6, 10.4, '#a5683a')] });
rodent('porquinhoSkinny', 'Porquinho-da-índia skinny', '#e0ab98', PIG, 12, 25, 11, { ear: 0.32, earC: '#d2958a', more: (h, m) => [...rep(4, (k) => at(add(m, 0, 5 - k * 1.6, 0.2), 12.1 - k * 0.1, 0.6, 11.2, '#cf9685')), ...fleece(add(h, 0, 5, 0.6), 4, 2, 2, 9, 0.9, '#a87866')] });
rodent('porquinhoCoroado', 'Porquinho-da-índia coroado', '#26262a', PIG, 13, 26, 12, { ear: 0.26, more: (h) => [...fleece(add(h, 0, -0.4, 5), 5, 5, 2, 12, 2.6, SNOW), at(add(h, 0, 4.4, -1), 4, 4, 5, SNOW)] });

/* ---------- Aves ---------- */
interface Bird { w: number; h: number; belly?: string; head?: string; wing: string; tail: number; tailC?: string; beak?: string; hook?: boolean; crest?: string; cheek?: string; more?: (head: P3, body: P3, s: number) => Part[]; stand: number }
const bird = (type: string, name: string, color: string, tags: string, o: Bird, more: Partial<CatalogItem> = {}) => {
  const { w, h, stand } = o, body: P3 = [0, 0, stand + h * 0.42], head: P3 = [0, h * 0.16, stand + h * 0.84], s = w * 0.78, bk = o.beak ?? BEAK;
  pet(type, name, color, `ave pássaro ${tags}`, [
    ...[cyl(0, 0, 0, w * 1.7, 1.2, '#8a6244'), cyl(0, 0, 1, Math.max(1, w * 0.16), stand - 1, '#8a6244'), tubeX(0, 0, stand - w * 0.2, w * 2.4, w * 0.2, '#a9794f')].map((p) => like('fora', p)),
    tilted(at(body, w, w, h * 0.72), 12), tilted(at(add(body, 0, w * 0.14, -h * 0.02), w * 0.84, w * 0.86, h * 0.6, o.belly ?? 'c'), 12), ...chain(add(body, 0, w * 0.08, h * 0.22), head, w * 0.74, s * 0.86, o.head ?? 'c', 1, 4), at(head, s, s * 1.05, s, o.head ?? 'c'),
    ...(o.hook ? [like('bico', at(add(head, 0, s * 0.52, -s * 0.06), s * 0.3, s * 0.4, s * 0.42, bk)), like('nada', cone(0, head[1] + s * 0.64, head[2] - s * 0.44, s * 0.2, s * 0.3, bk))] : [tubeY(0, head[1] + s * 0.62, head[2] - s * 0.1, s * 0.4, s * 0.16, bk)]),
    ...pair((k) => [like('olho', at(add(head, k * s * 0.4, s * 0.24, s * 0.1), s * 0.16, s * 0.16, s * 0.17, NOIR)), like('asa', tilted(at(add(body, k * w * 0.44, -w * 0.12, -h * 0.03), w * 0.26, w * 0.72, h * 0.62, o.wing), 16)), cyl(k * w * 0.2, w * 0.06, stand - w * 0.1, w * 0.1, h * 0.14, bk), box(k * w * 0.2, w * 0.14, stand - w * 0.06, w * 0.16, w * 0.4, w * 0.1, bk), ...(o.cheek ? [at(add(head, k * s * 0.42, s * 0.14, -s * 0.16), s * 0.2, s * 0.32, s * 0.32, o.cheek)] : [])]),
    ...rep(3, (k) => like('pena', tilted(box((k - 1) * w * 0.16, -w * 0.42 - o.tail * 0.2, stand + h * 0.2 - o.tail * 0.86, w * 0.24, w * 0.1, o.tail, k === 1 ? o.tailC ?? o.wing : o.wing), 16))),
    ...(o.crest ? rep(4, (k) => like('pena', tilted(cone(0, head[1] - s * 0.02 - k * s * 0.16, head[2] + s * 0.3, s * 0.2, s * (0.9 - k * 0.12), o.crest!), -14 - k * 12))) : []), ...(o.more?.(head, body, s) ?? [])], more);
};
bird('aveCalopsita', 'Calopsita', '#a9adb0', 'cacatua', { w: 8, h: 20, wing: '#8d9296', head: '#f0d95c', tail: 15, crest: '#f0d95c', cheek: '#e0703a', beak: '#8f8a84', hook: true, stand: 18, more: (_h, b) => pair((k) => at(add(b, k * 4.4, 0.6, 1), 1, 4, 9, SNOW)) });
bird('avePeriquito', 'Periquito australiano', '#7cc34f', 'periquitinho', { w: 5.4, h: 13, wing: '#c9cf5a', head: '#f2df5a', tail: 9, tailC: '#2f6ea8', beak: '#c9b25a', hook: true, stand: 14, cheek: '#5a6fc0', more: (h, b) => [...rep(4, (k) => at(add(h, 0, -1.4 - k * 0.3, 1 - k * 1.1), 4.3, 0.5, 3.4, NOIR)), ...pair((k) => rep(3, (n) => at(add(b, k * 2.95, -0.8, 2 - n * 1.8), 0.6, 2.6, 0.6, NOIR)))] });
bird('avePapagaio', 'Papagaio-verdadeiro', '#4f9f47', 'louro', { w: 12, h: 30, wing: '#3f8a3c', head: '#f0cf4a', tail: 11, tailC: '#c33a32', beak: '#4a4a4c', hook: true, stand: 26, more: (h, b, s) => [at(add(h, 0, s * 0.3, s * 0.3), s * 0.62, s * 0.5, s * 0.5, '#5ab0d8'), at(add(h, 0, -s * 0.2, -s * 0.1), s * 1.02, s * 0.8, s * 1, '#4f9f47'), ...pair((k) => at(add(b, k * 6, -0.4, 6), 2, 6, 5, '#c33a32'))] });
bird('aveCanario', 'Canário', '#f4d03c', 'canto passarinho', { w: 4.4, h: 9, wing: '#e6b92c', tail: 5, beak: '#e8a48a', stand: 11 });
bird('aveArara', 'Arara-azul', '#2456b8', 'macaw', { w: 17, h: 46, wing: '#1b429a', tail: 48, tailC: '#2f6ad0', beak: '#26272a', hook: true, stand: 62, more: (h, _b, s) => pair((k) => [at(add(h, k * s * 0.36, s * 0.28, s * 0.12), s * 0.26, s * 0.24, s * 0.3, '#f4cc3a'), at(add(h, k * s * 0.42, s * 0.33, s * 0.12), s * 0.14, s * 0.13, s * 0.16, NOIR), at(add(h, k * s * 0.24, s * 0.4, -s * 0.36), s * 0.24, s * 0.2, s * 0.3, '#f4cc3a')]) });

/* ---------- Peixes, cada um no seu aquário aberto na frente ---------- */
const tank = (w: number, d: number, h: number): Part[] => [box(0, 0, 0, w, d, 2, '#33383d'), box(0, 0, 2, w - 1, d - 1, 2, SAND), box(0, -d / 2 + 0.4, 2, w, 0.8, h - 3, '#7fc4dc'), ...pair((k) => [box(k * (w / 2 - 0.4), -d / 2 + 0.5, 2, 0.8, 1, h - 3, '#33383d'), box(k * (w / 2 - 0.4), d / 2 - 0.5, 2, 0.8, 1, h - 3, '#33383d'), box(k * (w / 2 - 0.5), 0, h - 1.4, 1, d, 1.4, '#33383d'), box(0, k * (d / 2 - 0.5), h - 1.4, w, 1, 1.4, '#33383d')]), ...rep(5, (k) => at([-w * 0.42 + k * 2.2, -d * 0.3 + (k % 2) * 2, 4 + h * (0.14 + (k % 3) * 0.06)], 1.6, 1.4, h * (0.3 + (k % 3) * 0.12), k % 2 ? LEAF : '#6fae55')), at([w * 0.32, -d * 0.2, 4.6], w * 0.2, d * 0.34, 4, '#8d8a84'), at([w * 0.22, d * 0.02, 4], w * 0.12, d * 0.2, 2.6, '#a19d95')];
/** Peixe de lado, com a cabeça em +x: corpo, rabo, nadadeiras e olho. */
const fish = ([x, y, z]: P3, l: number, h: number, c: string, fin: string, tail: [number, number], extra: (x: number, y: number, z: number) => Part[] = () => []): Part[] => [at([x, y, z], l, h * 0.5, h, c), ...rep(4, (k) => like('leque', box(x - l * 0.44 - (k * tail[0]) / 4, y, z - (tail[1] * (0.4 + k * 0.2)) / 2, tail[0] / 4 + 0.2, 0.6, tail[1] * (0.4 + k * 0.2), fin))), at([x - l * 0.04, y, z + h * 0.5], l * 0.5, 0.6, h * 0.44, fin), at([x - l * 0.1, y, z - h * 0.48], l * 0.32, 0.6, h * 0.36, fin), ...pair((k) => [like('olho', at([x + l * 0.33, y + k * h * 0.17, z + h * 0.08], h * 0.17, h * 0.12, h * 0.17, '#e8d9a0')), like('nada', at([x + l * 0.345, y + k * h * 0.2, z + h * 0.08], h * 0.1, h * 0.1, h * 0.1, NOIR)), at([x + l * 0.06, y + k * h * 0.25, z - h * 0.08], l * 0.2, 0.5, h * 0.24, fin)]), ...extra(x, y, z)];
const bowlFish = (type: string, name: string, color: string, tags: string, w: number, d: number, h: number, parts: Part[]) => pet(type, name, color, `aquário ${tags}`, [...tank(w, d, h), ...parts], { elev: 75 });
bowlFish('peixeBetta', 'Peixe betta', '#2b4fc0', 'briga', 24, 16, 24, fish([2, 2, 14], 7, 3.4, 'c', '#7a3fc0', [7, 9], (x, y, z) => [...rep(5, (k) => box(x - 2.6 + k * 0.9, y, z + 1, 0.7, 0.5, 4.6 - Math.abs(k - 2) * 0.5, '#7a3fc0')), ...rep(6, (k) => box(x - 3 + k * 0.8, y, z - 5.4 + k * 0.4, 0.7, 0.5, 4.6 - k * 0.3, '#c03f78'))]));
bowlFish('peixePalhaco', 'Peixe-palhaço', '#ee7a24', 'nemo marinho anêmona', 34, 22, 30, [...fish([3, 3, 17], 11, 5.6, 'c', '#ee7a24', [3.4, 5], (x, y, z) => [[2.4, 5.4], [-1.2, 5.8], [-4.3, 3.6]].map(([a, t]) => at([x + a, y, z], 1.5, t * 0.54, t, SNOW))), ...rep(11, (k) => cyl(-7 + (k % 4) * 1.6, 1 + Math.floor(k / 4) * 1.8, 4, 1, 5 + (k % 3), '#c98bd0'))]);
bowlFish('peixeDourado', 'Peixe-dourado', '#f08a24', 'kinguio japonês', 40, 24, 32, [...fish([3, 3, 17], 11, 8.6, 'c', '#f7b25a', [8, 11], (x, y, z) => [at([x, y, z - 2.6], 8.6, 4.2, 4, '#f9cf8c'), at([x + 3.4, y, z + 3], 4, 3.4, 3, '#e0622a')]), ...fish([-6, -2, 24], 6.4, 4.6, '#f4efe6', '#f7d9b0', [4, 5.6], (x, y, z) => [at([x + 1.4, y, z + 1.6], 3, 2.2, 1.8, '#e0522a')])]);
bowlFish('peixeDisco', 'Peixe acará-disco', '#38a5c0', 'tropical', 50, 26, 42, [...fish([6, 3, 24], 15, 15, 'c', '#e0843c', [3.6, 7], (x, y, z) => [...rep(6, (k) => at([x - 5 + k * 2, y, z], 0.7, 7.7, 14.2 - Math.abs(k - 2.6) * 1.6, '#d0502c'))]), ...fish([-10, -2, 15], 11, 11, '#e0843c', '#38a5c0', [2.8, 5], (x, y, z) => rep(5, (k) => at([x - 3.4 + k * 1.6, y, z], 0.6, 5.7, 10.2 - Math.abs(k - 2) * 1.2, '#f3e2c0')))]);
bowlFish('peixeNeon', 'Peixes neon em cardume', '#2f8fd8', 'tetra', 45, 24, 30, rep(9, (k) => { const p: P3 = [-13 + (k % 3) * 10 + Math.floor(k / 3) * 3, 5 - Math.floor(k / 3) * 4, 11 + ((k * 5) % 9) * 1.5]; return fish(p, 4.6, 1.7, 'c', '#cfe3ee', [1.2, 1.6], (x, y, z) => [at([x - 0.9, y, z - 0.42], 2.8, 0.9, 0.9, '#d8323c')]); }));

/* ---------- Tartarugas ---------- */
const ring = (r: number, n: number, a: number): [number, number][] => Array.from({ length: n }, (_, k) => [Math.cos(a + (k / n) * 2 * Math.PI) * r, Math.sin(a + (k / n) * 2 * Math.PI) * r]);
const turtle = (type: string, name: string, color: string, tags: string, w: number, l: number, h: number, o: { skin: string; rim: string; plate: string; mark?: string; flat?: boolean; cheek?: string; smooth?: boolean; spur?: boolean; nose?: boolean }) => {
  const s = w * 0.3, head: P3 = [0, l * 0.6, h * (o.flat ? 0.42 : 0.5)];
  const top = (px: number, py: number) => h * 0.55 + h * 0.43 * Math.sqrt(Math.max(0.05, 1 - (px * px) / (w * w * 0.25) - (py * py) / (l * l * 0.25)));
  pet(`tartaruga${type}`, name, color, `réptil tartaruga cágado ${tags}`, [
    at([0, 0, h * 0.44], w, l, h * 0.3, o.rim), at([0, 0, h * 0.55], w * 0.97, l * 0.97, h * 0.86), ...(o.smooth ? [] : [...[[0, 0], ...ring(0.24, 6, 0), ...ring(0.38, 9, 0.35)].map(([px, py]) => at([px * w, py * l, top(px * w, py * l) - h * 0.05], w * 0.2, l * 0.17, h * 0.14, o.plate)).map((p) => like('placa', p))]),
    ...(o.mark ? rep(9, (k) => { const a = (k / 9) * 6.283 + 0.7; return like('mancha', at([Math.cos(a) * w * 0.36, Math.sin(a) * l * 0.36, top(w * 0.36, 0) - h * 0.02], w * 0.1, l * 0.08, h * 0.12, o.mark)); }) : []),
    ...chain([0, l * 0.4, h * 0.3], head, s * 0.62, s * 0.72, o.skin, 1, 5), at(head, s * 0.86, s * 1.15, s * 0.8, o.skin), ...(o.nose ? [tubeY(0, head[1] + s * 0.7, head[2] - s * 0.1, s * 0.5, s * 0.24, o.skin)] : []),
    ...pair((k) => [like('olho', at(add(head, k * s * 0.32, s * 0.3, s * 0.14), s * 0.16, s * 0.18, s * 0.18, NOIR)), ...(o.cheek ? [at(add(head, k * s * 0.4, -s * 0.05, 0), s * 0.12, s * 0.5, s * 0.22, o.cheek)] : []), ...[1, -1].map((j) => (o.flat ? tilted(at([k * w * 0.46, j * l * 0.34, h * 0.26], w * 0.36, l * 0.24, h * 0.4, o.skin), 0) : cyl(k * w * 0.32, j * l * 0.32, 0, w * 0.22, h * 0.34, o.skin))), ...(o.spur ? [cone(k * w * 0.42, l * 0.36, h * 0.12, w * 0.07, h * 0.12, o.rim), cone(k * w * 0.4, -l * 0.3, h * 0.12, w * 0.07, h * 0.12, o.rim)] : [])]),
    ...chain([0, -l * 0.46, h * 0.2], [0, -l * 0.58, h * 0.1], s * 0.3, s * 0.14, o.skin)]);
};
turtle('Jabuti', 'Tartaruga jabuti-piranga', '#3f342b', 'terrestre', 24, 34, 19, { skin: '#4a3f36', rim: '#5a4836', plate: '#e0a23c', mark: '#c33a28', cheek: '#e0622a' });
turtle('TigreDagua', "Tartaruga tigre-d'água", '#4f6b3a', 'aquática orelha vermelha', 17, 23, 9, { skin: '#5c7a3f', rim: '#c9b84a', plate: '#6f8c46', flat: true, cheek: '#d8402c', mark: '#d8cf5a' });
turtle('Caixa', 'Tartaruga de caixa', '#6b4428', 'terrestre', 13, 17, 12, { skin: '#8a5a30', rim: '#4a2f1c', plate: '#e8a83c', mark: '#f0c65a', cheek: '#e8a83c' });
turtle('CascoMole', 'Tartaruga de casco mole', '#7f8560', 'aquática', 24, 31, 8, { skin: '#8d936c', rim: '#a9ad84', plate: '#6b7150', flat: true, smooth: true, mark: '#5c6145', nose: true });
turtle('Sulcata', 'Tartaruga africana gigante', '#c9a566', 'sulcata terrestre', 50, 70, 38, { skin: '#b3935f', rim: '#a37f48', plate: '#dcbf85', spur: true });

/* ---------- Lagartos ---------- */
interface Lizard { L: number; G: number; T: number; head: [number, number, number]; tail: P3[]; tw: [number, number]; leg: number; tailC?: string; more?: (head: P3, hip: P3, chest: P3) => Part[]; high?: number }
/** Perna fina e contínua. */
const limb = (a: P3, b: P3, wa: number, wb: number): Part[] => path([a, b], wa, wb);
const lizard = (type: string, name: string, color: string, tags: string, o: Lizard) => {
  const up = o.high ?? 0.35, z = o.T * (0.5 + up), hip: P3 = [0, -o.L * 0.4, z], chest: P3 = [0, o.L * 0.4, z + o.T * 0.12], [hw, hd, hh] = o.head, head: P3 = [0, o.L * 0.5 + o.G * 0.3 + hd * 0.4, z + o.T * 0.36];
  pet(`lagarto${type}`, name, color, `réptil lagarto ${tags}`, [...chain(hip, [0, 0, z - o.T * 0.02], o.G * 0.8, o.G * 1.04, 'c', o.T / o.G, 5), ...chain([0, 0, z - o.T * 0.02], chest, o.G * 1.04, o.G * 0.8, 'c', o.T / o.G, 5), ...chain(chest, head, o.G * 0.68, hw * 0.72, 'c', 1, 4), at(head, hw, hd, hh), at(add(head, 0, hd * 0.32, -hh * 0.12), hw * 0.68, hd * 0.6, hh * 0.62), ...pair((k) => [like('olho', at(add(head, k * hw * 0.38, hd * 0.12, hh * 0.24), hw * 0.2, hw * 0.24, hw * 0.24, '#e8c04a')), like('nada', at(add(head, k * hw * 0.45, hd * 0.13, hh * 0.24), hw * 0.1, hw * 0.12, hw * 0.14, NOIR)), ...[hip, chest].flatMap((p, j) => [...limb(add(p, k * o.G * 0.3, 0, -o.T * 0.1), [k * (o.G * 0.5 + o.leg * 1.5), p[1] + (j ? 1 : -1) * o.leg, o.leg * 1.1], o.leg * 1.3, o.leg), ...limb([k * (o.G * 0.5 + o.leg * 1.5), p[1] + (j ? 1 : -1) * o.leg, o.leg * 1.1], [k * (o.G * 0.5 + o.leg * 1.9), p[1] + (j ? 2 : 1) * o.leg, o.leg * 0.4], o.leg, o.leg * 0.7), ...[-1, 0, 1].map((n): Part => ({ ...box(k * (o.G * 0.5 + o.leg * 1.9) + n * o.leg * 0.45, p[1] + (j ? 2.6 : 1.6) * o.leg, 0, o.leg * 0.26, o.leg * 1.3, o.leg * 0.26), r: -n * 24 }))])]), ...path([add(hip, 0, -o.G * 0.2, 0), ...o.tail.map((t) => add(hip, ...t))], o.tw[0], o.tw[1], o.tailC ?? 'c'), ...(o.more?.(head, hip, chest) ?? [])]);
};
const crest = (a: P3, b: P3, n: number, s: number, c: string): Part[] => rep(n, (k) => { const p = mix(a, b, k / (n - 1)); return cone(0, p[1], p[2], s * 0.4, s * (1 - Math.abs(k / (n - 1) - 0.6) * 0.5), c, s * 0.7); });
lizard('Iguana', 'Lagarto iguana', '#6fa54a', 'verde', { L: 34, G: 12, T: 12, head: [8, 11, 8], tail: [[1, -20, -5], [6, -44, -7], [16, -68, -7.4]], tw: [7, 1.4], leg: 3, more: (h, hip, ch) => [...crest(add(hip, 0, 0, 5), add(ch, 0, 4, 5.4), 13, 5, '#4f7a34'), at(add(h, 0, 0, -5.4), 1.4, 7, 8, '#8fbf68'), ...pair((k) => at(add(h, k * 3.7, -2.4, -1), 1, 3, 3, '#cfe0b0')), ...rep(4, (k) => at(add(hip, 1 + k * 1.6, -14 - k * 8, -3.4 - k), 6.8 - k, 2, 6.8 - k, '#3f5a2c'))] });
lizard('Camaleao', 'Lagarto camaleão', '#4fae62', 'colorido galho', { L: 16, G: 6, T: 10, high: 0.7, head: [5.4, 8, 6.4], tail: [[0, -8, -1], [0, -13, -4], [0, -13, -9], [0, -9, -10], [0, -8, -7]], tw: [3.6, 1.6], leg: 1.7, more: (h, hip, ch) => [cone(0, h[1] - 2.6, h[2] + 1.4, 4, 6, '#3f9450', 5), ...pair((k) => [at(add(h, k * 2.6, 1.2, 0.8), 2.8, 2.8, 2.8, '#8fd07a'), at(add(h, k * 3.9, 1.5, 0.8), 0.9, 0.9, 0.9, NOIR)]), ...stripes(hip, ch, 5, 6.3, 10, '#e8c84a', 0.9), ...crest(add(hip, 0, 0, 4.6), add(ch, 0, 0, 4.6), 9, 1.8, '#2f7a42')] });
lizard('Gecko', 'Lagarto gecko-leopardo', '#f0c651', 'lagartixa', { L: 11, G: 4.6, T: 3.8, head: [4.6, 5.4, 3.4], tail: [[1, -4, -0.6], [2.6, -8, -1], [3.6, -11, -1.4]], tw: [3.4, 1.2], tailC: '#e9dfcf', leg: 0.9, more: (h, hip, ch) => [...spots(hip, ch, 4.6, 3.8, speck(1), '#4a3420'), ...spots(hip, ch, 4.6, 3.8, speck(0.8).map(([g, t, s]) => [g + 50, (t + 0.4) % 1, s]), '#4a3420'), ...rep(5, (k) => at(add(h, ((k % 3) - 1) * 1.2, -1 + Math.floor(k / 3) * 1.6, 1.5), 0.7, 0.7, 0.5, '#4a3420')), ...rep(3, (k) => at(add(hip, 1.2 + k * 0.9, -4.6 - k * 2.2, -0.5 - k * 0.2), 3.2 - k * 0.5, 0.8, 3.2 - k * 0.5, '#6b5236'))] });
lizard('Teiu', 'Lagarto teiú', '#e6e1d2', 'brasileiro grande', { L: 40, G: 17, T: 13, head: [11, 17, 9.4], tail: [[-2, -22, -4], [-8, -46, -6], [-6, -66, -6.4]], tw: [11, 2], leg: 4, more: (h, hip, ch) => [...stripes(hip, ch, 6, 17.4, 13.2, NOIR, 3), ...rep(6, (k) => at(add(hip, -1 - k * 1.2, -13 - k * 8, -2.4 - k * 0.7), 10.4 - k * 1.3, 3, 10.4 - k * 1.3, NOIR)), at(add(h, 0, -3, 1), 10.6, 4, 8.6, NOIR), ...pair((k) => at(add(h, k * 3.6, -3, -2.4), 6, 8, 6))] });
lizard('Dragao', 'Lagarto dragão-barbudo', '#d6a860', 'pogona barbado', { L: 22, G: 13, T: 7, head: [9, 10, 6.4], tail: [[1, -12, -1.4], [4, -24, -2.4], [9, -35, -2.8]], tw: [6, 1.4], leg: 2.2, more: (h, hip, ch) => [...rep(10, (k) => { const a = ((k - 4.5) / 4.5) * 1.5; return tilted(cone(Math.sin(a) * 5, h[1] - 0.6 - Math.abs(a), h[2] - 3 - Math.cos(a) * 1.4, 1.3, 2.8, '#6b4a30'), 0); }), at(add(h, 0, -0.4, -2.2), 8.6, 7, 3.4, '#5a4232'), ...pair((s) => rep(9, (k) => { const p = mix(hip, ch, k / 8), b = 1 - Math.abs(k / 8 - 0.5) * 0.4; return cone(s * 6.6 * b, p[1], p[2] - 0.6, 1.4, 2.2, '#f0d8a4'); })), ...rep(5, (k) => at(add(mix(hip, ch, (k + 0.5) / 5), 0, 0, 1.4), 9, 1.4, 5, '#a8743c'))] });

/* ---------- Galinhas ---------- */
interface Hen { T: number; tail: 'curta' | 'galo' | 'fofa'; comb: number; wing?: string; neck?: string; leg?: string; tailC?: string; more?: (head: P3, body: P3) => Part[] }
const hen = (type: string, name: string, color: string, tags: string, o: Hen) => {
  const T = o.T, w = T * 0.86, z = T * 0.62, body: P3 = [0, 0, z + T * 0.46], head: P3 = [0, T * 0.66, z + T * 1.22], s = T * 0.34, lc = o.leg ?? '#e0a23c', RED = '#cf2f2c', nc = o.neck ?? 'c', tc = o.tailC ?? 'c';
  pet(type, name, color, `ave galinha quintal galinheiro ${tags}`, [at(body, w, T * 1.3, T), at(add(body, 0, T * 0.3, T * 0.04), w * 0.84, T * 0.8, T * 0.86), ...chain(add(body, 0, T * 0.36, T * 0.26), head, T * 0.56, s * 0.92, nc, 1, 6), at(head, s, s * 1.1, s, nc), tubeY(0, head[1] + s * 0.66, head[2] - s * 0.14, s * 0.44, s * 0.24, '#e8b03c'), ...rep(4, (k) => at(add(head, 0, s * (0.42 - k * 0.26), s * (0.52 + (k === 1 ? 0.08 : 0)) + (s * o.comb) / 4), s * 0.16, s * 0.3, s * o.comb, RED)), ...pair((k) => [at(add(head, k * s * 0.14, s * 0.46, -s * 0.52), s * 0.2, s * 0.2, s * 0.5 * Math.max(0.6, o.comb), RED), like('olho', at(add(head, k * s * 0.42, s * 0.18, s * 0.08), s * 0.17, s * 0.18, s * 0.18, NOIR)), like('asa', at(add(body, k * w * 0.44, -T * 0.08, T * 0.04), w * 0.24, T * 0.84, T * 0.58, o.wing ?? 'c')), cyl(k * w * 0.2, 0, 0, T * 0.08, z + T * 0.1, lc), at([k * w * 0.2, 0, z + T * 0.02], T * 0.26, T * 0.32, T * 0.36), ...[-1, 0, 1].map((n): Part => ({ ...box(k * w * 0.2 + n * T * 0.07, T * 0.1, 0, T * 0.05, T * 0.26, T * 0.05, lc), r: -n * 26 }))]),
    ...(o.tail === 'curta' ? rep(5, (k) => like('pena', tilted(at(add(body, (k - 2) * w * 0.09, -T * 0.7, T * 0.42), w * 0.16, T * 0.24, T * 0.72, tc), -34))) : o.tail === 'fofa' ? fleece(add(body, 0, -T * 0.6, T * 0.2), T * 0.5, T * 0.4, T * 0.5, 16, T * 0.26, tc) : rep(5, (k) => { const x = (k - 2) * w * 0.07, b = add(body, x, -T * 0.5, T * 0.3), g = 1 - Math.abs(k - 2) * 0.12; return path([b, add(b, 0, -T * 0.3 * g, T * 0.56 * g), add(b, 0, -T * 0.7 * g, T * 0.62 * g), add(b, 0, -T * 0.98 * g, T * 0.22 * g)], T * 0.2, T * 0.1, k % 2 ? '#1f5a4a' : tc); })), ...(o.more?.(head, body) ?? [])]);
};
hen('galinhaCaipira', 'Galinha caipira', '#a5562b', 'poedeira', { T: 22, tail: 'curta', comb: 0.5, wing: '#8a4522', neck: '#c0733a', tailC: '#3a2a22' });
hen('galinhaCarijo', 'Galinha carijó', '#e9e7e1', 'pedrês', { T: 22, tail: 'curta', comb: 0.55, wing: '#8d8f92', more: (h, b) => [...rep(6, (k) => { const y = -11 + k * 3.6, f = 1.04 * Math.sqrt(1 - (y / 14.3) ** 2); return at(add(b, 0, y, 0), 18.9 * f, 1.4, 22 * f, '#4a4c50'); }), ...rep(3, (k) => { const y = 1.6 + k * 2.6, f = 1.05 * Math.sqrt(1 - (y / 8.8) ** 2); return at(add(b, 0, 6.6 + y, 0.9), 15.9 * f, 1.3, 18.9 * f, '#4a4c50'); }), ...rep(4, (k) => { const p = mix(add(b, 0, 8, 6), h, 0.2 + k * 0.2); return at(p, 12 - k * 1.4, 12 - k * 1.4, 1.2, '#4a4c50'); }), ...pair((k) => rep(3, (n) => at(add(b, k * 9.6, -7 + n * 5, 1), 3, 1.2, 10, '#3a3c40')))] });
hen('galinhaSedosa', 'Galinha sedosa', '#f7f4ec', 'silkie japonesa fofa', { T: 17, tail: 'fofa', comb: 0.2, leg: '#4a5560', more: (h, b) => [...fleece(b, 14, 21, 16, 44, 5), ...fleece(add(h, 0, -0.6, 3.4), 6, 6, 4, 16, 3.6), ...pair((k) => [...fleece([k * 3.4, 1, 3], 3, 4, 4, 8, 2.8), at(add(h, k * 2.6, 0.8, -0.8), 1, 1.6, 1.6, '#6fb6c9')])] });
hen('galinhaPolonesa', 'Galinha polonesa', '#26272b', 'topete', { T: 19, tail: 'curta', comb: 0.15, leg: '#6d757d', more: (h) => [...fleece(add(h, 0, -0.8, 4.4), 9, 9, 6, 30, 4.4, SNOW), ...rep(6, (k) => tilted(cone((k - 2.5) * 2, h[1] - 4, h[2] - 1, 1.6, 6, SNOW), 160))] });
hen('galinhaGalo', 'Galo', '#9c3f1e', 'galináceo', { T: 25, tail: 'galo', comb: 0.95, wing: '#6b2a18', neck: '#e09a34', tailC: '#1d2a33', more: (h, b) => [...rep(9, (k) => { const a = ((k - 4) / 4) * 1.3; return tilted(cone(Math.sin(a) * 7.6, b[1] + 7 + Math.cos(a) * 4, b[2] + 5, 4, 11, '#e8b04a'), -10); }), ...pair((k) => at(add(b, k * 10, -2, 1), 3, 10, 4, '#2f6a5a'))] });

export const BICHOS = LIST;
