import type { Group } from '../catalog';

/** Peça de um móvel. x/y é o centro (fundo do móvel em -y), z é a base. Cor 'c' = cor escolhida pelo usuário. */
export interface Part {
  s: 'caixa' | 'cilindro' | 'esfera' | 'cone' | 'rampa' | 'cupula' | 'taca' | 'tuboX' | 'tuboY';
  x: number; y: number; z: number;
  w: number; d: number; h: number;
  c: string;
  /** Giro da peça em torno do próprio centro, em graus. */
  r?: number;
  /** Inclinação em graus pelo centro da peça. Positivo leva o topo para a frente. */
  tilt?: number;
  /** Papel da peça na versão esculpida do 3D: mancha só pinta, olho e pena têm forma própria, 'nada' some e 'fora' não se junta ao corpo. */
  as?: 'mancha' | 'olho' | 'placa' | 'asa' | 'pena' | 'barbatana' | 'leque' | 'orelha' | 'bico' | 'fora' | 'nada';
}

export type Build = (w: number, d: number, h: number) => Part[];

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
  /** Outra aba em que o item também aparece. */
  also?: Group;
  /** Outros nomes que a busca aceita. */
  tags?: string;
  build: Build;
}

export const box = (x: number, y: number, z: number, w: number, d: number, h: number, c = 'c'): Part => ({ s: 'caixa', x, y, z, w, d, h, c });
export const cyl = (x: number, y: number, z: number, w: number, h: number, c = 'c', d = w): Part => ({ s: 'cilindro', x, y, z, w, d, h, c });
export const ball = (x: number, y: number, z: number, w: number, h: number, c = 'c', d = w): Part => ({ s: 'esfera', x, y, z, w, d, h, c });

/** Cone com a ponta para cima. */
export const cone = (x: number, y: number, z: number, w: number, h: number, c = 'c', d = w): Part => ({ s: 'cone', x, y, z, w, d, h, c });
/** Mais estreito em cima, como uma cúpula de abajur. */
export const shade = (x: number, y: number, z: number, w: number, h: number, c = 'c', d = w): Part => ({ s: 'cupula', x, y, z, w, d, h, c });
/** Mais estreito embaixo, como um vaso ou uma tigela. */
export const cup = (x: number, y: number, z: number, w: number, h: number, c = 'c', d = w): Part => ({ s: 'taca', x, y, z, w, d, h, c });
/** Cilindro deitado ao longo da largura (X) ou do fundo (Y). */
export const tubeX = (x: number, y: number, z: number, len: number, dia: number, c = 'c'): Part => ({ s: 'tuboX', x, y, z, w: len, d: dia, h: dia, c });
export const tubeY = (x: number, y: number, z: number, len: number, dia: number, c = 'c'): Part => ({ s: 'tuboY', x, y, z, w: dia, d: len, h: dia, c });
export const tilted = (p: Part, tilt: number): Part => ({ ...p, tilt });
/** Inclina um conjunto inteiro em volta do ponto (y, z), como um quadro apoiado no cavalete. */
export const lean = (parts: Part[], y: number, z: number, deg: number): Part[] => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return parts.map((p) => { const v = p.y - y, u = p.z + p.h / 2 - z; return { ...p, y: y + v * c + u * s, z: z + u * c - v * s - p.h / 2, tilt: (p.tilt ?? 0) + deg }; }); };
/** Repete n peças; k vai de 0 a n - 1. */
export const rep = (n: number, f: (k: number) => Part | Part[]): Part[] => Array.from({ length: n }, (_, k) => f(k)).flat();
/** Leva um conjunto de peças para outro ponto. */
export const shift = (parts: Part[], x: number, y: number, z = 0): Part[] => parts.map((p) => ({ ...p, x: p.x + x, y: p.y + y, z: p.z + z }));
/** Pontos em volta de um círculo de raio r. */
export const around = (n: number, r: number, f: (x: number, y: number, k: number) => Part | Part[]): Part[] =>
  rep(n, (k) => f(Math.cos((k / n) * 2 * Math.PI) * r, Math.sin((k / n) * 2 * Math.PI) * r, k));

export const WOOD = '#a9794f', DARK = '#33383d', METAL = '#b9c0c5', WHITE = '#f3f3f0', STONE = '#4a4d50', GLASS = '#bcdbe6', LEAF = '#4f7f4a', LEAF2 = '#639757', MIRROR = '#c9dbe3', BLACK = '#26292c', WATER = '#4fb0c6', CREAM = '#f2e2b8', DIRT = '#5b4636', BRICK = '#a9573f';

export const legs = (w: number, d: number, h: number, t: number, c = 'c', m = 4): Part[] =>
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => box(i * (w / 2 - t / 2 - m), j * (d / 2 - t / 2 - m), 0, t, t, h, c));

export const sofa = (seats: number): Build => (w, d, h) => {
  const arm = Math.min(18, w * 0.12), back = d * 0.24, sw = (w - 2 * arm) / seats;
  return [
    box(0, 0, 6, w, d, h * 0.3),
    box(0, -d / 2 + back / 2, 6, w, back, h - 6),
    box(-w / 2 + arm / 2, 0, 6, arm, d, h * 0.62), box(w / 2 - arm / 2, 0, 6, arm, d, h * 0.62),
    ...Array.from({ length: seats }, (_, i) => box(-w / 2 + arm + sw * (i + 0.5), back / 2, 6 + h * 0.3, sw - 2, d - back - 2, h * 0.17)),
    ...Array.from({ length: seats }, (_, i) => box(-w / 2 + arm + sw * (i + 0.5), -d / 2 + back + 5, 6 + h * 0.45, sw - 5, 11, h * 0.4)),
  ];
};

export const bed = (pillows: number): Build => (w, d, h) => {
  const pw = (w - 14) / pillows;
  return [
    box(0, -d / 2 + 3, 0, w, 6, h, WOOD),
    box(0, 3, 0, w, d - 6, h * 0.28, WOOD),
    box(0, 1, h * 0.28, w - 4, d - 14, h * 0.24, WHITE),
    box(0, d * 0.13, h * 0.3, w, d * 0.72, h * 0.25),
    ...Array.from({ length: pillows }, (_, i) => box(-w / 2 + 7 + pw * (i + 0.5), -d / 2 + 30, h * 0.52, pw - 6, 38, 11, '#ffffff')),
  ];
};

export const chair: Build = (w, d, h) => [
  ...legs(w, d, h * 0.48, 4, WOOD, 1),
  box(0, 0, h * 0.48, w, d, 5),
  box(0, -d / 2 + 2, h * 0.53, w, 4, h * 0.47),
];

export const place = (parts: Part[], x: number, y: number, turn: 0 | 90 | 180 | 270): Part[] => parts.map((p) => {
  const [c, s] = { 0: [1, 0], 90: [0, 1], 180: [-1, 0], 270: [0, -1] }[turn];
  const side = turn === 90 || turn === 270;
  return { ...p, s: side && p.s === 'tuboX' ? 'tuboY' : side && p.s === 'tuboY' ? 'tuboX' : p.s, x: x + p.x * c - p.y * s, y: y + p.x * s + p.y * c, w: side ? p.d : p.w, d: side ? p.w : p.d };
});

export const dining = (perSide: number, ends: boolean): Build => (w, d, h) => {
  const tw = ends ? w - 60 : w, td = d - 70;
  const seat = chair(44, 44, 88);
  const spots = Array.from({ length: perSide }, (_, i) => -tw / 2 + (tw / perSide) * (i + 0.5));
  return [
    ...legs(tw, td, h - 4, 7, WOOD), box(0, 0, h - 4, tw, td, 4),
    ...spots.flatMap((x) => [...place(seat, x, -d / 2 + 24, 0), ...place(seat, x, d / 2 - 24, 180)]),
    ...(ends ? [...place(seat, -w / 2 + 24, 0, 270), ...place(seat, w / 2 - 24, 0, 90)] : []),
  ];
};

export const doorsFront = (w: number, d: number, z: number, h: number, n: number, knob = METAL): Part[] =>
  Array.from({ length: n }, (_, i) => {
    const dw = w / n, x = -w / 2 + dw * (i + 0.5);
    return [box(x, d / 2, z + 1, dw - 1.5, 2, h - 2), box(x + (i % 2 ? -1 : 1) * (dw / 2 - 5), d / 2 + 2, z + h / 2 - 8, 1.5, 2, 16, knob)];
  }).flat();

export const drawers = (n: number): Build => (w, d, h) => [
  box(0, -1, 0, w, d - 2, h),
  ...Array.from({ length: n }, (_, i) => [
    box(0, d / 2 - 1, 3 + ((h - 5) / n) * i, w - 4, 2, (h - 5) / n - 2),
    box(0, d / 2 + 0.5, 3 + ((h - 5) / n) * (i + 0.5), Math.min(20, w * 0.3), 2, 1.5, METAL),
  ]).flat(),
];

export const counter = (sink: boolean): Build => (w, d, h) => [
  box(0, -2, 0, w - 2, d - 8, 10, DARK), box(0, -1, 10, w, d - 4, h - 14),
  ...doorsFront(w, d - 5, 12, h - 18, Math.max(1, Math.round(w / 45))),
  box(0, 0, h - 4, w, d, 4, STONE),
  ...(sink ? [box(0, 2, h - 0.5, Math.min(50, w * 0.6), d * 0.6, 1, METAL), cyl(0, -d / 2 + 9, h, 3, 24, METAL), box(0, -d / 2 + 16, h + 22, 2.5, 16, 2.5, METAL)] : []),
];

/** Caixa com portas na frente. */
export const cabinet = (n: number, foot = 0): Build => (w, d, h) => [
  box(0, -1, foot, w, d - 2, h - foot), ...doorsFront(w, d - 2, foot + 1, h - foot - 2, n), ...(foot ? legs(w, d, foot, 4, DARK) : []),
];
/** Laterais, fundo e n vãos de prateleira. */
export const shelves = (n: number, back = true): Build => (w, d, h) => [
  box(-w / 2 + 1.5, 0, 0, 3, d, h), box(w / 2 - 1.5, 0, 0, 3, d, h), ...(back ? [box(0, -d / 2 + 1, 0, w - 6, 2, h)] : []),
  ...rep(n + 1, (k) => box(0, 0, ((h - 3) / n) * k, w - 6, d, 3)),
];
const SPINES = ['#8c3b3b', '#2f5d73', '#d3b25a', '#59705a', '#e4e0d6'];
/** Fileira de livros a partir de x, sobre a altura z. */
export const books = (x: number, y: number, z: number, n: number, d = 16, tall = 24): Part[] => rep(Math.max(0, Math.floor(n)), (k) => box(x + k * 5, y, z, 4.4, d, tall * (0.76 + ((k * 7) % 6) * 0.04), SPINES[(k * 3 + Math.floor(z)) % 5]));
export const table = (t = 5, leg = 6, c = 'c'): Build => (w, d, h) => [...legs(w, d, h - t, leg, c, 3), box(0, 0, h - t, w, d, t)];
/** Moldura: quatro ripas de largura s em volta de um retângulo em pé. */
export const rim = (w: number, h: number, s: number, d: number, c = 'c', y = 0): Part[] => [
  box(-w / 2 + s / 2, y, 0, s, d, h, c), box(w / 2 - s / 2, y, 0, s, d, h, c), box(0, y, 0, w - 2 * s, d, s, c), box(0, y, h - s, w - 2 * s, d, s, c),
];
/** Portas de vidro com moldura, na frente de um móvel. */
export const glassDoors = (w: number, y: number, z: number, h: number, n: number, c = 'c'): Part[] => rep(n, (k) => shift([...rim(w / n - 1, h, 4, 2, c), box(0, 0, 4, w / n - 9, 1, h - 8, GLASS), box((k % 2 ? -1 : 1) * (w / n / 2 - 3), 1.5, h / 2 - 6, 1.5, 2, 12, METAL)], -w / 2 + (w / n) * (k + 0.5), y, z));
export const tap = (x: number, y: number, z: number, h = 18, c = METAL): Part[] => [cyl(x, y, z, 3, h, c), box(x, y + 6, z + h - 2.5, 2.5, 13, 2.5, c)];
/** Roda em pé, apoiada no chão. */
export const wheel = (x: number, y: number, dia: number, thick: number): Part[] => [tubeX(x, y, 0, thick, dia, '#1d1f21'), tubeX(x, y, dia * 0.225, thick + 1, dia * 0.55, METAL)];
/** Folhagem em volta de um ponto. */
export const bush = (x: number, y: number, z: number, w: number, h: number): Part[] => [ball(x, y, z, w * 0.8, h * 0.8, LEAF), ball(x + w * 0.16, y + w * 0.12, z + h * 0.25, w * 0.62, h * 0.7, LEAF2), ball(x - w * 0.18, y - w * 0.1, z + h * 0.2, w * 0.6, h * 0.65, LEAF)];

/** Fileira de botões ou bocais na frente de um aparelho. */
export const knobs = (n: number, w: number, y: number, z: number, dia: number, c = METAL): Part[] => rep(n, (k) => tubeY(-w / 2 + (w / n) * (k + 0.5), y, z, 2, dia, c));
/** Xícara com asa. */
export const mug = (x: number, y: number, z: number, c = WHITE): Part[] => [cyl(x, y, z, 7.5, 7, c), box(x + 5, y, z + 1.6, 3, 1.4, 4, c)];

type More = Partial<Pick<CatalogItem, 'elev' | 'wall' | 'under' | 'round' | 'light' | 'stairs' | 'tech' | 'tags' | 'also' | 'group'>>;
/** Atalho para escrever um item do catálogo em uma linha. */
export const into = (group: Group) => (type: string, name: string, w: number, d: number, h: number, color: string, build: Build, more: More = {}): CatalogItem =>
  ({ type, name, group, w, d, h, color, build, ...more });

/** Bicicleta de pé, com a frente em -y. */
export const bike: Build = (w, d, h) => [...[-1, 1].flatMap((k) => [tubeX(0, k * d * 0.3, 0, 4, 66, '#1d1f21'), tubeX(0, k * d * 0.3, 5, 4.6, 56, '#dfe3e6')]), box(0, 0, 54, 4, d * 0.42, 4), tilted(box(0, -d * 0.02, 28, 4, 4, h - 44), -20), tilted(box(0, -d * 0.25, 30, 4, 4, h - 36), 12), tilted(box(0, -d * 0.1, 42, 4, d * 0.36, 4), -28), box(0, d * 0.16, 32, 4, d * 0.3, 4), tubeX(0, 0, 22, 16, 14, METAL), box(0, d * 0.1, h - 16, 13, 26, 6, DARK), tubeX(0, -d * 0.22, h - 5, w, 4, DARK)];
