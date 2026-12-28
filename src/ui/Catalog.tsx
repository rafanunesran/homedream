import { useState } from 'react';
import { Search, X } from 'lucide-react';
import { CATALOG, GROUPS, OPENINGS, type Group } from '../model/catalog';
import { newItem } from '../model/templates';
import type { OpeningKind } from '../model/types';
import { ItemSymbol } from '../editor/ItemSymbol';
import { addItem, useEditor } from '../store';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const FRONT: Record<OpeningKind, string> = {
  porta: 'M14 44V6h20v38M30 25v3', portaDupla: 'M8 44V6h32v38M24 6v38M21 25v3M27 25v3', correr: 'M4 44V8h40v36zM24 8v36M20 24v6',
  garagem: 'M4 44V10h40v34M4 18h40M4 26h40M4 34h40', vao: 'M12 44V6h24v38', janela: 'M6 12h36v24H6zM24 12v24M4 39h40', basculante: 'M14 14h20v20H14zM14 24h20',
};

export function Catalog() {
  const [group, setGroup] = useState<Group>('Portas');
  const [q, setQ] = useState('');
  const view = useEditor((s) => s.view);
  const close = () => useEditor.setState({ panel: null });
  const find = plain(q.trim());
  const doors = (Object.keys(OPENINGS) as OpeningKind[]).filter((k) => (find ? plain(OPENINGS[k].name).includes(find) : group === 'Portas'));
  const items = CATALOG.filter((c) => (find ? plain(c.name).includes(find) : c.group === group));
  return (
    <section className="panel catalog" aria-label="Catálogo">
      <div className="search"><Search size={17} /><input type="search" placeholder="Buscar item" aria-label="Buscar item" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn icon" aria-label="Fechar catálogo" onClick={close}><X size={18} /></button></div>
      {!find && <div className="tabs" role="tablist">{GROUPS.map((g) => <button key={g} role="tab" aria-selected={g === group} onClick={() => setGroup(g)}>{g === 'Portas' ? 'Portas e janelas' : g}</button>)}</div>}
      <div className="grid">
        {doors.map((k) => (
          <button key={k} onClick={() => useEditor.setState({ tool: 'abertura', openingKind: k, view: '2d', selection: null, panel: null })}>
            <svg viewBox="0 0 48 48"><path d={FRONT[k]} fill="none" stroke="#1b2733" strokeWidth="2.2" strokeLinejoin="round" /></svg>{OPENINGS[k].name}
          </button>
        ))}
        {items.map((c) => {
          const s = Math.max(c.w, c.d) * 1.12;
          return <button key={c.type} onClick={() => addItem(c.type)}><svg viewBox={`${-s / 2} ${-s / 2} ${s} ${s}`}><ItemSymbol bare item={{ ...newItem(c.type, 0, 0), elev: 0 }} /></svg>{c.name}</button>;
        })}
        {!doors.length && !items.length && <p className="quiet">Nada encontrado para “{q}”.</p>}
      </div>
      {view === '3d' && doors.length > 0 && <p className="quiet">Portas e janelas são colocadas na planta 2D.</p>}
    </section>
  );
}
