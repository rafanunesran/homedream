/** Espessura da laje de cada andar, e a conta de quanto ela precisa engrossar. */
import { useEffect, useRef, useState } from 'react';
import { ArrowUpDown, TriangleAlert, Undo2 } from 'lucide-react';
import type { Project, StructOpts } from '../model/types';
import { applySlabs, SLAB_MAX, SLAB_MIN, slabNeeds, type Slabbed } from '../model/slab';
import { hasSlab, slabOf } from '../model/structure';
import { editProject, undo, useEditor } from '../store';
import { Slider } from './fields';

/** `ask` muda quando a pessoa pede a conta por um aviso da lista. */
export function SlabCard({ p, opts, floorId, ask = 0 }: { p: Project; opts: StructOpts; floorId: string; ask?: number }) {
  const n = Math.max(0, p.floors.findIndex((k) => k.id === floorId)), f = p.floors[n], above = p.floors[n + 1], t = slabOf(f, opts), solid = hasSlab(p, n, opts);
  const [job, setJob] = useState<number | null>(null), [out, setOut] = useState<{ made: Slabbed; floors: Project['floors'] } | null>(null), [failed, setFailed] = useState(false), [applied, setApplied] = useState<Project['floors'] | null>(null);
  const run = useRef(0), box = useRef<HTMLDivElement>(null);
  const go = () => {
    const mine = ++run.current;
    setJob(0); setOut(null); setFailed(false); setApplied(null);
    slabNeeds(p, opts, async (at) => { if (mine !== run.current) throw new Error('parou'); setJob(at); await new Promise((r) => setTimeout(r, 10)); })
      .then((made) => { if (mine === run.current) { setOut({ made, floors: p.floors }); setJob(null); } }, () => { if (mine === run.current) { setJob(null); setFailed(true); } });
  };
  // Mudou a planta ou os ajustes: a conta deixa de valer.
  useEffect(() => { setOut(null); setJob(null); setFailed(false); return () => { run.current++; }; }, [p.floors, p.struct]);
  useEffect(() => { if (ask) { box.current?.scrollIntoView({ block: 'center' }); go(); } }, [ask]);
  const set = (v: number, all = false) => editProject((d) => { for (const k of d.floors) if (all || k.id === f.id) k.slab = v; });
  const made = out?.floors === p.floors ? out.made : null, grow = made?.needs.filter((k) => !k.fail) ?? [], stuck = made?.needs.filter((k) => k.fail) ?? [], name = (id: string) => p.floors.find((k) => k.id === id)?.name;
  const extra = made ? Math.round(made.after.tons - made.before.tons) : 0, apply = () => { editProject((d) => applySlabs(d, grow)); setApplied(useEditor.getState().project!.floors); };
  return <div className="partcard slabcard" ref={box}><b>{above ? `Laje entre ${f.name} e ${above.name}` : `Laje de cobertura de ${f.name}`}</b>
    {solid ? <>
      <Slider label="Espessura da laje" min={SLAB_MIN} max={SLAB_MAX} step={1} value={t} text={`${t} cm`} onChange={(v) => set(v)} />
      <p className="quiet">Só o concreto pesa uns {t * 25} kg por m². Esse peso desce para as paredes, vigas e pilares, e a conta já inclui.</p>
      {p.floors.length > 1 && p.floors.some((k) => slabOf(k, opts) !== t) && <button className="btn" onClick={() => set(t, true)}>Usar {t} cm em todos os andares</button>}
    </> : <p className="quiet">Em cima deste andar vai só telhado e forro, sem laje. Para ter laje, mude em “O que a simulação considera”, na tela Simular.</p>}
    {applied === p.floors && <div className="simdone" role="status"><p>Laje engrossada. A conta já usa a medida nova.</p><button className="btn" onClick={() => { undo(); setApplied(null); }}><Undo2 size={17} />Desfazer</button></div>}
    {made ? <div className="slabout" role="status">
      {!made.needs.length && <p>Nenhuma laje precisa engrossar.</p>}
      {grow.map((k) => <p key={k.floorId}><b>{name(k.floorId)}</b>: de {k.from} para <strong className="grow">{k.to} cm</strong>.</p>)}
      {stuck.map((k) => <p key={k.floorId}><b>{name(k.floorId)}</b>: nem com {SLAB_MAX} cm resolve. Aqui o caminho é uma viga ou um pilar no meio do vão.</p>)}
      {grow.length > 0 && <>
        <p>A casa fica cerca de {extra} {extra === 1 ? 'tonelada' : 'toneladas'} mais pesada.{made.after.issues.some((i) => /^(carga|pilar|vigaFina):/.test(i.key) && !made.worse.includes(i)) ? ' Paredes, vigas ou pilares que já passavam do limite podem receber mais peso com a laje nova.' : made.worse.length ? '' : ' Nenhuma parede, viga ou pilar passou do limite usual por causa disso.'}</p>
        {made.worse.length > 0 && <div className="slabworse"><p><TriangleAlert size={17} />Com esse peso, estas peças também vão precisar de reforço:</p><ul>{made.worse.map((i) => <li key={i.key}>{i.title}{p.floors.length > 1 ? `, em ${name(i.floorId)}` : ''}</li>)}</ul></div>}
        <button className="btn main" onClick={apply}><ArrowUpDown size={17} />Engrossar {grow.length > 1 ? `as ${grow.length} lajes` : 'a laje'}</button>
      </>}
    </div> : <button className="btn" disabled={job !== null} onClick={go}><ArrowUpDown size={17} />{job !== null ? `Calculando, ${Math.round(job * 100)}%` : 'Calcular quanto engrossar'}</button>}
    {failed && <p className="note">Não consegui terminar a conta.</p>}
  </div>;
}
