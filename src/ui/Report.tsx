import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, Table } from 'lucide-react';
import { csv, quantities, type Row } from '../model/report';
import { PlanSheet } from '../editor/PlanSheet';
import { listBlobs, type Shot } from '../storage/blobs';
import { editQuiet, useEditor } from '../store';
import { Check, Dialog, NumField } from './fields';
import { download, fileName } from './files';
import { money, sqm } from './format';
import { show } from './dialog';

const qty = (r: Row) => `${r.qty.toLocaleString('pt-BR', { maximumFractionDigits: r.unit === 'un' ? 0 : 1 })} ${r.unit}`;
const groups = (l: Row[]) => [...new Set(l.map((r) => r.group))].map((g) => [g, l.filter((r) => r.group === g)] as const);

export function Costs({ onClose }: { onClose: () => void }) {
  const p = useEditor((s) => s.project!);
  const { items, works } = useMemo(() => quantities(p), [p.floors]);
  const price = (k: string) => p.prices?.[k] ?? 0, total = [...items, ...works].reduce((s, r) => s + r.qty * price(r.key), 0);
  return (
    <Dialog title="Lista e custos" big onClose={onClose}>
      <p className="quiet">As quantidades saem da planta. Digite o preço de cada unidade para somar o total.</p>
      <div className="costs">
        {!items.length && !works.length && <p>A planta ainda está vazia.</p>}
        {groups([...works, ...items]).map(([g, l]) => <section key={g}><h3>{g}</h3>
          {l.map((r) => <div className="cost" key={r.key}><span><b>{r.name}</b><small>{qty(r)}{r.note ? `, ${r.note}` : ''}</small></span>
            <NumField label="Preço" unit="R$" min={0} max={9_999_999} value={price(r.key)} onChange={(v) => editQuiet((d) => { (d.prices ??= {})[r.key] = v; })} />
            <span className="sum">{money(r.qty * price(r.key))}</span></div>)}</section>)}
      </div>
      <p className="total"><span>Total</span><b>{money(total)}</b></p>
      <div className="row wrap"><button className="btn" onClick={() => download(new Blob([csv(p)], { type: 'text/csv;charset=utf-8' }), `${fileName(p.name)}-lista.csv`)}><Table size={17} />Baixar planilha</button>
        <button className="btn" onClick={() => show('relatorio')}><Printer size={17} />Relatório</button><button className="btn main" onClick={onClose}>Pronto</button></div>
    </Dialog>
  );
}

function Pic({ s }: { s: Shot }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const u = URL.createObjectURL(s.blob); setUrl(u); return () => URL.revokeObjectURL(u); }, [s.blob]);
  return url ? <img src={url} alt={s.name} /> : null;
}

export function Report({ onClose }: { onClose: () => void }) {
  const p = useEditor((s) => s.project!);
  const { items, works, rooms } = useMemo(() => quantities(p), [p.floors]);
  const [scale, setScale] = useState('0');
  const [parts, setParts] = useState({ rooms: true, list: true, costs: false, photos: true });
  const [shots, setShots] = useState<Shot[]>([]);
  useEffect(() => { listBlobs('fotos', p.id).then((l) => setShots(l.filter((s) => s.blob.type.startsWith('image/')).slice(0, 4)), () => { /* sem galeria */ }); }, [p.id]);
  const price = (k: string) => p.prices?.[k] ?? 0, total = [...items, ...works].reduce((s, r) => s + r.qty * price(r.key), 0);
  const n = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return <>
    <Dialog title="Relatório em PDF" onClose={onClose}>
      <label className="field"><span>Cliente ou endereço (opcional)</span><input value={p.client ?? ''} maxLength={120} onChange={(e) => editQuiet((d) => { d.client = e.target.value || undefined; })} /></label>
      <label className="field"><span>Escala da planta</span><select value={scale} onChange={(e) => setScale(e.target.value)}><option value="0">Ajustar à página</option>{[25, 50, 75, 100, 125, 200].map((k) => <option key={k} value={k}>1:{k}</option>)}</select></label>
      <Check label="Tabela de cômodos" value={parts.rooms} onChange={(v) => setParts({ ...parts, rooms: v })} />
      <Check label="Lista de móveis e materiais" value={parts.list} onChange={(v) => setParts({ ...parts, list: v })} />
      {total > 0 && <Check label="Mostrar preços" value={parts.costs} onChange={(v) => setParts({ ...parts, costs: v })} />}
      {shots.length > 0 && <Check label={`Últimas fotos da galeria (${shots.length})`} value={parts.photos} onChange={(v) => setParts({ ...parts, photos: v })} />}
      <p className="quiet">Na janela que abrir, escolha “Salvar como PDF”. Para a escala sair certa, use tamanho 100%.</p>
      <div className="row"><button className="btn" onClick={onClose}>Fechar</button><button className="btn main" onClick={() => print()}><Printer size={17} />Imprimir ou salvar</button></div>
    </Dialog>
    {createPortal(<div className="report" aria-hidden="true">
      <header><h1>{p.name}</h1><p>{p.client}</p><p>{new Date().toLocaleDateString('pt-BR')}. Área interna: {sqm(rooms.reduce((s, r) => s + r.area, 0) * 1e4)}.</p></header>
      {p.floors.map((f) => <section key={f.id} className="page"><h2>{f.name}{Number(scale) ? `, escala 1:${scale}` : ''}</h2><PlanSheet floor={f} scale={Number(scale) || null} /></section>)}
      {parts.rooms && rooms.length > 0 && <section><h2>Cômodos</h2><table><thead><tr><th>Andar</th><th>Cômodo</th><th>Piso (m²)</th><th>Perímetro (m)</th><th>Paredes (m²)</th></tr></thead><tbody>{rooms.map((r, i) => <tr key={i}><td>{r.floor}</td><td>{r.name}</td><td>{n(r.area)}</td><td>{n(r.perimeter)}</td><td>{n(r.walls)}</td></tr>)}</tbody></table></section>}
      {parts.list && <section><h2>Móveis e materiais</h2><table><thead><tr><th>Item</th><th>Quantidade</th><th>Medida</th>{parts.costs && <><th>Preço</th><th>Total</th></>}</tr></thead>
        <tbody>{groups([...works, ...items]).flatMap(([g, l]) => [<tr key={g}><th colSpan={5}>{g}</th></tr>, ...l.map((r) => <tr key={r.key}><td>{r.name}</td><td>{qty(r)}</td><td>{r.note}</td>{parts.costs && <><td>{money(price(r.key))}</td><td>{money(r.qty * price(r.key))}</td></>}</tr>)])}
          {parts.costs && <tr><th colSpan={4}>Total</th><th>{money(total)}</th></tr>}</tbody></table></section>}
      {parts.photos && shots.length > 0 && <section className="photos"><h2>Imagens</h2>{shots.map((s) => <Pic key={s.id} s={s} />)}</section>}
    </div>, document.body)}
  </>;
}
