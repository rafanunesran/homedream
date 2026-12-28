import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, Copy, House, Palette, RotateCw, Trash2, X } from 'lucide-react';
import { ROOF_COLORS } from '../model/catalog';
import { facing, fitsKind, overlapsRoof, PANEL, panelGrid, ROOF_EXTRAS, ROOF_KINDS, roofAt, roofTop } from '../model/roof';
import { ROOF, type Roof, type RoofExtra, type RoofExtraKind } from '../model/types';
import { closeRoof, closeSelected, duplicateSelected, editRoof, editRoofExtra, removeSelected, rotateSelected, select, useEditor } from '../store';
import { Check, NumField, Segment, Swatches } from './fields';
import { flash } from './dialog';

const KINDS = { sem: 'Sem', plana: 'Laje', uma: '1 água', duas: '2 águas', quatro: '4 águas', mansarda: 'Mansarda' };

/** Tipo, inclinação e cor do telhado, que fica sempre no último andar. */
export function RoofFields() {
  const roof = useEditor((s) => s.project!.floors.at(-1)!.roof);
  return <>
    <Segment label="Tipo" value={roof?.kind ?? 'sem'} options={KINDS} onChange={(k) => editRoof(k === 'sem' ? null : { kind: k as Roof['kind'], ...(k === 'plana' ? { color: '#cfc3ae' } : roof?.kind === 'plana' ? { color: ROOF.color } : {}) })} />
    {roof && <>
      {roof.kind !== 'plana' && <NumField label="Inclinação" unit="°" min={5} max={60} value={roof.pitch} onChange={(pitch) => editRoof({ pitch })} />}
      <NumField label="Beiral" min={0} max={200} value={roof.over} onChange={(over) => editRoof({ over })} />
      <Swatches label="Cor" colors={ROOF_COLORS} value={roof.color} onChange={(color) => editRoof({ color })} />
      {(roof.kind === 'uma' || roof.kind === 'duas' || roof.kind === 'mansarda') && <Check label="Virar o caimento" value={roof.turn} onChange={(turn) => editRoof({ turn })} />}
      <NumField label="Platibanda (mureta em volta)" min={0} max={200} value={roof.parapet ?? 0} onChange={(v) => editRoof({ parapet: v || undefined })} />
    </>}
  </>;
}

/** Miniatura 3D da peça. */
function Pic({ kind }: { kind: RoofExtraKind }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let live = true, stop = () => { live = false; };
    void import('../editor/thumbs').then((t) => { if (live) { const drop = t.askRoof(kind, setUrl); stop = () => { live = false; drop(); }; } }).catch(() => {});
    return () => stop();
  }, [kind]);
  return <span className="thumb">{url ? <img src={url} alt="" draggable={false} /> : <House size={34} strokeWidth={1.2} />}</span>;
}

function Bar({ title, children }: { title: string; children: ReactNode }) {
  return <div className="head"><b className="title">{title}</b>{children}</div>;
}

/** Painel da vista do telhado: o que dá para colocar e como ele é. */
export function RoofPanel() {
  const floor = useEditor((s) => s.project!.floors.at(-1)!), kind = useEditor((s) => s.roofKind);
  const [style, setStyle] = useState(false), roof = floor.roof;
  const empty = useMemo(() => !!roof && !roofTop(floor).length, [floor.walls, roof]);
  const row = useRef<HTMLDivElement>(null);
  // Traz para a vista a peça que já veio escolhida do catálogo.
  useEffect(() => { row.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [kind]);
  const list = roof?.extras ?? [];
  if (!roof || empty) return <section className="panel roofpanel" aria-label="Telhado">
    <Bar title={empty ? 'Telhado' : 'A casa está sem telhado'}><button className="btn icon" aria-label="Sair do telhado" onClick={closeRoof}><X size={18} /></button></Bar>
    {empty ? <p className="quiet how">O telhado cobre os cômodos do último andar, e “{floor.name}” ainda não tem um cômodo fechado. Desenhe um e volte aqui.</p>
      : <><p className="quiet how">Escolha um tipo para ver o telhado e colocar itens nele.</p>
        <div className="roofkinds">{(['duas', 'quatro', 'uma', 'plana', 'mansarda'] as const).map((k) => <button key={k} className="btn" onClick={() => editRoof({ kind: k, ...(k === 'plana' ? { color: '#cfc3ae' } : {}) })}>{KINDS[k]}</button>)}</div></>}
  </section>;
  return <section className="panel roofpanel" aria-label="Telhado">
    <Bar title={style ? 'Tipo e cor' : 'Colocar no telhado'}>
      <button className="btn" aria-pressed={style} onClick={() => setStyle(!style)}><Palette size={17} />Tipo e cor</button>
    </Bar>
    {style ? <div className="fields"><RoofFields /></div> : <>
      <div className="rooftiles" ref={row}>
        {ROOF_KINDS.filter((k) => fitsKind(roof, k)).map((k) => <button key={k} aria-pressed={kind === k} onClick={() => useEditor.setState({ roofKind: kind === k ? null : k, selection: null })}><Pic kind={k} />{ROOF_EXTRAS[k].name}</button>)}
      </div>
      {list.length > 0 && <div className="chips" role="group" aria-label="Já no telhado"><span className="quiet">Já no telhado:</span>{list.map((e, n) => <button key={e.id} disabled={!fitsKind(roof, e.kind)} onClick={() => select({ type: 'roof', id: e.id })}>{n + 1}. {ROOF_EXTRAS[e.kind].name}</button>)}</div>}
    </>}
  </section>;
}

const SIZES = { w: 'Largura', d: 'Comprimento', h: 'Altura' };

/** Ajustes da peça escolhida no telhado. */
export function RoofInspector({ id }: { id: string }) {
  const project = useEditor((s) => s.project!), floor = project.floors.at(-1)!, list = floor.roof?.extras ?? [], e = list.find((k) => k.id === id);
  const [open, setOpen] = useState(false);
  const top = useMemo(() => roofTop(floor), [floor.walls, floor.roof]);
  if (!e) return null;
  const def = ROOF_EXTRAS[e.kind], at = roofAt(top, e.x, e.y), sun = e.kind === 'solar' || e.kind === 'aquecedor', { cols, rows } = panelGrid(e);
  const set = (v: Partial<RoofExtra>) => { if (!editRoofExtra(id, (k) => { Object.assign(k, v); })) flash('Esse tamanho não cabe em nenhum lado do telhado.'); };
  const turn = () => { const old = e.rot ?? 0; rotateSelected(90); if ((useEditor.getState().project!.floors.at(-1)!.roof?.extras?.find((k) => k.id === id)?.rot ?? 0) === old) flash('Virada assim, a peça não cabe no telhado.'); };
  const full = overlapsRoof(top, e, list), side = at ? facing(e, at, project.sun?.north ?? 0) : '';
  return <section className={`panel inspector ${open ? 'open' : ''}`} aria-label="Ajustes">
    <div className="head">
      <button className="title" aria-expanded={open} onClick={() => setOpen(!open)}><b>{def.name}</b>{open ? <ChevronDown size={18} /> : <ChevronUp size={18} />}</button>
      {e.kind !== 'lucarna' && <button className="btn icon" aria-label="Girar 90 graus" onClick={turn}><RotateCw size={18} /></button>}
      <button className="btn icon" aria-label="Duplicar" onClick={duplicateSelected}><Copy size={18} /></button>
      <button className="btn icon" aria-label="Excluir" onClick={removeSelected}><Trash2 size={18} /></button>
      <button className="btn icon" aria-label="Fechar ajustes" onClick={closeSelected}><X size={18} /></button>
    </div>
    <p className="quiet how">{full ? 'Está em cima de outra peça. Arraste para um lugar livre.' : sun ? `Virado para o ${side}. No Brasil, o lado norte recebe mais sol.` : 'Arraste a peça para mudar de lugar.'}</p>
    <div className="fields">
      {e.kind === 'solar' && <>
        <NumField label="Placas por fileira" unit="un" min={1} max={12} value={cols} onChange={(n) => set({ w: n * PANEL.w })} />
        <NumField label="Fileiras" unit="un" min={1} max={6} value={rows} onChange={(n) => set({ d: n * PANEL.d })} />
        <p className="quiet wide">{cols * rows === 1 ? '1 placa' : `${cols * rows} placas`} de 1,10 × 1,70 m.</p>
      </>}
      {def.size.map((k) => <NumField key={k} label={k === 'w' && !def.size.includes('d') ? 'Diâmetro' : SIZES[k]} min={30} max={600} value={e[k]} onChange={(v) => set(k === 'w' && !def.size.includes('d') ? { w: v, d: v } : { [k]: v })} />)}
      {def.hole && <p className="quiet wide">A abertura desce até o teto do cômodo de baixo. Use Passear para ver a luz entrando.</p>}
    </div>
  </section>;
}
