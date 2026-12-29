/** Estimativa de custo: junta as quantidades da planta com os preços de partida e separa obra de decoração. */
import type { Budget, Project } from './types';
import { quantities, builtArea, type Row } from './report';
import { LEVELS, STATES, type Side } from './prices';

/** Quanto a estimativa pode errar para cada lado. */
export const MARGIN = 0.2;
export const BUDGET = { uf: 'SP', level: 'medio', work: 'nova' } as const satisfies Budget;

/** `price` já traz o estado e o padrão; `typed` diz que foi a pessoa que digitou. */
export interface Cost extends Row { price: number; sum: number; typed: boolean; /** Lado que o app escolheu. */ home: Side }
export interface Estimate { rows: Cost[]; obra: number; decor: number; total: number; built: number; state: { name: string; m2: number } }

const ORDER = ['Fundação e estrutura', 'Paredes', 'Cobertura', 'Telhado', 'Instalações', 'Portas e janelas', 'Revestimentos', 'Pintura'];
const at = (g: string) => (ORDER.indexOf(g) + 1 || 99);

export function budget(p: Project): Estimate {
  const o = { ...BUDGET, ...p.budget }, state = STATES[o.uf] ?? STATES.SP, level = LEVELS[o.level] ?? LEVELS.medio, place = state.m2 / STATES.SP.m2;
  const { items, works } = quantities(p);
  const rows = [...works, ...items].map((r): Cost => {
    const side: Side = o.side?.[r.key] ?? r.side, typed = p.prices?.[r.key];
    // O estado muda o preço da obra. Móvel comprado pronto custa parecido no país todo.
    const guess = r.guess * level[r.cut] * (r.side === 'obra' ? place : 1), round = guess >= 1000 ? 10 : guess >= 100 ? 1 : 0.5;
    const price = typed ?? Math.round(guess / round) * round;
    return { ...r, side, price, sum: side === 'fora' ? 0 : r.qty * price, typed: typed !== undefined, home: r.side };
  }).sort((a, b) => at(a.group) - at(b.group) || a.group.localeCompare(b.group));
  const sum = (s: Side) => rows.reduce((t, r) => t + (r.side === s ? r.sum : 0), 0), obra = sum('obra'), decor = sum('decor');
  return { rows, obra, decor, total: obra + decor, built: builtArea(p).reduce((s, v) => s + v, 0), state };
}
