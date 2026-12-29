/**
 * Acessórios dos carros: bagageiro de teto e suportes de bicicleta no teto e na traseira.
 * As peças entram em `partsOf` por cima das do carro, então aparecem na planta, no 3D e no passeio.
 */
import type { Gear, Item } from './types';
import { bike, box, cyl, rep, shift, tilted, tubeX, tubeY, METAL, type Part } from './catalog/parts';

/** Onde fica o teto e a traseira de cada veículo, com ele no tamanho w × d × h. */
interface Fit {
  /** Lado da traseira: -1 = fundo do desenho. */
  rear: 1 | -1;
  /** Quanto o para-choque fica para dentro da medida. */
  inset?: number;
  /** Teto: centro (y), topo (z), largura e comprimento; `drop` é o tamanho extra dos pés em teto curvo. */
  roof?: (w: number, d: number, h: number) => { y: number; z: number; w: number; d: number; drop?: number };
}
const FITS: Record<string, Fit> = {
  carro: { rear: 1, roof: (w, d, h) => ({ y: 15, z: h - 7, w: w * 0.8, d: d * 0.4 }) },
  carroHatch: { rear: -1, roof: (w, d, h) => ({ y: -d * 0.13, z: h, w: w - 20, d: d * 0.5 }) },
  carroSuv: { rear: -1, roof: (w, d, h) => ({ y: -d * 0.11, z: h, w: w - 18, d: d * 0.6 }) },
  picape: { rear: -1, roof: (w, d, h) => ({ y: d * 0.02, z: h, w: w - 16, d: d * 0.32 }) },
  van: { rear: -1, roof: (w, d, h) => ({ y: -d * 0.06, z: h, w: w - 10, d: d * 0.8 }) },
  carroFusca: { rear: -1, roof: (w, d, h) => ({ y: -d * 0.06, z: h, w: w * 0.74, d: d * 0.34, drop: h * 0.12 }) },
  carroEletrico: { rear: -1, roof: (w, d, h) => ({ y: -d * 0.12, z: h * 0.86, w: w - 18, d: d * 0.5 }) },
  carroConversivel: { rear: -1 },
  trailer: { rear: -1, inset: 16 },
  motorhome: { rear: -1 },
};
export const GEARED = Object.keys(FITS);

export const RACKS = { nenhum: 'Sem', aberto: 'Aberto', malas: 'Com malas', bau: 'Baú' } as const;
/** Cores próprias, para a pessoa trocar cada uma em "Cor de cada parte". */
export const GEAR_COLORS: Record<string, string> = { '#2a2d31': 'Bagageiro e suportes', '#2f7fb1': 'Bicicleta 1', '#e2703a': 'Bicicleta 2', '#4f9a5b': 'Bicicleta 3', '#d9b13b': 'Bicicleta 4', '#9a5fa8': 'Bicicleta 5', '#c9485b': 'Bicicleta 6', '#8a5a3c': 'Mala marrom', '#3f6f7d': 'Mala azul', '#b8a37e': 'Mala clara' };
const [RACK, B1, B2, B3, B4, B5, B6, BAG1, BAG2, BAG3] = Object.keys(GEAR_COLORS);
const BIKES = [B1, B2, B3, B4, B5, B6];
const LANE = 38, WIDE = 74, STEP = 25, FIRST = 30;

/** O que este veículo aceita, com o tamanho e o bagageiro que ele tem agora. */
export function gearFit(i: Pick<Item, 'type' | 'w' | 'd' | 'h' | 'gear' | 'asset'>): { roof: boolean; roofBikes: number; rearBikes: number } | null {
  const f = i.asset ? undefined : FITS[i.type];
  if (!f) return null;
  const top = f.roof?.(i.w, i.d, i.h);
  return { roof: !!top, roofBikes: top ? Math.min(3, Math.max(0, Math.floor((top.w - (i.gear?.rack ? WIDE : 0) + 1) / LANE))) : 0, rearBikes: 3 };
}

/** Uma bicicleta de pé, com o quadro na cor dada. `back` vira a frente para o outro lado. */
const cycle = (c: string, back: boolean): Part[] => bike(44, 165, 98).map((p) => ({ ...p, c: p.c === 'c' ? c : p.c, ...(back ? { x: -p.x, y: -p.y, r: (p.r ?? 0) + 180 } : {}) }));
/** Um quarto de volta no piso, com a inclinação de cada peça junto. */
const across = (parts: Part[]): Part[] => parts.map((p) => ({ ...p, x: -p.y, y: p.x, r: (p.r ?? 0) + 90 }));

function luggage(x: number, y: number, z: number, w: number, d: number, kind: NonNullable<Gear['rack']>): Part[] {
  if (kind === 'bau') return [
    box(x, y, z, w - 6, d * 0.9, 20, RACK), box(x, y, z + 20, w - 8, d * 0.88, 1.5, METAL), box(x, y, z + 21.5, w - 6, d * 0.9, 10, RACK), box(x, y - d * 0.02, z + 31.5, w - 16, d * 0.78, 5, RACK),
    box(x + w / 2 - 2.5, y, z + 17, 1.5, 12, 6, METAL),
  ];
  const n = Math.max(4, Math.round(d / 18));
  return [
    ...[-1, 1].flatMap((k) => [tubeY(x + k * (w / 2 - 2), y, z, d, 3, RACK), tubeY(x + k * (w / 2 - 2), y, z + 13, d, 3, RACK), tubeX(x, y + k * (d / 2 - 1.5), z + 13, w - 3, 3, RACK)]),
    ...[-1, 1].flatMap((k) => [-1, 0, 1].map((j) => cyl(x + k * (w / 2 - 2), y + j * (d / 2 - 2), z, 2.6, 15, RACK))),
    ...rep(n, (k) => box(x, y - d / 2 + (d / n) * (k + 0.5), z + 0.5, w - 4, 3, 2, RACK)),
    ...(kind === 'malas' ? [
      box(x, y - d * 0.27, z + 2.5, w - 14, d * 0.36, 25, BAG1), box(x, y - d * 0.27, z + 27.5, 20, 4, 3, METAL),
      box(x - w * 0.02, y + d * 0.12, z + 2.5, w - 18, d * 0.32, 20, BAG2), { ...tubeX(x, y + d * 0.38, z + 2.5, w - 16, Math.min(26, d * 0.18), BAG3) },
    ] : []),
  ];
}

function onRoof(g: Gear, top: ReturnType<NonNullable<Fit['roof']>>, max: number): Part[] {
  const n = g.roof === undefined ? 0 : Math.min(g.roof, max), lanes = g.roof === undefined || !max ? 0 : Math.max(1, n);
  if (!g.rack && !lanes) return [];
  const { y, z } = top, foot = top.drop ?? 0, gap = Math.min(top.d * 0.36, 46), up = z + 7;
  // Sem bicicletas o bagageiro usa a largura toda; com elas, divide o teto.
  const rackW = g.rack ? (lanes ? WIDE : Math.min(top.w - 10, 112)) : 0, all = rackW + lanes * LANE, x0 = -all / 2;
  const out: Part[] = [-1, 1].flatMap((k) => [box(0, y + k * gap, z + 4, top.w, 5, 3, METAL), ...[-1, 1].map((j) => box(j * (top.w / 2 - 6), y + k * gap, z - foot, 7, 9, 4 + foot, RACK))]);
  if (g.rack) out.push(...luggage(x0 + rackW / 2, y, up, rackW, Math.min(top.d * 0.96, 190), g.rack));
  for (let k = 0; k < lanes; k++) {
    const x = x0 + rackW + LANE * (k + 0.5);
    out.push(box(x, y, up, 9, 140, 3, RACK), ...[-1, 1].map((j) => box(x, y + j * 51, up + 3, 12, 16, 3, RACK)));
    if (k < n) out.push(...shift(cycle(BIKES[k], k % 2 === 1), x, y, up + 2), tilted(box(x + 7, y - 12, up + 2, 2.5, 2.5, 50, METAL), k % 2 ? 14 : -14));
  }
  return out;
}

function onRear(n: number, f: Fit, d: number): Part[] {
  const s = f.rear, y0 = s * (d / 2 - (f.inset ?? 0)), lanes = Math.max(2, n), z = 44, end = FIRST + STEP * (lanes - 1) + 12;
  const at = (v: number) => y0 + s * v;
  return [
    box(0, at(end / 2 - 6), z - 8, 9, end + 12, 7, RACK),
    // Mastro que segura os quadros.
    box(0, at(10), z - 4, 7, 6, 78, RACK), tubeX(0, at(10), z + 70, 54, 5, RACK),
    ...rep(lanes, (k) => [box(0, at(FIRST + k * STEP), z, 142, 9, 3, RACK), ...[-1, 1].map((j) => box(j * 50, at(FIRST + k * STEP), z + 3, 16, 12, 3, RACK))]),
    ...[-1, 1].map((k) => box(k * 34, at(end / 2 + 4), z - 3, 5, end - 6, 3, RACK)),
    // Placa e lanternas: as do carro ficam tapadas pelas bicicletas.
    box(0, at(end + 1), z - 10, 120, 3, 12, RACK), box(0, at(end + 3), z - 9, 40, 1.4, 10, '#f3f3f0'), ...[-1, 1].map((k) => box(k * 48, at(end + 3), z - 9, 18, 1.6, 9, '#b3372f')),
    ...rep(n, (k) => [...shift(across(cycle(BIKES[3 + k], k % 2 === 1)), 0, at(FIRST + k * STEP), z + 2), box((k % 2 ? 1 : -1) * 9, at(10 + (FIRST - 10 + k * STEP) / 2), z + 66 - k * 7, 2.5, FIRST - 10 + k * STEP, 2.5, METAL)]),
  ];
}

export function gearParts(i: Pick<Item, 'type' | 'w' | 'd' | 'h' | 'gear' | 'asset'>): Part[] {
  const f = i.gear && FITS[i.type], fit = f && gearFit(i);
  if (!i.gear || !f || !fit) return [];
  const top = f.roof?.(i.w, i.d, i.h);
  return [...(top ? onRoof(i.gear, top, fit.roofBikes) : []), ...(i.gear.rear === undefined ? [] : onRear(Math.min(i.gear.rear, fit.rearBikes), f, i.d))];
}

/** Medida do carro com os acessórios: altura total, comprimento total e quanto o centro anda (y). */
export function gearSize(i: Pick<Item, 'type' | 'w' | 'd' | 'h' | 'gear' | 'asset'>): { h: number; d: number; dy: number } {
  const f = FITS[i.type], h = Math.max(i.h, ...gearParts(i).filter((p) => !p.tilt).map((p) => p.z + p.h));
  const more = f && !i.asset && i.gear?.rear !== undefined ? FIRST + STEP * (Math.max(2, Math.min(3, i.gear.rear)) - 1) + 16 - (f.inset ?? 0) : 0;
  return { h, d: i.d + more, dy: more ? (f.rear * more) / 2 : 0 };
}
