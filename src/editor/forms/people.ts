/** Pessoas de escala: corpo, roupa, rosto e cabelo numa pele só, em poses simples. Rostos genéricos, sem retratar ninguém. */
import type { Part } from '../../model/catalog/parts';
import type { Item } from '../../model/types';
import { eye, lid, settle, shade, step } from './animals';
import { Brush, norm, type V } from './brush';
import { lay, mesh, noise, skin, type Paint, type Prim } from './sculpt';

const SKIN = '#d9a983', SHOE = '#2a2622';
interface Look { hair: string; pants: string; skin?: string; dress?: boolean; long?: boolean; child?: boolean; bald?: boolean }
export const PEOPLE: Record<string, Look> = {
  pessoa: { hair: '#4a3226', pants: '#3d4a5c' }, crianca: { hair: '#4a3226', pants: '#2f5d73', child: true }, mulher: { hair: '#4a3226', pants: SKIN, dress: true, long: true },
  idoso: { hair: '#dfe1e3', pants: '#5b6063' }, cadeirante: { hair: '#3b2c25', pants: '#33383d' }, bebe: { hair: '#6b4a33', pants: '#f3f3f0', child: true },
};
/** Peças do catálogo que ficam: bengala e cadeira de rodas. */
export const props = (type: string, parts: Part[]) => (type === 'idoso' ? parts.slice(-2) : type === 'cadeirante' ? parts.filter((p) => ['#1d1f21', '#dfe3e6'].includes(p.c) || (p.c === '#26292c' && p.w > 20)) : []);

export function person(b: Brush, i: Pick<Item, 'type' | 'w' | 'd' | 'h'>, shirt: string, hue: (c: string) => string, q: number) {
  const o = PEOPLE[i.type], sit = i.type === 'cadeirante', crawl = i.type === 'bebe', H = sit ? 168 : crawl ? 72 : i.h, sk = hue(o.skin ?? SKIN), hair = hue(o.hair), pants = hue(o.pants), kid = o.child ? 1 : 0, l: Prim[] = [];
  const S = (v: V): V => [v[0] * H, v[1] * H, v[2] * H], P = (a: V, z: V, ra: number, rb: number, c: string, k = 0.02, sq?: V) => l.push({ a: S(a), b: S(z), ra: ra * H, rb: rb * H, k: k * H, c, sq }), two = (f: (k: 1 | -1) => void) => { f(1); f(-1); };
  // Cada pose só muda onde ficam as articulações.
  const up = sit ? -0.155 : 0, by = sit ? -0.085 : 0, chest: V = crawl ? [0, 0.1, 0.3] : [0, by, 0.72 + up], hip: V = crawl ? [0, -0.16, 0.29] : [0, by, 0.5 + up], hs = 1 + kid * 0.38, head: V = crawl ? [0, 0.27, 0.42] : [0, by + 0.008, (kid ? 0.915 : 0.932) + up];
  const belly = o.dress || crawl ? shirt : pants;
  P([-0.042, hip[1], hip[2]], [0.042, hip[1], hip[2]], 0.054, 0.054, belly, 0.03, [1, 0.95, 1]);
  P([hip[0], hip[1], hip[2] + (crawl ? 0 : 0.05)], chest, 0.066, 0.078, shirt, 0.03, crawl ? [1, 1, 0.9] : [1.14, 0.78, 1]);
  if (!crawl) P([-0.092 + kid * 0.012, by - 0.004, 0.785 + up], [0.092 - kid * 0.012, by - 0.004, 0.785 + up], 0.036, 0.036, shirt, 0.045);
  two((k) => {
    if (crawl) { P([k * 0.08, 0.13, 0.3], [k * 0.1, 0.17, 0.17], 0.036, 0.03, shirt); P([k * 0.1, 0.17, 0.17], [k * 0.1, 0.19, 0.05], 0.028, 0.022, sk); P([k * 0.1, 0.2, 0.022], [k * 0.1, 0.24, 0.016], 0.024, 0.017, sk); P([k * 0.06, -0.16, 0.27], [k * 0.085, -0.08, 0.06], 0.062, 0.046, pants, 0.03); P([k * 0.085, -0.08, 0.055], [k * 0.08, -0.29, 0.045], 0.044, 0.03, sk); P([k * 0.08, -0.31, 0.045], [k * 0.08, -0.35, 0.03], 0.028, 0.022, sk); return; }
    const kn: V = sit ? [k * 0.052, 0.17, 0.35] : [k * 0.05, 0.008, 0.27], an: V = sit ? [k * 0.05, 0.2, 0.1] : [k * 0.05, -0.006, 0.05], leg = o.dress ? sk : pants, fz = sit ? 0.062 : 0;
    P([k * 0.047, hip[1], hip[2] - 0.01], kn, 0.053, 0.038, leg, 0.02); P(kn, an, 0.036, 0.0245, leg, 0.02); if (!o.dress) P([an[0], an[1], an[2] + 0.05], [an[0], an[1] + 0.004, an[2] - 0.006], 0.029, 0.031, leg, 0.01);
    P([an[0], an[1] - 0.012, 0.022 + fz], [an[0] * 1.12, an[1] + 0.085, 0.017 + fz], 0.024, 0.022, o.dress ? hue('#7a2f35') : SHOE, 0.012, [1, 1, 0.85]);
    const sh: V = [k * (0.112 - kid * 0.014), by - 0.004, 0.778 + up], el: V = sit ? [k * 0.142, by + 0.02, 0.62 + up] : [k * 0.138, by - 0.022, 0.622], wr: V = sit ? [k * 0.12, by + 0.15, 0.6 + up] : [k * 0.146, by + 0.026, 0.495];
    P(sh, el, 0.032, 0.0255, shirt, 0.02); P(el, wr, 0.0235, 0.0165, o.dress || kid ? sk : shirt, 0.012); const d = norm([wr[0] - el[0], wr[1] - el[1], wr[2] - el[2]]), t = (m: number): V => [wr[0] + d[0] * m, wr[1] + d[1] * m, wr[2] + d[2] * m];
    P(t(0.008), t(0.045), 0.0165, 0.016, sk, 0.01, [0.72, 1.1, 1]); P(t(0.045), t(0.075), 0.013, 0.0085, sk, 0.012, [0.7, 1.35, 1]); P(t(0.018), [t(0.05)[0] - k * 0.004, t(0.05)[1] + 0.022, t(0.05)[2]], 0.008, 0.006, sk, 0.008);
  });
  // Saia rodada, aberta embaixo, com pregas.
  if (o.dress) b.grid(q < 1 ? 14 : 56, q < 1 ? 3 : 12, (u, v) => { const a = -u * Math.PI * 2, f = 1 + 0.07 * v * v * Math.sin(a * 11), r = (0.076 + 0.064 * Math.pow(v, 0.62)) * f * H; return [Math.cos(a) * r * 1.06, (0.565 - 0.29 * v) * H, (by + Math.sin(a) * 0.8 * (r / H)) * H]; }, () => shirt);
  // Pescoço, crânio, queixo, nariz e orelhas.
  if (crawl) P([0, 0.14, 0.33], [0, 0.23, 0.38], 0.04, 0.035, sk); else P([0, by - 0.004, 0.8 + up], [0, by, 0.87 + up], 0.027, 0.025, sk, 0.02);
  const h = (x: number, y: number, z: number): V => [head[0] + x * hs, head[1] + y * hs, head[2] + z * hs], R = (a: V, z: V, ra: number, rb: number, c: string, k: number, sq?: V) => P(a, z, ra * hs, rb * hs, c, k * hs, sq);
  R(h(0, -0.006, 0.006), h(0, 0.002, 0.004), 0.06, 0.058, sk, 0.02, [0.86, 1, 1.02]); R(h(0, 0.016, -0.036), h(0, 0.028, -0.044), 0.036, 0.026 + kid * 0.004, sk, 0.03, [1, 1, 0.9]);
  R(h(0, 0.056, 0.002), h(0, 0.064, -0.014), 0.0055, 0.0085, sk, 0.008); two((k) => { R(h(k * 0.052, -0.004, 0.002), h(k * 0.054, -0.006, -0.018), 0.011, 0.008, sk, 0.006, [0.45, 1, 1]); R(h(k * 0.028, 0.034, -0.012), h(k * 0.026, 0.034, -0.02), 0.017, 0.015, sk, 0.02); });
  // Cabelo: touca atrás da linha da testa e mechas.
  R(h(0, -0.016, 0.016), h(0, -0.014, 0.018), 0.0635, 0.062, hair, 0.008, [0.9, 1, 1]); R(h(-0.02, 0.032, 0.054), h(0.026, 0.03, 0.05), 0.018, 0.016, hair, 0.016);
  if (o.long) { R(h(0, -0.03, 0), h(0, -0.036, -0.09), 0.056, 0.05, hair, 0.02, [1.05, 0.62, 1]); two((k) => R(h(k * 0.044, 0.004, 0.02), h(k * 0.05, -0.004, -0.085), 0.02, 0.016, hair, 0.015, [0.8, 1, 1])); }
  const e = (k: number): V => S(h(k * 0.0215, 0.055, -0.0005)), er = 0.0092 * hs * H * (1 + kid * 0.12), eyes = [-1, 1].map((k) => { const [p, n] = settle(l, e(k), er * 0.42, 0.003 * H); return { p, d: norm([n[0] * 0.35, 1, 0]) }; }), M = S(h(0, 0.06, -0.034)), bs = hs * H;
  const paints: Paint[] = [...eyes.map((k) => lid(k.p, er, shade(sk, 0.55), 1.35)), { c: shade(hair, 0.8), at: (p) => { const x = Math.abs(p[0]) / bs, z = (p[2] / H - head[2]) / hs; return p[1] / H > head[1] + 0.03 && x > 0.01 && x < 0.034 ? step(0.0035, 0.0015, Math.abs(z - 0.0165 + (x - 0.02) ** 2 * 9)) * 0.85 : 0; } }, { c: '#b5605a', at: (p) => (p[1] > M[1] - 0.03 * bs && Math.abs(p[0]) < 0.017 * bs ? step(0.0062, 0.003, Math.abs((p[2] - M[2]) / bs - (p[0] / bs) ** 2 * 8)) * (o.dress ? 0.95 : 0.6) : 0) }, { c: '#7a3530', at: (p) => (p[1] > M[1] - 0.03 * bs && Math.abs(p[0]) < 0.0165 * bs ? step(0.0016, 0.0004, Math.abs((p[2] - M[2]) / bs - (p[0] / bs) ** 2 * 8)) * 0.7 : 0) }, { c: '#e09a85', at: (p) => { const x = Math.abs(p[0]) / bs, z = (p[2] / H - head[2]) / hs; return p[1] / H > head[1] ? step(0.022, 0.006, Math.hypot(x - 0.032, z + 0.018)) * (0.25 + kid * 0.25) : 0; } }];
  const top = crawl ? 1e9 : (0.8 + up) * H, bot = (crawl ? 0.06 : 0.07) * H, cell = mesh(l, q < 1 ? 700 : 3300), hw = 0.07 * bs, box: [V, V] | undefined = q < 1 ? undefined : [[-hw, S(head)[1] - hw * 0.4, S(head)[2] - hw], [hw, S(head)[1] + hw, S(head)[2] + hw * 0.7]];
  // Pregas leves na roupa e fios no cabelo.
  const s = skin(l, paints, cell, box, (p) => (p[2] > top || p[2] < bot ? (p[2] > S(head)[2] + 0.02 * bs || p[1] < S(head)[1] - 0.02 * bs ? (noise(p[0] * 60 / H, p[1] * 9 / H, p[2] * 9 / H) - 0.5) * 0.006 * H : 0) : (noise(p[0] * 26 / H, p[1] * 26 / H, p[2] * 11 / H) - 0.5) * 0.009 * H), Math.min(cell, 0.0068 * bs), 0.1);
  lay(b, s); for (const k of eyes) eye(b, k.p, k.d, er, '#5a3a22');
}
