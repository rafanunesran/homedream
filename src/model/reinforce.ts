/**
 * Correção automática: põe e ajusta vigas e pilares até os avisos da simulação sumirem, simulando de novo a cada passo.
 * É pré-dimensionamento para o engenheiro conferir. O que não couber fica na lista, sem forçar.
 */
import type { Floor, Item, Project, Pt, StructOpts, Wall } from './types';
import { corners } from './arrange';
import { BEAMS, beamUse, pillarCap, PILLARS, slenderness } from './beams';
import { itemDef, nameOf } from './catalog';
import { dist, inFace, lerp, project as onto, roomFaces, unit, wallLen } from './geometry';
import { hopeful, reaches, simulate, strong, type StructIssue, type StructResult } from './structure';
import { newItem } from './templates';

export interface Change { floorId: string; kind: 'pilar' | 'viga' | 'ajuste'; text: string; n: number }
export interface Reinforced { project: Project; before: StructResult; after: StructResult; changes: Change[]; /** Objetos novos ou mudados. */ ids: string[] }

/** Altura livre embaixo de uma viga que passa pelo cômodo. */
const CLEAR = 210;
const MAX_H = 60, STEP = 5;
/** Vão que ainda cabe numa viga de concreto ou de aço antes de pedir pilar no meio. */
const CONCRETE = 700, STEEL = 1100;
const up5 = (v: number) => Math.ceil(v / STEP) * STEP;
const mid = (a: Pt, b: Pt) => lerp(a, b, 0.5);
const ends = (i: Item) => { const c = corners({ ...i, d: 0 }); return [c[0], c[1]] as const; };
const shiftBy = (p: Pt, d: Pt, k: number): Pt => ({ x: p.x + d.x * k, y: p.y + d.y * k });

/** Avisos que vigas e pilares podem resolver. */
export const canFix = (i: StructIssue) => i.level !== 'dica' ? !i.key.startsWith('semApoio') : /^(verga|pilarFino|pilarBaixo)/.test(i.key);

export async function reinforce(source: Project, opts: StructOpts, step: (name: string, done: number) => Promise<void> | void = () => undefined): Promise<Reinforced> {
  const p = structuredClone(source), { floors } = p, tries = new Map<string, number>(), ROUNDS = 14;
  const hear = (name: string, k: number) => (s: string, at: number) => step(`${name}: ${s.toLowerCase()}`, k + at / (ROUNDS + 2));
  const before = await simulate(source, opts, hear('Antes', 0));
  let after = before, fine = true;
  for (let round = 1; round <= ROUNDS; round++) {
    const todo = after.issues.filter((i) => canFix(i) && (tries.get(i.key) ?? 0) < 4).sort((a, b) => order(a) - order(b));
    let changed = false;
    if (todo.length) {
      // Um tipo de problema por vez: resolver um costuma mudar os outros.
      const first = order(todo[0]);
      // Trechos curtos primeiro: os pilares deles servem de apoio para as vigas compridas.
      if (todo[0].key.startsWith('solta')) {
        const runs = todo.filter((i) => order(i) === first).flatMap((i) => { tries.set(i.key, (tries.get(i.key) ?? 0) + 1); return (i.runs ?? []).map((run) => ({ n: floors.findIndex((f) => f.id === i.floorId) - 1, run })); });
        for (const { n, run } of runs.sort((a, b) => dist(...a.run) - dist(...b.run))) if (n >= 0 && carry(n, ...run)) changed = true;
      }
      for (const i of todo) { if (order(i) !== first && changed) break; if (i.key.startsWith('solta')) continue; tries.set(i.key, (tries.get(i.key) ?? 0) + 1); if (solve(i)) changed = true; }
    }
    if (changed) { cutAtPillars(); resize(after); }
    if (!changed && fine) break;
    // A malha grossa basta para procurar; a resposta final sai sempre da malha fina.
    fine = !changed;
    after = await simulate(p, opts, hear(`Tentativa ${round}`, round / (ROUNDS + 2)), fine ? undefined : 1100);
  }
  if (!fine) after = await simulate(p, opts, hear('Conferindo', ROUNDS / (ROUNDS + 2)));
  return { project: p, before, after, ...describe(source, p) };

  function order(i: StructIssue) { return ['pilarBaixo', 'vigaSolta', 'pilarSolto', 'solta', 'balanco', 'laje', 'verga', 'viga', 'semViga', 'pilarete', 'carga', 'fina'].indexOf(i.key.split(':')[0]) + 1 || 20; }

  function solve(i: StructIssue): boolean {
    const n = floors.findIndex((f) => f.id === i.floorId), f = floors[n], kind = i.key.split(':')[0], id = i.sel?.id, item = f.items.find((k) => k.id === id);
    if (kind === 'pilarBaixo' && item) { item.h = f.height - item.elev; return true; }
    if (kind === 'vigaSolta' && item && i.runs) {
      const [a, b] = i.runs[0], d = unit(a, b), s = seat(n, a, { x: -d.x, y: -d.y }), e = seat(n, b, d);
      if (!s || !e) return false;
      lay(item, s, e, f);
      return true;
    }
    if (kind === 'pilarSolto' && item) return n > 0 && !!column(n - 1, item, 0);
    if (kind === 'balanco') { const e = edgeAt(n, i.at); return !!e && carry(n, ...e); }
    if (kind === 'laje') return halve(n, i.at);
    if (['verga', 'viga', 'semViga', 'pilarete'].includes(kind)) return overOpening(f, n, id!, kind);
    if (kind === 'carga' || kind === 'fina') return (i.walls ?? []).map((w) => frameWall(n, w)).some(Boolean);
    if ((kind === 'pilar' || kind === 'pilarFino') && item) return thicken(item, f, after.levels[n].holds.find((h) => h.id === id)?.load ?? 0);
    if (kind === 'vigaFina' && item) return stiffen(n, item, after.levels[n].holds.find((h) => h.id === id)?.moment ?? 0);
    return false;
  }

  /* ---------- Onde pode ter pilar ---------- */

  /** Porta, janela ou escada no caminho do pilar, neste andar. */
  function blocked(f: Floor, q: Pt) {
    return f.openings.some((o) => { const w = f.walls.find((k) => k.id === o.wallId); if (!w || w.state === 'demolir') return false; const h = onto(q, w.a, w.b), L = wallLen(w); const near = Math.abs(h.t - o.t) * L - o.width / 2;
      // Na linha da parede, o pilar de 30 cm não entra no vão. Na frente de uma porta, sobra o espaço de passar.
      return h.d < w.thickness / 2 + 12 ? near < 14.5 : o.sill < 30 && h.d < w.thickness / 2 + 90 && near < 14.5; })
      || f.items.some((i) => !i.hidden && itemDef(i.type).stairs && dist(i, q) < 400 && (() => { const c = corners({ ...i, w: i.w + 20, d: i.d + 20 }), s = c.map((a, k) => { const b = c[(k + 1) % 4]; return (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x); }); return s.every((v) => v > 0) || s.every((v) => v < 0); })());
  }
  function pillarAt(f: Floor, q: Pt, reach: number) { return f.items.filter((i) => hopeful(i) && reaches(i, f)).sort((a, b) => dist(a, q) - dist(b, q)).find((i) => dist(i, q) < reach); }
  /** Andares por onde o pilar desce até o chão. O térreo que passa do subsolo já está no terreno. */
  function shaft(n: number, q: Pt) { const l: number[] = []; for (let k = n; k >= 0; k--) { if (k < n && floors[k].sub && !roomFaces(floors[k]).some((r) => inFace(q, r.face)) && !onWall(k, q, 15)) break; l.push(k); } return l; }
  function free(n: number, q: Pt) { return shaft(n, q).every((k) => pillarAt(floors[k], q, 30) || !blocked(floors[k], q)); }

  /** Pilar em `q` do andar `n` até o chão, ou perto dali, na direção `along`. Devolve o ponto em que ficou. */
  function column(n: number, q: Pt, slack = 45, along: Pt = { x: 1, y: 0 }): Pt | null {
    const old = pillarAt(floors[n], q, Math.max(30, Math.min(slack, 40)));
    if (old && shaft(n, old).every((k) => pillarAt(floors[k], old, 30))) return { x: old.x, y: old.y };
    const at = old ? { x: old.x, y: old.y } : [0, 15, -15, 30, -30, 45, -45, 60, -60].filter((k) => Math.abs(k) <= slack).map((k) => shiftBy(q, along, k)).find((k) => free(n, k));
    if (!at || !free(n, at)) return null;
    for (const k of shaft(n, at)) {
      const f = floors[k];
      if (pillarAt(f, at, 30)) continue;
      const w = onWall(k, at, 12), d = w && unit(w.a, w.b);
      f.items.push({ ...newItem('coluna', at.x, at.y, d ? (Math.atan2(d.y, d.x) * 180) / Math.PI : 0), w: 30, d: 20, h: f.height });
    }
    return at;
  }
  function onWall(n: number, q: Pt, reach: number): Wall | undefined { return floors[n].walls.filter((w) => strong(w, floors[n], opts) && onto(q, w.a, w.b).d < reach).sort((a, b) => onto(q, a.a, a.b).d - onto(q, b.a, b.b).d)[0]; }

  /** Primeira parede que sustenta ou pilar no caminho, com o caminho todo dentro da casa. */
  function ray(n: number, q: Pt, d: Pt, reach: number, near = 25): Pt | null {
    const f = floors[n], rooms = roomFaces(f);
    let best = Infinity;
    for (const w of f.walls) if (strong(w, f, opts)) {
      const e = { x: w.b.x - w.a.x, y: w.b.y - w.a.y }, k = d.x * e.y - d.y * e.x;
      if (Math.abs(k) < 1e-6 * wallLen(w)) continue;
      const s = ((w.a.x - q.x) * e.y - (w.a.y - q.y) * e.x) / k, t = ((w.a.x - q.x) * d.y - (w.a.y - q.y) * d.x) / k;
      if (s > near && s < best && t >= -0.01 && t <= 1.01) best = s;
    }
    for (const i of f.items) if (hopeful(i) && reaches(i, f)) { const s = (i.x - q.x) * d.x + (i.y - q.y) * d.y; if (s > near && s < best && dist(i, shiftBy(q, d, s)) < 15) best = s; }
    if (best > reach || !rooms.some((r) => inFace(shiftBy(q, d, best / 2), r.face))) return null;
    return shiftBy(q, d, best);
  }
  /** Apoio para a ponta de uma viga: pilar que já existe, pilar novo, ou parede quando não cabe pilar. */
  function land(n: number, q: Pt, along: Pt): Pt | null {
    const w = onWall(n, q, 20);
    // Porta ou janela no lugar: desliza um pouco pela parede, para o pilar não sobrar no meio do cômodo.
    const at = (w && column(n, q, 0)) || (w && column(n, q, 30, unit(w.a, w.b))) || column(n, q, 45, along);
    if (at) return at;
    return w && !blocked(floors[n], q) ? q : null;
  }
  function seat(n: number, q: Pt, out: Pt): Pt | null {
    const f = floors[n], old = pillarAt(f, q, 35), w = onWall(n, q, 35);
    if (old) return land(n, old, out);
    if (w) return land(n, onto(q, w.a, w.b).q, out);
    // Dentro da casa vale esticar a viga até a próxima parede, em vez de pôr um pilar no cômodo.
    const far = ray(n, q, out, 400);
    return land(n, far ?? q, out);
  }

  /* ---------- Vigas ---------- */

  function lay(i: Item, a: Pt, b: Pt, f: Floor) { const c = mid(a, b), L = dist(a, b), h = i.h; Object.assign(i, { x: c.x, y: c.y, w: L, rot: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, elev: f.height - h }); }
  function beamsOf(f: Floor) { return f.items.filter((i) => !i.hidden && BEAMS.includes(i.type) && i.elev + i.h >= f.height - 25); }
  function covered(f: Floor, a: Pt, b: Pt) { return beamsOf(f).some((i) => { const [s, e] = ends(i); return onto(a, s, e).d < 20 && onto(b, s, e).d < 20; }); }
  /** Altura que cabe no trecho: acima das portas quando a viga corre na parede, ou deixando passagem quando cruza o cômodo. */
  function roomFor(f: Floor, a: Pt, b: Pt) {
    const m = mid(a, b), w = f.walls.find((k) => k.state !== 'demolir' && !k.hidden && onto(a, k.a, k.b).d < 15 && onto(b, k.a, k.b).d < 15 && onto(m, k.a, k.b).d < 15);
    if (!w) return Math.min(MAX_H, f.height - CLEAR);
    const L = wallLen(w), s = [onto(a, w.a, w.b).t, onto(b, w.a, w.b).t].sort((x, y) => x - y);
    const heads = f.openings.filter((o) => o.wallId === w.id && o.t + o.width / 2 / L > s[0] && o.t - o.width / 2 / L < s[1]).map((o) => o.sill + o.height);
    return Math.min(MAX_H, f.height - Math.max(0, ...heads));
  }
  function beam(n: number, a: Pt, b: Pt): boolean {
    const f = floors[n], L = dist(a, b);
    if (L < 40 || covered(f, a, b)) return false;
    const room = roomFor(f, a, b), steel = Math.max(30, up5(L / 12)) > room, h = steel ? Math.max(20, up5(L / 20)) : Math.max(30, up5(L / 12));
    if (h > room) return false;
    const w = onWall(n, mid(a, b), 12), i = newItem(steel ? 'vigaMetalica' : 'vigaConcreto', 0, 0);
    Object.assign(i, { h, d: steel ? 15 : Math.max(15, Math.min(20, w?.thickness ?? 15)) });
    lay(i, a, b, f);
    f.items.push(i);
    return true;
  }
  /** Viga embaixo de um trecho solto, com pilares onde ela não acha parede. */
  function carry(n: number, a: Pt, b: Pt): boolean {
    const d = unit(a, b), back = { x: -d.x, y: -d.y };
    if (covered(floors[n], a, b)) return false;
    const s = seat(n, a, back), e = seat(n, b, d);
    return !!s && !!e && chain(n, s, e, CONCRETE);
  }
  /** Paredes que sustentam e pilares cruzados pela linha de `s` a `e`, onde uma viga pode se apoiar. */
  function crossings(n: number, s: Pt, e: Pt): Pt[] {
    const f = floors[n], d = unit(s, e), L = dist(s, e), out: number[] = [];
    for (const w of f.walls) if (strong(w, f, opts)) {
      const v = { x: w.b.x - w.a.x, y: w.b.y - w.a.y }, k = d.x * v.y - d.y * v.x;
      if (Math.abs(k) < 0.2 * wallLen(w)) continue;
      const u = ((w.a.x - s.x) * v.y - (w.a.y - s.y) * v.x) / k, t = ((w.a.x - s.x) * d.y - (w.a.y - s.y) * d.x) / k;
      if (t > -0.01 && t < 1.01) out.push(u);
    }
    for (const i of f.items) if (hopeful(i) && reaches(i, f) && onto(i, s, e).d < 15) out.push(onto(i, s, e).t * L);
    return out.filter((u) => u > 60 && u < L - 60).sort((x, y) => x - y).map((u) => shiftBy(s, d, u));
  }
  /** Sequência de vigas de `s` a `e`. Usa as paredes do caminho e só põe pilar solto quando o vão passa de `most`. */
  function chain(n: number, s: Pt, e: Pt, most: number): boolean {
    const d = unit(s, e), stops = [s], marks = [...crossings(n, s, e), e];
    let from = s;
    while (from !== e) {
      // Apoio mais longe que ainda cabe em uma viga; se nenhum couber, o próximo, com pilares no meio.
      const past = dist(s, from) + 60, ahead = marks.filter((q) => q === e || dist(s, q) > past), fit = ahead.filter((q) => dist(from, q) <= most).reverse();
      let next = fit.map((q) => (q === e ? e : land(n, q, d))).find(Boolean) ?? null;
      if (!next) { next = ahead[0] === e ? e : land(n, ahead[0], d) ?? e; const k = Math.ceil(dist(from, next) / most); for (let j = 1; j < k; j++) { const c = column(n, lerp(from, next, j / k), 60, d); if (!c) return false; stops.push(c); } }
      stops.push(next);
      from = next;
    }
    return stops.slice(1).map((q, j) => beam(n, stops[j], q)).some(Boolean);
  }
  /** Beirada da laje mais perto do ponto. */
  function edgeAt(n: number, q: Pt): [Pt, Pt] | null {
    const f = floors[n], above = floors[n + 1];
    const loops = [...roomFaces(f).map((r) => r.face.poly), ...(above ? [...roomFaces(above).map((r) => r.face.poly), ...(above.areas ?? []).filter((a) => ['laje', 'deck', 'agua', 'vao'].includes(a.kind)).map((a) => a.pts), ...f.items.filter((i) => itemDef(i.type).stairs).map((i) => corners(i))] : [])];
    const all = loops.flatMap((l) => l.map((a, i) => [a, l[(i + 1) % l.length]] as [Pt, Pt])).filter(([a, b]) => dist(a, b) > 60 && !covered(f, a, b));
    const best = all.sort((x, y) => onto(q, ...x).d - onto(q, ...y).d)[0];
    return best && onto(q, ...best).d < 60 ? best : null;
  }
  /** Divide um vão grande com uma viga pelo ponto que mais desce, no sentido mais curto. */
  function halve(n: number, q: Pt): boolean {
    const f = floors[n], w = f.walls.filter((k) => strong(k, f, opts)).sort((a, b) => onto(q, a.a, a.b).d - onto(q, b.a, b.b).d)[0];
    if (!w) return false;
    const u = unit(w.a, w.b), v = { x: -u.y, y: u.x };
    const options = [u, v].flatMap((d) => { const s = { x: -d.y, y: d.x }; return [0, 20, -20, 40, -40, 60, -60, 80, -80].flatMap((k) => {
      const c = shiftBy(q, s, k), a = ray(n, c, { x: -d.x, y: -d.y }, 1500, 5), b = ray(n, c, d, 1500, 5);
      if (!a || !b || covered(f, a, b)) return [];
      const L = dist(a, b);
      return [{ a, b, L, cost: L + Math.abs(k) + (free(n, a) ? 0 : 250) + (free(n, b) ? 0 : 250) + (L > STEEL ? 900 : 0) }];
    }); }).sort((a, b) => a.cost - b.cost);
    for (const o of options.slice(0, 3)) {
      const d = unit(o.a, o.b), s = land(n, o.a, d), e = land(n, o.b, d), tall = f.height - CLEAR;
      const most = Math.max(CONCRETE < tall * 12 ? CONCRETE : tall * 12, Math.min(STEEL, tall * 20));
      if (s && e && chain(n, s, e, most)) return true;
    }
    return false;
  }
  /** Pilares e vigas dentro da parede, tirando o peso dela. */
  function frameWall(n: number, id: string): boolean {
    const f = floors[n], w = f.walls.find((k) => k.id === id);
    if (!w) return false;
    const L = wallLen(w), d = unit(w.a, w.b), at = (s: number) => shiftBy(w.a, d, s), can = Array.from({ length: Math.floor(L / 10) + 1 }, (_, k) => k * 10).concat(L).filter((s) => free(n, at(s)));
    let s = can[0];
    if (s === undefined || s > 60 || can.at(-1)! < L - 60) return false;
    const stops = [s], last = can.at(-1)!;
    while (last - s > 50) { const next = last - s <= 450 ? last : can.filter((k) => k > s + 60 && k <= s + 450).at(-1) ?? can.find((k) => k > s + 450)!; stops.push(next); s = next; }
    const put = stops.map((k) => column(n, at(k), 15, d));
    if (put.some((k) => !k)) return false;
    return put.slice(1).map((q, k) => beam(n, put[k]!, q!)).some(Boolean);
  }
  function overOpening(f: Floor, n: number, id: string, kind: string): boolean {
    const o = f.openings.find((k) => k.id === id), w = o && f.walls.find((k) => k.id === o.wallId);
    if (!o || !w) return false;
    const L = wallLen(w), d = unit(w.a, w.b), at = (s: number) => shiftBy(w.a, d, s), a = o.t * L - o.width / 2, b = o.t * L + o.width / 2;
    if (kind === 'pilarete') {
      const prev = Math.max(...f.openings.filter((k) => k.wallId === w.id && k.id !== id).map((k) => k.t * L + k.width / 2).filter((k) => k <= a + 1)), gap = a - prev;
      if (gap < 19) return false;
      // Aqui o pilar ocupa o próprio pedaço de parede entre as duas aberturas.
      const q = at((a + prev) / 2);
      if (!shaft(n, q).slice(1).every((k) => pillarAt(floors[k], q, 30) || !blocked(floors[k], q))) return false;
      for (const k of shaft(n, q)) if (!pillarAt(floors[k], q, 20)) floors[k].items.push({ ...newItem('coluna', q.x, q.y, (Math.atan2(d.y, d.x) * 180) / Math.PI), w: k === n ? Math.min(30, Math.floor(gap)) : 30, d: 20, h: floors[k].height });
      return true;
    }
    const near = (s: number, sign: 1 | -1) => [15, 25, 35, 45, 60, 80, 100].map((k) => s + sign * k).filter((k) => k >= -1 && k <= L + 1).find((k) => free(n, at(k)));
    const s = near(a, -1) ?? (a < 60 && free(n, at(0)) ? 0 : undefined), e = near(b, 1) ?? (L - b < 60 && free(n, at(L)) ? L : undefined);
    if (s === undefined || e === undefined || roomFor(f, at(s), at(e)) < Math.max(20, up5((e - s) / 20))) return false;
    const p0 = column(n, at(s), 0, d), p1 = column(n, at(e), 0, d);
    return !!p0 && !!p1 && beam(n, p0, p1);
  }

  /* ---------- Tamanhos ---------- */

  function thicken(i: Item, f: Floor, load: number): boolean {
    const old = `${i.w}|${i.d}`;
    if (i.type !== 'pilarMetalico' && i.type !== 'pilarMadeira') { if (i.w <= i.d) { i.w = Math.max(19, i.w); i.d = Math.max(i.d, 19); } else { i.d = Math.max(19, i.d); } }
    for (let k = 0; k < 12 && load > 0.95 * pillarCap(i, f.height); k++) { if (i.w > i.d * 1.5 || itemDef(i.type).round) i.d = Math.min(60, i.d + STEP); else i.w = Math.min(80, i.w + STEP); if (itemDef(i.type).round) i.w = i.d; }
    return old !== `${i.w}|${i.d}`;
  }
  function stiffen(n: number, i: Item, moment: number): boolean {
    const f = floors[n], [a, b] = ends(i), room = Math.max(i.h, roomFor(f, a, b)), old = JSON.stringify(i);
    const grow = (wide: number) => { for (const d of [i.d, 20, 25, 30].filter((k, j) => k >= i.d && (!j || k <= wide))) for (let h = up5(i.h); h <= room; h += STEP) if (beamUse({ ...i, d, h }, moment * 1.05) <= 0.95) { Object.assign(i, { d, h, elev: f.height - h }); return true; } return false; };
    if (grow(onWall(n, mid(a, b), 12) ? 20 : 25)) return old !== JSON.stringify(i);
    if (i.type === 'vigaConcreto') { const keep = { ...i }; Object.assign(i, { type: 'vigaMetalica', color: itemDef('vigaMetalica').color, d: 15, h: Math.max(20, up5(i.w / slenderness('vigaMetalica'))) }); if (grow(30)) return true; Object.assign(i, keep); }
    // Não cabe viga maior: divide o vão com um pilar.
    const c = i.w > 250 ? column(n, mid(a, b), 60, unit(a, b)) : null;
    return !!c && split(f, i, c);
  }
  function split(f: Floor, i: Item, c: Pt) { const [a, b] = ends(i), more = { ...i, id: newItem(i.type, 0, 0).id }; lay(i, a, c, f); lay(more, c, b, f); f.items.push(more); return true; }
  /** Viga que passa por cima de um pilar vira duas, uma de cada lado. */
  function cutAtPillars() {
    for (const f of floors) for (let again = true; again;) {
      again = false;
      for (const i of beamsOf(f)) {
        const [a, b] = ends(i), c = f.items.find((k) => hopeful(k) && reaches(k, f) && dist(k, a) > 60 && dist(k, b) > 60 && onto(k, a, b).d < 15);
        if (c) { split(f, i, { x: c.x, y: c.y }); again = true; break; }
      }
    }
  }
  /** Aproveita a rodada para acertar vigas e pilares que já passaram do limite. */
  function resize(r: StructResult) { r.levels.forEach((l, n) => { for (const h of l.holds) { const i = h.type === 'pillar' && h.use > 1 && floors[n].items.find((k) => k.id === h.id); if (i) thicken(i, floors[n], h.load); } }); }
}

/** Resume o que mudou, para a pessoa decidir. */
function describe(source: Project, p: Project) {
  const changes: Change[] = [], ids: string[] = [];
  p.floors.forEach((f, n) => {
    const old = new Map(source.floors[n].items.map((i) => [i.id, i])), rooms = roomFaces(f), count = new Map<string, Change>();
    for (const i of f.items) {
      if (!PILLARS.includes(i.type) && !BEAMS.includes(i.type)) continue;
      const o = old.get(i.id), pillar = PILLARS.includes(i.type);
      if (o && JSON.stringify(o) === JSON.stringify(i)) continue;
      ids.push(i.id);
      const size = pillar ? `${Math.round(Math.min(i.w, i.d))} × ${Math.round(Math.max(i.w, i.d))} cm` : `${Math.round(i.d)} × ${Math.round(i.h)} cm`;
      const room = pillar && !f.walls.some((w) => w.state !== 'demolir' && !w.hidden && onto(i, w.a, w.b).d < w.thickness / 2 + 40) ? rooms.find((r) => inFace(i, r.face))?.room.name : undefined;
      const text = o ? `${nameOf(o)} ajustad${/^(Viga|Coluna|Treliça)/.test(nameOf(o)) ? 'a' : 'o'} para ${size}` : pillar ? `de ${size}${room ? `, no meio de ${room}` : ''}` : `${i.type === 'vigaMetalica' ? 'de aço' : 'de concreto'}, ${size}`;
      const key = `${o ? i.id : pillar}${text}`, c = count.get(key);
      if (c) c.n++; else { const v: Change = { floorId: f.id, kind: o ? 'ajuste' : pillar ? 'pilar' : 'viga', text, n: 1 }; count.set(key, v); changes.push(v); }
    }
  });
  const rank = { pilar: 0, viga: 1, ajuste: 2 };
  return { changes: changes.sort((a, b) => rank[a.kind] - rank[b.kind]), ids };
}
