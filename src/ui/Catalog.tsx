import { useRef, useState } from 'react';
import { Box, Search, Star, X } from 'lucide-react';
import { CATALOG, GROUPS, itemDef, OPENINGS, type CatalogItem } from '../model/catalog';
import { newItem } from '../model/templates';
import { uid, type OpeningKind } from '../model/types';
import { ItemSymbol } from '../editor/ItemSymbol';
import { putBlob } from '../storage/blobs';
import { loadList, saveList } from '../storage/local';
import { addItem, useEditor, useFloor } from '../store';
import { flash } from './dialog';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const FRONT: Record<OpeningKind, string> = {
  porta: 'M14 44V6h20v38M30 25v3', portaDupla: 'M8 44V6h32v38M24 6v38M21 25v3M27 25v3', correr: 'M4 44V8h40v36zM24 8v36M20 24v6',
  garagem: 'M4 44V10h40v34M4 18h40M4 26h40M4 34h40', vao: 'M12 44V6h24v38', janela: 'M6 12h36v24H6zM24 12v24M4 39h40', basculante: 'M14 14h20v20H14zM14 24h20',
  celeiro: 'M4 6h40M10 6v3M26 6v3M8 9h22v35H8zM8 9l22 35M30 9L8 44', sanfonada: 'M10 44V6h28v38M15 6v38M20 6v38M25 6v38M30 6v38', arco: 'M12 44V20a12 12 0 0 1 24 0v24',
  fixa: 'M6 12h36v24H6zM12 30l8-10M4 39h40', redonda: 'M24 10a14 14 0 1 0 .01 0M24 10v28M10 24h28', veneziana: 'M6 12h36v24H6zM24 12v24M9 17h12M9 22h12M9 27h12M9 32h12M27 17h12M27 22h12M27 27h12M27 32h12',
};
const SPECIAL = { favoritos: 'Favoritos', recentes: 'Recentes', planta: 'Nesta planta' } as const;
type Tab = (typeof GROUPS)[number] | keyof typeof SPECIAL;

function Tile({ c, star, onStar }: { c: CatalogItem; star: boolean; onStar: () => void }) {
  const s = Math.max(c.w, c.d) * 1.12;
  return (
    <div className="tile">
      <button onClick={() => { saveList('recentes', [c.type, ...loadList('recentes').filter((t) => t !== c.type)].slice(0, 24)); addItem(c.type); }}>
        <svg viewBox={c.tech ? `-14 -14 28 28` : `${-s / 2} ${-s / 2} ${s} ${s}`}><ItemSymbol bare item={{ ...newItem(c.type, 0, 0), elev: 0 }} /></svg>{c.name}
      </button>
      <button className="star" aria-pressed={star} aria-label={`${star ? 'Tirar dos' : 'Pôr nos'} favoritos: ${c.name}`} onClick={onStar}><Star size={16} fill={star ? 'currentColor' : 'none'} /></button>
    </div>
  );
}

export function Catalog() {
  const replacing = useEditor((s) => s.replacing);
  const floor = useFloor();
  const [group, setGroup] = useState<Tab>(() => { const i = floor.items.find((k) => k.id === replacing); return i ? itemDef(i.type).group : 'Portas'; });
  const [q, setQ] = useState('');
  const [stars, setStars] = useState(() => loadList('favoritos'));
  const file = useRef<HTMLInputElement>(null);
  const view = useEditor((s) => s.view);
  const close = () => useEditor.setState({ panel: null, replacing: null });
  const find = plain(q.trim());
  const doors = replacing ? [] : (Object.keys(OPENINGS) as OpeningKind[]).filter((k) => (find ? plain(OPENINGS[k].name).includes(find) : group === 'Portas'));
  const list = group === 'favoritos' ? stars : group === 'recentes' ? loadList('recentes') : group === 'planta' ? [...new Set(floor.items.map((i) => i.type))] : null;
  const items = find ? CATALOG.filter((c) => plain(`${c.name} ${c.group}`).includes(find)) : list ? list.flatMap((t) => CATALOG.find((c) => c.type === t) ?? []) : CATALOG.filter((c) => c.group === group);
  const star = (t: string) => { const l = stars.includes(t) ? stars.filter((k) => k !== t) : [t, ...stars]; setStars(l); saveList('favoritos', l); };

  const own = async (f: File) => {
    try {
      const { sizeOf, toGlb } = await import('../editor/ownModel');
      const data = await toGlb(f), s = await sizeOf(data), id = uid(), name = f.name.replace(/\.\w+$/, '').slice(0, 40);
      await putBlob('modelos', { id, name, data, at: Date.now() });
      addItem('modelo', { asset: id, label: name, w: s.w, d: s.d, h: s.h });
    } catch { flash('Não consegui abrir este modelo. Use um arquivo GLB, OBJ ou STL.'); }
  };
  return (
    <section className="panel catalog" aria-label="Catálogo">
      <div className="search"><Search size={17} /><input type="search" placeholder={replacing ? 'Trocar por...' : 'Buscar item'} aria-label="Buscar item" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn icon" aria-label="Fechar catálogo" onClick={close}><X size={18} /></button></div>
      {!find && <div className="tabs" role="tablist">
        {[...GROUPS, ...(Object.keys(SPECIAL) as Tab[])].filter((g) => !(replacing && g === 'Portas')).map((g) => <button key={g} role="tab" aria-selected={g === group} onClick={() => setGroup(g)}>{g === 'Portas' ? 'Portas e janelas' : SPECIAL[g as keyof typeof SPECIAL] ?? g}</button>)}
      </div>}
      <div className="grid">
        {doors.map((k) => (
          <button key={k} onClick={() => useEditor.setState({ tool: 'abertura', openingKind: k, view: '2d', selection: null, panel: null })}>
            <svg viewBox="0 0 48 48"><path d={FRONT[k]} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" /></svg>{OPENINGS[k].name}
          </button>
        ))}
        {items.map((c) => <Tile key={c.type} c={c} star={stars.includes(c.type)} onStar={() => star(c.type)} />)}
        {(group === 'Decoração' || find === 'modelo') && <button onClick={() => file.current!.click()}><Box size={44} strokeWidth={1.2} />Trazer meu modelo 3D (GLB, OBJ ou STL)</button>}
        {!doors.length && !items.length && <p className="quiet">{find ? `Nada encontrado para “${q}”.` : group === 'favoritos' ? 'Toque na estrela de um item para guardar aqui.' : 'Nenhum item aqui ainda.'}</p>}
      </div>
      <input ref={file} type="file" accept=".glb,.obj,.stl,model/gltf-binary,model/obj,model/stl" aria-label="Modelo 3D" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void own(f); }} />
      {view === '3d' && doors.length > 0 && <p className="quiet">Portas e janelas são colocadas na planta 2D.</p>}
    </section>
  );
}
