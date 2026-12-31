/**
 * Corpo que anda pela casa: onde é piso, onde é parede, por onde se sobe e o que dá para abrir perto dele.
 * Só contas, em cm: x e y são os da planta e z é a altura dos pés, com o terreno em zero.
 */
import type { Floor, Item, Opening, Project, Pt, RoofExtra } from './types';
import { corners, turn } from './arrange';
import { itemDef, nameOf, partsOf } from './catalog';
import { bentParts } from './bend';
import { inFace, inside, project as onto, roomFaces, SLAB, unit, wallLen, type Face } from './geometry';
import { isOpen, opened } from './moves';
import { canOpen, openingName, openness } from './openings';
import { HOUSE, houseHoles, isAccess, onPiece, piecesOf, ROOF_EXTRAS, roofAt, roofLevels, type Face3 } from './roof';
import { kindOfStair } from './stairs';
import { placedTreads, slabHoles } from './stairwell';

/** Degrau mais alto que o corpo vence, queda que ele aceita, altura do corpo e meia largura dele. */
export const STEP = 45, DROP = 60, TALL = 150, BODY = 20;
/** Obstáculo mais baixo que isto não segura ninguém: tapete, soleira, fio. */
const TOE = 15;
export interface Spot { x: number; y: number; z: number }
interface Solid { x: number; y: number; w: number; d: number; c: number; s: number; z0: number; z1: number; /** Porta fechada: some quando ela abre. */ door?: Target }
/** Piso que não é de cômodo: degrau, rampa, deck, telhado. */
interface Top { x: number; y: number; r: number; at: (x: number, y: number) => number | null; /** Fundo da peça; o que passa por baixo dela não esbarra. */ low: (x: number, y: number) => number }
export interface Storey { floor: Floor; y: number }
export type Target = { kind: 'porta' | 'movel' | 'acesso'; id: string };
/** Caminho de uma escada, do pé ao alto. `needs` diz por que não dá para subir; `door` é o que abre no caminho. */
export interface Climb { item: Item; from: number; foot: Spot; way: Spot[]; top: Spot | null; name: string; needs?: string; hatch?: RoofExtra }
export type Action = { key: string; label: string; to: 'abrir' | 'fechar' | 'subir' | 'descer'; far: number } & ({ target: Target; at: Spot } | { climb: Climb; up: boolean });

const DOORS = ['porta', 'portaDupla', 'correr', 'garagem', 'celeiro', 'sanfonada', 'vao', 'arco'];
/** Abertura que serve para passar. */
export const isDoor = (o: Opening) => DOORS.includes(o.kind) && o.sill <= STEP;
const SLOPES = /^(rampa|rampaAcessivel|rampaGaragem|rampaL|escadaEntrada|escadaSotao|escadaSantosDumont|escadaPiscinaEntrada)$/;
const LIFTS = /^elevador/, LADDER = 'escadaMarinheiro';
const box = (x: number, y: number, w: number, d: number, rot: number, z0: number, z1: number, door?: Target): Solid => ({ x, y, w, d, c: Math.cos((rot * Math.PI) / 180), s: Math.sin((rot * Math.PI) / 180), z0, z1, door });

type Rect = { x: number; y: number; w: number; d: number; r: number; z0: number; z1: number };
const shapes = new WeakMap<Item, Rect[]>();
/** Partes do móvel na altura do corpo. Assim dá para passar embaixo de um pergolado e entre as cadeiras. */
function bulk(i: Item): Rect[] {
  let l = shapes.get(i);
  if (l) return l;
  l = bentParts(i, partsOf(i)).filter((p) => i.elev + p.z < TALL && i.elev + p.z + p.h > TOE && Math.max(p.w, p.d) > 2).map((p) => ({ x: p.x, y: p.y, w: p.w, d: p.d, r: p.r ?? 0, z0: p.z, z1: p.z + p.h })).sort((a, b) => b.w * b.d - a.w * a.d);
  const kept: Rect[] = [];
  for (const p of l) {
    const big = kept.find((k) => !k.r && !p.r && Math.abs(p.x - k.x) + p.w / 2 <= k.w / 2 + 3 && Math.abs(p.y - k.y) + p.d / 2 <= k.d / 2 + 3);
    if (big) { big.z0 = Math.min(big.z0, p.z0); big.z1 = Math.max(big.z1, p.z1); } else if (kept.length < 24) kept.push(p);
  }
  shapes.set(i, kept);
  return kept;
}
const round = (l: Pt[]) => { const xs = l.map((p) => p.x), ys = l.map((p) => p.y), x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2; return { x, y, r: Math.hypot(Math.max(...xs) - x, Math.max(...ys) - y) + 1 }; };
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const CELL = 100;

export class World {
  readonly storeys: Storey[] = [];
  readonly climbs: Climb[] = [];
  private rooms: { face: Face; z: number; n: number; holes: Pt[][] }[] = [];
  private subs: Face[] = [];
  private roofs: { n: number; z: number; top: Face3[]; holes: Pt[][]; extras: { e: RoofExtra; z: number }[] }[] = [];
  private tops: Top[] = [];
  private solids: Solid[] = [];
  private pools: { pts: Pt[]; z: number }[] = [];
  private bins = new Map<string, Solid[]>();
  private base: number;

  constructor(project: Project) {
    const { floors } = project, base = this.base = project.base ?? 0;
    let y = base - floors.filter((f) => f.sub).reduce((a, f) => a + f.height + SLAB, 0);
    floors.forEach((floor, n) => { this.storeys.push({ floor, y }); this.addFloor(floor, y, n, floors[n - 1]); y += floor.height + SLAB; });
    const levels = roofLevels(floors), pieces = piecesOf(levels, floors.at(-1)?.roof?.extras);
    for (const l of levels) this.addRoof(l.floor, l.top, pieces.get(l.floor.id) ?? []);
    for (const s of this.solids) { const r = Math.hypot(s.w, s.d) / 2 + BODY; for (let a = Math.floor((s.x - r) / CELL); a <= Math.floor((s.x + r) / CELL); a++) for (let b = Math.floor((s.y - r) / CELL); b <= Math.floor((s.y + r) / CELL); b++) { const k = `${a},${b}`, l = this.bins.get(k); if (l) l.push(s); else this.bins.set(k, [s]); } }
    this.storeys.forEach((s, n) => s.floor.items.forEach((i) => { const c = i.hidden ? null : this.climb(i, n); if (c) this.climbs.push(c); }));
  }

  private addFloor(f: Floor, y: number, n: number, below?: Floor) {
    const rooms = roomFaces(f), holes = slabHoles(f, below), ground = n === 0 && !f.sub ? 0 : y;
    for (const { room, face } of rooms) { this.rooms.push({ face, z: y + (room.level ?? 0), n, holes }); if (f.sub) this.subs.push(face); }
    for (const w of f.walls) {
      const L = wallLen(w);
      if (L < 1 || w.hidden || w.state === 'demolir') continue;
      const d = unit(w.a, w.b), rot = (Math.atan2(d.y, d.x) * 180) / Math.PI, top = y + Math.max(w.height ?? f.height, w.heightB ?? w.height ?? f.height);
      const add = (a: number, b: number, z1 = top, door?: Target) => { if (b - a > 0.5) this.solids.push(box(w.a.x + (d.x * (a + b)) / 2, w.a.y + (d.y * (a + b)) / 2, b - a, w.thickness, rot, y, z1, door)); };
      let at = 0;
      for (const o of f.openings.filter((k) => k.wallId === w.id && isDoor(k)).sort((a, b) => a.t - b.t)) {
        const a = Math.max(0, o.t * L - o.width / 2), b = Math.min(L, o.t * L + o.width / 2);
        add(at, a);
        if (canOpen(o) && openness(o) < 0.35) add(a, b, y + o.sill + o.height, { kind: 'porta', id: o.id });
        at = Math.max(at, b);
      }
      add(at, L);
    }
    for (const i of f.items) {
      const def = itemDef(i.type);
      if (i.hidden) continue;
      const z = y + i.elev + (rooms.find((r) => r.room.level && inFace(i, r.face))?.room.level ?? 0);
      if (kindOfStair(i.type)) { for (const t of placedTreads(i)) this.tops.push({ ...this.rect(t.x, t.y, t.w, t.d, t.rot, () => z - i.elev + t.top), low: () => (t.free ? z - i.elev + t.free : z) }); continue; }
      if (SLOPES.test(i.type)) { this.tops.push({ ...this.rect(i.x, i.y, i.w, i.d, i.rot, (u, v) => z + slope(i, i.flip ? -u : u, v)), low: () => z }); continue; }
      if (/^(degrau|tablado|palco)/.test(i.type) && i.h <= STEP) { this.tops.push({ ...this.rect(i.x, i.y, i.w, i.d, i.rot, () => z + i.h), low: () => z }); continue; }
      if (def.under || def.tech || /^(cortina|persiana)/.test(i.type) || i.elev >= TALL || i.elev + i.h <= TOE) continue;
      for (const p of bulk(i)) { const q = turn(p, i.rot); this.solids.push(box(i.x + q.x, i.y + q.y, p.w * 0.94, p.d * 0.94, i.rot + p.r, z + p.z0, z + p.z1)); }
    }
    for (const a of f.areas ?? []) {
      if (a.pts.length < 3 || a.dome || ['vao', 'lote', 'marca'].includes(a.kind)) continue;
      if (a.kind === 'agua') { this.pools.push({ pts: a.pts, z: ground }); continue; }
      this.tops.push({ ...round(a.pts), at: (x, v) => (inside({ x, y: v }, a.pts) ? ground + a.h : null), low: () => ground });
    }
    for (const l of f.lines ?? []) if (['cerca', 'guardaCorpo', 'muro', 'cercaViva'].includes(l.kind)) for (let k = 1; k < l.pts.length; k++) {
      const a = l.pts[k - 1], b = l.pts[k];
      this.solids.push(box((a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(b.x - a.x, b.y - a.y), Math.max(4, l.w), (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, ground, ground + l.h));
    }
  }
  private rect(x: number, y: number, w: number, d: number, rot: number, h: (u: number, v: number) => number): Omit<Top, 'low'> {
    return { x, y, r: Math.hypot(w, d) / 2 + 1, at: (px, py) => { const q = turn({ x: px - x, y: py - y }, -rot); return Math.abs(q.x) <= w / 2 + 0.5 && Math.abs(q.y) <= d / 2 + 0.5 ? h(q.x, q.y) : null; } };
  }
  private addRoof(f: Floor, top: Face3[], extras: RoofExtra[]) {
    const n = this.storeys.findIndex((s) => s.floor === f), z = this.storeys[n].y + f.height, flat = this.storeys.at(-1)!.floor.roof!.kind === 'plana', list: { e: RoofExtra; z: number }[] = [], holes: Pt[][] = [];
    for (const e of extras) {
      const at = roofAt(top, e.x, e.y), def = ROOF_EXTRAS[e.kind];
      if (!at) continue;
      const z0 = z + at.z, put = (x: number, y: number, w: number, d: number, h: number, door?: Target, r = 0, from = 0) => { const p = onPiece(e, x, y); this.solids.push(box(p.x, p.y, w, d, (e.rot ?? 0) + r, z0 + from, z0 + h, door)); };
      list.push({ e, z: z0 });
      if (e.kind === 'alcapao') { if (e.open) holes.push(corners({ x: e.x, y: e.y, w: e.w, d: e.d, rot: e.rot ?? 0 })); continue; }
      if (e.kind === 'casaEscada') {
        const t = HOUSE.wall, q = HOUSE.door(e.w), L = q.x - q.w / 2, R = q.x + q.w / 2, y = (e.d - t) / 2;
        put(0, -y, e.w, t, e.h); put(-(e.w - t) / 2, 0, t, e.d, e.h); put((e.w - t) / 2, 0, t, e.d, e.h);
        put((L - e.w / 2) / 2, y, L + e.w / 2, t, e.h); put((R + e.w / 2) / 2, y, e.w / 2 - R, t, e.h);
        if (!e.open) put(q.x, y, q.w, t, q.h, { kind: 'acesso', id: e.id });
        holes.push(...houseHoles(f, e));
        continue;
      }
      if (def.hole || !flat || e.h <= 25) continue;
      if (def.build) for (const p of def.build(e.w, e.d, e.h).filter((k) => k.z < TALL && k.z + k.h > TOE && Math.max(k.w, k.d) > 8).sort((a, b) => b.w * b.d - a.w * a.d).slice(0, 14)) put(p.x, p.y, p.w, p.d, p.z + p.h, undefined, p.r ?? 0, p.z);
      else put(0, 0, e.w, e.d, e.h);
    }
    this.roofs.push({ n, z, top, holes, extras: list });
  }

  /* ---------- Piso ---------- */

  /** Piso mais alto que o corpo alcança naquele ponto, com o andar dele. */
  ground(x: number, y: number, z: number, lift = STEP): { z: number; n: number; roof?: boolean } | null {
    const p = { x, y };
    let best: { z: number; n: number; roof?: boolean } | null = this.subs.some((f) => inFace(p, f)) || z + lift < 0 ? null : { z: 0, n: Math.max(0, this.storeys.findIndex((s) => !s.floor.sub)) };
    const take = (h: number, n: number, roof?: boolean, more = lift) => { if (h <= z + more && (!best || h > best.z)) best = { z: h, n, roof }; };
    for (const r of this.rooms) {
      // Do terreno se entra na casa mesmo sem escada na porta.
      const entry = this.storeys[r.n].y === this.base && z > -5 ? Math.max(lift, this.base + 5) : lift;
      if (r.z <= z + entry && (!best || r.z > best.z) && inFace(p, r.face) && !r.holes.some((h) => inside(p, h))) take(r.z, r.n, undefined, entry);
    }
    for (const t of this.tops) if (Math.abs(x - t.x) < t.r && Math.abs(y - t.y) < t.r) { const h = t.at(x, y); if (h !== null) take(h, this.storeyAt(h)); }
    for (const r of this.roofs) if (r.z - DROP < z + lift) { const at = roofAt(r.top, x, y); if (at && !r.holes.some((h) => inside(p, h))) take(r.z + at.z, r.n, true); }
    return best;
  }
  /** Andar de quem está nesta altura: o de cima só a partir do piso dele. */
  storeyAt(z: number) { let n = 0; this.storeys.forEach((s, k) => { if (z >= s.y - STEP) n = k; }); return n; }

  /** Degrau alto demais, lado de rampa ou piscina no caminho. */
  private clash(x: number, y: number, z: number) { return this.high(x, y, z) || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => this.high(x + a * 13, y + b * 13, z)); }
  private high(x: number, y: number, z: number) {
    if (this.pools.some((p) => Math.abs(p.z - z) < 60 && inside({ x, y }, p.pts))) return true;
    return this.tops.some((t) => { if (Math.abs(x - t.x) > t.r || Math.abs(y - t.y) > t.r) return false; const h = t.at(x, y); return h !== null && h > z + STEP && t.low(x, y) < z + TALL; });
  }
  private near(x: number, y: number) { return this.bins.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? []; }
  /** Quanto o corpo entra na peça e para que lado sai. */
  private into(s: Solid, x: number, y: number, r: number) {
    const dx = x - s.x, dy = y - s.y, u = dx * s.c + dy * s.s, v = -dx * s.s + dy * s.c, U = s.w / 2, V = s.d / 2;
    const qx = Math.max(-U, Math.min(U, u)), qy = Math.max(-V, Math.min(V, v)), gap = Math.hypot(u - qx, v - qy);
    let nx = 0, ny = 0, deep = 0;
    if (gap > 1e-6) { if (gap >= r) return null; nx = (u - qx) / gap; ny = (v - qy) / gap; deep = r - gap; }
    else if (U - Math.abs(u) < V - Math.abs(v)) { nx = Math.sign(u) || 1; deep = U - Math.abs(u) + r; } else { ny = Math.sign(v) || 1; deep = V - Math.abs(v) + r; }
    return { deep, x: nx * s.c - ny * s.s, y: nx * s.s + ny * s.c };
  }
  private stops = (s: Solid, z: number) => s.z1 > z + TOE && s.z0 < z + TALL;
  /** O corpo cabe ali? Com `doors`, as portas fechadas não contam. */
  free(x: number, y: number, z: number, r = BODY, doors = false) { return !this.clash(x, y, z) && !this.near(x, y).some((s) => this.stops(s, z) && !(doors && s.door) && this.into(s, x, y, r)); }
  /** Porta fechada que está segurando o corpo. */
  doorAt(x: number, y: number, z: number, r = BODY + 12): Target | undefined { return this.near(x, y).find((s) => s.door && this.stops(s, z) && this.into(s, x, y, r))?.door; }

  /** Anda um passo, escorregando pelas paredes. Devolve onde o corpo parou. */
  move(p: Spot, dx: number, dy: number): Spot {
    const tries = [[dx, dy], [dx, 0], [0, dy]];
    for (const [a, b] of tries) {
      let x = p.x + a, y = p.y + b;
      for (let k = 0; k < 4; k++) {
        let worst: { deep: number; x: number; y: number } | null = null;
        for (const s of this.near(x, y)) { const h = this.stops(s, p.z) && this.into(s, x, y, BODY); if (h && (!worst || h.deep > worst.deep)) worst = h; }
        if (!worst || worst.deep < 0.05) break;
        // Quem já está dentro de um móvel sai aos poucos.
        const out = Math.min(worst.deep, 12);
        x += worst.x * out; y += worst.y * out;
      }
      if (Math.hypot(x - p.x, y - p.y) < 0.01) continue;
      const g = this.ground(x, y, p.z);
      if (!g || !this.fits(p, g.z) || (this.clash(x, y, p.z) && !this.clash(p.x, p.y, p.z)) || (!this.free(x, y, p.z) && this.free(p.x, p.y, p.z, BODY - 1))) continue;
      return { x, y, z: g.z };
    }
    return p;
  }
  private fits(p: Spot, z: number) { return p.z - z <= DROP || (z >= -5 && z < STEP && p.z <= this.base + 5); }

  /* ---------- Caminhos ---------- */

  /** Caminho até um ponto, passando pelas portas. Sem caminho, vai até o lugar mais perto. */
  route(from: Spot, to: Spot, max = 9000): Spot[] {
    const G = 20, key = (x: number, y: number, z: number) => `${x},${y},${Math.round(z / 50)}`;
    interface Node { x: number; y: number; p: Spot; g: number; f: number; up: Node | null }
    const est = (p: Spot) => Math.hypot(p.x - to.x, p.y - to.y) + Math.abs(p.z - to.z) * 1.2, start: Node = { x: 0, y: 0, p: from, g: 0, f: est(from), up: null }, heap: Node[] = [start], seen = new Map<string, number>([[key(0, 0, from.z), 0]]);
    const push = (n: Node) => { let i = heap.push(n) - 1; while (i) { const u = (i - 1) >> 1; if (heap[u].f <= heap[i].f) break; [heap[u], heap[i]] = [heap[i], heap[u]]; i = u; } };
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; for (let i = 0; ;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1].f < heap[k].f) k++; if (heap[i].f <= heap[k].f) break; [heap[k], heap[i]] = [heap[i], heap[k]]; i = k; } } return top; };
    let best = start, end: Node | null = null;
    for (let k = 0; heap.length && k < max; k++) {
      const n = pop();
      if (est(n.p) < est(best.p)) best = n;
      if (Math.hypot(n.p.x - to.x, n.p.y - to.y) < G && Math.abs(n.p.z - to.z) < STEP) { end = n; break; }
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue;
        const x = n.x + a, y = n.y + b, px = from.x + x * G, py = from.y + y * G, q = this.ground(px, py, n.p.z);
        if (!q || !this.fits(n.p, q.z) || !this.free(px, py, n.p.z, BODY - 2, true)) continue;
        // Um pouco de folga das paredes deixa o caminho mais natural.
        const g = n.g + Math.hypot(a, b) * G * (this.free(px, py, n.p.z, BODY + 12, true) ? 1 : 1.6) + Math.abs(q.z - n.p.z) * 0.5, id = key(x, y, q.z);
        if (g >= (seen.get(id) ?? Infinity)) continue;
        seen.set(id, g);
        const p = { x: px, y: py, z: q.z };
        push({ x, y, p, g, f: g + est(p), up: n });
      }
    }
    const l: Spot[] = [];
    for (let n: Node | null = end ?? best; n && n !== start; n = n.up) l.unshift(n.p);
    if (end && this.free(to.x, to.y, end.p.z)) l.push({ ...to, z: end.p.z });
    // Tira as voltinhas: fica só o que é preciso para desviar.
    const out: Spot[] = [];
    for (let i = 0, at = from; i < l.length;) { let k = Math.min(l.length - 1, i + 24); while (k > i && !this.straight(at, l[k])) k--; out.push((at = l[k])); i = k + 1; }
    return out;
  }
  private straight(a: Spot, b: Spot) {
    const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(L / 12);
    let z = a.z;
    for (let k = 1; k <= n; k++) { const x = a.x + ((b.x - a.x) * k) / n, y = a.y + ((b.y - a.y) * k) / n, g = this.ground(x, y, z); if (!g || Math.abs(g.z - z) > 3 || !this.free(x, y, z, BODY, true)) return false; z = g.z; }
    return Math.abs(z - b.z) < 3;
  }
  /** Lugar livre mais perto do ponto, naquela altura. */
  spot(p: Spot, dir?: Pt, ok: (q: Spot) => boolean = () => true, reach = 160): Spot | null {
    const list: { q: Pt; c: number }[] = [{ q: p, c: 0 }];
    for (let r = 15; r <= reach; r += 15) for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8, q = { x: Math.cos(a), y: Math.sin(a) }; list.push({ q: { x: p.x + q.x * r, y: p.y + q.y * r }, c: r * (dir ? 1.5 - 0.5 * (q.x * dir.x + q.y * dir.y) : 1) }); }
    for (const { q } of list.sort((a, b) => a.c - b.c)) { const g = this.ground(q.x, q.y, p.z, 30); if (g && Math.abs(g.z - p.z) <= 30 && this.free(q.x, q.y, g.z)) { const s = { ...q, z: g.z }; if (ok(s)) return s; } }
    return null;
  }

  /* ---------- Escadas ---------- */

  private climb(i: Item, n: number): Climb | null {
    const def = itemDef(i.type), lift = LIFTS.test(i.type), ladder = i.type === LADDER;
    if (!def.stairs && !lift && !ladder) return null;
    const y = this.storeys[n].y, name = lift ? 'elevador' : 'escada', at = (u: number, v: number, z: number): Spot => { const p = turn({ x: i.flip ? -u : u, y: v }, i.rot); return { x: i.x + p.x, y: i.y + p.y, z: y + i.elev + z }; };
    let foot: Spot, way: Spot[], out: Pt, wall = false;
    if (kindOfStair(i.type)) {
      const l = placedTreads(i).map((t) => ({ x: t.x, y: t.y, z: y + t.top })), a = unit(l[1] ?? i, l[0]), b = unit(l.at(-2) ?? i, l.at(-1)!);
      foot = { x: l[0].x + a.x * 50, y: l[0].y + a.y * 50, z: y + i.elev }; out = b; way = l;
    } else if (lift) { foot = at(0, i.d / 2 + 35, 0); way = [at(0, 0, 6), at(0, 0, i.h)]; out = turn({ x: 0, y: 1 }, i.rot); }
    else if (ladder) { foot = at(0, i.d / 2 + 35, 0); way = [at(0, 6, 0), at(0, 6, i.h)]; out = turn({ x: 0, y: -1 }, i.rot); wall = true; }
    else { foot = at(0, i.d / 2 + 35, 0); way = [at(0, i.d / 2 - 10, 5), at(0, -i.d / 2 + 10, i.h)]; out = turn({ x: 0, y: -1 }, i.rot); }
    const last = way.at(-1)!, start = this.spot(foot, unit(last, foot), undefined, 120), next = this.storeys[n + 1], ahead = { x: last.x + out.x * 50, y: last.y + out.y * 50 };
    if (!start) return null;
    const c: Climb = { item: i, from: n, foot: start, way, top: null, name };
    // Primeiro o andar de cima; sem ele, o telhado.
    if (next && (lift || wall || Math.abs(next.y - last.z) < 60)) {
      const seen = (q: Spot) => this.rooms.some((r) => r.n === n + 1 && Math.abs(r.z - q.z) < 31 && inFace(q, r.face));
      c.top = this.spot({ ...ahead, z: next.y }, out, seen, lift ? 200 : 160);
    }
    if (!c.top && !lift) {
      for (const r of this.roofs) {
        const h = roofAt(r.top, last.x, last.y) ?? roofAt(r.top, ahead.x, ahead.y);
        if (!h || Math.abs(r.z + h.z - last.z) > (wall ? 140 : 70)) continue;
        const cover = r.extras.find(({ e }) => { if (!isAccess(e)) return false; const q = turn({ x: last.x - e.x, y: last.y - e.y }, -(e.rot ?? 0)); return Math.abs(q.x) < e.w / 2 + 35 && Math.abs(q.y) < e.d / 2 + 35; })?.e;
        // Por fora da casa a escada chega à beira do telhado e não precisa de passagem.
        if (roofAt(r.top, last.x, last.y) && !cover) { c.needs = 'Para subir ao telhado por aqui, ponha um Alçapão ou uma Saída da escada em cima, na vista Telhado.'; continue; }
        const clear = (q: Spot) => { if (cover?.kind !== 'alcapao') return true; const k = turn({ x: q.x - cover.x, y: q.y - cover.y }, -(cover.rot ?? 0)); return Math.abs(k.x) > cover.w / 2 + 12 || Math.abs(k.y) > cover.d / 2 + 12; };
        c.top = this.spot({ ...ahead, z: r.z + h.z }, out, clear, 200);
        if (c.top) { c.needs = undefined; if (cover?.kind === 'alcapao') c.hatch = cover; break; }
      }
    }
    return c.top || c.needs ? c : null;
  }

  /* ---------- O que dá para fazer aqui ---------- */

  /** Nenhuma parede entre o corpo e o alvo, menos no finzinho, que pode ser a própria porta. */
  private sees(a: Spot, b: Pt) {
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    for (let t = 10; t < L - 14; t += 10) { const x = a.x + ((b.x - a.x) * t) / L, y = a.y + ((b.y - a.y) * t) / L; if (this.near(x, y).some((s) => s.z1 - a.z > 170 && this.stops(s, a.z) && this.into(s, x, y, 1))) return false; }
    return true;
  }
  /** Ações perto do corpo, da mais à mão para a mais distante. `yaw` é para onde ele olha (0 = para cima na planta). */
  actions(p: Spot, yaw: number, n = this.storeyAt(p.z)): Action[] {
    const out: Action[] = [], look = { x: -Math.sin(yaw), y: -Math.cos(yaw) }, { floor, y } = this.storeys[n], on = Math.abs(p.z - y) < 90;
    const add = (key: string, at: Pt, reach: number, make: (far: number) => Action) => { const dx = at.x - p.x, dy = at.y - p.y, L = Math.hypot(dx, dy), ahead = L < 1 ? 1 : (dx * look.x + dy * look.y) / L, far = L + 70 * (1 - ahead); if (L <= reach && (ahead > -0.3 || L < 45) && !out.some((k) => k.key === key)) out.push(make(far)); };
    if (on) {
      for (const o of floor.openings) {
        const w = canOpen(o) && floor.walls.find((k) => k.id === o.wallId);
        if (!w || w.hidden || w.state === 'demolir') continue;
        const d = unit(w.a, w.b), L = wallLen(w), t = Math.max(o.t * L - o.width / 2, Math.min(o.t * L + o.width / 2, onto(p, w.a, w.b).t * L)), at = { x: w.a.x + d.x * t, y: w.a.y + d.y * t }, was = openness(o) > 0.05;
        if (this.sees(p, at)) add(o.id, at, 170, (far) => ({ key: o.id, label: `${was ? 'Fechar' : 'Abrir'} ${low(openingName(o))}`, to: was ? 'fechar' : 'abrir', far, target: { kind: 'porta', id: o.id }, at: { ...at, z: y + o.sill + o.height / 2 } }));
      }
      for (const i of floor.items) {
        if (i.hidden || Math.abs(i.x - p.x) > 500 || Math.abs(i.y - p.y) > 500 || !opened(i)) continue;
        // Ponto do móvel mais perto do corpo.
        const q = turn({ x: p.x - i.x, y: p.y - i.y }, -i.rot), e = turn({ x: Math.max(-i.w / 2, Math.min(i.w / 2, q.x)), y: Math.max(-i.d / 2, Math.min(i.d / 2, q.y)) }, i.rot), at = { x: i.x + e.x, y: i.y + e.y }, was = isOpen(i);
        if (this.sees(p, at)) add(i.id, at, 130, (far) => ({ key: i.id, label: `${was ? 'Fechar' : 'Abrir'} ${low(nameOf(i))}`, to: was ? 'fechar' : 'abrir', far, target: { kind: 'movel', id: i.id }, at: { ...at, z: y + i.elev + i.h / 2 } }));
      }
    }
    for (const r of this.roofs) for (const { e, z } of r.extras) {
      if (!isAccess(e) || (Math.abs(p.z - z) > 90 && !(e.kind === 'alcapao' && r.n === n && on))) continue;
      const at = e.kind === 'alcapao' ? { x: e.x, y: e.y } : onPiece(e, HOUSE.door(e.w).x, e.d / 2), what = e.kind === 'alcapao' ? 'alçapão' : 'porta da laje';
      add(e.id, at, 170, (far) => ({ key: e.id, label: `${e.open ? 'Fechar' : 'Abrir'} ${what}`, to: e.open ? 'fechar' : 'abrir', far, target: { kind: 'acesso', id: e.id }, at: { ...at, z: e.kind === 'alcapao' ? z : z + 100 } }));
    }
    for (const c of this.climbs) for (const up of [true, false]) {
      const at = up ? c.foot : c.top;
      if (!at || Math.abs(at.z - p.z) > 50 || Math.hypot(at.x - p.x, at.y - p.y) > 150 || !this.sees(p, at)) continue;
      out.push({ key: `${up ? 'subir' : 'descer'}:${c.item.id}`, label: `${up ? 'Subir' : 'Descer'} ${c.name === 'elevador' ? 'de elevador' : 'a escada'}`, to: up ? 'subir' : 'descer', far: Math.hypot(at.x - p.x, at.y - p.y), climb: c, up });
    }
    return out.sort((a, b) => a.far - b.far);
  }
  /** Lugar para começar num andar: o ponto pedido, se couber, ou o maior cômodo. */
  enter(n: number, p?: Pt): Spot {
    const { y } = this.storeys[n], mine = this.rooms.filter((r) => r.n === n), here = p && mine.find((r) => inFace(p, r.face));
    if (here && p) { const s = this.spot({ ...p, z: here.z }, undefined, undefined, 250); if (s) return s; }
    for (const r of [...mine].sort((a, b) => b.face.area - a.face.area)) { const c = round(r.face.inner), s = this.spot({ x: c.x, y: c.y, z: r.z }, undefined, (q) => inFace(q, r.face), 400); if (s) return s; }
    return { x: p?.x ?? 0, y: p?.y ?? 0, z: y };
  }
}

/** Altura da rampa ou da escada íngreme no ponto (u, v) do desenho dela. Sobe da frente (+v) para o fundo. */
function slope(i: Item, u: number, v: number) {
  const { w, d, h } = i;
  if (i.type !== 'rampaL') return h * Math.max(0, Math.min(1, (d / 2 - v) / d));
  if (u < -w / 2 + 120) return v < -d / 2 + 120 ? h / 2 : (h / 2) * ((d / 2 - v) / (d - 120));
  return v < -d / 2 + 120 ? h / 2 + ((h / 2) * (u + w / 2 - 120)) / (w - 120) : 0;
}
