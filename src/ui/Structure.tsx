/** Simulação estrutural: roda a conta, mostra o mapa das lajes e a lista do que preocupa. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, CircleAlert, Hammer, Info, MapPin, MoveHorizontal, TriangleAlert, Undo2 } from 'lucide-react';
import type { Floor, Project, StructOpts } from '../model/types';
import { roomFaces, wallShape } from '../model/geometry';
import { corners } from '../model/arrange';
import { canFix, reinforce, type Change, type Reinforced } from '../model/reinforce';
import { simulate, STRUCT, type Level, type StructIssue, type StructResult } from '../model/structure';
import { SINK_MAX, sinkColor, sinkRgb, useColor } from '../editor/heat';
import { editProject, editQuiet, undo, useEditor } from '../store';
import { applySizes, type Sized } from '../model/sizing';
import { HouseMaterial } from './Made';
import { Parts } from './Parts';
import { SlabCard } from './Slab';
import { slabIssue } from '../model/slab';
import { Dialog, Fold, Segment } from './fields';
import { goTo } from './Extras';
import { Guard3D } from './Open3D';

const Stress3D = lazy(() => import('../editor/Stress3D'));
const ICON = { erro: CircleAlert, aviso: TriangleAlert, dica: Info };
const NAMES = { erro: ['grave', 'graves'], aviso: ['para rever', 'para rever'], dica: ['dica', 'dicas'] } as const;
const count = (l: StructIssue[]) => (['erro', 'aviso', 'dica'] as const).map((k) => [l.filter((i) => i.level === k).length, k] as const).filter(([n]) => n).map(([n, k]) => `${n} ${NAMES[k][n === 1 ? 0 : 1]}`).join(', ');

/** Pinta a descida da laje, com a passagem suave entre os nós da malha. */
function heat(l: Level) {
  const p = l.plate!, k = 5, c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = p.nx * k; c.height = p.ny * k;
  const img = g.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const i = Math.floor(x / k), j = Math.floor(y / k), o = (y * c.width + x) * 4;
    if (!p.on[j * p.nx + i]) continue;
    const u = (x % k + 0.5) / k, v = (y % k + 0.5) / k, n = j * (p.nx + 1) + i, d = n + p.nx + 1;
    img.data.set([...sinkRgb((l.sink[n] * (1 - u) + l.sink[n + 1] * u) * (1 - v) + (l.sink[d] * (1 - u) + l.sink[d + 1] * u) * v), 255], o);
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

function Map({ floor, level, issues, picked, onPick, ids }: { floor: Floor; level: Level; issues: StructIssue[]; picked: number | null; onPick: (n: number) => void; ids?: string[] }) {
  const src = useMemo(() => (level.plate ? heat(level) : ''), [level]);
  const rooms = useMemo(() => roomFaces(floor), [floor]);
  const p = level.plate, w = p ? p.nx * p.hx * 100 : 0, h = p ? p.ny * p.hy * 100 : 0;
  const pts = [...floor.walls.flatMap((k) => [k.a, k.b]), ...issues.map((i) => i.at), ...(p ? [{ x: level.x0, y: level.y0 }, { x: level.x0 + w, y: level.y0 + h }] : [])];
  if (!pts.length) return <p className="empty">Este andar ainda não tem paredes.</p>;
  const x0 = Math.min(...pts.map((q) => q.x)), y0 = Math.min(...pts.map((q) => q.y)), x1 = Math.max(...pts.map((q) => q.x)), y1 = Math.max(...pts.map((q) => q.y)), size = Math.max(x1 - x0, y1 - y0) / 26, m = size * 1.4;
  return <svg className="simmap" viewBox={`${x0 - m} ${y0 - m} ${x1 - x0 + 2 * m} ${y1 - y0 + 2 * m}`} role="group" aria-label={`Mapa da laje sobre ${floor.name}`}>
    {src && <image href={src} x={level.x0} y={level.y0} width={w} height={h} preserveAspectRatio="none" />}
    {floor.walls.filter((k) => !k.hidden && k.state !== 'demolir').map((k) => { const hold = level.holds.find((o) => o.id === k.id); return <polygon key={k.id} points={wallShape(k, floor.walls).poly.map((q) => `${q.x},${q.y}`).join(' ')} fill={hold ? useColor(hold.use) : '#fff'} stroke="#1d3a30" strokeWidth={hold ? 0 : 2} />; })}
    {floor.openings.map((o) => { const k = floor.walls.find((q) => q.id === o.wallId); if (!k || k.hidden || k.state === 'demolir') return null; const L = Math.hypot(k.b.x - k.a.x, k.b.y - k.a.y), t = o.width / 2 / L, at = (u: number) => [k.a.x + (k.b.x - k.a.x) * u, k.a.y + (k.b.y - k.a.y) * u], a = at(o.t - t), b = at(o.t + t); return <line key={o.id} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#f8f8f2" strokeWidth={k.thickness * 0.55} />; })}
    {level.holds.filter((k) => k.type !== 'wall').map((k) => k.type === 'beam' ? <line key={k.id} x1={k.a.x} y1={k.a.y} x2={k.b.x} y2={k.b.y} stroke={useColor(k.use)} strokeWidth={Math.max(12, k.thick)} strokeDasharray="30 12" /> : <rect key={k.id} x={k.a.x - Math.max(k.thick, 24) / 2} y={k.a.y - Math.max(k.thick, 24) / 2} width={Math.max(k.thick, 24)} height={Math.max(k.thick, 24)} fill={useColor(k.use)} stroke="#fff" strokeWidth={3} />)}
    {ids && floor.items.filter((i) => ids.includes(i.id)).sort((a, b) => Number(b.type.startsWith('viga')) - Number(a.type.startsWith('viga'))).map((i) => <polygon key={i.id} data-new points={corners(i).map((q) => `${q.x},${q.y}`).join(' ')} fill="var(--mark)" stroke="#fff" strokeWidth={4} />)}
    {rooms.map(({ room }) => <text key={room.id} x={room.x} y={room.y + size * 1.9} fontSize={size * 0.95} textAnchor="middle">{room.name}</text>)}
    {[...issues].sort((a, b) => Number(a.n === picked) - Number(b.n === picked)).map((i) => <g key={i.key} role="button" tabIndex={0} aria-label={`Problema ${i.n}: ${i.title}`} className={`pin ${i.level}`} transform={`translate(${i.at.x} ${i.at.y}) scale(${i.n === picked ? 1.4 : 1})`} onClick={() => onPick(i.n)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(i.n); } }}>
      <circle r={size * 1.6} fill="transparent" stroke="none" /><circle r={size * 0.92} /><text fontSize={size * 1.1} textAnchor="middle" dy="0.36em">{i.n}</text></g>)}
  </svg>;
}

/** Mapa ou 3D de uma simulação. Com `ids`, o que é novo ou mudou aparece em laranja. */
function Look({ p, result, picked, onPick, floorId, setFloorId, ids }: { p: Project; result: StructResult; picked: number | null; onPick: (n: number) => void; floorId: string; setFloorId: (id: string) => void; ids?: string[] }) {
  const [view, setView] = useState<'mapa' | '3d'>('mapa'), at = Math.max(0, p.floors.findIndex((f) => f.id === floorId)), level = result.levels[at], list = result.issues;
  return <>
    <Segment label="Ver em" value={view} options={{ mapa: 'Mapa', '3d': '3D' }} onChange={setView} />
    {view === 'mapa' ? <>
      {p.floors.length > 1 && <div className="floors">{p.floors.map((f, n) => <button key={f.id} className="btn" aria-pressed={n === at} onClick={() => setFloorId(f.id)}>{f.name}</button>)}</div>}
      {level && <Map floor={p.floors[at]} level={level} issues={list.filter((i) => i.floorId === p.floors[at].id)} picked={picked} onPick={onPick} ids={ids} />}
      <p className="quiet">{level?.top ? 'As cores mostram a cobertura sobre este andar.' : `As cores mostram a laje entre ${p.floors[at].name} e ${p.floors[at + 1]?.name}.`}</p>
    </> : <Guard3D><Suspense fallback={<div className="empty"><p>Abrindo o 3D</p></div>}><Stress3D project={p} result={result} picked={picked} onPick={onPick} ids={ids} /></Suspense></Guard3D>}
    <div className="simkey"><span>Laje desce<i style={{ background: `linear-gradient(90deg, ${[0, 0.6, 1.5, 3].map((v) => `${sinkColor(v)} ${(v / SINK_MAX) * 100}%`).join(', ')})` }} /><small><span>0</span><span>1,5 cm</span><span>3 cm ou mais</span></small></span>
      <span>Parede e pilar<i style={{ background: `linear-gradient(90deg, ${[0, 0.6, 0.9, 1.3].map((v) => `${useColor(v)} ${(v / 1.3) * 100}%`).join(', ')})` }} /><small><span>folgado</span><span>acima do usual</span></small></span></div>
    {ids && <p className="quiet simnew"><i />Em laranja, o que é novo ou mudou</p>}
  </>;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const changeText = (c: Change) => c.kind === 'ajuste' ? c.text : `${c.kind === 'pilar' ? plural(c.n, 'pilar', 'pilares') : plural(c.n, 'viga', 'vigas')} ${c.text}`;
const points = (l: StructIssue[]) => l.length ? plural(l.length, 'ponto', 'pontos') : 'nenhum ponto';

/** Proposta de correção: o que entra na planta, o que melhora e o que continua. */
function Proposal({ fix, floorId, setFloorId }: { fix: Reinforced; floorId: string; setFloorId: (id: string) => void }) {
  const [picked, setPicked] = useState<number | null>(null), { project: p, before, after, changes, ids } = fix, left = after.issues;
  if (!changes.length) return <p className="note">Não achei viga ou pilar que caiba e resolva estes pontos. Abra cada um na lista para ver o que costuma ajudar e converse com um engenheiro.</p>;
  return <>
    <p role="status" className="simsay"><b>Antes, {points(before.issues)}. Depois, {points(left)}.</b><span className="quiet">Simulei a casa de novo já com estas mudanças. A planta só muda se você aplicar.</span></p>
    <Look p={p} result={after} ids={ids} picked={picked} onPick={(n) => { setPicked(n === picked ? null : n); setFloorId(left.find((i) => i.n === n)!.floorId); }} floorId={floorId} setFloorId={setFloorId} />
    <div className="simplan"><h3>O que entra na planta</h3>{p.floors.map((f) => { const l = changes.filter((c) => c.floorId === f.id); return l.length > 0 && <div key={f.id}>{p.floors.length > 1 && <b>{f.name}</b>}<ul>{l.map((c, i) => <li key={i}>{changeText(c)}</li>)}</ul></div>; })}</div>
    {left.length > 0 && <div className="simplan"><h3>O que continua para rever</h3><ul>{left.map((i) => <li key={i.key}><b>{i.n}. {i.title}</b> {i.fix}</li>)}</ul></div>}
    <p className="note">Isto é um pré-dimensionamento para o engenheiro conferir. O app não garante que a casa é segura. Não calculei fundação, ferragem nem vento, e cada pilar precisa de uma fundação embaixo.</p>
  </>;
}

export function Structure({ start, onClose }: { /** Abre direto nas peças: "partes" ou "peca:<id>". */ start?: string; onClose: () => void }) {
  const p = useEditor((s) => s.project!), opts: StructOpts = { ...STRUCT, ...p.struct }, key = `${opts.slab}|${opts.bearing}|${opts.cover}|${opts.made}|${opts.fbk}`;
  const set = (v: Partial<StructOpts>) => editQuiet((d) => { d.struct = { ...d.struct, ...v }; });
  const [result, setResult] = useState<StructResult | null>(null), [job, setJob] = useState({ name: 'Preparando', at: 0 }), [busy, setBusy] = useState(true), [failed, setFailed] = useState(false);
  const [floorId, setFloorId] = useState(useEditor.getState().floorId), [picked, setPicked] = useState<number | null>(null);
  const [fix, setFix] = useState<Reinforced | 'indo' | null>(null), [fixError, setFixError] = useState(false), [applied, setApplied] = useState<Project['floors'] | null>(null), run = useRef(0);
  const [parts, setParts] = useState(!!start), [sized, setSized] = useState<Sized | null>(null), [done, setDone] = useState(''), [ask, setAsk] = useState(0);
  const drawn = p.floors.some((f) => f.walls.length);

  useEffect(() => {
    if (!drawn || parts) return;
    let live = true;
    setBusy(true); setFailed(false);
    // Espera a pessoa soltar o controle e deixa a tela respirar entre um andar e outro.
    const timer = setTimeout(() => {
      const step = async (name: string, at: number) => { if (!live) throw new Error('parou'); setJob({ name, at }); await new Promise((r) => setTimeout(r, 20)); };
      simulate(p, opts, step).then((r) => { if (!live) return; setResult(r); setBusy(false); setPicked(null); }, () => { if (live) { setFailed(true); setBusy(false); } });
    }, result ? 350 : 30);
    return () => { live = false; clearTimeout(timer); };
  }, [key, p.floors, parts]);

  // Mudou a planta ou os ajustes: a proposta deixa de valer. Fechar a janela também interrompe a conta.
  useEffect(() => () => { run.current++; setFix(null); }, [key, p.floors]);
  const top = () => document.querySelector('.dialog:has(.sim)')?.scrollTo(0, 0);
  const correct = () => {
    const mine = ++run.current;
    let shown = 0;
    const step = async (name: string, at: number) => { if (mine !== run.current) throw new Error('parou'); if (performance.now() - shown < 60) return; setJob({ name, at }); await new Promise((r) => setTimeout(r, 16)); shown = performance.now(); };
    setJob({ name: 'Procurando onde pôr vigas e pilares', at: 0 }); setFix('indo'); setFixError(false); setApplied(null); top();
    reinforce(p, opts, step).then((r) => { if (mine === run.current) { setFix(r); top(); } }, () => { if (mine === run.current) { setFix(null); setFixError(true); } });
  };
  const cancel = () => { run.current++; setFix(null); top(); };
  const apply = () => {
    const { project } = fix as Reinforced;
    editProject((d) => { for (const f of d.floors) f.items = project.floors.find((k) => k.id === f.id)!.items; });
    setApplied(useEditor.getState().project!.floors); setDone('Vigas e pilares aplicados na planta.'); top();
  };
  const grow = sized?.parts.filter((k) => k.need).length ?? 0;
  const thicken = () => { editProject((d) => applySizes(d, sized!)); setApplied(useEditor.getState().project!.floors); setDone('Medidas novas aplicadas na planta.'); top(); };
  const turn = (on: boolean) => { setParts(on); setSized(null); setApplied(null); top(); };
  const doneNote = applied === p.floors && <div className="simdone" role="status"><p>{done}</p><button className="btn" onClick={() => { undo(); setApplied(null); }}><Undo2 size={17} />Desfazer</button></div>;

  const list = result?.issues ?? [], can = !busy && !failed && list.some(canFix);
  const pick = (n: number) => {
    const i = list.find((k) => k.n === n)!;
    setPicked(n === picked ? null : n);
    setFloorId(i.floorId);
    setTimeout(() => document.getElementById(`sim-${n}`)?.scrollIntoView({ block: 'nearest' }), 40);
  };
  const see = (i: StructIssue) => { useEditor.setState({ floorId: i.selFloor ?? i.floorId }); goTo(i.sel, i.at); };

  return <Dialog title={parts ? 'Paredes, vigas, pilares e laje' : fix ? 'Corrigir com vigas e pilares' : 'Simulação estrutural'} big onClose={onClose}><div className="sim">
    {!drawn ? <p>A planta ainda está vazia. Desenhe os cômodos e volte aqui.</p> : parts ? <>{doneNote}<Parts start={start?.startsWith('peca:') ? start.slice(5) : undefined} floorId={floorId} setFloorId={setFloorId} onSized={setSized} /></> : fix === 'indo' ? <div className="simwait" role="status"><p>{job.name}</p><progress max={1} value={job.at} /></div> : fix ? <Proposal fix={fix} floorId={floorId} setFloorId={setFloorId} /> : <>
      {doneNote}
      {fixError && <p className="note">Não consegui terminar a correção desta planta. Nada mudou.</p>}
      {failed ? <p className="note">Não consegui terminar a simulação desta planta.</p> : !result ? <div className="simwait" role="status"><p>{job.name}</p><progress max={1} value={job.at} /></div> : <>
        <p role="status" className="simsay"><b>{busy ? 'Refazendo a conta' : list.length ? `${list.length} ${list.length === 1 ? 'ponto encontrado' : 'pontos encontrados'}` : 'Nada passou do limite nos pontos simulados'}</b><span className="quiet">{busy ? job.name : `${list.length ? `${count(list)}. ` : 'Isso não quer dizer que a casa está aprovada. '}A casa pesa cerca de ${Math.round(result.tons)} toneladas, sem a fundação.`}</span></p>
        <button className="btn" onClick={() => turn(true)}><MoveHorizontal size={17} />Definir a estrutura e as espessuras</button>
        <Look p={p} result={result} picked={picked} onPick={pick} floorId={floorId} setFloorId={setFloorId} />
        <SlabCard p={p} opts={opts} floorId={floorId} ask={ask} />
        <p className="note">É uma estimativa para conversar com um engenheiro. Não substitui o cálculo estrutural e não garante que a casa é segura.</p>
        {list.length > 0 && <ul className="issues">{list.map((i) => { const I = ICON[i.level], on = i.n === picked; return <li key={i.key} id={`sim-${i.n}`} className={on ? 'on' : ''}>
          <button className={i.level} aria-expanded={on} onClick={() => pick(i.n)}><I size={19} /><span><b>{i.n}. {i.title}</b>{p.floors.length > 1 && <small>{p.floors.find((f) => f.id === i.floorId)?.name}</small>}<span>{i.text}</span></span></button>
          {on && <div className="fix"><p>{i.fix}</p>{slabIssue(i) && <button className="btn" onClick={() => setAsk((k) => k + 1)}><ArrowUpDown size={17} />Calcular quanto engrossar a laje</button>}<button className="btn" onClick={() => see(i)}><MapPin size={17} />Mostrar na planta</button></div>}</li>; })}</ul>}
      </>}
      <Fold title="O que a simulação considera" open={!!result && !list.length}>
        <HouseMaterial p={p} opts={opts} />
        <Segment label="Paredes que sustentam" value={opts.bearing} options={{ todas: 'Todas', marcadas: 'Só as marcadas como estruturais' }} onChange={(bearing) => set({ bearing })} />
        <Segment label="Em cima do último andar" value={opts.cover} options={{ laje: 'Laje', leve: 'Só telhado e forro' }} onChange={(cover) => set({ cover })} />
        <p className="quiet wide">Conta o peso das lajes, paredes, telhado, piscinas, caixas d'água e das pessoas e móveis. Supõe laje maciça de concreto comum e, sem material escolhido, bloco comum. Vidro, cobogó, meia parede e parede com menos de 9 cm não sustentam, a não ser que você marque a parede como estrutural. Ficam de fora: solo, fundação, vento, ferragem e escadas.</p>
      </Fold>
    </>}
    <div className="row stick">{parts && drawn ? <><button className="btn" onClick={onClose}>Fechar</button><button className={grow ? 'btn' : 'btn main'} onClick={() => turn(false)}>Simular</button>{grow > 0 && <button className="btn main" onClick={thicken}>{grow === 1 ? 'Engrossar a peça' : `Engrossar ${grow} peças`}</button>}</> : fix ? <><button className="btn" onClick={cancel}>{fix === 'indo' ? 'Cancelar' : 'Voltar'}</button>{fix !== 'indo' && fix.changes.length > 0 && <button className="btn main" onClick={apply}>Aplicar na planta</button>}</>
      : <><button className={can ? 'btn' : 'btn main'} onClick={onClose}>Fechar</button>{can && <button className="btn main" onClick={correct}><Hammer size={17} />Corrigir com vigas e pilares</button>}</>}</div>
  </div></Dialog>;
}
