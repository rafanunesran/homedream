import { around, ball, box, cup, cyl, into, rep, tilted, tubeX, tubeY, DARK, GLASS, LEAF, LEAF2, STONE, WATER, WHITE, WOOD, type Build, type CatalogItem, type Part } from './parts';

const i = into('Decoração');
const SLATE = '#5b6063', PEBBLE = ['#8c8f91', '#cfc3ae', '#5b6063', '#b3aa9b'], BAMBOO = '#c9a45c', FOAM = '#e4f3f6';
/** Seixos espalhados em volta de um ponto, sem ordem aparente. */
const pebbles = (n: number, rx: number, ry: number, z: number): Part[] => rep(n, (k) => {
  const a = k * 2.4, r = 0.72 + ((k * 7) % 5) * 0.07;
  return ball(Math.cos(a) * rx * r, Math.sin(a) * ry * r, z, 3.6 + ((k * 5) % 4) * 0.7, 2.6, PEBBLE[k % 4], 3.2 + ((k * 3) % 3) * 0.7);
});


/* ---------- Bicicletas e instrumentos: aqui o lugar de cada um; a forma do 3D está em editor/forms/wished.ts ---------- */
/** Bicicleta de lado (frente para a direita), de frente para a parede ou pendurada em pé, e os instrumentos. */
export type Pose = 'lado' | 'frente' | 'pe' | 'violao' | 'cavaquinho' | 'guitarra' | 'baixo' | 'violino' | 'arco' | 'trompete' | 'flauta' | 'pandeiro';
/** Centro da base (x, y) e altura z, na medida padrão do item. */
export interface Spot { pose: Pose; x: number; y: number; z: number; c: string }
export const WISHED: Record<string, Spot[]> = {};
/** Tamanho aproximado de cada instrumento: largura, altura e espessura, com a base em z. */
const SIZE: Partial<Record<Pose, [number, number, number]>> = { violao: [37, 97, 10], cavaquinho: [23, 62, 7], guitarra: [31, 92, 6], baixo: [34, 115, 6], violino: [21, 59, 6], arco: [2, 74, 2], trompete: [54, 15, 11], flauta: [67, 2, 4], pandeiro: [27, 27, 5] };
/** Bicicleta de peças simples para a planta: u ao longo dela, v a altura, e a travessa. */
const simple = ({ pose, x, y, z, c }: Spot): Part[] => {
  const s = SIZE[pose]; if (s) return [box(x, y + s[2] / 2, z, s[0], s[2], s[1], c)];
  const bar = (u: number, v: number, lu: number, lv: number, a: number, k: string) => (pose === 'lado' ? box(x + u, y, z + v, lu, a, lv, k) : pose === 'frente' ? box(x, y - u, z + v, a, lu, lv, k) : box(x, y - 50 + v + lv / 2, z + 85 + u - lu / 2, a, lv, lu, k));
  const wheel = (u: number, dia: number, t: number, k: string) => (pose === 'lado' ? tubeY(x + u, y, z + 33 - dia / 2, t, dia, k) : pose === 'frente' ? tubeX(x, y - u, z + 33 - dia / 2, t, dia, k) : tubeX(x, y - 17, z + 85 + u - dia / 2, t, dia, k));
  return [...[-51, 51].flatMap((u) => [wheel(u, 66, 4, '#1d1f21'), wheel(u, 56, 4.6, '#dfe3e6')]), bar(8, 70, 50, 4, 4, c), bar(-12, 30, 4, 45, 4, c), bar(36, 40, 4, 40, 4, c), bar(-30, 31, 40, 4, 4, c), bar(-20, 85, 26, 6, 14, DARK), bar(32, 94, 6, 4, 60, DARK)];
};
/** Item com bicicletas ou instrumentos nos lugares dados, que acompanham a medida dele. */
const with3d = (type: string, W: number, D: number, H: number, spots: Spot[], rest: Build): Build => {
  WISHED[type] = spots; const l = spots.flatMap(simple).map((p): Part => ({ ...p, as: 'nada' }));
  return (w, d, h) => { const a = w / W, b = d / D, c = h / H; return [...rest(w, d, h), ...l.map((p) => ({ ...p, x: p.x * a, w: p.w * a, y: p.y * b, d: p.d * b, z: p.z * c, h: p.h * c }))]; };
};
const RED = '#b5352c', BLUE = '#2f6ea8', YELLOW = '#e0b13c', GREEN = '#4c7d5b', PAD = '#26292c';
/** Suporte de parede de instrumento: base de madeira e dois braços emborrachados. `z` é onde a mão do instrumento apoia. */
const hook = (x: number, z: number, d: number, reach = 11, gap = 2.9, c = WOOD): Part[] => [box(x, -d / 2 + 1, z - 5, 8, 2, 12, c), box(x, -d / 2 + 3, z - 1, gap * 2 + 2, 3, 2, DARK), ...[-1, 1].flatMap((k) => [tubeY(x + k * gap, -d / 2 + 2 + reach / 2, z - 1, reach, 1.8, PAD), ball(x + k * gap, -d / 2 + 2 + reach, z - 1.4, 2.6, 2.6, PAD)])];
const lie = (w: number, d: number, z: number, x = 0, y = 0) => box(x, y, z, w, d, 15, WHITE);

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

  // Pedido: sofá cama de solteiro. Os dois primeiros abrem no 3D (model/moves.ts).
  i('sofaCamaAuxiliar', 'Sofá-cama de solteiro com cama embaixo', 208, 98, 86, '#8f9f8c', (w, d, h) => [
    ...[-1, 1].flatMap((k) => [box(k * (w / 2 - 6), 0, 4, 12, d, h * 0.66), box(k * (w / 2 - 8), d / 2 - 6, 0, 5, 5, 4, WOOD), box(k * (w / 2 - 8), -d / 2 + 6, 0, 5, 5, 4, WOOD)]),
    box(0, -d / 2 + 6, 4, w - 24, 12, h - 4), box(0, 5, 32, w - 24, d - 14, 7), box(0, 6, 39, w - 25, d - 13, 15),
    box(0, -5, 5, w - 26, d - 18, 27, DARK), box(0, d / 2 - 2, 5, w - 26, 4, 25), box(0, d / 2 + 0.4, 22, 34, 1.4, 2.6, DARK),
    ...rep(3, (k) => tilted(box((k - 1) * (w - 26) * 0.33, -d / 2 + 20, 54, (w - 30) / 3 - 2, 13, 34), -14)), tilted(box(-w * 0.3, -d / 2 + 34, 54, 40, 11, 30, '#d9a441'), -18), tilted(box(w * 0.32, -d / 2 + 34, 54, 38, 11, 28, '#e9e2d2'), -18),
  ], { group: 'Sala', wall: true, also: 'Decoração', tags: 'bicama auxiliar visita hóspede quarto puxar gaveta' }),
  i('sofaCamaEstica', 'Sofá-cama de solteiro que estica', 116, 100, 90, '#5f7f95', (w, d, h) => [
    ...[-1, 1].flatMap((k) => [box(k * (w / 2 - 8), 0, 8, 16, d, h * 0.56), ...[-1, 1].map((j) => cyl(k * (w / 2 - 9), j * (d / 2 - 9), 0, 4, 8, WOOD))]),
    box(0, -d / 2 + 9, 8, w - 32, 18, h - 10), box(0, -4, 8, w - 33, d - 28, 16),
    box(0, d / 2 - 3, 8, w - 33, 6, 18), box(0, 9, 26, w - 33, d - 20, 19),
    tilted(box(0, -d / 2 + 24, 45, w - 36, 15, 42), -12), tilted(box(0, -d / 2 + 38, 45, 44, 11, 28, '#e9e2d2'), -18),
  ], { group: 'Sala', wall: true, also: 'Decoração', tags: 'poltrona cama retrátil visita hóspede quarto abrir' }),
  i('sofaCamaFutonAberto', 'Sofá-cama de solteiro aberto com futon', 204, 98, 70, '#c9775a', (w, d, h) => [
    ...[-1, 1].flatMap((k) => [...[-1, 1].map((j) => box(k * (w / 2 - 3.5), j * (d / 2 - 4), 0, 6, 6, j < 0 ? h : h * 0.62, WOOD)), box(k * (w / 2 - 3.5), 0, h * 0.56, 6, d - 12, 4, WOOD), ...rep(4, (j) => box(k * (w / 2 - 3.5), (j - 1.5) * d * 0.17, 22, 2.4, 5, h * 0.56 - 22, WOOD))]),
    box(0, d / 2 - 4, 14, w - 12, 3, 11, WOOD), box(0, -d / 2 + 4, 14, w - 12, 3, 11, WOOD), ...rep(3, (k) => box(0, -d / 2 + 4, h * (0.6 + k * 0.14), w - 12, 2.4, 6, WOOD)), ...rep(9, (k) => box(-w / 2 + 16 + k * ((w - 32) / 8), 0, 20, 9, d - 10, 3, WOOD)),
    { ...lie(w - 16, d - 13, 23), c: 'c' }, box(w * 0.01, 0, 36, w - 24, d - 12, 5, '#f3efe6'), box(-w / 2 + 36, 0, 40, 40, 62, 12, '#ffffff'),
    box(w * 0.2, 0, 38.5, w * 0.42, d - 11, 5), box(w * 0.005, 0, 39, 14, d - 11, 5.6, '#f3efe6'), tubeY(w / 2 - 22, 0, 42.5, d - 26, 17),
  ], { group: 'Sala', wall: true, also: 'Decoração', tags: 'futon japonês madeira visita hóspede quarto' }),

  // Pedido: instrumentos em suportes de parede
  i('instrumentosBanda', 'Instrumentos na parede: violão, guitarra e baixo', 136, 17, 118, RED, with3d('instrumentosBanda', 136, 17, 118, [{ pose: 'violao', x: -46, y: -6, z: 20, c: '#d9a35c' }, { pose: 'guitarra', x: 0, y: -4, z: 24, c: 'c' }, { pose: 'baixo', x: 46, y: -4, z: 1.5, c: 'c' }],
    (w, d, h) => [...hook(-w * 0.338, h * 0.856, d, 12, 3.2), ...hook(0, h * 0.848, d, 10), ...hook(w * 0.338, h * 0.836, d, 10)]), { wall: true, elev: 80, tags: 'música guitarra violão baixo gancho suporte estúdio rock' }),
  i('instrumentosSamba', 'Instrumentos na parede: violão, cavaquinho e pandeiro', 116, 17, 100, '#d9a35c', with3d('instrumentosSamba', 116, 17, 100, [{ pose: 'violao', x: -36, y: -6, z: 1, c: 'c' }, { pose: 'cavaquinho', x: 4, y: -5, z: 32, c: 'c' }, { pose: 'pandeiro', x: 42, y: -7, z: 58, c: 'c' }],
    (w, d, h) => [...hook(-w * 0.31, h * 0.816, d, 12, 3.2), ...hook(w * 0.0345, h * 0.824, d, 10, 2.3), box(w * 0.362, -d / 2 + 0.75, h * 0.8, 8, 1.5, 9, WOOD), box(w * 0.362, -d / 2 + 4, h * 0.822, 7, 6, 1.4, PAD)]), { wall: true, elev: 90, tags: 'música samba choro pagode gancho suporte cavaco' }),
  i('instrumentosClassicos', 'Instrumentos na parede: violino, trompete e flauta', 112, 14, 84, '#8a5f3c', with3d('instrumentosClassicos', 112, 14, 84, [{ pose: 'violino', x: -38, y: -4, z: 13, c: WHITE }, { pose: 'arco', x: -17, y: -4, z: 5, c: WHITE }, { pose: 'trompete', x: 23, y: -4.5, z: 49, c: WHITE }, { pose: 'flauta', x: 20, y: -4.5, z: 24, c: WHITE }],
    (w, d, h) => [...rep(6, (k) => box(0, -d / 2 + 1, (h / 6) * k + 0.4, w, 2, h / 6 - 0.8)), ...hook(-w * 0.34, h * 0.735, d, 7, 1.9, DARK), box(-w * 0.152, -d / 2 + 4, h * 0.915, 3, 4, 1.2, DARK), ...[-1, 1].flatMap((k) => [box(w * 0.205 + k * 9, -d / 2 + 5, h * 0.584, 1.8, 6, 1.4, DARK), box(w * 0.18 + k * 20, -d / 2 + 4.6, h * 0.268, 1.8, 6, 1.4, DARK), box(w * 0.18 + k * 20, -d / 2 + 7.4, h * 0.268, 1.8, 1, 3, DARK)])]), { wall: true, elev: 100, tags: 'música orquestra violino arco gancho suporte painel' }),

  // Pedido: bicicletário e bicicleta em suporte de parede. São dois objetos, com 3 variações de cada.
  i('bicicletarioU', 'Bicicletário em U com bicicletas', 212, 172, 100, DARK, with3d('bicicletarioU', 212, 172, 100, [{ pose: 'frente', x: -62, y: 0, z: 0, c: RED }, { pose: 'frente', x: 10, y: 0, z: 0, c: BLUE }],
    (w, d, h) => rep(3, (k) => { const x = (k - 1) * w * 0.34 - w * 0.018; return [...[-1, 1].flatMap((s) => [cyl(x, s * d * 0.2, 0, 5, h * 0.8), ball(x, s * d * 0.2, h * 0.8 - 2.6, 5.1, 5.1), cyl(x, s * d * 0.2, 0, 13, 1.2)]), tubeY(x, 0, h * 0.8 - 2.5, d * 0.4, 5), tubeY(x, 0, h * 0.4, d * 0.4, 3.4)]; })), { group: 'Externo', also: 'Decoração', tags: 'bike paraciclo estacionamento garagem condomínio' }),
  i('bicicletarioEncaixe', 'Bicicletário de encaixar a roda', 256, 172, 100, '#c3c9cd', with3d('bicicletarioEncaixe', 256, 172, 100, [{ pose: 'frente', x: -96, y: 0, z: 0, c: GREEN }, { pose: 'frente', x: -32, y: 0, z: 0, c: YELLOW }, { pose: 'frente', x: 96, y: 0, z: 0, c: RED }],
    (w, d, h) => [...[-0.46, -0.13].map((y) => tubeX(0, y * d, 2, w - 4, 5)), ...[-1, 1].map((k) => tubeY(k * (w / 2 - 4), d * -0.295, 2, d * 0.33, 5)), ...rep(4, (k) => [-1, 1].flatMap((s) => { const x = (k - 1.5) * w * 0.25 + s * 4.6; return [cyl(x, d * -0.42, 4, 2.6, h * 0.52), cyl(x, d * -0.17, 4, 2.6, h * 0.52), tubeY(x, d * -0.295, 4 + h * 0.52 - 1.3, d * 0.25, 2.6), ...[-0.42, -0.17].map((y) => ball(x, d * y, 4 + h * 0.52 - 1.35, 2.7, 2.7))]; }))]), { group: 'Externo', also: 'Decoração', tags: 'bike paraciclo rack estacionamento garagem condomínio' }),
  i('bicicletarioCoberto', 'Bicicletário coberto de madeira', 264, 204, 226, WOOD, with3d('bicicletarioCoberto', 264, 204, 226, [{ pose: 'frente', x: -78, y: 6, z: 0, c: YELLOW }, { pose: 'frente', x: 0, y: 6, z: 0, c: BLUE }, { pose: 'frente', x: 78, y: 6, z: 0, c: RED }],
    (w, d, h) => [...[-1, 1].flatMap((k) => [box(k * (w / 2 - 14), -d / 2 + 10, 0, 10, 10, h * 0.86), box(k * (w / 2 - 14), d / 2 - 22, 0, 10, 10, h * 0.93), tilted(box(k * (w / 2 - 14), -4, h * 0.885, 8, d - 6, 9), -5)]),
      box(0, -d / 2 + 10, h * 0.8, w - 38, 7, 11), box(0, d / 2 - 22, h * 0.87, w - 38, 7, 11), ...rep(8, (k) => box(0, -d / 2 + 10, h * (0.08 + k * 0.085), w - 38, 3, h * 0.055)),
      ...rep(6, (k) => tilted(box((k - 2.5) * w * 0.165, 0, h * 0.945, w * 0.158, d, 1.4, GLASS), -5)), ...rep(7, (k) => tilted(box((k - 3) * w * 0.163, 0, h * 0.945, 2.4, d, 3), -5)),
      ...rep(3, (k) => { const x = (k - 1) * w * 0.2955 - 10; return [...[-1, 1].flatMap((s) => [cyl(x, s * 32, 0, 5, 74, DARK), ball(x, s * 32, 71.4, 5.1, 5.1, DARK)]), tubeY(x, 0, 71.5, 64, 5, DARK)]; })]), { group: 'Externo', also: 'Decoração', tags: 'bike paraciclo cobertura estacionamento condomínio abrigo' }),
  i('bikeParedePrateleira', 'Bicicleta na parede com prateleira', 170, 62, 138, RED, with3d('bikeParedePrateleira', 170, 62, 138, [{ pose: 'lado', x: 0, y: 1, z: 0, c: 'c' }],
    (w, d, h) => [box(4, -d / 2 + 1.5, h * 0.42, 62, 3, 20, WOOD), ...[-1, 1].flatMap((k) => [box(4 + k * 19, -d / 2 + 18, h * (0.487 + k * 0.012), 5, 34, 4, WOOD), box(4 + k * 19, -d / 2 + 36, h * (0.487 + k * 0.012), 5, 3, 8, WOOD)]),
      box(0, -d / 2 + 13, h * 0.81, w * 0.66, 26, 3.4, WOOD), ...[-1, 1].map((k) => box(k * w * 0.26, -d / 2 + 9, h * 0.72, 2.4, 18, h * 0.09, DARK)),
      ball(-w * 0.17, -d / 2 + 14, h * 0.835 - 8, 21, 24, '#eef0ef', 27), ...[-1, 0, 1].map((k) => box(-w * 0.17 + k * 5, -d / 2 + 14, h * 0.835 + 14, 2, 15, 1.6, DARK)), cyl(w * 0.1, -d / 2 + 14, h * 0.835, 7.4, 19, BLUE), cyl(w * 0.1, -d / 2 + 14, h * 0.835 + 19, 4, 3, DARK), cup(w * 0.24, -d / 2 + 13, h * 0.835, 13, 11, WHITE), ball(w * 0.24, -d / 2 + 13, h * 0.835 + 7, 19, 14, LEAF)]), { group: 'Serviço', wall: true, elev: 78, also: 'Decoração', tags: 'bike suporte gancho garagem sala capacete' }),
  i('bikeParedeEmPe', 'Bicicleta na parede pendurada em pé', 62, 106, 178, BLUE, with3d('bikeParedeEmPe', 62, 106, 178, [{ pose: 'pe', x: 0, y: 1, z: 2, c: 'c' }],
    (w, d, h) => [box(0, -d / 2 + 1, h * 0.06, w * 0.2, 2, h * 0.94, WOOD), tubeY(0, -d / 2 + 18, h * 0.915, 34, 2.4, PAD), ball(0, -d / 2 + 36, h * 0.912, 4, 6, PAD), box(0, -d / 2 + 3, h * 0.89, 8, 3, 12, DARK), ...[-1, 1].map((k) => box(k * 4, -d / 2 + 6, h * 0.13, 1.6, 9, 24, DARK))]), { group: 'Serviço', wall: true, elev: 15, also: 'Decoração', tags: 'bike suporte vertical gancho garagem apartamento' }),
  i('bikeParedeDupla', 'Bicicletas na parede em suporte duplo', 170, 62, 206, YELLOW, with3d('bikeParedeDupla', 170, 62, 206, [{ pose: 'lado', x: 0, y: 1, z: 0, c: 'c' }, { pose: 'lado', x: 0, y: 1, z: 104, c: GREEN }],
    (w, d, h) => [...[-1, 1].map((k) => box(4 + k * 17, -d / 2 + 2, 0, 6, 4, h, DARK)), ...[0, 104 / 206].flatMap((z) => [-1, 1].flatMap((k) => [box(4 + k * 17, -d / 2 + 19, h * (z + 0.328 + k * 0.008), 4, 32, 4, DARK), box(4 + k * 17, -d / 2 + 34, h * (z + 0.328 + k * 0.008), 5, 5, 7, PAD)]))]), { group: 'Serviço', wall: true, elev: 8, also: 'Decoração', tags: 'bike suporte garagem casal duas' }),
];
