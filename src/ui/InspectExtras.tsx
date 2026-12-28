import { Bookmark, Grid3x3, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceAround, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceAround, Group, Lock, Ungroup, Utensils } from 'lucide-react';
import type { Area, AreaKind, Dim, Floor, Label, Line, LineKind, Note, Selection } from '../model/types';
import { uid } from '../model/types';
import { AREAS, ITEM_COLORS, LINES } from '../model/catalog';
import { earthTube, TUBE, tubeHeights, ventAt, tubeNotes } from '../model/earthTube';
import { align, distribute, type Align } from '../model/arrange';
import { dist, roomFaces, signedArea } from '../model/geometry';
import { useEditor, editFloor, editItems, hasLook, pasteLook, select } from '../store';
import { Check, Fold, ImageButton, NumField, Segment, Select, Swatches } from './fields';
import { saveSet } from './sets';
import { show } from './dialog';
import { meters, sqm } from './format';

const AREA_NAMES = Object.fromEntries(Object.entries(AREAS).map(([k, a]) => [k, a.name])) as Record<AreaKind, string>;
const LINE_NAMES = Object.fromEntries(Object.entries(LINES).map(([k, a]) => [k, a.name])) as Record<LineKind, string>;

function find(f: Floor, s: Selection) {
  return {
    label: s?.type === 'label' ? f.labels?.find((k) => k.id === s.id) : undefined,
    note: s?.type === 'note' ? f.notes?.find((k) => k.id === s.id) : undefined,
    dim: s?.type === 'dim' ? f.dims?.find((k) => k.id === s.id) : undefined,
    line: s?.type === 'line' ? f.lines?.find((k) => k.id === s.id) : undefined,
    area: s?.type === 'area' ? f.areas?.find((k) => k.id === s.id) : undefined,
  };
}
export function extraTitle(f: Floor, s: Selection): string | null {
  if (s?.type === 'many') return `${s.ids.length} itens`;
  const { label, note, dim, line, area } = find(f, s);
  return label ? 'Texto' : note ? 'Nota' : dim ? `Cota de ${meters(dist(dim.a, dim.b))}` : line ? LINES[line.kind].name : area ? area.name || AREAS[area.kind].name : null;
}

const ALIGNS: [Align, string, typeof Group][] = [
  ['esquerda', 'Alinhar à esquerda', AlignStartVertical], ['centroX', 'Alinhar pelo centro', AlignCenterVertical], ['direita', 'Alinhar à direita', AlignEndVertical],
  ['topo', 'Alinhar em cima', AlignStartHorizontal], ['centroY', 'Alinhar pelo meio', AlignCenterHorizontal], ['base', 'Alinhar embaixo', AlignEndHorizontal],
];

export function ExtraFields({ floor, sel }: { floor: Floor; sel: NonNullable<Selection> }) {
  const { label, note, dim, line, area } = find(floor, sel);
  const put = <T extends Label | Note | Dim | Line | Area>(key: 'labels' | 'notes' | 'dims' | 'lines' | 'areas', v: Partial<T>) => editFloor((f) => { Object.assign((f[key] as { id: string }[]).find((k) => k.id === sel.id)!, v); });

  if (sel.type === 'many') {
    const items = floor.items.filter((i) => sel.ids.includes(i.id)), grouped = items.every((i) => i.group && i.group === items[0].group);
    const pick = (fn: (l: typeof items) => void) => editFloor((f) => fn(f.items.filter((i) => sel.ids.includes(i.id))));
    return <>
      <div className="icons wide">{ALIGNS.map(([k, n, I]) => <button key={k} className="btn icon" aria-label={n} title={n} onClick={() => pick((l) => align(l, k))}><I size={18} /></button>)}
        <button className="btn icon" aria-label="Espaçar na horizontal" title="Espaçar na horizontal" disabled={items.length < 3} onClick={() => pick((l) => distribute(l, 'x'))}><AlignHorizontalSpaceAround size={18} /></button>
        <button className="btn icon" aria-label="Espaçar na vertical" title="Espaçar na vertical" disabled={items.length < 3} onClick={() => pick((l) => distribute(l, 'y'))}><AlignVerticalSpaceAround size={18} /></button></div>
      <div className="pair wide">
        <button className="btn" onClick={() => { const g = grouped ? undefined : uid(); editItems((i) => { i.group = g; }); }}>{grouped ? <Ungroup size={17} /> : <Group size={17} />}{grouped ? 'Desagrupar' : 'Agrupar'}</button>
        <button className="btn" onClick={() => { const on = !items.every((i) => i.locked); editItems((i) => { i.locked = on || undefined; }); }}><Lock size={17} />{items.every((i) => i.locked) ? 'Destravar' : 'Travar'}</button>
      </div>
      {items.some((i) => i.mod) && items[0].group && <button className="btn main wide" onClick={() => show('cozinha', items[0].group)}><Utensils size={17} />Editar a cozinha planejada</button>}
      <button className="btn" onClick={() => show('repetir')}><Grid3x3 size={17} />Repetir</button>
      <button className="btn" onClick={() => saveSet(items)}><Bookmark size={17} />Guardar conjunto</button>
      <Swatches label="Cor de todos" colors={ITEM_COLORS} value={items[0]?.color ?? '#ffffff'} onChange={(c) => editItems((i) => { i.color = c; })} />
      {hasLook('item') && <button className="btn wide" onClick={pasteLook}>Colar aparência em todos</button>}
      <button className="btn wide" onClick={() => { const on = !items.every((i) => i.hidden); editItems((i) => { i.hidden = on || undefined; }); }}>{items.every((i) => i.hidden) ? 'Mostrar' : 'Esconder'}</button>
    </>;
  }
  if (label) return <>
    <label className="field wide"><span>Texto</span><textarea rows={2} value={label.text} maxLength={200} placeholder="Escreva aqui" onChange={(e) => put<Label>('labels', { text: e.target.value })} /></label>
    <NumField label="Tamanho" min={8} max={200} value={label.size} onChange={(size) => put<Label>('labels', { size })} />
    <NumField label="Giro" unit="°" min={-360} max={360} value={label.rot} onChange={(rot) => put<Label>('labels', { rot })} />
    <Swatches label="Cor" colors={['#1d3a30', '#2c684c', '#a8322a', '#4f7f4a']} value={label.color} onChange={(color) => put<Label>('labels', { color })} />
  </>;
  if (note) return <>
    <label className="field wide"><span>Anotação</span><textarea rows={3} value={note.text} maxLength={500} placeholder="Ex.: conferir a tomada desta parede" onChange={(e) => put<Note>('notes', { text: e.target.value })} /></label>
    {note.img && <img className="wide notepic" src={note.img} alt="Foto da nota" />}
    <ImageButton label={note.img ? 'Trocar a foto' : 'Pôr uma foto'} max={700} limit={70_000} onPick={(i) => put<Note>('notes', { img: i.src })} />
    {note.img && <button className="btn wide" onClick={() => put<Note>('notes', { img: undefined })}>Tirar a foto</button>}
    <Check label="Resolvida" value={note.done} onChange={(done) => put<Note>('notes', { done })} />
  </>;
  if (dim) return <><NumField label="Afastamento" min={-500} max={500} value={dim.off} onChange={(off) => put<Dim>('dims', { off })} /><p className="quiet wide">Arraste a cota para afastar da parede.</p></>;
  if (line) {
    const total = line.pts.slice(1).reduce((s, p, i) => s + dist(p, line.pts[i]), 0);
    if (line.kind === 'canadense') {
      const project = useEditor.getState().project!, t = tubeHeights(project, floor, line), e = earthTube(line), set = (v: Partial<Line>) => put<Line>('lines', v);
      return <>
        <Segment label="Entrada de ar" value={line.high ? 'alto' : 'chao'} options={{ chao: 'Perto do chão', alto: 'Acima do telhado' }} onChange={(k) => set({ high: k === 'alto' || undefined })} />
        <p className="quiet wide">{t.intake ? `O duto sobe ${meters(t.intake)} e passa do telhado do último andar.` : 'O usual: ar mais fresco, na sombra, a uns 1,4 m do chão ou mais.'}</p>
        <Check label="Saída de ar quente pelo telhado" value={!!t.vent} onChange={(v) => set({ vent: !v ? null : ventAt({ ...line, vent: undefined }, roomFaces(floor)) ? undefined : line.pts.at(-1) })} />
        {t.vent && <p className="quiet wide">Sai do teto deste andar e termina a {meters(t.vent.to)} do chão, acima do telhado do último andar. Arraste o círculo na planta para mudar de lugar.</p>}
        <NumField label="Diâmetro do tubo" min={5} max={60} value={line.w} onChange={(w) => set({ w })} />
        <NumField label="Profundidade" unit="m" min={50} max={600} value={line.h} onChange={(h) => set({ h })} />
        <NumField label="Tubos lado a lado" unit="un" min={1} max={8} value={line.tubes ?? 1} onChange={(v) => set({ tubes: Math.round(v) })} />
        <NumField label="Ar lá fora no calor" unit="°C" min={15} max={50} value={line.air ?? TUBE.air} onChange={(air) => set({ air })} />
        <NumField label="Média do ano na cidade" unit="°C" min={5} max={32} value={line.ground ?? TUBE.ground} onChange={(ground) => set({ ground })} />
        <dl className="facts wide">
          <div><dt>Ar entra na casa perto de</dt><dd>{Math.round(e.out)} °C</dd></div>
          <div><dt>Refresca cerca de</dt><dd>{Math.round(e.drop)} °C</dd></div>
          <div><dt>Tubo enterrado</dt><dd>{meters(e.total * 100)}</dd></div>
          <div><dt>Vazão de ar</dt><dd>{Math.round(e.flow / 10) * 10} m³/h</dd></div>
        </dl>
        {tubeNotes(line).map((t) => <p key={t} className="quiet wide">{t}</p>)}
        <Fold title="O que o projeto precisa">
          <ul className="list wide"><li>Entrada de ar com filtro e tela, longe de lixo, fossa e escapamento.</li><li>Tubo de PEAD com paredes lisas, com caimento de 2% até a caixa de condensado.</li><li>Caixa de condensado com dreno, para a água não ficar parada no tubo.</li><li>Ventilador que mantenha o ar entre 1,5 e 3,5 m/s.</li><li>Sondagem do solo e do lençol freático antes de cavar.</li></ul>
          <p className="quiet wide">Os números são uma estimativa para comparar opções. O projeto precisa de um engenheiro.</p>
        </Fold>
        <Check label="Mostrar o tubo enterrado no 3D" value={!line.buried} onChange={(v) => set({ buried: v ? undefined : true })} />
        <Swatches label="Cor" colors={ITEM_COLORS} value={line.color} onChange={(color) => set({ color })} />
      </>;
    }
    return <>
      <Select wide label="Tipo" value={line.kind} options={LINE_NAMES} onChange={(kind) => put<Line>('lines', { kind, color: LINES[kind].color, w: LINES[kind].w, h: LINES[kind].h })} />
      <NumField label="Espessura" min={1} max={200} value={line.w} onChange={(w) => put<Line>('lines', { w })} />
      {line.h > 0 && <NumField label="Altura" min={10} max={600} value={line.h} onChange={(h) => put<Line>('lines', { h })} />}
      <Swatches label="Cor" colors={ITEM_COLORS} value={line.color} onChange={(color) => put<Line>('lines', { color })} />
      <p className="quiet wide">Comprimento total: {meters(total)}.</p>
    </>;
  }
  if (area) return <>
    <Select wide label="Tipo" value={area.kind} options={AREA_NAMES} onChange={(kind) => put<Area>('areas', { kind, h: AREAS[kind].h, color: undefined, name: area.name === AREAS[area.kind].name ? AREAS[kind].name : area.name })} />
    <label className="field wide"><span>Nome</span><input value={area.name} maxLength={40} onChange={(e) => put<Area>('areas', { name: e.target.value })} /></label>
    {area.kind !== 'vao' && area.kind !== 'lote' && <>
      <NumField label="Altura" min={0} max={400} value={area.h} onChange={(h) => put<Area>('areas', { h })} />
      {(area.kind === 'grama' || area.kind === 'terra' || area.kind === 'areia') && <Check label="Relevo arredondado, como um morro" value={!!area.dome} onChange={(v) => put<Area>('areas', { dome: v || undefined, h: v && area.h < 20 ? 60 : area.h })} />}
      <NumField label="Subida no 1º lado" min={0} max={400} value={area.slope ?? 0} onChange={(v) => put<Area>('areas', { slope: v || undefined })} />
      <Swatches label="Cor" colors={ITEM_COLORS} value={area.color ?? AREAS[area.kind].color} onChange={(color) => put<Area>('areas', { color })} />
      {area.color && <button className="btn wide" onClick={() => put<Area>('areas', { color: undefined })}>Voltar ao material</button>}
    </>}
    {area.kind === 'lote' && <NumField label="Recuo obrigatório" unit="m" min={0} max={3000} value={area.setback ?? 0} onChange={(v) => put<Area>('areas', { setback: v || undefined })} />}
    <p className="quiet wide">{sqm(Math.abs(signedArea(area.pts)))} e {area.pts.length} pontos.</p>
    <button className="btn wide" onClick={() => { editFloor((f) => { const l = f.areas!, i = l.findIndex((k) => k.id === area.id); l.push(...l.splice(i, 1)); }); select(sel); }}>Trazer para a frente</button>
  </>;
  return null;
}
