import { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, House, Layers, Plus, X } from 'lucide-react';
import { wallShape, roomFaces } from '../model/geometry';
import { floorAbove, floorArea, nextFloorName, type Front } from '../model/newFloor';
import type { Floor, Pt } from '../model/types';
import { addFloor, isolatedRoom, nextRoom, openRoof, select, showAll, showFloor, useEditor, useFloor } from '../store';
import { floorBounds } from '../editor/Plan2D';
import { Dialog } from './fields';
import { meters, sqm } from './format';

type Kind = 'toda' | 'comodos' | 'recuo' | 'branco';
const KINDS: { id: Kind; name: string; note: string }[] = [
  { id: 'toda', name: 'Área toda', note: 'Mesmo tamanho do andar de baixo' },
  { id: 'comodos', name: 'Só uma parte', note: 'Em cima dos cômodos que você escolher' },
  { id: 'recuo', name: 'Com varanda', note: 'Recua um lado e deixa um terraço' },
  { id: 'branco', name: 'Em branco', note: 'Você desenha do zero' },
];
const SIDES: { id: Front; name: string }[] = [
  { id: 'fundos', name: 'Em cima' }, { id: 'frente', name: 'Embaixo' }, { id: 'esquerda', name: 'Esquerda' }, { id: 'direita', name: 'Direita' },
];
const DEPTHS = [100, 150, 200, 300];

const pts = (p: Pt[]) => p.map((q) => `${q.x},${q.y}`).join(' ');
const loops = (l: Pt[][]) => l.map((p) => `M${p.map((q) => `${q.x} ${q.y}`).join('L')}Z`).join('');

/** O andar de baixo em cinza e, por cima, a área do andar novo. */
function Preview({ base, next, picked, onPick }: { base: Floor; next: Floor | null; picked: string[]; onPick?: (id: string) => void }) {
  const b = floorBounds({ ...base, items: [] }), m = 30;
  const under = useMemo(() => roomFaces(base), [base]);
  const over = useMemo(() => (next ? roomFaces(next) : []), [next]);
  const size = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 24;
  return (
    <svg className="floor-preview" viewBox={`${b.x0 - m} ${b.y0 - m} ${b.x1 - b.x0 + 2 * m} ${b.y1 - b.y0 + 2 * m}`} role={onPick ? 'group' : 'img'} aria-label="Área do novo andar sobre o andar de baixo">
      {base.walls.map((w) => <polygon key={w.id} points={pts(wallShape(w, base.walls).poly)} className="under" />)}
      {over.map(({ room, face }) => <path key={room.id} d={loops([face.poly, ...face.holes])} fillRule="evenodd" className="area" />)}
      {next?.walls.map((w) => <polygon key={w.id} points={pts(wallShape(w, next.walls).poly)} className="over" />)}
      {next?.openings.map((o) => {
        const w = next.walls.find((k) => k.id === o.wallId)!, t = o.width / 2 / Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
        const at = (k: number) => ({ x: w.a.x + (w.b.x - w.a.x) * k, y: w.a.y + (w.b.y - w.a.y) * k }), p = at(o.t - t), q = at(o.t + t);
        return <line key={o.id} x1={p.x} y1={p.y} x2={q.x} y2={q.y} className="gap" strokeWidth={w.thickness * 0.6} />;
      })}
      {onPick && under.map(({ room, face }) => {
        const on = picked.includes(room.id);
        return (
          <g key={room.id} role="checkbox" aria-checked={on} aria-label={room.name} tabIndex={0} className="pick"
            onClick={() => onPick(room.id)} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onPick(room.id); } }}>
            <path d={loops([face.poly, ...face.holes])} fillRule="evenodd" />
            <text x={room.x} y={room.y} fontSize={size} textAnchor="middle">{room.name}</text>
            <text x={room.x} y={room.y + size * 1.2} fontSize={size * 0.9} textAnchor="middle">{on ? '✓ ' : ''}{sqm(face.area)}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function NewFloorDialog({ onClose }: { onClose: () => void }) {
  const floors = useEditor((s) => s.project!.floors);
  const base = floors.at(-1)!;
  const all = useMemo(() => roomFaces(base).map(({ room }) => room.id), [base]);
  const [kind, setKind] = useState<Kind>(all.length ? 'toda' : 'branco');
  const [picked, setPicked] = useState<string[]>([]);
  const [partitions, setPartitions] = useState(false);
  const [side, setSide] = useState<Front>('frente');
  const [depth, setDepth] = useState(150);
  const name = nextFloorName(floors.filter((f) => !f.sub));

  const plan = (k: Kind, d = depth, s = side) => floorAbove(base, {
    name, partitions, roomIds: k === 'branco' ? [] : k === 'comodos' ? picked : all, setback: k === 'recuo' ? { side: s, depth: d } : undefined,
  });
  const next = useMemo(() => plan(kind), [base, kind, picked, partitions, side, depth]);
  const fits = useMemo(() => (kind === 'recuo' ? DEPTHS.filter((d) => plan('recuo', d)) : DEPTHS), [base, kind, partitions, side]);
  const area = next ? floorArea(next) : 0;
  const ready = kind === 'branco' || area > 0;
  const toggle = (id: string) => setPicked((l) => (l.includes(id) ? l.filter((k) => k !== id) : [...l, id]));

  return (
    <Dialog title={`Novo andar: ${name}`} onClose={onClose}>
      {all.length > 0
        ? <Preview base={base} next={next} picked={picked} onPick={kind === 'comodos' ? toggle : undefined} />
        : <p className="note">“{base.name}” ainda não tem cômodos fechados, por isso só dá para começar em branco.</p>}
      <p className="floor-sum" aria-live="polite">
        {kind === 'branco' ? 'Sem paredes. O andar de baixo aparece em cinza para guiar o desenho.'
          : kind === 'comodos' && !picked.length ? 'Toque na planta nos cômodos que terão andar em cima.'
            : next ? <><b>{sqm(area)}</b> de área sobre o andar de baixo ({base.name})</> : 'Esse recuo não cabe neste lado. Escolha outro.'}
      </p>
      <div className="floor-kinds" role="radiogroup" aria-label="Área do novo andar">
        {KINDS.map((k) => <button key={k.id} role="radio" aria-checked={kind === k.id} disabled={!all.length && k.id !== 'branco'} onClick={() => setKind(k.id)}><b>{k.name}</b><small>{k.note}</small></button>)}
      </div>
      {kind === 'recuo' && <>
        <div className="field"><span>Lado da varanda na planta</span><div className="chips">{SIDES.map((s) => <button key={s.id} className="btn" aria-pressed={side === s.id} onClick={() => setSide(s.id)}>{s.name}</button>)}</div></div>
        <div className="field"><span>Largura da varanda</span><div className="chips">{DEPTHS.map((d) => <button key={d} className="btn" aria-pressed={depth === d} disabled={!fits.includes(d)} onClick={() => setDepth(d)}>{meters(d)}</button>)}</div></div>
      </>}
      {kind !== 'branco' && <div className="field"><span>O que vem do andar de baixo</span>
        <div className="chips two">
          <button className="btn" aria-pressed={!partitions} onClick={() => setPartitions(false)}>Só o contorno</button>
          <button className="btn" aria-pressed={partitions} onClick={() => setPartitions(true)}>Com os cômodos</button>
        </div>
        <small>{partitions ? 'Vêm as paredes, as portas de dentro e as janelas. Os móveis não vêm.' : 'Vêm só as paredes de fora. Os móveis não vêm.'}</small>
      </div>}
      <div className="row stick"><button className="btn" onClick={onClose}>Cancelar</button><button className="btn main" disabled={!ready || !next} onClick={() => { addFloor(next!); onClose(); }}>Criar andar</button></div>
    </Dialog>
  );
}

/** Cômodo isolado: o nome dele, os vizinhos e a volta para a casa toda. */
export function RoomBar() {
  const id = useEditor(isolatedRoom), floor = useFloor(), room = floor.rooms.find((r) => r.id === id);
  if (!room) return null;
  return (
    <div className="room-bar" role="group" aria-label={`Cômodo isolado: ${room.name}`}>
      {floor.rooms.length > 1 && <button aria-label="Cômodo anterior" onClick={() => nextRoom(-1)}><ChevronLeft size={19} /></button>}
      <button className="name" aria-label={`Ajustes de ${room.name}`} onClick={() => select({ type: 'room', id: room.id })}><span>{room.name}</span></button>
      {floor.rooms.length > 1 && <button aria-label="Próximo cômodo" onClick={() => nextRoom(1)}><ChevronRight size={19} /></button>}
      <button className="out" aria-label="Mostrar a casa toda" onClick={showAll}><X size={19} /></button>
    </div>
  );
}

/** Troca de andar direto na planta e no 3D. */
export function FloorSwitch({ onNew }: { onNew: () => void }) {
  const floors = useEditor((s) => s.project!.floors);
  const floor = useFloor();
  const roofing = useEditor((s) => s.roofing), name = roofing ? 'Telhado' : floor.name;
  const [open, setOpen] = useState(false);
  return (
    <div className="floor-switch">
      <button className="btn" aria-expanded={open} aria-label={`Andar atual: ${name}. Trocar de andar`} onClick={() => setOpen(!open)}>{roofing ? <House size={18} /> : <Layers size={18} />}<span>{name}</span><ChevronDown size={16} /></button>
      {open && <>
        <div className="away" onPointerDown={() => setOpen(false)} />
        <div className="list" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
          <button aria-current={roofing} onClick={() => { openRoof(); setOpen(false); }}><span>Telhado<small>Claraboia, placas solares</small></span>{roofing && <Check size={18} />}</button>
          {[...floors].reverse().map((f) => {
            const on = !roofing && f.id === floor.id, a = floorArea(f);
            return <button key={f.id} aria-current={on} onClick={() => { showFloor(f.id); setOpen(false); }}><span>{f.name}<small>{a ? sqm(a) : 'Sem cômodos'}</small></span>{on && <Check size={18} />}</button>;
          })}
          <button className="new" onClick={() => { setOpen(false); onNew(); }}><Plus size={18} />Novo andar</button>
        </div>
      </>}
    </div>
  );
}
