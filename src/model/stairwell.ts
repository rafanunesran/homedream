/** Escadas no andar: altura que vencem, ajuste das medidas e furo na laje de cima. */
import type { Floor, Item, Pt } from './types';
import { corners, overlap, turn } from './arrange';
import { itemDef } from './catalog';
import { SLAB } from './geometry';
import { checkStair, isOpenStair, kindOfStair, opening, rightSize, stair, treads, undersides } from './stairs';

/** Do pé da escada até o piso de cima. */
export const riseOf = (i: Pick<Item, 'elev'>, f: Pick<Floor, 'height'>) => f.height + SLAB - i.elev;
/** Só confere escadas que vão de um andar ao outro; as mais baixas podem levar a um mezanino ou desnível. */
const climbsAll = (i: Item, f: Floor) => i.h > riseOf(i, f) * 0.7;
export const stairCheck = (i: Item, f: Floor) => (kindOfStair(i.type) ? checkStair(i.type, i, climbsAll(i, f) ? riseOf(i, f) : i.h) : null);

/** Dá à escada a altura do andar e o tamanho certo. O canto do fundo, onde ela chega ou vira, fica no lugar. */
export function fitStair(i: Item, f: Floor) {
  if (!itemDef(i.type).stairs) return;
  const to = rightSize(i.type, i, climbsAll(i, f) ? riseOf(i, f) : i.h), kind = kindOfStair(i.type);
  const side = kind === 'l' ? 1 : kind === 'leque' ? -1 : 0, by = turn({ x: (side * (i.flip ? -1 : 1) * (to.w - i.w)) / 2, y: kind === 'caracol' || kind === 'curva' ? 0 : (to.d - i.d) / 2 }, i.rot);
  Object.assign(i, to, { x: i.x + by.x, y: i.y + by.y });
}

/** Muda o pé-direito. As escadas que iam até o piso de cima continuam chegando nele, com os degraus recalculados. */
export function setFloorHeight(f: Floor, height: number) {
  const tall = f.items.filter((i) => itemDef(i.type).stairs && Math.abs(i.h - riseOf(i, f)) < 6);
  f.height = height;
  for (const i of tall) i.h = riseOf(i, f);
}

/** Furos que as escadas deste andar abrem na laje de cima. */
export function stairHoles(f: Floor): Pt[][] {
  return f.items.filter((i) => itemDef(i.type).stairs && !i.hidden).flatMap((i) => {
    if (/^elevador/.test(i.type)) return [corners(i)];
    if (!climbsAll(i, f)) return [];
    const l = opening(i.type, i, f.height - i.elev);
    return l ? [l.map((p) => { const q = turn({ x: i.flip ? -p.x : p.x, y: p.y }, i.rot); return { x: i.x + q.x, y: i.y + q.y }; })] : [];
  });
}

/** Aberturas na laje: as desenhadas à mão e as das escadas do andar de baixo. */
export const slabHoles = (floor: Floor, below?: Floor) => [
  ...(floor.areas ?? []).filter((a) => a.kind === 'vao').map((a) => a.pts),
  ...(below ? stairHoles(below) : []),
];

/* ---------- Espaço embaixo ---------- */

/** Degraus no lugar em que estão na planta, com o alto e a altura livre embaixo, a partir do piso. */
export function placedTreads(i: Item) {
  const low = undersides(i.type, i);
  return treads(i.type, i).map((t, k) => {
    const at = turn({ x: i.flip ? -t.x : t.x, y: t.y }, i.rot);
    return { x: i.x + at.x, y: i.y + at.y, w: t.w, d: t.d, rot: i.rot + (t.r ?? 0) * (i.flip ? -1 : 1), top: i.elev + t.top, free: low[k] ? i.elev + low[k] : 0 };
  });
}
/** O ponto está em cima de algum degrau? Fora deles, a caixa da escada é espaço livre. */
export const onTread = (p: Pt, i: Item, pad = 0) => !kindOfStair(i.type) || placedTreads(i).some((t) => { const q = turn({ x: p.x - t.x, y: p.y - t.y }, -t.rot); return Math.abs(q.x) <= t.w / 2 + pad && Math.abs(q.y) <= t.d / 2 + pad; });

export interface Beneath { stair: Item; /** Altura livre no lugar do móvel. */ free: number; /** O móvel cabe ali. */ fits: boolean }
/** Como o móvel fica em relação a uma escada. Nulo quando não passa por nenhum degrau. */
export function beneath(item: Item, s: Item): Beneath | null {
  if (item.id === s.id || s.hidden || !kindOfStair(s.type) || kindOfStair(item.type)) return null;
  const over = placedTreads(s).filter((t) => item.elev < t.top && overlap(item, t, Math.min(4, item.w * 0.3, item.d * 0.3)));
  if (!over.length) return null;
  const free = Math.min(...over.map((t) => t.free));
  return { stair: s, free, fits: item.elev + item.h <= free + 0.5 };
}
export const stairOver = (item: Item, f: Floor): Beneath | null => f.items.filter((k) => isOpenStair(k.type)).map((k) => beneath(item, k)).find((k) => k) ?? null;

/** Onde sobra mais altura embaixo da escada: no meio do segundo lanço, ou perto do alto das retas. */
export function roomiest(i: Item): Pt {
  const s = stair(i.type, i)!, l = placedTreads(i), k = s.b ? l.slice(s.a + s.turn) : l.slice(Math.floor(l.length * 0.6));
  return { x: k.reduce((a, t) => a + t.x, 0) / k.length, y: k.reduce((a, t) => a + t.y, 0) / k.length };
}
/** Alturas livres para mostrar: sob o patamar e sob o segundo lanço, ou na metade de cima das retas. */
export function roomBelow(i: Item): { landing?: number; high: number } | null {
  if (!isOpenStair(i.type)) return null;
  const s = stair(i.type, i)!, low = undersides(i.type, i).map((v) => v + i.elev);
  return s.b ? { landing: low[s.a], high: low[s.a + s.turn] } : { high: low[Math.floor(low.length / 2)] };
}
