/**
 * De que a parede é feita: quanto cada material aguenta, pesa e custa.
 * Blocos de concreto e cerâmicos seguem os valores de projeto da NBR 16868-1 (prisma por classe de bloco) e os pesos da NBR 6120.
 * Onde `sure` é falso, não há tabela aberta para conferir e o valor é uma aproximação cautelosa.
 */
import type { Project, StructOpts, Wall, WallMade } from './types';

export interface Made {
  name: string;
  /** Uma linha para a tela. */
  text: string;
  /** Sustenta laje sem ajuda. Os outros só fecham o vão. */
  holds: boolean;
  /** De alvenaria: com colunas e cinta de concreto, a parede faz parte da estrutura mesmo sendo de vedação. */
  masonry?: boolean;
  /** Resistência do bloco (fbk) e do prisma (fpk), em MPa. A primeira é a de partida. */
  grades?: [number, number][];
  /** Prisma ou valor equivalente quando não há classes. */
  fpk?: number;
  /** Larguras em que a peça existe, em cm, e quanto o revestimento acrescenta. */
  sizes?: number[]; skin: number;
  /** Espessura mínima com andar em cima e só com cobertura, a máxima, e quantas vezes ela cabe na altura. */
  min: [number, number]; most: number; slim: number;
  /** Peso em kN/m² da peça de largura `c`, sem revestimento. */
  weight: (c: number) => number;
  /** Preço do m² pronto dos dois lados, em São Paulo, para a peça de largura `c`. */
  price: (c: number) => number;
  sure: boolean;
}
const table = (rows: [number, number][]) => (c: number) => {
  const k = Math.min(rows.length - 1, Math.max(1, rows.findIndex(([x]) => x >= c) === -1 ? rows.length - 1 : rows.findIndex(([x]) => x >= c))), [a, p] = rows[k - 1], [b, q] = rows[k];
  return Math.max(0.2, p + ((q - p) * (c - a)) / (b - a));
};
/** Reboco dos dois lados, por m². */
const PLASTER = 135;
const near = (osso: number, ref: number) => (c: number) => PLASTER + osso * (c / ref) ** 0.8;
const BLOCKS = [9, 11.5, 14, 19];

export const MADES: Record<WallMade, Made> = {
  concreto: { name: 'Bloco de concreto estrutural', text: 'Feito para sustentar a casa. O de 4 MPa é o mais comum em casas e sobrados.', holds: true, masonry: true, grades: [[4, 3.2], [3, 2.4], [6, 4.5], [8, 6], [12, 8.4]], sizes: BLOCKS, skin: 1, min: [14, 11.5], most: 20, slim: 24, weight: table([[9, 1.1], [11.5, 1.3], [14, 2], [19, 2.7]]), price: near(135, 14), sure: true },
  ceramico: { name: 'Bloco cerâmico estrutural', text: 'De barro, com furos na vertical. Mais leve que o de concreto.', holds: true, masonry: true, grades: [[6, 3], [12, 5.4]], sizes: BLOCKS, skin: 1, min: [14, 11.5], most: 20, slim: 24, weight: table([[9, 1.1], [11.5, 1.4], [14, 1.7], [19, 2.3]]), price: near(126, 14), sure: true },
  macico: { name: 'Tijolo maciço', text: 'O tijolinho de barro sem furos.', holds: true, masonry: true, fpk: 1.2, sizes: [9, 11.5, 14, 19, 29, 39], skin: 1, min: [14, 11.5], most: 40, slim: 24, weight: table([[9, 1.6], [11.5, 2.1], [14, 2.5], [19, 3.4]]), price: near(166, 10), sure: false },
  soloCimento: { name: 'Tijolo ecológico (solo-cimento)', text: 'Prensado, sem queima, encaixado e deixado à vista.', holds: true, masonry: true, fpk: 1.14, sizes: [12.5, 15, 25, 30], skin: 0, min: [14, 11.5], most: 30, slim: 24, weight: (c) => 0.15 * c, price: (c) => 25 + 151 * (c / 12.5) ** 0.8, sure: false },
  moldada: { name: 'Parede de concreto moldada no local', text: 'Concreto de 25 MPa com tela de aço, feito em fôrma.', holds: true, skin: 0, min: [10, 10], most: 30, slim: 34, weight: (c) => 0.25 * c, price: (c) => 130 + 11 * c, sure: true },
  steelFrame: { name: 'Steel frame', text: 'Perfis de aço leves a cada 40 cm, fechados com placas.', holds: true, fpk: 1.2, skin: 0, min: [9, 9], most: 25, slim: 32, weight: () => 0.6, price: () => 350, sure: false },
  woodFrame: { name: 'Wood frame', text: 'Montantes de madeira tratada, fechados com placas.', holds: true, fpk: 0.64, skin: 0, min: [9, 9], most: 25, slim: 32, weight: () => 0.6, price: () => 330, sure: false },
  taipa: { name: 'Taipa de pilão', text: 'Terra socada. Precisa ser grossa, com 30 cm ou mais.', holds: true, fpk: 0.8, skin: 0, min: [30, 30], most: 60, slim: 16, weight: (c) => 0.2 * c, price: (c) => 350 * (c / 35) ** 0.8, sure: false },
  adobe: { name: 'Adobe', text: 'Tijolo de terra crua. Precisa ser grosso, com 25 cm ou mais.', holds: true, masonry: true, fpk: 0.48, skin: 0, min: [25, 25], most: 60, slim: 16, weight: (c) => 0.16 * c, price: (c) => PLASTER + 130 * (c / 25) ** 0.8, sure: false },
  baiano: { name: 'Tijolo baiano (vedação)', text: 'O tijolo de furos deitados. Só fecha a parede. Quem sustenta são colunas e vigas.', holds: false, masonry: true, sizes: BLOCKS, skin: 1, min: [9, 9], most: 20, slim: 30, weight: table([[9, 0.7], [11.5, 0.9], [14, 1.1], [19, 1.4]]), price: (c) => 205 + 3 * c, sure: true },
  concretoVedacao: { name: 'Bloco de concreto de vedação', text: 'Parece com o estrutural, mas só fecha a parede. Quem sustenta são colunas e vigas.', holds: false, masonry: true, sizes: BLOCKS, skin: 1, min: [9, 9], most: 20, slim: 30, weight: table([[6.5, 1], [9, 1.1], [11.5, 1.3], [14, 1.4], [19, 1.8]]), price: near(112, 14), sure: true },
  celular: { name: 'Concreto celular (vedação)', text: 'Bloco leve, bom contra calor. Aqui conta só como vedação.', holds: false, masonry: true, sizes: [7.5, 10, 12.5, 15, 17.5, 20], skin: 1, min: [9, 9], most: 21, slim: 30, weight: (c) => 0.06 * c, price: near(123, 10), sure: true },
  drywall: { name: 'Drywall', text: 'Placas de gesso para dividir ambientes por dentro. Não sustenta laje.', holds: false, skin: 0, min: [7, 7], most: 20, slim: 40, weight: () => 0.4, price: () => 100, sure: true },
};
export const MADE_KEYS = Object.keys(MADES) as WallMade[];

type Of = Pick<Wall, 'thickness' | 'made' | 'fbk'>;
export const madeOf = (w: Of): Made | undefined => (w.made ? MADES[w.made] : undefined);
export const gradeOf = (w: Of) => { const g = madeOf(w)?.grades; return g ? g.find(([k]) => k === w.fbk) ?? g[0] : undefined; };
/** Largura da peça que cabe na parede. O reboco não sustenta. */
export const coreOf = (w: Of) => madeOf(w)?.sizes?.filter((s) => s <= w.thickness + 0.01).at(-1) ?? w.thickness;
/** "Bloco de concreto estrutural de 4 MPa". */
export const madeName = (w: Of) => { const m = madeOf(w), g = gradeOf(w); return m ? `${m.name}${g ? ` de ${g[0]} MPa` : ''}` : 'Bloco comum'; };

/**
 * Tensão de uso (kN/m²) que a parede costuma aguentar, já com a altura.
 * Alvenaria, NBR 16868-1: fk = 0,7 fpk, dividido por 2,0 do material e 1,4 das cargas, vezes 1 − (altura / 40 espessuras)³.
 * Sem material escolhido, vale bloco comum: 4 MPa com metade no prisma.
 */
export function stress(w: Of, height: number, thick: number) {
  if (w.made === 'moldada') {
    // NBR 16055, concreto de 25 MPa, sem contar a tela de aço.
    const slim = (height * Math.sqrt(12)) / thick, k1 = Math.max(1, slim / 35), k2 = Math.max(0, (slim - 86) / 120), fcd = 25000 / 1.68;
    return Math.min((0.85 * fcd) / (k1 * (1 + 3 * k2 * (2 - k2))), 0.643 * 0.85 * fcd, (0.85 * fcd) / 1.643) / 1.4;
  }
  const fpk = gradeOf(w)?.[1] ?? madeOf(w)?.fpk ?? 2;
  return ((fpk * 1000 * 0.7) / 2 / 1.4) * Math.max(0.15, 1 - (height / thick / 40) ** 3);
}
/** Peso em kN/m², com o revestimento. */
export function madeWeight(w: Of) {
  const m = madeOf(w);
  if (!m) return (w.thickness / 100) * 14 + 0.8;
  const c = coreOf(w);
  return m.weight(c) + (m.skin ? 0.19 * Math.max(2, w.thickness - c) : 0);
}
/** Espessuras maiores em que a parede pode ser feita, com o revestimento. */
export function thicker(w: Of, most: number) {
  const m = madeOf(w), top = m?.most ?? most;
  if (m?.sizes) return m.sizes.map((s) => s + m.skin).filter((t) => t > w.thickness && t <= top + 0.01);
  const from = Math.floor(w.thickness / 5) * 5 + 5;
  return Array.from({ length: Math.max(0, Math.floor((top - from) / 5) + 1) }, (_, k) => from + 5 * k);
}
/** Blocos do mesmo tipo mais resistentes que o da parede. */
export const stronger = (w: Of) => { const now = gradeOf(w)?.[0] ?? Infinity; return (madeOf(w)?.grades ?? []).map(([k]) => k).filter((k) => k > now).sort((a, b) => a - b); };

/** Passa o material da casa para as paredes que não têm um próprio. */
export function withMade(p: Project, o: Pick<StructOpts, 'made' | 'fbk'> | undefined = p.struct): Project {
  if (!o?.made) return p;
  return { ...p, floors: p.floors.map((f) => ({ ...f, walls: f.walls.map((w) => (w.made || w.glass || w.cobogo ? w : { ...w, made: o.made, fbk: o.fbk })) })) };
}
