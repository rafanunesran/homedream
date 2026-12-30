import { describe, expect, it } from 'vitest';
import { AVATAR, drawAvatar, readAvatar } from './avatar';

describe('boneco do passeio', () => {
  it('volta ao original quando nada foi guardado ou o dado está estragado', () => {
    for (const v of [null, undefined, 3, 'x', [], { cut: 'toString', skin: 'red', height: NaN }]) expect(readAvatar(v)).toEqual(AVATAR);
  });
  it('guarda o que é válido e completa o que falta', () => {
    expect(readAvatar({ cut: 'longo', shirt: '#ffffff', extra: 1 })).toEqual({ ...AVATAR, cut: 'longo', shirt: '#ffffff' });
  });
  it('limita a altura', () => {
    expect(readAvatar({ height: 500 }).height).toBe(200);
    expect(readAvatar({ height: 20 }).height).toBe(140);
  });
  it('sorteia sempre um boneco válido', () => {
    for (const r of [0, 0.5, 0.999999]) { const a = drawAvatar(() => r); expect(readAvatar(a)).toEqual(a); }
    for (let i = 0; i < 200; i++) { const a = drawAvatar(); expect(readAvatar(a)).toEqual(a); }
  });
});
