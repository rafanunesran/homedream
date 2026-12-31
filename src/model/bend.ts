/**
 * Móvel dobrado para acompanhar a parede. O fundo segue uma linha com quinas; a frente corre paralela a ela.
 * As peças do catálogo continuam retas: quem desenha passa cada ponto por `bendOf`.
 */
import type { Item, Pt } from './types';
import type { Part } from './catalog/parts';

/** Quina do fundo: distância do meio do móvel, em cm, e quanto a parede vira ali, em graus (positivo fecha para a frente). */
export interface Turn { at: number; turn: number }
export interface Bend { cuts: number[]; /** Ponto do móvel reto → ponto do móvel dobrado, nos eixos dele. */ at(x: number, y: number): Pt; /** Leva também a direção de uma face. */ lean(x: number, y: number, a: number, b: number): Pt; /** Giro do trecho, em graus. */ spin(x: number): number }
type Shape = Pick<Item, 'w' | 'd'> & { bend?: Turn[] };
interface Seg { s0: number; s1: number; p0: Pt; p1: Pt; m0: Pt; m1: Pt; ang: number }

const RAD = Math.PI / 180;
const dir = (a: number): Pt => ({ x: Math.cos(a * RAD), y: Math.sin(a * RAD) }), nor = (a: number): Pt => ({ x: -Math.sin(a * RAD), y: Math.cos(a * RAD) });
const step = (p: Pt, a: number, l: number): Pt => { const u = dir(a); return { x: p.x + u.x * l, y: p.y + u.y * l }; };
/** Direção da quina, para onde andam os pontos afastados da parede. */
const mitre = (a: number, b: number): Pt => { const p = nor(a), q = nor(b), k = 1 + p.x * q.x + p.y * q.y; return { x: (p.x + q.x) / k, y: (p.y + q.y) / k }; };

export function bendOf(i: Shape): Bend | null {
  const h = i.w / 2, l = (i.bend ?? []).filter((c) => Math.abs(c.at) < h - 0.5);
  if (!l.length) return null;
  const right = l.filter((c) => c.at >= 0).sort((a, b) => a.at - b.at), left = l.filter((c) => c.at < 0).sort((a, b) => b.at - a.at), segs: Seg[] = [];
  const mid = { x: 0, y: -i.d / 2 }, r0 = right[0]?.at ?? h, l0 = left[0]?.at ?? -h;
  segs.push({ s0: l0, s1: r0, p0: step(mid, 0, l0), p1: step(mid, 0, r0), m0: nor(0), m1: nor(0), ang: 0 });
  right.forEach((c, k) => { const o = segs.at(-1)!, ang = o.ang + c.turn, s1 = right[k + 1]?.at ?? h, m = mitre(o.ang, ang); o.m1 = m; segs.push({ s0: c.at, s1, p0: o.p1, p1: step(o.p1, ang, s1 - c.at), m0: m, m1: nor(ang), ang }); });
  left.forEach((c, k) => { const o = segs[0], ang = o.ang - c.turn, s0 = left[k + 1]?.at ?? -h, m = mitre(ang, o.ang); o.m0 = m; segs.unshift({ s0, s1: c.at, p0: step(o.p0, ang, s0 - c.at), p1: o.p0, m0: nor(ang), m1: m, ang }); });
  const of = (x: number) => segs.find((s) => x <= s.s1) ?? segs.at(-1)!, back = i.d / 2;
  return {
    cuts: segs.slice(1).map((s) => s.s0),
    at(x, y) {
      const s = of(x), u = (x - s.s0) / (s.s1 - s.s0 || 1), n = y + back, v = 1 - u;
      return { x: s.p0.x * v + s.p1.x * u + n * (s.m0.x * v + s.m1.x * u), y: s.p0.y * v + s.p1.y * u + n * (s.m0.y * v + s.m1.y * u) };
    },
    lean(x, y, a, b) {
      const s = of(x), L = s.s1 - s.s0 || 1, u = (x - s.s0) / L, n = y + back;
      const t = { x: (s.p1.x - s.p0.x + n * (s.m1.x - s.m0.x)) / L, y: (s.p1.y - s.p0.y + n * (s.m1.y - s.m0.y)) / L }, m = { x: s.m0.x * (1 - u) + s.m1.x * u, y: s.m0.y * (1 - u) + s.m1.y * u }, k = t.x * m.y - t.y * m.x || 1;
      return { x: (a * m.y - b * t.y) / k, y: (b * t.x - a * m.x) / k };
    },
    spin: (x) => of(x).ang,
  };
}

const turned = (p: Pt, i: Pick<Item, 'x' | 'y' | 'rot'>): Pt => { const c = Math.cos(i.rot * RAD), s = Math.sin(i.rot * RAD); return { x: i.x + p.x * c - p.y * s, y: i.y + p.x * s + p.y * c }; };
/** Linha reta do móvel, com um ponto em cada quina, já dobrada. */
export function bentPath(b: Bend, l: Pt[], close = true): Pt[] {
  return l.flatMap((p, k) => {
    if (!close && k === l.length - 1) return [b.at(p.x, p.y)];
    const q = l[(k + 1) % l.length], w = q.x - p.x, on = Math.abs(w) < 0.01 ? [] : b.cuts.map((c) => (c - p.x) / w).filter((t) => t > 0.001 && t < 0.999).sort((x, y) => x - y);
    return [p, ...on.map((t) => ({ x: p.x + w * t, y: p.y + (q.y - p.y) * t }))].map((e) => b.at(e.x, e.y));
  });
}
/** Contorno do móvel nos eixos dele. */
export function shapeOf(i: Shape): Pt[] {
  const w = i.w / 2, d = i.d / 2, l = [{ x: -w, y: -d }, { x: w, y: -d }, { x: w, y: d }, { x: -w, y: d }], b = bendOf(i);
  return b ? bentPath(b, l) : l;
}
/** Contorno do móvel na planta. */
export const outline = (i: Shape & Pick<Item, 'x' | 'y' | 'rot'>): Pt[] => shapeOf(i).map((p) => turned(p, i));

/** Peças do móvel dobrado como caixas retas, uma por trecho. Serve para contas e desenhos de frente. */
export function bentParts(i: Shape, parts: Part[]): Part[] {
  const b = bendOf(i);
  if (!b) return parts;
  return parts.flatMap((p) => {
    const a = (p.r ?? 0) * RAD, W = (Math.abs(p.w * Math.cos(a)) + Math.abs(p.d * Math.sin(a))) / 2, l = [p.x - W, ...b.cuts.filter((c) => c > p.x - W + 0.1 && c < p.x + W - 0.1), p.x + W];
    if (l.length === 2 || (p.r ?? 0) % 180) { const c = b.at(p.x, p.y); return [{ ...p, x: c.x, y: c.y, r: (p.r ?? 0) + b.spin(p.x) }]; }
    return l.slice(1).map((x1, k) => { const m = (x1 + l[k]) / 2, c = b.at(m, p.y), e = b.at(l[k] + 0.01, p.y), f = b.at(x1, p.y); return { ...p, x: c.x, y: c.y, w: Math.hypot(f.x - e.x, f.y - e.y), r: b.spin(m) }; });
  });
}
