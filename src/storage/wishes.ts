import { create } from 'zustand';
import { loadList, saveList } from './local';

/** Um pedido feito na caixa de desejos (o mesmo formato de api/desejos.ts). */
export interface Wish { id: string; text: string; at: number }

/** A caixa só existe no aparelho em que o dono do app abriu o link #desejos=chave. */
const key = () => loadList('desejos')[0] ?? '';
export const useWishes = create<{ on: boolean; list: Wish[] | null; draft: string }>(() => ({ on: !!key(), list: null, draft: '' }));

export function openWishLink() {
  const m = /^#desejos=([0-9a-f]{40})$/.exec(location.hash);
  if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  saveList('desejos', [m[1]]);
  useWishes.setState({ on: true });
  return true;
}

async function call(init: RequestInit = {}) {
  const r = await fetch('/api/desejos', { ...init, headers: { 'x-desejos': key(), 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000) });
  if (r.status === 401) throw new Error('Esta caixa perdeu a permissão. Abra de novo o link da caixa de desejos.');
  if (r.status === 429) throw new Error('A caixa está cheia. Peça na conversa do projeto para esvaziar.');
  if (!r.ok) throw new Error('O pedido não foi enviado. Tente de novo daqui a pouco.');
  return r.json() as Promise<{ wishes?: Wish[]; wish?: Wish }>;
}
const explain = (e: unknown) => (e instanceof Error && e.name === 'Error' ? e.message : 'Sem conexão. O texto continua aqui para você enviar depois.');

export async function pullWishes() {
  try { useWishes.setState({ list: (await call()).wishes ?? [] }); return ''; } catch (e) { return e instanceof Error && e.name === 'Error' ? 'Não consegui abrir os pedidos anteriores.' : 'Sem conexão para ver os pedidos anteriores.'; }
}
/** Envia o pedido. Devolve o aviso de erro, ou vazio quando deu certo. */
export async function sendWish(text: string) {
  try {
    const { wish } = await call({ method: 'POST', body: JSON.stringify({ text }) });
    useWishes.setState((s) => ({ list: [wish!, ...(s.list ?? [])], draft: '' }));
    return '';
  } catch (e) { return explain(e); }
}
