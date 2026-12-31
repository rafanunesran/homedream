/** Um cômodo sozinho: o andar só com ele, as paredes que o cercam e o que está dentro. Serve para ver, nunca para gravar. */
import { outline } from './bend';
import { corners } from './arrange';
import { dist, inFace, lerp, onBody, project as onto, roomFaces, SLAB, unit, wallLen, type Face } from './geometry';
import type { Floor, Item, Opening, Project, Pt, Room, Wall } from './types';

/** Trecho de uma parede que cerca o cômodo, de `t0` a `t1` da parede inteira. */
interface Piece { wall: Wall; from: string; t0: number; t1: number }
interface Shell { room: Room; face: Face; pieces: Piece[]; walls: Wall[]; rooms: Room[] }

/** Guarda o último resultado: a tela pergunta a cada quadro e as paredes só podem ser refeitas quando mudam. */
function last<A extends unknown[], R>(fn: (...a: A) => R) {
  let was: A | null = null, made: R;
  return (...a: A): R => { if (!was || a.some((v, i) => v !== was![i])) { made = fn(...a); was = a; } return made; };
}

const shell = last((walls: Wall[], rooms: Room[], id: string): Shell | null => {
  const hit = roomFaces({ walls, rooms } as Floor).find((r) => r.room.id === id);
  if (!hit) return null;
  const { room, face } = hit, loops = [face.poly, ...face.holes], pieces: Piece[] = [];
  const rim = (p: Pt) => loops.some((l) => l.some((a, i) => onto(p, a, l[(i + 1) % l.length]).d < 1));
  for (const w of walls) {
    if (wallLen(w) < 1) continue;
    const cuts = [0, 1, ...loops.flat().filter((p) => onBody(p, w)).map((p) => onto(p, w.a, w.b).t)].sort((p, q) => p - q), kept: [number, number][] = [];
    for (let i = 1; i < cuts.length; i++) {
      const [t0, t1] = [cuts[i - 1], cuts[i]], mid = lerp(w.a, w.b, (t0 + t1) / 2);
      if (t1 - t0 < 1e-6 || !(rim(mid) || inFace(mid, face))) continue;
      if (kept.length && Math.abs(kept.at(-1)![1] - t0) < 1e-6) kept.at(-1)![1] = t1; else kept.push([t0, t1]);
    }
    kept.forEach(([t0, t1], n) => {
      const high = (t: number) => w.height! + ((w.heightB ?? w.height!) - w.height!) * t;
      pieces.push({ from: w.id, t0, t1, wall: t0 === 0 && t1 === 1 ? w : { ...w, id: n ? `${w.id}~${n}` : w.id, a: lerp(w.a, w.b, t0), b: lerp(w.a, w.b, t1), ...(w.height !== undefined ? { height: high(t0), heightB: high(t1) } : {}) } });
    });
  }
  return { room, face, pieces, walls: pieces.map((p) => p.wall), rooms: [room] };
});

const openings = last((s: Shell, all: Opening[]) => all.flatMap((o) => {
  const p = s.pieces.find((k) => k.from === o.wallId && o.t >= k.t0 && o.t <= k.t1);
  return !p ? [] : p.t0 === 0 && p.t1 === 1 ? [o] : [{ ...o, wallId: p.wall.id, t: (o.t - p.t0) / (p.t1 - p.t0) }];
}));
/** Dentro do cômodo, ou embutido numa parede dele. */
const within = (s: Shell, p: Pt) => inFace(p, s.face) || s.walls.some((w) => onto(p, w.a, w.b).d <= w.thickness / 2);
const items = last((s: Shell, all: Item[], keep: string) => { const ids = keep.split(' '); return all.filter((i) => ids.includes(i.id) || within(s, i)); });

const compose = last((floor: Floor, s: Shell, ops: Opening[], its: Item[]): Floor => {
  const all = (l: Pt[]) => l.every((p) => within(s, p));
  return {
    ...floor, walls: s.walls, rooms: s.rooms, openings: ops, items: its, sub: undefined, roof: undefined, backdrop: undefined,
    labels: floor.labels?.filter((l) => within(s, l)), notes: floor.notes?.filter((l) => within(s, l)), dims: floor.dims?.filter((d) => all([d.a, d.b])),
    lines: floor.lines?.filter((l) => all(l.pts)), areas: floor.areas?.filter((a) => all(a.pts)),
  };
});

/** O andar só com o cômodo `id`. `keep` são móveis que continuam à vista mesmo fora dele, como o que está escolhido. */
export function onlyRoom(floor: Floor, id: string, keep: string[] = []): Floor {
  const s = shell(floor.walls, floor.rooms, id);
  return s ? compose(floor, s, openings(s, floor.openings), items(s, floor.items, keep.join(' '))) : floor;
}
/** O ponto está no cômodo isolado? */
export const inRoom = (floor: Floor, id: string, p: Pt) => { const s = shell(floor.walls, floor.rooms, id); return !s || within(s, p); };
/** Nome da parede inteira de que um trecho faz parte. */
export const wholeId = (id: string) => id.split('~')[0];

/** Projeto só com o cômodo, posto no chão. `lift` é a altura em que ele fica na casa, em cm. */
export const roomProject = last((project: Project, floor: Floor): Project => ({ ...project, base: 0, floors: [floor] }));
export function liftOf(p: Project, id: string) {
  let y = (p.base ?? 0) - p.floors.filter((f) => f.sub).reduce((a, f) => a + f.height + SLAB, 0);
  for (const f of p.floors) { if (f.id === id) return y; y += f.height + SLAB; }
  return 0;
}

/**
 * Paredes em que cada móvel alto ou pendurado está encostado pelo lado maior. Quando a parede some da vista,
 * ele some junto: cortina, quadro e armário vistos por trás tapariam o cômodo.
 */
export function backs(floor: Floor): Map<string, string> {
  const out = new Map<string, string>();
  for (const i of floor.items) {
    const hung = i.elev >= 90 || /^(cortina|persiana)/.test(i.type);
    // O box de vidro fica: dá para ver através dele.
    if (!hung && (i.elev + i.h < 150 || i.w < 50 || /^box/.test(i.type))) continue;
    const c = i.bend ? outline(i) : corners(i);
    let best = 0, wall = '';
    for (const w of floor.walls) {
      if (w.hidden) continue;
      const d = unit(w.a, w.b);
      let len = 0;
      c.forEach((a, k) => {
        const b = c[(k + 1) % c.length], u = unit(a, b);
        if (Math.abs(u.x * d.x + u.y * d.y) > 0.95 && onto(lerp(a, b, 0.5), w.a, w.b).d < w.thickness / 2 + 12) len = Math.max(len, dist(a, b));
      });
      if (len > best + 0.5) { best = len; wall = w.id; }
    }
    if (wall) out.set(i.id, wall);
  }
  return out;
}
