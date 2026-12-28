/** Janelas de apoio: repetir móveis, conferir a planta, lista de objetos, tarefas, quadro de ideias e PDF. */
import { useEffect, useMemo, useState } from 'react';
import { CircleAlert, Crosshair, Download, Eye, EyeOff, Info, Lock, LockOpen, Plus, Trash2, TriangleAlert, Weight, X } from 'lucide-react';
import type { Item, Pin, Pt, Selection } from '../model/types';
import { uid } from '../model/types';
import { repeatItems } from '../model/arrange';
import { checkFloor, roomNameAt, type Issue } from '../model/check';
import { FLOORS, nameOf } from '../model/catalog';
import { roomFaces } from '../model/geometry';
import { editFloor, editQuiet, pickItems, select, selectedItems, useEditor, useFloor } from '../store';
import { Dialog, ImageButton, NumField, Segment } from './fields';
import { flash, show } from './dialog';
import { download, fileName } from './files';
import { money } from './format';
import type { openPdf } from './planFile';

/** Fecha a janela, abre a planta e leva a vista até o ponto. */
export function goTo(sel: Selection, at: Pt) {
  show(null);
  useEditor.setState({ view: '2d', tool: 'mover', panel: null });
  if (sel?.type === 'item') pickItems([sel.id]); else select(sel);
  setTimeout(() => dispatchEvent(new CustomEvent('homedream:ir', { detail: at })), 80);
}

/* ---------- Repetir ---------- */

export function Repeat({ onClose }: { onClose: () => void }) {
  const floor = useFloor(), ids = selectedItems(), items = floor.items.filter((i) => ids.includes(i.id)), one = items[0];
  const size = useMemo(() => {
    if (!items.length) return { w: 60, d: 60 };
    const r = (-one.rot * Math.PI) / 180, at = items.flatMap((i) => { const x = i.x * Math.cos(r) - i.y * Math.sin(r), y = i.x * Math.sin(r) + i.y * Math.cos(r); return [[x - i.w / 2, y - i.d / 2], [x + i.w / 2, y + i.d / 2]]; });
    return { w: Math.max(...at.map((p) => p[0])) - Math.min(...at.map((p) => p[0])), d: Math.max(...at.map((p) => p[1])) - Math.min(...at.map((p) => p[1])) };
  }, []);
  const [kind, setKind] = useState<'fila' | 'roda'>('fila'), [n, setN] = useState(3), [rows, setRows] = useState(1), [gx, setGx] = useState(10), [gy, setGy] = useState(10), [r, setR] = useState(100);
  const made = useMemo(() => repeatItems(items, kind === 'fila' ? { kind, n, rows, dx: size.w + gx, dy: size.d + gy } : { kind, n, r }), [kind, n, rows, gx, gy, r]);
  const all = [...items, ...made], reach = all.map((i) => Math.hypot(i.w, i.d) / 2), x0 = Math.min(...all.map((i, k) => i.x - reach[k])), x1 = Math.max(...all.map((i, k) => i.x + reach[k])), y0 = Math.min(...all.map((i, k) => i.y - reach[k])), y1 = Math.max(...all.map((i, k) => i.y + reach[k]));
  if (!one) return null;
  return <Dialog title="Repetir" onClose={onClose}>
    <svg className="preview" viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} aria-hidden="true">{all.map((i) => <rect key={i.id} transform={`translate(${i.x} ${i.y}) rotate(${i.rot})`} x={-i.w / 2} y={-i.d / 2} width={i.w} height={i.d} fill={ids.includes(i.id) ? '#c8481a' : '#cfd3c5'} stroke="#1d3a30" strokeWidth={(x1 - x0) / 300} />)}</svg>
    <Segment label="Como" value={kind} options={{ fila: 'Em fila', roda: 'Em volta de um ponto' }} onChange={setKind} />
    <div className="fields flat">
      <NumField label={kind === 'fila' ? 'Quantos por fila' : 'Quantos ao todo'} unit="un" min={kind === 'fila' ? 1 : 2} max={40} value={n} onChange={setN} />
      {kind === 'fila' ? <>
        <NumField label="Quantas filas" unit="un" min={1} max={20} value={rows} onChange={setRows} />
        <NumField label="Espaço entre eles" min={-200} max={2000} value={gx} onChange={setGx} />
        {rows > 1 && <NumField label="Espaço entre filas" min={-200} max={2000} value={gy} onChange={setGy} />}
      </> : <NumField label="Distância até o centro" min={5} max={2000} value={r} onChange={setR} />}
    </div>
    <div className="row"><button className="btn" onClick={onClose}>Cancelar</button><button className="btn main" disabled={!made.length} onClick={() => { editFloor((f) => { f.items.push(...made); }); pickItems(all.map((i) => i.id)); onClose(); }}>Criar {made.length} {made.length === 1 ? 'cópia' : 'cópias'}</button></div>
  </Dialog>;
}

/* ---------- Conferir ---------- */

const ICON = { erro: CircleAlert, aviso: TriangleAlert, dica: Info };
export function CheckPlan({ onClose }: { onClose: () => void }) {
  const p = useEditor((s) => s.project!);
  const list = useMemo(() => p.floors.map((f) => ({ f, l: checkFloor(f) })), [p.floors]);
  const n = list.reduce((s, k) => s + k.l.length, 0);
  const go = (floorId: string, i: Issue) => { useEditor.setState({ floorId }); goTo(i.sel, i.at); };
  return <Dialog title="Conferir a planta" big onClose={onClose}>
    {n === 0 ? <p>{p.floors.some((f) => f.walls.length) ? 'Nenhum problema encontrado.' : 'A planta ainda está vazia.'}</p> : <p className="quiet">Toque em um item para ver na planta.</p>}
    <div className="scroll">{list.filter((k) => k.l.length).map(({ f, l }) => <section key={f.id}>{p.floors.length > 1 && <h3>{f.name}</h3>}
      <ul className="issues">{l.map((i) => { const I = ICON[i.level]; return <li key={i.key}><button className={i.level} onClick={() => go(f.id, i)}><I size={19} /><span>{i.text}</span></button></li>; })}</ul></section>)}</div>
    <p className="quiet">É uma ajuda para o desenho. Não substitui o projeto de um arquiteto ou engenheiro nem as regras da prefeitura.</p>
    <div className="row wrap"><button className="btn" onClick={() => show('estrutura')}><Weight size={17} />Simular a estrutura</button><button className="btn main" onClick={onClose}>Fechar</button></div>
  </Dialog>;
}

/* ---------- Lista de objetos ---------- */

export function Objects({ onClose }: { onClose: () => void }) {
  const floor = useFloor();
  const groups = useMemo(() => { const m = new Map<string, Item[]>(); for (const i of floor.items) { const k = roomNameAt(floor, i); m.set(k, [...(m.get(k) ?? []), i]); } return [...m].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')); }, [floor]);
  const set = (ids: string[], v: Partial<Item>) => editFloor((f) => { for (const i of f.items) if (ids.includes(i.id)) Object.assign(i, v); });
  return <Dialog title={`Objetos: ${floor.name}`} big onClose={onClose}>
    {!floor.items.length && <p className="quiet">Este andar ainda não tem móveis.</p>}
    <div className="scroll">{groups.map(([name, l]) => <section key={name}><div className="objhead"><h3>{name}</h3><button className="link" onClick={() => set(l.map((i) => i.id), { hidden: l.some((i) => !i.hidden) || undefined })}>{l.some((i) => !i.hidden) ? 'Esconder todos' : 'Mostrar todos'}</button></div>
      <ul className="objects">{l.map((i) => <li key={i.id} className={i.hidden ? 'off' : ''}><span>{nameOf(i)}<small>{Math.round(i.w)} × {Math.round(i.d)} × {Math.round(i.h)} cm</small></span>
        <button className="btn icon" aria-label={`Achar ${nameOf(i)}`} onClick={() => goTo({ type: 'item', id: i.id }, i)}><Crosshair size={17} /></button>
        <button className="btn icon" aria-label={`${i.hidden ? 'Mostrar' : 'Esconder'} ${nameOf(i)}`} aria-pressed={!!i.hidden} onClick={() => set([i.id], { hidden: !i.hidden || undefined })}>{i.hidden ? <EyeOff size={17} /> : <Eye size={17} />}</button>
        <button className="btn icon" aria-label={`${i.locked ? 'Destravar' : 'Travar'} ${nameOf(i)}`} aria-pressed={!!i.locked} onClick={() => set([i.id], { locked: !i.locked || undefined })}>{i.locked ? <Lock size={17} /> : <LockOpen size={17} />}</button></li>)}</ul></section>)}</div>
    <div className="row"><button className="btn main" onClick={onClose}>Fechar</button></div>
  </Dialog>;
}

/* ---------- Tarefas ---------- */

const START = ['Medir o terreno ou o imóvel', 'Contratar arquiteto ou engenheiro', 'Aprovar o projeto na prefeitura', 'Pedir três orçamentos', 'Fundação', 'Paredes e lajes', 'Telhado', 'Elétrica e hidráulica', 'Reboco e contrapiso', 'Pisos e azulejos', 'Portas e janelas', 'Pintura', 'Limpeza e mudança'];
export function Tasks({ onClose }: { onClose: () => void }) {
  const tasks = useEditor((s) => s.project!.tasks) ?? [], [text, setText] = useState('');
  const put = (fn: (l: NonNullable<typeof tasks>) => void) => editQuiet((p) => { fn((p.tasks ??= [])); });
  const add = (l: string[]) => put((t) => { t.push(...l.map((k) => ({ id: uid(), text: k, done: false }))); });
  const done = tasks.filter((t) => t.done).length, cost = tasks.reduce((s, t) => s + (t.cost ?? 0), 0), today = new Date().toLocaleDateString('sv-SE');
  return <Dialog title="Tarefas da obra" big onClose={onClose}>
    <form className="inline" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { add([text.trim()]); setText(''); } }}><input value={text} maxLength={120} placeholder="Nova tarefa" aria-label="Nova tarefa" onChange={(e) => setText(e.target.value)} /><button className="btn main"><Plus size={17} />Pôr na lista</button></form>
    {!tasks.length && <button className="btn" onClick={() => add(START)}>Começar com uma lista de obra pronta</button>}
    {tasks.length > 0 && <p className="quiet">{done} de {tasks.length} prontas{cost > 0 ? `. Custo somado: ${money(cost)}.` : '.'}</p>}
    <ul className="tasks scroll">{tasks.map((t, n) => { const set = (v: Partial<typeof t>) => put((l) => { Object.assign(l.find((k) => k.id === t.id)!, v); }); return <li key={t.id} className={t.done ? 'done' : ''}>
      <input type="checkbox" checked={t.done} aria-label={`${t.text}: pronta`} onChange={(e) => set({ done: e.target.checked })} />
      <input value={t.text} maxLength={120} aria-label={`Tarefa ${n + 1}`} onChange={(e) => set({ text: e.target.value })} />
      <input type="date" value={t.due ?? ''} aria-label={`Prazo de ${t.text}`} className={t.due && !t.done && t.due < today ? 'late' : ''} onChange={(e) => set({ due: e.target.value || undefined })} />
      <NumField label="Custo" unit="R$" min={0} max={99_999_999} value={t.cost ?? 0} onChange={(v) => set({ cost: v || undefined })} />
      <button className="btn icon" aria-label={`Excluir ${t.text}`} onClick={() => put((l) => { l.splice(l.findIndex((k) => k.id === t.id), 1); })}><Trash2 size={17} /></button></li>; })}</ul>
    <div className="row"><button className="btn main" onClick={onClose}>Pronto</button></div>
  </Dialog>;
}

/* ---------- Quadro de ideias ---------- */

export function Board({ onClose }: { onClose: () => void }) {
  const p = useEditor((s) => s.project!), pins = p.board ?? [], [text, setText] = useState(''), [color, setColor] = useState('#7f9a86');
  const add = (v: Partial<Pin>) => editQuiet((d) => { (d.board ??= []).push({ id: uid(), ...v }); });
  // As cores que mais aparecem na planta entram sozinhas.
  const palette = useMemo(() => { const m = new Map<string, number>(), on = (c: string, n: number) => m.set(c, (m.get(c) ?? 0) + n); for (const f of p.floors) { for (const { room, face } of roomFaces(f)) { on(room.wallColor, face.area); on(FLOORS[room.floor].color, face.area); } for (const i of f.items) on(i.color, i.w * i.d); } return [...m].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c]) => c); }, [p.floors]);
  const save = async () => {
    const W = 1600, n = 4, gap = 20, w = (W - gap * (n + 1)) / n, top = 130, heads = Array(n).fill(top) as number[], place: { p: Pin; x: number; y: number; h: number; img?: HTMLImageElement }[] = [];
    for (const k of pins) {
      let h = w * 0.7, img: HTMLImageElement | undefined;
      if (k.img) { img = new Image(); img.src = k.img; await img.decode().catch(() => undefined); h = (w * img.naturalHeight) / (img.naturalWidth || 1); }
      const c = heads.indexOf(Math.min(...heads));
      place.push({ p: k, x: gap + c * (w + gap), y: heads[c], h, img }); heads[c] += h + gap;
    }
    const cv = document.createElement('canvas'), H = Math.max(...heads) + 110, g = cv.getContext('2d')!;
    cv.width = W; cv.height = H; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#1d3a30'; g.font = '700 52px Arial'; g.fillText(p.name, gap, 82);
    for (const k of place) {
      if (k.img) { g.drawImage(k.img, k.x, k.y, w, k.h); continue; }
      g.fillStyle = k.p.color ?? '#fdf3d9'; g.fillRect(k.x, k.y, w, k.h);
      if (!k.p.text) continue;
      g.fillStyle = '#1d3a30'; g.font = '30px Arial';
      let row = '', y = k.y + 50;
      for (const word of [...k.p.text.split(/\s+/), '']) { if (!word || g.measureText(`${row} ${word}`).width > w - 40) { g.fillText(row, k.x + 20, y); y += 38; row = word; } else row = row ? `${row} ${word}` : word; }
    }
    palette.forEach((c, i) => { g.fillStyle = c; g.fillRect(gap + i * 90, H - 90, 80, 64); g.strokeStyle = '#c9ccbf'; g.strokeRect(gap + i * 90, H - 90, 80, 64); });
    cv.toBlob((b) => (b ? download(b, `${fileName(p.name)}-ideias.png`) : flash('Não consegui gerar a imagem.')), 'image/png');
  };
  return <Dialog title="Quadro de ideias" big onClose={onClose}>
    <div className="field"><span>Cores desta casa</span><div className="palette">{palette.map((c) => <i key={c} style={{ background: c }} title={c} />)}</div></div>
    <div className="board scroll">{pins.map((k) => <figure key={k.id} style={k.color ? { background: k.color } : undefined}>{k.img && <img src={k.img} alt="Referência" />}{k.text && <figcaption>{k.text}</figcaption>}
      <button aria-label="Tirar do quadro" onClick={() => editQuiet((d) => { d.board = d.board!.filter((q) => q.id !== k.id); })}><X size={16} /></button></figure>)}
      {!pins.length && <p className="quiet">Junte fotos de referência, cores e anotações para lembrar do que você gosta.</p>}</div>
    <div className="fields flat">
      <ImageButton label="Pôr uma foto" max={700} limit={70_000} onPick={(i) => add({ img: i.src })} />
      <form className="inline wide" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { add({ text: text.trim() }); setText(''); } }}><input value={text} maxLength={160} placeholder="Escrever uma ideia" aria-label="Escrever uma ideia" onChange={(e) => setText(e.target.value)} /><button className="btn">Pôr texto</button></form>
      <span className="color wide"><input type="color" aria-label="Cor" value={color} onChange={(e) => setColor(e.target.value)} /><button className="btn" onClick={() => add({ color })}>Pôr esta cor</button></span>
    </div>
    <div className="row wrap"><button className="btn" disabled={!pins.length} onClick={() => void save()}><Download size={17} />Baixar imagem</button><button className="btn main" onClick={onClose}>Pronto</button></div>
  </Dialog>;
}

/* ---------- PDF como fundo ---------- */

export function PdfPick({ file, onClose }: { file: File; onClose: () => void }) {
  const [doc, setDoc] = useState<Awaited<ReturnType<typeof openPdf>> | null>(null), [page, setPage] = useState(1), [img, setImg] = useState(''), [ratio, setRatio] = useState('0'), [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true, mine: typeof doc = null;
    void import('./planFile').then((m) => m.openPdf(file)).then((d) => { if (live) { mine = d; setDoc(d); } else d.close(); }).catch((e: Error) => { flash(e.message); onClose(); });
    return () => { live = false; mine?.close(); };
  }, [file]);
  useEffect(() => { if (!doc) return; let live = true; setImg(''); doc.preview(page).then((s) => { if (live) setImg(s); }, () => flash('Não consegui abrir esta página.')); return () => { live = false; }; }, [doc, page]);
  const use = async () => {
    setBusy(true);
    try {
      const b = await doc!.backdrop(page, Number(ratio)), c = useEditor.getState().center;
      editFloor((f) => { f.backdrop = { ...b, x: c.x, y: c.y }; });
      useEditor.setState({ view: '2d', panel: null, tool: Number(ratio) ? 'mover' : 'escala', selection: null });
      onClose();
      setTimeout(() => dispatchEvent(new CustomEvent('homedream:ir', { detail: { x: c.x, y: c.y, span: Math.max(b.pw, b.ph) * b.scale } })), 80);
    } catch (e) { flash((e as Error).message); setBusy(false); }
  };
  return <Dialog title="Planta em PDF" onClose={onClose}>
    <div className="pdf">{img ? <img src={img} alt={`Página ${page}`} /> : <p className="quiet">Abrindo o PDF</p>}</div>
    {doc && doc.pages > 1 && <NumField label={`Página (de 1 a ${doc.pages})`} unit="un" min={1} max={doc.pages} value={page} onChange={(v) => setPage(Math.round(v))} />}
    <label className="field"><span>Escala escrita no desenho</span><select value={ratio} onChange={(e) => setRatio(e.target.value)}><option value="0">Não sei, vou marcar uma medida</option>{[20, 25, 50, 75, 100, 125, 200, 250].map((k) => <option key={k} value={k}>1:{k}</option>)}</select></label>
    <p className="quiet">A página vira um fundo na planta, para você desenhar por cima.</p>
    <div className="row"><button className="btn" onClick={onClose}>Cancelar</button><button className="btn main" disabled={!img || busy} onClick={() => void use()}>{busy ? 'Colocando' : 'Usar esta página'}</button></div>
  </Dialog>;
}
