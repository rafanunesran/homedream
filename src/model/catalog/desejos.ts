import { around, ball, box, cup, cyl, into, rep, tubeX, LEAF, LEAF2, STONE, WATER, WOOD, type CatalogItem, type Part } from './parts';

const i = into('Decoração');
const SLATE = '#5b6063', PEBBLE = ['#8c8f91', '#cfc3ae', '#5b6063', '#b3aa9b'], BAMBOO = '#c9a45c', FOAM = '#e4f3f6';
/** Seixos espalhados em volta de um ponto, sem ordem aparente. */
const pebbles = (n: number, rx: number, ry: number, z: number): Part[] => rep(n, (k) => {
  const a = k * 2.4, r = 0.72 + ((k * 7) % 5) * 0.07;
  return ball(Math.cos(a) * rx * r, Math.sin(a) * ry * r, z, 3.6 + ((k * 5) % 4) * 0.7, 2.6, PEBBLE[k % 4], 3.2 + ((k * 3) % 3) * 0.7);
});

/**
 * Itens que nasceram da caixa de desejos, sempre em 3 variações.
 * Cada um usa o grupo do ambiente dele e `also: 'Decoração'`, para aparecer também na aba do pedido.
 */
export const DESEJOS: CatalogItem[] = [
  // Pedido: fonte de mesa com pedras
  i('fonteMesaPedras', 'Fonte de mesa com pedras empilhadas', 32, 32, 34, '#33383d', (w, _d, h) => [
    cup(0, 0, 0, w, h * 0.24), cyl(0, 0, h * 0.24, w * 0.9, h * 0.015, WATER), ...pebbles(13, w * 0.36, w * 0.36, h * 0.235),
    ball(0, 0, h * 0.2, w * 0.56, h * 0.2, '#8c8f91', w * 0.48), ball(1, 0, h * 0.37, w * 0.45, h * 0.17, '#cfc3ae', w * 0.4), ball(-0.8, 0.4, h * 0.51, w * 0.36, h * 0.15, SLATE, w * 0.32), ball(0.6, 0, h * 0.63, w * 0.27, h * 0.13, '#b3aa9b', w * 0.25), ball(0, 0, h * 0.74, w * 0.19, h * 0.1, '#8c8f91'),
    cyl(0, 0, h * 0.82, 1.6, h * 0.12, FOAM), ball(0, 0, h * 0.9, 3.4, h * 0.05, FOAM), ...around(3, w * 0.17, (x, y) => cyl(x, y, h * 0.25, 1, h * 0.36, WATER)),
  ], { round: true, elev: 76, tags: 'água zen pedras seixos relaxar cascata' }),
  i('fonteMesaBambu', 'Fonte de mesa com pedras e bica de bambu', 42, 28, 32, STONE, (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.06), ...[-1, 1].flatMap((k) => [box(0, k * (d / 2 - 1), h * 0.06, w, 2, h * 0.16), box(k * (w / 2 - 1), 0, h * 0.06, 2, d - 4, h * 0.16)]),
    box(0, 0, h * 0.06, w - 4, d - 4, h * 0.1, WATER), ...pebbles(14, w * 0.38, d * 0.34, h * 0.14),
    cyl(-w * 0.32, -d * 0.12, h * 0.06, 4.2, h * 0.9, BAMBOO), ...rep(3, (k) => cyl(-w * 0.32, -d * 0.12, h * (0.3 + k * 0.24), 4.7, 0.8, '#9c7a3c')), cyl(-w * 0.21, -d * 0.24, h * 0.06, 3.2, h * 0.66, BAMBOO),
    tubeX(-w * 0.12, -d * 0.12, h * 0.62, w * 0.42, 3, BAMBOO), cyl(w * 0.085, -d * 0.12, h * 0.36, 1.1, h * 0.28, WATER),
    cup(w * 0.085, -d * 0.12, h * 0.15, w * 0.26, h * 0.2, '#8c8f91'), cyl(w * 0.085, -d * 0.12, h * 0.35, w * 0.22, 0.5, WATER),
    ball(w * 0.33, d * 0.14, h * 0.12, 8, h * 0.2, SLATE, 7), ball(w * 0.35, -d * 0.2, h * 0.14, 7, h * 0.24, LEAF, 6), ball(w * 0.28, -d * 0.28, h * 0.14, 5, h * 0.17, LEAF2),
  ], { elev: 76, tags: 'água zen japonesa seixos relaxar jardim' }),
  i('fonteMesaArdosia', 'Fonte de mesa com pedras em cascata', 34, 26, 40, SLATE, (w, d, h) => [
    box(0, 0, 0, w, d, h * 0.13, WOOD), box(0, 0, h * 0.13, w * 0.92, d * 0.9, h * 0.015, WATER),
    ...rep(4, (k) => [box((k % 2 ? 1 : -1) * w * 0.03, -d * (0.1 + k * 0.045), h * (0.13 + k * 0.2), w * (0.78 - k * 0.1), d * (0.66 - k * 0.09), h * 0.12, k % 2 ? '#6f7679' : 'c'), box(0, -d * (0.14 + k * 0.045), h * (0.25 + k * 0.2), w * (0.6 - k * 0.09), d * (0.42 - k * 0.06), h * 0.08, '#474b4e')]),
    // A água desce de um degrau para o outro.
    ...rep(4, (k) => [box(0, d * (0.235 - k * 0.09), h * (0.13 + k * 0.2), w * 0.2, 0.8, h * 0.125, WATER), box(0, d * (0.14 - k * 0.09), h * (0.25 + k * 0.2), w * 0.2, d * 0.2, 0.5, WATER)]),
    ball(0, d * 0.27, h * 0.13, w * 0.24, h * 0.04, FOAM, d * 0.12), ...rep(8, (k) => ball((k % 2 ? 1 : -1) * w * (0.2 + (k >> 1) * 0.075), d * (0.36 - (k >> 1) * 0.02), h * 0.13, 4, 3, PEBBLE[k % 4], 3.4)),
    ball(w * 0.3, -d * 0.2, h * 0.24, 6, h * 0.14, LEAF), ball(-w * 0.3, -d * 0.1, h * 0.44, 5, h * 0.09, LEAF2),
  ], { elev: 76, tags: 'água zen ardósia degraus seixos relaxar' }),
];
