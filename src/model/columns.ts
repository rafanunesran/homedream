/** Colunas dentro das paredes estruturais. São itens comuns do andar: pertencem à parede quando o centro fica na linha dela. */
import type { Floor, Item, Project, Pt, Wall } from './types';
import { corners } from './arrange';
import { BEAMS, hopeful, PILLARS, reaches } from './beams';
import { itemDef } from './catalog';
import { dist, lerp, project as onto, unit, wallLen } from './geometry';
import { newItem } from './templates';

/** Maior distância entre colunas para elas levarem sozinhas o peso da parede, em cm. */
export const SPACING = 400;
/** Distância entre centros que ainda deixa parede entre duas colunas. */
const APART = 60, W = 30, D = 20;

const inLine = (i: Pt, w: Wall) => onto(i, w.a, w.b).d < Math.max(6, w.thickness / 2);
const real = (w: Wall) => !w.hidden && w.state !== 'demolir';
const angle = (w: Wall) => { const d = unit(w.a, w.b); return (Math.atan2(d.y, d.x) * 180) / Math.PI; };

export interface Embedded { item: Item; /** Posição ao longo da parede, em cm. */ s: number; along: number; across: number; /** Paredes que dividem a coluna, nos encontros. */ walls: number }
/** Colunas que a parede tem dentro e que vão do chão ao teto. */
export function embedded(w: Wall, f: Floor): Embedded[] {
  const L = wallLen(w);
  return f.items.filter((i) => hopeful(i) && reaches(i, f) && inLine(i, w)).map((item) => {
    const turned = Math.abs(Math.sin(((item.rot - angle(w)) * Math.PI) / 180)) > 0.7;
    return { item, s: onto(item, w.a, w.b).t * L, along: turned ? item.d : item.w, across: turned ? item.w : item.d, walls: Math.max(1, f.walls.filter((k) => real(k) && inLine(item, k)).length) };
  }).sort((a, b) => a.s - b.s);
}
/** Maior trecho sem coluna, contando as pontas da parede. */
export const widest = (w: Wall, l: Embedded[]) => { const s = [0, ...l.map((c) => c.s), wallLen(w)]; return Math.max(...s.slice(1).map((v, k) => v - s[k])); };

/** Porta, janela ou escada no caminho do pilar, neste andar. */
export function blocked(f: Floor, q: Pt) {
  return f.openings.some((o) => {
    const w = f.walls.find((k) => k.id === o.wallId);
    if (!w || w.state === 'demolir') return false;
    const h = onto(q, w.a, w.b), near = Math.abs(h.t - o.t) * wallLen(w) - o.width / 2;
    // Na linha da parede, o pilar de 30 cm não entra no vão. Na frente de uma porta, sobra o espaço de passar.
    return h.d < w.thickness / 2 + 12 ? near < 14.5 : o.sill < 30 && h.d < w.thickness / 2 + 90 && near < 14.5;
  }) || f.items.some((i) => !i.hidden && itemDef(i.type).stairs && dist(i, q) < 400 && (() => { const c = corners({ ...i, w: i.w + 20, d: i.d + 20 }), s = c.map((a, k) => { const b = c[(k + 1) % 4]; return (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x); }); return s.every((v) => v > 0) || s.every((v) => v < 0); })());
}

/** Quantas colunas cabem, no máximo. */
export const mostColumns = (w: Wall) => Math.min(12, Math.max(0, Math.floor(wallLen(w) / 80)));

/**
 * Deixa a parede com `count` colunas, espalhadas por igual e fora das portas e janelas. Devolve quantas ficaram.
 * As que seguram uma viga ou um pilar do andar de cima não saem do lugar.
 */
export function setColumns(p: Project, floorId: string, wallId: string, count: number): number {
  const n = p.floors.findIndex((k) => k.id === floorId), f = p.floors[n], w = f?.walls.find((k) => k.id === wallId);
  if (!w) return 0;
  const L = wallLen(w), at = (s: number) => lerp(w.a, w.b, s / L), all = embedded(w, f);
  const tips = f.items.filter((i) => !i.hidden && BEAMS.includes(i.type)).flatMap((i) => { const c = corners({ ...i, d: 0 }); return [c[0], c[1]]; }), above = (p.floors[n + 1]?.items ?? []).filter(hopeful);
  const stuck = all.filter((c) => c.item.locked || c.walls > 1 || tips.some((q) => dist(q, c.item) < 35) || above.some((q) => dist(q, c.item) < 35)), loose = all.filter((c) => !stuck.includes(c)).map((c) => c.item);
  const taken = stuck.map((c) => c.s), spots = Array.from({ length: Math.floor((L - 30) / 5) + 1 }, (_, k) => 15 + k * 5).filter((s) => !blocked(f, at(s)) && !f.walls.some((k) => k !== w && real(k) && inLine(at(s), k)));
  const put = (want: number) => { const s = spots.filter((v) => taken.every((t) => Math.abs(t - v) >= APART)).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0]; if (s === undefined) return false; taken.push(s); return true; };
  const add = Math.max(0, count - stuck.length), fresh: number[] = [];
  for (let k = 0; k < add; k++) {
    let want = ((k + 1) * L) / (add + 1);
    // Com colunas fixas no caminho, a próxima vai para o meio do maior espaço vazio.
    if (stuck.length) { const s = [0, ...[...taken].sort((a, b) => a - b), L]; const g = s.slice(1).map((v, j) => ({ d: v - s[j], m: (v + s[j]) / 2 })).sort((a, b) => b.d - a.d)[0]; want = g.m; }
    if (!put(want)) break;
    fresh.push(taken.at(-1)!);
  }
  f.items = f.items.filter((i) => !loose.includes(i));
  fresh.sort((a, b) => a - b).forEach((s, k) => { const q = at(s), old = loose[k]; f.items.push(old ? { ...old, x: q.x, y: q.y, rot: (angle(w) + 360) % 360 } : { ...newItem('coluna', q.x, q.y, (angle(w) + 360) % 360), w: W, d: D, h: f.height, bearing: true }); });
  return stuck.length + fresh.length;
}

/** Coluna arrastada para perto de uma parede entra na linha dela. */
export function snapToWallLine(i: Item, to: Pt, f: Floor): { x: number; y: number; rot: number } | null {
  if (!PILLARS.includes(i.type)) return null;
  const near = f.walls.filter(real).map((w) => ({ w, h: onto(to, w.a, w.b) })).filter(({ w, h }) => h.d < w.thickness / 2 + 8).sort((a, b) => a.h.d - b.h.d)[0];
  return near ? { x: near.h.q.x, y: near.h.q.y, rot: (angle(near.w) + 360) % 360 } : null;
}

/** Depois de arrastar uma parede ou um cômodo, leva junto as colunas que estavam dentro dela. */
export function followWalls(base: Floor, f: Floor) {
  const old = new Map(base.items.map((i) => [i.id, i])), same = (w: Wall) => base.walls.some((k) => dist(k.a, w.a) < 0.5 && dist(k.b, w.b) < 0.5);
  for (const i of f.items) {
    const was = old.get(i.id);
    if (!PILLARS.includes(i.type) || !was || was.x !== i.x || was.y !== i.y) continue;
    const from = base.walls.find((w) => real(w) && inLine(i, w));
    if (!from || f.walls.some((w) => real(w) && inLine(i, w))) continue;
    const d = unit(from.a, from.b), to = f.walls.filter((w) => { if (!real(w) || same(w)) return false; const e = unit(w.a, w.b), h = onto(i, w.a, w.b); return Math.abs(d.x * e.y - d.y * e.x) < 0.05 && Math.abs((h.q.x - i.x) * d.x + (h.q.y - i.y) * d.y) < 1; }).sort((a, b) => onto(i, a.a, a.b).d - onto(i, b.a, b.b).d)[0];
    if (to) { const q = onto(i, to.a, to.b).q; i.x = q.x; i.y = q.y; }
  }
}
