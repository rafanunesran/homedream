/**
 * Medidas das peças que sustentam: quanto cada parede, viga e pilar segura e quanto precisa engrossar para o peso que recebe.
 * Engrossar muda o peso da casa, então a conta se repete até as medidas pararem de mudar. É estimativa para o engenheiro conferir.
 */
import type { Floor, Item, Project, Pt, StructOpts, Wall } from './types';
import { BEAMS, growBeam, growPillar, PILLARS } from './beams';
import { nameOf } from './catalog';
import { inFace, lerp, roomFaces, syncRooms } from './geometry';
import { ends, roomFor } from './reinforce';
import { hopeful, MIN_WALL, reaches, simulate, strong, tonText, wallName, wallUse, type StructResult } from './structure';

/** Maior espessura que ainda vale a pena; daí em diante o caminho é pilar e viga. */
export const MAX_WALL = 40;
export type PartType = 'wall' | 'pillar' | 'beam';
export interface Part {
  floorId: string; id: string; type: PartType; name: string; at: Pt;
  /** Peso que a peça segura, em kN, e o esforço dividido pelo usual, antes e depois de engrossar. */
  load: number; use: number; after: number;
  now: string; need?: string;
  /** Rótulo curto da medida nova, para o mapa. */
  tag?: string;
  /** Aguenta o peso, mas está fina para a altura. */
  slim?: boolean;
  /** Por que engrossar não resolve. */
  fail?: string;
}
export interface Sized { project: Project; before: StructResult; after: StructResult; parts: Part[] }

const n1 = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
export const wallSize = (w: Wall) => `${n1(w.thickness)} cm`;
export const itemSize = (i: Item) => BEAMS.includes(i.type) ? `${n1(i.d)} × ${n1(i.h)} cm` : `${n1(Math.min(i.w, i.d))} × ${n1(Math.max(i.w, i.d))} cm`;
export const partType = (i: Item): PartType | null => (PILLARS.includes(i.type) ? 'pillar' : BEAMS.includes(i.type) ? 'beam' : null);

/** Espessura que a parede precisa ter para o peso, ou nada se nem a maior resolve. */
function wallNeed(w: Wall, f: Floor, load: number, floorAbove: boolean): number | null {
  const min = Math.max(floorAbove ? MIN_WALL.floor : MIN_WALL.roof, f.height / MIN_WALL.slim), fits = (t: number) => t >= min && wallUse({ ...w, thickness: t }, f, load).use <= 1;
  if (load < 1 || fits(w.thickness)) return w.thickness;
  for (let t = Math.floor(w.thickness / 5) * 5 + 5; t <= MAX_WALL; t += 5) if (fits(t)) return t;
  return null;
}

export async function sizeParts(source: Project, opts: StructOpts, step: (name: string, done: number) => Promise<void> | void = () => undefined): Promise<Sized> {
  const p = structuredClone(source), ROUNDS = 5, fails = new Map<string, string>();
  const hear = (k: number) => (s: string, at: number) => step(s, (k + at) / (ROUNDS + 1));
  const before = await simulate(source, opts, hear(0));
  let after = before;
  for (let round = 1; round <= ROUNDS; round++) {
    let changed = false;
    p.floors.forEach((f, n) => {
      for (const h of after.levels[n].holds) {
        if (h.type === 'wall') {
          const w = f.walls.find((k) => k.id === h.id)!, t = wallNeed(w, f, h.load, n < p.floors.length - 1);
          if (t === null) fails.set(w.id, `Nem com ${MAX_WALL} cm ela aguentaria. Ponha pilares e viga nela ou diminua as aberturas.`);
          // Uma parede curva é feita de vários trechos, todos da mesma espessura.
          else if (t > w.thickness) { for (const k of f.walls) if (k === w || (w.arc && k.arc === w.arc)) k.thickness = Math.max(k.thickness, t); changed = true; }
          continue;
        }
        const i = f.items.find((k) => k.id === h.id)!, old = { w: i.w, d: i.d, h: i.h };
        if (h.type === 'pillar') { if (!growPillar(i, f.height, h.load)) { Object.assign(i, old); fails.set(i.id, 'Engrossar não basta. Divida o peso com outro pilar.'); } }
        else if (h.use > 1) {
          const [a, b] = ends(i), top = i.elev + i.h, g = growBeam(i, h.moment ?? 0, Math.max(i.h, roomFor(f, a, b)), 30);
          if (g) Object.assign(i, g, { elev: top - g.h }); else fails.set(i.id, 'Não cabe uma viga maior aqui. Ponha um pilar no meio ou use viga de aço.');
        }
        if (old.w !== i.w || old.d !== i.d || old.h !== i.h) changed = true;
      }
    });
    if (!changed) break;
    after = await simulate(p, opts, hear(round));
  }

  const parts: Part[] = [];
  source.floors.forEach((f, n) => {
    const g = p.floors[n], rooms = roomFaces(f), hold = (id: string, r: StructResult) => r.levels[n].holds.find((h) => h.id === id);
    for (const w of f.walls) {
      const h = hold(w.id, before), base = { floorId: f.id, id: w.id, type: 'wall' as const, name: `Parede ${wallName(f, w, rooms)}`, at: lerp(w.a, w.b, 0.5), now: wallSize(w) };
      if (!h || !strong(w, f, opts)) {
        if (w.bearing && !w.hidden && w.state !== 'demolir') parts.push({ ...base, load: 0, use: 0, after: 0, fail: w.glass ? 'Vidro não sustenta laje.' : w.cobogo ? 'Cobogó não sustenta laje.' : 'Ela não chega ao teto, então não sustenta a laje.' });
        continue;
      }
      const to = g.walls.find((k) => k.id === w.id)!, fail = fails.get(w.id), grown = !fail && to.thickness > w.thickness;
      parts.push({ ...base, load: wallUse(w, f, h.load).N, use: h.use, after: hold(w.id, after)?.use ?? h.use, ...(grown && { need: wallSize(to), tag: wallSize(to), slim: h.use <= 1 }), fail });
    }
    for (const i of f.items) {
      const type = partType(i);
      if (!type || i.hidden || i.bearing === false) continue;
      const h = hold(i.id, before), room = rooms.find((r) => inFace(i, r.face))?.room.name, base = { floorId: f.id, id: i.id, type, name: `${nameOf(i)}${room ? ` em ${room}` : ''}`, at: { x: i.x, y: i.y }, now: itemSize(i) };
      if (!h) { parts.push({ ...base, load: 0, use: 0, after: 0, fail: type === 'beam' ? 'As pontas não chegam a uma parede estrutural nem a um pilar.' : hopeful(i) && reaches(i, f) ? 'Não há laje em cima deste pilar.' : 'Este pilar não vai do chão ao teto.' }); continue; }
      const to = g.items.find((k) => k.id === i.id)!, fail = fails.get(i.id), grown = !fail && itemSize(to) !== itemSize(i);
      parts.push({ ...base, load: Math.max(0, h.load), use: h.use, after: hold(i.id, after)?.use ?? h.use, ...(grown && { need: itemSize(to), tag: itemSize(to), slim: h.use <= 1 }), fail });
    }
  });
  return { project: p, before, after, parts };
}

/** Passa as medidas novas para a planta. Com `ids`, só as dessas peças. */
export function applySizes(p: Project, sized: Sized, ids?: string[]) {
  const want = new Set(sized.parts.filter((k) => k.need && (!ids || ids.includes(k.id))).map((k) => k.id));
  for (const f of p.floors) {
    const from = sized.project.floors.find((k) => k.id === f.id);
    if (!from) continue;
    const arcs = new Set(f.walls.filter((w) => want.has(w.id) && w.arc).map((w) => w.arc));
    let walls = false;
    for (const w of f.walls) if (want.has(w.id) || (w.arc && arcs.has(w.arc))) { const t = from.walls.find((k) => k.id === w.id)?.thickness; if (t && t !== w.thickness) { w.thickness = t; walls = true; } }
    for (const i of f.items) if (want.has(i.id)) { const to = from.items.find((k) => k.id === i.id); if (to) Object.assign(i, { w: to.w, d: to.d, h: to.h, elev: to.elev }); }
    if (walls) syncRooms(f);
  }
}

/** Uma frase com o resultado da peça. */
export function partText(k: Part) {
  if (k.fail && !k.load) return k.fail;
  const pct = Math.round(k.use * 100), holds = `Segura ${tonText(k.load)}`;
  if (k.fail) return `${holds}, ${pct}% do que ela costuma aguentar. ${k.fail}`;
  if (k.need) return k.slim ? `${holds} e aguenta o peso, mas é fina para uma peça estrutural. Precisa de ${k.need}.` : `${holds}, ${pct}% do que costuma aguentar com ${k.now}. Precisa de ${k.need}.`;
  return k.load < 1 ? `Quase não recebe peso. ${k.now} bastam.` : `${holds}, ${pct}% do que costuma aguentar. ${k.now} bastam.`;
}
