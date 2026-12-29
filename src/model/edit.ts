/** Edição direta da planta: arrastar lados, mover, excluir cômodos e dividir paredes. */
import type { Floor, Opening, Pt, Wall, WallPick } from './types';
import { followWalls } from './columns';
import { uid } from './types';
import { addWall, clampOpening, detectFaces, dist, inFace, inside, interiorPoint, lerp, onBody, project, roomFaces, same, signedArea, sub, syncRooms, unit, wallLen, type Face } from './geometry';

export interface Side { a: Pt; b: Pt }
interface Border extends Side { shared: boolean; thickness: number; wall?: Wall }

const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;
const cross = (a: Pt, b: Pt) => a.x * b.y - a.y * b.x;
const normal = (d: Pt): Pt => ({ x: -d.y, y: d.x });
const plus = (p: Pt, v: Pt, k = 1): Pt => ({ x: p.x + v.x * k, y: p.y + v.y * k });
/** Abaixo disto (cerca de 17°) duas paredes contam como continuação uma da outra. */
const STEEP = 0.3;
const MIN_WALL = 20;

/* ---------- Lados do cômodo ---------- */

/** Junta trechos seguidos do contorno que estão na mesma reta e são equivalentes. */
function mergeSides<T extends Side>(sides: T[], alike: (p: T, q: T) => boolean): T[] {
  const joins = (p: T, q: T) => same(p.b, q.a) && dot(unit(p.a, p.b), unit(q.a, q.b)) > 0.9999 && alike(p, q);
  const n = sides.length;
  const first = sides.findIndex((s, i) => !joins(sides[(i + n - 1) % n], s));
  const out: T[] = [];
  for (let i = 0; i < n; i++) {
    const s = sides[(Math.max(0, first) + i) % n], last = out.at(-1);
    if (last && joins(last, s)) last.b = s.b; else out.push({ ...s });
  }
  return out;
}

const loopSides = (poly: Pt[]): Side[] => poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length] }));

/** Lados do cômodo, um por trecho reto. O interior fica à esquerda de a→b (na direção de `normal`). */
export const roomSides = (face: Face): Side[] => mergeSides(loopSides(face.poly), () => true);

function border(floor: Floor, id: string) {
  const faces = detectFaces(floor.walls);
  const room = floor.rooms.find((r) => r.id === id);
  const face = room && faces.find((f) => inFace(room, f));
  if (!face) return null;
  const others = faces.filter((f) => f !== face).flatMap((f) => loopSides(f.poly));
  const raw: Border[] = loopSides(face.poly).map(({ a, b }) => {
    const m = lerp(a, b, 0.5), d = unit(a, b);
    const wall = floor.walls.find((w) => project(m, w.a, w.b).d < 1 && Math.abs(cross(d, unit(w.a, w.b))) < 0.05);
    return { a, b, shared: others.some((s) => same(s.a, b, 1) && same(s.b, a, 1)), thickness: wall?.thickness ?? 15, wall };
  });
  return { face, sides: mergeSides(raw, (p, q) => p.shared === q.shared && p.thickness === q.thickness) };
}

/* ---------- Dividir e encaixar paredes ---------- */

/** Divide a parede nos pontos dados. O primeiro trecho mantém o id. */
function splitAt(floor: Floor, wall: Wall, points: Pt[]) {
  const cuts = points.filter((p) => onBody(p, wall)).map((p) => project(p, wall.a, wall.b)).sort((p, q) => p.t - q.t)
    .filter((p, i, all) => !i || dist(p.q, all[i - 1].q) > 1);
  if (!cuts.length) return;
  const len = wallLen(wall), marks = [0, ...cuts.map((c) => c.t), 1], ends = [wall.a, ...cuts.map((c) => c.q), wall.b];
  const pieces = marks.slice(1).map((_, i) => (i ? { ...wall, id: uid(), a: { ...ends[i] }, b: { ...ends[i + 1] } } : wall));
  wall.b = { ...ends[1] };
  floor.walls.push(...pieces.slice(1));
  for (const o of floor.openings) if (o.wallId === wall.id) {
    const i = Math.max(0, marks.findLastIndex((m, k) => k < pieces.length && m <= o.t));
    o.t = ((o.t - marks[i]) * len) / wallLen(pieces[i]);
    o.wallId = pieces[i].id;
    clampOpening(o, pieces[i]);
  }
}

/** Corta a parede no ponto `t` (0 a 1), para cada parte ter altura, cor ou situação própria. */
export function cutWall(floor: Floor, id: string, t: number) {
  const w = floor.walls.find((k) => k.id === id);
  if (w) splitAt(floor, w, [lerp(w.a, w.b, t)]);
}

/** Pontos em que outras paredes encontram o corpo desta. */
export const junctions = (floor: Floor, wall: Wall) => floor.walls.flatMap((w) => (w === wall ? [] : [w.a, w.b])).filter((p) => onBody(p, wall));

export function splitWall(floor: Floor, id: string) {
  const w = floor.walls.find((k) => k.id === id);
  if (w) splitAt(floor, w, junctions(floor, w));
}

/** Separa, das paredes compridas, o trecho ab. Devolve as paredes que formam esse trecho. */
export function isolate(floor: Floor, a: Pt, b: Pt): Wall[] {
  for (const w of along(floor, a, b)) splitAt(floor, w, [a, b]);
  return along(floor, a, b);
}

/** Paredes que têm algum pedaço no trecho ab. */
function along(floor: Floor, a: Pt, b: Pt): Wall[] {
  const d = unit(a, b), len = dist(a, b);
  return floor.walls.filter((w) => {
    if (Math.abs(cross(d, sub(w.a, a))) > 1 || Math.abs(cross(d, sub(w.b, a))) > 1) return false;
    const s = [dot(d, sub(w.a, a)), dot(d, sub(w.b, a))];
    return Math.min(len, Math.max(...s)) - Math.max(0, Math.min(...s)) > 1;
  });
}

/* ---------- Parede inteira ou trecho ---------- */

/** A reta de que a parede faz parte, e o pedaço dela entre as paredes que a cruzam em volta de `at`. */
export function wallRuns(floor: Floor, wall: Wall, at: Pt): { reta: Side; trecho: Side } {
  const o = wall.a, d = unit(wall.a, wall.b), s = (p: Pt) => dot(d, sub(p, o)), away = (p: Pt) => cross(d, sub(p, o));
  if (wall.arc) return { reta: wall, trecho: wall };
  const inLine = (w: Wall) => Math.abs(away(w.a)) < 1 && Math.abs(away(w.b)) < 1;
  const spans = floor.walls.filter((w) => !w.arc && !w.hidden === !wall.hidden && inLine(w)).map((w) => [Math.min(s(w.a), s(w.b)), Math.max(s(w.a), s(w.b))]);
  let lo = 0, hi = wallLen(wall);
  for (let grew = true; grew;) {
    grew = false;
    for (const [x, y] of spans) if (x <= hi + 1 && y >= lo - 1 && (x < lo - 0.01 || y > hi + 0.01)) { lo = Math.min(lo, x); hi = Math.max(hi, y); grew = true; }
  }
  const here = Math.max(lo, Math.min(hi, s(at)));
  let from = lo, to = hi;
  for (const w of floor.walls) {
    if (w.hidden || inLine(w)) continue;
    const p = away(w.a), q = away(w.b);
    // Só conta quem encosta na reta ou passa por ela.
    const x = Math.abs(p) < 1 ? s(w.a) : Math.abs(q) < 1 ? s(w.b) : p * q < 0 ? s(lerp(w.a, w.b, p / (p - q))) : null;
    if (x === null || x < lo + 1 || x > hi - 1) continue;
    if (x <= here) from = Math.max(from, x); else to = Math.min(to, x);
  }
  const point = (k: number) => plus(o, d, k);
  return { reta: { a: point(lo), b: point(hi) }, trecho: { a: point(from), b: point(to) } };
}

export interface Chosen extends Side {
  /** Parede em que a pessoa tocou, e todas as que têm algum pedaço escolhido. */
  wall: Wall; walls: Wall[];
  /** A escolha é exatamente uma parede do desenho, que aceita também curva, corte e comprimento. */
  exact: boolean;
  /** Só um pedaço de alguma parede está escolhido: ela é dividida ao editar. */
  partial: boolean;
  now: 'reta' | 'trecho' | null;
  /** Nenhuma parede cruza: a reta e o trecho são a mesma coisa. */
  plain: boolean;
}

/** O que está escolhido, calculado das paredes de agora, para valer também depois de arrastar ou dividir. */
export function chosenWalls(floor: Floor, id: string, pick?: WallPick): Chosen | null {
  const near = (w: Wall) => !!pick && project(pick.at, w.a, w.b).d < 2;
  const own = floor.walls.find((w) => w.id === id);
  const wall = own && (!pick || near(own)) ? own : floor.walls.filter(near).sort((p, q) => project(pick!.at, p.a, p.b).d - project(pick!.at, q.a, q.b).d)[0] ?? own;
  if (!wall) return null;
  const runs = wallRuns(floor, wall, pick && near(wall) ? pick.at : lerp(wall.a, wall.b, 0.5));
  const alike = (p: Side, q: Side) => (same(p.a, q.a, 1) && same(p.b, q.b, 1)) || (same(p.a, q.b, 1) && same(p.b, q.a, 1));
  const plain = alike(runs.reta, runs.trecho);
  const { a, b } = pick?.mode ? runs[pick.mode] : wall;
  const walls = wall.arc ? floor.walls.filter((w) => w.arc === wall.arc) : pick?.mode ? along(floor, a, b) : [wall];
  const whole = walls.reduce((l, w) => l + wallLen(w), 0), partial = !wall.arc && whole > dist(a, b) + 1;
  const now = pick?.mode ?? (alike(wall, runs.reta) ? 'reta' : alike(wall, runs.trecho) ? 'trecho' : null);
  return { a, b, wall, walls, exact: !!wall.arc || (walls.length === 1 && !partial), partial, now, plain };
}

/** Deixa o que está escolhido em paredes separadas do resto, prontas para editar. */
export function takeChosen(floor: Floor, id: string, pick?: WallPick): Wall[] {
  const c = chosenWalls(floor, id, pick);
  return !c ? [] : c.partial ? isolate(floor, c.a, c.b) : c.walls;
}

/** Prende a porta ou janela à parede que passa por `at`; some se não houver parede ou se o lugar já estiver ocupado. */
function attach(floor: Floor, o: Opening, at: Pt, dir: Pt) {
  floor.openings = floor.openings.filter((k) => k !== o);
  const wall = floor.walls.find((w) => project(at, w.a, w.b).d < 1.5 && Math.abs(cross(dir, unit(w.a, w.b))) < 0.05);
  if (!wall) return;
  const taken = floor.openings.some((k) => k.wallId === wall.id && dist(lerp(wall.a, wall.b, k.t), at) < (k.width + o.width) / 2);
  if (taken) return;
  if (dot(dir, unit(wall.a, wall.b)) < 0) { o.flipSide = !o.flipSide; o.flipHinge = !o.flipHinge; }
  o.wallId = wall.id;
  o.t = project(at, wall.a, wall.b).t;
  clampOpening(o, wall);
  floor.openings.push(o);
}

/** Tira de uma parede os trechos que ficaram por cima de outra. */
function dropOverlap(floor: Floor, wall: Wall) {
  const d = unit(wall.a, wall.b), len = wallLen(wall);
  const over = floor.walls.some((w) => {
    if (w === wall || Math.abs(cross(d, sub(w.a, wall.a))) > 1 || Math.abs(cross(d, sub(w.b, wall.a))) > 1) return false;
    const s = [dot(d, sub(w.a, wall.a)), dot(d, sub(w.b, wall.a))];
    return Math.min(len, Math.max(...s)) - Math.max(0, Math.min(...s)) > 1;
  });
  if (!over) return;
  const mine = floor.openings.filter((o) => o.wallId === wall.id).map((o) => ({ o, at: lerp(wall.a, wall.b, o.t) }));
  floor.walls = floor.walls.filter((w) => w !== wall);
  const [id] = addWall(floor, wall.a, wall.b, wall.thickness, wall);
  const piece = floor.walls.find((w) => w.id === id);
  if (piece) piece.id = wall.id;
  for (const { o, at } of mine) attach(floor, o, at, d);
}

function removeWalls(floor: Floor, walls: Wall[]) {
  const ids = new Set(walls.map((w) => w.id));
  floor.walls = floor.walls.filter((w) => !ids.has(w.id));
  floor.openings = floor.openings.filter((o) => !ids.has(o.wallId));
}

/* ---------- Arrastar um lado ---------- */

/**
 * Leva o trecho ab `off` cm na direção de `normal`. As paredes transversais esticam ou encolhem;
 * as que seguem na mesma reta ficam onde estão, ligadas por um pedaço novo se for preciso.
 * Devolve quanto andou de fato, porque uma parede não encolhe até sumir.
 */
export function dragSide(floor: Floor, a: Pt, b: Pt, off: number): number {
  a = { ...a }; b = { ...b };
  const faces = roomFaces(floor);
  const moving = isolate(floor, a, b);
  if (!moving.length) return 0;
  const d = unit(a, b), n = normal(d), len = dist(a, b);
  const on = (p: Pt) => { const s = dot(d, sub(p, a)); return Math.abs(cross(d, sub(p, a))) < 1 && s > -1 && s < len + 1; };
  const rest = floor.walls.filter((w) => !moving.includes(w));
  const steep = (w: Wall) => Math.abs(dot(unit(w.a, w.b), n));
  const crossing = (p: Pt) => rest.filter((w) => steep(w) > STEEP && project(p, w.a, w.b).d < 1);
  const kept = (p: Pt) => rest.some((w) => steep(w) <= STEEP && (same(w.a, p, 1) || same(w.b, p, 1)));
  /** Quanto o ponto anda por cm de arraste, seguindo a parede transversal mais reta que passa por ele. */
  const slide = (p: Pt): Pt => {
    const lead = crossing(p).sort((v, w) => steep(w) - steep(v))[0];
    if (!lead) return n;
    const u = unit(lead.a, lead.b), k = dot(u, n);
    return { x: u.x / k, y: u.y / k };
  };

  const points: { p: Pt; by: Pt; kept: boolean; walls: Wall[] }[] = [];
  for (const p of [...moving.flatMap((w) => [w.a, w.b]), ...rest.filter((w) => steep(w) > STEEP).flatMap((w) => [w.a, w.b]).filter(on)])
    if (!points.some((q) => same(q.p, p, 1))) points.push({ p: { ...p }, by: slide(p), kept: kept(p), walls: crossing(p) });

  let lo = -Infinity, hi = Infinity;
  for (const q of points) for (const w of q.walls) {
    const ending = same(w.a, q.p, 1) || same(w.b, q.p, 1);
    const need = ending && !q.kept ? floor.openings.filter((o) => o.wallId === w.id).reduce((s, o) => s + o.width + 10, 0) : 0;
    for (const e of [w.a, w.b]) {
      const k = dot(sub(e, q.p), n);
      if (Math.abs(k) < 1) continue;
      const room = Math.max(0, Math.abs(k) - Math.max(MIN_WALL, need));
      if (k > 0) hi = Math.min(hi, room); else lo = Math.max(lo, -room);
    }
  }
  off = Math.max(lo, Math.min(hi, off));
  if (Math.abs(off) < 0.01) return 0;

  // O ponto de cada cômodo vizinho vai para dentro do novo contorno, para o nome e o piso não se perderem.
  const shift = (loop: Pt[]) => (loopSides(loop).some((s) => on(s.a) && on(s.b)) ? loop.map((p) => (on(p) ? plus(p, slide(p), off) : p)) : loop);
  const homes = faces.map(({ room, face }) => {
    const poly = shift(face.poly), holes = face.holes.map(shift);
    return poly === face.poly && holes.every((h, i) => h === face.holes[i]) ? null : { room, at: interiorPoint({ ...face, poly, holes }) };
  });

  const doors = floor.openings.flatMap((o) => {
    const w = floor.walls.find((k) => k.id === o.wallId);
    return w ? [{ o, w, at: plus(lerp(w.a, w.b, o.t), n, moving.includes(w) ? off : 0) }] : [];
  });
  const changed = new Set<Wall>(moving);
  const moves: { w: Wall; e: 'a' | 'b'; to: Pt }[] = [];
  for (const q of points) {
    const to = plus(q.p, q.by, off);
    for (const w of [...moving, ...q.walls]) for (const e of ['a', 'b'] as const) {
      if (!same(w[e], q.p, 1)) continue;
      // Se outra parede continua presa neste ponto, a transversal que já cobre o caminho não encolhe.
      if (q.kept && !moving.includes(w) && project(to, w.a, w.b).d < 1) continue;
      moves.push({ w, e, to });
      changed.add(w);
    }
  }
  moves.forEach(({ w, e, to }) => { w[e] = { ...to }; });
  for (const { o, w, at } of doors) if (changed.has(w)) { o.t = project(at, w.a, w.b).t; clampOpening(o, w); }
  for (const q of points) if (q.kept) addWall(floor, q.p, plus(q.p, q.by, off), moving[0].thickness);
  for (const w of changed) dropOverlap(floor, w);
  for (const h of homes) if (h) Object.assign(floor.rooms.find((r) => r.id === h.room.id)!, h.at);
  return off;
}

/** Largura (x) e comprimento (y) pelo eixo das paredes, se o cômodo for um retângulo no esquadro. */
export function roomSize(face: Face) {
  const sides = roomSides(face);
  if (sides.length !== 4 || sides.some((s) => Math.abs(s.a.x - s.b.x) > 0.5 && Math.abs(s.a.y - s.b.y) > 0.5)) return null;
  const xs = face.poly.map((p) => p.x), ys = face.poly.map((p) => p.y);
  return { x: Math.max(...xs) - Math.min(...xs), y: Math.max(...ys) - Math.min(...ys) };
}

/** Muda a largura ou o comprimento, de preferência pelo lado que não encosta em outro cômodo. */
export function resizeRoom(floor: Floor, id: string, axis: 'x' | 'y', length: number) {
  const b = border(floor, id);
  const size = b && roomSize(b.face);
  if (!b || !size) return;
  const other = axis === 'x' ? 'y' : 'x';
  const ends = roomSides(b.face).filter((s) => Math.abs(s.a[axis] - s.b[axis]) < 0.5).sort((p, q) => q.a[axis] - p.a[axis]);
  const isShared = (s: Side) => b.sides.some((k) => k.shared && Math.abs(k.a[axis] - s.a[axis]) < 0.5 && Math.abs(k.a[other] - k.b[other]) > 0.5);
  const side = ends.find((s) => !isShared(s)) ?? ends[0];
  dragSide(floor, side.a, side.b, size[axis] - length);
}

/* ---------- Mover e excluir cômodos ---------- */

/** Paredes soltas ou de cômodos internos que ficam por dentro do contorno. */
function innerWalls(floor: Floor, face: Face, islands: boolean) {
  const edge = (p: Pt) => loopSides(face.poly).some((s) => project(p, s.a, s.b).d < 1);
  const within = (p: Pt) => edge(p) || inside(p, face.poly);
  const island = (p: Pt) => face.holes.some((h) => inside(p, h) || loopSides(h).some((s) => project(p, s.a, s.b).d < 1));
  return floor.walls.filter((w) => {
    const m = lerp(w.a, w.b, 0.5);
    return within(w.a) && within(w.b) && !edge(m) && inside(m, face.poly) && (islands || !island(m));
  });
}

export const itemsInRoom = (floor: Floor, face: Face) => floor.items.filter((i) => inFace(i, face));

/** Exclui o cômodo. As paredes divididas com os vizinhos ficam, porque eles ainda precisam delas. */
export function removeRoom(floor: Floor, id: string, withItems: boolean) {
  const b = border(floor, id);
  if (!b) return;
  if (withItems) { const gone = new Set(itemsInRoom(floor, b.face).map((i) => i.id)); floor.items = floor.items.filter((i) => !gone.has(i.id)); }
  const loose = innerWalls(floor, b.face, false);
  const own = b.sides.filter((s) => !s.shared);
  // Cercado de cômodos por todos os lados: abre a maior divisória e o espaço passa ao vizinho.
  if (!own.length) own.push(b.sides.reduce((p, q) => (dist(q.a, q.b) > dist(p.a, p.b) ? q : p)));
  removeWalls(floor, loose);
  for (const s of own) removeWalls(floor, isolate(floor, s.a, s.b));
  floor.rooms = floor.rooms.filter((r) => r.id !== id);
}

/**
 * Leva o cômodo inteiro, com móveis, portas e janelas. As divisórias ficam com os vizinhos e o cômodo ganha as suas.
 * Devolve falso quando o lugar novo corta o cômodo ao meio, ou seja, quando ele não cabe ali.
 */
export function moveRoom(floor: Floor, id: string, by: Pt): boolean {
  const b = border(floor, id);
  if (!b || (!by.x && !by.y)) return true;
  const { face, sides } = b;
  const before = detectFaces(floor.walls);
  const stay = floor.rooms.filter((r) => !inside(r, face.poly)).map((r) => ({ r, face: before.find((f) => inFace(r, f)) }));
  const items = floor.items.filter((i) => inside(i, face.poly));
  const inner = innerWalls(floor, face, true);

  const looks = sides.map((s) => {
    const { colorA, colorB, height, heightB, hidden, glass, cobogo, made, fbk, bearing, link } = s.wall ?? ({} as Partial<Wall>);
    const turned = !!s.wall && dot(unit(s.wall.a, s.wall.b), unit(s.a, s.b)) < 0;
    return { ...s, look: { hidden, glass, cobogo, made, fbk, bearing, link: s.shared ? undefined : link, ...(turned ? { colorA: colorB, colorB: colorA, height: heightB ?? height, heightB: heightB === undefined ? undefined : height } : { colorA, colorB, height, heightB }) } };
  });
  const doors: { o: Opening; at: Pt; dir: Pt }[] = [];
  for (const s of sides) {
    const walls = isolate(floor, s.a, s.b);
    for (const w of walls) for (const o of floor.openings) if (o.wallId === w.id)
      doors.push({ o: { ...o, id: s.shared ? uid() : o.id }, at: plus(lerp(w.a, w.b, o.t), by), dir: unit(w.a, w.b) });
    if (!s.shared) removeWalls(floor, walls);
  }
  for (const w of inner) { w.a = plus(w.a, by); w.b = plus(w.b, by); }
  for (const i of items) { i.x += by.x; i.y += by.y; }
  for (const r of floor.rooms) if (!stay.some((s) => s.r === r)) { r.x += by.x; r.y += by.y; }
  for (const s of looks) addWall(floor, plus(s.a, by), plus(s.b, by), s.thickness, s.look);
  for (const { o, at, dir } of doors) attach(floor, o, at, dir);

  const after = detectFaces(floor.walls);
  const placed = face.poly.map((p) => plus(p, by));
  for (const { r, face: old } of stay) {
    if (!old || !inside(r, placed)) continue;
    const next = after.find((f) => !floor.rooms.some((k) => inFace(k, f)) && inside(interiorPoint(f), old.poly));
    if (next) Object.assign(r, interiorPoint(next));
  }
  const me = floor.rooms.find((r) => r.id === id)!;
  const now = after.find((f) => inFace(me, f));
  const area = signedArea(face.poly);
  return !!now && Math.abs(signedArea(now.poly) - area) < area * 0.002;
}

/** Ajusta o deslocamento para alinhar o cômodo às quinas das outras paredes, ou à grade de 5 cm. */
export function snapMove(floor: Floor, face: Face, by: Pt, tol: number): { by: Pt; guides: [Pt, Pt][] } {
  const out = { ...by }, found: Pt[] = [];
  const ends = floor.walls.flatMap((w) => [w.a, w.b]);
  for (const c of ['x', 'y'] as const) {
    let best = tol, hit: Pt | null = null;
    for (const p of face.poly) for (const e of ends) {
      const gap = e[c] - (p[c] + by[c]);
      if (Math.abs(gap) < best) { best = Math.abs(gap); out[c] = by[c] + gap; hit = e; }
    }
    if (hit) found.push(hit); else out[c] = Math.round(by[c] / 5) * 5;
    if (Math.abs(out[c]) < 0.01) out[c] = 0;
  }
  const at = plus(face.poly[0], out);
  const near = (e: Pt) => face.poly.map((p) => plus(p, out)).filter((p) => Math.abs(p.x - e.x) < 0.5 || Math.abs(p.y - e.y) < 0.5).sort((p, q) => dist(p, e) - dist(q, e))[0] ?? at;
  return { by: out, guides: found.map((e) => [e, near(e)]) };
}

/** Copia do andar para refazer a edição do zero a cada movimento do dedo. */
export function editCopy(base: Floor, fn: (f: Floor) => void): Floor {
  const f = structuredClone(base);
  fn(f);
  followWalls(base, f);
  syncRooms(f);
  return f;
}
