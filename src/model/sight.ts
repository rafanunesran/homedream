/** Occlusion culling do passeio: que cômodos dá para ver de um ponto, olhando pelos vãos da planta. */
import type { Floor, Opening, Pt } from './types';
import { inFace, lerp, unit, wallLen, type Face } from './geometry';
import { openness } from './openings';

/** Lado de fora da casa. */
export const OUT = -1;
interface Gap { a: Pt; b: Pt; rooms: [number, number] }
/** Porta comum fechada tapa a vista. Os outros modelos podem ter vidro, então contam como abertos. */
const shut = (o: Opening) => !o.style && ['porta', 'portaDupla', 'garagem', 'celeiro', 'sanfonada'].includes(o.kind) && openness(o) < 0.02;

export function gaps(floor: Floor, faces: Face[]): Gap[] {
  const out: Gap[] = [], room = (p: Pt) => faces.findIndex((f) => inFace(p, f));
  for (const w of floor.walls) {
    const L = wallLen(w);
    if (L < 1) continue;
    const d = unit(w.a, w.b), off = w.thickness / 2 + 3, add = (t0: number, t1: number) => {
      const a = lerp(w.a, w.b, Math.max(0, t0)), b = lerp(w.a, w.b, Math.min(1, t1));
      // Um vão pode dar para mais de um cômodo quando outra parede encosta nele.
      for (const t of [0.1, 0.5, 0.9]) {
        const m = lerp(a, b, t), rooms: [number, number] = [room({ x: m.x - d.y * off, y: m.y + d.x * off }), room({ x: m.x + d.y * off, y: m.y - d.x * off })];
        if (rooms[0] !== rooms[1] && !out.some((g) => g.a.x === a.x && g.a.y === a.y && g.b.x === b.x && g.b.y === b.y && g.rooms.join() === rooms.join())) out.push({ a, b, rooms });
      }
    };
    if (w.glass || w.cobogo || w.hidden || w.state === 'demolir' || Math.min(w.height ?? floor.height, w.heightB ?? w.height ?? floor.height) < floor.height - 5) { for (let i = 0; i < 6; i++) add(i / 6, (i + 1) / 6); continue; }
    for (const o of floor.openings) if (o.wallId === w.id && !shut(o)) add(o.t - o.width / 2 / L, o.t + o.width / 2 / L);
  }
  return out;
}

/** Arco visto do ponto: começo e tamanho, em radianos. */
type Arc = [number, number];
const TURN = Math.PI * 2, wrap = (a: number) => ((a % TURN) + TURN) % TURN;
function arcOf(eye: Pt, g: Gap): Arc | null {
  const a = Math.atan2(g.a.y - eye.y, g.a.x - eye.x), b = Math.atan2(g.b.y - eye.y, g.b.x - eye.x), k = wrap(b - a);
  return k <= Math.PI ? [a, k] : [b, TURN - k];
}
function meet(p: Arc | null, q: Arc): Arc | null {
  if (!p) return q;
  const s = wrap(q[0] - p[0]);
  if (s <= p[1]) return [q[0], Math.min(q[1], p[1] - s)];
  const r = wrap(p[0] - q[0]);
  return r <= q[1] ? [p[0], Math.min(p[1], q[1] - r)] : null;
}
const near = (p: Pt, g: Gap) => { const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y, t = Math.max(0, Math.min(1, ((p.x - g.a.x) * dx + (p.y - g.a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - g.a.x - dx * t, p.y - g.a.y - dy * t); };

/** Índices dos cômodos à vista, com `OUT` para o lado de fora. O cálculo erra sempre para o lado de mostrar. */
export function inSight(eye: Pt, faces: Face[], list: Gap[]): Set<number> {
  const from = faces.findIndex((f) => inFace(eye, f)), seen = new Set([from]);
  // No meio de um vão a pessoa está nos dois cômodos.
  const start = new Set([from, ...list.filter((g) => near(eye, g) < 45).flatMap((g) => g.rooms)]);
  let steps = 0;
  const go = (room: number, arc: Arc | null, path: Gap[]) => {
    seen.add(room);
    if (path.length > 7 || ++steps > 4000) { if (steps > 4000) faces.forEach((_, i) => seen.add(i)); return; }
    for (const g of list) {
      if (path.includes(g) || !g.rooms.includes(room)) continue;
      const next = near(eye, g) < 45 ? arc : meet(arc, arcOf(eye, g)!);
      if (next || near(eye, g) < 45) go(g.rooms[0] === room ? g.rooms[1] : g.rooms[0], next, [...path, g]);
    }
  };
  start.forEach((r) => go(r, null, []));
  return seen;
}
