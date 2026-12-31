/** Onde existe telhado: o contorno dos cômodos cobertos, já sem o que fica embaixo de outro andar. */
import clip, { type MultiPolygon, type Pair, type Polygon, type Ring } from 'polygon-clipping';
import type { Floor, Pt, Room } from './types';
import { detectFaces, roomFaces, signedArea, type Face } from './geometry';

export type { MultiPolygon };
export interface Rect { x0: number; y0: number; x1: number; y1: number }

const ring = (l: Pt[]): Ring => l.map((p): Pair => [p.x, p.y]);
export const pts = (r: Ring): Pt[] => r.slice(0, -1).map(([x, y]) => ({ x, y }));
const ringArea = (r: Ring) => signedArea(r.map(([x, y]) => ({ x, y })));
export const areaOf = (m: MultiPolygon) => m.reduce((s, p) => s + p.reduce((a, r, i) => a + (i ? -1 : 1) * Math.abs(ringArea(r)), 0), 0);
const join = (l: MultiPolygon): MultiPolygon => (l.length ? clip.union(l[0], ...l.slice(1)) : []);
/** Linhas quase iguais podem confundir a biblioteca de recorte; nesse caso fica o que havia antes. */
const safe = <T>(fn: () => T, other: T): T => { try { return fn(); } catch { return other; } };
export const minus = (a: MultiPolygon, b: MultiPolygon) => (a.length && b.length ? safe(() => clip.difference(a, b), a) : a);
export const cross = (a: MultiPolygon, b: MultiPolygon) => (a.length && b.length ? safe(() => clip.intersection(a, b), a) : []);

const inRing = (p: Pt, r: Ring) => {
  let on = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p.y !== r[j][1] > p.y && p.x < ((r[j][0] - r[i][0]) * (p.y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on;
  return on;
};
export const within = (p: Pt, m: MultiPolygon) => m.some(([out, ...holes]) => inRing(p, out) && !holes.some((h) => inRing(p, h)));

/** Alarga o contorno por `d`, com os cantos em quina. */
export function grow(m: MultiPolygon, d: number): MultiPolygon {
  if (!m.length || d <= 0) return m;
  const extra: MultiPolygon = [];
  for (const poly of m) poly.forEach((r, k) => {
    let l = pts(r);
    if (ringArea(r) > 0 === k > 0) l = l.reverse();
    const n = l.map((a, i) => { const b = l[(i + 1) % l.length], L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: ((b.y - a.y) / L) * d, y: (-(b.x - a.x) / L) * d }; });
    l.forEach((a, i) => {
      const b = l[(i + 1) % l.length], u = n[i], v = n[(i + 1) % l.length], dot = (u.x * v.x + u.y * v.y) / (d * d);
      extra.push([ring([a, b, { x: b.x + u.x, y: b.y + u.y }, { x: a.x + u.x, y: a.y + u.y }])]);
      if (u.x * v.y - u.y * v.x < 1e-6 * d * d) return;
      const tip = dot > -0.5 ? [{ x: b.x + (u.x + v.x) / (1 + dot), y: b.y + (u.y + v.y) / (1 + dot) }] : [];
      extra.push([ring([b, { x: b.x + u.x, y: b.y + u.y }, ...tip, { x: b.x + v.x, y: b.y + v.y }])]);
    });
  });
  return safe(() => clip.union(m, ...extra), m);
}

const OUTSIDE = /terraco|sacada|quintal|patio|jardim|deck|piscina|solario|solarium/;
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Parte de fora pequena demais para ser terraço, como a ponta de uma janela avançada, em cm². */
const NOOK = 4e4;
const tip = (p: Polygon) => { const l = p.reduce((s, r) => s + pts(r).reduce((a, q, i, k) => { const n = k[(i + 1) % k.length]; return a + Math.hypot(n.x - q.x, n.y - q.y); }, 0), 0), a = areaOf([p]); return a > 2500 && (2 * a) / l > 22; };
/** Algum andar de cima tem porta para esta parte? Então ela é uma sacada. */
const doorTo = (part: MultiPolygon, over: Floor[]) => { const near = grow(part, 20); return over.some((f) => f.openings.some((o) => { const w = o.kind !== 'janela' && f.walls.find((k) => k.id === o.wallId); return !!w && within({ x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t }, near); })); };

export interface RoofRoom { room: Room; face: Face; /** Parte do cômodo sem outro andar em cima, de 0 a 1. */ open: number; on: boolean }
export interface RoofArea { rooms: RoofRoom[]; area: MultiPolygon; /** Contorno dos andares de cima. */ above: MultiPolygon; /** Cômodos a céu aberto. */ bare: RoofRoom[] }

/**
 * Cômodos que podem ter telhado neste andar. `over` são os andares de cima.
 * Sem escolha da pessoa, ficam de fora os cômodos sem teto, os externos e, embaixo de outro andar, os que só aparecem em parte: ali a laje vira terraço.
 */
export function roofArea(floor: Floor, over: Floor[] = []): RoofArea {
  if (floor.sub && over.length) return { rooms: [], area: [], above: [], bare: [] };
  const above = safe(() => join(over.flatMap((f) => [
    ...detectFaces(f.walls).map((k) => [ring(k.poly)]),
    ...(f.areas ?? []).filter((a) => !['vao', 'marca', 'lote'].includes(a.kind) && a.pts.length > 2).map((a) => [ring(a.pts)]),
  ])), []);
  const rooms: RoofRoom[] = [], parts: MultiPolygon = [];
  for (const { room, face } of roomFaces(floor)) {
    const whole: MultiPolygon = [[ring(face.poly), ...face.holes.map(ring)]], out = minus(whole, above), open = Math.min(1, areaOf(out) / (areaOf(whole) || 1));
    // Ponta pequena de um cômodo grande conta; a fresta entre duas paredes quase iguais, não.
    const part = out.filter((p) => open >= 0.97 || tip(p));
    if (!part.length) continue;
    const on = room.roof ?? (!room.noCeiling && room.floor !== 'grama' && !OUTSIDE.test(plain(room.name)) && (open > 0.6 || (areaOf(part) < NOOK && !doorTo(part, over))));
    rooms.push({ room, face, open, on });
    if (on) parts.push(...part);
  }
  return { rooms, area: safe(() => join(parts), parts), above, bare: rooms.filter((r) => !r.on) };
}

/** Abertura que o beiral não pode fechar, em cada cômodo a céu aberto: ele avança `over` a partir das paredes com telhado do outro lado. */
export function openings(bare: RoofRoom[], over: number, area: MultiPolygon): MultiPolygon {
  return bare.flatMap(({ face }) => {
    const x = face.poly.map((p) => p.x), y = face.poly.map((p) => p.y), d = Math.min(over, 0.2 * Math.min(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)));
    // Nunca entra na parte coberta, nem quando ela tem quina fechada como a de uma janela avançada.
    return minus(grow([[ring(face.poly)]], over), grow(area, d));
  });
}

export const turnPt = (p: Pt, a: number): Pt => (a ? { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) } : p);

/** Um pedaço separado do telhado: retângulos que o cobrem inteiro, no próprio ângulo. `exact` diz se eles não passam do contorno. */
export interface Block { angle: number; rects: Rect[]; exact: boolean; area: MultiPolygon }

export function blocks(area: MultiPolygon): Block[] {
  return area.map((poly) => {
    const edges = poly.flatMap((r) => pts(r).map((a, i, l) => ({ a, b: l[(i + 1) % l.length] })));
    // Ângulo que mais aparece nas paredes, para a casa girada ter o telhado girado junto.
    const dirs = edges.map(({ a, b }) => ({ len: Math.hypot(b.x - a.x, b.y - a.y), t: ((Math.atan2(b.y - a.y, b.x - a.x) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2) }));
    const near = (s: number, t: number) => { const d = Math.abs(s - t); return Math.min(d, Math.PI / 2 - d) < 0.02; };
    const sum = (t: number) => dirs.reduce((s, d) => s + (near(d.t, t) ? d.len : 0), 0);
    const best = dirs.reduce((a, b) => (sum(b.t) > sum(a.t) + 1 ? b : a)), angle = near(best.t, 0) ? 0 : best.t;
    const local: MultiPolygon = [poly.map((r) => r.map(([x, y]): Pair => { const p = turnPt({ x, y }, -angle); return [p.x, p.y]; }))];
    return { angle, area: [poly], ...cover(local) };
  });
}

/** Maiores retângulos que cabem no contorno. Os telhados deles se cruzam e formam os rincões. */
function cover(m: MultiPolygon): { rects: Rect[]; exact: boolean } {
  const all = m[0].flatMap(pts), X = all.map((p) => p.x), Y = all.map((p) => p.y), box = { x0: Math.min(...X), y0: Math.min(...Y), x1: Math.max(...X), y1: Math.max(...Y) };
  const xs = [box.x0, box.x1], ys = [box.y0, box.y1];
  let exact = true;
  for (const r of m[0]) pts(r).forEach((a, i, l) => {
    const b = l[(i + 1) % l.length], dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
    if (dx < 1.5) { if (dy > 2) xs.push(a.x, b.x); } else if (dy < 1.5) ys.push(a.y, b.y); else exact = false;
  });
  const thin = (l: number[], lo: number, hi: number, gap: number) => { const k = [lo]; for (const v of l.sort((a, b) => a - b)) if (v - k.at(-1)! > gap && hi - v > gap) k.push(v); return [...k, hi]; };
  let gx = thin(xs, box.x0, box.x1, 2), gy = thin(ys, box.y0, box.y1, 2);
  // Contorno com quinas demais: junta as linhas vizinhas e deixa o recorte acertar a borda.
  for (let gap = 10; gx.length > 24 || gy.length > 24; gap *= 1.6) { gx = thin(xs, box.x0, box.x1, gap); gy = thin(ys, box.y0, box.y1, gap); exact = false; }
  const full = gx.slice(1).map((x, i) => gy.slice(1).map((y, j) => exact
    ? within({ x: (x + gx[i]) / 2, y: (y + gy[j]) / 2 }, m)
    : areaOf(cross(m, [[[[gx[i], gy[j]], [x, gy[j]], [x, y], [gx[i], y], [gx[i], gy[j]]]]])) > 30));
  const solid = (i0: number, i1: number, j0: number, j1: number) => { for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) if (!full[i]?.[j]) return false; return i0 >= 0 && j0 >= 0; };
  const found: { r: Rect; cells: [number, number, number, number] }[] = [];
  for (let i0 = 0; i0 < gx.length - 1; i0++) for (let j0 = 0; j0 < gy.length - 1; j0++) for (let i1 = i0 + 1; i1 < gx.length; i1++) {
    if (!solid(i0, i1, j0, j0 + 1)) break;
    let j1 = j0 + 1;
    while (j1 < gy.length - 1 && solid(i0, i1, j1, j1 + 1)) j1++;
    if (solid(i0 - 1, i1, j0, j1) || solid(i0, i1, j0 - 1, j1) || solid(i0, i1 + 1, j0, j1)) continue;
    found.push({ r: { x0: gx[i0], y0: gy[j0], x1: gx[i1], y1: gy[j1] }, cells: [i0, i1, j0, j1] });
  }
  const size = (r: Rect) => (r.x1 - r.x0) * (r.y1 - r.y0), done = new Set<number>(), rects: Rect[] = [];
  // Do maior para o menor, só entra o retângulo que cobre algo novo.
  for (const { r, cells: [i0, i1, j0, j1] } of found.sort((a, b) => size(b.r) - size(a.r))) {
    let fresh = false;
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) { const k = i * 100 + j; if (!done.has(k)) { done.add(k); fresh = true; } }
    if (fresh) rects.push(r);
  }
  return rects.length ? { rects, exact } : { rects: [box], exact: false };
}
