import { expect, it } from 'vitest';
import { nodeAt, solvePlate, spotAt, type Plate, type Spot } from './plate';

const plate = (W: number, H: number, nx: number, ny: number): Plate => ({ nx, ny, hx: W / nx, hy: H / ny, on: new Uint8Array(nx * ny).fill(1) });
const even = (p: Plate, q: number) => {
  const f = new Float64Array((p.nx + 1) * (p.ny + 1));
  for (let j = 0; j < p.ny; j++) for (let i = 0; i < p.nx; i++) for (const n of [nodeAt(p, i, j), nodeAt(p, i + 1, j), nodeAt(p, i, j + 1), nodeAt(p, i + 1, j + 1)]) f[n] += (q * p.hx * p.hy) / 4;
  return f;
};
const line = (p: Plate, a: [number, number], b: [number, number], n: number) => Array.from({ length: n + 1 }, (_, k) => spotAt(p, a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n)!) as Spot[];

it('laje quadrada apoiada nos quatro lados bate com a tabela de Timoshenko', () => {
  const p = plate(4, 4, 16, 16), s = [...line(p, [0, 0], [4, 0], 16), ...line(p, [4, 0], [4, 4], 16), ...line(p, [4, 4], [0, 4], 16), ...line(p, [0, 4], [0, 0], 16)];
  const r = solvePlate(p, new Float64Array(256).fill(1000), s, [even(p, 5)]);
  expect(r.w[0][nodeAt(p, 8, 8)] / ((0.00406 * 5 * 256) / 1000)).toBeCloseTo(1, 1);
  expect(r.m[0][8 * 16 + 8] / (0.0442 * 5 * 16)).toBeCloseTo(1, 1);
  expect(r.r[0].reduce((a, b) => a + b, 0)).toBeCloseTo(80, 2);
});

it('faixa de 1 m entre dois apoios e em balanço bate com a viga', () => {
  const p = plate(6, 0.5, 24, 2), D = new Float64Array(48).fill(1000);
  const w = solvePlate(p, D, [...line(p, [0, 0], [0, 0.5], 2), ...line(p, [4, 0], [4, 0.5], 2)], [even(p, 5)]);
  // Vão de 4 m com balanço de 2 m: ponta do balanço por superposição, com EI entre D(1-v²) e D.
  const tip = (5 * 2) / 24 / 1000 * (4 * 4 * 4 - 0) * -1 + (5 * 2 ** 3 * (3 * 2 + 4 * 4)) / 24 / 1000;
  const got = w.w[0][nodeAt(p, 24, 1)];
  expect(got / tip).toBeGreaterThan(0.93);
  expect(got / tip).toBeLessThan(1.12);
  expect(w.r[0].reduce((a, b) => a + b, 0)).toBeCloseTo(15, 3);
});
