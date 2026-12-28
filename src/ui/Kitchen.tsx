import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Plus, Trash2, WandSparkles } from 'lucide-react';
import type { Floor, ModKind } from '../model/types';
import { roomFaces } from '../model/geometry';
import { itemsInRoom } from '../model/edit';
import { kindOf } from '../model/generate';
import { itemDef, partsOf } from '../model/catalog';
import { fitCells, freeSpan, HIGH_KINDS, KITCHEN, kitchenItems, kitchenSides, layout, LOW_KINDS, MODS, readKitchen, total, type Cell, type KitchenLook, type Run, type Side } from '../model/kitchen';
import { partColor } from '../editor/ItemSymbol';
import { editFloor, pickItems, useFloor } from '../store';
import { Check, Dialog, Fold, NumField, Segment, Select, Swatches } from './fields';
import { flash } from './dialog';
import { meters } from './format';

type Pick = { run: number; row: 'low' | 'high'; i: number };
const names = (l: ModKind[]) => Object.fromEntries(l.map((k) => [k, MODS[k].name])) as Record<ModKind, string>;
const LOW = names(LOW_KINDS), HIGH = names(HIGH_KINDS);
const FRONTS = ['#f3f3f0', '#e8e4da', '#a9794f', '#6b4a33', '#51646b', '#7f9a86', '#33383d'], STONES = ['#4a4d50', '#f3f3f0', '#cfc3ae', '#8c8f91', '#a9794f'];

/** A fila vista de frente. As peças são as mesmas da planta e do 3D. */
function Front({ run, look, sel, index, onPick }: { run: Run; look: KitchenLook; sel: Pick | null; index: number; onPick: (p: Pick) => void }) {
  const items = kitchenItems([{ ...run }], look, 'x'), L = run.side.length, H = look.highZ + look.highH + 15, f = Math.max(9, L / 30);
  const cells = (['high', 'low'] as const).flatMap((row) => { let at = run.from; return run[row].map((c, i) => { const x = at; at += c.w; return { row, i, c, x }; }); });
  const u = (i: { x: number; y: number }) => { const d = { x: (run.side.b.x - run.side.a.x) / L, y: (run.side.b.y - run.side.a.y) / L }; return (i.x - run.side.a.x) * d.x + (i.y - run.side.a.y) * d.y; };
  return (
    <svg className="elevation" viewBox={`-8 ${-H - 6} ${L + 16} ${H + f * 2.2 + 6}`} role="img" aria-label="Armários vistos de frente">
      <rect x={0} y={-H} width={L} height={H} fill="#f4f1ea" stroke="#1b2733" strokeWidth={1.5} />
      {run.side.windows.map(([a, b], i) => <rect key={`w${i}`} x={a} y={-look.highZ - 65} width={b - a} height={110} fill="#cfe5ee" stroke="#1b2733" />)}
      {run.side.doors.map(([a, b], i) => <rect key={`d${i}`} x={a} y={-210} width={b - a} height={210} fill="#d8c6ae" stroke="#1b2733" />)}
      {items.map((i) => <g key={i.id} transform={`translate(${u(i)} ${-i.elev})`}>{partsOf(i).sort((a, b) => a.y + a.d / 2 - b.y - b.d / 2).map((p, n) => <rect key={n} x={p.x - p.w / 2} y={-p.z - p.h} width={p.w} height={p.h} fill={partColor(i, p.c)} stroke="#40505e" strokeWidth={0.6} />)}</g>)}
      {cells.map(({ row, i, c, x }) => {
        const tall = row === 'low' && (c.kind === 'geladeira' || c.kind === 'torre'), on = sel?.run === index && sel.row === row && sel.i === i, z = row === 'low' ? 0 : look.highZ, h = tall ? look.highZ + look.highH : row === 'low' ? look.topH : look.highH;
        return <g key={`${row}${i}`} role="button" tabIndex={0} aria-label={`${MODS[c.kind].name}, ${Math.round(c.w)} cm`} aria-pressed={on} onClick={() => onPick({ run: index, row, i })} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick({ run: index, row, i }); } }}>
          <rect x={x} y={-z - h} width={c.w} height={h} fill={on ? '#1f4fbf' : c.kind === 'vao' ? '#ffffff' : 'transparent'} fillOpacity={on ? 0.22 : c.kind === 'vao' ? 0.25 : 0} stroke={on ? '#1f4fbf' : c.kind === 'vao' ? '#93a4b2' : 'none'} strokeWidth={on ? 3 : 1} strokeDasharray={c.kind === 'vao' && !on ? '5 4' : undefined} />
          {row === 'low' && c.w > f * 1.9 && <text x={x + c.w / 2} y={f * 1.3} textAnchor="middle" fontSize={f} fontWeight={600} fill="#1b2733">{Math.round(c.w)}</text>}
        </g>;
      })}
    </svg>
  );
}

/** O cômodo visto de cima, para escolher a parede. */
function Walls({ floor, face, sides, on, onPick }: { floor: Floor; face: { poly: { x: number; y: number }[] }; sides: Side[]; on: Side[]; onPick: (i: number) => void }) {
  const xs = face.poly.map((p) => p.x), ys = face.poly.map((p) => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, m = Math.max(w, h) * 0.06;
  return <svg className="kwalls" viewBox={`${x0 - m} ${y0 - m} ${w + 2 * m} ${h + 2 * m}`} role="group" aria-label="Escolha a parede">
    <polygon points={face.poly.map((p) => `${p.x},${p.y}`).join(' ')} fill="#fff" stroke="#1b2733" strokeWidth={m / 3} />
    {sides.map((s, i) => <g key={i} role="button" tabIndex={0} aria-label={`Parede de ${meters(s.length)}`} aria-pressed={on.includes(s)} onClick={() => onPick(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(i); } }}>
      <path d={`M${s.a.x} ${s.a.y}L${s.b.x} ${s.b.y}`} stroke="transparent" strokeWidth={m * 2.6} />
      <path d={`M${s.a.x} ${s.a.y}L${s.b.x} ${s.b.y}`} stroke={on.some((k) => k.a === s.a && k.b === s.b) ? '#1f4fbf' : '#b9c6d0'} strokeWidth={m * 0.8} />
      {s.doors.map(([a, b], k) => { const d = { x: (s.b.x - s.a.x) / s.length, y: (s.b.y - s.a.y) / s.length }; return <path key={k} d={`M${s.a.x + d.x * a} ${s.a.y + d.y * a}L${s.a.x + d.x * b} ${s.a.y + d.y * b}`} stroke="#d8a878" strokeWidth={m * 0.8} />; })}</g>)}
    <title>{floor.name}</title>
  </svg>;
}

/** `target` é o grupo de uma cozinha pronta, o id de um cômodo, ou vazio. */
export function Kitchen({ target, onClose }: { target: string; onClose: () => void }) {
  const floor = useFloor();
  const faces = useMemo(() => roomFaces(floor), [floor]);
  const old = useMemo(() => floor.items.filter((i) => target && i.group === target && i.mod), [floor, target]);
  const [roomId, setRoom] = useState(() => {
    if (old.length) return faces.find((f) => itemsInRoom(floor, f.face).some((i) => i.id === old[0].id))?.room.id ?? faces[0]?.room.id ?? '';
    return (faces.find((f) => f.room.id === target) ?? faces.find((f) => kindOf(f.room.name) === 'cozinha') ?? faces[0])?.room.id ?? '';
  });
  const hit = faces.find((f) => f.room.id === roomId), sides = useMemo(() => (hit ? kitchenSides(floor, hit.face).filter((s) => s.length >= 60) : []), [hit?.face]);
  const longest = () => sides.reduce((b, s, i) => { const l = (k: Side) => { const [x, y] = freeSpan(k); return y - x; }; return b < 0 || l(s) > l(sides[b]) + 1 ? i : b; }, -1);
  const start = useMemo(() => (old.length ? readKitchen(old, sides) : null), []);
  const [first, setFirst] = useState(() => (start ? sides.indexOf(start.runs[0].side) : longest()));
  const [shape, setShape] = useState<'reta' | 'L'>(start && start.runs.length > 1 ? 'L' : 'reta');
  const [runs, setRuns] = useState<Run[]>(() => start?.runs ?? (sides.length ? layout(sides, longest(), 'reta') : []));
  const [look, setLook] = useState<KitchenLook>(start?.look ?? KITCHEN);
  const [sel, setSel] = useState<Pick | null>(null);
  const [clear, setClear] = useState(!old.length);
  const again = (i: number, s: 'reta' | 'L', from = sides) => { setFirst(i); setShape(s); setSel(null); 
    let at = i, r = layout(from, i, s);
    // Sem canto livre nesta parede, procura outra que aceite o L.
    if (s === 'L' && r.length < 2) {
      const other = from.map((_, n) => n).sort((a, b) => from[b].length - from[a].length).find((n) => layout(from, n, 'L').length > 1);
      if (other === undefined) { flash('Este cômodo não tem um canto livre para a cozinha em L.'); setShape('reta'); }
      else { at = other; r = layout(from, at, 'L'); setFirst(at); }
    }
    setRuns(r);
  };
  const loose = useMemo(() => (hit ? itemsInRoom(floor, hit.face).filter((i) => !i.mod && !i.locked && itemDef(i.type).group === 'Cozinha' && !['ilha', 'banqueta'].includes(i.type)) : []), [hit, floor]);

  if (!hit || !sides.length) return <Dialog title="Cozinha planejada" onClose={onClose}><p>Crie um cômodo na planta antes de montar a cozinha.</p><div className="row"><button className="btn main" onClick={onClose}>Fechar</button></div></Dialog>;

  const cell = sel && runs[sel.run]?.[sel.row][sel.i];
  const change = (fn: (l: Cell[]) => Cell[]) => sel && setRuns(runs.map((r, n) => (n === sel.run ? { ...r, [sel.row]: fn(r[sel.row].map((c) => ({ ...c }))) } : r)));
  const free = (r: Run, row: 'low' | 'high') => Math.round(r.to - r.from - total(r[row]));
  const over = runs.some((r) => free(r, 'low') < -1 || free(r, 'high') < -1);
  const move = (by: 1 | -1) => { if (!sel) return; const j = sel.i + by, l = runs[sel.run][sel.row]; if (!l[j] || l[j].kind === 'canto' || l[sel.i].kind === 'canto') return; change((k) => { [k[sel.i], k[j]] = [k[j], k[sel.i]]; return k; }); setSel({ ...sel, i: j }); };
  const add = (r: number, row: 'low' | 'high') => {
    const room = free(runs[r], row), l = runs[r][row], kind: ModKind = row === 'low' ? 'porta' : 'aereo', at = l.at(-1)?.kind === 'canto' ? l.length - 1 : l.length;
    setRuns(runs.map((k, n) => (n === r ? { ...k, [row]: [...l.slice(0, at), { kind, w: Math.max(20, Math.min(80, room)) }, ...l.slice(at)] } : k)));
    setSel({ run: r, row, i: at });
  };
  const save = () => {
    const made = kitchenItems(runs, look, old[0]?.group);
    if (!made.length) { flash('A cozinha ficou sem nenhum armário.'); return; }
    const gone = new Set([...old, ...(clear ? loose : [])].map((i) => i.id));
    editFloor((f) => { f.items = [...f.items.filter((i) => !gone.has(i.id)), ...made]; });
    pickItems([made[0].id]);
    onClose();
  };
  const set = (v: Partial<KitchenLook>) => setLook({ ...look, ...v });
  return (
    <Dialog title="Cozinha planejada" big onClose={onClose}>
      <div className="kitchen">
        <div className="kplace">
          <Walls floor={floor} face={hit.face} sides={sides} on={runs.map((r) => r.side)} onPick={(i) => again(i, shape)} />
          <div className="fields">
            {faces.length > 1 && !old.length && <Select wide label="Cômodo" value={roomId} options={Object.fromEntries(faces.map((f) => [f.room.id, f.room.name]))} onChange={(id) => { setRoom(id); const s = kitchenSides(floor, faces.find((f) => f.room.id === id)!.face).filter((k) => k.length >= 60); const b = s.reduce((m, k, i) => { const [x, y] = freeSpan(k), [p, q] = freeSpan(s[m]); return y - x > q - p + 1 ? i : m; }, 0); again(b, 'reta', s); }} />}
            <Segment label="Formato" value={shape} options={{ reta: 'Em linha', L: 'Em L' }} onChange={(s) => again(first, s)} />
            <p className="quiet wide">Toque em uma parede no desenho para montar nela.</p>
          </div>
        </div>
        {runs.map((r, n) => <section key={n}>
          {runs.length > 1 && <h3>{n ? 'Parede da direita' : 'Primeira parede'}</h3>}
          <Front run={r} look={look} sel={sel} index={n} onPick={setSel} />
          <div className="tags">
            <button className="btn" onClick={() => add(n, 'low')}><Plus size={16} />Embaixo</button>
            <button className="btn" onClick={() => add(n, 'high')}><Plus size={16} />Em cima</button>
            {(['low', 'high'] as const).some((k) => Math.abs(free(r, k)) > 1) && <button className="btn" onClick={() => setRuns(runs.map((k, i) => (i === n ? { ...k, low: fitCells(k.low, k.to - k.from), high: fitCells(k.high, k.to - k.from) } : k)))}><WandSparkles size={16} />Ajustar à parede</button>}
          </div>
          {(['low', 'high'] as const).map((k) => { const v = free(r, k); return Math.abs(v) > 1 && <p key={k} className={v < 0 ? 'note' : 'quiet'}>{k === 'low' ? 'Embaixo' : 'Em cima'} {v < 0 ? `passa ${-v} cm do espaço da parede.` : `ainda sobram ${v} cm.`}</p>; })}
        </section>)}
        {cell && sel ? <section className="fields kcell">
          {cell.kind === 'canto' ? <p className="wide">O armário de canto liga as duas paredes e tem medida fixa.</p> : <>
            <Select wide label="Módulo escolhido" value={cell.kind} options={sel.row === 'low' ? LOW : HIGH} onChange={(kind) => change((l) => { l[sel.i] = { kind, w: Math.max(MODS[kind].min, Math.min(MODS[kind].max, l[sel.i].w)) }; return l; })} />
            <NumField label="Largura" min={MODS[cell.kind].min} max={MODS[cell.kind].max} value={cell.w} onChange={(w) => change((l) => { l[sel.i].w = w; return l; })} />
            <div className="pair end">
              <button className="btn icon" aria-label="Mover para a esquerda" onClick={() => move(-1)}><ArrowLeft size={18} /></button>
              <button className="btn icon" aria-label="Mover para a direita" onClick={() => move(1)}><ArrowRight size={18} /></button>
              <button className="btn icon" aria-label="Tirar este módulo" onClick={() => { change((l) => l.filter((_, i) => i !== sel.i)); setSel(null); }}><Trash2 size={18} /></button>
            </div></>}
        </section> : <p className="quiet">Toque em um armário para trocar o tipo, a largura ou o lugar.</p>}
        <Fold title="Cores e puxador" open>
          <Swatches label="Portas de baixo" colors={FRONTS} value={look.front} onChange={(front) => set({ front })} />
          <Swatches label="Portas de cima" colors={FRONTS} value={look.high} onChange={(high) => set({ high })} />
          <Swatches label="Tampo" colors={STONES} value={look.top} onChange={(top) => set({ top })} />
          <Segment label="Puxador" value={look.pull} options={{ barra: 'Barra', cava: 'Cava', nenhum: 'Sem' }} onChange={(pull) => set({ pull })} />
          <Segment label="Frontão" value={look.splash > 20 ? 'alto' : look.splash ? 'baixo' : 'sem'} options={{ sem: 'Sem', baixo: '10 cm', alto: 'Até os aéreos' }} onChange={(k) => set({ splash: k === 'sem' ? 0 : k === 'baixo' ? 10 : look.highZ - look.topH })} />
        </Fold>
        <Fold title="Medidas dos armários">
          <NumField label="Altura do tampo" min={70} max={110} value={look.topH} onChange={(topH) => set({ topH })} />
          <NumField label="Fundo da bancada" min={45} max={80} value={look.depth} onChange={(depth) => set({ depth })} />
          <NumField label="Altura dos aéreos do chão" min={120} max={200} value={look.highZ} onChange={(highZ) => set({ highZ })} />
          <NumField label="Tamanho dos aéreos" min={30} max={130} value={look.highH} onChange={(highH) => set({ highH })} />
        </Fold>
        {loose.length > 0 && <Check label={`Tirar os ${loose.length} móveis de cozinha avulsos deste cômodo`} value={clear} onChange={setClear} />}
      </div>
      <div className="row stick"><button className="btn" onClick={onClose}>Cancelar</button><button className="btn main" disabled={over} onClick={save}>{old.length ? 'Atualizar cozinha' : 'Colocar na planta'}</button></div>
    </Dialog>
  );
}
