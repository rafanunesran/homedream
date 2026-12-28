/**
 * Portas e janelas do catálogo. Cada modelo é feito de peças simples, como os móveis:
 * x corre na largura (0 no meio), y atravessa a parede (positivo = lado A) e z sobe a partir do peitoril.
 * As mesmas peças desenham o 3D, a parede de frente e a miniatura.
 */
import type { Opening, OpeningKind } from './types';
import { OPENINGS, OPENS, solid } from './catalog';
import { ball, box, cyl, rep, tubeX, BLACK, GLASS, METAL, WHITE, type Part } from './catalog/parts';
import { COBOGOS, type XY } from './cobogo';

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

const F = 5, WOOD = '#b58a63', IRON = '#33383d';
/* ---------- Peças ---------- */
const frame = (w: number, h: number, t: number, sill = false, c = WHITE): Leaf => ({ parts: [box(-w / 2 + F / 2, 0, 0, F, t + 3, h, c), box(w / 2 - F / 2, 0, 0, F, t + 3, h, c), box(0, 0, h - F, w - 2 * F, t + 3, F, c), ...(sill ? [box(0, 0, 0, w - 2 * F, t + 3, 3, c), box(0, 0, -3, w + 6, t + 8, 3, c)] : [])] });
/** Quadro de folha com miolo, centrado em x. */
const sash = (x: number, y: number, z: number, w: number, h: number, inner: Part[] | 'vidro' | null = 'vidro', s = 5, c = 'c'): Part[] => [
  box(x - w / 2 + s / 2, y, z, s, 3.6, h, c), box(x + w / 2 - s / 2, y, z, s, 3.6, h, c), box(x, y, z, w - 2 * s, 3.6, s, c), box(x, y, z + h - s, w - 2 * s, 3.6, s, c),
  ...(inner === 'vidro' ? [box(x, y, z + s, w - 2 * s, 0.8, h - 2 * s, GLASS)] : inner ?? []),
];
const bars = (x: number, y: number, z: number, w: number, h: number, nx: number, nz: number, c = 'c', s = 2.2): Part[] => [...rep(nx - 1, (k) => box(x - w / 2 + (w / nx) * (k + 1), y, z, s, 3, h, c)), ...rep(nz - 1, (k) => box(x, y, z + (h / nz) * (k + 1) - s / 2, w, 3, s, c))];
const slats = (x: number, y: number, z: number, w: number, h: number, step = 7, c = 'c'): Part[] => rep(Math.max(1, Math.floor(h / step)), (k) => ({ ...box(x, y, z + (k + 0.2) * (h / Math.max(1, Math.floor(h / step))), w, 5, 1.4, c), tilt: 34 }));
const knob = (x: number, z = 98, c = METAL): Part[] => [-1, 1].flatMap((k) => [box(x, k * 2.6, z, 3, 1.6, 14, c), box(x + (x > 0 ? -5 : 5), k * 4.4, z + 7, 13, 2, 2.4, c)]);
const bar = (x: number, z: number, h: number, c = METAL): Part[] => [-1, 1].map((k) => cyl(x, k * 5, z, 3, h, c));
const slab = (x: number, w: number, h: number, c = 'c'): Part => box(x, 0, 0, w, 4, h, c);
/** Almofadas em relevo nas duas faces. */
const panels = (x: number, w: number, h: number, rows: [number, number][], cols = 2): Part[] => rows.flatMap(([a, b]) => rep(cols, (k) => [-1, 1].map((s) => box(x - w / 2 + 8 + ((w - 16) / cols) * (k + 0.5), s * 2.2, h * a, (w - 16) / cols - 6, 1.4, h * (b - a), 'c'))));
/** Folha de abrir: as peças vão de x0 a x1, com dobradiça em uma das pontas. */
const swing = (parts: Part[], hinge: number, turn = 90): Leaf => ({ parts, at: [hinge, 0, 0], turn: hinge < 0 ? turn : -turn });

/* ---------- Contornos ---------- */
const curve = (n: number, f: (u: number) => XY): XY[] => Array.from({ length: n + 1 }, (_, k) => f(k / n));
const arch = (w: number, h: number): XY[] => { const r = Math.min(w / 2, h * 0.9); return [[-w / 2, 0], ...curve(20, (u) => [-Math.cos(u * Math.PI) * (w / 2), h - r + Math.sin(u * Math.PI) * r]), [w / 2, 0]]; };
const gothic = (w: number, h: number): XY[] => { const k = Math.min(w * 0.866, h * 0.8), side = (u: number): XY => { const a = (u * Math.PI) / 3; return [w / 2 - Math.cos(a) * w, h - k + (Math.sin(a) * w * k) / (w * 0.866)]; }; return [[-w / 2, 0], ...curve(10, side), ...curve(10, side).reverse().slice(1).map(([x, z]): XY => [-x, z]), [w / 2, 0]]; };
const oval = (w: number, h: number): XY[] => curve(35, (u) => [Math.cos(-u * Math.PI * 1.9445) * (w / 2), h / 2 + Math.sin(-u * Math.PI * 1.9445) * (h / 2)]);
const half = (w: number, h: number): XY[] => [...curve(24, (u): XY => [-Math.cos(u * Math.PI) * (w / 2), Math.sin(u * Math.PI) * h])];
const poly = (l: XY[]) => (w: number, h: number): XY[] => l.map(([x, z]) => [x * w, z * h]);
/** Encolhe o contorno em direção ao centro. */
const inset = (p: XY[], s: number): XY[] => { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, kx = 1 - (2 * s) / (Math.max(...xs) - Math.min(...xs)), kz = 1 - (2 * s) / (Math.max(...zs) - Math.min(...zs)); return p.map(([x, z]) => [cx + (x - cx) * kx, cz + (z - cz) * kz]); };
const ring = (p: XY[], s: number, d: number, c: string, y = 0): Plate => ({ pts: p, hole: inset(p, s), y, d, c });

/* ---------- Planta ---------- */
type Plan = Style['plan'];
const leafPath = (x: number, len: number, dir: 1 | -1, h: number) => [{ d: `M${x} ${-h}V${-h - len}`, wide: 4 }, { d: `M${x} ${-h - len}A${len} ${len} 0 0 ${dir > 0 ? 1 : 0} ${x + dir * len} ${-h}` }];
const one: Plan = (w, h) => leafPath(-w / 2, w, 1, h);
const two: Plan = (w, h) => [...leafPath(-w / 2, w / 2, 1, h), ...leafPath(w / 2, w / 2, -1, h)];
const glass: Plan = (w, h) => [{ d: `M${-w / 2} ${-h}H${w / 2}M${-w / 2} 0H${w / 2}M${-w / 2} ${h}H${w / 2}`, wide: 1.6 }];
const gap: Plan = (w, h) => [{ d: `M${-w / 2} ${-h}H${w / 2}M${-w / 2} ${h}H${w / 2}`, wide: 1, dash: true }];
const run = (n: number): Plan => (w, h) => [{ d: Array.from({ length: n }, (_, k) => { const y = n === 1 ? 0 : -h * 0.6 + ((k % 3) * h * 1.2) / Math.min(2, n - 1); return `M${-w / 2 + (w / n) * k - (k ? 5 : 0)} ${y}H${-w / 2 + (w / n) * (k + 1)}`; }).join(''), wide: 3 }];
const fold = (n: number, both = false): Plan => (w, h) => { const f = (x0: number, dir: number, len: number, m: number) => `M${x0} ${-h}${Array.from({ length: m }, (_, k) => `L${x0 + dir * (len / m) * (k + 1) * 0.7} ${k % 2 ? -h : -h - (len / m) * 0.7}`).join('')}`; return [{ d: both ? f(-w / 2, 1, w / 2, n / 2) + f(w / 2, -1, w / 2, n / 2) : f(-w / 2, 1, w, n), wide: 3 }]; };
const winOne: Plan = (w, h) => [...glass(w, h), ...leafPath(-w / 2, w, 1, h).map((p) => ({ ...p, wide: 1.2 }))];
const winTwo: Plan = (w, h) => [...glass(w, h), ...two(w, h).map((p) => ({ ...p, wide: 1.2 }))];
const tilt: Plan = (w, h) => [...glass(w, h), { d: `M${-w / 2} ${-h}L${-w / 2 + 6} ${-h - 22}H${w / 2 - 6}L${w / 2} ${-h}`, dash: true }];

/* ---------- Modelos ---------- */
type Extra = Partial<Pick<Style, 'kind' | 'shape' | 'tags' | 'color' | 'width' | 'height' | 'sill'>>;
const door = (id: string, name: string, width: number, height: number, plan: Plan, leaves: Style['leaves'], more: Extra = {}): Style => ({ id, name, group: 'Portas', kind: 'porta', width, height, sill: 0, color: WOOD, plan, leaves, ...more });
/** Porta de abrir de uma folha: só muda o desenho da folha. */
const single = (id: string, name: string, make: (x: number, w: number, h: number) => Part[], more: Extra = {}, pull = true): Style =>
  door(id, name, 80, 210, one, (w, h, t) => [frame(w, h, t), swing([...make(0, w - 2 * F, h - F), ...(pull ? knob(w / 2 - F - 8) : [])], -w / 2 + F)], more);
const pair = (id: string, name: string, make: (x: number, w: number, h: number) => Part[], more: Extra = {}): Style =>
  door(id, name, 140, 210, two, (w, h, t) => { const lw = w / 2 - F; return [frame(w, h, t), swing([...make(-lw / 2, lw - 0.4, h - F), ...knob(-8)], -w / 2 + F), swing([...make(lw / 2, lw - 0.4, h - F), ...knob(8)], w / 2 - F)]; }, { kind: 'portaDupla', ...more });
/** Folhas que correm: a folha k passa por trás da vizinha. */
const slide = (n: number, make: (x: number, y: number, w: number, h: number) => Part[], sill = false): Style['leaves'] => (w, h, t) => {
  const pw = (w - 2 * F) / n;
  return [frame(w, h, t, sill), ...times(n, (k) => { const mid = n === 4 ? (k === 1 ? -1 : k === 2 ? 1 : 0) : k === 0 ? 1 : n === 3 && k === 2 ? -1 : 0; return { parts: make(-w / 2 + F + pw * (k + 0.5), n === 4 ? (k === 1 || k === 2 ? 2.2 : -2.2) : [-2.2, 2.2, -2.2][k % 3] * (n === 3 && k === 2 ? 2.4 : 1), pw + (n > 1 ? 2 : 0), h - F - (sill ? 3 : 0)).map((p) => ({ ...p, z: p.z + (sill ? 3 : 0) })), dx: mid * pw }; })];
};
function times<T>(n: number, f: (k: number) => T): T[] { return Array.from({ length: n }, (_, k) => f(k)); }

const DOORS: Style[] = [
  single('almofadada', 'Porta almofadada', (x, w, h) => [slab(x, w, h), ...panels(x, w, h, [[0.06, 0.36], [0.42, 0.66], [0.72, 0.95]])], { tags: 'madeira maciça entrada clássica' }),
  single('frisada', 'Porta com frisos', (x, w, h) => [slab(x, w, h), ...rep(4, (k) => [-1, 1].map((s) => box(x, s * 2, h * (0.2 + k * 0.2), w, 0.6, 1.6, METAL)))], { color: '#f1efe9', tags: 'laqueada moderna' }),
  single('ripada', 'Porta ripada', (x, w, h) => [slab(x, w, h, '#4a3a2e'), ...rep(Math.floor(w / 6), (k) => [-1, 1].map((s) => box(x - w / 2 + 3 + k * (w / Math.floor(w / 6)), s * 2.8, 0, 3.6, 2, h, 'c')))], { tags: 'madeira' }),
  single('visor', 'Porta com visor', (x, w, h) => [box(x - w * 0.36, 0, 0, w * 0.28, 4, h), box(x + w * 0.16, 0, 0, w * 0.68, 4, h * 0.3), box(x + w * 0.4, 0, h * 0.3, w * 0.2, 4, h * 0.7), box(x + w * 0.04, 0, h * 0.92, w * 0.52, 4, h * 0.08), box(x + w * 0.04, 0, h * 0.3, w * 0.52, 0.8, h * 0.62, GLASS)], { tags: 'vidro' }),
  single('meioVidro', 'Porta meio vidro', (x, w, h) => [...sash(x, 0, 0, w, h, null, 9), box(x, 0, 9, w - 18, 4, h * 0.38), box(x, 0, 9 + h * 0.38, w - 18, 0.8, h * 0.62 - 18, GLASS), ...bars(x, 0, 9 + h * 0.38, w - 18, h * 0.62 - 18, 2, 3)], { tags: 'cozinha serviço' }),
  single('vidro', 'Porta de vidro', (x, w, h) => [box(x, 0, 0, w, 1.2, h, GLASS), box(x, 0, 0, w, 3, 8, 'c'), box(x, 0, h - 6, w, 3, 6, 'c')], { color: METAL, kind: 'porta', tags: 'blindex temperado' }),
  single('francesa', 'Porta francesa quadriculada', (x, w, h) => [...sash(x, 0, 0, w, h, 'vidro', 9), ...bars(x, 0, 9, w - 18, h - 18, 2, 5)], { color: '#f1efe9', tags: 'vidro' }),
  single('serralheria', 'Porta de ferro e vidro', (x, w, h) => [...sash(x, 0, 0, w, h, 'vidro', 4), ...bars(x, 0, 4, w - 8, h - 8, 2, 4, 'c', 2.4)], { color: IRON, tags: 'industrial preta serralheria' }),
  single('veneziana', 'Porta veneziana', (x, w, h) => sash(x, 0, 0, w, h, slats(x, 0, 9, w - 18, h - 18), 9), { color: '#f1efe9', tags: 'ventilada closet serviço' }),
  single('cortaFogo', 'Porta corta-fogo', (x, w, h) => [slab(x, w, h), ...[-1, 1].map((s) => tubeX(x, s * 7, 98, w * 0.8, 4, '#c33a32')), ...[-1, 1].map((s) => box(x, s * 2.2, h * 0.72, 26, 0.6, 12, '#3f8a4f'))], { color: '#b9463c', width: 90, tags: 'segurança emergência' }, false),
  single('acustica', 'Porta acústica estofada', (x, w, h) => [slab(x, w, h), ...rep(3, (a) => rep(6, (b) => [-1, 1].map((s) => box(x - w / 2 + (w / 3) * (a + 0.5), s * 3, (h / 6) * b + 1.5, w / 3 - 2, 2.4, h / 6 - 3))))], { color: '#6b4a3e', tags: 'estúdio cinema' }),
  single('grade', 'Porta de grade', (x, w, h) => [...sash(x, 0, 0, w, h, null, 4), ...bars(x, 0, 4, w - 8, h - 8, 7, 1, 'c', 1.8), box(x, 0, h * 0.45, w - 8, 3, 4)], { color: IRON, tags: 'ferro segurança portão' }),
  single('tela', 'Porta com tela', (x, w, h) => [...sash(x, 0, 0, w, h, null, 7), box(x, 0, h * 0.4, w - 14, 3, 6), ...bars(x, 0, 7, w - 14, h - 14, 14, 34, '#8d9499', 0.5)], { color: '#f1efe9', tags: 'mosquiteiro inseto' }),
  single('acessivel', 'Porta acessível', (x, w, h) => [slab(x, w, h), ...[-1, 1].flatMap((s) => [tubeX(x, s * 6, 88, w * 0.6, 3.4, METAL), box(x, s * 2.2, 0, w - 2, 0.6, 40, METAL)])], { width: 100, color: '#e4dfd3', tags: 'pcd cadeirante barra banheiro' }),
  single('invisivel', 'Porta invisível', (x, w, h) => [slab(x, w, h), box(x + w / 2 - 6, 2.4, 95, 2, 1.4, 16, METAL)], { color: '#f4f1ea', tags: 'mimetizada painel' }, false),
  door('holandesa', 'Porta holandesa', 85, 210, one, (w, h, t) => { const lw = w - 2 * F, half = (h - F) * 0.48; return [frame(w, h, t), swing([box(0, 0, 0, lw, 4, half - 0.5), box(0, 0, half - 4, lw, 12, 3), ...panels(0, lw, half, [[0.12, 0.84]]), ...knob(lw / 2 - 8, half - 26)], -lw / 2, 18), swing([box(0, 0, half, lw, 4, h - F - half), ...rep(2, (k) => [-1, 1].map((s) => box((k - 0.5) * lw * 0.46, s * 2.2, half + 10, lw * 0.38, 1.4, h - F - half - 20)))], -lw / 2)]; }, { tags: 'meia porta duas partes cocheira' }),
  door('pivotante', 'Porta pivotante', 120, 240, (w, h) => [{ d: `M${-w * 0.3} ${h}V${-w * 0.7}`, wide: 4 }, { d: `M${-w * 0.3} ${-w * 0.7}A${w * 0.7} ${w * 0.7} 0 0 1 ${w * 0.4 + w * 0.1} ${-h}` }], (w, h, t) => [frame(w, h, t), { parts: [slab(0, w - 2 * F, h - F), ...rep(5, (k) => [-1, 1].map((s) => box(0, s * 2.1, (h / 6) * (k + 1), w - 2 * F, 0.5, 1))), ...bar(w / 2 - 20, 40, h * 0.6)], at: [-w * 0.3, 0, 0], turn: 90 }], { tags: 'entrada grande' }),
  door('pivotanteVidro', 'Porta pivotante de vidro', 120, 240, (w, h) => [{ d: `M${-w * 0.3} ${h}V${-w * 0.7}`, wide: 4 }, { d: `M${-w * 0.3} ${-w * 0.7}A${w * 0.7} ${w * 0.7} 0 0 1 ${w / 2} ${-h}` }], (w, h, t) => [frame(w, h, t, false, IRON), { parts: [box(0, 0, 0, w - 2 * F, 1.4, h - F, GLASS), box(0, 0, 0, w - 2 * F, 3.4, 9), box(0, 0, h - F - 7, w - 2 * F, 3.4, 7), ...bar(w / 2 - 20, 40, h * 0.6)], at: [-w * 0.3, 0, 0], turn: 90 }], { color: IRON, tags: 'entrada grande' }),
  door('bandeira', 'Porta com bandeira de vidro', 85, 260, one, (w, h, t) => { const z = Math.min(210, h * 0.8), lw = w - 2 * F; return [frame(w, h, t), { parts: [box(0, 0, z, lw, t + 3, 5, WHITE), box(0, 0, z + 5, lw, 0.8, h - z - 10, GLASS), box(0, 0, z + 5, 2.4, 3, h - z - 10, WHITE)] }, swing([slab(0, lw, z), ...panels(0, lw, z, [[0.06, 0.42], [0.5, 0.94]]), ...knob(lw / 2 - 8)], -lw / 2)]; }, { tags: 'antiga vidro alta' }),
  door('lateral', 'Porta com vidro lateral', 130, 210, (w, h) => [...leafPath(-w / 2, w * 0.66, 1, h), { d: `M${w * 0.16} 0H${w / 2}`, wide: 2 }], (w, h, t) => { const x = w * 0.16, lw = x + w / 2 - F; return [frame(w, h, t), { parts: [box(x + 2.5, 0, 0, 5, t + 3, h - F, WHITE), box((x + w / 2) / 2, 0, 0, w / 2 - x - 5, 0.8, h - F, GLASS)] }, swing([slab(x - lw / 2, lw, h - F), ...panels(x - lw / 2, lw, h - F, [[0.06, 0.46], [0.54, 0.94]], 1), ...bar(x - 9, 60, 90)], -w / 2 + F)]; }, { tags: 'entrada fixo' }),
  door('emArco', 'Porta em arco', 95, 225, one, (w, h, t) => { const p = arch(w, h), q = inset(p, F).map(([x, z]): XY => [x, z < F + 0.1 ? 0 : z]); return [{ plates: [ring(p, F, t + 3, WHITE)] }, { plates: [{ pts: q, y: 0, d: 4, c: 'c' }], parts: [...rep(3, (k) => [-1, 1].map((s) => box((k - 1) * w * 0.24, s * 2.2, 14, 1.2, 0.8, h * 0.66, '#7a5a41'))), ...knob(w / 2 - F - 9)], at: [-w / 2 + F, 0, 0], turn: 90 }]; }, { shape: arch, tags: 'redonda rústica entrada' }),
  door('ogivalPorta', 'Porta ogival', 100, 240, one, (w, h, t) => { const p = gothic(w, h), q = inset(p, F).map(([x, z]): XY => [x, z < F + 0.1 ? 0 : z]); return [{ plates: [ring(p, F, t + 3, WHITE)] }, { plates: [{ pts: q, y: 0, d: 4, c: 'c' }], parts: [...[0.22, 0.56].flatMap((k) => [-1, 1].map((s) => box(-w * 0.08, s * 2.4, h * k, w * 0.66, 1, 4, IRON))), ball(w / 2 - F - 9, 3, 98, 6, 6, IRON), ball(w / 2 - F - 9, -3, 98, 6, 6, IRON)], at: [-w / 2 + F, 0, 0], turn: 90 }]; }, { color: '#7a5237', shape: gothic, tags: 'gótica castelo capela' }),
  pair('duplaAlmofadada', 'Porta dupla almofadada', (x, w, h) => [slab(x, w, h), ...panels(x, w, h, [[0.06, 0.34], [0.4, 0.94]], 1)], { tags: 'entrada clássica' }),
  pair('duplaVidro', 'Porta dupla de vidro', (x, w, h) => [box(x, 0, 0, w, 1.2, h, GLASS), box(x, 0, 0, w, 3, 8), box(x, 0, h - 6, w, 3, 6)], { color: METAL, tags: 'blindex temperado loja' }),
  pair('duplaFrancesa', 'Porta balcão francesa', (x, w, h) => [...sash(x, 0, 0, w, h, null, 7), box(x, 0, 7, w - 14, 3, h * 0.24), box(x, 0, 7 + h * 0.24, w - 14, 0.8, h * 0.76 - 14, GLASS), ...bars(x, 0, 7 + h * 0.24, w - 14, h * 0.76 - 14, 2, 4)], { color: '#f1efe9', tags: 'varanda sacada vidro' }),
  pair('balcaoVeneziana', 'Porta balcão veneziana', (x, w, h) => sash(x, 0, 0, w, h, slats(x, 0, 7, w - 14, h - 14), 7), { color: '#f1efe9', tags: 'varanda sacada quarto' }),
  door('duplaArco', 'Porta dupla em arco', 160, 250, two, (w, h, t) => { const p = arch(w, h), z = h - w / 2 - 4, lw = w / 2 - F; return [{ plates: [ring(p, F, t + 3, WHITE), { pts: inset(p, F).filter(([, v]) => v > z).concat([[w / 2 - F, z + 4], [-w / 2 + F, z + 4]]), y: 0, d: 0.8, c: GLASS }], parts: [box(0, 0, z, w - 2 * F, t + 3, 4, WHITE), ...rep(3, (k) => box((k - 1) * w * 0.22, 0, z + 4, 2, 3, k === 1 ? w / 2 - F : w * 0.38, WHITE))] }, ...[-1, 1].map((k) => swing([slab((k * lw) / 2, lw - 0.4, z), ...panels((k * lw) / 2, lw, z, [[0.06, 0.42], [0.48, 0.94]], 1), ...knob(k * 8)], k * lw))]; }, { kind: 'portaDupla', shape: arch, tags: 'entrada colonial' }),
  door('vaivem', 'Porta vaivém', 90, 210, (w, h) => [...leafPath(-w / 2, w, 1, h), { d: `M${-w / 2} ${h}V${h + w}A${w} ${w} 0 0 0 ${w / 2} ${h}`, dash: true }], (w, h, t) => [frame(w, h, t), swing([slab(0, w - 2 * F, h - F), ...[-1, 1].map((s) => box(0, s * 2.1, 0, w - 2 * F, 0.5, 32, METAL)), box(0, 0, h * 0.68, 26, 4.6, 30, '#8fb0c0')], -w / 2 + F)], { color: '#d9dcdc', tags: 'cozinha restaurante' }),
  door('saloon', 'Porta saloon', 100, 210, two, (w, h, t) => { const lw = w / 2 - F; return [frame(w, h, t), ...[-1, 1].map((k) => { const x = (k * lw) / 2, z = h * 0.26, lh = h * 0.42; return swing([...sash(x, 0, z, lw - 0.6, lh, slats(x, 0, z + 6, lw - 12, lh - 12, 6), 6), ...rep(5, (j) => box(k * (j + 0.5) * (lw / 5), 0, z + lh, lw / 5, 3.6, 3 + (4 - j) * 0.2 + j * 2.4))], k * lw); })]; }, { kind: 'portaDupla', tags: 'bar faroeste vaivém' }),
  door('correr3', 'Porta de correr de 3 folhas', 270, 215, run(3), slide(3, (x, y, w, h) => sash(x, y, 0, w, h)), { kind: 'correr', color: '#f1efe9', tags: 'vidro varanda' }),
  door('correr4', 'Porta de correr de 4 folhas', 360, 220, run(4), slide(4, (x, y, w, h) => sash(x, y, 0, w, h)), { kind: 'correr', color: IRON, tags: 'vidro varanda' }),
  door('correrVeneziana', 'Porta de correr com veneziana', 200, 215, run(2), slide(2, (x, y, w, h) => (x < 0 ? sash(x, y, 0, w, h, slats(x, y, 5, w - 10, h - 10)) : sash(x, y, 0, w, h))), { kind: 'correr', color: '#f1efe9', tags: 'quarto varanda' }),
  door('embutida', 'Porta de correr embutida', 80, 210, (w, h) => [{ d: `M${-w / 2} 0H${w * 0.35}`, wide: 3 }, { d: `M${w / 2} ${-h * 0.4}H${w * 1.45}M${w / 2} ${h * 0.4}H${w * 1.45}`, dash: true }], (w, h, t) => [frame(w, h, t), { parts: [box(0, 0, 0, w - 2 * F, 3.4, h - F), box(-w / 2 + F + 7, 0, 95, 4, 4.2, 14, IRON)], dx: w - 2 * F - 8 }], { kind: 'correr', color: '#f1efe9', tags: 'bolso parede pocket' }),
  door('japonesa', 'Porta japonesa', 180, 210, run(2), slide(2, (x, y, w, h) => [...sash(x, y, 0, w, h, [box(x, y, 4, w - 8, 0.8, h - 8, '#f3ecd9')], 4), ...bars(x, y, 4, w - 8, h - 8, 3, 6, 'c', 1.4)]), { kind: 'correr', color: '#4a3a2e', tags: 'shoji papel correr' }),
  door('camarao', 'Porta camarão', 160, 215, fold(4), (w, h, t) => folds(w, h, t, 4, 1), { kind: 'sanfonada', color: '#f1efe9', tags: 'dobrável vidro varanda' }),
  door('camaraoDupla', 'Porta camarão dupla', 320, 220, fold(6, true), (w, h, t) => folds(w, h, t, 3, 2), { kind: 'sanfonada', color: IRON, tags: 'dobrável vidro varanda' }),
  door('camaraoMadeira', 'Porta camarão de madeira', 80, 210, fold(2), (w, h, t) => folds(w, h, t, 2, 1, true), { kind: 'sanfonada', tags: 'dobrável closet banheiro' }),
  door('garagemBasculante', 'Portão basculante', 280, 230, (w, h) => [{ d: `M${-w / 2} 0H${w / 2}`, wide: 3 }, { d: `M${-w / 2} ${-h}V${-h - 70}H${w / 2}V${-h}`, dash: true }], (w, h, t) => [frame(w, h, t), { parts: [...sash(0, 0, 0, w - 2 * F, h - F, null, 6), ...rep(Math.round(w / 14), (k) => box(-w / 2 + F + 6 + ((w - 2 * F - 12) / Math.round(w / 14)) * (k + 0.5), 0, 6, (w - 2 * F - 12) / Math.round(w / 14) - 0.8, 2.6, h - F - 12))], at: [0, 0, h - F], tip: -82 }], { kind: 'garagem', color: '#8a6244', tags: 'garagem madeira' }),
  door('garagemRolo', 'Porta de enrolar', 300, 240, (w, h) => [{ d: `M${-w / 2} 0H${w / 2}`, wide: 3, dash: true }], (w, h, t) => [frame(w, h, t, false, METAL), { parts: rep(Math.floor((h - F) / 8), (k) => box(0, 0, k * 8, w - 2 * F, 3, 7.2)), dz: h - F - 24 }, { parts: [box(0, -t / 2 - 13, h - 6, w, 26, 26, METAL)] }], { kind: 'garagem', color: '#aab1b5', tags: 'garagem loja aço comercial' }),
  door('garagemVidro', 'Portão de garagem de vidro', 300, 230, (w) => [{ d: `M${-w / 2} 0H${w / 2}`, wide: 3, dash: true }], (w, h, t) => [frame(w, h, t, false, IRON), { parts: rep(4, (k) => [...sash(0, 0, ((h - F) / 4) * k, w - 2 * F, (h - F) / 4 - 0.6, 'vidro', 4), ...bars(0, 0, ((h - F) / 4) * k + 4, w - 2 * F - 8, (h - F) / 4 - 8.6, 4, 1)]), dz: (h - F) * 0.9 }], { kind: 'garagem', color: IRON, tags: 'seccionado moderno' }),
  door('portaoCorrer', 'Portão de correr', 350, 230, (w, h) => [{ d: `M${-w / 2} ${-h - 5}H${w / 2}`, wide: 3 }, { d: `M${w / 2} ${-h - 5}H${w * 1.45}`, dash: true }], (w, h, t) => [{ parts: [...sash(0, -t / 2 - 4, 4, w + 6, h - 4, null, 7), ...rep(9, (k) => box(0, -t / 2 - 4, 13 + ((h - 24) / 9) * k, w - 8, 3, (h - 24) / 9 - 2.5)), ...[-1, 1].map((k) => tubeX(k * w * 0.36, -t / 2 - 4, 0, 4, 9, BLACK))], dx: w * 0.95 }, { parts: [box(w * 0.48, -t / 2 - 4, 0, w * 1.92, 5, 1.2, METAL)] }], { kind: 'garagem', color: '#59646e', tags: 'garagem externo automático' }),
  door('portaoGrade', 'Portão de grade', 300, 220, two, (w, h) => { const lw = w / 2; return [-1, 1].map((k) => swing([...sash((k * lw) / 2, 0, 5, lw - 1.5, h - 5, null, 5), ...bars((k * lw) / 2, 0, 10, lw - 11, h - 15, Math.round(lw / 12), 1, 'c', 2), box((k * lw) / 2, 0, h * 0.42, lw - 11, 3, 5)], k * lw)); }, { kind: 'portaDupla', color: IRON, tags: 'garagem ferro externo' }),
  door('portinhola', 'Portão baixo de jardim', 100, 110, one, (w, h) => [swing([...[0.22, 0.7].map((k) => box(0, -1.6, h * k, w - 4, 3, 7)), ...rep(7, (k) => box(-w / 2 + 2 + ((w - 4) / 7) * (k + 0.5), 1, 4, (w - 4) / 7 - 3, 2.4, h - 14 + Math.sin(((k + 0.5) / 7) * Math.PI) * 10))], -w / 2 + 2)], { color: '#f1efe9', tags: 'cerca externo madeira portãozinho' }),
  door('petPorta', 'Porta com passagem para pet', 80, 210, one, (w, h, t) => { const lw = w - 2 * F; return [frame(w, h, t), swing([box(-lw * 0.34, 0, 0, lw * 0.32, 4, 44), box(lw * 0.34, 0, 0, lw * 0.32, 4, 44), box(0, 0, 0, lw * 0.36, 4, 6), box(0, 0, 44, lw, 4, h - F - 44), box(0, 0, 6, lw * 0.34, 1.4, 37, '#8fb0c0'), ...knob(lw / 2 - 8)], -lw / 2)]; }, { tags: 'cachorro gato' }),
  door('vaoOgival', 'Vão ogival', 120, 240, gap, () => [], { kind: 'vao', shape: gothic, tags: 'gótico arco passagem' }),
  door('vaoCanto', 'Vão com cantos chanfrados', 140, 220, gap, () => [], { kind: 'vao', shape: poly([[-0.5, 0], [-0.5, 0.82], [-0.36, 1], [0.36, 1], [0.5, 0.82], [0.5, 0]]), tags: 'passagem' }),
  door('vaoMoldura', 'Vão com moldura', 140, 220, gap, (w, h, t) => [{ parts: [...[-1, 1].map((k) => box(k * (w / 2 - 4), 0, 0, 8, t + 6, h)), box(0, 0, h - 8, w - 16, t + 6, 8), box(0, 0, h, w + 12, t + 8, 5)].map((p) => ({ ...p, c: 'c' })) }], { kind: 'vao', tags: 'portal madeira passagem' }),
];

/** Folhas dobráveis: cada folha gira ao contrário da anterior e o conjunto recolhe para o lado. */
function folds(w: number, h: number, t: number, per: number, sides: 1 | 2, wood = false): Leaf[] {
  const pw = (w - 2 * F) / (per * sides), out: Leaf[] = [frame(w, h, t)];
  for (let s = 0; s < sides; s++) for (let k = 0; k < per; k++) {
    const dir = s ? -1 : 1, x0 = dir * (-w / 2 + F), x = x0 + dir * pw * (k + 0.5);
    // Gira pelo próprio centro e anda até onde a dobradiça anterior foi parar.
    out.push({ parts: wood ? [box(x, 0, 0, pw - 0.6, 3.6, h - F), ...panels(x, pw, h - F, [[0.06, 0.46], [0.54, 0.94]], 1)] : sash(x, 0, 0, pw - 0.6, h - F), at: [x, 0, 0], turn: dir * (k % 2 ? -78 : 78), dx: -dir * (pw * (k + 0.5) * (1 - Math.cos((78 * Math.PI) / 180))) });
  }
  return out;
}

const win = (id: string, name: string, width: number, height: number, sill: number, plan: Plan, leaves: Style['leaves'], more: Extra = {}): Style => ({ id, name, group: 'Janelas', kind: 'janela', width, height, sill, color: '#f1efe9', plan, leaves, ...more });
/** Janela fixa com contorno próprio, moldura e, se quiser, travessas. */
const shaped = (id: string, name: string, width: number, height: number, sill: number, shape: (w: number, h: number) => XY[], more: Extra = {}, inside: (w: number, h: number) => Part[] = () => []): Style =>
  win(id, name, width, height, sill, glass, (w, h, t) => { const p = shape(w, h); return [{ plates: [ring(p, F, t + 3, 'c'), { pts: inset(p, F), y: 0, d: 0.8, c: GLASS }], parts: inside(w, h) }]; }, { kind: 'fixa', shape, ...more });
const inner = (w: number, h: number) => ({ iw: w - 2 * F, ih: h - F - 3 });

const WINDOWS: Style[] = [
  win('j3folhas', 'Janela de correr de 3 folhas', 200, 120, 100, run(3), slide(3, (x, y, w, h) => sash(x, y, 0, w, h, 'vidro', 4), true), { tags: 'alumínio' }),
  win('j4folhas', 'Janela de correr de 4 folhas', 240, 120, 100, run(4), slide(4, (x, y, w, h) => sash(x, y, 0, w, h, 'vidro', 4), true), { tags: 'alumínio' }),
  win('correrVeneziana', 'Janela de correr com veneziana', 180, 120, 100, run(3), slide(3, (x, y, w, h) => (x < -5 ? sash(x, y, 0, w, h, slats(x, y, 4, w - 8, h - 8, 6), 4) : sash(x, y, 0, w, h, 'vidro', 4)), true), { kind: 'veneziana', tags: 'quarto alumínio' }),
  win('abrir1', 'Janela de abrir', 70, 110, 100, winOne, (w, h, t) => { const { iw, ih } = inner(w, h); return [frame(w, h, t, true), swing([...sash(0, 0, 3, iw, ih), box(iw / 2 - 3, 2.6, h / 2, 2, 2, 11, METAL)], -iw / 2)]; }, { tags: 'uma folha' }),
  win('abrir2', 'Janela de abrir dupla', 130, 120, 95, winTwo, (w, h, t) => { const { iw, ih } = inner(w, h); return [frame(w, h, t, true), ...[-1, 1].map((k) => swing([...sash((k * iw) / 4, 0, 3, iw / 2 - 0.4, ih), box(k * 4, 2.6, h / 2, 2, 2, 11, METAL)], (k * iw) / 2))]; }, { tags: 'duas folhas' }),
  win('colonial', 'Janela colonial', 130, 130, 90, winTwo, (w, h, t) => { const { iw, ih } = inner(w, h); return [frame(w, h, t, true), ...[-1, 1].map((k) => swing([...sash((k * iw) / 4, 0, 3, iw / 2 - 0.4, ih), ...bars((k * iw) / 4, 0, 8, iw / 2 - 10, ih - 10, 2, 4)], (k * iw) / 2))]; }, { tags: 'quadriculada madeira fazenda' }),
  win('venezianaAbrir', 'Janela com venezianas de abrir', 120, 130, 90, winTwo, (w, h, t) => { const { iw, ih } = inner(w, h); return [frame(w, h, t, true), { parts: [...sash(0, 2, 3, iw, ih), box(0, 2, 3, 4, 3, ih)] }, ...[-1, 1].map((k) => ({ parts: sash((k * iw) / 4, -t / 2 - 1, 3, iw / 2 - 0.4, ih, slats((k * iw) / 4, -t / 2 - 1, 8, iw / 2 - 10, ih - 10, 6)), at: [(k * iw) / 2, -t / 2 - 1, 0] as [number, number, number], turn: k * 165 }))]; }, { kind: 'veneziana', color: '#5f7d6a', tags: 'francesa fazenda madeira' }),
  win('persianaIntegrada', 'Janela com persiana integrada', 150, 120, 100, run(2), (w, h, t) => [frame(w, h, t, true), ...[-1, 1].map((k) => ({ parts: sash((k * (w - 2 * F)) / 4, k * 2, 3, w / 2 - F + 1, h - F - 21, 'vidro', 4) })), { parts: [box(0, 0, h - F - 18, w - 2 * F, t * 0.8, 18)] }, { parts: rep(Math.floor((h * 0.45) / 5), (k) => box(0, -t * 0.3, h - F - 22 - k * 5, w - 2 * F, 1.4, 4.4)), dz: h * 0.3 }], { kind: 'janela', tags: 'enrolar quarto' }),
  win('guilhotina', 'Janela guilhotina', 80, 130, 90, glass, (w, h, t) => { const { iw, ih } = inner(w, h); return [frame(w, h, t, true), { parts: [...sash(0, -2, 3 + ih / 2, iw, ih / 2), ...bars(0, -2, 8 + ih / 2, iw - 10, ih / 2 - 10, 3, 2)] }, { parts: [...sash(0, 2, 3, iw, ih / 2 + 3), ...bars(0, 2, 8, iw - 10, ih / 2 - 7, 3, 2)], dz: ih * 0.42 }]; }, { tags: 'subir americana antiga' }),
  win('maximar', 'Janela maxim-ar', 80, 60, 150, tilt, (w, h, t) => { const { iw, ih } = inner(w, h); return [frame(w, h, t, true), { parts: [...sash(0, 0, 3, iw, ih), box(0, 2.6, 6, 11, 2, 2, METAL)], at: [0, 0, 3 + ih], tip: 45 }]; }, { kind: 'basculante', tags: 'banheiro projetante' }),
  win('maximarDupla', 'Janela maxim-ar dupla', 140, 60, 150, tilt, (w, h, t) => { const { iw, ih } = inner(w, h); return [frame(w, h, t, true), { parts: [box(0, 0, 3, 4, t + 1, ih, WHITE)] }, ...[-1, 1].map((k) => ({ parts: sash((k * iw) / 4, 0, 3, iw / 2 - 2.4, ih), at: [0, 0, 3 + ih] as [number, number, number], tip: 45 }))]; }, { kind: 'basculante', tags: 'banheiro cozinha projetante' }),
  win('vitro', 'Vitrô basculante', 80, 80, 140, tilt, (w, h, t) => { const { iw, ih } = inner(w, h), n = 4; return [frame(w, h, t, true), ...times(n, (k) => ({ parts: sash(0, 0, 3 + (ih / n) * k, iw, ih / n - 0.4, 'vidro', 2.4), at: [0, 0, 3 + (ih / n) * (k + 0.5)] as [number, number, number], tip: 55 }))]; }, { kind: 'basculante', color: IRON, tags: 'banheiro serviço ferro' }),
  win('oscilobatente', 'Janela oscilobatente', 90, 130, 90, winOne, (w, h, t) => { const { iw, ih } = inner(w, h); return [frame(w, h, t, true), { parts: [...sash(0, 0, 3, iw, ih, 'vidro', 7), box(iw / 2 - 3.5, 2.8, h / 2 - 6, 2.4, 2, 13, METAL)], at: [0, 0, 3], tip: 14 }]; }, { color: IRON, tags: 'tombar europeia pvc' }),
  win('pivotanteH', 'Janela pivotante horizontal', 110, 90, 120, tilt, (w, h, t) => { const { iw, ih } = inner(w, h); return [frame(w, h, t, true), { parts: sash(0, 0, 3, iw, ih), at: [0, 0, 3 + ih / 2], tip: 60 }]; }, { tags: 'giratória' }),
  win('pivotanteV', 'Janela pivotante vertical', 80, 140, 90, (w, h) => [...glass(w, h), { d: `M${-w * 0.18} ${w * 0.34}L${w * 0.18} ${-w * 0.34}`, wide: 2 }], (w, h, t) => { const { iw, ih } = inner(w, h); return [frame(w, h, t, true), { parts: sash(0, 0, 3, iw, ih), at: [0, 0, 0], turn: 75 }]; }, { tags: 'giratória' }),
  win('camarao', 'Janela camarão', 200, 120, 100, fold(4), (w, h, t) => [...folds(w, h - 3, t, 4, 1).map((l) => ({ ...l, parts: l.parts!.map((p) => ({ ...p, z: p.z + 3 })) })), { parts: [box(0, 0, -3, w + 6, t + 14, 6, WHITE)] }], { kind: 'janela', color: IRON, tags: 'dobrável cozinha gourmet bar' }),
  win('passaPrato', 'Janela passa-prato', 150, 100, 105, glass, (w, h, t) => [frame(w, h, t), { parts: [box(0, t / 2 + 8, -5, w + 10, t + 32, 5, '#7a5a41')] }, { parts: sash(0, 0, 0, w - 2 * F, h - F), dz: h * 0.9 }], { tags: 'cozinha balcão bar' }),
  win('panoramica', 'Janela panorâmica', 300, 160, 60, glass, (w, h, t) => [frame(w, h, t, true, 'c'), { parts: [box(0, 0, 3, w - 2 * F, 1, h - F - 3, GLASS)] }], { kind: 'fixa', color: IRON, tags: 'vista grande fixa' }),
  win('pisoTeto', 'Janela do piso ao teto', 200, 260, 0, glass, (w, h, t) => { const n = Math.max(1, Math.round(w / 100)); return [frame(w, h, t, false, 'c'), { parts: [box(0, 0, 0, w - 2 * F, 1, h - F, GLASS), ...bars(0, 0, 0, w - 2 * F, h - F, n, 1, 'c', 4)] }]; }, { kind: 'fixa', color: IRON, tags: 'vidro fachada' }),
  win('peleVidro', 'Pele de vidro', 400, 265, 0, glass, (w, h, t) => { const n = Math.max(1, Math.round(w / 100)); return [{ parts: [box(0, 0, 0, w, 1, h, GLASS), ...sash(0, 0, 0, w, h, null, 5), ...bars(0, 0, 0, w, h, n, 3, 'c', 5)].map((p) => (p.c === 'c' ? { ...p, d: t * 0.7 } : p)) }]; }, { kind: 'fixa', color: IRON, tags: 'fachada moderna' }),
  win('fita', 'Janela em fita', 300, 45, 170, glass, (w, h, t) => [frame(w, h, t, true, 'c'), { parts: [box(0, 0, 3, w - 2 * F, 1, h - F - 3, GLASS), ...bars(0, 0, 3, w - 2 * F, h - F - 3, 4, 1, 'c', 3)] }], { kind: 'fixa', color: IRON, tags: 'alta horizontal' }),
  win('seteira', 'Janela vertical estreita', 35, 200, 30, glass, (w, h, t) => [frame(w, h, t, true, 'c'), { parts: [box(0, 0, 3, w - 2 * F, 1, h - F - 3, GLASS)] }], { kind: 'fixa', color: IRON, tags: 'seteira fachada escada' }),
  win('industrial', 'Janela industrial', 200, 180, 70, tilt, (w, h, t) => { const { iw, ih } = inner(w, h); return [frame(w, h, t, true, 'c'), { parts: [box(0, 0, 3, iw, 0.8, ih, GLASS), ...bars(0, 0, 3, iw, ih, 5, 4, 'c', 2.6)] }, { parts: sash(0, 1.5, 3 + ih * 0.5, iw * 0.2, ih * 0.25, null, 3), at: [0, 1.5, 3 + ih * 0.75], tip: 40 }]; }, { color: IRON, tags: 'fábrica loft ferro serralheria' }),
  win('grade', 'Janela com grade', 150, 110, 100, run(2), (w, h, t) => [...slide(2, (x, y, pw, ph) => sash(x, y, 0, pw, ph, 'vidro', 4), true)(w, h, t), { parts: bars(0, -t / 2 - 4, 0, w, h, Math.round(w / 12), 3, IRON, 1.8) }], { tags: 'segurança ferro' }),
  win('jardineira', 'Janela com floreira', 130, 120, 95, winTwo, (w, h, t) => { const { iw, ih } = inner(w, h); return [frame(w, h, t, true), ...[-1, 1].map((k) => swing(sash((k * iw) / 4, 0, 3, iw / 2 - 0.4, ih), (k * iw) / 2)), { parts: [box(0, -t / 2 - 13, -22, w, 20, 18, '#a9794f'), ...rep(9, (k) => [ball(-w / 2 + (w / 9) * (k + 0.5), -t / 2 - 13, -8, 17, 15, k % 2 ? '#4f7f4a' : '#639757'), ball(-w / 2 + (w / 9) * (k + 0.5), -t / 2 - 17, 1, 8, 8, ['#c33a32', '#e7b3cb', '#e8c04a'][k % 3])])] }]; }, { tags: 'flores jardineira' }),
  win('bay', 'Bay window', 240, 150, 60, (w, h) => [{ d: `M${-w / 2} ${-h}L${-w * 0.28} ${-h - 55}H${w * 0.28}L${w / 2} ${-h}`, wide: 4 }, { d: `M${-w / 2} ${h}H${w / 2}`, dash: true }], (w, h, t) => { const x0 = w / 2, x1 = w * 0.28, out = 55, y0 = -t / 2, len = Math.hypot(x0 - x1, out), a = (Math.atan2(out, x0 - x1) * 180) / Math.PI; return [{ parts: [...sash(0, y0 - out, 0, 2 * x1, h), ...bars(0, y0 - out, 5, 2 * x1 - 10, h - 10, 3, 1)] }, ...[-1, 1].map((k) => ({ parts: sash((k * (x0 + x1)) / 2, y0 - out / 2, 0, len, h), at: [(k * (x0 + x1)) / 2, y0 - out / 2, 0] as [number, number, number], fixed: k * a })).map(({ fixed, ...l }) => ({ ...l, parts: l.parts.map((p) => ({ ...p, x: l.at[0] + (p.x - l.at[0]) * Math.cos((fixed * Math.PI) / 180), y: l.at[1] + (p.x - l.at[0]) * Math.sin((fixed * Math.PI) / 180), r: fixed })), at: undefined })), { parts: rep(8, (k) => { const u = (k + 0.5) / 8, ww = 2 * (x0 + (x1 - x0) * u); return [box(0, y0 - out * u, -8, ww, out / 8 + 0.2, 8, WHITE), box(0, y0 - out * u, h, ww, out / 8 + 0.2, 8, WHITE)]; }) }]; }, { kind: 'fixa', tags: 'saliente sacada banco' }),
  win('bowSacada', 'Janela com mini sacada', 120, 215, 5, two, (w, h, t) => { const lw = w / 2 - F; return [frame(w, h, t), ...[-1, 1].map((k) => swing([...sash((k * lw) / 2, 0, 0, lw - 0.4, h - F), ...bars((k * lw) / 2, 0, 5, lw - 10, h - F - 10, 1, 4)], k * lw)), { parts: [box(0, -t / 2 - 12, -10, w + 20, 24, 10, '#cfc8ba'), box(0, -t / 2 - 22, 92, w + 20, 3, 4, IRON), ...[-1, 1].map((k) => box(k * (w / 2 + 9), -t / 2 - 11, 92, 3, 22, 4, IRON)), ...rep(Math.round(w / 11), (k) => box(-w / 2 - 8 + ((w + 16) / (Math.round(w / 11) - 1)) * k, -t / 2 - 22, 0, 1.6, 1.6, 92, IRON))] }]; }, { kind: 'portaDupla', tags: 'francesa balcão guarda-corpo juliet' }),
  win('tijoloVidro', 'Tijolo de vidro', 100, 160, 60, glass, (w, h, t) => { const nx = Math.max(1, Math.round(w / 20)), nz = Math.max(1, Math.round(h / 20)), a = w / nx, b = h / nz; return [{ parts: [...rep(nx * nz, (k) => [box(-w / 2 + a * ((k % nx) + 0.5), 0, b * Math.floor(k / nx) + 1, a - 2, t * 0.6, b - 2, '#a9cfdb'), box(-w / 2 + a * ((k % nx) + 0.5), 0, b * Math.floor(k / nx) + 4, a - 8, t * 0.72, b - 8, '#c4e0e8')]), ...bars(0, 0, 0, w, h, nx, nz, 'c', 2).map((p) => ({ ...p, d: t * 0.56 }))] }]; }, { kind: 'fixa', tags: 'bloco banheiro' }),
  win('vitral', 'Vitral colorido', 80, 140, 80, glass, (w, h, t) => { const { iw, ih } = inner(w, h), nx = 3, nz = 5; return [frame(w, h, t, true, 'c'), { parts: [...rep(nx * nz, (k) => box(-iw / 2 + (iw / nx) * ((k % nx) + 0.5), 0, 3 + (ih / nz) * Math.floor(k / nx), iw / nx - 1.4, 1, ih / nz - 1.4, ['#c33a32', '#e8c04a', '#3f6f9b', '#5f9a5a', '#d98bb0'][(k * 2 + Math.floor(k / nx)) % 5])), ...bars(0, 0, 3, iw, ih, nx, nz, IRON, 1.4)] }]; }, { kind: 'fixa', color: IRON, tags: 'igreja colorida vidro' }),
  shaped('oval', 'Janela oval', 60, 90, 120, oval, { tags: 'elipse' }),
  shaped('arcoJ', 'Janela em arco', 100, 150, 80, arch, { tags: 'redonda' }, (w, h) => [box(0, 0, F, 2.4, 3, h - 2 * F), box(0, 0, h - w / 2, w - 2 * F, 3, 2.4), box(0, 0, (h - w / 2) / 2, w - 2 * F, 3, 2.4)]),
  shaped('meiaLua', 'Janela meia-lua', 140, 70, 160, half, { tags: 'semicírculo bandeira' }, (_w, h) => [box(0, 0, F, 2.4, 3, h - 2 * F)]),
  shaped('ogival', 'Janela ogival', 80, 160, 80, gothic, { tags: 'gótica capela' }, (w, h) => [box(0, 0, F, 2.4, 3, h - 3 * F), box(0, 0, h * 0.42, w - 2 * F, 3, 2.4)]),
  shaped('triangular', 'Janela triangular', 140, 90, 170, poly([[-0.5, 0], [0, 1], [0.5, 0]]), { tags: 'sótão chalé frontão' }),
  shaped('trapezio', 'Janela trapezoidal', 160, 130, 100, poly([[-0.5, 0], [-0.5, 0.45], [0.5, 1], [0.5, 0]]), { tags: 'inclinada telhado chalé' }),
  shaped('losangoJ', 'Janela losango', 80, 80, 130, poly([[-0.5, 0.5], [0, 1], [0.5, 0.5], [0, 0]]), { tags: 'diamante' }),
  shaped('octogonal', 'Janela octogonal', 80, 80, 130, poly([[-0.5, 0.29], [-0.5, 0.71], [-0.21, 1], [0.21, 1], [0.5, 0.71], [0.5, 0.29], [0.21, 0], [-0.21, 0]]), { tags: 'oito lados' }),
  shaped('hexagonal', 'Janela hexagonal', 90, 78, 130, poly([[-0.5, 0.5], [-0.25, 1], [0.25, 1], [0.5, 0.5], [0.25, 0], [-0.25, 0]]), { tags: 'seis lados colmeia' }),
  shaped('escotilha', 'Janela escotilha', 60, 60, 135, oval, { color: '#c9a24a', tags: 'redonda navio' }, (w, h) => Array.from({ length: 8 }, (_, k) => ball(Math.cos((k * Math.PI) / 4) * (w / 2 - 2.5), 8, h / 2 + Math.sin((k * Math.PI) / 4) * (h / 2 - 2.5) - 1.5, 3, 3, IRON)).flatMap((p) => [p, { ...p, y: -p.y }])),
];

const PANELS: Style[] = Object.entries(COBOGOS).map(([id, m]) => ({
  id: `cobogo-${id}`, name: `Painel de cobogó ${m.name.toLowerCase()}`, group: 'Cobogó', kind: 'fixa', width: m.size * (m.size > 30 ? 3 : 4), height: m.size * (m.size > 30 ? 3 : 4), sill: 80, color: '#cf8a63', cobogo: id, tags: 'elemento vazado janela ventilação', plan: (w, h) => [{ d: `M${-w / 2} ${-h * 0.6}H${w / 2}M${-w / 2} ${h * 0.6}H${w / 2}`, wide: 1.4 }, { d: `M${-w / 2} 0H${w / 2}`, wide: h * 0.9, dash: true }], leaves: () => [],
}));

export const STYLES: Style[] = [...DOORS, ...WINDOWS, ...PANELS].map((s) => ({ ...s, leaves: (w, h, t) => s.leaves(w, h, t).map((l) => ({ ...l, parts: l.parts?.filter(solid) })) }));
const byId = new Map(STYLES.map((s) => [s.group === 'Janelas' ? `j:${s.id}` : s.id, s]));
/** Nome usado no arquivo do projeto. Janelas levam prefixo para não repetir o nome de uma porta. */
export const styleKey = (s: Style) => (s.group === 'Janelas' ? `j:${s.id}` : s.id);
export const styleOf = (o: Pick<Opening, 'style'>) => (o.style ? byId.get(o.style) : undefined);
const moves = (s: Style) => s.leaves(s.width, s.height, 15).some((l) => l.turn || l.tip || l.dx || l.dz);
export const canOpen = (o: Pick<Opening, 'style' | 'kind'>) => { const s = styleOf(o); return s ? moves(s) : OPENS.includes(o.kind); };
export const openingName = (o: Pick<Opening, 'style' | 'kind'>) => styleOf(o)?.name ?? OPENINGS[o.kind].name;
/** Quanto a folha aparece aberta quando a pessoa ainda não escolheu. */
export const openness = (o: Pick<Opening, 'style' | 'kind' | 'open'>) => { const s = styleOf(o); return o.open ?? (s ? (s.group === 'Portas' && s.kind !== 'garagem' && s.kind !== 'correr' && s.kind !== 'sanfonada' ? 0.8 : 0) : o.kind === 'garagem' || o.kind === 'correr' ? 0 : 0.8); };
