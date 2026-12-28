/** Área de um andar novo, tirada das paredes do andar de baixo. Móveis nunca vêm junto. */
import type { Floor, Opening, Pt, Wall } from './types';
import { uid } from './types';
import { addWall, clampOpening, detectFaces, dist, inside, lerp, project, roomFaces, same, syncRooms, unit, wallLen } from './geometry';
import { dragSide, roomSides, type Side } from './edit';
import { newFloor } from './templates';

export type Front = 'frente' | 'fundos' | 'esquerda' | 'direita';
export interface Setback { side: Front; depth: number }

interface Edge extends Side { src: Wall; inner: boolean }

const cross = (a: Pt, b: Pt) => a.x * b.y - a.y * b.x;
const INDOOR: Opening['kind'][] = ['porta', 'portaDupla', 'correr', 'vao', 'arco', 'celeiro', 'sanfonada'];
const WINDOW: Opening['kind'][] = ['janela', 'basculante', 'fixa', 'redonda', 'veneziana'];

/** "1º andar", "2º andar"... pulando os nomes que já existem. */
export function nextFloorName(floors: Floor[]) {
  let n = floors.length;
  while (floors.some((f) => f.name === `${n}º andar`)) n++;
  return `${n}º andar`;
}

/** Trechos de parede em volta dos cômodos escolhidos. `inner` marca os que separam dois deles. */
function edgesOf(base: Floor, roomIds: string[]): Edge[] {
  const loops = roomFaces(base).filter(({ room }) => roomIds.includes(room.id)).flatMap(({ face }) => [face.poly, ...face.holes]);
  const raw = loops.flatMap((l) => l.map((a, i) => ({ a, b: l[(i + 1) % l.length] })));
  const out: Edge[] = [];
  for (const { a, b } of raw) {
    // A divisória aparece uma vez em cada cômodo; fica só a primeira.
    if (out.some((e) => same(e.a, b, 1) && same(e.b, a, 1))) continue;
    const m = lerp(a, b, 0.5), d = unit(a, b);
    const src = base.walls.find((w) => project(m, w.a, w.b).d < 1 && Math.abs(cross(d, unit(w.a, w.b))) < 0.05);
    if (src) out.push({ a, b, src, inner: raw.some((e) => same(e.a, b, 1) && same(e.b, a, 1)) });
  }
  return out;
}

/** Junta trechos em sequência na mesma reta, para uma fachada ser uma parede só. */
function joinEdges(edges: Edge[]): Edge[] {
  const list = edges.map((e) => ({ ...e }));
  for (let i = 0; i < list.length; i++) for (let j = 0; j < list.length; j++) {
    const p = list[i], q = list[j];
    if (i === j || p.inner !== q.inner || p.src.thickness !== q.src.thickness || Math.abs(cross(unit(p.a, p.b), unit(q.a, q.b))) > 0.001) continue;
    const ends = same(p.b, q.a, 1) ? [p.a, q.b] : same(p.b, q.b, 1) ? [p.a, q.a] : same(p.a, q.a, 1) ? [p.b, q.b] : same(p.a, q.b, 1) ? [p.b, q.a] : null;
    // Pontas para o mesmo lado seriam paredes sobrepostas, não uma continuação.
    if (!ends || dist(ends[0], ends[1]) < Math.max(dist(p.a, p.b), dist(q.a, q.b))) continue;
    [p.a, p.b] = ends;
    list.splice(j, 1);
    if (j < i) i--;
    j = -1;
  }
  return list;
}

function bringOpenings(base: Floor, floor: Floor, outer: Set<string>) {
  for (const o of base.openings) {
    const from = base.walls.find((w) => w.id === o.wallId);
    if (!from) continue;
    const at = lerp(from.a, from.b, o.t), d = unit(from.a, from.b);
    const wall = floor.walls.find((w) => project(at, w.a, w.b).d < 1 && Math.abs(cross(d, unit(w.a, w.b))) < 0.05);
    // Porta para fora daria no vazio: na fachada só entram janelas.
    if (!wall || !(outer.has(wall.id) ? WINDOW : [...INDOOR, ...WINDOW]).includes(o.kind) || wallLen(wall) < o.width) continue;
    const e = unit(wall.a, wall.b), turned = d.x * e.x + d.y * e.y < 0;
    const copy: Opening = { ...o, id: uid(), wallId: wall.id, t: project(at, wall.a, wall.b).t };
    if (turned) { copy.flipSide = !o.flipSide; copy.flipHinge = !o.flipHinge; }
    clampOpening(copy, wall);
    floor.openings.push(copy);
  }
}

/** Fachada mais longa entre as que ficam na ponta do lado pedido. */
function facade(floor: Floor, side: Front): Side | null {
  const axis = side === 'frente' || side === 'fundos' ? 'y' : 'x', other = axis === 'y' ? 'x' : 'y';
  const sign = side === 'frente' || side === 'direita' ? 1 : -1;
  const flat = detectFaces(floor.walls).flatMap(roomSides).filter((s) => Math.abs(s.a[axis] - s.b[axis]) < 0.5);
  const edge = Math.max(...flat.map((s) => s.a[axis] * sign));
  const on = flat.filter((s) => s.a[axis] * sign > edge - 1);
  if (!on.length) return null;
  // Com divisórias, a fachada tem um trecho por cômodo: junta os que se tocam.
  const spans = on.map((s) => [Math.min(s.a[other], s.b[other]), Math.max(s.a[other], s.b[other])]).sort((p, q) => p[0] - q[0]);
  const runs: number[][] = [];
  for (const s of spans) { const l = runs.at(-1); if (l && s[0] <= l[1] + 1) l[1] = Math.max(l[1], s[1]); else runs.push([...s]); }
  const [lo, hi] = runs.reduce((p, q) => (q[1] - q[0] > p[1] - p[0] ? q : p));
  const point = (v: number) => ({ [axis]: on[0].a[axis], [other]: v }) as unknown as Pt;
  const forward = on[0].b[other] > on[0].a[other];
  return forward ? { a: point(lo), b: point(hi) } : { a: point(hi), b: point(lo) };
}

export interface FloorPlan { name: string; roomIds: string[]; partitions: boolean; setback?: Setback }

/** Monta o andar novo sobre `base`. Sem cômodos escolhidos, vem em branco. Nulo quando o recuo não cabe. */
export function floorAbove(base: Floor, { name, roomIds, partitions, setback }: FloorPlan): Floor | null {
  const f: Floor = { ...newFloor(name), height: base.height, exteriorColor: base.exteriorColor };
  const edges = edgesOf(base, roomIds);
  const outer = new Set<string>();
  for (const e of joinEdges(edges.filter((k) => partitions || !k.inner))) {
    const w: Wall = { ...e.src, id: uid(), a: { ...e.a }, b: { ...e.b } };
    f.walls.push(w);
    if (!e.inner) outer.add(w.id);
  }
  if (partitions) {
    const chosen = roomFaces(base).filter(({ room }) => roomIds.includes(room.id));
    const holds = (poly: Pt[], p: Pt) => inside(p, poly) || poly.some((a, i) => project(p, a, poly[(i + 1) % poly.length]).d < 1);
    // Meias paredes e pedaços soltos dentro dos cômodos.
    for (const w of base.walls) if (chosen.some(({ face }) => holds(face.poly, w.a) && holds(face.poly, w.b) && holds(face.poly, lerp(w.a, w.b, 0.5)))) addWall(f, w.a, w.b, w.thickness, { hidden: w.hidden, glass: w.glass, cobogo: w.cobogo, height: w.height, heightB: w.heightB });
    f.rooms = chosen.map(({ room }) => ({ ...room, id: uid(), roof: undefined }));
    bringOpenings(base, f, outer);
  }
  if (setback) {
    const s = facade(f, setback.side);
    if (!s || Math.abs(dragSide(f, s.a, s.b, setback.depth) - setback.depth) > 1) return null;
    // Recuo que deixa um cômodo estreito demais não serve de opção.
    if (roomFaces(f).some(({ face }) => face.area < 20000)) return null;
  }
  syncRooms(f);
  return f;
}

export const floorArea = (f: Floor) => detectFaces(f.walls).reduce((s, k) => s + k.area, 0);
