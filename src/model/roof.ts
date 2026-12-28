/** Telhado sobre o contorno do andar. */
import type { Floor, Pt, Roof, RoofExtra } from './types';
import { detectFaces, inFace, inside } from './geometry';

export interface Rect { x0: number; y0: number; x1: number; y1: number }
export type P3 = [number, number, number];

/** Maiores retângulos que cabem no contorno. Os telhados deles se cruzam e formam os rincões. */
export function coverRects(floor: Floor): Rect[] {
  const faces = detectFaces(floor.walls);
  if (!faces.length) return [];
  const uniq = (l: number[]) => [...new Set(l.map((v) => Math.round(v)))].sort((a, b) => a - b).filter((v, i, k) => !i || v - k[i - 1] > 2);
  const pts = faces.flatMap((f) => f.poly), xs = uniq(pts.map((p) => p.x)), ys = uniq(pts.map((p) => p.y));
  const all = { x0: xs[0], y0: ys[0], x1: xs.at(-1)!, y1: ys.at(-1)! };
  if (xs.length > 26 || ys.length > 26) return [all];
  const full = xs.slice(1).map((x, i) => ys.slice(1).map((y, j) => { const c: Pt = { x: (x + xs[i]) / 2, y: (y + ys[j]) / 2 }; return faces.some((f) => inFace(c, f)); }));
  const solid = (i0: number, i1: number, j0: number, j1: number) => { for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) if (!full[i]?.[j]) return false; return i0 >= 0 && j0 >= 0; };
  const out: Rect[] = [];
  for (let i0 = 0; i0 < xs.length - 1; i0++) for (let j0 = 0; j0 < ys.length - 1; j0++) for (let i1 = i0 + 1; i1 < xs.length; i1++) for (let j1 = j0 + 1; j1 < ys.length; j1++) {
    if (!solid(i0, i1, j0, j1)) break;
    if (solid(i0 - 1, i1, j0, j1) || solid(i0, i1, j0 - 1, j1) || solid(i0, i1 + 1, j0, j1) || solid(i0, i1, j0, j1 + 1)) continue;
    out.push({ x0: xs[i0], y0: ys[j0], x1: xs[i1], y1: ys[j1] });
  }
  return out.length ? out.sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0)).slice(0, 12) : [all];
}

/** Faces do telhado e das empenas. Pontos [x, altura, y] em cm, a partir do topo das paredes. */
export function roofFaces(floor: Floor, roof: Roof, wall = 10) {
  const top: P3[][] = [], gable: P3[][] = [];
  const rects = coverRects(floor), k = Math.tan((roof.pitch * Math.PI) / 180), o = roof.over;
  if (!rects.length) return { top, gable, rise: 0 };
  let rise = 0;
  const list = roof.kind === 'uma' ? [{ x0: Math.min(...rects.map((r) => r.x0)), y0: Math.min(...rects.map((r) => r.y0)), x1: Math.max(...rects.map((r) => r.x1)), y1: Math.max(...rects.map((r) => r.y1)) }] : rects;
  for (const r0 of list) {
    const r = { x0: r0.x0 - wall, y0: r0.y0 - wall, x1: r0.x1 + wall, y1: r0.y1 + wall }, w = r.x1 - r.x0, d = r.y1 - r.y0;
    // Trabalha com a cumeeira ao longo de u; no fim, troca os eixos se ela correr em y.
    const alongX = roof.turn ? w < d : w >= d;
    const [L, S, u0, v0] = alongX ? [w, d, r.x0, r.y0] : [d, w, r.y0, r.x0];
    const P = (u: number, z: number, v: number): P3 => (alongX ? [u0 + u, z, v0 + v] : [v0 + v, z, u0 + u]);
    if (roof.kind === 'plana') {
      const q = (z: number) => [P(-o, z, -o), P(L + o, z, -o), P(L + o, z, S + o), P(-o, z, S + o)], a = q(0), b = q(14);
      top.push(b, a, ...a.map((p, i) => [p, a[(i + 1) % 4], b[(i + 1) % 4], b[i]]));
      rise = Math.max(rise, 14);
    } else if (roof.kind === 'uma') {
      const h = S * k;
      top.push([P(-o, -o * k, -o), P(L + o, -o * k, -o), P(L + o, h + o * k, S + o), P(-o, h + o * k, S + o)]);
      gable.push([P(0, 0, 0), P(0, 0, S), P(0, h, S)], [P(L, 0, 0), P(L, 0, S), P(L, h, S)], [P(0, 0, S), P(L, 0, S), P(L, h, S), P(0, h, S)]);
      rise = Math.max(rise, h);
    } else {
      const h = (S / 2) * k, e = -o * k;
      rise = Math.max(rise, h);
      if (roof.kind === 'mansarda') {
        // Duas inclinações: a de baixo quase em pé, a de cima suave.
        const m = S * 0.2, h1 = m * Math.max(1.6, k * 2.2), h2 = h1 + (S / 2 - m) * k * 0.6, eo = Math.min(o, 60);
        rise = Math.max(rise, h2);
        top.push([P(-o, -eo * 0.5, -eo), P(L + o, -eo * 0.5, -eo), P(L + o, h1, m), P(-o, h1, m)], [P(-o, h1, m), P(L + o, h1, m), P(L + o, h2, S / 2), P(-o, h2, S / 2)],
          [P(L + o, -eo * 0.5, S + eo), P(-o, -eo * 0.5, S + eo), P(-o, h1, S - m), P(L + o, h1, S - m)], [P(L + o, h1, S - m), P(-o, h1, S - m), P(-o, h2, S / 2), P(L + o, h2, S / 2)]);
        for (const u of [0, L]) gable.push([P(u, 0, 0), P(u, 0, S), P(u, h1, S - m), P(u, h2, S / 2), P(u, h1, m)]);
      } else if (roof.kind === 'duas') {
        top.push([P(-o, e, -o), P(L + o, e, -o), P(L + o, h, S / 2), P(-o, h, S / 2)], [P(L + o, e, S + o), P(-o, e, S + o), P(-o, h, S / 2), P(L + o, h, S / 2)]);
        gable.push([P(0, 0, 0), P(0, 0, S), P(0, h, S / 2)], [P(L, 0, 0), P(L, 0, S), P(L, h, S / 2)]);
      } else {
        // Com L menor que S (cumeeira girada), a cumeeira vira um ponto.
        const m = Math.min(S / 2, L / 2), hh = m * k, a = P(m, hh, S / 2), b = P(L - m, hh, S / 2);
        rise = Math.max(rise, hh);
        top.push([P(-o, e, -o), P(L + o, e, -o), b, a], [P(L + o, e, S + o), P(-o, e, S + o), a, b], [P(-o, e, S + o), P(-o, e, -o), a], [P(L + o, e, -o), P(L + o, e, S + o), b]);
      }
    }
  }
  return { top, gable, rise };
}

/** Ponto do telhado acima de (x, y): qual face está por cima, a altura e a direção de subida. */
export function roofAt(top: P3[][], x: number, y: number) {
  let best: { face: P3[]; z: number; up: Pt; slope: number } | null = null;
  for (const f of top) {
    const [a, b] = f, c = f.at(-1)!, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.abs(n[1]) < 1e-6 || !inside({ x, y }, f.map((p) => ({ x: p[0], y: p[2] })))) continue;
    const gx = -n[0] / n[1], gy = -n[2] / n[1], z = a[1] + gx * (x - a[0]) + gy * (y - a[2]), slope = Math.hypot(gx, gy);
    if (!best || z > best.z) best = { face: f, z, slope, up: slope > 1e-4 ? { x: gx / slope, y: gy / slope } : { x: 0, y: -1 } };
  }
  return best;
}
export const ROOF_EXTRAS: Record<RoofExtra['kind'], { name: string; w: number; d: number; h: number }> = {
  janela: { name: 'Janela de telhado', w: 80, d: 120, h: 10 },
  lucarna: { name: 'Lucarna', w: 160, d: 120, h: 130 },
  chamine: { name: 'Chaminé', w: 70, d: 50, h: 110 },
  solar: { name: 'Painéis solares', w: 330, d: 170, h: 12 },
};
