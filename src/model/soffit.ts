/** Forros: contas do contorno, das vigas e dos pontos de luz. */
import type { Pt, SoffitKind } from './types';
import { inset, inside, signedArea, type Face } from './geometry';

export const SOFFITS: Record<SoffitKind, string> = { rebaixado: 'Rebaixado', sanca: 'Sanca', invertida: 'Sanca invertida', vigas: 'Com vigas', inclinado: 'Inclinado' };

/** Contorno recuado `d` cm para dentro. Devolve null quando não cabe. */
export function shrink(poly: Pt[], d: number): Pt[] | null {
  const ccw = signedArea(poly) > 0, l = ccw ? poly : [...poly].reverse();
  const r = inset(l, l.map(() => d));
  const area = signedArea(r);
  // Um recuo grande demais vira o contorno do avesso ou joga pontos para fora.
  if (area < 400 || area >= signedArea(l) || r.some((p) => !inside(p, l))) return null;
  for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length], p = r[i], q = r[(i + 1) % l.length]; if ((b.x - a.x) * (q.x - p.x) + (b.y - a.y) * (q.y - p.y) < 0) return null; }
  return r;
}

/** Trechos em que a reta x = c (ou y = c) passa por dentro do contorno. */
export function spans(face: Face, axis: 'x' | 'y', c: number): [number, number][] {
  const o = axis === 'x' ? 'y' : 'x', hits: number[] = [];
  for (const l of [face.inner, ...face.holes]) l.forEach((a, i) => {
    const b = l[(i + 1) % l.length];
    if ((a[axis] > c) !== (b[axis] > c)) hits.push(a[o] + ((c - a[axis]) / (b[axis] - a[axis])) * (b[o] - a[o]));
  });
  hits.sort((p, q) => p - q);
  return hits.flatMap((h, i): [number, number][] => (i % 2 || hits[i + 1] === undefined ? [] : [[h, hits[i + 1]]]));
}

/** Espalha `n` pontos em malha regular dentro do contorno. */
export function scatter(poly: Pt[], n: number): Pt[] {
  const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  let best: Pt[] = [], low = Infinity;
  for (let cols = 1; cols <= n; cols++) for (const rows of [Math.ceil(n / cols), Math.floor(n / cols)]) {
    if (rows < 1) continue;
    const l: Pt[] = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const p = { x: x0 + (w * (i + 0.5)) / cols, y: y0 + (h * (j + 0.5)) / rows }; if (inside(p, poly)) l.push(p); }
    const score = Math.abs(l.length - n) * 10 + Math.abs(Math.log((w / cols) / (h / rows)));
    if (score < low) { best = l; low = score; }
  }
  return best;
}
