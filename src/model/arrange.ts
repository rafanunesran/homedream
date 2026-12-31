/** Contas com móveis: distâncias, ajuste ao espaço, alinhar, distribuir e apoiar. */
import type { Floor, Item, Pt, RoofExtra } from './types';
import { uid } from './types';
import { itemDef, partsOf } from './catalog';
import { outline } from './bend';
import { ROOF_TYPES } from './roofTypes';
import { addWall, dist, inside, same, unit, wallShape } from './geometry';

const rad = (deg: number) => (deg * Math.PI) / 180;
export const turn = (p: Pt, deg: number): Pt => {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
};
type Box = Pick<Item, 'x' | 'y' | 'w' | 'd' | 'rot'>;
export const corners = (i: Box): Pt[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
  const p = turn({ x: (a * i.w) / 2, y: (b * i.d) / 2 }, i.rot);
  return { x: i.x + p.x, y: i.y + p.y };
});

/** Retângulos girados se sobrepõem mais que `slack` cm? */
export function overlap(a: Box, b: Box, slack = 0.5) {
  const A = corners(a), B = corners(b);
  for (const r of [a.rot, a.rot + 90, b.rot, b.rot + 90]) {
    const u = turn({ x: 1, y: 0 }, r), on = (l: Pt[]) => l.map((p) => p.x * u.x + p.y * u.y);
    const p = on(A), q = on(B);
    if (Math.min(Math.max(...p), Math.max(...q)) - Math.max(Math.min(...p), Math.min(...q)) <= slack) return false;
  }
  return true;
}

const cross = (a: Pt, b: Pt) => a.x * b.y - a.y * b.x;
function rayHit(o: Pt, d: Pt, poly: Pt[]) {
  let best = Infinity;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], s = { x: b.x - a.x, y: b.y - a.y }, k = cross(d, s);
    if (Math.abs(k) < 1e-9) return;
    const ao = { x: a.x - o.x, y: a.y - o.y }, t = cross(ao, s) / k, u = cross(ao, d) / k;
    if (t > -0.5 && u >= 0 && u <= 1) best = Math.min(best, Math.max(0, t));
  });
  return best;
}

export type Face4 = 'esquerda' | 'direita' | 'fundo' | 'frente';
const DIRS: Record<Face4, Pt> = { esquerda: { x: -1, y: 0 }, direita: { x: 1, y: 0 }, fundo: { x: 0, y: -1 }, frente: { x: 0, y: 1 } };

/** Espaço livre de cada lado do móvel até a parede (ou, com `items`, até outro móvel na mesma altura). */
export function clearance(floor: Floor, item: Item, items = false) {
  const walls = floor.walls.filter((w) => !w.hidden).map((w) => wallShape(w, floor.walls).poly);
  const others = !items ? [] : floor.items.filter((o) => o.id !== item.id && !o.hidden && !itemDef(o.type).under && o.elev < item.elev + item.h && o.elev + o.h > item.elev && !overlap(item, o)).map(corners);
  const out = {} as Record<Face4, { d: number; from: Pt; to: Pt }>;
  for (const [name, dir] of Object.entries(DIRS) as [Face4, Pt][]) {
    const u = turn(dir, item.rot), side = { x: Math.abs(dir.y), y: Math.abs(dir.x) };
    let best = Infinity;
    for (const k of [0, -0.48, 0.48]) {
      const l = turn({ x: (dir.x * item.w) / 2 + side.x * k * item.w, y: (dir.y * item.d) / 2 + side.y * k * item.d }, item.rot);
      for (const poly of [...walls, ...others]) best = Math.min(best, rayHit({ x: item.x + l.x, y: item.y + l.y }, u, poly));
    }
    const l = turn({ x: (dir.x * item.w) / 2, y: (dir.y * item.d) / 2 }, item.rot), from = { x: item.x + l.x, y: item.y + l.y };
    out[name] = { d: best, from, to: { x: from.x + u.x * best, y: from.y + u.y * best } };
  }
  return out;
}

/** Estica o móvel até ocupar o vão livre dos dois lados. Devolve falso se um dos lados não tem limite. */
export function fitItem(floor: Floor, item: Item, axis: 'w' | 'd') {
  const c = clearance(floor, item, true), [a, b] = axis === 'w' ? [c.esquerda.d, c.direita.d] : [c.fundo.d, c.frente.d];
  if (!Number.isFinite(a + b) || item[axis] + a + b > 2000) return false;
  const p = turn(axis === 'w' ? { x: (b - a) / 2, y: 0 } : { x: 0, y: (b - a) / 2 }, item.rot);
  item[axis] = Math.round((item[axis] + a + b) * 10) / 10;
  item.x += p.x; item.y += p.y;
  return true;
}

/** Altura do topo do que está embaixo do móvel (0 = chão). */
export function support(floor: Floor, item: Item) {
  return Math.max(0, ...floor.items.filter((o) => o.id !== item.id && !itemDef(o.type).under && o.w * o.d >= item.w * item.d * 0.9 && inside(item, corners(o))).map((o) => o.elev + o.h).filter((h) => h < 200));
}

const extent = (i: Item) => { const c = outline(i), xs = c.map((p) => p.x), ys = c.map((p) => p.y); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
export type Align = 'esquerda' | 'centroX' | 'direita' | 'topo' | 'centroY' | 'base';
export function align(items: Item[], how: Align) {
  const e = items.map(extent), x0 = Math.min(...e.map((k) => k.x0)), x1 = Math.max(...e.map((k) => k.x1)), y0 = Math.min(...e.map((k) => k.y0)), y1 = Math.max(...e.map((k) => k.y1));
  items.forEach((i, n) => {
    const k = e[n];
    if (how === 'esquerda') i.x += x0 - k.x0;
    if (how === 'direita') i.x += x1 - k.x1;
    if (how === 'centroX') i.x += (x0 + x1 - k.x0 - k.x1) / 2;
    if (how === 'topo') i.y += y0 - k.y0;
    if (how === 'base') i.y += y1 - k.y1;
    if (how === 'centroY') i.y += (y0 + y1 - k.y0 - k.y1) / 2;
  });
}
/** Deixa o mesmo espaço entre os móveis, sem mexer nos das pontas. */
export function distribute(items: Item[], axis: 'x' | 'y') {
  if (items.length < 3) return;
  const lo = axis === 'x' ? 'x0' : 'y0', hi = axis === 'x' ? 'x1' : 'y1';
  const l = items.map((i) => ({ i, e: extent(i) })).sort((a, b) => a.e[lo] - b.e[lo]);
  const free = l.at(-1)!.e[hi] - l[0].e[lo] - l.reduce((s, k) => s + k.e[hi] - k.e[lo], 0), gap = free / (l.length - 1);
  let at = l[0].e[lo];
  for (const { i, e } of l) { i[axis] += at - e[lo]; at += e[hi] - e[lo] + gap; }
}

/** Gira ou espelha o andar inteiro em torno do centro. */
/** Escadas e rampas de subir, que têm lado e sentido. */
export const climbs = (i: Pick<Item, 'type'>) => itemDef(i.type).group === 'Estrutura' && /^(escada|rampa)/.test(i.type) && i.type !== 'escadaMarinheiro';
/** Espelha no lugar: troca a esquerda pela direita ou o começo da subida pelo fim. */
export function mirrorItem(i: Item, how: 'lados' | 'subida') {
  i.flip = !i.flip || undefined;
  if (how === 'subida') i.rot = (i.rot + 180) % 360;
}
/** Falso quando os dois lados são iguais e espelhar não mudaria nada. */
export function hasSides(i: Item) {
  const key = (flip?: boolean) => partsOf({ ...i, flip }).map((p) => [p.s, p.c, p.tilt ?? 0, p.r ?? 0, p.x, p.y, p.z, p.w, p.d, p.h].map((v) => (typeof v === 'number' ? Math.round(v * 10) + 0 : v)).join()).sort().join('|');
  return key() !== key(true);
}

const turner = (how: 'girar' | 'espelhar', c: Pt) => (p: Pt): Pt => (how === 'girar' ? { x: c.x - (p.y - c.y), y: c.y + (p.x - c.x) } : { x: 2 * c.x - p.x, y: p.y });
/** Leva junto as peças que estão sobre o telhado do andar girado ou espelhado. */
export const transformPieces = (l: RoofExtra[], how: 'girar' | 'espelhar', c: Pt) => l.forEach((e) => Object.assign(e, turner(how, c)(e)));
export function transformFloor(f: Floor, how: 'girar' | 'espelhar', c: Pt) {
  const go = turner(how, c);
  const at = <T extends Pt>(p: T) => Object.assign(p, go(p));
  for (const w of f.walls) {
    w.a = go(w.a); w.b = go(w.b);
    if (how === 'espelhar') [w.colorA, w.colorB] = [w.colorB, w.colorA];
  }
  if (how === 'espelhar') for (const o of f.openings) { o.flipSide = !o.flipSide; }
  for (const i of f.items) {
    at(i);
    if (how === 'girar') i.rot = (i.rot + 90) % 360; else { i.rot = (360 - i.rot) % 360; i.flip = !i.flip; if (i.bend) i.bend = i.bend.map((b) => ({ at: -b.at, turn: b.turn })); }
  }
  f.rooms.forEach(at); f.labels?.forEach(at); f.notes?.forEach(at);
  for (const k of [...(f.lines ?? []), ...(f.areas ?? [])]) k.pts = k.pts.map(go);
  for (const k of f.lines ?? []) if (k.vent) k.vent = go(k.vent);
  for (const d of f.dims ?? []) { d.a = go(d.a); d.b = go(d.b); if (how === 'espelhar') d.off = -d.off; }
  if (f.roof) {
    // A cumeeira segue o lado comprido, que gira junto com a casa. Só na casa quadrada é preciso trocar a direção.
    const X = f.walls.flatMap((w) => [w.a.x, w.b.x]), Y = f.walls.flatMap((w) => [w.a.y, w.b.y]), W = Math.max(...X) - Math.min(...X), D = Math.max(...Y) - Math.min(...Y), square = Math.abs(W - D) < 1, along = f.roof.turn ? W < D : W >= D || square, side = ROOF_TYPES[f.roof.kind].flip;
    const now = how === 'girar' && square ? !along : along;
    if (how === 'girar' && square) f.roof.turn = !f.roof.turn;
    if (side === 'v' ? !now : side === 'u' && now) f.roof.flip = !f.roof.flip;
  }
  if (f.backdrop) {
    at(f.backdrop);
    if (how === 'girar') f.backdrop.rot = (f.backdrop.rot + 90) % 360;
    else { f.backdrop.rot = (360 - f.backdrop.rot) % 360; f.backdrop.flip = !f.backdrop.flip; }
  }
}

/** Troca uma parede reta por trechos que formam um arco com a flecha dada (cm). Zero volta a ser reta. */
export function arcPoints(a: Pt, b: Pt, sag: number, n = 16): Pt[] {
  const L = Math.hypot(b.x - a.x, b.y - a.y), s = Math.max(-L / 2, Math.min(L / 2, sag));
  if (Math.abs(s) < 1) return [a, b];
  const d = unit(a, b), nrm = { x: -d.y, y: d.x }, r = (L * L / 4 + s * s) / (2 * Math.abs(s)), half = Math.asin(Math.min(1, L / 2 / r)), k = Math.sign(s);
  return Array.from({ length: n + 1 }, (_, i) => {
    if (i === 0) return { ...a };
    if (i === n) return { ...b };
    const t = -half + (2 * half * i) / n, u = L / 2 + r * Math.sin(t), v = (r * Math.cos(t) - r * Math.cos(half)) * k;
    return { x: a.x + d.x * u + nrm.x * v, y: a.y + d.y * u + nrm.y * v };
  });
}

/** Pontas e flecha de uma parede, reta ou curva. */
export function wallCurve(f: Floor, id: string) {
  const w = f.walls.find((k) => k.id === id)!, parts = w.arc ? f.walls.filter((k) => k.arc === w.arc) : [w];
  const pts = parts.flatMap((k) => [k.a, k.b]), ends = pts.filter((p) => pts.filter((q) => same(p, q)).length === 1);
  const [a, b] = ends.length === 2 ? ends : [w.a, w.b], d = unit(a, b);
  const sag = pts.map((p) => (p.x - a.x) * -d.y + (p.y - a.y) * d.x).reduce((m, v) => (Math.abs(v) > Math.abs(m) ? v : m), 0);
  return { parts, a, b, sag: Math.round(sag), length: dist(a, b) };
}
/** Curva ou endireita a parede. Portas e janelas dela só cabem em trecho reto, então saem. */
export function curveWall(f: Floor, id: string, sag: number): string | undefined {
  const { parts, a, b } = wallCurve(f, id), gone = new Set(parts.map((k) => k.id)), { id: _i, a: _a, b: _b, thickness, arc: _r, ...look } = parts[0];
  f.walls = f.walls.filter((w) => !gone.has(w.id));
  f.openings = f.openings.filter((o) => !gone.has(o.wallId));
  const pts = arcPoints({ ...a }, { ...b }, sag), arc = pts.length > 2 ? uid() : undefined;
  return pts.slice(1).flatMap((p, i) => addWall(f, pts[i], p, thickness, { ...look, ...(arc ? { arc } : {}) }))[0];
}

/** Repete os móveis em fila ou em roda. Devolve só as cópias; `step` é a distância entre centros. */
export function repeatItems(items: Item[], how: { kind: 'fila'; n: number; rows: number; dx: number; dy: number } | { kind: 'roda'; n: number; r: number }): Item[] {
  if (!items.length) return [];
  const c = { x: items.reduce((s, i) => s + i.x, 0) / items.length, y: items.reduce((s, i) => s + i.y, 0) / items.length }, base = items[0].rot;
  const copy = (move: (i: Item) => Partial<Item>) => { const groups = new Map<string, string>(); return items.map((i) => ({ ...structuredClone(i), ...move(i), id: uid(), group: i.group && (groups.get(i.group) ?? groups.set(i.group, uid()).get(i.group)!) })); };
  const out: Item[] = [];
  if (how.kind === 'fila') {
    for (let j = 0; j < how.rows; j++) for (let k = 0; k < how.n; k++) {
      if (!j && !k) continue;
      const by = turn({ x: how.dx * k, y: how.dy * j }, base);
      out.push(...copy((i) => ({ x: i.x + by.x, y: i.y + by.y })));
    }
    return out;
  }
  // O centro da roda fica à frente do primeiro, que não sai do lugar.
  const f = turn({ x: 0, y: how.r }, base), o = { x: c.x + f.x, y: c.y + f.y };
  for (let k = 1; k < how.n; k++) {
    const a = (360 / how.n) * k;
    out.push(...copy((i) => { const p = turn({ x: i.x - o.x, y: i.y - o.y }, a); return { x: o.x + p.x, y: o.y + p.y, rot: (i.rot + a) % 360 }; }));
  }
  return out;
}
