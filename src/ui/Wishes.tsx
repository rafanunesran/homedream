import { useEffect, useState, type ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { ANSWERS } from '../model/wishes';
import { pullWishes, sendWish, useWishes } from '../storage/wishes';

const SHOWN = 3;
/** Caixa de desejos no topo da Decoração: a pessoa descreve um objeto e ele volta ao catálogo em 3 variações. */
export function Wishes({ tile }: { tile: (type: string) => ReactNode }) {
  const { on, list, draft } = useWishes();
  const [busy, setBusy] = useState(false), [note, setNote] = useState(''), [sent, setSent] = useState(false);
  useEffect(() => { if (on) void pullWishes().then(setNote); }, [on]);
  if (!on) return null;
  const send = async () => {
    const text = draft.trim();
    if (text.length < 2 || busy) return;
    setBusy(true); setNote(''); setSent(false);
    const problem = await sendWish(text);
    setBusy(false); setNote(problem); setSent(!problem);
  };
  const waiting = (list ?? []).filter((w) => !ANSWERS[w.id]), done = (list ?? []).filter((w) => ANSWERS[w.id]).slice(0, SHOWN);
  return <>
    <form className="wish" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <label htmlFor="desejo"><Sparkles size={17} />Caixa de desejos</label>
      <p className="quiet">Escreva um objeto que falta. Ele entra no catálogo em 3 variações.</p>
      <div><input id="desejo" value={draft} maxLength={200} placeholder="Ex.: fonte de mesa com pedras" autoComplete="off" enterKeyHint="send" onChange={(e) => { setSent(false); useWishes.setState({ draft: e.target.value }); }} />
        <button className="btn main" disabled={busy || draft.trim().length < 2}>{busy ? 'Enviando' : 'Pedir'}</button></div>
      {note && <p className="note" role="alert">{note}</p>}
      {sent && <p className="sent" role="status">Pedido enviado. Quando ficar pronto, ele aparece aqui ao abrir o app.</p>}
      {waiting.length > 0 && <ul aria-label="Pedidos na fila">{waiting.map((w) => <li key={w.id}><span>{w.text}</span><small>Na fila</small></li>)}</ul>}
    </form>
    {done.map((w) => <section className="wishdone" key={w.id} aria-label={`Desejo: ${w.text}`}>
      <h3>Seu desejo: {w.text}</h3>
      {ANSWERS[w.id].note && <p className="quiet">{ANSWERS[w.id].note}</p>}
      {ANSWERS[w.id].types.length > 0 && <div>{ANSWERS[w.id].types.map(tile)}</div>}
    </section>)}
    {done.length > 0 && <h3>Catálogo</h3>}
  </>;
}
