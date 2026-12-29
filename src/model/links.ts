/**
 * Paredes ligadas entre andares: as que têm o mesmo `link` mudam juntas.
 * A conta sai sempre da planta de antes da edição, para um arraste longo não ir acumulando erro no outro andar.
 */
import type { Floor, Project, Pt, Wall } from './types';
import { uid } from './types';
import { dragSide, editCopy, isolate, type Side } from './edit';
import { dist, movePoints, project as onto, pushEnd, same, unit, wallLen } from './geometry';

/** O que mudou: a posição da parede, uma quina solta ou o comprimento. */
export type LinkMode = 'linha' | 'quina' | 'tamanho';
/** Até onde o app procura a parede do outro andar, em cm. */
export const REACH = 100;

const cross = (a: Pt, b: Pt) => a.x * b.y - a.y * b.x, dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y, sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const plus = (p: Pt, v: Pt, k: number): Pt => ({ x: p.x + v.x * k, y: p.y + v.y * k });
const live = (w: Wall) => !w.hidden && !w.arc && w.state !== 'demolir';
const group = (f: Floor, link: string) => f.walls.filter((w) => w.link === link);
/** Pedaço da reta `o`, `d` que a parede ocupa. */
const span = (w: Side, o: Pt, d: Pt): [number, number] => { const s = [dot(d, sub(w.a, o)), dot(d, sub(w.b, o))]; return [Math.min(...s), Math.max(...s)]; };
const LOOK = ['thickness', 'made', 'fbk'] as const;

/** Andares em que há outra parede com a mesma ligação. */
export const linkedFloors = (p: Project, floorId: string, walls: Wall[]) => p.floors.filter((f) => f.id !== floorId && walls.some((w) => w.link && group(f, w.link).length));

/** Reta paralela mais próxima do outro andar, com as paredes que passam por cima ou por baixo de `side`. */
export function facing(side: Side, other: Floor): { off: number; walls: Wall[] } | null {
  const d = unit(side.a, side.b), n = { x: -d.y, y: d.x }, L = dist(side.a, side.b);
  const near = other.walls.filter(live).flatMap((w) => {
    if (Math.abs(cross(d, unit(w.a, w.b))) > 0.01) return [];
    const [s, e] = span(w, side.a, d), over = Math.min(L, e) - Math.max(0, s), off = dot(n, sub(w.a, side.a));
    return over > Math.min(30, L / 2, wallLen(w) / 2) && Math.abs(off) <= REACH ? [{ w, off }] : [];
  }).sort((p, q) => Math.abs(p.off) - Math.abs(q.off));
  return near.length ? { off: near[0].off, walls: near.filter((k) => Math.abs(k.off - near[0].off) < 1).map((k) => k.w) } : null;
}

/** Dá o mesmo código às duas listas de paredes, juntando ligações que já existiam. */
function tie(p: Project, walls: Wall[]) {
  const old = new Set(walls.flatMap((w) => (w.link ? [w.link] : []))), link = [...old][0] ?? uid();
  for (const f of p.floors) for (const w of f.walls) if (w.link && old.has(w.link)) w.link = link;
  for (const w of walls) w.link = link;
}

/**
 * Liga a parede escolhida à do andar vizinho. Quem anda até o lugar certo é sempre a parede de cima.
 * Devolve o projeto novo, ou por que não deu.
 */
export function linkWalls(p: Project, floorId: string, take: (f: Floor) => Wall[], side: Side, to: 'baixo' | 'cima'): { project: Project; moved: number } | { why: 'longe' | 'aperto' } {
  const n = p.floors.findIndex((f) => f.id === floorId), m = n + (to === 'baixo' ? -1 : 1), other = p.floors[m], hit = other && facing(side, other);
  if (!hit) return { why: 'longe' };
  const ids = new Set(hit.walls.map((w) => w.id)), up = Math.max(n, m), d = unit(side.a, side.b);
  const q: Project = { ...p, floors: p.floors.map((f, k) => (k === n || k === m ? structuredClone(f) : f)) };
  const mine = take(q.floors[n]), theirs = q.floors[m].walls.filter((w) => ids.has(w.id));
  const link = uid(), old = [...mine, ...theirs].map((w) => [w, w.link] as const);
  for (const w of [...mine, ...theirs]) w.link = link;
  let moved = 0;
  if (Math.abs(hit.off) > 0.01) {
    // Procurada a partir da escolhida, `off` leva dela até a vizinha; se a vizinha é a de cima, ela faz o caminho contrário.
    const off = up === n ? hit.off : -hit.off, set = up === n ? mine : theirs, base = set[0], spans = set.map((w) => span(w, base.a, d)), at = (s: number) => plus(base.a, d, s);
    const a = at(Math.min(...spans.map((s) => s[0]))), b = at(Math.max(...spans.map((s) => s[1])));
    const f = editCopy(q.floors[up], (g) => { moved = dragSide(g, a, b, off); });
    if (Math.abs(moved - off) > 0.5) return { why: 'aperto' };
    q.floors[up] = f;
  }
  // Paredes que já seguiam outras continuam seguindo: as ligações antigas entram na nova.
  const before = new Set(old.flatMap(([, l]) => (l ? [l] : [])));
  q.floors = q.floors.map((f) => (f.walls.some((w) => w.link && before.has(w.link)) ? { ...f, walls: f.walls.map((w) => (w.link && before.has(w.link) ? { ...w, link } : w)) } : f));
  return { project: q, moved: Math.abs(moved) };
}

/** Liga, em cada par de andares, todas as paredes que já estão uma em cima da outra. Devolve quantas paredes ganharam ligação. */
export function linkAligned(p: Project): number {
  let count = 0;
  for (let n = 1; n < p.floors.length; n++) for (const w of p.floors[n].walls.filter(live)) {
    const hit = facing(w, p.floors[n - 1]);
    if (!hit || Math.abs(hit.off) > 1 || hit.walls.every((k) => k.link && k.link === w.link)) continue;
    tie(p, [w, ...hit.walls]);
    count++;
  }
  return count;
}

/** Desfaz a ligação das paredes escolhidas, em todos os andares. */
export function unlink(p: Project, links: Iterable<string>) { const gone = new Set(links); for (const f of p.floors) for (const w of f.walls) if (w.link && gone.has(w.link)) w.link = undefined; }

/**
 * Leva para os outros andares o que mudou nas paredes ligadas do andar `floorId`.
 * Devolve o nome do andar que não teve espaço, e aí a edição toda não vale.
 */
export function syncLinks(before: Project, now: Project, floorId: string, mode: LinkMode = 'linha'): { project: Project } | { stuck: string } {
  const old = before.floors.find((f) => f.id === floorId), cur = now.floors.find((f) => f.id === floorId);
  if (!old || !cur || old.walls === cur.walls) return { project: now };
  const links = [...new Set(old.walls.flatMap((w) => (w.link ? [w.link] : [])))].filter((l) => before.floors.some((f) => f !== old && group(f, l).length));
  if (!links.length) return { project: now };

  interface Move { link: string; o: Pt; d: Pt; n: Pt; off: number; /** Só um pedaço da reta ligada andou. */ part?: [number, number]; fresh?: string }
  const moves: Move[] = [], looks: { link: string; v: Partial<Wall>; part?: Side }[] = [], ends: { link: string; from: Pt; to: Pt; other: Pt }[] = [], drop: string[] = [], rename = new Map<string, string>();
  for (const link of links) {
    const was = group(old, link), is = group(cur, link);
    if (!is.length) continue;
    if (is.some((w) => w.arc)) { drop.push(link); continue; }
    if (mode !== 'linha') {
      for (const w of is) { const b = was.find((k) => k.id === w.id); if (b) for (const [e, r] of [['a', 'b'], ['b', 'a']] as const) if (!same(b[e], w[e], 0.05)) ends.push({ link, from: b[e], to: w[e], other: b[r] }); }
      continue;
    }
    const o = was[0].a, d = unit(was[0].a, was[0].b), n = { x: -d.y, y: d.x };
    const rows = is.filter((w) => Math.abs(cross(d, unit(w.a, w.b))) < 0.01).map((w) => ({ w, off: dot(n, sub(w.a, o)), s: span(w, o, d) }));
    const gone = rows.filter((r) => Math.abs(r.off) > 0.05), whole = gone.length === rows.length;
    for (const off of new Set(gone.map((r) => Math.round(r.off * 100) / 100))) {
      const set = gone.filter((r) => Math.abs(r.off - off) < 0.02), exact = set[0].off;
      if (whole && set.length === gone.length) { moves.push({ link, o, d, n, off: exact }); continue; }
      // O pedaço que andou sozinho passa a ter uma ligação própria.
      const fresh = uid();
      for (const r of set) rename.set(r.w.id, fresh);
      moves.push({ link, o, d, n, off: exact, part: [Math.min(...set.map((r) => r.s[0])), Math.max(...set.map((r) => r.s[1]))], fresh });
    }
    const edits = rows.filter((r) => Math.abs(r.off) <= 0.05).flatMap(({ w }) => {
      const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, b = was.find((k) => onto(m, k.a, k.b).d < 1), v = Object.fromEntries(LOOK.filter((k) => b && b[k] !== w[k]).map((k) => [k, w[k]]));
      return Object.keys(v).length ? [{ w, v: v as Partial<Wall> }] : [];
    });
    const all = edits.length === is.length;
    for (const { w, v } of edits) looks.push({ link, v, ...(!all && { part: { a: w.a, b: w.b } }) });
  }
  if (!moves.length && !looks.length && !ends.length && !drop.length) return { project: now };
  // A parede que vai na frente anda primeiro, para abrir espaço para as de trás quando o cômodo inteiro se move.
  const lead = (m: Move) => dot(m.o, m.n) * Math.sign(m.off);
  moves.sort((p, q) => lead(q) - lead(p));

  let stuck = '';
  const floors = now.floors.map((f) => {
    if (f.id === floorId) return !rename.size && !drop.length ? f : { ...f, walls: f.walls.map((w) => (rename.has(w.id) ? { ...w, link: rename.get(w.id) } : w.link && drop.includes(w.link) ? { ...w, link: undefined } : w)) };
    const base = before.floors.find((k) => k.id === f.id);
    if (!base || !base.walls.some((w) => w.link && links.includes(w.link))) return f;
    return editCopy(base, (g) => {
      for (const m of moves) {
        const mine = group(g, m.link);
        if (!mine.length) continue;
        const spans = mine.map((w) => span(w, m.o, m.d));
        let lo = Math.min(...spans.map((s) => s[0])), hi = Math.max(...spans.map((s) => s[1]));
        if (m.part) { lo = Math.max(lo, m.part[0]); hi = Math.min(hi, m.part[1]); if (hi - lo < 5) continue; }
        // A linha é a da própria parede de lá, que pode ter ficado uma fração de cm ao lado.
        const at = (s: number) => plus(plus(m.o, m.n, dot(m.n, sub(mine[0].a, m.o))), m.d, s), a = at(lo), b = at(hi);
        if (m.fresh) for (const w of isolate(g, a, b)) if (w.link === m.link) w.link = m.fresh;
        if (Math.abs(dragSide(g, a, b, m.off) - m.off) > 0.5) stuck = f.name;
      }
      for (const l of looks) for (const w of (l.part ? isolate(g, l.part.a, l.part.b) : group(g, l.link))) if (w.link === l.link) Object.assign(w, l.v);
      if (mode === 'quina') { const go = ends.filter((e, k) => group(g, e.link).some((w) => same(w.a, e.from, 1) || same(w.b, e.from, 1)) && ends.findIndex((q) => same(q.from, e.from, 1)) === k); if (go.length) movePoints(g, go.map(({ from, to }) => ({ from: { ...from }, to: { ...to } }))); }
      if (mode === 'tamanho') for (const e of ends) for (const w of group(g, e.link)) for (const k of ['a', 'b'] as const) if (same(w[k], e.from, 1)) pushEnd(g, w.id, k, dist(e.to, e.other) - dist(e.from, e.other));
      for (const w of g.walls) if (w.link && drop.includes(w.link)) w.link = undefined;
    });
  });
  return stuck ? { stuck } : { project: { ...now, floors } };
}
