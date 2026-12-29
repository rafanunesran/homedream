import type { Floor, Opening, Pt, Wall } from './types';
import { uid } from './types';

/** Espessura da laje entre os andares, em cm. */
export const SLAB = 15;
export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const same = (a: Pt, b: Pt, eps = 0.5) => Math.abs(a.x - b.x) < eps && Math.abs(a.y - b.y) < eps;
export const wallLen = (w: Wall) => dist(w.a, w.b);
const cross = (a: Pt, b: Pt) => a.x * b.y - a.y * b.x;

export function unit(a: Pt, b: Pt): Pt {
  const l = dist(a, b) || 1;
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
}

/** Projeção de p no segmento ab: parâmetro (0..1), ponto e distância. */
export function project(p: Pt, a: Pt, b: Pt) {
  const d = sub(b, a);
  const l2 = d.x * d.x + d.y * d.y;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / l2)) : 0;
  const q = lerp(a, b, t);
  return { t, q, d: dist(p, q) };
}

/** O ponto está no corpo da parede (e não numa das pontas)? */
export function onBody(p: Pt, w: Wall, eps = 1) {
  return !same(p, w.a) && !same(p, w.b) && project(p, w.a, w.b).d < eps;
}

export function signedArea(poly: Pt[]) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) s += cross(poly[i], poly[(i + 1) % poly.length]);
  return s / 2;
}

export function inside(p: Pt, poly: Pt[]) {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
}

/* ---------- Encontro das paredes nas quinas ---------- */

/** Canto esquerdo e direito de uma parede na ponta p, olhando de p para `to`. */
function endCorners(w: Wall, p: Pt, to: Pt, walls: Wall[]) {
  const d = unit(p, to);
  const n = { x: -d.y, y: d.x };
  const h = w.thickness / 2;
  const left = { x: p.x + n.x * h, y: p.y + n.y * h };
  const right = { x: p.x - n.x * h, y: p.y - n.y * h };
  const base = Math.atan2(d.y, d.x);
  let ccw: { ang: number; d: Pt; h: number } | null = null;
  let cw: { ang: number; d: Pt; h: number } | null = null;
  for (const o of walls) {
    if (o.id === w.id) continue;
    const far = same(o.a, p) ? o.b : same(o.b, p) ? o.a : null;
    if (!far) continue;
    const od = unit(p, far);
    let ang = Math.atan2(od.y, od.x) - base;
    while (ang <= 0) ang += Math.PI * 2;
    while (ang > Math.PI * 2) ang -= Math.PI * 2;
    if (!ccw || ang < ccw.ang) ccw = { ang, d: od, h: o.thickness / 2 };
    if (!cw || ang > cw.ang) cw = { ang, d: od, h: o.thickness / 2 };
  }
  const meet = (origin: Pt, o: { d: Pt; h: number }, side: 1 | -1): Pt => {
    const c = cross(d, o.d);
    if (Math.abs(c) < 0.08) return origin;
    const on = { x: -o.d.y, y: o.d.x };
    const q = { x: p.x + on.x * o.h * side, y: p.y + on.y * o.h * side };
    const s = cross(sub(q, origin), o.d) / c;
    if (Math.abs(s) > 4 * Math.max(h, o.h)) return origin;
    return { x: origin.x + d.x * s, y: origin.y + d.y * s };
  };
  return { left: ccw ? meet(left, ccw, -1) : left, right: cw ? meet(right, cw, 1) : right };
}

export interface WallShape { aL: Pt; aR: Pt; bL: Pt; bR: Pt; poly: Pt[] }

export function wallShape(w: Wall, walls: Wall[]): WallShape {
  const A = endCorners(w, w.a, w.b, walls);
  const B = endCorners(w, w.b, w.a, walls);
  // Visto da ponta b, esquerda e direita se invertem.
  return { aL: A.left, aR: A.right, bL: B.right, bR: B.left, poly: [A.right, w.a, A.left, B.right, w.b, B.left] };
}

/* ---------- Cômodos ---------- */

export interface Face { poly: Pt[]; inner: Pt[]; holes: Pt[][]; area: number }

function segCross(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const r = sub(b, a), s = sub(d, c);
  const k = cross(r, s);
  if (Math.abs(k) < 1e-6) return null;
  const t = cross(sub(c, a), s) / k, u = cross(sub(c, a), r) / k;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? lerp(a, b, t) : null;
}

/** Recua o contorno pela meia espessura das paredes, para obter a área útil. */
export function inset(poly: Pt[], half: number[]): Pt[] {
  const n = poly.length;
  return poly.map((p, i) => {
    const prev = (i + n - 1) % n;
    const d1 = unit(poly[prev], p), d2 = unit(p, poly[(i + 1) % n]);
    const p1 = { x: p.x - d1.y * half[prev], y: p.y + d1.x * half[prev] };
    const p2 = { x: p.x - d2.y * half[i], y: p.y + d2.x * half[i] };
    const c = cross(d1, d2);
    if (Math.abs(c) < 0.05) return p2;
    const s = cross(sub(p2, p1), d2) / c;
    return { x: p1.x + d1.x * s, y: p1.y + d1.y * s };
  });
}

export function detectFaces(walls: Wall[]): Face[] {
  const nodes: Pt[] = [];
  const nodeOf = (p: Pt) => {
    const i = nodes.findIndex((q) => same(p, q, 1));
    return i >= 0 ? i : nodes.push({ x: p.x, y: p.y }) - 1;
  };
  walls.forEach((w) => { nodeOf(w.a); nodeOf(w.b); });
  const edges = new Map<string, number>();
  const adj: Set<number>[] = [];
  const key = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);
  for (const w of walls) {
    if (wallLen(w) < 1) continue;
    const cuts: Pt[] = [w.a, w.b];
    for (const o of walls) {
      if (o === w) continue;
      if (onBody(o.a, w)) cuts.push(o.a);
      if (onBody(o.b, w)) cuts.push(o.b);
      const x = segCross(w.a, w.b, o.a, o.b);
      if (x) cuts.push(x);
    }
    const ids = cuts.map((p) => ({ t: project(p, w.a, w.b).t, n: nodeOf(p) })).sort((p, q) => p.t - q.t);
    for (let i = 1; i < ids.length; i++) {
      const a = ids[i - 1].n, b = ids[i].n;
      if (a === b) continue;
      edges.set(key(a, b), Math.max(edges.get(key(a, b)) ?? 0, w.thickness / 2));
      (adj[a] ??= new Set()).add(b);
      (adj[b] ??= new Set()).add(a);
    }
  }
  // Paredes soltas não fecham cômodo.
  const stack = nodes.map((_, i) => i).filter((i) => adj[i]?.size === 1);
  while (stack.length) {
    const i = stack.pop()!;
    if (adj[i].size !== 1) continue;
    const [j] = adj[i];
    adj[i].clear();
    adj[j].delete(i);
    if (adj[j].size === 1) stack.push(j);
  }
  const order = nodes.map((p, i) =>
    [...(adj[i] ?? [])].sort((a, b) =>
      Math.atan2(nodes[a].y - p.y, nodes[a].x - p.x) - Math.atan2(nodes[b].y - p.y, nodes[b].x - p.x)));
  const seen = new Set<string>();
  const faces: Face[] = [];
  const outers: Pt[][] = [];
  for (let s = 0; s < nodes.length; s++) for (const first of order[s]) {
    if (seen.has(`${s}>${first}`)) continue;
    const loop: number[] = [];
    let u = s, v = first;
    while (!seen.has(`${u}>${v}`)) {
      seen.add(`${u}>${v}`);
      loop.push(u);
      const o = order[v];
      const next = o[(o.indexOf(u) + o.length - 1) % o.length];
      u = v; v = next;
    }
    const poly = loop.map((i) => nodes[i]);
    const area = signedArea(poly);
    if (area > 100) {
      const inner = inset(poly, loop.map((a, i) => edges.get(key(a, loop[(i + 1) % loop.length])) ?? 0));
      const net = signedArea(inner);
      faces.push({ poly, inner, holes: [], area: net > 0 && net < area ? net : area });
    } else if (area < -100) outers.push(poly);
  }
  for (const o of outers) {
    let host: Face | null = null;
    for (const f of faces) {
      // O contorno externo de um grupo só é "ilha" se estiver dentro de um cômodo de outro grupo.
      if (o.some((p) => f.poly.includes(p)) || !inside(o[0], f.poly)) continue;
      if (!host || f.area < host.area) host = f;
    }
    if (host) { host.holes.push(o); host.area -= Math.abs(signedArea(o)); }
  }
  return faces;
}

export const inFace = (p: Pt, f: Face) => inside(p, f.poly) && !f.holes.some((h) => inside(p, h));

/** Ponto interno bem afastado das paredes, bom para o rótulo. */
export function interiorPoint(f: Face): Pt {
  const loops = [f.poly, ...f.holes];
  const clear = (p: Pt) => {
    if (!inFace(p, f)) return -1;
    let m = Infinity;
    for (const l of loops) for (let i = 0; i < l.length; i++) m = Math.min(m, project(p, l[i], l[(i + 1) % l.length]).d);
    return m;
  };
  const xs = f.poly.map((p) => p.x), ys = f.poly.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let best = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  let score = clear(best);
  // Tolerância para preferir o centro quando há empate.
  const N = 10;
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
    const p = { x: x0 + ((x1 - x0) * i) / N, y: y0 + ((y1 - y0) * j) / N };
    const c = clear(p);
    if (c > score + 5) { best = p; score = c; }
  }
  return best;
}

/** Mantém a lista de cômodos em dia com as paredes, preservando nome e acabamentos. */
export function syncRooms(floor: Floor) {
  const faces = detectFaces(floor.walls);
  const used = new Set<string>();
  const next = faces.map((f) => {
    const at = interiorPoint(f);
    // Quando dois cômodos viram um, fica o nome do que estava mais perto do novo centro.
    const room = floor.rooms.filter((r) => !used.has(r.id) && inFace(r, f)).sort((a, b) => dist(a, at) - dist(b, at))[0];
    if (room) {
      used.add(room.id);
      if (room.x !== at.x || room.y !== at.y) { room.x = at.x; room.y = at.y; }
      return room;
    }
    return { id: uid(), ...at, name: '', floor: 'madeira' as const, wallColor: '#f4f1ea' };
  });
  let k = 1;
  for (const r of next) if (!r.name) {
    while (next.some((o) => o.name === `Cômodo ${k}`)) k++;
    r.name = `Cômodo ${k}`;
  }
  if (next.length !== floor.rooms.length || next.some((r, i) => r.id !== floor.rooms[i].id)) floor.rooms = next;
}

/** Associa cada cômodo ao seu contorno. */
export function roomFaces(floor: Floor) {
  const faces = detectFaces(floor.walls);
  return floor.rooms.flatMap((room) => {
    const face = faces.find((f) => inFace(room, f));
    return face ? [{ room, face }] : [];
  });
}

/* ---------- Edição de paredes ---------- */

export function clampOpening(o: Opening, wall: Wall) {
  const l = wallLen(wall);
  const m = Math.min(0.5, o.width / 2 / l);
  o.t = Math.max(m, Math.min(1 - m, o.t));
}

/** Cria a parede ab, pulando os trechos que já têm parede. Devolve os ids criados. */
export function addWall(floor: Floor, a: Pt, b: Pt, thickness: number, look: Partial<Wall> = {}): string[] {
  const len = dist(a, b);
  if (len < 5) return [];
  const d = unit(a, b);
  let free: [number, number][] = [[0, len]];
  for (const w of floor.walls) {
    const off = (p: Pt) => Math.abs(cross(d, sub(p, a)));
    if (off(w.a) > 1 || off(w.b) > 1) continue;
    const along = (p: Pt) => (p.x - a.x) * d.x + (p.y - a.y) * d.y;
    const s0 = Math.min(along(w.a), along(w.b)), s1 = Math.max(along(w.a), along(w.b));
    free = free.flatMap(([f0, f1]) => (s1 <= f0 || s0 >= f1 ? [[f0, f1]] : [[f0, s0], [s1, f1]]) as [number, number][])
      .filter(([f0, f1]) => f1 - f0 > 5);
  }
  return free.map(([f0, f1]) => {
    const at = (s: number) => (s === 0 ? { ...a } : s === len ? { ...b } : { x: a.x + d.x * s, y: a.y + d.y * s });
    const w: Wall = { ...look, id: uid(), a: at(f0), b: at(f1), thickness };
    floor.walls.push(w);
    return w.id;
  });
}

/** Aplica novas posições às quinas e leva junto as paredes apoiadas no corpo das que mudaram. */
export function movePoints(floor: Floor, moves: { from: Pt; to: Pt }[]) {
  const touched = floor.walls.filter((w) => moves.some((m) => same(w.a, m.from) || same(w.b, m.from)));
  const hung = touched.flatMap((host) => floor.walls.flatMap((w) => (['a', 'b'] as const)
    .filter((e) => w !== host && onBody(w[e], host) && !moves.some((m) => same(w[e], m.from)))
    .map((e) => ({ w, e, host, at: { ...w[e] } }))));
  const centers = floor.openings.flatMap((o) => {
    const w = floor.walls.find((k) => k.id === o.wallId);
    return w ? [{ o, w, at: lerp(w.a, w.b, o.t) }] : [];
  });
  const changes: { w: Wall; e: 'a' | 'b'; to: Pt }[] = [];
  for (const w of touched) for (const e of ['a', 'b'] as const) {
    const m = moves.find((k) => same(w[e], k.from));
    if (m) changes.push({ w, e, to: m.to });
  }
  changes.forEach(({ w, e, to }) => { w[e] = { x: to.x, y: to.y }; });
  // O que está apoiado na parede fica no lugar quando ela só estica, e acompanha quando ela anda.
  hung.forEach(({ w, e, host, at }) => { w[e] = project(at, host.a, host.b).q; });
  for (const { o, w, at } of centers) if (wallLen(w) > 0) { o.t = project(at, w.a, w.b).t; clampOpening(o, w); }
}

/** Muda o comprimento levando junto as paredes transversais, para o cômodo continuar no esquadro. */
export function resizeWall(floor: Floor, id: string, length: number) {
  const w = floor.walls.find((k) => k.id === id);
  if (!w || length < 10) return;
  pushEnd(floor, id, 'b', length - wallLen(w));
}

/** Estica a parede pela ponta `e`, levando junto as transversais presas nela. */
export function pushEnd(floor: Floor, id: string, e: 'a' | 'b', delta: number) {
  const w = floor.walls.find((k) => k.id === id)!, back = e === 'b' ? w.a : w.b;
  const d = unit(back, w[e]);
  const pts: Pt[] = [w[e]];
  for (let i = 0; i < pts.length; i++) for (const o of floor.walls) {
    if (o.id === id || Math.abs(cross(unit(o.a, o.b), d)) < 0.1) continue;
    const near = same(o.a, pts[i]) || same(o.b, pts[i]) || onBody(pts[i], o);
    if (!near) continue;
    for (const p of [o.a, o.b]) if (!pts.some((q) => same(p, q))) pts.push(p);
  }
  const group = pts.some((p) => same(p, back)) ? [w[e]] : pts;
  movePoints(floor, group.map((p) => ({ from: { ...p }, to: { x: p.x + d.x * delta, y: p.y + d.y * delta } })));
}

/* ---------- Encaixe (snap) ---------- */

export interface Snap { p: Pt; kind: 'quina' | 'parede' | 'alinhado' | 'grade'; guides: [Pt, Pt][] }

export function snapPoint(p: Pt, walls: Wall[], tol: number, from: Pt | null, skip: Pt[] = []): Snap {
  const ends = walls.flatMap((w) => [w.a, w.b]).filter((e) => !skip.some((s) => same(s, e)));
  let best: Pt | null = null, bd = tol;
  for (const e of ends) { const k = dist(e, p); if (k < bd) { bd = k; best = e; } }
  if (best) return { p: { ...best }, kind: 'quina', guides: [] };

  let q = { ...p };
  let axis: Pt | null = null;
  if (from) {
    // Direções múltiplas de 45° a partir do início do traço.
    const l = dist(from, p);
    const step = Math.PI / 4;
    const ang = Math.round(Math.atan2(p.y - from.y, p.x - from.x) / step) * step;
    const cand = { x: from.x + Math.cos(ang) * l, y: from.y + Math.sin(ang) * l };
    if (dist(cand, p) < Math.max(tol, l * 0.1)) { q = cand; axis = { x: Math.cos(ang), y: Math.sin(ang) }; }
  }
  for (const w of walls) {
    if (skip.some((s) => same(s, w.a) || same(s, w.b))) continue;
    if (from && onBody(from, w)) continue;
    const pr = project(q, w.a, w.b);
    if (pr.d > tol) continue;
    if (axis && from) {
      const far = { x: from.x + axis.x * 1e5, y: from.y + axis.y * 1e5 };
      const x = segCross(from, far, w.a, w.b);
      if (x && dist(x, q) < tol * 1.5) return { p: x, kind: 'parede', guides: [] };
    } else return { p: pr.q, kind: 'parede', guides: [] };
  }
  const guides: [Pt, Pt][] = [];
  const free = (v: Pt | null, c: 'x' | 'y') => !v || Math.abs(v[c]) > 0.99;
  let ax: Pt | null = null, ay: Pt | null = null;
  for (const e of ends) {
    if (free(axis, 'x') && Math.abs(e.x - q.x) < tol * 0.7 && (!ax || Math.abs(e.x - q.x) < Math.abs(ax.x - q.x))) ax = e;
    if (free(axis, 'y') && Math.abs(e.y - q.y) < tol * 0.7 && (!ay || Math.abs(e.y - q.y) < Math.abs(ay.y - q.y))) ay = e;
  }
  const g = (v: number) => Math.round(v / 5) * 5;
  if (axis && Math.abs(axis.x) > 0.01 && Math.abs(axis.y) > 0.01 && from) {
    const l = g(dist(from, q));
    return { p: { x: from.x + axis.x * l, y: from.y + axis.y * l }, kind: 'grade', guides };
  }
  const r = {
    x: ax ? ax.x : axis && Math.abs(axis.x) < 0.01 ? from!.x : g(q.x),
    y: ay ? ay.y : axis && Math.abs(axis.y) < 0.01 ? from!.y : g(q.y),
  };
  if (ax) guides.push([ax, r]);
  if (ay) guides.push([ay, r]);
  return { p: r, kind: ax || ay ? 'alinhado' : 'grade', guides };
}

export function nearestWall(p: Pt, walls: Wall[], tol: number) {
  let best: { wall: Wall; t: number; d: number } | null = null;
  for (const wall of walls) {
    const { t, d } = project(p, wall.a, wall.b);
    if (d < tol + wall.thickness / 2 && (!best || d < best.d)) best = { wall, t, d };
  }
  return best;
}

/** Encosta o fundo do móvel na parede mais próxima. */
export function snapItemToWall(p: Pt, depth: number, walls: Wall[], tol = 22) {
  let best: { x: number; y: number; rot: number; gap: number } | null = null;
  for (const w of walls) {
    const pr = project(p, w.a, w.b);
    if (pr.t <= 0 || pr.t >= 1) continue;
    const need = w.thickness / 2 + depth / 2;
    const gap = Math.abs(pr.d - need);
    if (gap > tol || pr.d < 1 || (best && gap >= best.gap)) continue;
    const n = { x: (p.x - pr.q.x) / pr.d, y: (p.y - pr.q.y) / pr.d };
    // Sem rotação, o fundo do móvel aponta para -y.
    const rot = (Math.round((Math.atan2(-n.x, n.y) * 180) / Math.PI) + 360) % 360;
    best = { x: pr.q.x + n.x * need, y: pr.q.y + n.y * need, rot, gap };
  }
  return best;
}
