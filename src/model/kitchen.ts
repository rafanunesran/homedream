/** Cozinha planejada: módulos lado a lado ao longo das paredes de um cômodo. */
import type { Floor, Item, Mod, ModKind, Pt } from './types';
import { uid } from './types';
import type { Face } from './geometry';
import { dist, lerp, project as onto, signedArea, unit } from './geometry';
import type { Part } from './catalog';

export const MODS: Record<ModKind, { name: string; w: number; min: number; max: number; high?: boolean; fixed?: boolean }> = {
  porta: { name: 'Armário com portas', w: 80, min: 20, max: 120 },
  gavetas: { name: 'Gaveteiro', w: 60, min: 30, max: 120 },
  pia: { name: 'Pia', w: 100, min: 60, max: 200 },
  cooktop: { name: 'Cooktop', w: 80, min: 60, max: 120 },
  forno: { name: 'Cooktop com forno', w: 60, min: 60, max: 90 },
  lavaLoucas: { name: 'Lava-louças', w: 60, min: 45, max: 60, fixed: true },
  aberto: { name: 'Nicho aberto', w: 40, min: 15, max: 120 },
  torre: { name: 'Torre de fornos', w: 62, min: 60, max: 75, fixed: true },
  geladeira: { name: 'Geladeira', w: 80, min: 60, max: 120, fixed: true },
  canto: { name: 'Armário de canto', w: 90, min: 80, max: 110, fixed: true },
  aereo: { name: 'Armário aéreo', w: 80, min: 20, max: 120, high: true },
  aereoVidro: { name: 'Aéreo com vidro', w: 80, min: 20, max: 120, high: true },
  aereoAberto: { name: 'Prateleiras', w: 60, min: 15, max: 160, high: true },
  micro: { name: 'Nicho do micro-ondas', w: 60, min: 50, max: 90, high: true },
  coifa: { name: 'Coifa', w: 60, min: 60, max: 120, high: true },
  vao: { name: 'Espaço livre', w: 60, min: 5, max: 400 },
};
export const LOW_KINDS = (Object.keys(MODS) as ModKind[]).filter((k) => !MODS[k].high && k !== 'canto');
export const HIGH_KINDS = (Object.keys(MODS) as ModKind[]).filter((k) => MODS[k].high || k === 'vao');

const TOP = '#4a4d50', BODY = '#f3f3f0', DARK = '#33383d', METAL = '#b9c0c5', GLASS = '#bcdbe6', BLACK = '#26292c';
export const STONE = TOP;
const box = (x: number, y: number, z: number, w: number, d: number, h: number, c = 'c'): Part => ({ s: 'caixa', x, y, z, w, d, h, c });
const cyl = (x: number, y: number, z: number, w: number, h: number, c = 'c', d = w): Part => ({ s: 'cilindro', x, y, z, w, d, h, c });

export function buildModule(m: Mod, w: number, d: number, h: number): Part[] {
  const out: Part[] = [], pull = m.pull ?? 'barra', open = m.open ?? 0, front = d / 2 - 2;
  if (m.kind === 'vao') return [];
  /** Porta de giro com a dobradiça em um dos lados. */
  const door = (x0: number, x1: number, z: number, dh: number, left: boolean, glass = false) => {
    const dw = x1 - x0 - 0.6, a = open * 95, r = (a * Math.PI) / 180, k = left ? 1 : -1, hx = left ? x0 + 0.3 : x1 - 0.3;
    const at = (u: number, v: number): [number, number] => [hx + k * (u * Math.cos(r) - v * Math.sin(r)), front + 1 + u * Math.sin(r) + v * Math.cos(r)];
    const add = (u: number, v: number, zz: number, ww: number, dd: number, hh: number, c: string) => { const [x, y] = at(u, v); out.push({ ...box(x, y, zz, ww, dd, hh, c), r: k * a }); };
    if (glass) { add(dw / 2, 0, z + 0.3, dw, 1, dh - 0.6, GLASS); for (const zz of [z + 0.3, z + dh - 4.3]) add(dw / 2, 0, zz, dw, 2, 4, 'c'); for (const u of [2, dw - 2]) add(u, 0, z + 0.3, 4, 2, dh - 0.6, 'c'); }
    else add(dw / 2, 0, z + 0.3, dw, 2, dh - 0.6, 'c');
    if (pull === 'barra') add(dw - 4, 2.2, h > 75 && z < 40 ? z + dh - 20 : z + 4, 1.4, 2, 16, METAL);
  };
  const doors = (z: number, dh: number, glass = false) => { if (w <= 55) door(-w / 2, w / 2, z, dh, true, glass); else { door(-w / 2, 0, z, dh, true, glass); door(0, w / 2, z, dh, false, glass); } };
  const drawers = (z: number, dh: number, n: number) => {
    const each = dh / n;
    for (let i = 0; i < n; i++) {
      // Só a gaveta de cima aparece aberta; as outras, um pouco menos.
      const y = front + 1 + open * (i === n - 1 ? 38 : i === n - 2 ? 20 : 0), zz = z + each * i;
      if (y > front + 2) out.push(box(0, (y + front) / 2 - 2, zz + 4, w - 6, y - front, each * 0.55, BODY));
      out.push(box(0, y, zz + 0.3, w - 0.6, 2, each - 0.6));
      if (pull === 'barra') out.push(box(0, y + 2, zz + each - 6, Math.min(30, w * 0.45), 2, 1.4, METAL));
    }
  };
  const shelves = (z: number, dh: number, n: number) => { out.push(box(-w / 2 + 1, 0, z, 2, d, dh), box(w / 2 - 1, 0, z, 2, d, dh), box(0, -d / 2 + 1, z, w, 2, dh)); for (let i = 0; i <= n; i++) out.push(box(0, 0, z + ((dh - 2) / n) * i, w, d, 2)); };

  if (['aereo', 'aereoVidro', 'aereoAberto', 'micro', 'coifa'].includes(m.kind)) {
    if (m.kind === 'coifa') return [box(0, 0, 0, w, d, 6, METAL), { ...box(0, -d * 0.1, 6, w * 0.7, d * 0.7, 6, METAL) }, box(0, -d * 0.2, 12, Math.min(34, w * 0.5), d * 0.45, h - 12, METAL)];
    if (m.kind === 'aereoAberto') { shelves(0, h, 2); return out; }
    if (m.kind === 'micro') { shelves(0, 36, 1); out.push(box(0, 1, 2, Math.min(w - 8, 50), d - 6, 28, METAL), box(-3, d / 2 - 1.5, 4, Math.min(w - 20, 36), 1, 24, BLACK)); if (h > 45) { out.push(box(0, -1.5, 36, w, d - 3, h - 36, BODY)); doors(36, h - 36); } return out; }
    if (m.kind === 'aereoVidro') { shelves(0, h, 3); doors(0, h, true); return out; }
    out.push(box(0, -1.5, 0, w, d - 3, h, open ? BODY : 'c'));
    doors(0, h);
    return out;
  }
  if (m.kind === 'geladeira') {
    const g = Math.min(w - 4, 75), gh = Math.min(182, h - 4);
    out.push(box(0, -2, 2, g, d - 8, gh, METAL), box(0, d / 2 - 4, 2.5, g - 0.6, 4, gh * 0.36 - 2, METAL), box(0, d / 2 - 4, gh * 0.36 + 1.4, g - 0.6, 4, gh * 0.64 + 0.2, METAL), box(-g / 2 + 5, d / 2 - 0.8, gh * 0.42, 2, 3, 34, DARK), box(-g / 2 + 5, d / 2 - 0.8, gh * 0.1, 2, 3, 24, DARK));
    if (h > gh + 20) { out.push(box(0, -4, gh + 6, w, d - 8, h - gh - 6, 'c')); out.push(box(-w / 2 + 0.9, -3, 0, 1.8, d - 6, h), box(w / 2 - 0.9, -3, 0, 1.8, d - 6, h)); }
    return out;
  }
  const foot = 10;
  out.push(box(0, -4, 0, w, d - 10, foot, DARK));
  if (m.kind === 'torre') {
    out.push(box(0, -1.5, foot, w, d - 3, h - foot, 'c'), box(0, front + 1, 72, w - 4, 2, 58, BLACK), box(0, front + 3, 122, w - 18, 2, 1.6, METAL), box(0, front + 1, 134, w - 4, 2, 38, BLACK), box(0, front + 2.2, 138, w * 0.55, 0.6, 28, '#3d4347'));
    drawers(foot, 60, 2); doors(174, h - 174);
    return out;
  }
  const top = h - 3, body = top - foot;
  if (m.kind === 'canto') {
    // Em L: um braço no fundo e outro na lateral esquerda ou direita (com `flip`).
    const a = 60;
    return [box(0, -d / 2 + 25, 0, w, 50, foot, DARK), box(-w / 2 + 25, 0, 0, 50, d, foot, DARK), box(0, -d / 2 + a / 2 - 1.5, foot, w, a - 3, body), box(-w / 2 + a / 2 - 1.5, 0, foot, a - 3, d, body),
      box(0, -d / 2 + a / 2, top, w, a, 3, TOP), box(-w / 2 + a / 2, a / 2, top, a, d - a, 3, TOP),
      // Uma porta em cada braço, que se encontram no canto de dentro.
      ...(w - a > 12 ? [box(a / 2, -d / 2 + a - 1, foot + 0.3, w - a - 0.6, 2, body - 0.6), box(-w / 2 + a - 1, a / 2, foot + 0.3, 2, d - a - 0.6, body - 0.6), ...(pull === 'barra' ? [box(-w / 2 + a + 5, -d / 2 + a + 1.2, top - 20, 1.4, 2, 16, METAL), box(-w / 2 + a + 1.2, -d / 2 + a + 5, top - 20, 2, 1.4, 16, METAL)] : [])] : []),
      ...(m.splash ? [box(0, -d / 2 + 1, h, w, 2, m.splash, TOP), box(-w / 2 + 1, 0, h, 2, d, m.splash, TOP)] : [])];
  }
  if (m.kind === 'aberto') shelves(foot, body, 2);
  else out.push(box(0, -1.5, foot, w, d - 3, body, open && m.kind !== 'lavaLoucas' ? BODY : 'c'));
  if (m.kind === 'porta' || m.kind === 'pia') doors(foot, body);
  if (m.kind === 'gavetas') drawers(foot, body, 3);
  if (m.kind === 'cooktop') { drawers(foot, body, 2); }
  if (m.kind === 'forno') out.push(box(0, front + 1, foot + 4, w - 4, 2, body - 10, BLACK), box(0, front + 3, foot + body - 16, w - 16, 2, 1.6, METAL));
  if (m.kind === 'lavaLoucas') out.push(box(0, front + 1, foot + 0.3, w - 0.6, 2, body - 0.6, METAL), box(0, front + 2.2, top - 9, w - 6, 0.5, 6, BLACK));
  if (pull === 'cava' && m.kind !== 'aberto') out.push(box(0, front + 0.6, top - 3, w, 2.4, 3, DARK));
  out.push(box(0, 0, top, w, d, 3, TOP));
  if (m.kind === 'pia') { const s = Math.min(56, w - 20); out.push(box(0, 2, h, s, d * 0.62, 0.6, METAL), box(0, 2, h + 0.6, s - 6, d * 0.5, 0.2, '#8d9499'), cyl(0, -d / 2 + 9, h, 3, 30, METAL), box(0, -d / 2 + 17, h + 28, 2.4, 18, 2.4, METAL)); }
  if (m.kind === 'cooktop' || m.kind === 'forno') { const s = Math.min(w - 8, 72); out.push(box(0, 1, h, s, d * 0.8, 0.8, '#1d1f21')); for (const i of [-1, 1]) for (const j of [-1, 1]) out.push(cyl(i * s * 0.25, 1 + j * d * 0.2, h + 0.8, 17, 1, '#6b7176')); }
  if (m.splash) out.push(box(0, -d / 2 + 1, h, w, 2, m.splash, TOP));
  return out;
}

/* ---------- Montagem ---------- */

/** Lado livre do cômodo visto de frente: `a` à esquerda de quem olha para a parede. */
export interface Side { a: Pt; b: Pt; n: Pt; rot: number; length: number; doors: [number, number][]; windows: [number, number][] }
export function kitchenSides(floor: Floor, face: Face): Side[] {
  const p = face.inner, ccw = signedArea(p) > 0;
  return p.map((q, i) => {
    let a = q, b = p[(i + 1) % p.length];
    const d = unit(a, b), n = ccw ? { x: -d.y, y: d.x } : { x: d.y, y: -d.x };
    const rot = (Math.round((Math.atan2(-n.x, n.y) * 180) / Math.PI * 100) / 100 + 360) % 360;
    // De frente para a parede, a direita é o eixo x do móvel.
    if (d.x * Math.cos((rot * Math.PI) / 180) + d.y * Math.sin((rot * Math.PI) / 180) < 0) [a, b] = [b, a];
    const L = dist(a, b), u = unit(a, b), doors: [number, number][] = [], windows: [number, number][] = [];
    for (const o of floor.openings) {
      const w = floor.walls.find((k) => k.id === o.wallId);
      if (!w) continue;
      const c = lerp(w.a, w.b, o.t);
      if (onto(c, a, b).d > w.thickness / 2 + 2 || Math.abs(unit(w.a, w.b).x * u.y - unit(w.a, w.b).y * u.x) > 0.05) continue;
      const s = (c.x - a.x) * u.x + (c.y - a.y) * u.y, r: [number, number] = [s - o.width / 2, s + o.width / 2];
      if (o.sill < 85) doors.push(r);
      if (o.sill + o.height > 140) windows.push(r);
    }
    return { a, b, n, rot, length: L, doors, windows };
  });
}
/** Maior trecho da parede sem porta, já descontando os cantos ocupados. */
export function freeSpan(s: Side, from = 0, to = s.length): [number, number] {
  let best: [number, number] = [from, from], at = from;
  for (const [x0, x1] of [...s.doors.map(([x, y]) => [x - 5, y + 5] as const), [to, to] as const].sort((p, q) => p[0] - q[0])) {
    if (Math.min(x0, to) - at > best[1] - best[0]) best = [at, Math.min(x0, to)];
    at = Math.max(at, x1);
  }
  return best;
}

export interface Cell { kind: ModKind; w: number }
export interface Run { side: Side; from: number; to: number; low: Cell[]; high: Cell[] }
export const total = (l: Cell[]) => Math.round(l.reduce((s, c) => s + c.w, 0) * 10) / 10;

/** Estica ou encolhe os armários para a fila ocupar `length`, sem mexer em eletros. */
export function fitCells(l: Cell[], length: number): Cell[] {
  const out = l.map((c) => ({ ...c }));
  for (let turn = 0; turn < 8; turn++) {
    const gap = length - total(out);
    if (Math.abs(gap) < 0.5) break;
    const free = out.filter((c) => !MODS[c.kind].fixed && (gap > 0 ? c.w < MODS[c.kind].max : c.w > MODS[c.kind].min));
    if (!free.length) break;
    for (const c of free) c.w = Math.round(Math.max(MODS[c.kind].min, Math.min(MODS[c.kind].max, c.w + gap / free.length)) * 10) / 10;
  }
  return out;
}

/** Fila de baixo para um comprimento, com o que for essencial primeiro. */
export function autoLow(length: number, want: ModKind[]): Cell[] {
  const cells: Cell[] = [];
  let left = length;
  for (const k of want) if (left >= MODS[k].w) { cells.push({ kind: k, w: MODS[k].w }); left -= MODS[k].w; }
  // O resto vira armários, entre um eletro e outro.
  for (let i = 0; left >= 30 && i < 12; i++) { const w = Math.min(80, left); cells.splice(Math.min(cells.length, 1 + i * 2), 0, { kind: i % 3 === 1 ? 'gavetas' : 'porta', w }); left -= w; }
  return fitCells(cells, length);
}
/** Fila de cima alinhada com a de baixo: abre espaço para janela, geladeira e torre, e põe a coifa no cooktop. */
export function autoHigh(low: Cell[], from: number, windows: [number, number][]): Cell[] {
  let at = from, micro = false;
  const out: Cell[] = [];
  for (const c of low) {
    const x0 = at, x1 = at + c.w;
    at = x1;
    const blocked = windows.some(([a, b]) => a < x1 - 2 && b > x0 + 2);
    let kind: ModKind = 'aereo';
    if (c.kind === 'geladeira' || c.kind === 'torre' || blocked || c.kind === 'vao') kind = 'vao';
    else if (c.kind === 'cooktop' || c.kind === 'forno') kind = 'coifa';
    else if (!micro && c.w >= 50 && c.w <= 90 && c.kind !== 'pia') { kind = 'micro'; micro = true; }
    out.push({ kind, w: c.w });
  }
  return out;
}

export interface KitchenLook { front: string; high: string; top: string; pull: NonNullable<Mod['pull']>; splash: number; depth: number; topH: number; highZ: number; highH: number }
export const KITCHEN: KitchenLook = { front: '#e8e4da', high: '#e8e4da', top: '#4a4d50', pull: 'barra', splash: 10, depth: 60, topH: 90, highZ: 145, highH: 75 };

/** Junta dois lados vizinhos com um armário de canto. */
export function layout(sides: Side[], first: number, shape: 'reta' | 'L'): Run[] {
  const s = sides[first];
  if (shape === 'reta') {
    const [from, to] = freeSpan(s), low = autoLow(to - from, to - from >= 300 ? ['geladeira', 'pia', 'cooktop'] : ['pia', 'cooktop']);
    return [{ side: s, from, to, low, high: autoHigh(low, from, s.windows) }];
  }
  // O vizinho da direita, para quem olha para a parede.
  const next = sides.find((k) => k !== s && dist(k.a, s.b) < 2 && Math.abs(k.n.x * s.n.x + k.n.y * s.n.y) < 0.1);
  if (!next) return layout(sides, first, 'reta');
  const C = MODS.canto.w, [f1, t1] = freeSpan(s), [f2, t2] = freeSpan(next, C);
  if (t1 < s.length - 1 || f2 > C + 1 || t1 - f1 < C + 60) return layout(sides, first, 'reta');
  const L1 = t1 - f1 - C, low1 = autoLow(L1, L1 >= 170 ? ['geladeira', 'pia'] : ['pia']), low2 = autoLow(t2 - f2, ['cooktop']);
  const corner: Cell = { kind: 'canto', w: C }, win = (r: [number, number][], a: number, b: number) => r.some(([x, y]) => x < b && y > a);
  return [
    { side: s, from: f1, to: t1, low: [...low1, corner], high: [...autoHigh(low1, f1, s.windows), { kind: win(s.windows, t1 - C, t1) ? 'vao' : 'aereo', w: C }] },
    { side: next, from: C, to: t2, low: low2, high: autoHigh(low2, C, next.windows) },
  ];
}

/** Transforma as filas em móveis do andar, todos no mesmo grupo. */
export function kitchenItems(runs: Run[], k: KitchenLook, group = uid()): Item[] {
  const out: Item[] = [];
  for (const r of runs) {
    const u = unit(r.side.a, r.side.b), { n, rot } = r.side;
    const put = (c: Cell, at: number, d: number, h: number, elev: number, color: string) => {
      if (c.kind === 'vao') return;
      const s = at + c.w / 2, deep = c.kind === 'canto' ? c.w : d;
      const clear = !r.side.windows.some(([a, b]) => a < at + c.w && b > at), splash = c.kind in MODS && !MODS[c.kind].high && !['geladeira', 'torre'].includes(c.kind) ? (clear ? k.splash : Math.min(10, k.splash)) : 0;
      out.push({ id: uid(), type: 'planejado', x: r.side.a.x + u.x * s + n.x * (deep / 2), y: r.side.a.y + u.y * s + n.y * (deep / 2), rot, w: c.w, d: deep, h, elev, color, group,
        mod: { kind: c.kind, pull: k.pull, ...(splash ? { splash } : {}) }, ...(k.top !== TOP && !MODS[c.kind].high ? { tint: { [TOP]: k.top } } : {}), ...(c.kind === 'canto' ? { flip: true } : {}) });
    };
    let at = r.from;
    for (const c of r.low) { const tall = c.kind === 'geladeira' || c.kind === 'torre'; put(c, at, k.depth, tall ? k.highZ + k.highH : k.topH, 0, tall ? k.high : k.front); at += c.w; }
    at = r.from;
    for (const c of r.high) { put(c, at, c.kind === 'coifa' ? 48 : 35, k.highH, k.highZ, k.high); at += c.w; }
  }
  return out;
}

/** Reabre uma cozinha pronta: descobre as filas a partir dos móveis do grupo. */
export function readKitchen(items: Item[], sides: Side[]): { runs: Run[]; look: KitchenLook } | null {
  const mods = items.filter((i) => i.mod);
  if (!mods.length) return null;
  const runs: Run[] = [];
  for (const side of sides) {
    const u = unit(side.a, side.b);
    const mine = mods.filter((i) => Math.abs(((i.rot - side.rot + 540) % 360) - 180) < 1 && Math.abs((i.x - side.a.x) * side.n.x + (i.y - side.a.y) * side.n.y - i.d / 2) < 3)
      .map((i) => ({ i, s0: (i.x - side.a.x) * u.x + (i.y - side.a.y) * u.y - i.w / 2 })).filter(({ i, s0 }) => s0 > -3 && s0 + i.w < side.length + 3).sort((p, q) => p.s0 - q.s0);
    if (!mine.length) continue;
    const from = Math.min(...mine.map((m) => m.s0));
    const row = (high: boolean) => {
      const cells: Cell[] = [];
      let at = from;
      for (const { i, s0 } of mine) {
        if (!!MODS[i.mod!.kind].high !== high) continue;
        if (s0 - at > 1) cells.push({ kind: 'vao', w: Math.round((s0 - at) * 10) / 10 });
        cells.push({ kind: i.mod!.kind, w: i.w });
        at = s0 + i.w;
      }
      return cells;
    };
    const low = row(false), high = row(true);
    if (total(high) < total(low) - 1) high.push({ kind: 'vao', w: total(low) - total(high) });
    const corner = low.some((c) => c.kind === 'canto');
    runs.push({ side, from, to: corner ? side.length : Math.max(freeSpan(side, from)[1], from + total(low)), low, high });
  }
  if (!runs.length) return null;
  const base = mods.find((i) => !MODS[i.mod!.kind].high && !['geladeira', 'torre'].includes(i.mod!.kind)), up = mods.find((i) => MODS[i.mod!.kind].high);
  return { runs, look: { ...KITCHEN, ...(base ? { front: base.color, top: base.tint?.[TOP] ?? TOP, pull: base.mod!.pull ?? 'barra', splash: Math.max(0, ...mods.map((i) => i.mod!.splash ?? 0)), topH: base.h, depth: base.mod!.kind === 'canto' ? 60 : base.d } : {}), ...(up ? { high: up.color, highZ: up.elev, highH: up.h } : {}) } };
}
