/** Conferência da planta: o que costuma dar errado em uma casa de verdade. */
import type { Floor, Item, Pt, Selection } from './types';
import { overlap, turn } from './arrange';
import { beneath, stairCheck } from './stairwell';
import { kindOfStair } from './stairs';
import { gearSize } from './gear';
import { itemDef, nameOf } from './catalog';
import { openingName } from './openings';
import { itemsInRoom } from './edit';
import { BEAMS, PILLARS } from './beams';
import { kindOf } from './generate';
import { detectFaces, dist, inFace, lerp, project as onto, roomFaces, unit, wallShape, type Face } from './geometry';

export interface Issue { key: string; level: 'erro' | 'aviso' | 'dica'; text: string; sel: Selection; at: Pt }

const onEdge = (face: Face, p: Pt) => face.poly.some((a, i) => onto(p, a, face.poly[(i + 1) % face.poly.length]).d < 2);
/** Porta para gente passar, não janela. */
const passes = (sill: number) => sill < 40;
/** Pilares e vigas ficam dentro das paredes e se encontram: é assim mesmo. */
const frame = (i: Item) => PILLARS.includes(i.type) || BEAMS.includes(i.type);

export function checkFloor(f: Floor): Issue[] {
  const out: Issue[] = [], faces = roomFaces(f), m2 = (v: number) => (v / 1e4).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const ops = f.openings.flatMap((o) => { const w = f.walls.find((k) => k.id === o.wallId); return w && w.state !== 'demolir' ? [{ o, w, c: lerp(w.a, w.b, o.t) }] : []; });
  const linked = new Set<string>();
  for (const w of f.walls) if (w.hidden || w.state === 'demolir') { const c = lerp(w.a, w.b, 0.5); for (const r of faces) if (onEdge(r.face, c)) linked.add(r.room.id); }

  for (const { room, face } of faces) {
    const mine = ops.filter((k) => onEdge(face, k.c)), kind = kindOf(room.name), sel: Selection = { type: 'room', id: room.id };
    const stairs = itemsInRoom(f, face).some((i) => itemDef(i.type).stairs);
    if (!mine.some((k) => passes(k.o.sill)) && !linked.has(room.id) && !stairs) out.push({ key: `porta:${room.id}`, level: 'erro', text: `${room.name} não tem porta nem passagem.`, sel, at: room });
    // Só conta como janela a que dá para fora da casa.
    const windows = mine.filter(({ o, w, c }) => { const d = unit(w.a, w.b), k = w.thickness / 2 + 4; return (o.sill >= 40 || ['correr', 'fixa'].includes(o.kind)) && [1, -1].some((s) => { const p = { x: c.x - d.y * k * s, y: c.y + d.x * k * s }; return !faces.some((r) => inFace(p, r.face)); }); });
    const glass = windows.reduce((s, k) => s + k.o.width * k.o.height, 0), stay = kind === 'quarto' || kind === 'infantil' || kind === 'sala' || kind === 'cozinha' || kind === 'escritorio';
    if (stay && !f.sub) {
      if (!windows.length) out.push({ key: `janela:${room.id}`, level: 'aviso', text: `${room.name} não tem janela para fora.`, sel, at: room });
      else if (glass < face.area / 8) out.push({ key: `luz:${room.id}`, level: 'dica', text: `${room.name} tem ${m2(glass)} m² de janela. Uma regra comum pede 1/8 do piso, que aqui dá ${m2(face.area / 8)} m². Confira a regra da sua cidade.`, sel, at: room });
    }
    const xs = face.inner.map((p) => p.x), ys = face.inner.map((p) => p.y), least = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    if (least < 80) out.push({ key: `estreito:${room.id}`, level: 'aviso', text: `${room.name} tem só ${Math.round(least)} cm de largura. Para passar com conforto, use 90 cm ou mais.`, sel, at: room });
  }

  const solid = f.items.filter((i) => !i.hidden && !itemDef(i.type).under && !itemDef(i.type).tech && !itemDef(i.type).light);
  // O suporte traseiro de bicicletas aumenta o comprimento do carro.
  const box = (i: Item) => { const g = gearSize(i), by = turn({ x: 0, y: g.dy }, i.rot); return { x: i.x + by.x, y: i.y + by.y, w: i.w, d: g.d, rot: i.rot }; };
  for (const { o, w, c } of ops) {
    if (!['porta', 'portaDupla'].includes(o.kind)) continue;
    const d = unit(w.a, w.b), s = o.flipSide ? 1 : -1, leaf = o.kind === 'porta' ? o.width : o.width / 2, k = w.thickness / 2 + leaf / 2;
    const swing = { x: c.x - d.y * s * k, y: c.y + d.x * s * k, w: o.width - 6, d: leaf - 6, rot: (Math.atan2(d.y, d.x) * 180) / Math.PI };
    const hit = solid.find((i) => i.elev < o.sill + o.height && overlap(swing, box(i), 4));
    if (hit) out.push({ key: `abre:${o.id}`, level: 'erro', text: `${nameOf(hit)} atrapalha a abertura da ${openingName(o).toLowerCase()}.`, sel: { type: 'opening', id: o.id }, at: c });
  }
  const seen = new Set<string>();
  solid.forEach((a, n) => {
    for (const b of solid.slice(n + 1)) {
      if (Math.abs(a.x - b.x) > 500 || (frame(a) && frame(b)) || (a.group && a.group === b.group) || Math.min(a.elev + a.h, b.elev + b.h) - Math.max(a.elev, b.elev) < 8) continue;
      // Cadeira embaixo da mesa e afins são normais: só conta quando a sobreposição é grande.
      if (!overlap(box(a), box(b), Math.min(a.w, a.d, b.w, b.d) * 0.35) || seen.has(a.id + b.id)) continue;
      seen.add(a.id + b.id);
      const [s, i] = kindOfStair(a.type) ? [a, b] : [b, a];
      if (kindOfStair(s.type) && !kindOfStair(i.type)) {
        const u = beneath(i, s);
        if (!u || u.fits) continue;
        if (u.free > 0) { out.push({ key: `embaixo:${i.id}`, level: 'aviso', text: `${nameOf(i)} não cabe embaixo de ${nameOf(s)}: ali a altura livre é de ${Math.floor(u.free)} cm.`, sel: { type: 'item', id: i.id }, at: i }); continue; }
      }
      out.push({ key: `junto:${a.id}${b.id}`, level: 'aviso', text: `${nameOf(a)} e ${nameOf(b)} ocupam o mesmo lugar.`, sel: { type: 'item', id: a.id }, at: a });
    }
    const wall = frame(a) ? undefined : f.walls.find((w) => !w.hidden && w.state !== 'demolir' && a.elev < (w.height ?? f.height) && crosses({ ...a, ...box(a) }, wallShape(w, f.walls).poly, w.thickness));
    if (wall && !a.asset) out.push({ key: `parede:${a.id}`, level: 'aviso', text: `${nameOf(a)} atravessa uma parede.`, sel: { type: 'item', id: a.id }, at: a });
    const all = f.walls.flatMap((w) => [w.a, w.b]);
    if (all.length && Math.min(...all.map((p) => dist(p, a))) > 4000) out.push({ key: `longe:${a.id}`, level: 'aviso', text: `${nameOf(a)} está longe demais da casa.`, sel: { type: 'item', id: a.id }, at: a });
  });
  for (const i of f.items) {
    const c = i.hidden ? null : stairCheck(i, f);
    if (c?.wrong.length) out.push({ key: `degraus:${i.id}`, level: 'aviso', text: `${nameOf(i)}: ${c.wrong[0]}`, sel: { type: 'item', id: i.id }, at: i });
  }
  const loops = detectFaces(f.walls);
  for (const w of f.walls) {
    if (w.arc || w.hidden || (w.height ?? 999) < f.height - 40) continue;
    const end = [w.a, w.b].find((p) => !f.walls.some((o) => o !== w && onto(p, o.a, o.b).d < 2) && !loops.some((l) => inFace(p, l)));
    if (end) out.push({ key: `solta:${w.id}`, level: 'dica', text: 'Uma parede termina solta, sem encontrar outra.', sel: { type: 'wall', id: w.id }, at: end });
  }
  const rank = { erro: 0, aviso: 1, dica: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

/** O miolo do móvel passa pelo eixo da parede? Encostar não conta. */
function crosses(i: Item, poly: Pt[], thick: number) {
  if (Math.min(i.w, i.d) < 12) return false;
  const a = lerp(poly[0], poly[2], 0.5), b = lerp(poly[3], poly[5], 0.5), L = dist(a, b);
  if (L < 1) return false;
  const mid = lerp(a, b, 0.5), rot = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return overlap(i, { x: mid.x, y: mid.y, w: L, d: thick, rot }, thick * 0.55);
}

/** Cômodo em que o ponto está, para agrupar a lista de objetos. */
export function roomNameAt(f: Floor, p: Pt) { return roomFaces(f).find((r) => inFace(p, r.face))?.room.name ?? 'Fora dos cômodos'; }
