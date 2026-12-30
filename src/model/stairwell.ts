/** Escadas no andar: altura que vencem, ajuste das medidas e furo na laje de cima. */
import type { Floor, Item, Pt } from './types';
import { corners, turn } from './arrange';
import { itemDef } from './catalog';
import { SLAB } from './geometry';
import { checkStair, kindOfStair, opening, rightSize } from './stairs';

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
