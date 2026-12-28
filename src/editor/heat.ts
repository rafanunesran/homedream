/** Cores da simulação estrutural, no mapa e no 3D. */
const mix = (stops: [number, number[]][], v: number) => {
  const k = stops.findIndex(([s]) => v <= s);
  if (k === 0) return stops[0][1];
  if (k < 0) return stops.at(-1)![1];
  const [a, p] = stops[k - 1], [b, q] = stops[k], t = (v - a) / (b - a);
  return p.map((c, i) => Math.round(c + (q[i] - c) * t));
};
const css = (c: number[]) => `rgb(${c.join(',')})`;
/** Descida da laje em cm: claro parado, vermelho de 3 cm para cima. */
const SINK: [number, number[]][] = [[0, [226, 233, 216]], [0.6, [244, 222, 150]], [1.5, [226, 142, 62]], [3, [168, 50, 42]]];
export const SINK_MAX = 3;
export const sinkRgb = (v: number) => mix(SINK, v);
export const sinkColor = (v: number) => css(sinkRgb(v));
/** Esforço de paredes e pilares: 1 é o limite usual. */
export const useColor = (u: number) => css(mix([[0, [44, 104, 76]], [0.6, [44, 104, 76]], [0.9, [214, 150, 50]], [1.3, [168, 50, 42]]], u));
