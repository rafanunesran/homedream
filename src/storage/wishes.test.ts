import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOG } from '../model/catalog';
import { DESEJOS } from '../model/catalog/desejos';
import { ANSWERS } from '../model/wishes';

const store = new Map<string, string>();
vi.mock('@vercel/blob', () => ({
  list: async () => ({ blobs: [...store.keys()].map((pathname) => ({ pathname })) }),
  get: async (p: string) => (store.has(p) ? { statusCode: 200, stream: new Response(store.get(p)).body } : null),
  put: async (p: string, body: string) => { store.set(p, body); },
}));
const { GET, POST } = await import('../../api/desejos');
const URL0 = 'https://x.test/api/desejos';
const ask = (text: unknown, key = 'dono') => POST(new Request(URL0, { method: 'POST', headers: { 'x-desejos': key }, body: JSON.stringify({ text }) }));

describe('caixa de desejos', () => {
  beforeEach(() => { store.clear(); process.env.DESEJOS_CHAVE = 'dono'; process.env.DESEJOS_LEITURA = 'ler'; });
  it('guarda o pedido do dono e devolve na lista', async () => {
    expect((await ask('  fonte   de mesa ')).status).toBe(201);
    const { wishes } = await (await GET(new Request(URL0, { headers: { 'x-desejos': 'dono' } }))).json();
    expect(wishes).toMatchObject([{ text: 'fonte de mesa' }]);
    expect((await (await GET(new Request(`${URL0}?k=ler`))).json()).wishes).toHaveLength(1);
  });
  it('recusa quem não tem a chave, e a chave de leitura não escreve', async () => {
    for (const k of ['', 'outra', 'ler']) expect((await ask('sofá', k)).status).toBe(401);
    for (const u of [URL0, `${URL0}?k=`, `${URL0}?k=dono`]) expect((await GET(new Request(u))).status).toBe(401);
    delete process.env.DESEJOS_CHAVE;
    expect((await ask('sofá', '')).status).toBe(401);
    expect(store.size).toBe(0);
  });
  it('recusa texto vazio, longo demais ou que não é texto', async () => {
    for (const t of ['', ' a ', 'x'.repeat(201), 5, null]) expect((await ask(t)).status).toBe(400);
  });
  it('responde cada pedido com 3 itens que existem, ou com o motivo', () => {
    const types = new Set(CATALOG.map((c) => c.type));
    for (const [id, a] of Object.entries(ANSWERS)) {
      if (a.types.length || !a.note) { expect(a.types.length, id).toBeGreaterThan(0); expect(a.types.length % 3, id).toBe(0); }
      for (const t of a.types) expect(types.has(t), t).toBe(true);
    }
    for (const c of DESEJOS) expect([c.group, c.also], c.name).toContain('Decoração');
  });
});
