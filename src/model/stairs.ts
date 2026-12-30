/**
 * Medidas das escadas: quantos degraus cabem na altura e na extensão, onde fica cada um e se a escada é confortável.
 * Referências: NBR 9050 e NBR 9077 (espelho de 16 a 18 cm; pisada de 28 a 32 cm; duas vezes o espelho mais a pisada
 * entre 63 e 65 cm; patamar a cada 3,20 m de subida; nas curvas, pisada medida a 55 cm da borda de dentro).
 * Só contas, sem depender do catálogo, porque o catálogo desenha as escadas com elas. Tudo em cm.
 */
import type { Pt } from './types';

export const RISER = [16, 18] as const, TREAD = [28, 32] as const, BLONDEL = [63, 65] as const;
/** Altura livre sobre os degraus e largura de passagem mínima. */
export const HEAD = 210, PASS = 80;
/** Subida máxima sem patamar. */
const RUN = 320;
/** Distância da borda de dentro em que se pisa nas curvas. */
const WALK = 55;
type Kind = 'reta' | 'l' | 'u' | 'leque' | 'caracol' | 'curva';
const KIND: Record<string, Kind> = {
  escada: 'reta', escadaFlutuante: 'reta', escadaCorrimao: 'reta', escadaVidro: 'reta', escadaMetalica: 'reta', escadaArmario: 'reta', escadaEstante: 'reta', escadaCabos: 'reta',
  escadaL: 'l', escadaLFlutuante: 'l', escadaU: 'u', escadaConcretoU: 'u', escadaLeque: 'leque', escadaCaracol: 'caracol', escadaCaracolQuadrada: 'caracol', escadaCurva: 'curva',
};
/** Escadas de medida própria, íngremes por natureza: ficam fora da conta de conforto. */
const STEEP = ['escadaSantosDumont', 'escadaSotao'];
export const kindOfStair = (type: string): Kind | undefined => KIND[type];

interface Size { w: number; d: number; h: number }
/** Degrau de cima para baixo na planta. Nos retos, w × d; nos girados, w é o comprimento a partir do eixo e r o giro. */
export interface Tread { x: number; y: number; w: number; d: number; top: number; r?: number }
export interface Stair {
  kind: Kind;
  /** Espelhos: um a mais que as pisadas, porque o último sobe direto para o piso de cima. */
  n: number;
  /** Altura do espelho e profundidade da menor pisada. */
  e: number; p: number;
  /** Largura de passagem. */
  pass: number;
  /** Largura do lanço (retas) ou raio de dentro (curvas). */
  t: number;
  /** Degraus no primeiro lanço, na virada e no segundo. */
  a: number; turn: number; b: number;
  /** Giro total em radianos. */
  sweep: number;
}

/** Espelhos possíveis para a altura, do menor número para o maior. */
function counts(h: number): number[] {
  const lo = Math.max(2, Math.ceil(h / RISER[1] - 0.01)), hi = Math.floor(h / RISER[0] + 0.01);
  return hi >= lo ? Array.from({ length: hi - lo + 1 }, (_, k) => lo + k) : [Math.max(2, Math.round(h / 17))];
}
/** Pisada que combina com o espelho. */
const ideal = (e: number) => Math.min(TREAD[1], Math.max(TREAD[0], 63.5 - 2 * e));
const POST = 7;

function lay(kind: Kind, type: string, { w, d, h }: Size, n: number): Stair {
  const e = h / n, m = n - 1, s = { kind, n, e, p: d / m, pass: w, t: w, a: m, turn: 0, b: 0, sweep: 0 };
  if (kind === 'reta') return s;
  if (kind === 'l' || kind === 'leque') {
    const turn = kind === 'l' ? 1 : 3, t = Math.max(20, Math.min(90, w - 25, d - 25)), run = d - t, side = w - t, k = Math.max(2, m - turn);
    const a = Math.min(k - 1, Math.max(1, Math.round((k * run) / (run + side)))), b = k - a;
    return { ...s, t, pass: t, a, b, turn, p: Math.min(run / a, side / b, turn > 1 ? ((Math.PI / 2) * WALK) / turn : 999) };
  }
  if (kind === 'u') {
    const t = type === 'escadaU' ? Math.min(95, w / 2 - 4) : w * 0.47, k = Math.max(2, m - 1), b = Math.ceil(k / 2);
    return { ...s, t, pass: t, a: k - b, b, turn: 1, p: Math.max(1, d - t) / b };
  }
  if (kind === 'curva') {
    const r = w * 0.22, out = w * 0.48;
    return { ...s, t: r, pass: out - r, sweep: Math.PI, p: (Math.PI * Math.min(r + WALK, out - 20)) / m };
  }
  // Caracol: gira o quanto for preciso para a pisada ficar boa, sem bater a cabeça na volta de cima.
  const R = Math.min(w, d) / 2, r = Math.min(POST + WALK, R * 0.8), sweep = Math.min((m * ideal(e)) / r, (m * 2 * Math.PI * e) / (HEAD + 10));
  return { ...s, t: POST, pass: R - POST, sweep, p: (sweep * r) / m };
}

/** Distribui os degraus pela altura e pela extensão. Entre as contas possíveis fica a mais confortável. */
export function stair(type: string, size: Size): Stair | null {
  const kind = KIND[type];
  if (!kind) return null;
  const miss = (s: Stair) => Math.abs(2 * s.e + s.p - 63.5);
  return counts(size.h).map((n) => lay(kind, type, size, n)).reduce((a, b) => (miss(b) < miss(a) - 1e-6 ? b : a));
}

/** Lugar de cada pisada. A escada sobe da frente (+y) para o fundo. */
export function treads(type: string, size: Size): Tread[] {
  const s = stair(type, size);
  if (!s) return [];
  const { w, d } = size, { t, a, b, e } = s, list = <T>(n: number, f: (k: number) => T) => Array.from({ length: n }, (_, k) => f(k));
  if (s.kind === 'reta') return list(a, (k) => ({ x: 0, y: d / 2 - (d / a) * (k + 0.5), w, d: d / a, top: e * (k + 1) }));
  if (s.kind === 'l') {
    const p = (d - t) / a, q = (w - t) / b;
    return [...list(a, (k) => ({ x: -w / 2 + t / 2, y: d / 2 - p * (k + 0.5), w: t, d: p, top: e * (k + 1) })), { x: -w / 2 + t / 2, y: -d / 2 + t / 2, w: t, d: t, top: e * (a + 1) },
      ...list(b, (k) => ({ x: -w / 2 + t + q * (k + 0.5), y: -d / 2 + t / 2, w: q, d: t, top: e * (a + 2 + k) }))];
  }
  if (s.kind === 'u') {
    // O segundo lanço chega na frente; o primeiro, quando tem um degrau a menos, começa um pouco para dentro.
    const p = (d - t) / b, back = -d / 2 + t;
    return [...list(a, (k) => ({ x: -w / 2 + t / 2, y: back + p * (a - k - 0.5), w: t, d: p, top: e * (k + 1) })), { x: 0, y: -d / 2 + t / 2, w, d: t, top: e * (a + 1) },
      ...list(b, (k) => ({ x: w / 2 - t / 2, y: back + p * (k + 0.5), w: t, d: p, top: e * (a + 2 + k) }))];
  }
  if (s.kind === 'leque') {
    const p = (d - t) / a, q = (w - t) / b;
    return [...list(a, (k) => ({ x: w / 2 - t / 2, y: d / 2 - p * (k + 0.5), w: t, d: p, top: e * (k + 1) })),
      ...list(3, (k) => { const g = ((k + 0.5) * Math.PI) / 6, len = k === 1 ? t * 1.1 : t * 0.98; return { x: w / 2 - t + (Math.cos(g) * len) / 2, y: -d / 2 + t - (Math.sin(g) * len) / 2, w: len, d: t * 0.5, top: e * (a + 1 + k), r: (-g * 180) / Math.PI }; }),
      ...list(b, (k) => ({ x: w / 2 - t - q * (k + 0.5), y: -d / 2 + t / 2, w: q, d: t, top: e * (a + 4 + k) }))];
  }
  const step = s.sweep / (s.n - 1), curve = s.kind === 'curva';
  return list(s.n - 1, (k) => {
    const g = (k + 0.5) * step, c = Math.cos(g), n = Math.sin(g);
    if (curve) { const r0 = w * 0.22, r1 = w * 0.48; return { x: (c * (r0 + r1)) / 2, y: (n * (r0 + r1)) / 2 - w * 0.24, w: r1 - r0, d: step * r1 * 1.02, top: e * (k + 1), r: (g * 180) / Math.PI }; }
    const len = (w / 2) * (type === 'escadaCaracolQuadrada' ? 0.87 / Math.max(Math.abs(c), Math.abs(n)) : 0.98);
    return { x: (c * len) / 2, y: (n * len) / 2, w: len, d: step * w * 0.45, top: e * (k + 1), r: (g * 180) / Math.PI };
  });
}

/**
 * Contorno do furo na laje de cima, no desenho da escada (sem girar nem espelhar): só a parte em que a laje
 * deixaria menos de 2,10 m livres sobre o degrau. `room` é a altura do pé da escada até a laje. Nulo quando não precisa.
 */
export function opening(type: string, size: Size, room: number): Pt[] | null {
  const { w, d, h } = size, free = room - HEAD, X = w / 2, Y = d / 2, rect = (y: number): Pt[] => [{ x: -X, y: -Y }, { x: X, y: -Y }, { x: X, y }, { x: -X, y }];
  const s = stair(type, size);
  if (!s) return STEEP.includes(type) ? rect(Math.min(Y, Y - (d * Math.max(0, free)) / h)) : rect(Y);
  const first = treads(type, size).findIndex((k) => k.top > free + 0.01), { t, a, b } = s;
  if (first < 0) return null;
  if (s.kind === 'reta') return rect(Y - (d / a) * first);
  if (s.kind === 'l' || s.kind === 'leque') {
    // Desenhado com a virada à esquerda; o leque é o mesmo, ao contrário.
    const g = s.kind === 'l' ? 1 : -1, y = Y - ((d - t) / a) * Math.min(first, a), over = first - a - s.turn, x = over > 0 ? -X + t + ((w - t) / b) * over : -X;
    const l = first < a ? [{ x: -X, y: -Y }, { x: X, y: -Y }, { x: X, y: -Y + t }, { x: -X + t, y: -Y + t }, { x: -X + t, y }, { x: -X, y }] : [{ x, y: -Y }, { x: X, y: -Y }, { x: X, y: -Y + t }, { x, y: -Y + t }];
    return g > 0 ? l : l.map((p) => ({ x: -p.x, y: p.y })).reverse();
  }
  if (s.kind === 'u') {
    const p = (d - t) / b, back = -Y + t, y = back + p * Math.max(0, a - first), over = first - a - 1;
    if (over > 0) return [{ x: X - t, y: back + p * over }, { x: X, y: back + p * over }, { x: X, y: Y }, { x: X - t, y: Y }];
    return [{ x: -X, y: -Y }, { x: X, y: -Y }, { x: X, y: Y }, { x: -X + t, y: Y }, { x: -X + t, y }, { x: -X, y }];
  }
  const step = s.sweep / (s.n - 1), g0 = first * step, arc = Math.min(2 * Math.PI, s.sweep - g0), n = Math.max(2, Math.ceil(arc / 0.13)), at = (g: number, r: number, y = 0): Pt => ({ x: Math.cos(g) * r, y: Math.sin(g) * r + y });
  if (s.kind === 'curva') return [...Array.from({ length: n + 1 }, (_, k) => at(g0 + (arc * k) / n, w * 0.48, -w * 0.24)), ...Array.from({ length: n + 1 }, (_, k) => at(g0 + (arc * (n - k)) / n, w * 0.22, -w * 0.24))];
  const edge = (g: number) => (type === 'escadaCaracolQuadrada' ? X / Math.max(Math.abs(Math.cos(g)), Math.abs(Math.sin(g))) : X);
  const rim = Array.from({ length: n + 1 }, (_, k) => at(g0 + (arc * k) / n, edge(g0 + (arc * k) / n)));
  return arc > 2 * Math.PI - 0.01 ? rim.slice(1) : [{ x: 0, y: 0 }, ...rim];
}

/** Tamanho que deixa a escada certa para subir `h`, mantendo o formato dela. */
export function rightSize(type: string, size: Size, h: number): Size {
  const kind = KIND[type];
  if (!kind) return { ...size, h };
  const n = counts(h)[0], e = h / n, p = ideal(e), up = (v: number) => Math.ceil(v - 0.01), w = Math.max(PASS, size.w);
  if (kind === 'reta') return { w, d: up((n - 1) * p), h };
  if (kind === 'l' || kind === 'leque') {
    const turn = kind === 'l' ? 1 : 3, k = Math.max(2, n - 1 - turn), run = Math.max(1, size.d - 90), side = Math.max(1, size.w - 90), a = Math.min(k - 1, Math.max(1, Math.round((k * run) / (run + side))));
    return { w: up(90 + (k - a) * p), d: up(90 + a * p), h };
  }
  if (kind === 'u') { const wide = Math.max(type === 'escadaU' ? 2 * PASS + 8 : PASS / 0.47, size.w), t = type === 'escadaU' ? Math.min(95, wide / 2 - 4) : wide * 0.47; return { w: up(wide), d: up(t + Math.ceil(Math.max(2, n - 2) / 2) * p), h }; }
  if (kind === 'curva') { const s = up(Math.max(PASS / 0.26, (((n - 1) * p) / Math.PI - WALK) / 0.22)); return { w: s, d: s, h }; }
  const s = Math.max(2 * (PASS + POST), size.w); return { w: s, d: s, h };
}

/** Espessura do que fica pendurado abaixo da pisada, nas escadas vazadas. Vigas e longarinas contam. */
const THIN: Record<string, number> = { escadaFlutuante: 7, escadaLFlutuante: 7, escadaCabos: 6, escadaCaracol: 4, escadaCaracolQuadrada: 5, escadaVidro: 30, escadaMetalica: 30 };
/** Dá para usar o espaço embaixo dela? */
export const isOpenStair = (type: string) => type in THIN || type === 'escadaConcretoU';
/** Altura livre embaixo de cada degrau, na ordem da subida. Zero onde a escada é cheia até o chão. */
export function undersides(type: string, size: Size): number[] {
  const s = stair(type, size);
  return treads(type, size).map((t, k) => (type === 'escadaConcretoU' ? (k < s!.a ? 0 : t.top - (k === s!.a ? 14 : s!.e + 8)) : type in THIN ? Math.max(0, t.top - THIN[type]) : 0));
}

const cm = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} cm`, m = (v: number) => `${(v / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`;
export interface StairCheck { s: Stair; /** O que está fora da medida, em frases. */ wrong: string[]; /** Cuidado que não é erro de medida. */ note?: string }
/** Confere a escada com a altura que ela precisa vencer. */
export function checkStair(type: string, size: Size, rise: number): StairCheck | null {
  const s = stair(type, size);
  if (!s) return null;
  const wrong: string[] = [], sum = 2 * s.e + s.p, off = (v: number, [lo, hi]: readonly [number, number], by: number) => v < lo - by || v > hi + by;
  if (Math.abs(size.h - rise) > 1) wrong.push(`Ela sobe ${m(size.h)}, mas até o piso de cima são ${m(rise)}.`);
  if (off(s.e, RISER, 0.05)) wrong.push(`Cada degrau tem ${cm(s.e)} de altura, e o certo é de ${RISER[0]} a ${RISER[1]} cm.`);
  if (off(s.p, TREAD, 0.1)) wrong.push(`Cada pisada tem ${cm(s.p)}, e o certo é de ${TREAD[0]} a ${TREAD[1]} cm.`);
  else if (off(sum, BLONDEL, 0.2)) wrong.push(`Dois degraus de altura mais uma pisada somam ${cm(sum)}, e o confortável é de ${BLONDEL[0]} a ${BLONDEL[1]} cm.`);
  if (s.pass < PASS - 0.5) wrong.push(`A passagem tem ${cm(s.pass)} de largura, e o mínimo é ${PASS} cm.`);
  if (s.kind === 'reta' && size.h > RUN) wrong.push(`Acima de ${m(RUN)} de subida, a escada precisa de um patamar. Troque por uma em L ou em U.`);
  return { s, wrong, note: s.kind === 'leque' || s.kind === 'caracol' ? 'Nas curvas, os degraus ficam estreitos por dentro. Confira se a sua prefeitura aceita este modelo como escada principal.' : undefined };
}
