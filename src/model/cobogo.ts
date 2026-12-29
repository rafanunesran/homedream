/** Modelos de cobogó: cada peça é um quadrado de lado 1 com furos. */
import type { Cobogo } from './types';

export type XY = [number, number];
export interface CobogoModel { name: string; size: number; holes: XY[][] }

const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 10): XY[] => Array.from({ length: n + 1 }, (_, k) => { const a = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const rect = (x: number, y: number, w: number, h: number): XY[] => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
const spin = (p: XY[], deg: number): XY[] => { const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180); return p.map(([x, y]) => [x * c - y * s, x * s + y * c]); };
const four = (p: XY[]) => [0, 90, 180, 270].map((a) => spin(p, a));
/** Folha: dois arcos que se encontram nas pontas. */
const lens = (len: number, wide: number): XY[] => { const r = (len * len) / (4 * wide) + wide / 4, a = (Math.asin(len / 2 / r) * 180) / Math.PI; return [...arc(0, r - wide / 2, r, 270 - a, 270 + a), ...arc(0, wide / 2 - r, r, 90 - a, 90 + a).slice(1, -1)]; };

export const COBOGOS: Record<string, CobogoModel> = {
  quadrado: { name: 'Quadrado', size: 25, holes: [rect(0, 0, 0.78, 0.78)] },
  quatro: { name: 'Quatro furos', size: 25, holes: four(rect(0.23, 0.23, 0.36, 0.36)) },
  redondo: { name: 'Redondo', size: 25, holes: [arc(0, 0, 0.41, 0, 345, 23)] },
  folha: { name: 'Folha', size: 25, holes: [spin(lens(1.08, 0.38), 45), [[-0.42, 0.42], [-0.42, -0.06], [0.06, 0.42]], [[0.42, -0.42], [0.42, 0.06], [-0.06, -0.42]]] },
  flor: { name: 'Flor', size: 25, holes: four(spin(lens(0.54, 0.24), 45).map(([x, y]) => [x + 0.215, y + 0.215])) },
  sol: { name: 'Sol', size: 39, holes: [arc(0, 0, 0.12, 0, 330, 11), ...Array.from({ length: 8 }, (_, k) => spin([[0.17, -0.045], [0.42, -0.13], [0.42, 0.13], [0.17, 0.045]], k * 45).map(([x, y]): XY => [Math.max(-0.44, Math.min(0.44, x)), Math.max(-0.44, Math.min(0.44, y))]))] },
  veneziana: { name: 'Veneziana', size: 25, holes: [-1, 0, 1].map((k) => rect(0, k * 0.28, 0.82, 0.19)) },
  reto: { name: 'Ripas verticais', size: 25, holes: [-1, 0, 1].map((k) => rect(k * 0.28, 0, 0.19, 0.82)) },
  xis: { name: 'Xis', size: 25, holes: four([[0.14, 0], [0.43, -0.29], [0.43, 0.29]]) },
  losango: { name: 'Losango', size: 25, holes: [[[0.36, 0], [0, 0.36], [-0.36, 0], [0, -0.36]], ...four([[0.44, 0.44], [0.13, 0.44], [0.44, 0.13]])] },
  escama: { name: 'Escama', size: 25, holes: [[[-0.44, -0.44], [0.44, -0.44], ...arc(0, -0.44, 0.44, 0, 180, 12).slice(1, -1)], [[-0.44, 0.44], ...arc(0, -0.44, 0.52, 147, 100, 6), [-0.09, 0.44]], [[0.09, 0.44], ...arc(0, -0.44, 0.52, 80, 33, 6), [0.44, 0.44]]] },
  colmeia: { name: 'Colmeia', size: 20, holes: [Array.from({ length: 6 }, (_, k): XY => [Math.cos((k * Math.PI) / 3) * 0.44, Math.sin((k * Math.PI) / 3) * 0.44])] },
  cruz: { name: 'Cruz', size: 25, holes: [[[-0.14, -0.42], [0.14, -0.42], [0.14, -0.14], [0.42, -0.14], [0.42, 0.14], [0.14, 0.14], [0.14, 0.42], [-0.14, 0.42], [-0.14, 0.14], [-0.42, 0.14], [-0.42, -0.14], [-0.14, -0.14]]] },
  estrela: { name: 'Estrela', size: 30, holes: [Array.from({ length: 16 }, (_, k): XY => { const a = (k * Math.PI) / 8, r = k % 2 ? 0.27 : 0.43; return [Math.cos(a) * r, Math.sin(a) * r]; })] },
  trevo: { name: 'Trevo', size: 25, holes: [[0, 90, 180, 270].flatMap((a) => spin(arc(0.2, 0, 0.23, -100, 100), a))] },
  octogono: { name: 'Octógono', size: 25, holes: [Array.from({ length: 8 }, (_, k): XY => [Math.cos(((k + 0.5) * Math.PI) / 4) * 0.45, Math.sin(((k + 0.5) * Math.PI) / 4) * 0.45])] },
  noveFuros: { name: 'Nove furos redondos', size: 30, holes: [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => arc(i * 0.29, j * 0.29, 0.115, 0, 330, 11))) },
  catavento: { name: 'Cata-vento', size: 25, holes: four([[0.05, 0.05], [0.42, 0.05], [0.05, 0.42]]) },
  diagonal: { name: 'Diagonal', size: 25, holes: [[[-0.42, -0.34], [-0.42, 0.42], [0.34, 0.42]], [[0.42, 0.34], [0.42, -0.42], [-0.34, -0.42]]] },
  ampulheta: { name: 'Ampulheta', size: 25, holes: [[[-0.4, 0.43], [0.4, 0.43], [0, 0.05]], [[-0.4, -0.43], [0, -0.05], [0.4, -0.43]]] },
  gota: { name: 'Gota', size: 25, holes: [[...arc(0, -0.13, 0.29, 155, 385, 16), [0, 0.43]]] },
  meiaLua: { name: 'Meia-lua', size: 25, holes: [[...arc(0, 0.04, 0.39, 0, 180, 14)], [...arc(0, -0.04, 0.39, 180, 360, 14)]] },
  onda: { name: 'Onda', size: 30, holes: [-1, 0, 1].map((k) => { const top = Array.from({ length: 13 }, (_, i): XY => [-0.42 + i * 0.07, k * 0.27 + Math.sin((i / 12) * Math.PI * 2) * 0.07]); return [...top.map(([x, y]): XY => [x, y - 0.075]), ...top.map(([x, y]): XY => [x, y + 0.075]).reverse()]; }) },
  leque: { name: 'Leque', size: 25, holes: [0, 1, 2].map((k) => [...arc(-0.42, -0.42, 0.82, k * 30 + 3, k * 30 + 27, 5), ...arc(-0.42, -0.42, 0.2, k * 30 + 25, k * 30 + 5, 2)]) },
  trancado: { name: 'Trançado', size: 30, holes: four(rect(0, 0, 0.34, 0.1)).slice(0, 1).flatMap((r) => four(r.map(([x, y]): XY => [x + 0.23, y + 0.32])).concat(four(r.map(([x, y]): XY => [x + 0.23, y + 0.14])))) },
  tijolo: { name: 'Tijolo vazado', size: 20, holes: [rect(0, 0.225, 0.84, 0.33), rect(0, -0.225, 0.84, 0.33)] },
  moldura: { name: 'Moldura', size: 30, holes: [rect(0, 0, 0.34, 0.34), ...four([[0.06, 0.26], [0.26, 0.26], [0.26, 0.06], [0.42, 0.06], [0.42, 0.42], [0.06, 0.42]])] },
};
export const COBOGO_COLORS = ['#cf8a63', '#f3f1ec', '#b9b6af', '#e3b94f', '#5f9a8b', '#3f6f9b', '#7a9a4f', '#33383d'];

export interface Grid { nx: number; nz: number; w: number; h: number }
/** Quantas peças cabem num pano, ajustando um pouco a medida para fechar sem recorte. */
export function cobogoGrid(width: number, height: number, c: Cobogo): Grid {
  const s = c.size ?? COBOGOS[c.model]?.size ?? 25, nx = Math.max(1, Math.round(width / s)), nz = Math.max(1, Math.round(height / s));
  return { nx, nz, w: width / nx, h: height / nz };
}
/** Peça de frente, em caminho de SVG com lado 1 e centro na origem. */
export const cobogoPath = (model: string) => `M-.5-.5H.5V.5H-.5Z${(COBOGOS[model] ?? COBOGOS.quadrado).holes.map((l) => `M${l.map(([x, y]) => `${x.toFixed(3)} ${(-y).toFixed(3)}`).join('L')}Z`).join('')}`;
