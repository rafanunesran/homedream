import { useEffect, useRef, useState } from 'react';
import { FileUp, Fullscreen, LayoutList, Lightbulb, ListChecks, ScanEye, Smartphone, TriangleAlert, Utensils, ArrowDown, ArrowUp, BoxSelect, Camera as CameraIcon, Clapperboard, Download, FileJson, FlipHorizontal2, History, Image as ImageIcon, Images, Keyboard, Link as LinkIcon, MapPin, Move, Plus, Printer, Receipt, RotateCw, Ruler, Scaling, Sofa, Sparkles, Trash2, Type, UserRound, Weight, X, type LucideIcon } from 'lucide-react';
import type { AreaKind, Backdrop, Layer, LineKind, Prefs, Roof, RoofExtra, RoofExtraKind, Sun } from '../model/types';
import { ROOF, SUN, uid } from '../model/types';
import { AREAS, LINES, ROOF_COLORS, WALL_COLORS } from '../model/catalog';
import { transformFloor } from '../model/arrange';
import { addRoom, applyStyle, furnishFloor, KINDS, SHAPES, shapePoints, STYLES, type Kind, type Shape } from '../model/generate';
import { dxf } from '../model/report';
import { ROOF_EXTRAS } from '../model/roof';
import { syncRooms } from '../model/geometry';
import { floorBounds } from '../editor/Plan2D';
import { setLook, stage, useLook, type Flat, type Look } from '../editor/look';
import { useAccount } from '../storage/sync';
import { addBasement, copyFloor, editFloor, editProject, editQuiet, moveFloor, removeFloor, select, setPrefs, setTool, showFloor, useEditor, useFloor, usePrefs } from '../store';
import { STATUS } from './Account';
import { PdfPick } from './Extras';
import { Finder } from './Finder';
import { dropSet, loadSets, placeSet, renameSet } from './sets';
import { flash, show } from './dialog';
import { Check, Dialog, Fold, ImageButton, NumField, Segment, Select, Slider, Swatches } from './fields';
import { download, exportProject, fileName, planImage, planSvg } from './files';
import { film, shoot, shoot360, SIZES, type Size } from './shots';

const close = () => useEditor.setState({ panel: null });
function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="panel menu" aria-label={title}><div className="head"><b className="title">{title}</b><button className="btn icon" aria-label="Fechar" onClick={close}><X size={18} /></button></div><div className="fields">{children}</div></section>;
}
const Tool = ({ icon: I, children, onClick, on }: { icon: LucideIcon; children: string; onClick: () => void; on?: boolean }) => <button className="btn tool" aria-pressed={on} onClick={onClick}><I size={20} />{children}</button>;

/* ---------- Mais ferramentas ---------- */

const SHAPE_ICON: Record<Shape, string> = {
  ret: 'M6 10h36v28H6z', L: 'M8 8h18v14h14v18H8z', T: 'M6 8h36v14H30v18H18V22H6z', U: 'M6 8h12v16h12V8h12v32H6z', chanfro: 'M6 8h24l12 12v20H6z', hex: 'M14 8h20l10 16-10 16H14L4 24z', redondo: 'M24 7a17 17 0 1 0 .01 0',
};
function Shapes() {
  const [shape, setShape] = useState<Shape>('ret'), [kind, setKind] = useState<Kind>('quarto'), [w, setW] = useState(400), [h, setH] = useState(300);
  const wall = usePrefs().wall;
  const add = () => {
    const c = useEditor.getState().center;
    let id = '';
    editFloor((f) => {
      const x = f.walls.flatMap((k) => [k.a.x, k.b.x]), y = f.walls.flatMap((k) => [k.a.y, k.b.y]);
      // Entra ao lado da casa, para não cortar o que já existe.
      const at = x.length ? { x: Math.max(...x) + 60, y: Math.min(...y) } : { x: Math.round(c.x - w / 2), y: Math.round(c.y - h / 2) };
      id = addRoom(f, shapePoints(shape, w, h), at, KINDS[kind], kind, wall) ?? '';
    });
    useEditor.setState({ view: '2d', tool: 'mover', panel: null });
    if (id) select({ type: 'room', id });
    setTimeout(() => dispatchEvent(new Event('homedream:enquadrar')), 50);
  };
  return <Fold title="Cômodo pronto" open>
    <div className="shapes wide" role="radiogroup" aria-label="Forma">{(Object.keys(SHAPES) as Shape[]).map((k) => <button key={k} role="radio" aria-checked={k === shape} onClick={() => setShape(k)}><svg viewBox="0 0 48 48"><path d={SHAPE_ICON[k]} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" /></svg>{SHAPES[k]}</button>)}</div>
    <NumField label="Largura" unit="m" min={80} max={3000} value={w} onChange={setW} />
    <NumField label="Comprimento" unit="m" min={80} max={3000} value={h} onChange={setH} />
    <Select label="Tipo" value={kind} options={KINDS} onChange={setKind} />
    <button className="btn main end" onClick={add}><Plus size={17} />Colocar</button>
  </Fold>;
}

function BackdropFields({ b }: { b?: Backdrop }) {
  const set = (v: Partial<Backdrop>) => editFloor((f) => { Object.assign(f.backdrop!, v); });
  const c = useEditor((s) => s.center);
  const input = useRef<HTMLInputElement>(null), [pdf, setPdf] = useState<File | null>(null);
  const open = async (f: File) => {
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') { setPdf(f); return; }
    try {
      const { dxfBackdrop } = await import('./planFile'), d = await dxfBackdrop(f);
      editFloor((k) => { k.backdrop = { ...d, x: c.x, y: c.y }; });
      useEditor.setState({ view: '2d', panel: null, tool: 'mover', selection: null });
      setTimeout(() => dispatchEvent(new CustomEvent('homedream:ir', { detail: { x: c.x, y: c.y, span: Math.max(d.pw, d.ph) * d.scale } })), 80);
      flash('Desenho na escala do arquivo. Desenhe as paredes por cima.');
    } catch (e) { flash((e as Error).message); }
  };
  return <Fold title="Desenhar por cima de foto, PDF ou DXF" open={!!b}>
    <ImageButton label={b ? 'Trocar a imagem' : 'Escolher foto ou desenho da planta'} max={1600} limit={330_000} onPick={(i) => {
      editFloor((f) => { f.backdrop = { src: i.src, pw: i.w, ph: i.h, x: c.x, y: c.y, scale: b ? (b.scale * b.pw) / i.w : 1000 / i.w, rot: 0, opacity: 0.6 }; });
      setTool('escala');
    }} />
    <button className="btn wide" onClick={() => input.current!.click()}><FileUp size={17} />Abrir PDF ou DXF</button>
    <input ref={input} type="file" accept=".pdf,.dxf,application/pdf" aria-label="Planta em PDF ou DXF" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void open(f); }} />
    {pdf && <PdfPick file={pdf} onClose={() => setPdf(null)} />}
    {!b && <p className="quiet wide">Coloque a foto, informe uma medida real e desenhe as paredes por cima.</p>}
    {b && <>
      <button className="btn" onClick={() => setTool('escala')}><Scaling size={17} />Acertar escala</button>
      <button className="btn" onClick={() => setTool('fundo')}><Move size={17} />Mover foto</button>
      <Slider label="Transparência" min={0.1} max={1} step={0.05} value={b.opacity} text={`${Math.round(b.opacity * 100)}%`} onChange={(opacity) => set({ opacity })} />
      <NumField label="Giro" unit="°" min={-360} max={360} value={b.rot} onChange={(rot) => set({ rot })} />
      <button className="btn end" onClick={() => editFloor((f) => { delete f.backdrop; })}><Trash2 size={17} />Tirar</button>
      <Check label="Esconder a foto" value={!!b.hidden} onChange={(v) => set({ hidden: v || undefined })} />
    </>}
  </Fold>;
}

/** Conjuntos de móveis guardados neste aparelho. */
function Sets() {
  const [list, setList] = useState(loadSets);
  return <Fold title="Meus conjuntos">
    {!list.length && <p className="quiet wide">Escolha um ou mais móveis na planta e toque em “Guardar conjunto”. Eles ficam aqui para usar em qualquer projeto.</p>}
    {list.map((s) => <div className="cam wide" key={s.id}>
      <button className="btn icon" aria-label={`Colocar ${s.name}`} onClick={() => placeSet(s)}><Plus size={18} /></button>
      <input aria-label="Nome do conjunto" value={s.name} maxLength={40} onChange={(e) => { renameSet(s.id, e.target.value); setList(loadSets()); }} />
      <button className="btn icon" aria-label={`Excluir ${s.name}`} onClick={() => { dropSet(s.id); setList(loadSets()); }}><Trash2 size={17} /></button></div>)}
  </Fold>;
}

export function MorePanel() {
  const { tool, view } = useEditor();
  const floor = useFloor();
  const go = (t: typeof tool, more = {}) => { useEditor.setState({ view: '2d', ...more }); setTool(t); };
  const [seed, setSeed] = useState(1), [q, setQ] = useState('');
  const ask = (k: Parameters<typeof show>[0]) => { close(); show(k); };
  return <Shell title="Mais ferramentas">
    <Finder q={q} setQ={setQ} />
    {!q.trim() && <>
    <h3>Medir e anotar</h3>
    <div className="toolgrid five wide">
      <Tool icon={BoxSelect} on={tool === 'varios'} onClick={() => go('varios')}>Escolher vários</Tool>
      <Tool icon={Ruler} onClick={() => go('trena')}>Trena</Tool>
      <Tool icon={Scaling} onClick={() => go('cota')}>Cota</Tool>
      <Tool icon={Type} onClick={() => go('texto')}>Texto</Tool>
      <Tool icon={MapPin} onClick={() => go('nota')}>Nota</Tool>
    </div>
    <h3>Planejar a casa</h3>
    <div className="toolgrid wide">
      <Tool icon={Utensils} onClick={() => ask('cozinha')}>Cozinha planejada</Tool>
      <Tool icon={TriangleAlert} onClick={() => ask('conferir')}>Conferir planta</Tool>
      <Tool icon={Weight} onClick={() => ask('estrutura')}>Simular estrutura</Tool>
      <Tool icon={Receipt} onClick={() => ask('custos')}>Lista e custos</Tool>
      <Tool icon={LayoutList} onClick={() => ask('objetos')}>Lista de objetos</Tool>
      <Tool icon={ListChecks} onClick={() => ask('tarefas')}>Tarefas da obra</Tool>
      <Tool icon={Lightbulb} onClick={() => ask('quadro')}>Quadro de ideias</Tool>
    </div>
    <h3>Montar e transformar</h3>
    <Shapes />
    <Fold title="Área externa e lajes">
      <div className="tags wide">{(Object.keys(AREAS) as AreaKind[]).map((k) => <button key={k} className="btn" onClick={() => go('area', { areaKind: k })}><i style={{ background: AREAS[k].color }} />{AREAS[k].name}</button>)}</div>
      <p className="quiet wide">Arraste para um retângulo, ou toque em cada ponto para outra forma.</p>
    </Fold>
    <Fold title="Muros, cercas e linhas">
      <div className="tags wide">{(Object.keys(LINES) as LineKind[]).map((k) => <button key={k} className="btn" onClick={() => go('linha', { lineKind: k })}><i style={{ background: LINES[k].color }} />{LINES[k].name}</button>)}</div>
    </Fold>
    <Fold title="Mobiliar e decorar o andar">
      <button className="btn wide" disabled={!floor.rooms.length} onClick={() => { let n = 0; editFloor((f) => { n = f.items.length; furnishFloor(f, seed); n = f.items.length - n; }); setSeed(seed + 1); flash(n ? `${n} móveis colocados. Dá para voltar com Desfazer.` : 'Nada a mobiliar: os cômodos já têm móveis, ou os nomes não dizem o tipo (Quarto, Cozinha, Sala).'); }}><Sofa size={17} />Mobiliar cômodos vazios</button>
      <span className="field wide"><span>Estilo do andar inteiro</span><span className="tags">{Object.entries(STYLES).map(([k, s]) => <button key={k} className="btn" onClick={() => { editFloor((f) => applyStyle(f, s)); flash(`Estilo ${s.name} aplicado. Dá para voltar com Desfazer.`); }}><i style={{ background: s.accent }} />{s.name}</button>)}</span></span>
    </Fold>
    <Sets />
    <BackdropFields b={floor.backdrop} />
    <Fold title="Girar ou espelhar o andar">
      <button className="btn" onClick={() => editFloor((f) => { const b = floorBounds(f); transformFloor(f, 'girar', { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }); syncRooms(f); })}><RotateCw size={17} />Girar 90°</button>
      <button className="btn" onClick={() => editFloor((f) => { const b = floorBounds(f); transformFloor(f, 'espelhar', { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }); syncRooms(f); })}><FlipHorizontal2 size={17} />Espelhar</button>
    </Fold>
    {view === '3d' && <p className="quiet wide">Estas ferramentas abrem a planta 2D.</p>}
    </>}
  </Shell>;
}

/* ---------- Exibir ---------- */

const LAYERS: Record<Layer, string> = { moveis: 'Móveis', cotas: 'Medidas', nomes: 'Nomes dos cômodos', areas: 'Metros quadrados', textos: 'Textos', notas: 'Notas', eletrica: 'Elétrica e hidráulica', externo: 'Área externa', grade: 'Grade', norte: 'Norte' };
export function ViewPanel() {
  const p = usePrefs();
  return <Shell title="Exibir">
    <Segment label="Estilo do desenho" value={p.style} options={{ cores: 'Colorido', pb: 'Preto e branco', tecnico: 'Técnico' } as Record<Prefs['style'], string>} onChange={(style) => setPrefs({ style })} />
    <h3>Mostrar</h3>
    <div className="checks wide">{(Object.keys(LAYERS) as Layer[]).map((k) => <Check key={k} label={LAYERS[k]} value={!p.off.includes(k)} onChange={(v) => setPrefs({ off: v ? p.off.filter((l) => l !== k) : [...p.off, k] })} />)}</div>
    <h3>Desenho</h3>
    <Segment label="Medidas em" value={p.units} options={{ m: 'Metros', ft: 'Pés' }} onChange={(units) => setPrefs({ units })} />
    <NumField label="Espessura das paredes novas" min={5} max={60} value={p.wall} onChange={(wall) => setPrefs({ wall })} />
    <Check label="Encaixar na grade e nas paredes" value={p.snap} onChange={(snap) => setPrefs({ snap })} />
    <Check label="Travar paredes" value={p.lockWalls} onChange={(lockWalls) => setPrefs({ lockWalls })} />
    <Check label="Travar móveis" value={p.lockItems} onChange={(lockItems) => setPrefs({ lockItems })} />
  </Shell>;
}

/* ---------- Cena 3D ---------- */

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const hhmm = (h: number) => `${Math.floor(h)}h${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
const SIZE_NAMES = Object.fromEntries(Object.entries(SIZES).map(([k, s]) => [k, s.name])) as Record<Size, string>;

/** Só aparece em aparelhos que sabem colocar objetos 3D na imagem da câmera. */
function RealWorld() {
  const [can, setCan] = useState(false);
  useEffect(() => { navigator.xr?.isSessionSupported('immersive-ar').then(setCan, () => undefined); }, []);
  const go = async (size: 'maquete' | 'real') => {
    const el = document.createElement('div'), out = document.createElement('button'), tip = document.createElement('p');
    el.className = 'aroverlay'; out.className = 'btn main'; out.textContent = 'Sair'; tip.textContent = 'Mova o celular devagar e toque no círculo amarelo para colocar a casa';
    el.append(tip, out); document.body.append(el);
    el.addEventListener('beforexrselect', (e) => { if (e.target === out) e.preventDefault(); });
    setLook({ walking: false, flat: null });
    try { const end = await stage.scene!.ar(size, el, () => el.remove()); out.onclick = end; } catch { el.remove(); flash('Não consegui abrir a câmera em realidade aumentada.'); }
  };
  if (!can) return null;
  return <Fold title="Ver no ambiente real" open>
    <button className="btn" onClick={() => void go('maquete')}><Smartphone size={17} />Maquete na mesa</button>
    <button className="btn" onClick={() => void go('real')}><ScanEye size={17} />Tamanho real</button>
    <p className="quiet wide">Usa a câmera do celular. A imagem não sai do aparelho.</p>
  </Fold>;
}

export function ScenePanel() {
  const p = useEditor((s) => s.project!);
  const look = useLook();
  const sun = { ...SUN, ...p.sun }, cams = p.cams ?? [];
  const set = (v: Partial<Sun>) => editQuiet((d) => { d.sun = { ...d.sun, ...v }; });
  const [size, setSize] = useState<Size>('fhd'), [secs, setSecs] = useState(12);
  const save = () => { const c = stage.scene?.getCam(); if (c) editQuiet((d) => { (d.cams ??= []).push({ id: uid(), name: `Câmera ${d.cams!.length + 1}`, ...c }); }); };
  return <Shell title="Luz, câmeras e fotos">
    <Fold title="Sol e luz" open>
      <Slider label="Hora do dia" min={0} max={23.75} step={0.25} value={sun.hour} text={hhmm(sun.hour)} onChange={(hour) => set({ hour })} />
      <Slider label="Mês" min={1} max={12} step={1} value={sun.month} text={MONTHS[sun.month - 1]} onChange={(month) => set({ month })} />
      <Slider label="Norte da planta" min={0} max={345} step={15} value={sun.north} text={sun.north ? `${sun.north}°` : 'para cima'} onChange={(north) => set({ north })} />
      <Slider label="Nuvens" min={0} max={1} step={0.05} value={sun.clouds ?? 0} text={!sun.clouds ? 'céu limpo' : sun.clouds < 0.5 ? 'algumas' : sun.clouds < 0.85 ? 'nublado' : 'encoberto'} onChange={(clouds) => set({ clouds })} />
      <Check label="Acender as luminárias de dia também" value={sun.lamps} onChange={(lamps) => set({ lamps })} />
      <Segment label="Céu" value={sun.sky} options={{ auto: 'Pela hora', claro: 'Branco', estudio: 'Estúdio', foto: 'Minha foto' }} onChange={(sky) => set({ sky })} />
      {sun.sky === 'foto' && <ImageButton label={sun.skyImg ? 'Trocar a foto do fundo' : 'Escolher a foto do fundo'} max={1400} limit={200_000} onPick={(i) => set({ skyImg: i.src })} />}
      <Segment label="Terreno" value={sun.ground} options={{ grama: 'Grama', areia: 'Areia', cimento: 'Cimento', branco: 'Branco' }} onChange={(ground) => set({ ground })} />
    </Fold>
    <Fold title="Como ver a casa" open>
      <Segment label="Paredes" value={look.walls} options={{ cheias: 'Inteiras', auto: 'Abrir a frente', baixas: 'Baixas', raiox: 'Raio X' }} onChange={(walls: Look['walls']) => setLook({ walls, flat: null })} />
      <Segment label="Vista reta" value={look.flat ?? 'nao'} options={{ nao: 'Livre', iso: 'Maquete', topo: 'De cima', frente: 'Frente', fundos: 'Fundos', esquerda: 'Esquerda', direita: 'Direita' }} onChange={(k) => setLook({ flat: k === 'nao' ? null : (k as Flat), walking: false })} />
      <Segment label="Cortar a casa" value={look.cut?.axis ?? 'nao'} options={{ nao: 'Não', z: 'Pela frente', x: 'Pelo lado' }} onChange={(k) => setLook({ cut: k === 'nao' ? null : { axis: k as 'x' | 'z', at: look.cut?.at ?? 0.5 } })} />
      {look.cut && <Slider label="Posição do corte" min={0.02} max={1} step={0.01} value={look.cut.at} text={`${Math.round(look.cut.at * 100)}%`} onChange={(at) => setLook({ cut: { axis: look.cut!.axis, at } })} />}
      <Check label="Mostrar telhado" value={look.roof} onChange={(roof) => setLook({ roof })} />
      {p.floors.length > 1 && <Check label="Mostrar todos os andares" value={look.all} onChange={(all) => setLook({ all })} />}
      <Slider label="Altura dos olhos no passeio" min={60} max={220} step={5} value={look.eye} text={`${(look.eye / 100).toFixed(2).replace('.', ',')} m`} onChange={(eye) => setLook({ eye })} />
      <Slider label="Zoom da lente" min={25} max={95} step={1} value={120 - look.fov} text={look.fov > 62 ? 'aberta' : look.fov < 38 ? 'fechada' : 'normal'} onChange={(v) => setLook({ fov: 120 - v })} />
    </Fold>
    <RealWorld />
    <Fold title="Câmeras salvas" open={cams.length > 0}>
      <button className="btn wide" disabled={!!look.flat} onClick={save}><Plus size={17} />Salvar a vista atual</button>
      {cams.map((c) => <div className="cam wide" key={c.id}>
        <button className="btn icon" aria-label={`Ir para ${c.name}`} onClick={() => { if (!p.floors.some((f) => f.id === c.floorId)) { flash('O andar desta câmera foi excluído.'); return; } useEditor.setState({ floorId: c.floorId }); setLook({ walking: !!c.walk, fov: c.fov, flat: null, go: c }); }}><CameraIcon size={18} /></button>
        <input aria-label="Nome da câmera" value={c.name} maxLength={40} onChange={(e) => editQuiet((d) => { d.cams!.find((k) => k.id === c.id)!.name = e.target.value; })} />
        <button className="btn icon" aria-label={`Excluir ${c.name}`} onClick={() => editQuiet((d) => { d.cams = d.cams!.filter((k) => k.id !== c.id); })}><Trash2 size={17} /></button>
      </div>)}
    </Fold>
    <Fold title="Fotos e vídeo" open>
      <Select wide label="Tamanho" value={size} options={SIZE_NAMES} onChange={setSize} />
      <button className="btn" onClick={() => void shoot(size)}><CameraIcon size={17} />Foto rápida</button>
      <button className="btn main" onClick={() => void shoot(size, true)}><Sparkles size={17} />Foto realista</button>
      <button className="btn" onClick={() => void shoot360()}><ImageIcon size={17} />Foto 360°</button>
      <button className="btn" onClick={() => show('galeria')}><Images size={17} />Galeria</button>
      <Slider label="Duração do vídeo" min={6} max={40} step={2} value={secs} text={`${secs} s`} onChange={setSecs} />
      <button className="btn wide" onClick={() => void film(secs)}><Clapperboard size={17} />{cams.length > 1 ? `Gravar passando pelas ${cams.length} câmeras` : 'Gravar uma volta na casa'}</button>
    </Fold>
    <Fold title="Baixar em 3D">
      {([['glb', 'GLB'], ['obj', 'OBJ'], ['stl', 'STL (impressão 3D)']] as const).map(([k, n]) => <button key={k} className="btn" onClick={async () => { try { download(await stage.scene!.model(k), `${fileName(p.name)}.${k}`); } catch { flash('Não consegui gerar este arquivo.'); } }}><Download size={17} />{n}</button>)}
      <p className="quiet wide">Para levar a casa inteira, marque “Mostrar todos os andares” antes.</p>
    </Fold>
  </Shell>;
}

/* ---------- Menu do projeto ---------- */

/** Peças sobre o telhado. A posição corre de um lado ao outro da planta. */
function RoofExtras({ roof, box, set }: { roof: Roof; box: ReturnType<typeof floorBounds>; set: (l: RoofExtra[]) => void }) {
  const list = roof.extras ?? [], [open, setOpen] = useState('');
  const put = (id: string, v: Partial<RoofExtra>) => set(list.map((e) => (e.id === id ? { ...e, ...v } : e)));
  const kinds = (Object.keys(ROOF_EXTRAS) as RoofExtraKind[]).filter((k) => roof.kind !== 'plana' || k !== 'lucarna');
  const add = (kind: RoofExtraKind) => {
    const { name: _n, ...s } = ROOF_EXTRAS[kind], id = uid(), W = box.x1 - box.x0, D = box.y1 - box.y0;
    // Primeiro lugar livre, começando pela frente da casa.
    const spots = [0.76, 0.24].flatMap((v) => [0.2, 0.5, 0.8, 0.35, 0.65].map((u) => ({ x: Math.round(box.x0 + W * u), y: Math.round(box.y0 + D * v) })));
    const at = spots.find((p) => list.every((e) => Math.abs(e.x - p.x) > (e.w + s.w) / 2 + 20 || Math.abs(e.y - p.y) > (e.d + s.d) / 2 + 20)) ?? spots[0];
    set([...list, { id, kind, ...s, ...at }]);
    setOpen(id);
  };
  return <>
    <span className="field wide"><span>Pôr no telhado</span><span className="tags">{kinds.map((k) => <button key={k} className="btn" onClick={() => add(k)}><Plus size={16} />{ROOF_EXTRAS[k].name}</button>)}</span></span>
    {list.map((e, n) => <div className="roofextra wide" key={e.id}>
      <div className="cam"><button className="btn" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? '' : e.id)}>{n + 1}. {ROOF_EXTRAS[e.kind].name}</button><button className="btn icon" aria-label={`Tirar ${ROOF_EXTRAS[e.kind].name} ${n + 1}`} onClick={() => set(list.filter((k) => k.id !== e.id))}><Trash2 size={17} /></button></div>
      {open === e.id && <div className="fields flat">
        <Slider label="Da esquerda para a direita" min={box.x0} max={box.x1} step={5} value={e.x} text={`${((e.x - box.x0) / 100).toFixed(2).replace('.', ',')} m`} onChange={(x) => put(e.id, { x })} />
        <Slider label="De cima para baixo na planta" min={box.y0} max={box.y1} step={5} value={e.y} text={`${((e.y - box.y0) / 100).toFixed(2).replace('.', ',')} m`} onChange={(y) => put(e.id, { y })} />
        <NumField label="Largura" min={30} max={1200} value={e.w} onChange={(w) => put(e.id, { w })} />
        <NumField label="Comprimento" min={30} max={1200} value={e.d} onChange={(d) => put(e.id, { d })} />
        {(e.kind === 'lucarna' || e.kind === 'chamine') && <NumField label="Altura" min={30} max={400} value={e.h} onChange={(h) => put(e.id, { h })} />}
      </div>}
    </div>)}
  </>;
}

export function MenuPanel({ onNewFloor }: { onNewFloor: () => void }) {
  const project = useEditor((s) => s.project!);
  const view = useEditor((s) => s.view);
  const floor = useFloor();
  const { status, problem } = useAccount();
  const [ask, setAsk] = useState<'excluir' | 'copiar' | null>(null);
  const top = project.floors.at(-1)!, at = project.floors.findIndex((f) => f.id === floor.id), roof = top.roof;
  const can = (by: 1 | -1) => { const n = project.floors[at + by]; return !!n && !!n.sub === !!floor.sub; };
  const setRoof = (v: Partial<Roof> | null) => editProject((p) => { const f = p.floors.at(-1)!; if (v) f.roof = { ...ROOF, ...f.roof, ...v }; else delete f.roof; });
  const name = fileName(project.name), b = floorBounds(floor);
  return <Shell title="Projeto">
    <label className="field wide"><span>Nome</span><input value={project.name} maxLength={60} onChange={(e) => editProject((p) => { p.name = e.target.value; })} /></label>
    <p className="quiet wide">{STATUS[status]}{problem ? `. ${problem}` : ''}</p>
    <h3>Guardar e compartilhar</h3>
    <button className="btn" onClick={() => show('link')}><LinkIcon size={17} />Link</button>
    <button className="btn" onClick={() => show('versoes')}><History size={17} />Versões</button>
    <button className="btn" onClick={() => show('relatorio')}><Printer size={17} />Relatório PDF</button>
    <button className="btn" onClick={() => show('custos')}><Receipt size={17} />Lista e custos</button>
    <button className="btn" onClick={() => show('galeria')}><Images size={17} />Galeria</button>
    <button className="btn" onClick={() => show('conta')}><UserRound size={17} />Conta</button>
    <Fold title="Baixar arquivos">
      {view === '2d' ? <>
        <button className="btn" onClick={async () => { const i = await planImage(b); if (i) download(i, `${name}-planta.png`); }}><Download size={17} />Imagem PNG</button>
        <button className="btn" onClick={() => { const s = planSvg(b); if (s) download(new Blob([s.text], { type: 'image/svg+xml' }), `${name}-planta.svg`); }}><Download size={17} />Desenho SVG</button>
      </> : <p className="quiet wide">Para baixar a imagem da planta, abra o 2D.</p>}
      <button className="btn" onClick={() => download(new Blob([dxf(floor)], { type: 'image/vnd.dxf' }), `${name}-${fileName(floor.name)}.dxf`)}><Download size={17} />CAD (DXF)</button>
      <button className="btn" onClick={() => exportProject(project)}><FileJson size={17} />Cópia do projeto</button>
    </Fold>
    <h3>Andares</h3>
    <div className="floors wide">
      {[...project.floors].reverse().map((f) => <button key={f.id} className="btn" aria-pressed={f.id === floor.id} onClick={() => showFloor(f.id)}>{f.name}</button>)}
    </div>
    <button className="btn" onClick={onNewFloor}><Plus size={17} />Novo andar</button>
    <button className="btn" disabled={project.floors.some((f) => f.sub)} onClick={addBasement}><Plus size={17} />Subsolo</button>
    <Fold title={`Ajustar ${floor.name}`}>
      <label className="field"><span>Nome do andar</span><input value={floor.name} maxLength={30} onChange={(e) => editFloor((f) => { f.name = e.target.value; })} /></label>
      <NumField label="Pé-direito" unit="m" min={200} max={800} value={floor.height} onChange={(v) => editFloor((f) => { f.height = v; })} />
      <Swatches label="Cor por fora" colors={WALL_COLORS} value={floor.exteriorColor} onChange={(c) => editFloor((f) => { f.exteriorColor = c; })} />
      <button className="btn" disabled={!can(1)} onClick={() => moveFloor(floor.id, 1)}><ArrowUp size={17} />Subir</button>
      <button className="btn" disabled={!can(-1)} onClick={() => moveFloor(floor.id, -1)}><ArrowDown size={17} />Descer</button>
      <button className="btn wide" onClick={() => setAsk('copiar')}>Copiar este andar</button>
      {project.floors.length > 1 && <button className="btn wide" onClick={() => setAsk('excluir')}><Trash2 size={17} />Excluir {floor.name}</button>}
    </Fold>
    <NumField label="Altura da casa acima do terreno" min={0} max={400} value={project.base ?? 0} onChange={(v) => editProject((p) => { p.base = v || undefined; })} />
    <Fold title="Telhado">
      <Segment label="Tipo" value={roof?.kind ?? 'sem'} options={{ sem: 'Sem', plana: 'Laje', uma: '1 água', duas: '2 águas', quatro: '4 águas', mansarda: 'Mansarda' }} onChange={(k) => setRoof(k === 'sem' ? null : { kind: k as Roof['kind'], ...(k === 'plana' ? { color: '#cfc3ae' } : roof?.kind === 'plana' ? { color: ROOF.color } : {}) })} />
      {roof && <>
        {roof.kind !== 'plana' && <NumField label="Inclinação" unit="°" min={5} max={60} value={roof.pitch} onChange={(pitch) => setRoof({ pitch })} />}
        <NumField label="Beiral" min={0} max={200} value={roof.over} onChange={(over) => setRoof({ over })} />
        <Swatches label="Cor" colors={ROOF_COLORS} value={roof.color} onChange={(color) => setRoof({ color })} />
        {(roof.kind === 'uma' || roof.kind === 'duas' || roof.kind === 'mansarda') && <Check label="Virar o caimento" value={roof.turn} onChange={(turn) => setRoof({ turn })} />}
        <NumField label="Platibanda (mureta em volta)" min={0} max={200} value={roof.parapet ?? 0} onChange={(v) => setRoof({ parapet: v || undefined })} />
        <RoofExtras roof={roof} box={floorBounds(top)} set={(extras) => setRoof({ extras: extras.length ? extras : undefined })} />
        <p className="quiet wide">O telhado cobre o último andar e aparece no 3D.</p>
      </>}
    </Fold>
    {document.fullscreenEnabled && <button className="btn wide" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}><Fullscreen size={17} />Tela cheia</button>}
    <button className="btn wide desk" onClick={() => show('atalhos')}><Keyboard size={17} />Atalhos do teclado</button>
    {ask === 'copiar' && <Dialog title={`Copiar ${floor.name}`} onClose={() => setAsk(null)}>
      <p>A cópia entra logo acima, com as mesmas paredes, portas e cômodos.</p>
      <button className="btn main" onClick={() => { copyFloor(floor.id, false); setAsk(null); }}>Copiar sem os móveis</button>
      <button className="btn" onClick={() => { copyFloor(floor.id, true); setAsk(null); }}>Copiar com os móveis</button>
      <button className="btn" onClick={() => setAsk(null)}>Cancelar</button>
    </Dialog>}
    {ask === 'excluir' && <Dialog title={`Excluir ${floor.name}?`} onClose={() => setAsk(null)}>
      <p>As paredes e os móveis deste andar saem do projeto. Dá para voltar com Desfazer.</p>
      <div className="row"><button className="btn" onClick={() => setAsk(null)}>Cancelar</button><button className="btn danger" onClick={() => { removeFloor(floor.id); setAsk(null); }}>Excluir andar</button></div>
    </Dialog>}
  </Shell>;
}
