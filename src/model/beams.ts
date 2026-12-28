/** Vigas e pilares da simulação estrutural: quais objetos contam e quanto cada um costuma aguentar. */
import type { Item } from './types';

export const PILLARS = ['coluna', 'pilar', 'colunaGrega', 'pilarMetalico', 'pilarMadeira'];
export const BEAMS = ['vigaConcreto', 'vigaMadeira', 'vigaMetalica', 'trelica'];
/** Concreto de 25 MPa, já com a margem de projeto, em kN/m². */
export const FCD = 25000 / 1.4;

/** Vão dividido pela altura que se usa para começar um projeto. */
export const slenderness = (type: string) => (type === 'vigaConcreto' ? 12 : type === 'vigaMadeira' ? 15 : 20);
/** Peso próprio, em kN por metro. */
export const beamWeight = (i: Pick<Item, 'type' | 'd' | 'h'>) => (i.type === 'vigaConcreto' ? (i.d * i.h * 25) / 1e4 : i.type === 'vigaMadeira' ? (i.d * i.h * 8) / 1e4 : 0.4);
/** Momento de uso (kNm) que a viga costuma aguentar. */
function strength({ type, d, h }: Pick<Item, 'type' | 'd' | 'h'>) {
  const b = d / 100, H = h / 100;
  if (type === 'vigaConcreto') return (0.2 * b * Math.max(0.05, H - 0.04) ** 2 * FCD) / 1.4;
  if (type === 'vigaMadeira') return ((b * H * H) / 6) * 9000;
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
