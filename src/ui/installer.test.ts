import { beforeAll, expect, it, vi } from 'vitest';

let whereAmI: typeof import('./installer').whereAmI;
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined }));
  ({ whereAmI } = await import('./installer'));
});
const K = 'AppleWebKit/537.36 (KHTML, like Gecko)';
it('reconhece o navegador para mostrar o caminho certo', () => {
  expect(whereAmI(`Mozilla/5.0 (Linux; Android 10; K) ${K} Chrome/143.0.0.0 Mobile Safari/537.36`, 5)).toBe('android');
  expect(whereAmI(`Mozilla/5.0 (Linux; Android 10; K) ${K} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`, 5)).toBe('samsung');
  expect(whereAmI(`Mozilla/5.0 (Linux; Android 15; SM-A155M; wv) ${K} Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Instagram 400.0`, 5)).toBe('dentro');
  expect(whereAmI('Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0', 5)).toBe('firefox');
  expect(whereAmI('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', 5)).toBe('iphone');
  expect(whereAmI('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', 5)).toBe('iphone');
  expect(whereAmI('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', 0)).toBe('safari');
  expect(whereAmI(`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${K} Chrome/143.0.0.0 Safari/537.36`, 0)).toBe('computador');
});
