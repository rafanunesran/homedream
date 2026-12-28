import type { AreaKind, FloorMaterial, Item, LineKind, OpeningKind, WallMaterial } from './types';
import { buildModule, MODS } from './kitchen';

/** Peça de um móvel. x/y é o centro (fundo do móvel em -y), z é a base. Cor 'c' = cor escolhida pelo usuário. */
export interface Part {
  s: 'caixa' | 'cilindro' | 'esfera' | 'cone' | 'rampa';
  x: number; y: number; z: number;
  w: number; d: number; h: number;
  c: string;
  /** Giro da peça em torno do próprio centro, em graus. */
  r?: number;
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
  /** Emite luz à noite. */
  light?: boolean;
  /** Abre a laje do andar de cima. */
  stairs?: boolean;
  /** Símbolo técnico: vai para a camada de elétrica e hidráulica. */
  tech?: string;
  build: Build;
}

export const GROUPS = ['Portas', 'Sala', 'Quarto', 'Cozinha', 'Banheiro', 'Serviço', 'Decoração', 'Estrutura', 'Elétrica', 'Externo'] as const;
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
  { type: 'luminaria', name: 'Luminária de piso', group: 'Sala', w: 40, d: 40, h: 160, color: '#f2e2b8', round: true, light: true, build: (w, _d, h) => [cyl(0, 0, 0, w * 0.7, 3, DARK), cyl(0, 0, 3, 3, h - 30, DARK), cyl(0, 0, h - 30, w, 30)] },
  { type: 'pendente', name: 'Pendente de teto', group: 'Sala', w: 45, d: 45, h: 70, elev: 200, color: '#f2e2b8', round: true, light: true, build: (w, _d, h) => [cyl(0, 0, 0, w, h * 0.35), cyl(0, 0, h * 0.35, 2, h * 0.65, DARK)] },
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
  { type: 'coluna', name: 'Coluna quadrada', group: 'Estrutura', w: 30, d: 30, h: 270, color: '#e6e3dc', build: (w, d, h) => [box(0, 0, 0, w, d, h)] },
  { type: 'escada', name: 'Escada reta', group: 'Estrutura', w: 90, d: 300, h: 285, color: '#c9a77f', stairs: true, build: (w, d, h) => Array.from({ length: 16 }, (_, i) => box(0, d / 2 - (d / 16) * (i + 0.5), 0, w, d / 16, (h / 16) * (i + 1))) },

  { type: 'sofaL', name: 'Sofá com chaise', group: 'Sala', w: 260, d: 165, h: 80, color: '#8b8f8a', wall: true, build: (w, d, h) => [
    ...place(sofa(3)(w, 90, h), 0, -d / 2 + 45, 0), box(-w / 2 + 48, 22, 6, 70, d - 46, h * 0.47)] },
  { type: 'pufe', name: 'Pufe', group: 'Sala', w: 50, d: 50, h: 42, color: '#c98f3c', round: true, build: (w, _d, h) => [cyl(0, 0, 0, w, h)] },
  { type: 'aparador', name: 'Aparador', group: 'Sala', w: 140, d: 38, h: 80, color: WOOD, wall: true, build: (w, d, h) => [...legs(w, d, h - 4, 4, DARK), box(0, 0, h - 4, w, d, 4), box(0, 0, h * 0.25, w - 6, d - 4, 3)] },
  { type: 'mesaRedonda', name: 'Mesa redonda com 4 cadeiras', group: 'Sala', w: 200, d: 200, h: 76, color: '#b98a5e', build: (w, _d, h) => {
    const seat = chair(44, 44, 88), r = w / 2 - 23;
    return [cyl(0, 0, 0, w * 0.25, 3, DARK), cyl(0, 0, 3, 8, h - 7, DARK), cyl(0, 0, h - 4, w * 0.56, 4), ...place(seat, 0, -r, 0), ...place(seat, 0, r, 180), ...place(seat, -r, 0, 270), ...place(seat, r, 0, 90)]; } },
  { type: 'lareira', name: 'Lareira', group: 'Sala', w: 130, d: 40, h: 110, color: '#d8d2c6', wall: true, build: (w, d, h) => [box(0, 0, 0, w, d - 6, h - 6), box(0, 0, h - 6, w + 10, d, 6, WOOD), box(0, d / 2 - 4, 8, w * 0.55, 4, h * 0.5, '#1d1f21'), box(0, d / 2 - 2, 10, w * 0.35, 3, 12, '#d9772b')] },
  { type: 'piano', name: 'Piano', group: 'Sala', w: 150, d: 60, h: 120, color: '#1f2224', wall: true, build: (w, d, h) => [box(0, -d / 4, 0, w, d / 2, h), box(0, d / 5, h * 0.5, w, d * 0.55, 12), box(0, d / 3, h * 0.6, w - 14, 14, 2, WHITE)] },

  { type: 'camaKing', name: 'Cama king', group: 'Quarto', w: 200, d: 215, h: 105, color: '#8f8577', wall: true, build: bed(2) },
  { type: 'beliche', name: 'Beliche', group: 'Quarto', w: 100, d: 200, h: 165, color: '#6f8ea6', wall: true, build: (w, d, h) => [
    ...legs(w, d, h, 6, WOOD, 0), ...[25, h * 0.62].flatMap((z) => [box(0, 0, z, w, d, 6, WOOD), box(0, 0, z + 6, w - 8, d - 10, 14), box(0, -d / 2 + 26, z + 20, w - 24, 34, 9, '#ffffff')]), box(w / 2, d / 2 - 30, 0, 3, 36, h * 0.65, WOOD)] },
  { type: 'penteadeira', name: 'Penteadeira', group: 'Quarto', w: 100, d: 45, h: 145, color: WHITE, wall: true, build: (w, d, h) => [...legs(w, d, 72, 4, WOOD), box(0, 0, 62, w, d, 14), cyl(0, -d / 2 + 4, 84, 60, h - 88, GLASS, 4)] },
  { type: 'closet', name: 'Módulo de closet aberto', group: 'Quarto', w: 100, d: 55, h: 230, color: WOOD, wall: true, build: (w, d, h) => [
    box(-w / 2 + 1.5, 0, 0, 3, d, h), box(w / 2 - 1.5, 0, 0, 3, d, h), box(0, -d / 2 + 1, 0, w, 2, h), box(0, 0, h - 3, w, d, 3), box(0, 0, 45, w, d, 3), box(0, 0, h - 40, w, d, 3), box(0, 0, 0, w - 4, d - 2, 42),
    box(0, 0, h - 50, w - 6, 3, 3, METAL), ...['#2f5d73', '#c98f3c', '#e4e0d6', '#8e2f35', '#33383d', '#8fa3b5'].map((c, i) => box(-w / 2 + 14 + i * ((w - 28) / 5), 0, h - 140, 5, d * 0.7, 88, c))] },

  { type: 'cooktop', name: 'Bancada com cooktop', group: 'Cozinha', w: 90, d: 60, h: 90, color: '#e8e4da', wall: true, build: (w, d, h) => [...counter(false)(w, d, h), box(0, 0, h, Math.min(60, w - 10), d * 0.75, 1, '#1d1f21'), ...[-1, 1].flatMap((i) => [-1, 1].map((j) => cyl(i * 15, j * 12, h + 1, 16, 0.6, '#6b7176')))] },
  { type: 'cantoBancada', name: 'Bancada de canto', group: 'Cozinha', w: 100, d: 100, h: 90, color: '#e8e4da', wall: true, build: (w, d, h) => [box(0, -d / 2 + 29, 0, w, 56, h - 4), box(-w / 2 + 29, 0, 0, 56, d, h - 4), box(0, -d / 2 + 30, h - 4, w, 60, 4, STONE), box(-w / 2 + 30, 0, h - 4, 60, d, 4, STONE)] },
  { type: 'torre', name: 'Torre de fornos', group: 'Cozinha', w: 62, d: 60, h: 220, color: '#e8e4da', wall: true, build: (w, d, h) => [box(0, -1, 0, w, d - 2, h), box(0, d / 2 - 1, 70, w - 6, 3, 56, '#26292c'), box(0, d / 2 - 1, 132, w - 6, 3, 36, '#26292c'), box(0, d / 2 + 1, 118, w - 16, 2, 2, METAL)] },
  { type: 'coifa', name: 'Coifa', group: 'Cozinha', w: 60, d: 50, h: 90, elev: 160, color: METAL, wall: true, build: (w, d, h) => [box(0, 0, 0, w, d, 10), box(0, -d / 4, 10, w * 0.45, d / 2, h - 10)] },
  { type: 'lavaLoucas', name: 'Lava-louças', group: 'Cozinha', w: 60, d: 60, h: 85, color: '#cfd4d6', wall: true, build: (w, d, h) => [box(0, -1, 0, w, d - 2, h), box(0, d / 2 - 1, 10, w - 2, 2, h - 24), box(0, d / 2 + 1, h - 20, w - 16, 2, 2, STONE)] },
  { type: 'cristaleira', name: 'Cristaleira', group: 'Cozinha', w: 90, d: 40, h: 190, color: WOOD, wall: true, build: (w, d, h) => [box(0, -1, 0, w, d - 2, h * 0.4), ...doorsFront(w, d - 2, 2, h * 0.4 - 4, 2), box(0, -d / 2 + 1, h * 0.4, w, 2, h * 0.6), box(-w / 2 + 1.5, 0, h * 0.4, 3, d, h * 0.6), box(w / 2 - 1.5, 0, h * 0.4, 3, d, h * 0.6), box(0, 0, h - 3, w, d, 3), box(0, 0, h * 0.7, w, d, 2), box(0, d / 2 - 1, h * 0.41, w - 6, 1, h * 0.57, GLASS)] },

  { type: 'chuveiro', name: 'Chuveiro', group: 'Banheiro', w: 30, d: 40, h: 120, elev: 90, color: METAL, wall: true, build: (w, d, h) => [cyl(0, -d / 2 + 3, 0, 3, h), box(0, -4, h - 3, 2.5, d - 14, 2.5), cyl(0, d / 2 - 12, h - 7, w * 0.8, 3)] },
  { type: 'bide', name: 'Bidê', group: 'Banheiro', w: 37, d: 55, h: 40, color: WHITE, wall: true, build: (w, d, h) => [box(0, -4, 0, w * 0.6, d * 0.7, h - 10), cyl(0, 0, h - 12, w, 12, 'c', d), cyl(0, 3, h, w * 0.65, 0.8, GLASS, d * 0.6)] },
  { type: 'cuba', name: 'Lavatório de coluna', group: 'Banheiro', w: 55, d: 45, h: 85, color: WHITE, wall: true, build: (w, d, h) => [cyl(0, -4, 0, 18, h - 14), cyl(0, 0, h - 14, w, 14, 'c', d), cyl(0, 2, h, w * 0.7, 0.8, GLASS, d * 0.6), cyl(0, -d / 2 + 6, h, 3, 16, METAL)] },
  { type: 'toalheiro', name: 'Toalheiro', group: 'Banheiro', w: 60, d: 10, h: 60, elev: 90, color: '#c2d3de', wall: true, build: (w, d, h) => [box(0, -d / 4, h - 3, w, 3, 3, METAL), box(0, 0, 0, w * 0.7, 4, h - 2)] },
  { type: 'espelhoBanho', name: 'Espelho de banheiro', group: 'Banheiro', w: 70, d: 3, h: 80, elev: 110, color: METAL, wall: true, build: (w, d, h) => [box(0, 0, 0, w, d * 0.7, h), box(0, d * 0.4, 2, w - 4, 1, h - 4, GLASS)] },

  { type: 'secadora', name: 'Lava e seca', group: 'Serviço', w: 60, d: 65, h: 85, color: '#cfd4d6', wall: true, build: (w, d, h) => [box(0, -1, 0, w, d - 2, h), box(0, d / 2 - 1, 16, w * 0.68, 2, w * 0.68, '#2b3440'), box(0, d / 2 - 1, h - 13, w - 6, 2, 9, WHITE)] },
  { type: 'varal', name: 'Varal de teto', group: 'Serviço', w: 120, d: 55, h: 4, elev: 210, color: METAL, build: (w, d, h) => [box(-w / 2 + 1, 0, 0, 2, d, h), box(w / 2 - 1, 0, 0, 2, d, h), ...[0, 1, 2, 3, 4].map((i) => box(0, -d / 2 + 4 + (i * (d - 8)) / 4, 0, w, 1.5, 1.5))] },
  { type: 'aquecedor', name: 'Aquecedor de água', group: 'Serviço', w: 35, d: 22, h: 60, elev: 130, color: WHITE, wall: true, build: (w, d, h) => [box(0, 0, 0, w, d, h), cyl(0, 0, h, 10, 40, METAL)] },
  { type: 'ar', name: 'Ar-condicionado', group: 'Serviço', w: 85, d: 22, h: 30, elev: 215, color: WHITE, wall: true, build: (w, d, h) => [box(0, 0, 0, w, d, h), box(0, d / 2 - 2, 2, w - 8, 3, 4, '#cfd4d6')] },
  { type: 'condensadora', name: 'Unidade externa de ar', group: 'Serviço', w: 80, d: 32, h: 58, color: '#e6e3dc', wall: true, build: (w, d, h) => [box(0, 0, 0, w, d, h), box(-w * 0.12, d / 2, h * 0.15, w * 0.55, 1.5, h * 0.7, '#59636a')] },

  { type: 'quadro', name: 'Quadro ou foto', group: 'Decoração', w: 80, d: 3, h: 60, elev: 140, color: DARK, wall: true, build: (w, d, h) => [box(0, 0, 0, w, d * 0.7, h), box(0, d * 0.4, 3, w - 6, 1, h - 6, '#e9d8b8'), box(-w * 0.12, d * 0.6, h * 0.25, w * 0.35, 0.6, h * 0.45, '#2f5d73'), box(w * 0.16, d * 0.6, h * 0.35, w * 0.25, 0.6, h * 0.3, '#c98b6b')] },
  { type: 'cortina', name: 'Cortina', group: 'Decoração', w: 200, d: 12, h: 245, elev: 5, color: '#e7dfd0', wall: true, build: (w, d, h) => [box(0, 0, h - 4, w, 3, 3, METAL), ...[-1, 1].flatMap((k) => Array.from({ length: 6 }, (_, i) => cyl(k * (w / 2 - 4 - i * (w * 0.045)), i % 2 ? 2 : -2, 0, w * 0.05, h - 4, 'c', d * 0.6)))] },
  { type: 'persiana', name: 'Persiana', group: 'Decoração', w: 150, d: 6, h: 120, elev: 95, color: WHITE, wall: true, build: (w, d, h) => [box(0, 0, h - 6, w, d, 6), ...Array.from({ length: 14 }, (_, i) => box(0, 0, (i * (h - 8)) / 14, w - 2, d * 0.6, 1.4))] },
  { type: 'abajur', name: 'Abajur', group: 'Decoração', w: 28, d: 28, h: 45, elev: 50, color: '#f2e2b8', round: true, light: true, build: (w, _d, h) => [cyl(0, 0, 0, w * 0.55, 2, DARK), cyl(0, 0, 2, 3, h * 0.5, DARK), cyl(0, 0, h * 0.5, w, h * 0.5)] },
  { type: 'vasoFlor', name: 'Vaso de flores', group: 'Decoração', w: 26, d: 26, h: 45, elev: 76, color: '#6f8ea6', round: true, build: (w, _d, h) => [cyl(0, 0, 0, w * 0.5, h * 0.5), ball(0, 0, h * 0.45, w, h * 0.5, LEAF), ball(-w * 0.2, w * 0.1, h * 0.7, w * 0.4, h * 0.22, '#d98ba0'), ball(w * 0.2, -w * 0.1, h * 0.75, w * 0.4, h * 0.22, '#e8c04a')] },
  { type: 'tapeteRedondo', name: 'Tapete redondo', group: 'Decoração', w: 180, d: 180, h: 1.5, color: '#b9cbb5', under: true, round: true, build: (w, _d, h) => [cyl(0, 0, 0, w, h), cyl(0, 0, h, w - 24, 0.4, '#e7dfd0')] },
  { type: 'prateleira', name: 'Prateleira', group: 'Decoração', w: 100, d: 22, h: 4, elev: 140, color: WOOD, wall: true, build: (w, d, h) => [box(0, 0, 0, w, d, h)] },
  { type: 'ripado', name: 'Painel ripado', group: 'Decoração', w: 180, d: 5, h: 260, color: WOOD, wall: true, build: (w, d, h) => [box(0, -d / 2 + 1, 0, w, 2, h, DARK), ...Array.from({ length: Math.min(40, Math.max(3, Math.round(w / 6))) }, (_, i, a = Math.min(40, Math.max(3, Math.round(w / 6)))) => box(-w / 2 + (w / a) * (i + 0.5), 0.5, 0, (w / a) * 0.6, d - 1, h))] },
  { type: 'pessoa', name: 'Pessoa', group: 'Decoração', w: 50, d: 30, h: 170, color: '#2f5d73', build: (w, d, h) => [box(-9, 0, 0, 13, 15, h * 0.47, DARK), box(9, 0, 0, 13, 15, h * 0.47, DARK), box(0, 0, h * 0.47, w * 0.7, d * 0.7, h * 0.35), box(-w * 0.42, 0, h * 0.45, 8, 11, h * 0.36), box(w * 0.42, 0, h * 0.45, 8, 11, h * 0.36), cyl(0, 0, h * 0.82, 9, 6, '#b98a6a'), ball(0, 0, h * 0.85, 20, h * 0.15, '#b98a6a')] },

  { type: 'escadaL', name: 'Escada em L', group: 'Estrutura', w: 200, d: 280, h: 285, color: '#c9a77f', stairs: true, build: (w, d, h) => {
    const t = 90, a = 9, b = 6, n = a + b + 1, run = d - t, side = w - t;
    return [...Array.from({ length: a }, (_, i) => box(-w / 2 + t / 2, d / 2 - (run / a) * (i + 0.5), 0, t, run / a, (h / n) * (i + 1))), box(-w / 2 + t / 2, -d / 2 + t / 2, 0, t, t, (h / n) * (a + 1)),
      ...Array.from({ length: b }, (_, i) => box(-w / 2 + t + (side / b) * (i + 0.5), -d / 2 + t / 2, 0, side / b, t, (h / n) * (a + 2 + i)))]; } },
  { type: 'escadaU', name: 'Escada em U', group: 'Estrutura', w: 200, d: 250, h: 285, color: '#c9a77f', stairs: true, build: (w, d, h) => {
    const t = Math.min(95, w / 2 - 4), k = 8, n = 2 * k + 1, run = d - t;
    return [...Array.from({ length: k }, (_, i) => box(-w / 2 + t / 2, d / 2 - (run / k) * (i + 0.5), 0, t, run / k, (h / n) * (i + 1))), box(0, -d / 2 + t / 2, 0, w, t, (h / n) * (k + 1)),
      ...Array.from({ length: k }, (_, i) => box(w / 2 - t / 2, -d / 2 + t + (run / k) * (i + 0.5), 0, t, run / k, Math.min(h, (h / n) * (k + 2 + i))))]; } },
  { type: 'escadaCaracol', name: 'Escada caracol', group: 'Estrutura', w: 160, d: 160, h: 285, color: '#8d9499', round: true, stairs: true, build: (w, _d, h) => [cyl(0, 0, 0, 14, h + 90, DARK), ...Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2 * 0.9;
    return { ...box(Math.cos(a) * w * 0.27, Math.sin(a) * w * 0.27, (h / 16) * (i + 1) - 4, w * 0.46, 34, 4), r: (a * 180) / Math.PI };
  })] },
  { type: 'rampa', name: 'Rampa', group: 'Estrutura', w: 120, d: 300, h: 30, color: '#b5b7b6', build: (w, d, h) => [{ ...box(0, 0, 0, w, d, h), s: 'rampa' }] },
  { type: 'viga', name: 'Viga', group: 'Estrutura', w: 300, d: 15, h: 30, elev: 240, color: '#e6e3dc', build: (w, d, h) => [box(0, 0, 0, w, d, h)] },
  { type: 'pilar', name: 'Pilar redondo', group: 'Estrutura', w: 30, d: 30, h: 270, color: '#e6e3dc', round: true, build: (w, _d, h) => [cyl(0, 0, 0, w, h)] },
  { type: 'bloco', name: 'Bloco livre', group: 'Estrutura', w: 100, d: 100, h: 50, color: '#cfc3ae', build: (w, d, h) => [box(0, 0, 0, w, d, h)] },
  { type: 'cilindro', name: 'Cilindro livre', group: 'Estrutura', w: 80, d: 80, h: 50, color: '#cfc3ae', round: true, build: (w, _d, h) => [cyl(0, 0, 0, w, h)] },
  { type: 'esfera', name: 'Esfera livre', group: 'Estrutura', w: 60, d: 60, h: 60, color: '#cfc3ae', round: true, build: (w, _d, h) => [ball(0, 0, 0, w, h)] },
  { type: 'claraboia', name: 'Claraboia', group: 'Estrutura', w: 100, d: 100, h: 14, elev: 268, color: WHITE, build: (w, d, h) => [box(-w / 2 + 3, 0, 0, 6, d, h), box(w / 2 - 3, 0, 0, 6, d, h), box(0, -d / 2 + 3, 0, w, 6, h), box(0, d / 2 - 3, 0, w, 6, h), box(0, 0, h - 3, w - 10, d - 10, 1.5, GLASS)] },

  ...([
    ['tomada', 'Tomada baixa', 'T', 30], ['tomadaMedia', 'Tomada média', 'TM', 110], ['tomadaAlta', 'Tomada alta', 'TA', 220], ['interruptor', 'Interruptor', 'S', 110], ['interruptorDuplo', 'Interruptor paralelo', 'S3', 110],
    ['internet', 'Ponto de internet', 'I', 30], ['pontoTV', 'Ponto de TV', 'TV', 110], ['quadroLuz', 'Quadro de energia', 'QD', 140], ['arPonto', 'Ponto de ar-condicionado', 'AC', 220],
    ['agua', 'Ponto de água fria', 'AF', 60], ['aguaQuente', 'Ponto de água quente', 'AQ', 60], ['esgoto', 'Ponto de esgoto', 'ES', 40], ['gas', 'Ponto de gás', 'G', 60],
  ] as const).map(([type, name, tech, elev]): CatalogItem => ({ type, name, group: 'Elétrica', w: 14, d: 4, h: tech === 'QD' ? 40 : 12, elev, color: WHITE, wall: true, tech, build: (w, d, h) => [box(0, 0, 0, w, d, h), box(0, d / 2, h * 0.3, w * 0.4, 0.6, h * 0.4, STONE)] })),
  { type: 'spot', name: 'Spot de teto', group: 'Elétrica', w: 14, d: 14, h: 5, elev: 264, color: WHITE, round: true, light: true, tech: 'L', build: (w, _d, h) => [cyl(0, 0, 0, w, h)] },
  { type: 'plafon', name: 'Plafon', group: 'Elétrica', w: 40, d: 40, h: 9, elev: 260, color: '#f7f2e2', round: true, light: true, build: (w, _d, h) => [cyl(0, 0, 0, w, h)] },
  { type: 'arandela', name: 'Arandela', group: 'Elétrica', w: 16, d: 12, h: 26, elev: 170, color: '#f2e2b8', wall: true, light: true, build: (w, d, h) => [box(0, -d / 2 + 1, h * 0.3, w * 0.6, 2, h * 0.4, DARK), cyl(0, 2, 0, w * 0.7, h)] },
  { type: 'ventilador', name: 'Ventilador de teto', group: 'Elétrica', w: 110, d: 110, h: 35, elev: 232, color: WOOD, round: true, light: true, build: (w, _d, h) => [cyl(0, 0, 0, 20, 8, '#f7f2e2'), cyl(0, 0, 8, 22, 9, DARK), cyl(0, 0, 17, 3, h - 17, DARK), box(0, 0, 11, w, 13, 1.5), box(0, 0, 11, 13, w, 1.5)] },

  { type: 'carro', name: 'Carro', group: 'Externo', w: 180, d: 430, h: 148, color: '#8e2f35', build: (w, d, h) => [
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => box(i * (w / 2 - 10), j * d * 0.31, 0, 20, 62, 62, '#1d1f21')),
    box(0, 0, 26, w, d, h * 0.38), box(0, 15, 26 + h * 0.38, w * 0.86, d * 0.5, h * 0.36, '#2c3a45'), box(0, 15, h - 13, w * 0.8, d * 0.4, 6)] },
  { type: 'arvore', name: 'Árvore', group: 'Externo', w: 260, d: 260, h: 420, color: LEAF, round: true, build: (w, _d, h) => [cyl(0, 0, 0, 24, h * 0.5, '#7a5a3f'), ball(0, 0, h * 0.32, w, h * 0.6), ball(w * 0.12, -w * 0.1, h * 0.55, w * 0.7, h * 0.45, '#639757')] },
  { type: 'arbusto', name: 'Arbusto', group: 'Externo', w: 80, d: 80, h: 70, color: '#5b8b52', round: true, build: (w, _d, h) => [ball(0, 0, -h * 0.15, w, h * 1.15)] },
  { type: 'piscina', name: 'Piscina', group: 'Externo', w: 600, d: 300, h: 12, color: '#d9d5cb', under: true, build: (w, d, h) => [box(0, 0, 0, w, d, h), box(0, 0, h, w - 50, d - 50, 0.8, '#4fb0c6')] },
  { type: 'churrasqueira', name: 'Churrasqueira', group: 'Externo', w: 90, d: 65, h: 220, color: '#a9573f', wall: true, build: (w, d, h) => [box(0, 0, 0, w, d, h * 0.38), box(-w / 2 + 6, 0, h * 0.38, 12, d, h * 0.24), box(w / 2 - 6, 0, h * 0.38, 12, d, h * 0.24), box(0, -d / 2 + 5, h * 0.38, w, 10, h * 0.24, '#3a2f2b'), box(0, 0, h * 0.62, w, d, h * 0.1), box(0, -d * 0.12, h * 0.72, w * 0.5, d * 0.5, h * 0.28)] },
  { type: 'mesaExt', name: 'Mesa de jardim', group: 'Externo', w: 110, d: 110, h: 74, color: WHITE, round: true, build: (w, _d, h) => [cyl(0, 0, 0, w * 0.5, 3), cyl(0, 0, 3, 7, h - 6), cyl(0, 0, h - 4, w, 4)] },
  { type: 'pinheiro', name: 'Pinheiro', group: 'Externo', w: 200, d: 200, h: 500, color: '#3f6b48', round: true, build: (w, _d, h) => [cyl(0, 0, 0, 20, h * 0.2, '#7a5a3f'), ...[0, 1, 2, 3].map((i) => ({ ...cyl(0, 0, h * (0.14 + i * 0.2), w * (1 - i * 0.22), h * 0.28), s: 'cone' as const }))] },
  { type: 'palmeira', name: 'Palmeira', group: 'Externo', w: 280, d: 280, h: 550, color: '#5b8b52', round: true, build: (w, _d, h) => [cyl(0, 0, 0, 22, h * 0.9, '#9a7b57'), ...[0, 45, 90, 135].map((r) => ({ ...box(0, 0, h * 0.88, w, 30, 5), r })), ball(0, 0, h * 0.86, 60, h * 0.12)] },
  { type: 'canteiro', name: 'Canteiro de flores', group: 'Externo', w: 200, d: 60, h: 45, color: '#a9573f', build: (w, d, h) => [box(0, 0, 0, w, d, h * 0.45), box(0, 0, h * 0.45, w - 8, d - 8, 2, '#6b4a33'), ...Array.from({ length: 7 }, (_, i) => ball(-w / 2 + (w / 7) * (i + 0.5), i % 2 ? 8 : -8, h * 0.45, w / 8, h * 0.5, [LEAF, '#d98ba0', '#e8c04a'][i % 3]))] },
  { type: 'espreguicadeira', name: 'Espreguiçadeira', group: 'Externo', w: 65, d: 190, h: 70, color: WHITE, build: (w, d, h) => [...legs(w, d, 28, 5, WOOD), box(0, 20, 28, w, d - 50, 8), box(0, -d / 2 + 24, 30, w, 12, h - 30)] },
  { type: 'guardaSol', name: 'Guarda-sol', group: 'Externo', w: 250, d: 250, h: 240, color: '#c98b6b', round: true, build: (w, _d, h) => [cyl(0, 0, 0, 45, 6, STONE), cyl(0, 0, 6, 4, h - 10, WOOD), { ...cyl(0, 0, h - 50, w, 50), s: 'cone' }] },
  { type: 'pergolado', name: 'Pergolado', group: 'Externo', w: 300, d: 300, h: 250, color: WOOD, build: (w, d, h) => [...legs(w, d, h - 16, 14, 'c', 0), box(0, -d / 2 + 7, h - 16, w, 8, 16), box(0, d / 2 - 7, h - 16, w, 8, 16), ...Array.from({ length: 9 }, (_, i) => box(-w / 2 + (w / 9) * (i + 0.5), 0, h - 4, 6, d + 20, 10))] },
  { type: 'bancoJardim', name: 'Banco de jardim', group: 'Externo', w: 150, d: 55, h: 80, color: WOOD, build: (w, d, h) => [...legs(w, d, 40, 6, DARK), box(0, 0, 40, w, d, 5), box(0, -d / 2 + 3, 48, w, 5, h - 48)] },
  { type: 'jacuzzi', name: 'Banheira externa', group: 'Externo', w: 200, d: 200, h: 85, color: WOOD, build: (w, d, h) => [box(0, 0, 0, w, d, h - 5), box(0, 0, h - 5, w, d, 5, WHITE), box(0, 0, h, w - 40, d - 40, 0.8, '#4fb0c6')] },
  { type: 'balanco', name: 'Balanço infantil', group: 'Externo', w: 220, d: 140, h: 210, color: '#c98f3c', build: (w, d, h) => [...legs(w, d, h, 8, WOOD, 0), box(0, 0, h - 8, w, 8, 8, WOOD), ...[-1, 1].flatMap((k) => [box(k * w * 0.2, 0, 45, 40, 18, 3), box(k * w * 0.2 - 18, 0, 48, 1.5, 1.5, h - 54, METAL), box(k * w * 0.2 + 18, 0, 48, 1.5, 1.5, h - 54, METAL)])] },
  { type: 'poste', name: 'Poste de jardim', group: 'Externo', w: 25, d: 25, h: 220, color: '#f2e2b8', round: true, light: true, build: (w, _d, h) => [cyl(0, 0, 0, w, 4, DARK), cyl(0, 0, 4, 6, h - 30, DARK), ball(0, 0, h - 28, w, 28)] },
  { type: 'moto', name: 'Moto', group: 'Externo', w: 75, d: 200, h: 110, color: '#1f2224', build: (w, d, h) => [box(0, -d * 0.34, 0, 14, 60, 60, '#1d1f21'), box(0, d * 0.34, 0, 14, 60, 60, '#1d1f21'), box(0, 0, 35, 30, d * 0.6, 40), box(0, d * 0.12, 75, 26, 70, 8, DARK), box(0, -d * 0.25, h - 14, w, 5, 5, METAL)] },
  { type: 'bicicleta', name: 'Bicicleta', group: 'Externo', w: 60, d: 170, h: 100, color: '#8e2f35', build: (w, d, h) => [box(0, -d * 0.3, 0, 4, 64, 64, DARK), box(0, d * 0.3, 0, 4, 64, 64, DARK), box(0, 0, 45, 5, d * 0.6, 6), box(0, d * 0.12, h - 14, 14, 26, 6, DARK), box(0, -d * 0.24, h - 6, w, 4, 4, METAL)] },
  { type: 'casinhaPet', name: 'Casinha de cachorro', group: 'Externo', w: 80, d: 90, h: 80, color: '#c9a77f', build: (w, d, h) => [box(0, 0, 0, w, d, h * 0.65), { ...box(0, 0, h * 0.65, w + 10, d + 10, h * 0.35, '#8e2f35'), s: 'cone' }, box(0, d / 2, 0, w * 0.4, 1.5, h * 0.45, DARK)] },
];

const byType = new Map(CATALOG.map((c) => [c.type, c]));
/** Modelo 3D trazido pela pessoa: na planta é uma caixa; no 3D entra o arquivo. */
const OWN: CatalogItem = { type: 'modelo', name: 'Modelo próprio', group: 'Decoração', w: 100, d: 100, h: 100, color: '#cfc3ae', build: (w, d, h) => [box(0, 0, 0, w, d, h)] };
/** Módulo de cozinha planejada: quem desenha é model/kitchen, conforme `mod`. */
const PLANNED: CatalogItem = { type: 'planejado', name: 'Módulo planejado', group: 'Cozinha', w: 60, d: 60, h: 90, color: '#e8e4da', wall: true, build: (w, d, h) => buildModule({ kind: 'porta' }, w, d, h) };
export const itemDef = (type: string) => (type === 'modelo' ? OWN : type === 'planejado' ? PLANNED : byType.get(type)) ?? CATALOG[0];
export const nameOf = (i: Pick<Item, 'type' | 'label' | 'mod'>) => i.label || (i.mod ? MODS[i.mod.kind].name : itemDef(i.type).name);

/** Peças de um móvel já no tamanho dele. Usado na planta e no 3D. */
export function partsOf(i: Pick<Item, 'type' | 'w' | 'd' | 'h' | 'flip' | 'mod'>): Part[] {
  const def = itemDef(i.type);
  let parts = i.mod ? buildModule(i.mod, i.w, i.d, i.h) : def.build(i.w, i.d, i.h);
  if (i.flip) parts = parts.map((p) => ({ ...p, x: -p.x, r: p.r && -p.r }));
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
  celeiro: { name: 'Porta de celeiro', width: 90, height: 210, sill: 0 },
  sanfonada: { name: 'Porta sanfonada', width: 80, height: 210, sill: 0 },
  arco: { name: 'Vão em arco', width: 120, height: 220, sill: 0 },
  janela: { name: 'Janela', width: 150, height: 110, sill: 100 },
  basculante: { name: 'Janela pequena', width: 60, height: 60, sill: 150 },
  veneziana: { name: 'Janela veneziana', width: 120, height: 120, sill: 95 },
  fixa: { name: 'Vidro fixo', width: 180, height: 220, sill: 10 },
  redonda: { name: 'Janela redonda', width: 70, height: 70, sill: 130 },
};
/** Aberturas com folha que pode ser vista aberta ou fechada. */
export const OPENS: OpeningKind[] = ['porta', 'portaDupla', 'correr', 'garagem', 'celeiro', 'sanfonada'];

export const FLOORS: Record<FloorMaterial, { name: string; color: string }> = {
  madeira: { name: 'Madeira clara', color: '#d3b48c' },
  madeiraEscura: { name: 'Madeira escura', color: '#8a6244' },
  porcelanato: { name: 'Porcelanato', color: '#e3e1db' },
  ladrilho: { name: 'Ladrilho', color: '#dfe6e8' },
  marmore: { name: 'Mármore', color: '#eeeeec' },
  cimento: { name: 'Cimento', color: '#b5b7b6' },
  carpete: { name: 'Carpete', color: '#b9ad9d' },
  grama: { name: 'Grama', color: '#86a868' },
  espinha: { name: 'Madeira espinha de peixe', color: '#c39a6b' },
  hexagonal: { name: 'Hexagonal', color: '#d5dad8' },
  xadrez: { name: 'Xadrez', color: '#e9e8e3' },
  granito: { name: 'Granito', color: '#8c8f91' },
  pedra: { name: 'Pedra', color: '#a8a296' },
  tijolo: { name: 'Tijolinho', color: '#b0694f' },
  deck: { name: 'Deck', color: '#a47a52' },
  areia: { name: 'Areia', color: '#dccba4' },
};
export const WALL_TEX: Record<WallMaterial, string> = { tijolo: 'Tijolinho', azulejo: 'Azulejo', ripado: 'Ripado', listras: 'Papel listrado', pedra: 'Pedra', cimento: 'Cimento queimado' };

export const AREAS: Record<AreaKind, { name: string; color: string; floor?: FloorMaterial; h: number }> = {
  grama: { name: 'Gramado', color: '#86a868', floor: 'grama', h: 2 },
  deck: { name: 'Deck', color: '#a47a52', floor: 'deck', h: 12 },
  pedra: { name: 'Caminho de pedra', color: '#a8a296', floor: 'pedra', h: 4 },
  cimento: { name: 'Calçada ou garagem', color: '#b5b7b6', floor: 'cimento', h: 4 },
  areia: { name: 'Areia', color: '#dccba4', floor: 'areia', h: 3 },
  terra: { name: 'Canteiro', color: '#7a5a3f', h: 8 },
  agua: { name: 'Piscina', color: '#4fb0c6', h: 5 },
  laje: { name: 'Tablado ou plataforma', color: '#cfc3ae', h: 20 },
  vao: { name: 'Abertura na laje', color: '#ffffff', h: 0 },
  lote: { name: 'Limite do lote', color: '#b3372f', h: 0 },
  marca: { name: 'Área marcada', color: '#f2b632', h: 0 },
};
export const LINES: Record<LineKind, { name: string; color: string; w: number; h: number }> = {
  linha: { name: 'Linha', color: '#1b2733', w: 2, h: 0 },
  tracejada: { name: 'Linha tracejada', color: '#1b2733', w: 2, h: 0 },
  muro: { name: 'Muro', color: '#d9d5cb', w: 15, h: 220 },
  cerca: { name: 'Cerca de madeira', color: '#a9794f', w: 6, h: 120 },
  guardaCorpo: { name: 'Guarda-corpo', color: '#8d9499', w: 5, h: 105 },
  cercaViva: { name: 'Cerca viva', color: '#4f7f4a', w: 50, h: 130 },
  seta: { name: 'Seta', color: '#b3372f', w: 4, h: 0 },
};
export const ROOF_COLORS = ['#a9573f', '#8a4636', '#6b4a33', '#59646e', '#33383d', '#cfc3ae', '#7f9a86'];

export const WALL_COLORS = ['#f4f1ea', '#ffffff', '#e3ddcf', '#d9c3a5', '#c98b6b', '#e8c7bd', '#b9cbb5', '#7f9a86', '#c2d3de', '#6f8ea6', '#d8d4e2', '#55585c'];
const COLOR_NAMES: Record<string, string> = { '#f4f1ea': 'gelo', '#ffffff': 'branca', '#e3ddcf': 'areia', '#d9c3a5': 'palha', '#c98b6b': 'terracota', '#e8c7bd': 'rosada', '#b9cbb5': 'verde claro', '#7f9a86': 'verde', '#c2d3de': 'azul claro', '#6f8ea6': 'azul', '#d8d4e2': 'lilás', '#55585c': 'grafite' };
export const colorName = (c: string) => COLOR_NAMES[c] ?? `cor ${c}`;
export const ITEM_COLORS = ['#f3f3f0', '#cfc3ae', '#dcd3c4', '#a9794f', '#6b4a33', '#33383d', '#7d94a8', '#2f5d73', '#c98f3c', '#a9573f', '#8e2f35', '#5b8b52'];
