/** Montagem automática por regras próprias: formas de cômodo, casa completa, móveis e estilos. */
import type { Floor, FloorMaterial, Item, OpeningKind, Project, Pt, Room } from './types';
import { fitStair } from './stairwell';
import { ROOF, uid } from './types';
import { addWall, inside, project as onto, roomFaces, syncRooms, unit, type Face } from './geometry';
import { itemDef } from './catalog';
import { blankProject, newFloor, newItem, newOpening } from './templates';
import { corners, overlap, turn } from './arrange';

export const SHAPES = { ret: 'Retângulo', L: 'Em L', T: 'Em T', U: 'Em U', chanfro: 'Canto cortado', hex: 'Hexágono', redondo: 'Redondo' } as const;
export type Shape = keyof typeof SHAPES;
export function shapePoints(s: Shape, w: number, h: number): Pt[] {
  const p = (l: number[][]) => l.map(([x, y]) => ({ x: Math.round(x * w * 10) / 10, y: Math.round(y * h * 10) / 10 }));
  if (s === 'L') return p([[0, 0], [0.55, 0], [0.55, 0.5], [1, 0.5], [1, 1], [0, 1]]);
  if (s === 'T') return p([[0, 0], [1, 0], [1, 0.45], [0.7, 0.45], [0.7, 1], [0.3, 1], [0.3, 0.45], [0, 0.45]]);
  if (s === 'U') return p([[0, 0], [0.33, 0], [0.33, 0.5], [0.67, 0.5], [0.67, 0], [1, 0], [1, 1], [0, 1]]);
  if (s === 'chanfro') return p([[0, 0], [0.7, 0], [1, 0.3], [1, 1], [0, 1]]);
  if (s === 'hex') return p([[0.25, 0], [0.75, 0], [1, 0.5], [0.75, 1], [0.25, 1], [0, 0.5]]);
  if (s === 'redondo') return Array.from({ length: 28 }, (_, i) => ({ x: (w / 2) * (1 + Math.cos((i * Math.PI) / 14)), y: (h / 2) * (1 + Math.sin((i * Math.PI) / 14)) }));
  return p([[0, 0], [1, 0], [1, 1], [0, 1]]);
}

export const KINDS = {
  sala: 'Sala', jantar: 'Sala de jantar', quarto: 'Quarto', infantil: 'Quarto infantil', cozinha: 'Cozinha', banheiro: 'Banheiro', servico: 'Área de serviço', escritorio: 'Escritório', garagem: 'Garagem', varanda: 'Varanda', hall: 'Corredor', closet: 'Closet',
} as const;
export type Kind = keyof typeof KINDS;
const LOOK: Record<Kind, Partial<Room>> = {
  sala: { floor: 'madeira', wallColor: '#f4f1ea' }, jantar: { floor: 'madeira', wallColor: '#e3ddcf' }, quarto: { floor: 'madeira', wallColor: '#c2d3de' }, infantil: { floor: 'madeira', wallColor: '#b9cbb5' },
  cozinha: { floor: 'porcelanato', wallColor: '#e3ddcf' }, banheiro: { floor: 'ladrilho', wallColor: '#ffffff' }, servico: { floor: 'ladrilho', wallColor: '#ffffff' }, escritorio: { floor: 'espinha', wallColor: '#e3ddcf' },
  garagem: { floor: 'cimento', wallColor: '#ffffff' }, varanda: { floor: 'deck', wallColor: '#f4f1ea' }, hall: { floor: 'madeira', wallColor: '#f4f1ea' }, closet: { floor: 'madeira', wallColor: '#f4f1ea' },
};
/** Descobre o uso do cômodo pelo nome que a pessoa deu. */
export function kindOf(name: string): Kind | null {
  const n = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const map: [RegExp, Kind][] = [[/jantar/, 'jantar'], [/infantil|crianca|bebe|filh/, 'infantil'], [/quarto|suite|dormitorio/, 'quarto'], [/cozinha|copa/, 'cozinha'], [/banheiro|lavabo|wc|banho/, 'banheiro'], [/servico|lavanderia/, 'servico'], [/escritorio|home office|estudo/, 'escritorio'], [/garagem/, 'garagem'], [/varanda|sacada|terraco/, 'varanda'], [/corredor|hall|circulacao/, 'hall'], [/closet/, 'closet'], [/sala|estar|living/, 'sala']];
  return map.find(([r]) => r.test(n))?.[1] ?? null;
}

/** Cria um cômodo fechado e devolve o id dele. */
export function addRoom(floor: Floor, pts: Pt[], at: Pt, name: string, kind: Kind | null, thickness = 15) {
  const poly = pts.map((p) => ({ x: p.x + at.x, y: p.y + at.y }));
  poly.forEach((p, i) => addWall(floor, p, poly[(i + 1) % poly.length], thickness));
  const old = new Set(floor.rooms.map((r) => r.id));
  syncRooms(floor);
  const r = floor.rooms.find((k) => !old.has(k.id) && inside(k, poly));
  if (r) Object.assign(r, kind ? LOOK[kind] : {}, name ? { name } : {});
  return r?.id;
}

/* ---------- Mobiliar ---------- */

type Where = 'parede' | 'canto' | 'centro' | 'junto';
interface Want { t: string; at: Where; near?: string; min?: number; size?: Partial<Item>; opposite?: string }
const RECIPES: Record<Kind, Want[]> = {
  sala: [{ t: 'sofa3', at: 'parede' }, { t: 'sofa2', at: 'parede' }, { t: 'rack', at: 'parede', opposite: 'sofa3' }, { t: 'poltrona', at: 'canto', min: 14 }, { t: 'mesa4', at: 'centro', min: 20 }, { t: 'planta', at: 'canto', min: 10 }, { t: 'luminaria', at: 'canto', min: 12 }],
  jantar: [{ t: 'mesa6', at: 'centro' }, { t: 'mesa4', at: 'centro' }, { t: 'aparador', at: 'parede' }, { t: 'planta', at: 'canto' }],
  quarto: [{ t: 'camaQueen', at: 'parede', min: 10 }, { t: 'camaCasal', at: 'parede', min: 7.5 }, { t: 'camaSolteiro', at: 'canto' }, { t: 'guardaRoupa', at: 'canto' }, { t: 'comoda', at: 'canto', min: 12 }, { t: 'escrivaninha', at: 'canto', min: 14 }],
  infantil: [{ t: 'camaSolteiro', at: 'canto' }, { t: 'guardaRoupa', at: 'canto', size: { w: 135 } }, { t: 'escrivaninha', at: 'parede' }, { t: 'pufe', at: 'canto' }],
  cozinha: [{ t: 'pia', at: 'canto' }, { t: 'fogao', at: 'junto', near: 'pia' }, { t: 'geladeira', at: 'canto' }, { t: 'bancada', at: 'junto', near: 'fogao' }, { t: 'mesa4', at: 'centro', min: 12 }],
  banheiro: [{ t: 'box', at: 'canto' }, { t: 'lavatorio', at: 'parede' }, { t: 'vaso', at: 'parede' }],
  servico: [{ t: 'tanque', at: 'canto' }, { t: 'lavadora', at: 'junto', near: 'tanque' }],
  escritorio: [{ t: 'escrivaninha', at: 'parede', size: { w: 140 } }, { t: 'estante', at: 'canto' }, { t: 'estante', at: 'junto', near: 'estante' }, { t: 'poltrona', at: 'canto' }, { t: 'planta', at: 'canto' }],
  garagem: [{ t: 'carro', at: 'centro' }, { t: 'bicicleta', at: 'canto' }],
  varanda: [{ t: 'mesaExt', at: 'centro' }, { t: 'espreguicadeira', at: 'canto' }, { t: 'planta', at: 'canto' }],
  hall: [{ t: 'planta', at: 'canto', min: 6 }],
  closet: [{ t: 'closet', at: 'canto' }, { t: 'closet', at: 'junto', near: 'closet' }, { t: 'espelho', at: 'parede' }],
};
/** Só um item de cada grupo entra. */
const ONE = [['camaQueen', 'camaCasal', 'camaSolteiro'], ['sofa3', 'sofa2'], ['mesa6', 'mesa4']];

export function furnishRoom(floor: Floor, room: Room, face: Face, kind: Kind, seed = 1): number {
  let n = seed * 7919 + 13;
  const rnd = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  const placed: Item[] = floor.items.filter((i) => inside(i, face.poly));
  const doors = floor.openings.flatMap((o) => {
    const w = floor.walls.find((k) => k.id === o.wallId);
    if (!w) return [];
    const u = unit(w.a, w.b);
    return [{ o, box: { x: w.a.x + (w.b.x - w.a.x) * o.t, y: w.a.y + (w.b.y - w.a.y) * o.t, w: o.width + 6, d: w.thickness + (o.sill < 20 ? 150 : 40), rot: (Math.atan2(u.y, u.x) * 180) / Math.PI } }];
  });
  const fits = (i: Item, free = false) => {
    const c = corners({ ...i, w: i.w - 1, d: i.d - 1 });
    if (![...c, ...c.map((p, k) => ({ x: (p.x + c[(k + 1) % 4].x) / 2, y: (p.y + c[(k + 1) % 4].y) / 2 }))].every((p) => inside(p, face.inner) && !face.holes.some((h) => inside(p, h)))) return false;
    if (doors.some(({ o, box }) => (o.sill < 20 || i.elev + i.h > o.sill + 5) && overlap(i, box))) return false;
    return free || !placed.some((o) => !itemDef(o.type).under && o.elev < i.elev + i.h && o.elev + o.h > i.elev && overlap(i, o));
  };
  const put = (i: Item) => { placed.push(i); floor.items.push(i); };
  const edges = face.inner.map((a, i) => ({ a, b: face.inner[(i + 1) % face.inner.length] }));
  const doorAt = doors.filter((d) => d.o.sill < 20 && inside({ x: d.box.x, y: d.box.y }, face.poly.map((p) => ({ x: p.x + Math.sign(p.x - room.x) * 9, y: p.y + Math.sign(p.y - room.y) * 9 }))))[0]?.box;
  const m2 = face.area / 10000;
  const before = floor.items.length;

  for (const want of RECIPES[kind]) {
    if (want.min && m2 < want.min) continue;
    const one = ONE.find((g) => g.includes(want.t));
    if (one && placed.some((i) => one.includes(i.type))) continue;
    const proto = { ...newItem(want.t, 0, 0), ...want.size };
    let best: Item | null = null, score = -Infinity;
    const consider = (i: Item, s: number) => { if (s > score && fits(i)) { best = i; score = s; } };
    if (want.at === 'centro') {
      for (const rot of [0, 90]) for (let k = 0; k < 13; k++) for (let j = 0; j < 13; j++) {
        const xs = face.inner.map((p) => p.x), ys = face.inner.map((p) => p.y);
        const x = Math.min(...xs) + ((Math.max(...xs) - Math.min(...xs)) * k) / 12, y = Math.min(...ys) + ((Math.max(...ys) - Math.min(...ys)) * j) / 12;
        const grown = { ...proto, x, y, rot, w: proto.w + 50, d: proto.d + 50 };
        const s = -Math.hypot(x - room.x, y - room.y) - (fits(grown) ? 0 : 400);
        consider({ ...proto, x, y, rot }, s);
      }
    } else for (const { a, b } of edges) {
      const len = Math.hypot(b.x - a.x, b.y - a.y), u = unit(a, b), nrm = { x: -u.y, y: u.x };
      if (len < proto.w) continue;
      const rot = (Math.round((Math.atan2(-nrm.x, nrm.y) * 180) / Math.PI) + 360) % 360;
      const near = want.near ? placed.filter((i) => i.type === want.near).at(-1) : undefined, facing = want.opposite ? placed.find((i) => i.type.startsWith('sofa')) : undefined;
      const steps = Math.max(1, Math.round((len - proto.w) / 10));
      for (let k = 0; k <= steps; k++) {
        const s = proto.w / 2 + ((len - proto.w) * k) / steps;
        const i = { ...proto, x: a.x + u.x * s + nrm.x * (proto.d / 2), y: a.y + u.y * s + nrm.y * (proto.d / 2), rot };
        const side = Math.min(s, len - s) - proto.w / 2;
        let v = rnd() * 25 + (want.at === 'canto' ? -side * 0.8 : -Math.abs(s - len / 2) * 0.5) + (doorAt ? Math.min(300, Math.hypot(i.x - doorAt.x, i.y - doorAt.y)) * 0.35 : 0);
        if (near) v -= Math.hypot(i.x - near.x, i.y - near.y) * 1.5 + (near.rot === rot ? 0 : 60);
        if (facing) { const f = turn({ x: i.x - facing.x, y: i.y - facing.y }, -facing.rot); v -= Math.abs(f.x) * 2 + ((rot + 180) % 360 === facing.rot ? 0 : 500); }
        consider(i, v);
      }
    }
    if (!best) continue;
    const it: Item = best;
    put(it);
    const beside = (type: string, dx: number, dy: number, more: Partial<Item> = {}, free = false) => {
      const p = turn({ x: dx, y: dy }, it.rot), k = { ...newItem(type, it.x + p.x, it.y + p.y, it.rot), ...more };
      if (fits(k, free)) put(k);
    };
    if (it.type === 'camaQueen' || it.type === 'camaCasal') for (const s of [-1, 1]) {
      beside('criado', s * (it.w / 2 + 24), -it.d / 2 + 20);
      beside('abajur', s * (it.w / 2 + 24), -it.d / 2 + 20, {}, false);
    }
    if (it.type === 'camaSolteiro') beside('criado', it.w / 2 + 24, -it.d / 2 + 20);
    if (it.type.startsWith('sofa')) { beside('tapete', 0, it.d / 2 + 65); beside('mesaCentro', 0, it.d / 2 + 65); }
    if (it.type === 'rack') beside('tv', 0, -it.d / 2 + 6, {}, true);
    if (it.type === 'escrivaninha') beside('cadeiraEsc', 0, it.d / 2 + 25, { rot: (it.rot + 180) % 360 });
    if (it.type === 'lavatorio') beside('espelhoBanho', 0, -it.d / 2 + 2, {}, true);
    if (it.type === 'pia' || it.type === 'bancada') beside('aereo', 0, -it.d / 2 + 17.5, { w: it.w });
    if (it.type === 'fogao') beside('coifa', 0, -it.d / 2 + 25);
    if (it.type.startsWith('mesa') && it.type !== 'mesaExt') beside('pendente', 0, 0, { elev: floor.height - 70 }, true);
  }
  if (kind !== 'varanda' && !placed.some((i) => i.type === 'pendente' || i.type === 'plafon')) floor.items.push(newItem('plafon', room.x, room.y));
  return floor.items.length - before;
}

export function furnishFloor(floor: Floor, seed = 1) {
  for (const { room, face } of roomFaces(floor)) {
    const kind = kindOf(room.name);
    if (kind && !floor.items.some((i) => inside(i, face.poly) && itemDef(i.type).group !== 'Estrutura')) furnishRoom(floor, room, face, kind, seed);
  }
}

/* ---------- Estilos ---------- */

export interface Style { name: string; wall: string; accent: string; floor: FloorMaterial; wood: string; dark: string; fabric: string[]; cabinet: string }
export const STYLES: Record<string, Style> = {
  escandinavo: { name: 'Escandinavo', wall: '#ffffff', accent: '#e3ddcf', floor: 'madeira', wood: '#d3b48c', dark: '#5b6166', fabric: ['#cfd4d3', '#8fa3b5', '#e7dfd0'], cabinet: '#f3f3f0' },
  industrial: { name: 'Industrial', wall: '#d8d6d1', accent: '#8c8f91', floor: 'cimento', wood: '#7a5238', dark: '#1f2224', fabric: ['#55585c', '#8a4636', '#6b6f73'], cabinet: '#33383d' },
  classico: { name: 'Clássico', wall: '#efe6d3', accent: '#d9c3a5', floor: 'espinha', wood: '#6b4a33', dark: '#4a3526', fabric: ['#8e2f35', '#cfc3ae', '#2f5d73'], cabinet: '#ece4d2' },
  tropical: { name: 'Tropical', wall: '#f4f1ea', accent: '#b9cbb5', floor: 'deck', wood: '#a9794f', dark: '#6b4a33', fabric: ['#4f7f4a', '#e8c04a', '#c98b6b'], cabinet: '#7f9a86' },
  contemporaneo: { name: 'Contemporâneo', wall: '#eceae6', accent: '#c2c6c9', floor: 'porcelanato', wood: '#9c7a5b', dark: '#2b2f33', fabric: ['#8b8f8a', '#33383d', '#c98f3c'], cabinet: '#dcd9d2' },
  litoral: { name: 'Litoral', wall: '#ffffff', accent: '#c2d3de', floor: 'madeira', wood: '#c9b08a', dark: '#6f8ea6', fabric: ['#6f8ea6', '#f3f3f0', '#b9cbd6'], cabinet: '#c2d3de' },
};
/** Troca cores e acabamentos sem mudar a disposição dos móveis. */
export function applyStyle(floor: Floor, style: Style, roomId?: string) {
  const faces = roomFaces(floor).filter((f) => !roomId || f.room.id === roomId);
  faces.forEach(({ room, face }) => {
    const wet = /banheiro|servico|garagem/.test(kindOf(room.name) ?? '');
    const live = floor.rooms.find((r) => r.id === room.id)!;
    live.wallColor = kindOf(room.name) === 'quarto' ? style.accent : style.wall;
    if (!wet) live.floor = style.floor;
    let k = 0;
    for (const i of floor.items) if (inside(i, face.poly)) {
      const d = itemDef(i.type);
      if (d.tech || ['Externo', 'Estrutura', 'Banheiro'].includes(d.group) || i.img) continue;
      if (/sofa|poltrona|cama|pufe|cadeiraEsc|beliche/.test(i.type)) i.color = style.fabric[k++ % style.fabric.length];
      else if (/^(tapete|cortina)/.test(i.type)) i.color = style.fabric[2];
      else if (/bancada|pia|aereo|torre|cooktop|cantoBancada|guardaRoupa|ilha/i.test(i.type)) i.color = style.cabinet;
      else if (/rack|mesa|estante|criado|comoda|escrivaninha|cadeira|aparador|lavatorio|banqueta|closet|prateleira|ripado|cristaleira|espelho$/.test(i.type)) i.color = style.wood;
      i.tint = { ...i.tint, '#a9794f': style.wood, '#33383d': style.dark };
    }
  });
}

/* ---------- Casa completa ---------- */

export interface Brief { quartos: number; suites: number; banheiros: number; garagem: boolean; varanda: boolean; escritorio: boolean; andares: 1 | 2; area: number; mobiliar: boolean; seed: number }
export const BRIEF: Brief = { quartos: 2, suites: 1, banheiros: 1, garagem: false, varanda: false, escritorio: false, andares: 1, area: 80, mobiliar: true, seed: 1 };

interface Cell { name: string; kind: Kind; min: number; grow: number; own?: boolean }

export function generateHouse(name: string, b: Brief): Project {
  const p = blankProject(name);
  const two = b.andares === 2;
  const night: Cell[] = [];
  for (let i = 0; i < b.quartos; i++) {
    const suite = i < b.suites;
    night.push({ name: suite ? (b.suites > 1 ? `Suíte ${i + 1}` : 'Suíte') : b.quartos - b.suites > 1 ? `Quarto ${i - b.suites + 1}` : 'Quarto', kind: 'quarto', min: 280, grow: 1 });
    if (suite) night.push({ name: b.suites > 1 ? `Banheiro da suíte ${i + 1}` : 'Banheiro da suíte', kind: 'banheiro', min: 165, grow: 0.12, own: true });
  }
  for (let i = 0; i < b.banheiros; i++) night.splice(Math.min(night.length, b.suites * 2 + i * 2), 0, { name: b.banheiros > 1 ? `Banheiro ${i + 1}` : 'Banheiro', kind: 'banheiro', min: 165, grow: 0.12 });
  if (b.escritorio && !two) night.push({ name: 'Escritório', kind: 'escritorio', min: 230, grow: 0.7 });
  const day: Cell[] = [{ name: 'Sala', kind: 'sala', min: 400, grow: 1.6 }, { name: 'Cozinha', kind: 'cozinha', min: 280, grow: 0.8 }, { name: 'Área de serviço', kind: 'servico', min: 180, grow: 0.25 }];
  const lower: Cell[] = [{ name: 'Lavabo', kind: 'banheiro', min: 165, grow: 0.1 }, { name: b.escritorio ? 'Escritório' : 'Sala de jantar', kind: b.escritorio ? 'escritorio' : 'jantar', min: 300, grow: 1.2 }];
  const upper: Cell[] = [{ name: 'Sala íntima', kind: 'sala', min: 340, grow: 1 }, { name: 'Varanda', kind: 'varanda', min: 220, grow: 0.8 }];

  const hall = two ? 210 : 115;
  let top = 330, low = 400;
  const need = (l: Cell[]) => l.reduce((s, c) => s + c.min, 0);
  const W = Math.round(Math.max(need(night), need(day), two ? need(lower) : 0, (b.area * 10000) / b.andares / (top + hall + low)) / 5) * 5;
  // Quando a largura já é a mínima, a área pedida ajusta a profundidade.
  const k = Math.max(0.85, Math.min(1.35, ((b.area * 10000) / b.andares / W - hall) / (top + low)));
  top = Math.round((top * k) / 5) * 5; low = Math.round((low * k) / 5) * 5;
  const flipX = b.seed % 2 === 0, flipY = Math.floor(b.seed / 2) % 2 === 1;
  const H = top + hall + low;
  const at = (x: number, y: number): Pt => ({ x: flipX ? W - x : x, y: flipY ? H - y : y });

  const build = (f: Floor, upRow: Cell[], downRow: Cell[], ground: boolean) => {
    const wall = (x1: number, y1: number, x2: number, y2: number, t = 15) => { addWall(f, at(x1, y1), at(x2, y2), t); };
    wall(0, 0, W, 0, 20); wall(W, 0, W, H, 20); wall(W, H, 0, H, 20); wall(0, H, 0, 0, 20);
    wall(0, top, W, top); wall(0, top + hall, W, top + hall);
    const split = (row: Cell[], y0: number, y1: number) => {
      const extra = W - need(row), g = row.reduce((s, c) => s + c.grow, 0);
      let x = 0;
      return row.map((c, i) => {
        const w = i === row.length - 1 ? W - x : Math.round((c.min + (extra * c.grow) / g) / 5) * 5;
        const cell = { ...c, x0: x, x1: x + w, y0, y1 };
        x += w;
        if (i < row.length - 1) wall(x, y0, x, y1);
        return cell;
      });
    };
    const ups = split(upRow, 0, top), downs = split(downRow, top + hall, H);
    const open = (kind: OpeningKind, x: number, y: number, width?: number, into?: Pt) => {
      const q = at(x, y), w = f.walls.reduce((a, c) => (onto(q, a.a, a.b).d <= onto(q, c.a, c.b).d ? a : c));
      const o = { ...newOpening(kind, w.id, onto(q, w.a, w.b).t), ...(width ? { width } : {}) };
      // A folha abre para dentro do cômodo indicado.
      if (into) { const u = unit(w.a, w.b), n = at(into.x, into.y); o.flipSide = (n.x - q.x) * -u.y + (n.y - q.y) * u.x > 0; }
      f.openings.push(o);
    };
    ups.forEach((c, i) => {
      const mx = (c.x0 + c.x1) / 2, w = c.x1 - c.x0;
      open(c.kind === 'banheiro' ? 'basculante' : 'janela', mx, 0, c.kind === 'banheiro' ? 60 : Math.min(180, w - 120));
      if (c.own) open('porta', c.x0, top - 60, 70, { x: mx, y: top - 60 });
      else open('porta', i % 2 ? c.x0 + 60 : c.x1 - 60, top, c.kind === 'banheiro' ? 70 : 80, { x: mx, y: 0 });
    });
    downs.forEach((c, i) => {
      const mx = (c.x0 + c.x1) / 2, w = c.x1 - c.x0;
      // Pela sala íntima: no corredor, a porta daria no vão da escada.
      if (c.kind === 'varanda') open('correr', c.x0, (top + hall + H) / 2, Math.min(200, H - top - hall - 60));
      else if (!i) { open('vao', c.x0 + 130, top + hall, 140); open('janela', mx + 40, H, Math.min(220, w - 210)); if (ground) open('porta', c.x0 + 75, H, 90, { x: mx, y: top }); }
      else { open('janela', mx, H, Math.min(140, w - 80)); }
      if (i === 1 && c.kind === 'cozinha') open('vao', c.x0, top + hall + 110, 110);
      if (c.kind === 'servico') open('porta', c.x0, H - 110, 70, { x: mx, y: H - 110 });
    });
    syncRooms(f);
    const cells = [...ups, ...downs, { name: ground ? 'Corredor' : 'Circulação', kind: 'hall' as Kind, x0: 0, x1: W, y0: top, y1: top + hall }];
    for (const c of cells) {
      const q = at((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2);
      const r = f.rooms.reduce((a, d) => (Math.hypot(a.x - q.x, a.y - q.y) < Math.hypot(d.x - q.x, d.y - q.y) ? a : d));
      Object.assign(r, LOOK[c.kind], { name: c.name, baseboard: ['banheiro', 'servico', 'varanda'].includes(c.kind) ? undefined : { h: 7, color: '#ffffff' } });
    }
    return downs;
  };

  const f = p.floors[0];
  if (two) {
    build(f, lower, day, true);
    const stairs = newItem('escada', 0, 0, flipX ? 270 : 90);
    fitStair(stairs, f);
    f.items.push(Object.assign(stairs, at(W - 80 - stairs.d / 2, top + hall - 58)));
    const u = newFloor('1º andar');
    p.floors.push(u);
    build(u, night, upper, false);
  } else build(f, night, day, true);

  if (b.garagem) {
    const g = [at(W, H - 580), at(W + 330, H - 580), at(W + 330, H), at(W, H)];
    addRoom(f, flipX !== flipY ? g.reverse() : g, { x: 0, y: 0 }, 'Garagem', 'garagem');
    const q = at(W + 165, H), w = f.walls.reduce((a, c) => (onto(q, a.a, a.b).d <= onto(q, c.a, c.b).d ? a : c));
    f.openings.push(newOpening('garagem', w.id, onto(q, w.a, w.b).t));
  }
  if (b.varanda) {
    const c = at(150, H + 90);
    f.areas = [{ id: uid(), kind: 'deck', name: 'Varanda', h: 10, pts: [{ x: c.x - 160, y: c.y - 80 }, { x: c.x + 160, y: c.y - 80 }, { x: c.x + 160, y: c.y + 80 }, { x: c.x - 160, y: c.y + 80 }] }];
  }
  p.floors.at(-1)!.roof = { ...ROOF };
  if (b.mobiliar) p.floors.forEach((k) => furnishFloor(k, b.seed));
  // A luz do corredor fica sobre a passagem, não dentro da escada.
  for (const i of f.items) if (i.type === 'plafon' && f.items.some((k) => itemDef(k.type).stairs && overlap(i, k, 2))) i.y = at(0, top + 52).y;
  // Em cima, o vão da escada e a chegada dela ficam livres.
  if (two) p.floors[1].items = p.floors[1].items.filter((i) => itemDef(i.type).light || !overlap(i, { ...at(W - 260, top + hall - 58), w: 500, d: 90, rot: 0 }));
  return p;
}
