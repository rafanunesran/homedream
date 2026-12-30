/** Encaixe do alçapão e da saída da escada em cima da escada que chega ao telhado. */
import type { Floor, Item, Pt, RoofExtra } from './types';
import { turn } from './arrange';
import { itemDef } from './catalog';
import { HOUSE } from './roof';
import { opening, kindOfStair } from './stairs';
import { placedTreads } from './stairwell';

/** Até onde a peça é puxada para cima da escada. */
const PULL = 300;
const reaches = (i: Item, f: Floor) => !i.hidden && (itemDef(i.type).stairs || i.type === 'escadaMarinheiro') && i.elev + i.h > f.height * 0.8;
/** Lugar, medida e giro da peça sobre a escada mais perto. Nulo sem escada por perto. */
export function overStair(f: Floor, kind: RoofExtra['kind'], at: Pt): Pick<RoofExtra, 'x' | 'y' | 'w' | 'd' | 'rot'> | null {
  if (kind !== 'alcapao' && kind !== 'casaEscada') return null;
  const s = f.items.filter((i) => reaches(i, f)).map((i) => ({ i, far: Math.hypot(i.x - at.x, i.y - at.y) })).filter((k) => k.far < PULL).sort((a, b) => a.far - b.far)[0]?.i;
  if (!s) return null;
  const put = (p: Pt): Pt => { const q = turn({ x: s.flip ? -p.x : p.x, y: p.y }, s.rot); return { x: s.x + q.x, y: s.y + q.y }; }, ladder = s.type === 'escadaMarinheiro', X = Math.max(30, s.w / 2), Y = s.d / 2;
  const hole = (ladder ? [{ x: -X, y: -Y }, { x: X, y: -Y }, { x: X, y: Y }, { x: -X, y: Y }] : opening(s.type, s, f.height - s.elev) ?? [{ x: 0, y: -Y }]).map(put);
  const l = kindOfStair(s.type) ? placedTreads(s) : null, end = l?.at(-1) ?? put({ x: 0, y: ladder ? Y : -Y }), before = l?.at(-2) ?? s, L = Math.hypot(end.x - before.x, end.y - before.y) || 1, out = { x: (end.x - before.x) / L, y: (end.y - before.y) / L };
  // A porta da casinha fica do lado em que a escada chega.
  const house = kind === 'casaEscada', rot = house ? (Math.round((Math.atan2(-out.x, out.y) * 180) / Math.PI) + 360) % 360 : s.rot;
  const all = house ? [...hole, ...[-45, 45].map((k) => ({ x: end.x + out.x * 115 - out.y * k, y: end.y + out.y * 115 + out.x * k }))] : hole;
  const q = all.map((p) => turn(p, -rot)), x0 = Math.min(...q.map((p) => p.x)), x1 = Math.max(...q.map((p) => p.x)), y0 = Math.min(...q.map((p) => p.y)), y1 = Math.max(...q.map((p) => p.y)), rim = house ? (HOUSE.wall + 4) * 2 : 0, c = turn({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, rot);
  return { x: Math.round(c.x), y: Math.round(c.y), w: Math.max(house ? 200 : 60, Math.ceil(x1 - x0 + rim)), d: Math.max(house ? 200 : 60, Math.ceil(y1 - y0 + rim)), rot };
}
