import type { FloorMaterial, Item, OpeningKind } from './types';

/** Peça de um móvel. x/y é o centro (fundo do móvel em -y), z é a base. Cor 'c' = cor escolhida pelo usuário. */
export interface Part {
  s: 'caixa' | 'cilindro' | 'esfera';
  x: number; y: number; z: number;
  w: number; d: number; h: number;
  c: string;
}

type Build = (w: number, d: number, h: number) => Part[];

export interface CatalogItem {
  type: string;
  name: string;
  group: Group;
  w: number; d: number; h: number;
  elev?: number;
  color: string;
  /** Encosta na parede ao arrastar. */
  wall?: boolean;
  /** Fica por baixo dos outros na planta. */
  under?: boolean;
  /** Desenhado como círculo: o fundo achata a forma. */
  round?: boolean;
  build: Build;
}

export const GROUPS = ['Portas', 'Sala', 'Quarto', 'Cozinha', 'Banheiro', 'Serviço', 'Externo'] as const;
export type Group = (typeof GROUPS)[number];

const box = (x: number, y: number, z: number, w: number, d: number, h: number, c = 'c'): Part => ({ s: 'caixa', x, y, z, w, d, h, c });
const cyl = (x: number, y: number, z: number, w: number, h: number, c = 'c', d = w): Part => ({ s: 'cilindro', x, y, z, w, d, h, c });
const ball = (x: number, y: number, z: number, w: number, h: number, c = 'c', d = w): Part => ({ s: 'esfera', x, y, z, w, d, h, c });

const WOOD = '#a9794f', DARK = '#33383d', METAL = '#b9c0c5', WHITE = '#f3f3f0', STONE = '#4a4d50', GLASS = '#bcdbe6', LEAF = '#4f7f4a';

const legs = (w: number, d: number, h: number, t: number, c: string, m = 4): Part[] =>
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => box(i * (w / 2 - t / 2 - m), j * (d / 2 - t / 2 - m), 0, t, t, h, c));

const sofa = (seats: number): Build => (w, d, h) => {
  const arm = Math.min(18, w * 0.12), back = d * 0.24, sw = (w - 2 * arm) / seats;
  return [
    box(0, 0, 6, w, d, h * 0.3),
    box(0, -d / 2 + back / 2, 6, w, back, h - 6),
    box(-w / 2 + arm / 2, 0, 6, arm, d, h * 0.62), box(w / 2 - arm / 2, 0, 6, arm, d, h * 0.62),
    ...Array.from({ length: seats }, (_, i) => box(-w / 2 + arm + sw * (i + 0.5), back / 2, 6 + h * 0.3, sw - 2, d - back - 2, h * 0.17)),
    ...Array.from({ length: seats }, (_, i) => box(-w / 2 + arm + sw * (i + 0.5), -d / 2 + back + 5, 6 + h * 0.45, sw - 5, 11, h * 0.4)),
  ];
};

const bed = (pillows: number): Build => (w, d, h) => {
  const pw = (w - 14) / pillows;
  return [
    box(0, -d / 2 + 3, 0, w, 6, h, WOOD),
    box(0, 3, 0, w, d - 6, h * 0.28, WOOD),
    box(0, 3, h * 0.28, w - 4, d - 10, h * 0.24, WHITE),
    box(0, d * 0.13, h * 0.3, w, d * 0.72, h * 0.25),
    ...Array.from({ length: pillows }, (_, i) => box(-w / 2 + 7 + pw * (i + 0.5), -d / 2 + 30, h * 0.52, pw - 6, 38, 11, '#ffffff')),
  ];
};

const chair: Build = (w, d, h) => [
  ...legs(w, d, h * 0.48, 4, WOOD, 1),
  box(0, 0, h * 0.48, w, d, 5),
  box(0, -d / 2 + 2, h * 0.53, w, 4, h * 0.47),
];

const place = (parts: Part[], x: number, y: number, turn: 0 | 90 | 180 | 270): Part[] => parts.map((p) => {
  const [c, s] = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] }[turn];
  const side = turn === 90 || turn === 270;
  return { ...p, x: x + p.x * c - p.y * s, y: y + p.x * s + p.y * c, w: side ? p.d : p.w, d: side ? p.w : p.d };
});

const dining = (perSide: number, ends: boolean): Build => (w, d, h) => {
  const tw = ends ? w - 60 : w, td = d - 70;
  const seat = chair(44, 44, 88);
  const spots = Array.from({ length: perSide }, (_, i) => -tw / 2 + (tw / perSide) * (i + 0.5));
  return [
    ...legs(tw, td, h - 4, 7, WOOD), box(0, 0, h - 4, tw, td, 4),
    ...spots.flatMap((x) => [...place(seat, x, -d / 2 + 24, 0), ...place(seat, x, d / 2 - 24, 180)]),
    ...(ends ? [...place(seat, -w / 2 + 24, 0, 270), ...place(seat, w / 2 - 24, 0, 90)] : []),
  ];
};

const doorsFront = (w: number, d: number, z: number, h: number, n: number, knob = METAL): Part[] =>
  Array.from({ length: n }, (_, i) => {
    const dw = w / n, x = -w / 2 + dw * (i + 0.5);
    return [box(x, d / 2, z + 1, dw - 1.5, 2, h - 2), box(x + (i % 2 ? -1 : 1) * (dw / 2 - 5), d / 2 + 2, z + h / 2 - 8, 1.5, 2, 16, knob)];
  }).flat();

const drawers = (n: number): Build => (w, d, h) => [
  box(0, -1, 0, w, d - 2, h),
  ...Array.from({ length: n }, (_, i) => [
    box(0, d / 2 - 1, 3 + ((h - 5) / n) * i, w - 4, 2, (h - 5) / n - 2),
    box(0, d / 2 + 0.5, 3 + ((h - 5) / n) * (i + 0.5), Math.min(20, w * 0.3), 2, 1.5, METAL),
  ]).flat(),
];

const counter = (sink: boolean): Build => (w, d, h) => [
  box(0, -2, 0, w - 2, d - 8, 10, DARK), box(0, -1, 10, w, d - 4, h - 14),
  ...doorsFront(w, d - 5, 12, h - 18, Math.max(1, Math.round(w / 45))),
  box(0, 0, h - 4, w, d, 4, STONE),
  ...(sink ? [box(0, 2, h - 0.5, Math.min(50, w * 0.6), d * 0.6, 1, METAL), cyl(0, -d / 2 + 9, h, 3, 24, METAL), box(0, -d / 2 + 16, h + 22, 2.5, 16, 2.5, METAL)] : []),
];

export const CATALOG: CatalogItem[] = [
  { type: 'sofa3', name: 'Sofá de 3 lugares', group: 'Sala', w: 210, d: 90, h: 80, color: '#7d94a8', wall: true, build: sofa(3) },
  { type: 'sofa2', name: 'Sofá de 2 lugares', group: 'Sala', w: 150, d: 85, h: 80, color: '#7d94a8', wall: true, build: sofa(2) },
  { type: 'poltrona', name: 'Poltrona', group: 'Sala', w: 80, d: 80, h: 80, color: '#c98f3c', wall: true, build: sofa(1) },
  { type: 'mesaCentro', name: 'Mesa de centro', group: 'Sala', w: 100, d: 55, h: 38, color: WOOD, build: (w, d, h) => [...legs(w, d, h - 4, 4, DARK), box(0, 0, h - 4, w, d, 4)] },
  { type: 'rack', name: 'Rack', group: 'Sala', w: 180, d: 40, h: 50, color: WOOD, wall: true, build: (w, d, h) => [box(0, 0, 8, w, d, h - 8), ...doorsFront(w, d, 10, h - 12, 3), ...legs(w, d, 8, 4, DARK)] },
  { type: 'tv', name: 'TV', group: 'Sala', w: 124, d: 8, h: 72, elev: 62, color: '#17191b', wall: true, build: (w, d, h) => [box(0, 0, 0, w, d * 0.6, h), box(0, d * 0.32, 2, w - 3, 1, h - 4, '#2b3440')] },
  { type: 'estante', name: 'Estante', group: 'Sala', w: 90, d: 32, h: 190, color: WOOD, wall: true, build: (w, d, h) => [
    box(-w / 2 + 1.5, 0, 0, 3, d, h), box(w / 2 - 1.5, 0, 0, 3, d, h), box(0, -d / 2 + 1, 0, w, 2, h),
    ...[0, 1, 2, 3, 4, 5].map((i) => box(0, 0, ((h - 3) / 5) * i, w, d, 3)),
    ...[1, 2, 3].flatMap((i) => [0, 1, 2, 3, 4].map((k) => box(-w / 2 + 9 + k * 7 + (i % 2) * 28, -2, ((h - 3) / 5) * i + 3, 5.5, d * 0.6, 20 + ((k * 7 + i * 3) % 8), ['#8c3b3b', '#2f5d73', '#d3b25a', '#59705a', '#e4e0d6'][(k + i) % 5])))] },
  { type: 'tapete', name: 'Tapete', group: 'Sala', w: 200, d: 140, h: 1.5, color: '#cfc3ae', under: true, build: (w, d, h) => [box(0, 0, 0, w, d, h), box(0, 0, h, w - 20, d - 20, 0.4, '#e7dfd0')] },
  { type: 'mesa4', name: 'Mesa com 4 cadeiras', group: 'Sala', w: 130, d: 150, h: 76, color: '#b98a5e', build: dining(2, false) },
  { type: 'mesa6', name: 'Mesa com 6 cadeiras', group: 'Sala', w: 220, d: 155, h: 76, color: '#b98a5e', build: dining(2, true) },
  { type: 'cadeira', name: 'Cadeira', group: 'Sala', w: 44, d: 46, h: 88, color: '#b98a5e', build: chair },
  { type: 'luminaria', name: 'Luminária de piso', group: 'Sala', w: 40, d: 40, h: 160, color: '#f2e2b8', round: true, build: (w, _d, h) => [cyl(0, 0, 0, w * 0.7, 3, DARK), cyl(0, 0, 3, 3, h - 30, DARK), cyl(0, 0, h - 30, w, 30)] },
  { type: 'pendente', name: 'Pendente de teto', group: 'Sala', w: 45, d: 45, h: 70, elev: 200, color: '#f2e2b8', round: true, build: (w, _d, h) => [cyl(0, 0, 0, w, h * 0.35), cyl(0, 0, h * 0.35, 2, h * 0.65, DARK)] },
  { type: 'planta', name: 'Planta', group: 'Sala', w: 50, d: 50, h: 120, color: '#b5694a', round: true, build: (w, _d, h) => [cyl(0, 0, 0, w * 0.6, h * 0.28), cyl(0, 0, h * 0.28, 4, h * 0.3, WOOD), ball(0, 0, h * 0.42, w, h * 0.5, LEAF), ball(w * 0.12, w * 0.1, h * 0.62, w * 0.7, h * 0.38, '#639757')] },

  { type: 'camaCasal', name: 'Cama de casal', group: 'Quarto', w: 145, d: 200, h: 100, color: '#8fa3b5', wall: true, build: bed(2) },
  { type: 'camaQueen', name: 'Cama queen', group: 'Quarto', w: 165, d: 210, h: 100, color: '#8fa3b5', wall: true, build: bed(2) },
  { type: 'camaSolteiro', name: 'Cama de solteiro', group: 'Quarto', w: 95, d: 200, h: 90, color: '#d9a441', wall: true, build: bed(1) },
  { type: 'berco', name: 'Berço', group: 'Quarto', w: 130, d: 70, h: 95, color: WHITE, wall: true, build: (w, d, h) => [
    box(0, 0, 25, w, d, 4), box(0, 0, 29, w - 8, d - 8, 12, '#cfe0e8'), box(-w / 2 + 2, 0, 0, 4, d, h), box(w / 2 - 2, 0, 0, 4, d, h),
    ...[-1, 1].flatMap((k) => [box(0, k * (d / 2 - 2), h - 5, w, 3, 5), ...Array.from({ length: 9 }, (_, i) => box(-w / 2 + (w / 10) * (i + 1), k * (d / 2 - 2), 25, 2, 2, h - 28))])] },
  { type: 'criado', name: 'Criado-mudo', group: 'Quarto', w: 45, d: 40, h: 50, color: WOOD, wall: true, build: drawers(2) },
  { type: 'comoda', name: 'Cômoda', group: 'Quarto', w: 110, d: 48, h: 85, color: WOOD, wall: true, build: drawers(4) },
  { type: 'guardaRoupa', name: 'Guarda-roupa', group: 'Quarto', w: 180, d: 60, h: 220, color: '#dcd3c4', wall: true, build: (w, d, h) => [box(0, -1, 0, w, d - 2, h), ...doorsFront(w, d - 2, 6, h - 8, Math.max(2, Math.round(w / 45)))] },
  { type: 'escrivaninha', name: 'Escrivaninha', group: 'Quarto', w: 120, d: 60, h: 75, color: WOOD, wall: true, build: (w, d, h) => [box(0, 0, h - 4, w, d, 4), box(-w / 2 + 2, 0, 0, 4, d - 4, h - 4), box(w / 2 - 20, 0, 0, 38, d - 4, h - 4), box(w / 2 - 20, d / 2 - 1, h - 24, 34, 2, 16, WHITE)] },
  { type: 'cadeiraEsc', name: 'Cadeira de escritório', group: 'Quarto', w: 60, d: 60, h: 100, color: '#3b4650', build: (w, d, h) => [cyl(0, 0, 3, w * 0.9, 4, DARK), cyl(0, 0, 7, 5, h * 0.36, METAL), box(0, 2, h * 0.42, w * 0.8, d * 0.75, 8), box(0, -d * 0.36, h * 0.52, w * 0.75, 6, h * 0.48)] },
  { type: 'espelho', name: 'Espelho', group: 'Quarto', w: 60, d: 4, h: 160, elev: 20, color: WOOD, wall: true, build: (w, d, h) => [box(0, 0, 0, w, d * 0.7, h), box(0, d * 0.4, 3, w - 6, 1, h - 6, GLASS)] },

  { type: 'bancada', name: 'Bancada', group: 'Cozinha', w: 100, d: 60, h: 90, color: '#e8e4da', wall: true, build: counter(false) },
  { type: 'pia', name: 'Bancada com pia', group: 'Cozinha', w: 120, d: 60, h: 90, color: '#e8e4da', wall: true, build: counter(true) },
  { type: 'aereo', name: 'Armário aéreo', group: 'Cozinha', w: 120, d: 35, h: 70, elev: 150, color: '#e8e4da', wall: true, build: (w, d, h) => [box(0, -1, 0, w, d - 2, h), ...doorsFront(w, d - 2, 0, h, Math.max(1, Math.round(w / 45)))] },
  { type: 'fogao', name: 'Fogão', group: 'Cozinha', w: 60, d: 60, h: 90, color: '#d9dcdd', wall: true, build: (w, d, h) => [
    box(0, -1, 0, w, d - 2, h - 2), box(0, d / 2 - 1, 15, w - 8, 2, h * 0.5, '#26292c'), box(0, d / 2 + 1, h * 0.75, w - 12, 2, 2, METAL), box(0, 0, h - 2, w, d, 2, '#26292c'),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => cyl(i * w * 0.23, j * d * 0.22, h, w * 0.27, 1.5, '#6b7176'))] },
  { type: 'geladeira', name: 'Geladeira', group: 'Cozinha', w: 70, d: 70, h: 180, color: '#cfd4d6', wall: true, build: (w, d, h) => [box(0, -2, 0, w, d - 4, h), box(0, d / 2 - 2, 2, w - 1, 4, h * 0.62), box(0, d / 2 - 2, h * 0.64, w - 1, 4, h * 0.35), box(-w / 2 + 6, d / 2 + 1, h * 0.3, 2, 3, h * 0.25, STONE), box(-w / 2 + 6, d / 2 + 1, h * 0.7, 2, 3, h * 0.2, STONE)] },
  { type: 'microondas', name: 'Micro-ondas', group: 'Cozinha', w: 48, d: 36, h: 28, elev: 90, color: '#d9dcdd', wall: true, build: (w, d, h) => [box(0, 0, 0, w, d - 2, h), box(-w * 0.1, d / 2 - 1, 3, w * 0.68, 2, h - 6, '#26292c')] },
  { type: 'ilha', name: 'Ilha', group: 'Cozinha', w: 180, d: 90, h: 92, color: '#51646b', build: (w, d, h) => [box(0, -8, 0, w - 10, d - 26, h - 5), box(0, 0, h - 5, w, d, 5, WHITE)] },
  { type: 'banqueta', name: 'Banqueta', group: 'Cozinha', w: 38, d: 38, h: 68, color: '#b98a5e', round: true, build: (w, _d, h) => [cyl(0, 0, 0, w, 2, DARK), cyl(0, 0, 2, 4, h - 8, DARK), cyl(0, 0, h - 6, w, 6)] },

  { type: 'vaso', name: 'Vaso sanitário', group: 'Banheiro', w: 38, d: 66, h: 78, color: WHITE, wall: true, build: (w, d, h) => [box(0, -d / 2 + 9, 36, w, 18, h - 36), box(0, -4, 0, w * 0.6, d * 0.65, 34), cyl(0, 8, 30, w, 10, 'c', d * 0.72), cyl(0, 8, 40, w * 0.98, 3, '#e6e6e2', d * 0.7)] },
  { type: 'lavatorio', name: 'Lavatório com gabinete', group: 'Banheiro', w: 70, d: 45, h: 85, color: WOOD, wall: true, build: (w, d, h) => [box(0, -1, 20, w, d - 2, h - 25), ...doorsFront(w, d - 2, 22, h - 29, 2), box(0, 0, h - 5, w, d, 5, WHITE), cyl(0, 2, h, w * 0.55, 8, WHITE, d * 0.65), cyl(0, 2, h + 7.6, w * 0.47, 0.6, GLASS, d * 0.52), cyl(0, -d / 2 + 5, h, 3, 20, METAL)] },
  { type: 'box', name: 'Box de chuveiro', group: 'Banheiro', w: 90, d: 90, h: 200, color: '#e2e6e6', wall: true, build: (w, d, h) => [box(0, 0, 0, w, d, 4), box(0, d / 2 - 1, 4, w, 1.5, h - 14, GLASS), box(w / 2 - 1, 0, 4, 1.5, d, h - 14, GLASS), cyl(0, -d / 2 + 6, 90, 2.5, h - 90, METAL), cyl(0, -d / 2 + 18, h - 6, 22, 3, METAL)] },
  { type: 'banheira', name: 'Banheira', group: 'Banheiro', w: 170, d: 78, h: 58, color: WHITE, wall: true, build: (w, d, h) => [box(0, 0, 0, w, d, h - 3), box(0, 0, h - 3, w, d, 3), box(0, 0, h - 0.5, w - 18, d - 18, 1, GLASS), cyl(-w / 2 + 6, 0, h, 3, 18, METAL)] },

  { type: 'lavadora', name: 'Máquina de lavar', group: 'Serviço', w: 60, d: 62, h: 95, color: WHITE, wall: true, build: (w, d, h) => [box(0, -1, 0, w, d - 2, h), box(0, d / 2 - 1, 20, w * 0.62, 2, w * 0.62, '#59636a'), box(0, d / 2 - 1, h - 14, w - 6, 2, 9, '#d5d9db')] },
  { type: 'tanque', name: 'Tanque', group: 'Serviço', w: 60, d: 55, h: 88, color: WHITE, wall: true, build: (w, d, h) => [box(0, -4, 0, w * 0.4, d * 0.4, h - 30), box(0, 0, h - 30, w, d, 30), box(0, 3, h - 0.5, w - 10, d - 16, 1, GLASS), cyl(0, -d / 2 + 5, h, 3, 16, METAL)] },
  { type: 'coluna', name: 'Coluna', group: 'Serviço', w: 30, d: 30, h: 270, color: '#e6e3dc', build: (w, d, h) => [box(0, 0, 0, w, d, h)] },
  { type: 'escada', name: 'Escada', group: 'Serviço', w: 90, d: 300, h: 285, color: '#c9a77f', wall: false, build: (w, d, h) => Array.from({ length: 16 }, (_, i) => box(0, d / 2 - (d / 16) * (i + 0.5), 0, w, d / 16, (h / 16) * (i + 1))) },

  { type: 'carro', name: 'Carro', group: 'Externo', w: 180, d: 430, h: 148, color: '#8e2f35', build: (w, d, h) => [
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => box(i * (w / 2 - 10), j * d * 0.31, 0, 20, 62, 62, '#1d1f21')),
    box(0, 0, 26, w, d, h * 0.38), box(0, 15, 26 + h * 0.38, w * 0.86, d * 0.5, h * 0.36, '#2c3a45'), box(0, 15, h - 13, w * 0.8, d * 0.4, 6)] },
  { type: 'arvore', name: 'Árvore', group: 'Externo', w: 260, d: 260, h: 420, color: LEAF, round: true, build: (w, _d, h) => [cyl(0, 0, 0, 24, h * 0.5, '#7a5a3f'), ball(0, 0, h * 0.32, w, h * 0.6), ball(w * 0.12, -w * 0.1, h * 0.55, w * 0.7, h * 0.45, '#639757')] },
  { type: 'arbusto', name: 'Arbusto', group: 'Externo', w: 80, d: 80, h: 70, color: '#5b8b52', round: true, build: (w, _d, h) => [ball(0, 0, -h * 0.15, w, h * 1.15)] },
  { type: 'piscina', name: 'Piscina', group: 'Externo', w: 600, d: 300, h: 12, color: '#d9d5cb', under: true, build: (w, d, h) => [box(0, 0, 0, w, d, h), box(0, 0, h, w - 50, d - 50, 0.8, '#4fb0c6')] },
  { type: 'churrasqueira', name: 'Churrasqueira', group: 'Externo', w: 90, d: 65, h: 220, color: '#a9573f', wall: true, build: (w, d, h) => [box(0, 0, 0, w, d, h * 0.38), box(-w / 2 + 6, 0, h * 0.38, 12, d, h * 0.24), box(w / 2 - 6, 0, h * 0.38, 12, d, h * 0.24), box(0, -d / 2 + 5, h * 0.38, w, 10, h * 0.24, '#3a2f2b'), box(0, 0, h * 0.62, w, d, h * 0.1), box(0, -d * 0.12, h * 0.72, w * 0.5, d * 0.5, h * 0.28)] },
  { type: 'mesaExt', name: 'Mesa de jardim', group: 'Externo', w: 110, d: 110, h: 74, color: WHITE, round: true, build: (w, _d, h) => [cyl(0, 0, 0, w * 0.5, 3), cyl(0, 0, 3, 7, h - 6), cyl(0, 0, h - 4, w, 4)] },
];

const byType = new Map(CATALOG.map((c) => [c.type, c]));
export const itemDef = (type: string) => byType.get(type) ?? CATALOG[0];

/** Peças de um móvel já no tamanho dele. Usado na planta e no 3D. */
export function partsOf(i: Pick<Item, 'type' | 'w' | 'd' | 'h'>): Part[] {
  const def = itemDef(i.type), parts = def.build(i.w, i.d, i.h);
  if (!def.round || i.w === i.d) return parts;
  const k = i.d / i.w;
  return parts.map((p) => ({ ...p, y: p.y * k, d: p.d * k }));
}

export const OPENINGS: Record<OpeningKind, { name: string; width: number; height: number; sill: number }> = {
  porta: { name: 'Porta', width: 80, height: 210, sill: 0 },
  portaDupla: { name: 'Porta dupla', width: 140, height: 210, sill: 0 },
  correr: { name: 'Porta de correr', width: 200, height: 210, sill: 0 },
  garagem: { name: 'Portão de garagem', width: 280, height: 220, sill: 0 },
  vao: { name: 'Vão aberto', width: 120, height: 210, sill: 0 },
  janela: { name: 'Janela', width: 150, height: 110, sill: 100 },
  basculante: { name: 'Janela pequena', width: 60, height: 60, sill: 150 },
};

export const FLOORS: Record<FloorMaterial, { name: string; color: string }> = {
  madeira: { name: 'Madeira clara', color: '#d3b48c' },
  madeiraEscura: { name: 'Madeira escura', color: '#8a6244' },
  porcelanato: { name: 'Porcelanato', color: '#e3e1db' },
  ladrilho: { name: 'Ladrilho', color: '#dfe6e8' },
  marmore: { name: 'Mármore', color: '#eeeeec' },
  cimento: { name: 'Cimento', color: '#b5b7b6' },
  carpete: { name: 'Carpete', color: '#b9ad9d' },
  grama: { name: 'Grama', color: '#86a868' },
};

export const WALL_COLORS = ['#f4f1ea', '#ffffff', '#e3ddcf', '#d9c3a5', '#c98b6b', '#e8c7bd', '#b9cbb5', '#7f9a86', '#c2d3de', '#6f8ea6', '#d8d4e2', '#55585c'];
export const ITEM_COLORS = ['#f3f3f0', '#cfc3ae', '#dcd3c4', '#a9794f', '#6b4a33', '#33383d', '#7d94a8', '#2f5d73', '#c98f3c', '#a9573f', '#8e2f35', '#5b8b52'];
