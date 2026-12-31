/** Telhado sobre o contorno dos cômodos cobertos. */
import { ROOF_PARTS, type RoofDef } from './roofParts';
import type { Floor, Pt, Roof, RoofExtra, RoofExtraKind } from './types';
import { ROOF_TYPES, shapeOf, type Deco, type Face3, type Made } from './roofTypes';
import { inset, inside, signedArea } from './geometry';
import { turn } from './arrange';
import { stairHoles } from './stairwell';
import { blocks, cross, grow, minus, openings, pts, roofArea, turnPt, within, areaOf, type MultiPolygon, type Rect } from './roofArea';

export type P3 = [number, number, number];
export type { Face3 };
export interface RoofShape { top: Face3[]; gable: P3[][]; deco: Deco[]; rise: number }

/** Quanto a parede da empena fica para fora do eixo das paredes. */
const WALL = 10;
/** Subida máxima de um telhado encostado no andar de cima, para não tapar as janelas dele. */
const LEAN = 100;

export const coverRects = (floor: Floor): Rect[] => blocks(roofArea(floor).area).flatMap((b) => b.rects);

const flat = (f: P3[]): Pt[] => f.map((p) => ({ x: p[0], y: p[2] }));
/** Altura e subida do plano de uma face. */
function planeOf(f: Face3) {
  const l = f.base ?? f, a = l[0], b = l[1], c = l.at(-1)!, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (Math.abs(n[1]) < 1e-6) return null;
  const gx = -n[0] / n[1], gy = -n[2] / n[1];
  return { gx, gy, z: (x: number, y: number) => a[1] + gx * (x - a[0]) + gy * (y - a[2]) };
}
export const onFace = (p: Pt, f: Face3) => inside(p, flat(f)) && !f.holes?.some((h) => inside(p, flat(h)));

const plan = (f: Face3): MultiPolygon => [[f, ...(f.holes ?? [])].map((l) => [...l, l[0]].map((p): [number, number] => [p[0], p[2]]))];
/** Recorta a face pelo contorno. Sem nada a tirar, ela volta como estava. */
function trim(f: Face3, zone: MultiPolygon): Face3[] {
  const all = plan(f), kept = cross(all, zone), k = planeOf(f);
  if (!k || areaOf(all) - areaOf(kept) < 2) return [f];
  return kept.map((p) => { const [out, ...holes] = p.map((r) => pts(r).map((q): P3 => [q.x, k.z(q.x, q.y), q.y])), face: Face3 = out; face.base = f.base ?? f; if (holes.length) face.holes = holes; if (f.curve) face.curve = true; return face; });
}
/** Tira da face os contornos dados, vistos de cima. Serve para furo que passa por mais de uma face. */
export const punch = (f: Face3, holes: Pt[][]) => trim(f, minus(plan(f), holes.map((l) => [[...l, l[0]].map((p): [number, number] => [p.x, p.y])])));

/** Valores de t em que o trecho de a até b cruza os lados dos contornos. */
const crossings = (a: Pt, b: Pt, loops: Pt[][]) => {
  const dx = b.x - a.x, dy = b.y - a.y, out: number[] = [];
  for (const l of loops) l.forEach((p, i) => {
    const q = l[(i + 1) % l.length], ex = q.x - p.x, ey = q.y - p.y, k = dx * ey - dy * ex;
    if (Math.abs(k) < 1e-6) return;
    const t = ((p.x - a.x) * ey - (p.y - a.y) * ex) / k, u = ((p.x - a.x) * dy - (p.y - a.y) * dx) / k;
    if (t > 0 && t < 1 && u >= -1e-6 && u <= 1 + 1e-6) out.push(t);
  });
  return out;
};
const cutsOf = (t: number[]) => [0, ...t, 1].sort((a, b) => a - b).filter((v, i, l) => !i || v - l[i - 1] > 1e-5);
const loopsOf = (m: MultiPolygon) => m.flat().map(pts);

/** Partes da empena que ficam dentro do contorno. A empena é um plano em pé. */
function trimGable(g: P3[], zone: MultiPolygon): P3[][] {
  const f = flat(g), a = f[0], b = f.reduce((p, q) => (Math.hypot(q.x - a.x, q.y - a.y) > Math.hypot(p.x - a.x, p.y - a.y) ? q : p)), d = { x: b.x - a.x, y: b.y - a.y }, L2 = d.x * d.x + d.y * d.y;
  const cuts = cutsOf(crossings(a, b, loopsOf(zone))), at = (p: P3) => ((p[0] - a.x) * d.x + (p[2] - a.y) * d.y) / L2, out: P3[][] = [];
  const half = (l: P3[], t: number, s: number) => l.flatMap((p, i) => { const q = l[(i + 1) % l.length], u = (at(p) - t) * s, v = (at(q) - t) * s, k = u / (u - v), mid: P3 = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]; return [...(u >= 0 ? [p] : []), ...(u >= 0 !== v >= 0 ? [mid] : [])]; });
  for (let i = 1; i < cuts.length; i++) {
    const t = (cuts[i] + cuts[i - 1]) / 2;
    if (!within({ x: a.x + d.x * t, y: a.y + d.y * t }, zone)) continue;
    const part = half(half(g, cuts[i - 1], 1), cuts[i], -1);
    if (part.length > 2) out.push(part);
  }
  return out;
}

/** Sobe a parede pelo contorno até encostar no telhado. */
function skirt(zone: MultiPolygon, top: Face3[]): P3[][] {
  const planes = top.flatMap((f) => { const k = planeOf(f); return k ? [{ f, k }] : []; }), loops = top.flatMap((f) => [flat(f), ...(f.holes ?? []).map(flat)]), out: P3[][] = [];
  for (const l of loopsOf(zone)) l.forEach((a, i) => {
    const b = l[(i + 1) % l.length], at = (t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }), cuts = cutsOf(crossings(a, b, loops));
    for (let n = 1; n < cuts.length; n++) {
      const t0 = cuts[n - 1], t1 = cuts[n], on = planes.filter(({ f }) => onFace(at((t0 + t1) / 2), f)), h = (k: number, t: number) => { const p = at(t); return on[k].k.z(p.x, p.y); };
      if (!on.length) continue;
      // Onde duas águas se cruzam, vale a de cima.
      const meet: number[] = [];
      for (let p = 0; p < on.length; p++) for (let q = p + 1; q < on.length; q++) { const u = h(p, t0) - h(q, t0), v = h(p, t1) - h(q, t1); if (u * v < 0) meet.push(t0 + ((t1 - t0) * u) / (u - v)); }
      const steps = [t0, ...meet.sort((p, q) => p - q), t1];
      for (let s = 1; s < steps.length; s++) {
        const m = (steps[s] + steps[s - 1]) / 2, best = on.reduce((x, _, y) => (h(y, m) > h(x, m) ? y : x), 0), p = at(steps[s - 1]), q = at(steps[s]), za = Math.max(0, h(best, steps[s - 1])), zb = Math.max(0, h(best, steps[s]));
        if (za > 0.5 || zb > 0.5) out.push([[p.x, 0, p.y], [q.x, 0, q.y], [q.x, zb, q.y], [p.x, za, p.y]]);
      }
    }
  });
  return out;
}

const sameRoof = (a: Roof, b: Roof) => a.kind === b.kind && a.pitch === b.pitch && a.over === b.over && a.turn === b.turn && !a.flip === !b.flip && (a.kind !== 'embutido' || a.parapet === b.parapet);
const memo = new WeakMap<Floor, { roof: Roof; over: Floor[]; made: RoofShape }>();
/** Faces do telhado e das empenas de um andar. Pontos [x, altura, y] em cm, a partir do topo das paredes. `over` são os andares de cima. */
export function roofFaces(floor: Floor, roof: Roof, over: Floor[] = []): RoofShape {
  const old = memo.get(floor);
  // As peças não mudam a forma do telhado.
  if (old && sameRoof(old.roof, roof) && old.over.length === over.length && old.over.every((f, i) => f === over[i])) return old.made;
  const made = shape(floor, roof, over);
  // Só guarda o que não muda mais: o projeto fica congelado depois de cada edição.
  if ([floor, roof, ...over].every(Object.isFrozen)) memo.set(floor, { roof, over, made });
  return made;
}

function shape(floor: Floor, given: Roof, over: Floor[]): RoofShape {
  // O embutido é um telhado baixo de duas águas, sem beiral, atrás de uma mureta.
  const hidden = given.kind === 'embutido', roof: Roof = hidden ? { ...given, kind: 'duas', over: 0, pitch: Math.min(given.pitch, 15) } : given;
  const top: Face3[] = [], gable: P3[][] = [], deco: Deco[] = [], k = Math.tan((roof.pitch * Math.PI) / 180), o = roof.over;
  const { area, above, bare } = roofArea(floor, over), upper = grow(above, 7), open = openings(bare, WALL + o, area), touched = !!above.length || !!bare.length;
  let rise = 0;
  const keep = (m: MultiPolygon) => minus(minus(m, upper), open);
  for (const b of blocks(area)) {
    const zone = keep(grow(b.area, WALL + o)), walls = minus(grow(b.area, WALL), upper);
    if (roof.kind === 'plana') {
      rise = Math.max(rise, 14);
      for (const poly of zone) {
        const X = poly[0].map((p) => p[0]), Y = poly[0].map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
        for (const z of [14, 0]) {
          const [out, ...holes] = poly.map((r) => pts(r).map((p): P3 => [p.x, z, p.y])), f: Face3 = out;
          f.base = [[x0, z, y0], [x1, z, y0], [x1, z, y1], [x0, z, y1]];
          if (holes.length) f.holes = holes;
          top.push(f);
        }
        for (const r of poly) pts(r).forEach((p, i, l) => { const q = l[(i + 1) % l.length]; top.push([[p.x, 0, p.y], [q.x, 0, q.y], [q.x, 14, q.y], [p.x, 14, p.y]]); });
      }
      continue;
    }
    const world = (p: P3): P3 => { const q = turnPt({ x: p[0], y: p[2] }, b.angle); return [q.x, p[1], q.y]; };
    const lean = above.length ? b.rects.map((r) => leanSide(r, above, b.angle)) : [], sheds: { f: Face3; r: number }[] = [], own: Face3[] = [], ends: P3[][] = [], extra: Deco[] = [];
    let peak = 0;
    const whole = ROOF_TYPES[roof.kind].whole && !lean.some((s) => s !== null && s !== undefined);
    const rects = whole ? [{ x0: Math.min(...b.rects.map((r) => r.x0)), y0: Math.min(...b.rects.map((r) => r.y0)), x1: Math.max(...b.rects.map((r) => r.x1)), y1: Math.max(...b.rects.map((r) => r.y1)) }] : b.rects;
    rects.forEach((r, i) => {
      const side = whole ? null : lean[i] ?? null;
      // Numa casa com alas, só a maior ganha as empenas cruzadas.
      const p = pitched(r, roof.kind === 'cruzado' && i ? { ...roof, kind: 'duas' } : roof, k, side);
      peak = Math.max(peak, p.rise);
      for (const f of p.top) { const w: Face3 = f.map(world); if (f.base) w.base = f.base.map(world); if (f.curve) w.curve = true; if (side === null) own.push(w); else sheds.push({ f: w, r: i }); }
      ends.push(...p.gable.map((g) => g.map(world)));
      extra.push(...p.deco.map((d) => ({ ...d, f: d.f.map(world) })));
    });
    // Dois telhados encostados se encontram na quina da casa: cada um vai até a linha em que os dois têm a mesma altura.
    for (const s of sheds) own.push(...sheds.reduce<Face3[]>((l, t) => (t === s ? l : l.flatMap((f) => under(f, t.f))), [s.f]));
    const exact = b.exact && !(whole && b.rects.length > 1), solid = grow(b.area, WALL), inner = hidden ? minus(grow(b.area, 4), upper) : zone;
    // Num dente cortado pelo contorno não sobra lasca solta no ar.
    const loose = (f: Face3) => roof.kind === 'serra' && areaOf(cross(plan(f), solid)) < 50;
    const done = exact && !touched && !hidden ? own : own.flatMap((f) => trim(f, inner)).filter((f) => !loose(f));
    top.push(...done);
    if (hidden) {
      const H = Math.max(peak + 20, given.parapet ?? 0), rim = parapet(walls, H, grow(above, 14));
      rise = Math.max(rise, H);
      gable.push(...rim.gable);
      deco.push(...rim.deco);
      continue;
    }
    rise = Math.max(rise, peak);
    if (exact && !touched) { gable.push(...ends); deco.push(...extra); } else { const edge = minus(grow(b.area, WALL + 0.5), upper); deco.push(...extra.flatMap((d) => trimGable(d.f, edge).map((f) => ({ ...d, f })))); gable.push(...ends.flatMap((g) => trimGable(g, edge)), ...skirt(walls, done)); }
  }
  return { top, gable, deco, rise };
}

/** Mureta em volta do contorno. Onde encosta no andar de cima, a parede dele já fecha o lado. */
function parapet(zone: MultiPolygon, H: number, upper: MultiPolygon): Pick<RoofShape, 'gable' | 'deco'> {
  const gable: P3[][] = [], deco: Deco[] = [], up = (p: Pt, z: number): P3 => [p.x, z, p.y];
  for (const poly of zone) poly.forEach((r, n) => {
    let l = pts(r);
    if (signedArea(l) > 0 !== (n === 0)) l = l.reverse();
    const on = l.map((a, i) => { const b = l[(i + 1) % l.length]; return !within({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, upper); }), q = inset(l, on.map((k) => (k ? 15 : 0)));
    l.forEach((a, i) => {
      const j = (i + 1) % l.length, b = l[j];
      if (!on[i]) return;
      gable.push([up(a, 0), up(b, 0), up(b, H), up(a, H)], [up(q[i], 0), up(q[j], 0), up(q[j], H), up(q[i], H)]);
      deco.push({ m: 'pingadeira', f: [up(a, H), up(b, H), up(q[j], H), up(q[i], H)] });
    });
  });
  return { gable, deco };
}

/** Tira de `f` a parte em que `g` passa por baixo dela. */
function under(f: Face3, g: Face3): Face3[] {
  const p = planeOf(f), q = planeOf(g), both = cross(plan(f), plan(g));
  if (!p || !q || areaOf(both) < 2) return [f];
  const nx = p.gx - q.gx, ny = p.gy - q.gy, L = Math.hypot(nx, ny);
  if (L < 1e-6) return [f];
  // Meio plano em que f fica acima de g, grande o bastante para qualquer casa.
  const d = p.z(0, 0) - q.z(0, 0), u = { x: nx / L, y: ny / L }, c = { x: (-u.x * d) / L, y: (-u.y * d) / L }, B = 1e5, at = (s: number, t: number): [number, number] => [c.x + u.x * s - u.y * t, c.y + u.y * s + u.x * t];
  const high: MultiPolygon = [[[at(0, -B), at(B, -B), at(B, B), at(0, B), at(0, -B)]]];
  return trim(f, minus(plan(f), cross(both, high)));
}

/** Lado do retângulo que encosta no andar de cima: 0 em cima, 1 direita, 2 embaixo, 3 esquerda. */
function leanSide(r: Rect, above: MultiPolygon, angle: number): number | null {
  const mx = (t: number) => r.x0 + (r.x1 - r.x0) * t, my = (t: number) => r.y0 + (r.y1 - r.y0) * t;
  const sides = [(t: number) => ({ x: mx(t), y: r.y0 - 12 }), (t: number) => ({ x: r.x1 + 12, y: my(t) }), (t: number) => ({ x: mx(t), y: r.y1 + 12 }), (t: number) => ({ x: r.x0 - 12, y: my(t) })];
  const share = sides.map((at) => { let n = 0; for (let i = 0; i < 20; i++) n += Number(within(turnPt(at((i + 0.5) / 20), angle), above)); return n / 20; });
  const best = share.reduce((a, v, i) => (v > share[a] + 0.01 ? i : a), 0);
  return share[best] >= 0.3 ? best : null;
}

/** Telhado inclinado sobre um retângulo. `side` encosta o lado alto nesse lado, em uma água só. */
function pitched(r0: Rect, roof: Roof, k: number, side: number | null): Made {
  const top: Face3[] = [], gable: P3[][] = [], deco: Deco[] = [], o = roof.over;
  let rise = 0;
  const r = { x0: r0.x0 - WALL, y0: r0.y0 - WALL, x1: r0.x1 + WALL, y1: r0.y1 + WALL }, w = r.x1 - r.x0, d = r.y1 - r.y0;
  // Trabalha com a cumeeira ao longo de u; no fim, troca os eixos se ela correr em y.
  const alongX = side !== null ? side % 2 === 0 : roof.turn ? w < d : w >= d, flip = side === null && roof.flip ? ROOF_TYPES[roof.kind].flip : undefined, back = side === 0 || side === 3 || flip === 'v';
  const [L, S, u0, v0] = alongX ? [w, d, r.x0, r.y0] : [d, w, r.y0, r.x0];
  const P = (u: number, z: number, v: number): P3 => { const e = back ? S - v : v, a = flip === 'u' ? L - u : u; return alongX ? [u0 + a, z, v0 + e] : [v0 + e, z, u0 + a]; };
  const made = side === null ? shapeOf(roof.kind, { L, S, o, k, P }) : null;
  if (made) return made;
  if (side !== null || roof.kind === 'uma') {
    const h = side === null ? S * k : Math.min(S * k, LEAN), t = h / S;
    // Encostado, ele acaba dentro da parede do andar de cima.
    const e = side === null ? o : -WALL;
    top.push([P(-o, -o * t, -o), P(L + o, -o * t, -o), P(L + o, h + e * t, S + e), P(-o, h + e * t, S + e)]);
    if (side === null) gable.push([P(0, 0, 0), P(0, 0, S), P(0, h, S)], [P(L, 0, 0), P(L, 0, S), P(L, h, S)], [P(0, 0, S), P(L, 0, S), P(L, h, S), P(0, h, S)]);
    return { top, gable, deco, rise: h };
  }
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
  return { top, gable, deco, rise };
}

/** Ponto do telhado acima de (x, y): qual face está por cima, a altura e a direção de subida. */
export function roofAt(top: Face3[], x: number, y: number) {
  let best: { face: Face3; z: number; up: Pt; slope: number } | null = null;
  for (const f of top) {
    const k = planeOf(f);
    if (!k || !onFace({ x, y }, f)) continue;
    const z = k.z(x, y), slope = Math.hypot(k.gx, k.gy);
    if (!best || z > best.z) best = { face: f, z, slope, up: slope > 1e-4 ? { x: k.gx / slope, y: k.gy / slope } : { x: 0, y: -1 } };
  }
  return best;
}

export const ROOF_EXTRAS: Record<RoofExtraKind, RoofDef> = {
  claraboia: { name: 'Claraboia', the: 'a claraboia', set: 'Luz', w: 120, d: 120, h: 12, lies: true, hole: true, size: ['w', 'd'], tags: 'clara boia vidro luz natural zenital' },
  solar: { name: 'Placas solares', the: 'as placas solares', set: 'Energia', w: 330, d: 170, h: 12, lies: true, size: [], tags: 'painel paineis placa solar fotovoltaica energia' },
  aquecedor: { name: 'Aquecedor solar', the: 'o aquecedor solar', set: 'Energia', w: 200, d: 220, h: 50, lies: true, size: ['w', 'd'], tags: 'boiler agua quente placa solar' },
  cupula: { name: 'Claraboia em cúpula', the: 'a claraboia em cúpula', set: 'Luz', w: 100, d: 100, h: 35, lies: true, hole: true, size: ['w', 'd', 'h'], tags: 'clara boia domo acrilico luz natural redonda' },
  janela: { name: 'Janela de telhado', the: 'a janela de telhado', set: 'Luz', w: 80, d: 120, h: 10, lies: true, hole: true, size: ['w', 'd'], tags: 'sotao luz' },
  exaustor: { name: 'Exaustor eólico', the: 'o exaustor', set: 'Ar e fumaça', w: 60, d: 60, h: 65, size: ['w', 'h'], tags: 'ventilacao vento ar quente' },
  chamine: { name: 'Chaminé', the: 'a chaminé', set: 'Ar e fumaça', w: 70, d: 50, h: 110, size: ['w', 'd', 'h'], tags: 'lareira churrasqueira fumaca' },
  caixa: { name: "Caixa d'água", the: "a caixa d'água", set: 'Água', w: 150, d: 150, h: 110, size: ['w', 'h'], tags: 'agua reservatorio' },
  antena: { name: 'Antena parabólica', the: 'a antena', set: 'Antenas', w: 80, d: 80, h: 120, size: ['w', 'h'], tags: 'tv satelite internet' },
  lucarna: { name: 'Lucarna', the: 'a lucarna', set: 'Luz', w: 160, d: 120, h: 130, size: ['w', 'd', 'h'], tags: 'janela sotao agua furtada' },
  ...ROOF_PARTS,
};
export const ROOF_SETS = [...new Set(Object.values(ROOF_EXTRAS).map((k) => k.set))];
export const ROOF_KINDS = Object.keys(ROOF_EXTRAS) as RoofExtraKind[];
/** Medida de uma placa solar comum, em cm. */
export const PANEL = { w: 110, d: 170 };
export const panelGrid = (e: Pick<RoofExtra, 'w' | 'd'>) => ({ cols: Math.max(1, Math.round(e.w / PANEL.w)), rows: Math.max(1, Math.round(e.d / PANEL.d)) });

/** Só as faces de cima, onde dá para apoiar peças. */
export const roofTop = (floor: Floor, roof = floor.roof, over: Floor[] = []): Face3[] => {
  if (!roof) return [];
  const { top } = roofFaces(floor, roof, over);
  return roof.kind === 'plana' ? top.filter((f) => f.every((p) => p[1] === 14)) : top;
};
/** Telhado de um andar: o do último ou o da parte de um andar de baixo que fica para fora. */
export interface RoofLevel { floor: Floor; top: Face3[] }
/** Telhados da casa, do mais alto para o mais baixo. */
export function roofLevels(floors: Floor[]): RoofLevel[] {
  const roof = floors.at(-1)?.roof;
  return roof ? floors.map((floor, i) => ({ floor, top: roofTop(floor, roof, floors.slice(i + 1)) })).filter((l) => l.top.length).reverse() : [];
}
/** Telhado em que a peça está: o escolhido pela pessoa e, se ele não passa mais por ali, o mais alto naquele ponto. */
export const levelOf = (levels: RoofLevel[], e: Pick<RoofExtra, 'x' | 'y' | 'floor'>) => {
  const there = levels.filter((l) => roofAt(l.top, e.x, e.y));
  return there.find((l) => l.floor.id === e.floor) ?? there[0];
};
/** Peças de cada telhado, pelo id do andar. */
export function piecesOf(levels: RoofLevel[], extras: RoofExtra[] = []) {
  const out = new Map<string, RoofExtra[]>(levels.map((l) => [l.floor.id, []]));
  for (const e of extras) { const l = levelOf(levels, e); if (l) out.get(l.floor.id)!.push(e); }
  return out;
}
/** A lucarna precisa de inclinação para existir, e as peças de terraço precisam da laje. */
export const fitsKind = (roof: Roof, kind: RoofExtraKind) => (roof.kind === 'plana' ? kind !== 'lucarna' : !ROOF_EXTRAS[kind].flat);
/** Nome no catálogo, com o aviso de onde a peça vai. */
export const roofLabel = (kind: RoofExtraKind) => ROOF_EXTRAS[kind].name + (ROOF_EXTRAS[kind].flat ? ' (só na laje)' : '');
export const wrongRoof = (kind: RoofExtraKind) => (ROOF_EXTRAS[kind].flat ? `Para colocar ${ROOF_EXTRAS[kind].the}, o telhado precisa ser do tipo Laje. Mude em Tipo.` : `Para colocar ${ROOF_EXTRAS[kind].the}, o telhado precisa ter inclinação. Mude em Tipo.`);

type Spot = NonNullable<ReturnType<typeof roofAt>>;
/** Cantos da peça deitada na água, com folga `more` em volta. */
export function footprint(e: Pick<RoofExtra, 'x' | 'y' | 'w' | 'd' | 'rot'>, at: Pick<Spot, 'z' | 'slope' | 'up'>, more = 0): P3[] {
  const a = (-(e.rot ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), tilt = Math.atan(at.slope), W = e.w / 2 + more, D = e.d / 2 + more;
  return [[-W, -D], [W, -D], [W, D], [-W, D]].map(([x, z]) => {
    const u = c * x + s * z, v = -s * x + c * z, run = v * Math.cos(tilt);
    return [e.x - at.up.y * u - at.up.x * run, at.z - v * Math.sin(tilt), e.y + at.up.x * u - at.up.y * run];
  });
}

/** A peça cabe inteira na mesma água? */
export function fitsRoof(top: Face3[], e: RoofExtra) {
  const at = roofAt(top, e.x, e.y);
  if (!at) return false;
  return !ROOF_EXTRAS[e.kind].lies || footprint(e, at).every((p) => { const k = roofAt(top, p[0], p[2]); return !!k && Math.abs(k.z - p[1]) < (at.face.curve && k.face.curve ? 14 : 2); });
}
/** Lugar mais perto do pedido em que a peça cabe. Sem lugar nenhum, devolve null. */
export function placeOnRoof(top: Face3[], e: RoofExtra): Pt | null {
  if (fitsRoof(top, e)) return { x: e.x, y: e.y };
  for (let r = 10; r <= 600; r += r < 200 ? 10 : 25) for (let k = 0; k < 24; k++) {
    const a = (k * Math.PI) / 12, p = { x: Math.round(e.x + Math.cos(a) * r), y: Math.round(e.y + Math.sin(a) * r) };
    if (fitsRoof(top, { ...e, ...p })) return p;
  }
  return null;
}
/** Outra peça ocupa o mesmo lugar? Compara os contornos vistos de cima. */
export function overlapsRoof(top: Face3[], e: RoofExtra, all: RoofExtra[]) {
  const box = (k: RoofExtra) => { const at = roofAt(top, k.x, k.y); return at && footprint(k, at, -1).map((p) => ({ x: p[0], y: p[2] })); }, a = box(e);
  // Eixos separadores: dois retângulos não se tocam se existe uma direção que os separa.
  const apart = (p: Pt[], q: Pt[]) => p.some((s, i) => { const t = p[(i + 1) % 4], n = { x: t.y - s.y, y: s.x - t.x }, on = (l: Pt[]) => l.map((k) => k.x * n.x + k.y * n.y), P = on(p), Q = on(q); return Math.max(...P) <= Math.min(...Q) || Math.max(...Q) <= Math.min(...P); });
  return !!a && all.some((k) => { if (k.id === e.id) return false; const b = box(k); return !!b && !apart(a, b) && !apart(b, a); });
}
/** Primeiro lugar livre ao lado da peça, para a cópia. */
export function besideOnRoof(top: Face3[], e: RoofExtra, all: RoofExtra[]): Pt | null {
  const at = roofAt(top, e.x, e.y);
  if (!at) return null;
  const turned = Math.round((e.rot ?? 0) / 90) % 2 !== 0, W = turned ? e.d : e.w, D = (turned ? e.w : e.d) * Math.cos(Math.atan(at.slope));
  for (const n of [1, 2, 3, 4]) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const u = i * n * (W + 10), v = j * n * (D + 10), p = { ...e, id: '', x: Math.round(e.x - at.up.y * u - at.up.x * v), y: Math.round(e.y + at.up.x * u - at.up.y * v) };
    if (fitsRoof(top, p) && !overlapsRoof(top, p, all)) return { x: p.x, y: p.y };
  }
  return null;
}
/** Depois de mudar o telhado, traz de volta as peças que ficaram fora do lugar. */
export function settleRoof(floors: Floor[]) {
  const levels = roofLevels(floors);
  for (const e of floors.at(-1)?.roof?.extras ?? []) {
    const own = levelOf(levels, e) ?? levels.find((l) => l.floor.id === e.floor);
    for (const l of own ? [own, ...levels.filter((k) => k !== own)] : levels) {
      const spot = placeOnRoof(l.top, e);
      if (spot) { Object.assign(e, spot, { floor: l.floor.id }); break; }
    }
  }
}

const POINTS = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'];
/** Para que lado a peça olha, já contando o norte da planta. */
export function facing(e: RoofExtra, at: Pick<Spot, 'up' | 'slope'>, north: number) {
  const a = (Math.atan2(-at.up.x, at.up.y) * 180) / Math.PI + (at.slope < 0.01 ? e.rot ?? 0 : 0) - north;
  return POINTS[((Math.round(a / 45) % 8) + 8) % 8];
}
/** Peças que abrem e dão passagem para o telhado. */
export const isAccess = (e: Pick<RoofExtra, 'kind'>) => e.kind === 'alcapao' || e.kind === 'casaEscada';
/** Parede da saída da escada e porta dela, medidas a partir do meio da frente. */
export const HOUSE = { wall: 12, door: (w: number) => ({ x: -w * 0.2, w: Math.min(80, w * 0.45), h: 200 }) };
/** Pontos da planta no desenho da peça, quando ela está numa laje. */
export const onPiece = (e: Pick<RoofExtra, 'x' | 'y' | 'rot'>, x: number, y: number): Pt => { const p = turn({ x, y }, e.rot ?? 0); return { x: e.x + p.x, y: e.y + p.y }; };
/** Furo na laje dentro da saída da escada: só onde a escada do andar precisa dele. */
export function houseHoles(floor: Floor, e: RoofExtra): Pt[][] {
  const W = e.w / 2 - HOUSE.wall, D = e.d / 2 - HOUSE.wall, ring = (l: Pt[]) => [[...l, l[0]].map((p): [number, number] => [p.x, p.y])];
  const room = ring([onPiece(e, -W, -D), onPiece(e, W, -D), onPiece(e, W, D), onPiece(e, -W, D)]);
  return stairHoles(floor).flatMap((h) => cross([ring(h)], [room]).map((p) => pts(p[0]))).filter((l) => l.length > 2);
}
/** Aberturas que as claraboias, o alçapão e a saída da escada fazem no teto embaixo do telhado. */
export const skyHoles = (top: Face3[], extras: RoofExtra[], floor?: Floor): Pt[][] => extras.flatMap((e) => {
  const at = ROOF_EXTRAS[e.kind].hole || e.kind === 'casaEscada' ? roofAt(top, e.x, e.y) : null;
  return !at ? [] : e.kind === 'casaEscada' ? (floor ? houseHoles(floor, e) : []) : [footprint(e, at).map((p) => ({ x: p[0], y: p[2] }))];
});
