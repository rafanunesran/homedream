/** Tipos de telhado: nome, material, preço e a forma dos que vão além das águas simples. */
import type { Roof, RoofKind } from './types';

type P3 = [number, number, number];
/** Face do telhado. `base` traz o plano inteiro, antes do recorte: o primeiro lado corre pelo beiral. `curve` marca pedaço de uma curva. */
export interface Face3 extends Array<P3> { base?: P3[]; holes?: P3[][]; curve?: boolean }
/** Vidro, moldura e pingadeira que acompanham as paredes do telhado. */
export interface Deco { f: P3[]; m: 'vidro' | 'moldura' | 'pingadeira' }

/** `pitch` é a inclinação que combina com o tipo; `flip` diz se os dois lados (v) ou as duas pontas (u) são diferentes; `whole` cobre a casa toda com um telhado só. */
interface TypeDef { name: string; what: string; price: number; metal?: boolean; pitch?: number; max?: number; turn?: boolean; flip?: 'u' | 'v'; whole?: boolean }
export const ROOF_TYPES: Record<RoofKind, TypeDef> = {
  duas: { name: '2 águas', what: 'Telhado de telha cerâmica', price: 230, turn: true },
  quatro: { name: '4 águas', what: 'Telhado de telha cerâmica', price: 230 },
  uma: { name: '1 água', what: 'Telhado de telha cerâmica', price: 230, turn: true, flip: 'v', whole: true },
  plana: { name: 'Laje', what: 'Impermeabilização da laje de cobertura', price: 130 },
  mansarda: { name: 'Mansarda', what: 'Telhado de telha cerâmica', price: 300, turn: true },
  tres: { name: '3 águas', what: 'Telhado de telha cerâmica', price: 230, turn: true, flip: 'u' },
  desiguais: { name: '2 águas desiguais', what: 'Telhado de telha cerâmica', price: 235, turn: true, flip: 'v' },
  desencontrado: { name: 'Águas desencontradas', what: 'Telhado de telha cerâmica com faixa de janelas', price: 290, turn: true, flip: 'v' },
  cruzado: { name: 'Cruzado', what: 'Telhado de telha cerâmica', price: 255, turn: true },
  holandesa: { name: 'Holandês', what: 'Telhado de telha cerâmica', price: 250, turn: true },
  francesa: { name: 'Mansarda francesa', what: 'Telhado de telha cerâmica', price: 320 },
  borboleta: { name: 'Borboleta', what: 'Telhado metálico', price: 260, metal: true, pitch: 12, max: 35, turn: true, whole: true },
  serra: { name: 'Dente de serra', what: 'Telhado metálico com faixas de janelas', price: 320, metal: true, pitch: 25, max: 45, turn: true, flip: 'u', whole: true },
  arco: { name: 'Em arco', what: 'Telhado metálico curvo', price: 330, metal: true, turn: true, max: 45 },
  embutido: { name: 'Embutido', what: 'Telhado metálico escondido pela platibanda', price: 230, metal: true, pitch: 6, max: 15, turn: true },
};
export const ROOF_TYPE_LIST = Object.keys(ROOF_TYPES) as RoofKind[];
const TILE = '#a9573f', METAL = '#59646e', SLAB = '#cfc3ae';
const usual = (k: RoofKind) => (k === 'plana' ? SLAB : ROOF_TYPES[k].metal ? METAL : TILE);
/** O que muda junto com o tipo. A cor e a inclinação que a pessoa escolheu ficam quando combinam com o tipo novo. */
export function switchKind(old: Roof | undefined, kind: RoofKind): Partial<Roof> {
  const from = old && ROOF_TYPES[old.kind], to = ROOF_TYPES[kind], same = old && usual(old.kind) === usual(kind);
  const pitch = to.pitch ?? (from?.pitch ? 30 : Math.min(old?.pitch ?? 30, to.max ?? 60));
  return { kind, pitch: old?.kind === kind ? old.pitch : pitch, flip: old?.kind === kind ? old.flip : undefined, ...(same ? {} : { color: old && old.color !== usual(old.kind) && kind !== 'plana' && old.kind !== 'plana' ? old.color : usual(kind) }) };
}

export interface Made { top: Face3[]; gable: P3[][]; deco: Deco[]; rise: number }
/** Medidas do retângulo: `L` ao longo da cumeeira, `S` de um beiral ao outro, `o` o beiral e `k` a subida por cm. */
interface Frame { L: number; S: number; o: number; k: number; P: (u: number, z: number, v: number) => P3 }
const cutFrom = (f: P3[], base: P3[]): Face3 => Object.assign(f as Face3, { base });

/** Faixa de janelas numa parede em pé, de `a` até `b`, entre as alturas z0 e z1. `at` dá o ponto a `out` cm para fora da parede. */
function windows(a: number, b: number, z0: number, z1: number, at: (t: number, z: number, out: number) => P3): Deco[] {
  if (z1 - z0 < 18 || b - a < 60) return [];
  const n = Math.max(1, Math.round((b - a) / 140)), w = (b - a) / n, q = (s: number, e: number, l: number, h: number, out: number): P3[] => [at(s, l, out), at(e, l, out), at(e, h, out), at(s, h, out)];
  return [{ f: q(a, b, z0, z1, 1.5), m: 'moldura' }, ...Array.from({ length: n }, (_, i): Deco => ({ f: q(a + i * w + 4, a + (i + 1) * w - 4, z0 + 5, z1 - 5, 3), m: 'vidro' }))];
}

/** Forma dos tipos novos. Devolve null para os que são feitos de outro jeito. */
export function shapeOf(kind: RoofKind, { L, S, o, k, P }: Frame): Made | null {
  const top: Face3[] = [], gable: P3[][] = [], deco: Deco[] = [], e = -o * k, c = S / 2;
  if (kind === 'tres') {
    const h = c * k, m = Math.min(c, L * 0.8);
    top.push(cutFrom([P(-o, e, -o), P(L + o, e, -o), P(L + o, h, c), P(m, h, c)], [P(-o, e, -o), P(L + o, e, -o), P(L + o, h, c), P(-o, h, c)]),
      cutFrom([P(L + o, e, S + o), P(-o, e, S + o), P(m, h, c), P(L + o, h, c)], [P(L + o, e, S + o), P(-o, e, S + o), P(-o, h, c), P(L + o, h, c)]), [P(-o, e, S + o), P(-o, e, -o), P(m, h, c)]);
    gable.push([P(L, 0, 0), P(L, 0, S), P(L, h, c)]);
    // Ponta mais curta que a metade da largura: a água da ponta é mais em pé e passa um pouco acima da parede.
    const g = e + (o * (h - e)) / (m + o);
    if (g > 1) gable.push([P(0, 0, 0), P(0, 0, S), P(0, g, S - g / k), P(0, g, g / k)]);
    return { top, gable, deco, rise: h };
  }
  if (kind === 'desiguais') {
    // A água curta desce mais em pé, com beiral menor para os dois beirais ficarem na mesma altura.
    const a = S * 0.36, h = (S - a) * k, oa = (o * k) / (h / a);
    top.push([P(-o, e, -oa), P(L + o, e, -oa), P(L + o, h, a), P(-o, h, a)], [P(L + o, e, S + o), P(-o, e, S + o), P(-o, h, a), P(L + o, h, a)]);
    for (const u of [0, L]) gable.push([P(u, 0, 0), P(u, 0, S), P(u, h, a)]);
    return { top, gable, deco, rise: h };
  }
  if (kind === 'desencontrado') {
    const h = c * k, step = Math.max(60, Math.min(110, S * 0.13)), H = h + step, kf = H / c, eave = Math.min(25, o);
    top.push([P(-o, -o * k, -(o * k) / kf), P(L + o, -o * k, -(o * k) / kf), P(L + o, H + eave * kf, c + eave), P(-o, H + eave * kf, c + eave)], [P(L + o, e, S + o), P(-o, e, S + o), P(-o, h, c), P(L + o, h, c)]);
    for (const u of [0, L]) gable.push([P(u, 0, 0), P(u, 0, c), P(u, H, c)], [P(u, 0, c), P(u, 0, S), P(u, h, c)]);
    gable.push([P(0, 0, c), P(L, 0, c), P(L, H, c), P(0, H, c)]);
    deco.push(...windows(20, L - 20, h + 8, H - 6, (t, z, out) => P(t, z, c + out)));
    return { top, gable, deco, rise: H + eave * kf };
  }
  if (kind === 'cruzado') {
    // Duas empenas a mais, no meio dos lados compridos. Os rincões sobem até a cumeeira.
    const h = c * k, B = Math.min(S * 0.96, L * 0.6), u0 = (L - B) / 2, u1 = (L + B) / 2, uc = L / 2, hb = (B / 2) * k;
    for (const back of [false, true]) {
      const V = (v: number) => (back ? S - v : v), at = (u: number, z: number, v: number) => P(u, z, V(v));
      top.push(cutFrom([at(-o, e, -o), at(u0 - o, e, -o), at(uc, hb, B / 2), at(u1 + o, e, -o), at(L + o, e, -o), at(L + o, h, c), at(-o, h, c)], [at(-o, e, -o), at(L + o, e, -o), at(L + o, h, c), at(-o, h, c)]),
        cutFrom([at(u0 - o, e, -o), at(uc, hb, -o), at(uc, hb, B / 2)], [at(u0 - o, e, -o), at(u0 - o, e, B / 2), at(uc, hb, B / 2), at(uc, hb, -o)]),
        cutFrom([at(u1 + o, e, -o), at(uc, hb, B / 2), at(uc, hb, -o)], [at(u1 + o, e, -o), at(u1 + o, e, B / 2), at(uc, hb, B / 2), at(uc, hb, -o)]));
      gable.push([at(u0, 0, 0), at(u1, 0, 0), at(uc, hb, 0)]);
    }
    for (const u of [0, L]) gable.push([P(u, 0, 0), P(u, 0, S), P(u, h, c)]);
    return { top, gable, deco, rise: h };
  }
  if (kind === 'holandesa') {
    // Quatro águas embaixo e uma empena pequena em cada ponta da cumeeira.
    const m = Math.min(c, L / 2) * 0.55, h = c * k, z = m * k, out = Math.min(15, m);
    for (const [q, s] of [[(u: number, y: number, v: number) => P(u, y, v), 0], [(u: number, y: number, v: number) => P(L - u, y, S - v), 1]] as const) {
      top.push(cutFrom([q(-o, e, -o), q(L + o, e, -o), q(L - m, z, m), q(L - m + out, z, m), q(L - m + out, h, c), q(m - out, h, c), q(m - out, z, m), q(m, z, m)], [q(-o, e, -o), q(L + o, e, -o), q(L + o, h, c), q(-o, h, c)]));
      top.push([q(-o, e, S + o), q(-o, e, -o), q(m, z, m), q(m, z, S - m)]);
      const u = s ? L - m : m;
      gable.push([P(u, z, m), P(u, z, S - m), P(u, h, c)]);
    }
    return { top, gable, deco, rise: h };
  }
  if (kind === 'francesa') {
    // Beiral quase reto, água de baixo em pé e água de cima suave, nos quatro lados.
    const s = Math.min(L, S) / 2, m = s * 0.34, h1 = m * Math.max(1.7, k * 2.3), h2 = h1 + (s - m) * k * 0.5, eo = Math.min(o, 50);
    const ring = (a: number, za: number, b: number, zb: number) => {
      const tidy = (f: P3[]) => f.filter((p, i) => { const q = f[(i + 1) % f.length]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 0.5; });
      top.push(...[[P(a, za, a), P(L - a, za, a), P(L - b, zb, b), P(b, zb, b)], [P(L - a, za, a), P(L - a, za, S - a), P(L - b, zb, S - b), P(L - b, zb, b)], [P(L - a, za, S - a), P(a, za, S - a), P(b, zb, S - b), P(L - b, zb, S - b)], [P(a, za, S - a), P(a, za, a), P(b, zb, b), P(b, zb, S - b)]].map(tidy));
    };
    if (eo > 0.5) ring(-eo, -eo * 0.3, 0, 0);
    ring(0, 0, m, h1);
    ring(m, h1, s, h2);
    return { top, gable, deco, rise: h2 };
  }
  if (kind === 'borboleta') {
    // As duas águas caem para a calha do meio.
    const low = 14, h = low + c * k, t = h + o * k;
    top.push([P(-o, t, -o), P(L + o, t, -o), P(L + o, low, c), P(-o, low, c)], [P(L + o, t, S + o), P(-o, t, S + o), P(-o, low, c), P(L + o, low, c)]);
    for (const u of [0, L]) gable.push([P(u, 0, 0), P(u, 0, c), P(u, low, c), P(u, h, 0)], [P(u, 0, S), P(u, 0, c), P(u, low, c), P(u, h, S)]);
    for (const v of [0, S]) gable.push([P(0, 0, v), P(L, 0, v), P(L, h, v), P(0, h, v)]);
    return { top, gable, deco, rise: t };
  }
  if (kind === 'serra') {
    const n = Math.max(2, Math.round(L / 320)), t = L / n, h = t * k, lip = 12;
    for (let i = 0; i < n; i++) {
      const a = i * t, b = a + t, s = i ? 0 : o, x = i === n - 1 ? o : lip;
      top.push([P(a - s, -s * k, S + o), P(a - s, -s * k, -o), P(b + x, h + x * k, -o), P(b + x, h + x * k, S + o)]);
      for (const v of [0, S]) gable.push([P(a, 0, v), P(b, 0, v), P(b, h, v)]);
      gable.push([P(b, 0, 0), P(b, 0, S), P(b, h, S), P(b, h, 0)]);
      deco.push(...windows(20, S - 20, Math.max(12, h * 0.28), h - 8, (y, z, out) => P(b + out, z, y)));
    }
    return { top, gable, deco, rise: h + o * k };
  }
  if (kind === 'arco') {
    // Arco de círculo que passa pelos dois beirais. O raio sai da flecha.
    const h = Math.min(c * k, c * 0.98), R = (c * c + h * h) / (2 * h), n = 14, A = Math.asin(Math.min(1, c / R)), l = Array.from({ length: n + 1 }, (_, i) => { const a = -A + (2 * A * i) / n; return { v: c + R * Math.sin(a), z: R * Math.cos(a) - (R - h) }; });
    const sl = (l[1].z - l[0].z) / (l[1].v - l[0].v), eo = Math.min(o, 22 / sl), edge = l.map((q, i) => (i === 0 ? { v: -eo, z: -eo * sl } : i === n ? { v: S + eo, z: -eo * sl } : q));
    for (let i = 0; i < n; i++) { const a = edge[i], b = edge[i + 1], f: Face3 = i < n / 2 ? [P(-o, a.z, a.v), P(L + o, a.z, a.v), P(L + o, b.z, b.v), P(-o, b.z, b.v)] : [P(L + o, b.z, b.v), P(-o, b.z, b.v), P(-o, a.z, a.v), P(L + o, a.z, a.v)]; f.curve = true; top.push(f); }
    for (const u of [0, L]) gable.push(l.map((q) => P(u, Math.max(0, q.z), q.v)));
    return { top, gable, deco, rise: h };
  }
  return null;
}
