import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, Table } from 'lucide-react';
import { csv, quantities, type Row } from '../model/report';
import { budget, BUDGET, MARGIN, type Cost } from '../model/budget';
import { LEVELS, PRICES_DATE, SOURCES, STATES, type Side } from '../model/prices';
import type { Budget } from '../model/types';
import { PlanSheet } from '../editor/PlanSheet';
import { listBlobs, type Shot } from '../storage/blobs';
import { editQuiet, useEditor } from '../store';
import { Check, Dialog, NumField, Segment, Select } from './fields';
import { download, fileName } from './files';
import { money, sqm } from './format';
import { show } from './dialog';

const qty = (r: Row) => `${r.qty.toLocaleString('pt-BR', { maximumFractionDigits: r.unit === 'un' ? 0 : 1 })} ${r.unit}`;
const groups = <T extends Row>(l: T[]) => [...new Set(l.map((r) => r.group))].map((g) => [g, l.filter((r) => r.group === g)] as const);

const SIDES = { obra: 'Obra', decor: 'Decoração' } as const, WHERE: Record<Side, string> = { obra: 'Entra em Obra', decor: 'Entra em Decoração', fora: 'Não contar' };
const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
/** Valor cheio para as somas: estimativa com centavos passa uma exatidão que ela não tem. */
const about = (v: number) => reais(v >= 1000 ? Math.round(v / 100) * 100 : v);
const UFS = Object.fromEntries(Object.entries(STATES).map(([k, s]) => [k, s.name]));
const setBudget = (v: Partial<Budget>) => editQuiet((d) => { d.budget = { ...d.budget, ...v }; });

export function Costs({ onClose }: { onClose: () => void }) {
  const p = useEditor((s) => s.project!);
  const b = useMemo(() => budget(p), [p.floors, p.prices, p.budget]);
  const [tab, setTab] = useState<'obra' | 'decor'>('obra');
  const o = { ...BUDGET, ...p.budget }, list = b.rows.filter((r) => r.side === tab), out = b.rows.filter((r) => r.side === 'fora');
  const line = (r: Cost) => <div className="cost" key={r.key}><span><b>{r.name}</b><small>{qty(r)}{r.note ? `, ${r.note}` : ''}</small></span>
    {r.side === 'fora' ? <span /> : <NumField label={`Preço de ${r.name}`} unit="R$" min={0} max={9_999_999} value={r.price} onChange={(v) => editQuiet((d) => { (d.prices ??= {})[r.key] = v; })} />}
    <span className="opts"><select aria-label={`Onde entra: ${r.name}`} value={r.side} onChange={(e) => { const v = e.target.value as Side; editQuiet((d) => { const s = ((d.budget ??= {}).side ??= {}); if (v === r.home) delete s[r.key]; else s[r.key] = v; }); }}>{Object.entries(WHERE).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      {r.typed && <button className="link" onClick={() => editQuiet((d) => { delete d.prices?.[r.key]; })}>Voltar à estimativa</button>}</span>
    {r.side !== 'fora' && <span className="sum">{reais(r.sum)}</span>}</div>;
  return (
    <Dialog title="Quanto custa" big onClose={onClose}>
      {!b.rows.length ? <p>A planta ainda está vazia. Desenhe as paredes ou coloque móveis para ver a estimativa.</p> : <>
        <div className="split" role="group" aria-label="Parte da conta">
          {(['obra', 'decor'] as const).map((k) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}><span>{SIDES[k]}</span><b>{about(b[k])}</b><small>{k === 'obra' ? 'Construção, acabamento e louças' : 'Móveis, eletros e enfeites'}</small></button>)}
          <i aria-hidden="true"><u style={{ width: `${b.total ? (b.obra / b.total) * 100 : 50}%` }} /></i>
        </div>
        <div className="total"><span>Total estimado</span><b>{about(b.total)}</b></div>
        <p className="quiet">Pode variar de {about(b.total * (1 - MARGIN))} a {about(b.total * (1 + MARGIN))}.{b.built > 0 && o.work === 'nova' && <> A obra sai por {reais(b.obra / b.built)} por m², em {sqm(b.built * 1e4)} construídos. Média do IBGE em {b.state.name}: {reais(b.state.m2)} por m², sem contar fundação, projeto e terreno.</>}</p>
        <div className="fields">
          <Select label="Estado" value={o.uf} options={UFS} onChange={(uf) => setBudget({ uf })} />
          <Select label="Acabamento" value={o.level} options={{ simples: LEVELS.simples.name, medio: LEVELS.medio.name, alto: LEVELS.alto.name }} onChange={(level) => setBudget({ level })} />
          <Segment label="O que vai ser feito" value={o.work} options={{ nova: 'Construir do zero', reforma: 'Reformar' }} onChange={(work) => setBudget({ work })} />
        </div>
        {o.work === 'reforma' && <p className="quiet">Na reforma entram pisos, pintura, portas, janelas, louças, pontos elétricos e só as paredes marcadas como novas ou a demolir. Tire da conta o que não vai trocar.</p>}
        <div className="costs"><h3 className="side">{SIDES[tab]}</h3>
          {!list.length && <p className="quiet">Nada aqui ainda.</p>}
          {groups(list).map(([g, l]) => <details className="fold" key={`${tab}${g}`}><summary><span>{g}</span><em>{reais(l.reduce((s, r) => s + r.sum, 0))}</em></summary>{l.map(line)}</details>)}
          {out.length > 0 && <details className="fold"><summary><span>Fora da conta</span><em>{out.length} {out.length === 1 ? 'item' : 'itens'}</em></summary>{out.map(line)}</details>}
          <details className="fold"><summary><span>De onde vêm os preços</span></summary>
            <p className="quiet">É uma estimativa para planejar, com preços de {PRICES_DATE}. Ela não substitui o orçamento de um profissional. Terreno, projeto, taxas, impostos e lucro da construtora ficam de fora.</p>
            <p className="quiet">Os preços de obra partem das fontes abaixo e mudam com o estado e o acabamento. Os de móveis, eletros e enfeites são valores aproximados de mercado, sem pesquisa em cada loja. Digite o preço certo quando souber.</p>
            <ul className="quiet">{SOURCES.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></li>)}</ul></details>
        </div>
      </>}
      <div className="row wrap foot"><button className="btn" onClick={() => download(new Blob([csv(p)], { type: 'text/csv;charset=utf-8' }), `${fileName(p.name)}-custos.csv`)}><Table size={17} />Planilha</button>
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
  const { rooms } = useMemo(() => quantities(p), [p.floors, p.budget]), b = useMemo(() => budget(p), [p.floors, p.prices, p.budget]);
  const [scale, setScale] = useState('0');
  const [parts, setParts] = useState({ rooms: true, list: true, costs: false, photos: true });
  const [shots, setShots] = useState<Shot[]>([]);
  useEffect(() => { listBlobs('fotos', p.id).then((l) => setShots(l.filter((s) => s.blob.type.startsWith('image/')).slice(0, 4)), () => { /* sem galeria */ }); }, [p.id]);
  const n = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return <>
    <Dialog title="Relatório em PDF" onClose={onClose}>
      <label className="field"><span>Cliente ou endereço (opcional)</span><input value={p.client ?? ''} maxLength={120} onChange={(e) => editQuiet((d) => { d.client = e.target.value || undefined; })} /></label>
      <label className="field"><span>Escala da planta</span><select value={scale} onChange={(e) => setScale(e.target.value)}><option value="0">Ajustar à página</option>{[25, 50, 75, 100, 125, 200].map((k) => <option key={k} value={k}>1:{k}</option>)}</select></label>
      <Check label="Tabela de cômodos" value={parts.rooms} onChange={(v) => setParts({ ...parts, rooms: v })} />
      <Check label="Lista de móveis e materiais" value={parts.list} onChange={(v) => setParts({ ...parts, list: v })} />
      {b.total > 0 && <Check label="Mostrar custos de obra e decoração" value={parts.costs} onChange={(v) => setParts({ ...parts, costs: v })} />}
      {shots.length > 0 && <Check label={`Últimas fotos da galeria (${shots.length})`} value={parts.photos} onChange={(v) => setParts({ ...parts, photos: v })} />}
      <p className="quiet">Na janela que abrir, escolha “Salvar como PDF”. Para a escala sair certa, use tamanho 100%.</p>
      <div className="row"><button className="btn" onClick={onClose}>Fechar</button><button className="btn main" onClick={() => print()}><Printer size={17} />Imprimir ou salvar</button></div>
    </Dialog>
    {createPortal(<div className="report" aria-hidden="true">
      <header><h1>{p.name}</h1><p>{p.client}</p><p>{new Date().toLocaleDateString('pt-BR')}. Área interna: {sqm(rooms.reduce((s, r) => s + r.area, 0) * 1e4)}.</p></header>
      {p.floors.map((f) => <section key={f.id} className="page"><h2>{f.name}{Number(scale) ? `, escala 1:${scale}` : ''}</h2><PlanSheet floor={f} scale={Number(scale) || null} /></section>)}
      {parts.rooms && rooms.length > 0 && <section><h2>Cômodos</h2><table><thead><tr><th>Andar</th><th>Cômodo</th><th>Piso (m²)</th><th>Perímetro (m)</th><th>Paredes (m²)</th></tr></thead><tbody>{rooms.map((r, i) => <tr key={i}><td>{r.floor}</td><td>{r.name}</td><td>{n(r.area)}</td><td>{n(r.perimeter)}</td><td>{n(r.walls)}</td></tr>)}</tbody></table></section>}
      {parts.costs && <section><h2>Custo estimado</h2><table><tbody><tr><td>Obra</td><td>{money(b.obra)}</td></tr><tr><td>Decoração</td><td>{money(b.decor)}</td></tr><tr><th>Total</th><th>{money(b.total)}</th></tr></tbody></table>
        <p>Estimativa com preços de {PRICES_DATE} para {b.state.name}, sem terreno, projeto, taxas e lucro da construtora. Pode variar {MARGIN * 100}% para mais ou para menos.</p></section>}
      {parts.list && (['obra', 'decor', 'fora'] as const).map((side) => [side, b.rows.filter((r) => r.side === side)] as const).filter(([, l]) => l.length).map(([side, list]) => { const cash = parts.costs && side !== 'fora'; return <section key={side}><h2>{side === 'obra' ? 'Obra' : side === 'decor' ? 'Decoração' : 'Outros itens da planta'}</h2><table><thead><tr><th>Item</th><th>Quantidade</th><th>Observação</th>{cash && <><th>Preço</th><th>Total</th></>}</tr></thead>
        <tbody>{groups(list).flatMap(([g, l]) => [<tr key={g}><th colSpan={5}>{g}</th></tr>, ...l.map((r) => <tr key={r.key}><td>{r.name}</td><td>{qty(r)}</td><td>{r.note}</td>{cash && <><td>{money(r.price)}</td><td>{money(r.sum)}</td></>}</tr>)])}
          {cash && <tr><th colSpan={4}>Total</th><th>{money(b[side])}</th></tr>}</tbody></table></section>; })}
      {parts.photos && shots.length > 0 && <section className="photos"><h2>Imagens</h2>{shots.map((s) => <Pic key={s.id} s={s} />)}</section>}
    </div>, document.body)}
  </>;
}
