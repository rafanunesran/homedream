/**
 * Laje como placa fina, por elementos finitos (retângulo de 12 graus de liberdade).
 * Em cada nó: descida w (m, positiva para baixo) e as duas inclinações. Unidades: kN e m.
 */
export interface Plate {
  /** Número de elementos em cada direção e tamanho deles. */
  nx: number; ny: number; hx: number; hy: number;
  /** Elementos que existem (nx × ny). */
  on: Uint8Array;
}
/** Ponto dentro de um elemento, com o peso de cada um dos 4 nós. */
export interface Spot { n: number[]; f: number[] }

export const NU = 0.2;
const SPRING = 1e8;

export const nodeAt = (p: Plate, i: number, j: number) => j * (p.nx + 1) + i;

/** Leva o ponto (em m, a partir da origem da malha) ao elemento existente mais próximo. Nulo se estiver a mais de `reach`. */
export function spotAt(p: Plate, x: number, y: number, reach = 0.3): Spot | null {
  const ci = Math.floor(x / p.hx), cj = Math.floor(y / p.hy), ri = Math.ceil(reach / p.hx) + 1, rj = Math.ceil(reach / p.hy) + 1;
  let best: { d: number; i: number; j: number; u: number; v: number } | null = null;
  for (let j = Math.max(0, cj - rj); j <= Math.min(p.ny - 1, cj + rj); j++) for (let i = Math.max(0, ci - ri); i <= Math.min(p.nx - 1, ci + ri); i++) {
    if (!p.on[j * p.nx + i]) continue;
    const u = Math.max(0, Math.min(1, x / p.hx - i)), v = Math.max(0, Math.min(1, y / p.hy - j));
    const d = Math.hypot((i + u) * p.hx - x, (j + v) * p.hy - y);
    if (d <= reach && (!best || d < best.d - 1e-9)) best = { d, i, j, u, v };
  }
  if (!best) return null;
  const { i, j, u, v } = best;
  return { n: [nodeAt(p, i, j), nodeAt(p, i + 1, j), nodeAt(p, i + 1, j + 1), nodeAt(p, i, j + 1)], f: [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v] };
}
export const valueAt = (w: ArrayLike<number>, s: Spot) => s.n.reduce((a, n, k) => a + w[n] * s.f[k], 0);

const invert = (m: number[][]) => {
  const n = m.length, a = m.map((r, i) => [...r, ...r.map((_, j) => Number(i === j))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c];
    for (let k = 0; k < 2 * n; k++) a[c][k] /= d;
    for (let r = 0; r < n; r++) if (r !== c && a[r][c]) { const f = a[r][c]; for (let k = 0; k < 2 * n; k++) a[r][k] -= f * a[c][k]; }
  }
  return a.map((r) => r.slice(n));
};
const mul = (a: number[][], b: number[][]) => a.map((r) => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0)));

/** Rigidez do elemento com D = 1 e a matriz que dá os momentos no centro. */
function element(a: number, b: number) {
  const at = [[0, 0], [a, 0], [a, b], [0, b]];
  const c = at.flatMap(([x, y]) => [
    [1, x, y, x * x, x * y, y * y, x ** 3, x * x * y, x * y * y, y ** 3, x ** 3 * y, x * y ** 3],
    [0, 1, 0, 2 * x, y, 0, 3 * x * x, 2 * x * y, y * y, 0, 3 * x * x * y, y ** 3],
    [0, 0, 1, 0, x, 2 * y, 0, x * x, 2 * x * y, 3 * y * y, x ** 3, 3 * x * y * y],
  ]);
  const inv = invert(c), D = [[1, NU, 0], [NU, 1, 0], [0, 0, (1 - NU) / 2]];
  const B = (x: number, y: number) => mul([
    [0, 0, 0, -2, 0, 0, -6 * x, -2 * y, 0, 0, -6 * x * y, 0],
    [0, 0, 0, 0, 0, -2, 0, 0, -2 * x, -6 * y, 0, -6 * x * y],
    [0, 0, 0, 0, -2, 0, 0, -4 * x, -4 * y, 0, -6 * x * x, -6 * y * y],
  ], inv);
  const K = Array.from({ length: 12 }, () => Array<number>(12).fill(0)), g = Math.sqrt(0.6);
  for (const [s, ws] of [[-g, 5 / 9], [0, 8 / 9], [g, 5 / 9]]) for (const [t, wt] of [[-g, 5 / 9], [0, 8 / 9], [g, 5 / 9]]) {
    const b0 = B((a * (1 + s)) / 2, (b * (1 + t)) / 2), db = mul(D, b0), k = (ws * wt * a * b) / 4;
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) for (let r = 0; r < 3; r++) K[i][j] += k * b0[r][i] * db[r][j];
  }
  return { K, M: mul(D, B(a / 2, b / 2)) };
}

export interface Solved {
  /** Descida de cada nó, em m, para cada carregamento. */
  w: Float64Array[];
  /** Maior momento (kNm/m) no centro de cada elemento, para cada carregamento. */
  m: Float64Array[];
  /** Força em cada apoio (kN, positiva quando a laje aperta o apoio), para cada carregamento. */
  r: Float64Array[];
}

/**
 * Resolve a placa. `D` é a rigidez de cada elemento (kNm), `loads` são forças nos nós (kN), uma lista por carregamento.
 */
export function solvePlate(p: Plate, D: ArrayLike<number>, supports: Spot[], loads: Float64Array[]): Solved {
  const nodes = (p.nx + 1) * (p.ny + 1);
  // Numera pela direção mais curta, para a faixa de números não nulos ficar estreita.
  const turned = p.nx > p.ny, order = (n: number) => (turned ? (n % (p.nx + 1)) * (p.ny + 1) + Math.floor(n / (p.nx + 1)) : n);
  const N = nodes * 3, bw = 3 * (Math.min(p.nx, p.ny) + 2) + 3;
  // Linha i guarda as colunas i-bw+1 até i.
  const A = new Float64Array(N * bw);
  const add = (i: number, j: number, v: number) => { if (j <= i) A[i * bw + (j - i + bw - 1)] += v; };
  const { K, M } = element(p.hx, p.hy);
  const corners = (e: number) => { const i = e % p.nx, j = Math.floor(e / p.nx); return [nodeAt(p, i, j), nodeAt(p, i + 1, j), nodeAt(p, i + 1, j + 1), nodeAt(p, i, j + 1)]; };
  for (let e = 0; e < p.on.length; e++) if (p.on[e]) {
    const n = corners(e).map(order);
    for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) add(n[(a / 3) | 0] * 3 + (a % 3), n[(b / 3) | 0] * 3 + (b % 3), K[a][b] * D[e]);
  }
  for (const s of supports) s.n.forEach((n, a) => s.n.forEach((m, b) => add(order(n) * 3, order(m) * 3, SPRING * s.f[a] * s.f[b])));
  // Um chão muito mole: laje sem apoio desce muito em vez de quebrar a conta.
  for (let i = 0; i < N; i++) A[i * bw + bw - 1] += A[i * bw + bw - 1] ? 1e-3 : 1;
  for (let i = 0; i < N; i++) {
    const ri = i * bw + bw - 1 - i, i0 = Math.max(0, i - bw + 1);
    for (let j = i0; j <= i; j++) {
      const rj = j * bw + bw - 1 - j, k0 = Math.max(i0, j - bw + 1);
      let s = A[ri + j];
      for (let k = k0; k < j; k++) s -= A[ri + k] * A[rj + k];
      A[ri + j] = i === j ? Math.sqrt(Math.max(s, 1e-9)) : s / A[rj + j];
    }
  }
  const out: Solved = { w: [], m: [], r: [] };
  for (const f of loads) {
    const u = new Float64Array(N), w = new Float64Array(nodes), m = new Float64Array(p.on.length);
    for (let n = 0; n < nodes; n++) u[order(n) * 3] = f[n];
    for (let i = 0; i < N; i++) { const ri = i * bw + bw - 1 - i; let s = u[i]; for (let k = Math.max(0, i - bw + 1); k < i; k++) s -= A[ri + k] * u[k]; u[i] = s / A[ri + i]; }
    for (let i = N - 1; i >= 0; i--) { const ri = i * bw + bw - 1 - i; u[i] /= A[ri + i]; for (let k = Math.max(0, i - bw + 1); k < i; k++) u[k] -= A[ri + k] * u[i]; }
    for (let n = 0; n < nodes; n++) w[n] = u[order(n) * 3];
    for (let e = 0; e < p.on.length; e++) if (p.on[e]) {
      const n = corners(e).map(order), [mx, my, mxy] = M.map((row) => D[e] * row.reduce((s, v, a) => s + v * u[n[(a / 3) | 0] * 3 + (a % 3)], 0));
      m[e] = Math.abs((mx + my) / 2) + Math.hypot((mx - my) / 2, mxy);
    }
    out.w.push(w); out.m.push(m);
    out.r.push(Float64Array.from(supports, (s) => SPRING * valueAt(w, s)));
  }
  return out;
}
