import { expect, it } from 'vitest';
import { calc } from './format';
it('resolve contas', () => {
  expect(calc('3,5+0,15')).toBeCloseTo(3.65); expect(calc('(400-30)/2')).toBe(185); expect(calc('2x3')).toBe(6); expect(calc('-4')).toBe(-4);
  for (const t of ['', '2+', 'abc', '1/0', '(2', '2)3']) expect(calc(t), t).toBeNaN();
});
