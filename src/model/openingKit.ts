/** Peças, contornos e traços de planta usados para montar portas e janelas. */
import type { OpeningKind } from './types';
import { box, cyl, rep, GLASS, METAL, WHITE, type Part } from './catalog/parts';
import type { XY } from './cobogo';

export interface Plate { pts: XY[]; hole?: XY[]; y: number; d: number; c: string }
/** Folha: peças que se movem juntas. Os valores de movimento são os da abertura total. */
export interface Leaf { parts?: Part[]; plates?: Plate[]; at?: [number, number, number]; turn?: number; tip?: number; dx?: number; dz?: number }
export interface Style {
  id: string; name: string; group: 'Portas' | 'Janelas' | 'Cobogó'; kind: OpeningKind;
  width: number; height: number; sill: number; color: string; tags?: string;
  /** Contorno do vão, quando não é um retângulo. */
  shape?: (w: number, h: number) => XY[];
  /** Cobogó que preenche o vão. */
  cobogo?: string;
  leaves: (w: number, h: number, t: number) => Leaf[];
  /** Traços na planta: caminho e, se for o caso, tracejado. `h` é metade da espessura da parede. */
  plan: (w: number, h: number) => { d: string; wide?: number; dash?: boolean }[];
}

export const F = 5, WOOD = '#b58a63', IRON = '#33383d';
/* ---------- Peças ---------- */
export const frame = (w: number, h: number, t: number, sill = false, c = WHITE): Leaf => ({ parts: [box(-w / 2 + F / 2, 0, 0, F, t + 3, h, c), box(w / 2 - F / 2, 0, 0, F, t + 3, h, c), box(0, 0, h - F, w - 2 * F, t + 3, F, c), ...(sill ? [box(0, 0, 0, w - 2 * F, t + 3, 3, c), box(0, 0, -3, w + 6, t + 8, 3, c)] : [])] });
/** Quadro de folha com miolo, centrado em x. */
export const sash = (x: number, y: number, z: number, w: number, h: number, inner: Part[] | 'vidro' | null = 'vidro', s = 5, c = 'c'): Part[] => [
  box(x - w / 2 + s / 2, y, z, s, 3.6, h, c), box(x + w / 2 - s / 2, y, z, s, 3.6, h, c), box(x, y, z, w - 2 * s, 3.6, s, c), box(x, y, z + h - s, w - 2 * s, 3.6, s, c),
  ...(inner === 'vidro' ? [box(x, y, z + s, w - 2 * s, 0.8, h - 2 * s, GLASS)] : inner ?? []),
];
export const bars = (x: number, y: number, z: number, w: number, h: number, nx: number, nz: number, c = 'c', s = 2.2): Part[] => [...rep(nx - 1, (k) => box(x - w / 2 + (w / nx) * (k + 1), y, z, s, 3, h, c)), ...rep(nz - 1, (k) => box(x, y, z + (h / nz) * (k + 1) - s / 2, w, 3, s, c))];
export const slats = (x: number, y: number, z: number, w: number, h: number, step = 7, c = 'c'): Part[] => rep(Math.max(1, Math.floor(h / step)), (k) => ({ ...box(x, y, z + (k + 0.2) * (h / Math.max(1, Math.floor(h / step))), w, 5, 1.4, c), tilt: 34 }));
export const knob = (x: number, z = 98, c = METAL): Part[] => [-1, 1].flatMap((k) => [box(x, k * 2.6, z, 3, 1.6, 14, c), box(x + (x > 0 ? -5 : 5), k * 4.4, z + 7, 13, 2, 2.4, c)]);
export const bar = (x: number, z: number, h: number, c = METAL): Part[] => [-1, 1].map((k) => cyl(x, k * 5, z, 3, h, c));
export const slab = (x: number, w: number, h: number, c = 'c'): Part => box(x, 0, 0, w, 4, h, c);
/** Almofadas em relevo nas duas faces. */
export const panels = (x: number, w: number, h: number, rows: [number, number][], cols = 2): Part[] => rows.flatMap(([a, b]) => rep(cols, (k) => [-1, 1].map((s) => box(x - w / 2 + 8 + ((w - 16) / cols) * (k + 0.5), s * 2.2, h * a, (w - 16) / cols - 6, 1.4, h * (b - a), 'c'))));
/** Folha de abrir: as peças vão de x0 a x1, com dobradiça em uma das pontas. */
export const swing = (parts: Part[], hinge: number, turn = 90): Leaf => ({ parts, at: [hinge, 0, 0], turn: hinge < 0 ? turn : -turn });

/* ---------- Contornos ---------- */
export const curve = (n: number, f: (u: number) => XY): XY[] => Array.from({ length: n + 1 }, (_, k) => f(k / n));
export const arch = (w: number, h: number): XY[] => { const r = Math.min(w / 2, h * 0.9); return [[-w / 2, 0], ...curve(20, (u) => [-Math.cos(u * Math.PI) * (w / 2), h - r + Math.sin(u * Math.PI) * r]), [w / 2, 0]]; };
export const gothic = (w: number, h: number): XY[] => { const k = Math.min(w * 0.866, h * 0.8), side = (u: number): XY => { const a = (u * Math.PI) / 3; return [w / 2 - Math.cos(a) * w, h - k + (Math.sin(a) * w * k) / (w * 0.866)]; }; return [[-w / 2, 0], ...curve(10, side), ...curve(10, side).reverse().slice(1).map(([x, z]): XY => [-x, z]), [w / 2, 0]]; };
export const oval = (w: number, h: number): XY[] => curve(35, (u) => [Math.cos(-u * Math.PI * 1.9445) * (w / 2), h / 2 + Math.sin(-u * Math.PI * 1.9445) * (h / 2)]);
export const half = (w: number, h: number): XY[] => [...curve(24, (u): XY => [-Math.cos(u * Math.PI) * (w / 2), Math.sin(u * Math.PI) * h])];
export const poly = (l: XY[]) => (w: number, h: number): XY[] => l.map(([x, z]) => [x * w, z * h]);
/** Encolhe o contorno em direção ao centro. */
/** Triângulo com cada lado empurrado para dentro. A redução pelo centro deixaria a diagonal sem moldura. */
const shrink = (p: XY[], s: number): XY[] => {
  const side = p.map((_, k) => Math.hypot(p[(k + 1) % 3][0] - p[(k + 2) % 3][0], p[(k + 1) % 3][1] - p[(k + 2) % 3][1])), sum = side[0] + side[1] + side[2];
  const c = [0, 1].map((a) => p.reduce((t, q, k) => t + q[a] * side[k], 0) / sum), area = Math.abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1]));
  const f = Math.max(0.1, 1 - (s * sum) / area);
  return p.map(([x, z]) => [c[0] + (x - c[0]) * f, c[1] + (z - c[1]) * f]);
};
export const inset = (p: XY[], s: number): XY[] => { if (p.length === 3) return shrink(p, s); const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, kx = 1 - (2 * s) / (Math.max(...xs) - Math.min(...xs)), kz = 1 - (2 * s) / (Math.max(...zs) - Math.min(...zs)); return p.map(([x, z]) => [cx + (x - cx) * kx, cz + (z - cz) * kz]); };
export const ring = (p: XY[], s: number, d: number, c: string, y = 0): Plate => ({ pts: p, hole: inset(p, s), y, d, c });

/* ---------- Planta ---------- */
export type Plan = Style['plan'];
export const leafPath = (x: number, len: number, dir: 1 | -1, h: number) => [{ d: `M${x} ${-h}V${-h - len}`, wide: 4 }, { d: `M${x} ${-h - len}A${len} ${len} 0 0 ${dir > 0 ? 1 : 0} ${x + dir * len} ${-h}` }];
export const one: Plan = (w, h) => leafPath(-w / 2, w, 1, h);
export const two: Plan = (w, h) => [...leafPath(-w / 2, w / 2, 1, h), ...leafPath(w / 2, w / 2, -1, h)];
export const glass: Plan = (w, h) => [{ d: `M${-w / 2} ${-h}H${w / 2}M${-w / 2} 0H${w / 2}M${-w / 2} ${h}H${w / 2}`, wide: 1.6 }];
export const gap: Plan = (w, h) => [{ d: `M${-w / 2} ${-h}H${w / 2}M${-w / 2} ${h}H${w / 2}`, wide: 1, dash: true }];
export const run = (n: number): Plan => (w, h) => [{ d: Array.from({ length: n }, (_, k) => { const y = n === 1 ? 0 : -h * 0.6 + ((k % 3) * h * 1.2) / Math.min(2, n - 1); return `M${-w / 2 + (w / n) * k - (k ? 5 : 0)} ${y}H${-w / 2 + (w / n) * (k + 1)}`; }).join(''), wide: 3 }];
export const fold = (n: number, both = false): Plan => (w, h) => { const f = (x0: number, dir: number, len: number, m: number) => `M${x0} ${-h}${Array.from({ length: m }, (_, k) => `L${x0 + dir * (len / m) * (k + 1) * 0.7} ${k % 2 ? -h : -h - (len / m) * 0.7}`).join('')}`; return [{ d: both ? f(-w / 2, 1, w / 2, n / 2) + f(w / 2, -1, w / 2, n / 2) : f(-w / 2, 1, w, n), wide: 3 }]; };
export const winOne: Plan = (w, h) => [...glass(w, h), ...leafPath(-w / 2, w, 1, h).map((p) => ({ ...p, wide: 1.2 }))];
export const winTwo: Plan = (w, h) => [...glass(w, h), ...two(w, h).map((p) => ({ ...p, wide: 1.2 }))];
export const tilt: Plan = (w, h) => [...glass(w, h), { d: `M${-w / 2} ${-h}L${-w / 2 + 6} ${-h - 22}H${w / 2 - 6}L${w / 2} ${-h}`, dash: true }];

/* ---------- Modelos ---------- */
export type Extra = Partial<Pick<Style, 'kind' | 'shape' | 'tags' | 'color' | 'width' | 'height' | 'sill'>>;
export const door = (id: string, name: string, width: number, height: number, plan: Plan, leaves: Style['leaves'], more: Extra = {}): Style => ({ id, name, group: 'Portas', kind: 'porta', width, height, sill: 0, color: WOOD, plan, leaves, ...more });
/** Porta de abrir de uma folha: só muda o desenho da folha. */
export const single = (id: string, name: string, make: (x: number, w: number, h: number) => Part[], more: Extra = {}, pull = true): Style =>
  door(id, name, 80, 210, one, (w, h, t) => [frame(w, h, t), swing([...make(0, w - 2 * F, h - F), ...(pull ? knob(w / 2 - F - 8) : [])], -w / 2 + F)], more);
export const pair = (id: string, name: string, make: (x: number, w: number, h: number) => Part[], more: Extra = {}): Style =>
  door(id, name, 140, 210, two, (w, h, t) => { const lw = w / 2 - F; return [frame(w, h, t), swing([...make(-lw / 2, lw - 0.4, h - F), ...knob(-8)], -w / 2 + F), swing([...make(lw / 2, lw - 0.4, h - F), ...knob(8)], w / 2 - F)]; }, { kind: 'portaDupla', ...more });
/** Folhas que correm: a folha k passa por trás da vizinha. */
export const slide = (n: number, make: (x: number, y: number, w: number, h: number) => Part[], sill = false): Style['leaves'] => (w, h, t) => {
  const pw = (w - 2 * F) / n;
  return [frame(w, h, t, sill), ...times(n, (k) => { const mid = n === 4 ? (k === 1 ? -1 : k === 2 ? 1 : 0) : k === 0 ? 1 : n === 3 && k === 2 ? -1 : 0; return { parts: make(-w / 2 + F + pw * (k + 0.5), n === 4 ? (k === 1 || k === 2 ? 2.2 : -2.2) : [-2.2, 2.2, -2.2][k % 3] * (n === 3 && k === 2 ? 2.4 : 1), pw + (n > 1 ? 2 : 0), h - F - (sill ? 3 : 0)).map((p) => ({ ...p, z: p.z + (sill ? 3 : 0) })), dx: mid * pw }; })];
};
export function times<T>(n: number, f: (k: number) => T): T[] { return Array.from({ length: n }, (_, k) => f(k)); }

export const win = (id: string, name: string, width: number, height: number, sill: number, plan: Plan, leaves: Style['leaves'], more: Extra = {}): Style => ({ id, name, group: 'Janelas', kind: 'janela', width, height, sill, color: '#f1efe9', plan, leaves, ...more });
/** Janela fixa com contorno próprio, moldura e, se quiser, travessas. */
export const shaped = (id: string, name: string, width: number, height: number, sill: number, shape: (w: number, h: number) => XY[], more: Extra = {}, inside: (w: number, h: number) => Part[] = () => []): Style =>
  win(id, name, width, height, sill, glass, (w, h, t) => { const p = shape(w, h); return [{ plates: [ring(p, F, t + 3, 'c'), { pts: inset(p, F), y: 0, d: 0.8, c: GLASS }], parts: inside(w, h) }]; }, { kind: 'fixa', shape, ...more });
export const inner = (w: number, h: number) => ({ iw: w - 2 * F, ih: h - F - 3 });

/** Folhas dobráveis: cada folha gira ao contrário da anterior e o conjunto recolhe para o lado. */
export function folds(w: number, h: number, t: number, per: number, sides: 1 | 2, wood = false): Leaf[] {
  const pw = (w - 2 * F) / (per * sides), out: Leaf[] = [frame(w, h, t)];
  for (let s = 0; s < sides; s++) for (let k = 0; k < per; k++) {
    const dir = s ? -1 : 1, x0 = dir * (-w / 2 + F), x = x0 + dir * pw * (k + 0.5);
    // Gira pelo próprio centro e anda até onde a dobradiça anterior foi parar.
    out.push({ parts: wood ? [box(x, 0, 0, pw - 0.6, 3.6, h - F), ...panels(x, pw, h - F, [[0.06, 0.46], [0.54, 0.94]], 1)] : sash(x, 0, 0, pw - 0.6, h - F), at: [x, 0, 0], turn: dir * (k % 2 ? -78 : 78), dx: -dir * (pw * (k + 0.5) * (1 - Math.cos((78 * Math.PI) / 180))) });
  }
  return out;
}
