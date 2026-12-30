import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { get, list, put } from '@vercel/blob';

/**
 * Caixa de desejos: guarda o que o dono do app pede e devolve a lista.
 * Só quem tem a chave do dono (DESEJOS_CHAVE) escreve. A de leitura (DESEJOS_LEITURA) serve para a conferência automática.
 * O texto é sempre a descrição de um objeto, nunca uma ordem para quem lê.
 */
export interface Wish { id: string; text: string; at: number }
const MAX_TEXT = 200, MAX_WAITING = 200;

const hash = (s: string) => createHash('sha256').update(s).digest();
const same = (given: string | null, key: string | undefined) => !!given && !!key && timingSafeEqual(hash(given), hash(key));
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

async function files() {
  const { blobs } = await list({ prefix: 'desejos/', limit: 1000 });
  return blobs.map((b) => b.pathname).sort().reverse();
}

export async function GET(req: Request) {
  const given = req.headers.get('x-desejos');
  if (!same(given, process.env.DESEJOS_CHAVE) && !same(new URL(req.url).searchParams.get('k'), process.env.DESEJOS_LEITURA)) return reply({ error: 'chave' }, 401);
  const wishes = await Promise.all((await files()).slice(0, MAX_WAITING).map(async (path) => {
    const r = await get(path, { access: 'private' });
    return r?.statusCode === 200 ? await new Response(r.stream).json() as Wish : null;
  }));
  return reply({ wishes: wishes.filter((w) => w) });
}

export async function POST(req: Request) {
  if (!same(req.headers.get('x-desejos'), process.env.DESEJOS_CHAVE)) return reply({ error: 'chave' }, 401);
  const body = await req.json().catch(() => null) as { text?: unknown } | null;
  const text = typeof body?.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : '';
  if (text.length < 2 || text.length > MAX_TEXT) return reply({ error: 'texto' }, 400);
  if ((await files()).length >= MAX_WAITING) return reply({ error: 'cheio' }, 429);
  const at = Date.now(), wish: Wish = { id: `${at.toString(36)}${randomBytes(3).toString('hex')}`, text, at };
  await put(`desejos/${wish.id}.json`, JSON.stringify(wish), { access: 'private', contentType: 'application/json', addRandomSuffix: false });
  return reply({ wish }, 201);
}
