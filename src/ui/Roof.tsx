import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Ban, ChevronDown, ChevronUp, Copy, Grid2x2Check, Palette, RotateCw, Trash2, X, DoorClosed, DoorOpen } from 'lucide-react';
import { ROOF_COLORS } from '../model/catalog';
import { facing, fitsKind, levelOf, overlapsRoof, PANEL, panelGrid, ROOF_EXTRAS, ROOF_KINDS, ROOF_SETS, roofAt, roofLevels, isAccess } from '../model/roof';
import { roofArea } from '../model/roofArea';
import { wallShape } from '../model/geometry';
import { floorBounds } from '../editor/Plan2D';
import { type Pt, type Room, type RoofExtra } from '../model/types';
import { closeRoof, closeSelected, duplicateSelected, editRoof, editRoofExtra, removeSelected, roofRoom, rotateSelected, select, useEditor, toggleAccess } from '../store';
import { Check, NumField, Swatches } from './fields';
import { flash } from './dialog';
import { RoofKindThumb, RoofThumb } from './Catalog';
import { ROOF_TYPE_LIST, ROOF_TYPES, switchKind } from '../model/roofTypes';

/** Todos os tipos, cada um com a imagem de uma casinha. */
function Kinds({ empty }: { empty?: boolean }) {
  const roof = useEditor((s) => s.project!.floors.at(-1)!.roof), row = useRef<HTMLDivElement>(null);
  // Mostra o tipo atual sem rolar o painel para baixo.
  useEffect(() => { const box = row.current!, k = box.querySelector<HTMLElement>('[aria-pressed=true]'); if (k) box.scrollLeft = k.offsetLeft - box.offsetLeft - (box.clientWidth - k.offsetWidth) / 2; }, []);
  return <div className="rooftiles kinds" ref={row} role="group" aria-label="Tipo de telhado">
    {!empty && <button aria-pressed={!roof} onClick={() => editRoof(null)}><span className="thumb"><Ban size={34} strokeWidth={1.2} /></span>Sem telhado</button>}
    {ROOF_TYPE_LIST.map((k) => <button key={k} aria-pressed={roof?.kind === k} onClick={() => editRoof(switchKind(roof, k))}><RoofKindThumb kind={k} />{ROOF_TYPES[k].name}</button>)}
  </div>;
}

/** Tipo, inclinação e cor do telhado, que fica sempre no último andar. */
export function RoofFields() {
  const roof = useEditor((s) => s.project!.floors.at(-1)!.roof), def = roof && ROOF_TYPES[roof.kind];
  return <>
    <Kinds />
    {roof && <>
      {roof.kind !== 'plana' && <NumField label="Inclinação" unit="°" min={roof.kind === 'embutido' ? 2 : 5} max={def!.max ?? 60} value={roof.pitch} onChange={(pitch) => editRoof({ pitch })} />}
      {roof.kind !== 'embutido' && <NumField label="Beiral" min={0} max={200} value={roof.over} onChange={(over) => editRoof({ over })} />}
      <Swatches label="Cor" colors={ROOF_COLORS} value={roof.color} onChange={(color) => editRoof({ color })} />
      {def!.turn && <Check label="Virar o caimento" value={roof.turn} onChange={(turn) => editRoof({ turn })} />}
      {def!.flip && <Check label={def!.flip === 'u' ? 'Trocar as pontas' : 'Trocar os lados'} value={!!roof.flip} onChange={(v) => editRoof({ flip: v || undefined })} />}
      <NumField label={roof.kind === 'embutido' ? 'Platibanda (sobe sozinha para esconder o telhado)' : 'Platibanda (mureta em volta)'} min={0} max={200} value={roof.parapet ?? 0} onChange={(v) => editRoof({ parapet: v || undefined })} />
    </>}
  </>;
}

function Bar({ title, children }: { title: string; children: ReactNode }) {
  return <div className="head"><b className="title">{title}</b>{children}</div>;
}

const loops = (l: Pt[][]) => l.map((p) => `M${p.map((q) => `${q.x} ${q.y}`).join('L')}Z`).join('');

/** Planta de cada andar para ligar e desligar o telhado de cada cômodo. */
function Where() {
  const floors = useEditor((s) => s.project!.floors);
  const list = useMemo(() => floors.map((floor, i) => ({ floor, ...roofArea(floor, floors.slice(i + 1)) })).filter((k) => k.rooms.length).reverse(), [floors]);
  const [id, setId] = useState(''), at = list.find((k) => k.floor.id === id) ?? list[0];
  if (!at) return <p className="quiet how">Nenhum andar tem cômodo fechado sem outro andar em cima.</p>;
  const b = floorBounds({ ...at.floor, items: [] }), m = 30, size = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 24;
  return <div className="where">
    <p className="quiet how">Toque nos cômodos para pôr ou tirar o telhado.</p>
    {list.length > 1 && <div className="chips" role="group" aria-label="Andar">{list.map(({ floor }) => <button key={floor.id} aria-pressed={floor === at.floor} onClick={() => setId(floor.id)}>{floor.name}</button>)}</div>}
    <svg className="floor-preview" viewBox={`${b.x0 - m} ${b.y0 - m} ${b.x1 - b.x0 + 2 * m} ${b.y1 - b.y0 + 2 * m}`} role="group" aria-label={`Telhado em ${at.floor.name}`}>
      {at.rooms.map(({ room, face, on }) => <path key={room.id} d={loops([face.poly, ...face.holes])} fillRule="evenodd" className={on ? 'roofed' : 'open'} />)}
      <path d={at.above.flat().map((r) => `M${r.map((p) => p.join(' ')).join('L')}Z`).join('')} fillRule="evenodd" className="upper" />
      {at.floor.walls.map((w) => <polygon key={w.id} points={wallShape(w, at.floor.walls).poly.map((q) => `${q.x},${q.y}`).join(' ')} className="under" />)}
      {at.rooms.map(({ room, face, on, open }) => {
        const flip = () => roofRoom(at.floor.id, room.id, !on), part = open < 0.97;
        return <g key={room.id} role="checkbox" aria-checked={on} aria-label={room.name} tabIndex={0} className="pick" onClick={flip} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } }}>
          <path d={loops([face.poly, ...face.holes])} fillRule="evenodd" />
          <text x={room.x} y={room.y} fontSize={size} textAnchor="middle">{room.name}</text>
          <text x={room.x} y={room.y + size * 1.2} fontSize={size * 0.9} textAnchor="middle">{on ? '✓ com telhado' : 'sem telhado'}{part ? ' (parte)' : ''}</text>
        </g>;
      })}
    </svg>
    <p className="quiet how key"><span><i className="roofed" />Com telhado</span><span><i className="open" />Sem telhado</span>{at.above.length > 0 && <span><i className="upper" />Outro andar em cima</span>}</p>
  </div>;
}

/** Ligar ou desligar o telhado pelo ajuste do cômodo. Some quando há outro andar em cima. */
export function RoofCheck({ floorId, room }: { floorId: string; room: Room }) {
  const floors = useEditor((s) => s.project!.floors), i = floors.findIndex((f) => f.id === floorId), kind = floors.at(-1)!.roof?.kind;
  const at = useMemo(() => (kind && i >= 0 ? roofArea(floors[i], floors.slice(i + 1)).rooms.find((k) => k.room.id === room.id) : undefined), [floors, i, kind, room.id]);
  return at ? <Check label="Telhado em cima" value={at.on} onChange={(v) => roofRoom(floorId, room.id, v)} /> : null;
}

/** Painel da vista do telhado: o que dá para colocar e como ele é. */
export function RoofPanel() {
  const floor = useEditor((s) => s.project!.floors.at(-1)!), kind = useEditor((s) => s.roofKind);
  const tab = useEditor((s) => s.roofTab), roof = floor.roof;
  const floors = useEditor((s) => s.project!.floors), levels = useMemo(() => roofLevels(floors), [floors]);
  const empty = !!roof && floors.every((f) => !f.rooms.length);
  const row = useRef<HTMLDivElement>(null);
  // Traz para a vista a peça que já veio escolhida do catálogo.
  useEffect(() => { row.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [kind]);
  const [set, setSet] = useState('');
  const list = roof?.extras ?? [];
  const open = (k: 'tipo' | 'onde') => { useEditor.setState({ roofKind: null, roofTab: tab === k ? 'pecas' : k }); };
  if (!roof || empty) return <section className="panel roofpanel" aria-label="Telhado">
    <Bar title={empty ? 'Telhado' : 'A casa está sem telhado'}><button className="btn icon" aria-label="Sair do telhado" onClick={closeRoof}><X size={18} /></button></Bar>
    {empty ? <p className="quiet how">A casa ainda não tem um cômodo fechado. Desenhe um e volte aqui.</p>
      : <><p className="quiet how">Escolha um tipo para ver o telhado e colocar itens nele.</p>
        <Kinds empty /></>}
  </section>;
  return <section className="panel roofpanel" aria-label="Telhado">
    <Bar title={{ pecas: 'Colocar no telhado', tipo: 'Tipo e cor', onde: 'Onde tem telhado' }[tab]}>
      <button className="btn" aria-label="Onde tem telhado" aria-pressed={tab === 'onde'} onClick={() => open('onde')}><Grid2x2Check size={17} />Onde</button>
      <button className="btn" aria-label="Tipo e cor" aria-pressed={tab === 'tipo'} onClick={() => open('tipo')}><Palette size={17} />Tipo</button>
    </Bar>
    {tab === 'tipo' ? <div className="fields"><RoofFields /></div> : tab === 'onde' ? <Where /> : <>
      {levels.length > 1 && <p className="quiet how">Dá para tocar em qualquer nível: {levels.map((l) => l.floor.name).join(' ou ')}.</p>}
      <div className="chips" role="group" aria-label="Filtrar">{ROOF_SETS.filter((g) => ROOF_KINDS.some((k) => ROOF_EXTRAS[k].set === g && fitsKind(roof, k))).map((g) => <button key={g} aria-pressed={set === g} onClick={() => { setSet(set === g ? '' : g); row.current!.scrollLeft = 0; }}>{g}</button>)}</div>
      <div className="rooftiles" ref={row}>
        {ROOF_KINDS.filter((k) => fitsKind(roof, k) && (!set || ROOF_EXTRAS[k].set === set)).map((k) => <button key={k} aria-pressed={kind === k} onClick={() => useEditor.setState({ roofKind: kind === k ? null : k, selection: null })}><RoofThumb kind={k} />{ROOF_EXTRAS[k].name}</button>)}
      </div>
      {list.length > 0 && <div className="chips" role="group" aria-label="Já no telhado"><span className="quiet">Já no telhado:</span>{list.map((e, n) => <button key={e.id} disabled={!fitsKind(roof, e.kind)} onClick={() => select({ type: 'roof', id: e.id })}>{n + 1}. {ROOF_EXTRAS[e.kind].name}{levels.length > 1 && ` (${levelOf(levels, e)?.floor.name ?? 'fora do telhado'})`}</button>)}</div>}
    </>}
  </section>;
}

const SIZES = { w: 'Largura', d: 'Comprimento', h: 'Altura' };

/** Ajustes da peça escolhida no telhado. */
export function RoofInspector({ id }: { id: string }) {
  const project = useEditor((s) => s.project!), all = project.floors.at(-1)!.roof?.extras ?? [], e = all.find((k) => k.id === id);
  const [open, setOpen] = useState(false);
  const levels = useMemo(() => roofLevels(project.floors), [project.floors]);
  if (!e) return null;
  const level = levelOf(levels, e), top = level?.top ?? [], list = all.filter((k) => levelOf(levels, k) === level);
  const def = ROOF_EXTRAS[e.kind], at = roofAt(top, e.x, e.y), sun = e.kind === 'solar' || e.kind === 'aquecedor', { cols, rows } = panelGrid(e);
  // Peça redonda tem uma medida só para os dois lados.
  const round = !def.size.includes('d') && e.w === e.d;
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
    <p className="quiet how">{full ? 'Está em cima de outra peça. Arraste para um lugar livre.' : sun ? `Virado para o ${side}. No Brasil, o lado norte recebe mais sol.` : levels.length > 1 ? 'Arraste a peça para mudar de lugar ou de nível.' : 'Arraste a peça para mudar de lugar.'}{levels.length > 1 && level ? ` Nível: ${level.floor.name}.` : ''}</p>
    <div className="fields">
      {e.kind === 'solar' && <>
        <NumField label="Placas por fileira" unit="un" min={1} max={12} value={cols} onChange={(n) => set({ w: n * PANEL.w })} />
        <NumField label="Fileiras" unit="un" min={1} max={6} value={rows} onChange={(n) => set({ d: n * PANEL.d })} />
        <p className="quiet wide">{cols * rows === 1 ? '1 placa' : `${cols * rows} placas`} de 1,10 × 1,70 m.</p>
      </>}
      {def.size.map((k) => <NumField key={k} label={k === 'w' && round ? 'Diâmetro' : SIZES[k]} min={30} max={600} value={e[k]} onChange={(v) => set(k === 'w' && round ? { w: v, d: v } : { [k]: v })} />)}
      {isAccess(e) && <><button className="btn wide" onClick={() => toggleAccess(e.id)}>{e.open ? <DoorClosed size={17} /> : <DoorOpen size={17} />}{e.open ? 'Fechar' : 'Abrir'}</button><p className="quiet wide">{e.kind === 'alcapao' ? 'Ponha em cima de uma escada marinheiro ou de sótão do último andar. Em Passear, dá para subir por ela até o telhado.' : 'Ponha em cima da escada do último andar. A laje se abre onde a escada passa, e em Passear dá para subir e sair pela porta.'}</p></>}
      {def.hole && !isAccess(e) && <p className="quiet wide">A abertura desce até o teto do cômodo de baixo. Use Passear para ver a luz entrando.</p>}
    </div>
  </section>;
}
