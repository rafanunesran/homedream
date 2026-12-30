/** Vigas e pilares da simulação estrutural: quais objetos contam e quanto cada um costuma aguentar. */
import { itemDef } from './catalog';
import { fitStair } from './stairwell';
import type { Floor, Item } from './types';

export const PILLARS = ['coluna', 'pilar', 'colunaGrega', 'pilarMetalico', 'pilarMadeira'];
export const BEAMS = ['viga', 'vigaConcreto', 'vigaMadeira', 'vigaTronco', 'vigaMetalica', 'trelica'];
/** A viga simples do catálogo, sem material no nome, conta como de concreto. */
export const inConcrete = (type: string) => type === 'viga' || type === 'vigaConcreto';
const inWood = (type: string) => type === 'vigaMadeira' || type === 'vigaTronco';
/** O alto da viga encosta na laje. Mais baixa ou mais alta que isso, ela não segura nada. */
export const touches = (i: Pick<Item, 'elev' | 'h'>, f: Floor) => i.elev + i.h >= f.height - 25 && i.elev < f.height;
/** Pilar que pode segurar a laje: do chão, e não marcado como só enfeite. */
export const hopeful = (i: Item) => !i.hidden && i.bearing !== false && PILLARS.includes(i.type) && i.elev < 30;
export const reaches = (i: Item, f: Floor) => i.elev + i.h >= f.height - 15;
/** Põe a viga encostada na laje e o pilar do chão ao teto. A escada chega ao piso de cima com os degraus certos. */
export function fitHeight(i: Item, f: Floor) {
  if (BEAMS.includes(i.type)) i.elev = Math.max(0, f.height - i.h);
  else if (PILLARS.includes(i.type) && i.elev < 30) i.h = f.height - i.elev;
  else fitStair(i, f);
}
/** Concreto de 25 MPa, já com a margem de projeto, em kN/m². */
export const FCD = 25000 / 1.4;

/** Vão dividido pela altura que se usa para começar um projeto. */
export const slenderness = (type: string) => (inConcrete(type) ? 12 : inWood(type) ? 15 : 20);
/** Peso próprio, em kN por metro. */
export const beamWeight = (i: Pick<Item, 'type' | 'd' | 'h'>) => (inConcrete(i.type) ? (i.d * i.h * 25) / 1e4 : inWood(i.type) ? (i.d * i.h * 8) / 1e4 : 0.4);
/** Momento de uso (kNm) que a viga costuma aguentar. */
function strength({ type, d, h }: Pick<Item, 'type' | 'd' | 'h'>) {
  const b = d / 100, H = h / 100;
  if (inConcrete(type)) return (0.2 * b * Math.max(0.05, H - 0.04) ** 2 * FCD) / 1.4;
  if (type === 'vigaMadeira') return ((b * H * H) / 6) * 9000;
  if (type === 'vigaTronco') return ((Math.PI * Math.min(b, H) ** 3) / 32) * 9000;
  // Perfil de aço: duas abas de 1 cm. A treliça tem abas menores.
  return b * (type === 'trelica' ? 0.005 : 0.01) * H * 150e3;
}
/** Esforço dividido pelo usual: 1 é o limite. `moment` em kNm e vão em `w`. */
export const beamUse = (i: Pick<Item, 'type' | 'w' | 'd' | 'h'>, moment: number) => Math.max(i.w / i.h / slenderness(i.type), moment / strength(i));
/** Peso de uso (kN) que o pilar costuma aguentar. */
export function pillarCap(i: Pick<Item, 'type' | 'w' | 'd'>, height: number) {
  const A = (i.w * i.d) / 1e4, slim = height / Math.min(i.w, i.d);
  // Metálico: conta só o aço das abas, perto de 10% da caixa.
  return (i.type === 'pilarMetalico' ? 12e3 : i.type === 'pilarMadeira' ? 5e3 : 7e3) * A * Math.max(0.15, 1 - (slim / 45) ** 2);
}

const STEP = 5;
/** Aumenta o pilar até aguentar o peso, em passos de 5 cm. Diz se conseguiu. */
export function growPillar(i: Item, height: number, load: number): boolean {
  const round = itemDef(i.type).round;
  if (i.type !== 'pilarMetalico' && i.type !== 'pilarMadeira') { i.w = Math.max(19, i.w); i.d = Math.max(19, i.d); }
  for (let k = 0; k < 20 && load > 0.95 * pillarCap(i, height); k++) { if (i.w > i.d * 1.5 || round) i.d = Math.min(60, i.d + STEP); else i.w = Math.min(80, i.w + STEP); if (round) i.w = i.d; }
  return load <= pillarCap(i, height);
}
/** Menor viga do mesmo tipo que aguenta o momento, com até `room` de altura e `wide` de largura. */
export function growBeam(i: Item, moment: number, room: number, wide: number): { d: number; h: number } | null {
  for (const d of [i.d, 20, 25, 30].filter((k, j) => k >= i.d && (!j || k <= wide))) for (let h = Math.ceil(i.h / STEP) * STEP; h <= room; h += STEP) if (beamUse({ ...i, d, h }, moment * 1.05) <= 0.95) return { d, h };
  return null;
}
