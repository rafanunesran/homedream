/** O que sustenta a casa: a pessoa marca paredes, vigas e pilares, e o app calcula a espessura de cada peça. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { BrickWall, Check as Tick, Columns3, Link2, MapPin, MoveHorizontal, Split, TriangleAlert } from 'lucide-react';
import type { Floor, Item, Project, StructOpts, Wall } from '../model/types';
import { corners } from '../model/arrange';
import type { Chosen } from '../model/edit';
import { nameOf } from '../model/catalog';
import { roomFaces, wallShape } from '../model/geometry';
import { setColumns } from '../model/columns';
import { reinforce } from '../model/reinforce';
import { applySizes, partText, partType, sizeParts, type Part, type Sized } from '../model/sizing';
import { madeName, withMade } from '../model/walls';
import { STRUCT, strong, wallName } from '../model/structure';
import { editFloor, editProject, editWalls, useEditor } from '../store';
import { Columns } from './Columns';
import { HouseMaterial } from './Made';
import { SlabCard } from './Slab';
import { Fold, Segment } from './fields';
import { show } from './dialog';
import { goTo } from './Extras';

type Mark = 'auto' | 'sim' | 'nao';
const markOf = (b?: boolean): Mark => (b === undefined ? 'auto' : b ? 'sim' : 'nao');
const fromMark = (m: Mark) => (m === 'auto' ? undefined : m === 'sim');
const optsOf = (p: Project): StructOpts => ({ ...STRUCT, ...p.struct });
const counts = (w: Wall | Item, f: Floor, o: StructOpts) => ('thickness' in w ? strong(w, f, o) : w.bearing !== false);
/** Marca uma peça. Trechos da mesma parede curva andam juntos. */
function setMark(f: Floor, id: string, m: Mark) {
  const w = f.walls.find((k) => k.id === id), i = f.items.find((k) => k.id === id), bearing = fromMark(m);
  if (w) for (const k of f.walls) { if (k === w || (w.arc && k.arc === w.arc)) k.bearing = bearing; }
  else if (i) i.bearing = bearing;
}
const MARKS = (wall: boolean) => ({ sim: 'Estrutural', nao: wall ? 'Só vedação' : 'Só enfeite', auto: 'Não definida' }) as Record<Mark, string>;
const autoText = (o: StructOpts, wall: boolean) => (!wall || o.bearing === 'todas' ? 'Sem definir, a simulação conta com ela para segurar a casa.' : 'Sem definir, a simulação não conta com ela.');

/** Bloco dos ajustes de uma parede, viga ou pilar. */
export function Bearing({ piece, floor, group }: { piece: Wall | Item; floor: Floor; /** Várias paredes, ou um pedaço de uma: a marca e a conta valem para todas. */ group?: Chosen }) {
  const p = useEditor((s) => s.project!), o = optsOf(p), wall = 'thickness' in piece, [busy, setBusy] = useState(false), [out, setOut] = useState<{ sized: Sized; floors: Project['floors'] } | null>(null), [failed, setFailed] = useState(false), run = useRef(0);
  useEffect(() => { setOut(null); setFailed(false); setBusy(false); return () => { run.current++; }; }, [piece.id, p.floors, p.struct]);
  const go = () => {
    const mine = ++run.current;
    setBusy(true); setFailed(false);
    sizeParts(p, o, async () => { if (mine !== run.current) throw new Error('parou'); await new Promise((r) => setTimeout(r, 0)); })
      .then((sized) => { if (mine === run.current) { setOut({ sized, floors: p.floors }); setBusy(false); } }, () => { if (mine === run.current) { setBusy(false); setFailed(true); } });
  };
  const ids = group ? group.walls.map((w) => w.id) : [piece.id], mine = out?.floors === p.floors ? out.sized.parts.filter((k) => ids.includes(k.id)) : [];
  // Com várias paredes, o texto é da que está pior.
  const part = mine.find((k) => k.fail) ?? mine.filter((k) => k.need).sort((a, b) => b.use - a.use)[0] ?? mine[0], grow = mine.filter((k) => k.need);
  return <>
    <Segment label="Na estrutura" value={markOf(piece.bearing)} options={MARKS(wall)} onChange={(m) => (wall ? editWalls({ bearing: fromMark(m) }) : editFloor((f) => setMark(f, piece.id, m)))} />
    {piece.bearing === undefined && <p className="quiet wide">{autoText(o, wall)}</p>}
    {wall && piece.bearing !== false && !group?.partial && <Columns key={ids.join()} walls={group?.walls ?? [piece as Wall]} floor={floor} />}
    {group?.partial ? <button className="btn wide" onClick={() => editWalls({})}><Split size={17} />Separar para calcular e pôr colunas</button> : piece.bearing !== false && (part ? <div className="partcard wide" role="status">
      <p>{partText(part)}</p>
      {mine.length > 1 && <p className="quiet">São {mine.length} pedaços nesta reta. Este é o que mais precisa de atenção.</p>}
      {grow.length > 0 && <button className="btn main" onClick={() => editProject((d) => applySizes(d, out!.sized, grow.map((k) => k.id)))}><MoveHorizontal size={17} />{grow.length > 1 ? `Engrossar os ${grow.length} pedaços` : `Engrossar para ${grow[0].need}`}</button>}
      <PutColumns part={part} />
      <Prop key={part.id} part={part} />
      {part.grade && <button className="btn" onClick={() => editWalls({ made: (part.made && withMade(p, o).floors.flatMap((f) => f.walls).find((w) => w.id === part.id)?.made) || undefined, fbk: part.grade })}><BrickWall size={17} />Usar bloco de {part.grade} MPa</button>}
      <button className="btn" onClick={() => show('estrutura', `peca:${piece.id}`)}>Ver todas as peças</button>
      <small className="quiet">Estimativa para o engenheiro conferir.</small>
    </div> : out ? <p className="quiet wide">Esta peça não segura nada nesta casa.</p>
      : <button className="btn wide" disabled={busy} onClick={go}><MoveHorizontal size={17} />{busy ? 'Calculando' : 'Calcular a espessura'}</button>)}
    {failed && <p className="note wide">Não consegui terminar a conta.</p>}
    {!part && piece.bearing === false && <button className="btn wide" onClick={() => show('estrutura', `peca:${piece.id}`)}>Ver todas as peças</button>}
  </>;
}

/** Viga fora da conta: encosta na laje e chega aos apoios, sem mexer no resto da casa. */
function Prop({ part }: { part: Part }) {
  const [busy, setBusy] = useState(false), [no, setNo] = useState(''), live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  if (!part.loose) return null;
  const go = async () => {
    const p = useEditor.getState().project!;
    setBusy(true); setNo('');
    try {
      const r = await reinforce(p, optsOf(p), async () => { if (!live.current) throw new Error('parou'); await new Promise((k) => setTimeout(k, 0)); }, part.id);
      if (!live.current || useEditor.getState().project!.floors !== p.floors) return;
      if (r.after.levels.some((l) => l.holds.some((h) => h.id === part.id))) editProject((d) => { for (const f of d.floors) f.items = r.project.floors.find((k) => k.id === f.id)!.items; });
      else setNo('Não achei lugar para os apoios, talvez por causa de portas, janelas ou escadas. Mova a viga até encostar em uma parede estrutural ou em um pilar.');
    } catch { if (live.current) setNo('Não consegui terminar a conta.'); } finally { if (live.current) setBusy(false); }
  };
  return <><button className="btn main" disabled={busy} onClick={go}><Link2 size={17} />{busy ? 'Procurando os apoios' : 'Fazer esta viga entrar na conta'}</button>
    <p className="quiet">{no || 'O app encosta a viga na laje, estica até a parede mais perto e põe pilar onde faltar. Dá para desfazer. Se ela é só enfeite, marque assim.'}</p></>;
}

/** Opção a engrossar: pôr as colunas que bastam. */
function PutColumns({ part }: { part: Part }) {
  const k = part.columns;
  return k ? <button className="btn" onClick={() => editProject((d) => { setColumns(d, part.floorId, part.id, k); })}><Columns3 size={17} />{part.has ? `Ficar com ${k} colunas` : k === 1 ? 'Pôr 1 coluna' : `Pôr ${k} colunas`}</button> : null;
}

function PartMap({ floor, opts, parts, picked, onPick }: { floor: Floor; opts: StructOpts; parts: Part[]; picked: string | null; onPick: (id: string) => void }) {
  const walls = floor.walls.filter((w) => !w.hidden && w.state !== 'demolir'), items = floor.items.filter((i) => partType(i) && !i.hidden).sort((a, b) => Number(partType(b) === 'beam') - Number(partType(a) === 'beam'));
  const rooms = useMemo(() => roomFaces(floor), [floor]);
  const pts = [...walls.flatMap((w) => [w.a, w.b]), ...items.flatMap((i) => corners(i))];
  if (!pts.length) return <p className="empty">Este andar ainda não tem paredes.</p>;
  const x0 = Math.min(...pts.map((q) => q.x)), y0 = Math.min(...pts.map((q) => q.y)), x1 = Math.max(...pts.map((q) => q.x)), y1 = Math.max(...pts.map((q) => q.y)), size = Math.max(x1 - x0, y1 - y0) / 26, m = size * 1.4;
  const look = (k: Wall | Item) => { const part = parts.find((q) => q.id === k.id); return part?.fail ? 'bad' : part?.need ? 'grow' : counts(k, floor, opts) ? 'yes' : 'no'; };
  const press = (id: string, name: string) => ({ role: 'button', tabIndex: 0, 'aria-label': name, 'aria-pressed': id === picked, onClick: () => onPick(id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(id); } } });
  return <svg className="simmap partmap" viewBox={`${x0 - m} ${y0 - m} ${x1 - x0 + 2 * m} ${y1 - y0 + 2 * m}`} role="group" aria-label={`Peças de ${floor.name}`}>
    {rooms.map(({ room, face }) => <polygon key={room.id} className="floor" points={face.poly.map((q) => `${q.x},${q.y}`).join(' ')} />)}
    {rooms.map(({ room }) => <text key={room.id} x={room.x} y={room.y} fontSize={size * 0.95} textAnchor="middle">{room.name}</text>)}
    {walls.map((w) => <g key={w.id} className={`part ${look(w)}${w.id === picked ? ' on' : ''}`} {...press(w.id, `Parede ${wallName(floor, w, rooms)}`)}>
      <line x1={w.a.x} y1={w.a.y} x2={w.b.x} y2={w.b.y} stroke="transparent" strokeWidth={size * 2} /><polygon points={wallShape(w, floor.walls).poly.map((q) => `${q.x},${q.y}`).join(' ')} /></g>)}
    {items.map((i) => { const least = partType(i) === 'pillar' ? size : 24, c = corners({ ...i, w: Math.max(i.w, least), d: Math.max(i.d, least) }).map((q) => `${q.x},${q.y}`).join(' '); return <g key={i.id} className={`part ${look(i)}${i.id === picked ? ' on' : ''}`} {...press(i.id, nameOf(i))}><polygon points={c} stroke="transparent" strokeWidth={size * 1.2} fill="transparent" className="hit" /><polygon points={c} strokeDasharray={partType(i) === 'beam' ? '30 12' : undefined} /></g>; })}
    {parts.filter((k) => k.tag).map((k) => <text key={k.id} className="tag" x={k.at.x} y={k.at.y} dy="0.36em" fontSize={size * 0.9} textAnchor="middle">{k.tag}</text>)}
  </svg>;
}

/** Tela da casa inteira, dentro da simulação. `sized` sobe para a janela, que tem o botão de aplicar. */
export function Parts({ start, floorId, setFloorId, onSized }: { start?: string; floorId: string; setFloorId: (id: string) => void; onSized: (s: Sized | null) => void }) {
  const p = useEditor((s) => s.project!), o = optsOf(p), key = `${o.slab}|${o.bearing}|${o.cover}|${o.made}|${o.fbk}`;
  const [picked, setPicked] = useState<string | null>(start ?? null), [sized, setSized] = useState<Sized | null>(null), [busy, setBusy] = useState(true), [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setBusy(true); setFailed(false); onSized(null);
    const timer = setTimeout(() => {
      sizeParts(p, o, async () => { if (!live) throw new Error('parou'); await new Promise((r) => setTimeout(r, 10)); })
        .then((s) => { if (live) { setSized(s); setBusy(false); onSized(s); } }, () => { if (live) { setBusy(false); setFailed(true); setSized(null); } });
    }, sized ? 500 : 30);
    return () => { live = false; clearTimeout(timer); };
  }, [key, p.floors]);

  const f = p.floors.find((k) => k.id === floorId) ?? p.floors[0], piece = f.walls.find((w) => w.id === picked) ?? f.items.find((i) => i.id === picked);
  const parts = busy ? [] : sized?.parts ?? [], here = parts.filter((k) => k.floorId === f.id), part = parts.find((k) => k.id === picked);
  const grow = parts.filter((k) => k.need), out = parts.filter((k) => k.fail && !k.load), bad = parts.filter((k) => k.fail && k.load), beams = parts.filter((k) => k.type === 'beam'), fine = parts.filter((k) => !k.need && !k.fail), left = busy ? 0 : sized?.after.issues.filter((i) => i.level !== 'dica' && !parts.some((k) => k.fail && k.id === i.sel?.id)).length ?? 0;
  const loose = !busy && !!sized?.after.issues.some((i) => i.key.startsWith('semApoio'));
  const pick = (id: string, floor?: string) => { setPicked(id === picked && !floor ? null : id); if (floor) { setFloorId(floor); document.querySelector('.partmap')?.scrollIntoView({ block: 'center' }); } };
  const all = (m: Mark) => editProject((d) => { const g = d.floors.find((k) => k.id === f.id)!; for (const w of g.walls) if (!w.hidden) w.bearing = fromMark(m); for (const i of g.items) if (partType(i)) i.bearing = fromMark(m); });
  const row = (k: Part) => <li key={k.id}><button className={k.fail ? 'aviso' : ''} aria-pressed={k.id === picked} onClick={() => pick(k.id, k.floorId)}>{k.fail ? <TriangleAlert size={19} /> : k.need ? <MoveHorizontal size={19} /> : <Tick size={19} />}<span><b>{k.name}</b>{p.floors.length > 1 && <small>{p.floors.find((q) => q.id === k.floorId)?.name}</small>}{k.made && <small>{k.made}</small>}{k.need && <strong className="grow">{k.now} para {k.need}</strong>}<span>{partText(k)}</span></span></button></li>;
  const wall = !!piece && 'thickness' in piece;

  return <>
    <p role="status" className="simsay"><b>{busy ? 'Calculando as medidas' : failed ? 'Não consegui terminar a conta desta planta.' : loose ? 'Falta apoio: há laje sem nada estrutural embaixo' : grow.length ? `${grow.length} ${grow.length === 1 ? 'peça precisa' : 'peças precisam'} engrossar` : out.length ? `${out.length} ${out.length === 1 ? 'peça ficou' : 'peças ficaram'} fora da conta` : bad.length ? 'Engrossar não resolve tudo' : parts.length ? 'Nenhuma peça precisa engrossar' : 'Nenhuma peça estrutural'}</b>
      <span className="quiet">Toque em uma parede, viga ou pilar para dizer se ela sustenta a casa. A conta se refaz a cada mudança.</span>
      {beams.length > 0 && <span>{beams.length === 1 ? (beams[0].loose ? 'A viga da casa está fora da conta.' : 'A viga da casa entrou na conta.') : `Vigas na conta: ${beams.filter((k) => !k.fail || k.load).length} de ${beams.length}.`}</span>}</p>
    {p.floors.length > 1 && <div className="floors">{p.floors.map((k) => <button key={k.id} className="btn" aria-pressed={k.id === f.id} onClick={() => { setFloorId(k.id); setPicked(null); }}>{k.name}</button>)}</div>}
    <HouseMaterial p={p} opts={o} />
    <PartMap floor={f} opts={o} parts={here} picked={picked} onPick={pick} />
    <div className="partkey"><span className="yes"><i />Estrutural</span><span className="grow"><i />Precisa engrossar</span><span className="no"><i />Não sustenta</span>{(bad.length > 0 || out.length > 0) && <span className="bad"><i />{!bad.length ? 'Fora da conta' : out.length ? 'Fora da conta ou sem solução' : 'Engrossar não resolve'}</span>}</div>
    {piece && <div className="partcard"><b>{wall ? `Parede ${wallName(f, piece as Wall, roomFaces(f))}` : nameOf(piece as Item)}</b>
      <Segment label="Na estrutura" value={markOf(piece.bearing)} options={MARKS(wall)} onChange={(m) => editFloorById(f.id, (g) => setMark(g, piece.id, m))} />
      {wall && <p className="quiet">{madeName(withMade(p, o).floors.flatMap((g) => g.walls).find((w) => w.id === piece.id)!)}</p>}
      <p>{busy ? 'Calculando' : part ? partText(part) : counts(piece, f, o) ? 'Esta peça não segura nada nesta casa.' : 'A simulação não conta com ela para segurar a casa.'}</p>
      {part && <PutColumns part={part} />}
      {part && <Prop key={part.id} part={part} />}
      {wall && piece.bearing !== false && <Columns key={piece.id} walls={[piece as Wall]} floor={f} />}
      <button className="btn" onClick={() => { useEditor.setState({ floorId: f.id }); goTo({ type: wall ? 'wall' : 'item', id: piece.id }, wall ? { x: ((piece as Wall).a.x + (piece as Wall).b.x) / 2, y: ((piece as Wall).a.y + (piece as Wall).b.y) / 2 } : (piece as Item)); }}><MapPin size={17} />Mostrar na planta</button></div>}
    <SlabCard p={p} opts={o} floorId={f.id} />
    <div className="field"><span>Marcar tudo em {f.name}</span><div className="pair"><button className="btn" onClick={() => all('sim')}>Tudo estrutural</button><button className="btn" onClick={() => all('nao')}>Nada estrutural</button></div></div>
    {left > 0 && <p className="note">Mesmo com as medidas novas, a simulação ainda aponta {left} {left === 1 ? 'ponto' : 'pontos'} para rever, como vão grande ou parede sem apoio. Volte à simulação para ver e corrigir com vigas e pilares.</p>}
    {out.length > 0 && <div className="simplan"><h3>Ficaram fora da conta</h3><ul className="issues">{out.map(row)}</ul><p className="quiet">Toque em uma delas para ver como resolver.</p></div>}
    {grow.length > 0 && <div className="simplan"><h3>Precisam engrossar</h3><ul className="issues">{grow.map(row)}</ul><p className="quiet">A parede cresce metade para cada lado. Confira os móveis encostados nela.</p></div>}
    {bad.length > 0 && <div className="simplan"><h3>Engrossar não resolve</h3><ul className="issues">{bad.map(row)}</ul></div>}
    {fine.length > 0 && <Fold title={`Já têm medida suficiente (${fine.length})`}><ul className="issues wide">{fine.map(row)}</ul></Fold>}
    <p className="note">É uma estimativa para o engenheiro conferir. O app não garante que a casa é segura. A conta usa o material escolhido, ou bloco comum quando não há escolha, concreto comum e uma cinta de concreto ligando as colunas no alto da parede, sem fundação, ferragem nem vento.</p>
  </>;
}

const editFloorById = (id: string, fn: (f: Floor) => void) => editProject((d) => fn(d.floors.find((k) => k.id === id)!));
