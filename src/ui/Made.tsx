/** Escolha do material das paredes: da casa toda ou só das escolhidas. */
import { Columns3 } from 'lucide-react';
import type { Floor, Project, StructOpts, Wall, WallMade } from '../model/types';
import { setColumns } from '../model/columns';
import { columnsToHold } from '../model/sizing';
import { MADE_KEYS, MADES, madeName, madeOf, withMade } from '../model/walls';
import { editProject, editQuiet, editWalls, useEditor } from '../store';
import { Segment } from './fields';

type Value = { made?: WallMade; fbk?: number };
const n1 = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

function Pick({ label, value, empty, onChange }: { label: string; value: Value; empty: string; onChange: (v: Value) => void }) {
  const m = value.made && MADES[value.made], grade = m?.grades?.find(([k]) => k === value.fbk)?.[0] ?? m?.grades?.[0][0];
  const group = (holds: boolean) => MADE_KEYS.filter((k) => MADES[k].holds === holds).map((k) => <option key={k} value={k}>{MADES[k].name}</option>);
  return <>
    <label className="field wide"><span>{label}</span><select value={value.made ?? ''} onChange={(e) => onChange({ made: (e.target.value || undefined) as WallMade | undefined, fbk: undefined })}>
      <option value="">{empty}</option><optgroup label="Sustentam a casa">{group(true)}</optgroup><optgroup label="Só fecham o vão">{group(false)}</optgroup></select></label>
    {m?.grades && <Segment label="Resistência do bloco (fbk)" value={String(grade)} options={Object.fromEntries(m.grades.map(([k]) => k).sort((a, b) => a - b).map((k) => [String(k), `${k} MPa`]))} onChange={(k) => onChange({ made: value.made, fbk: Number(k) })} />}
    {m && <p className="quiet wide">{m.text}{m.sizes && m.skin ? ` Larguras de ${m.sizes.map(n1).join(', ').replace(/, ([^,]*)$/, ' e $1')} cm, mais o reboco.` : ''}{m.holds && !m.sure ? ' O valor de resistência é aproximado e cauteloso, porque varia muito de obra para obra.' : ''}</p>}
  </>;
}

const setHouse = (v: Value) => editQuiet((d) => { d.struct = { ...d.struct, ...v }; });
const plain = (w: Wall) => !w.hidden && !w.glass && !w.cobogo && w.state !== 'demolir';

/** Nos ajustes da parede. */
export function WallMaterial({ wall }: { wall: Wall }) {
  const s = useEditor((k) => k.project!.struct);
  return <Pick label="Material da parede" value={wall} empty={`Igual à casa: ${madeName({ ...wall, made: s?.made, fbk: s?.fbk })}`} onChange={editWalls} />;
}

/** Na tela das peças: vale para todas as paredes sem material próprio. */
export function HouseMaterial({ p, opts }: { p: Project; opts: StructOpts }) {
  const own = p.floors.reduce((n, f) => n + f.walls.filter((w) => plain(w) && w.made).length, 0);
  const todo = soft(p, opts);
  return <>
    <Pick label="Material das paredes da casa" value={opts} empty="Não escolhido (conta como bloco comum)" onChange={setHouse} />
    {own > 0 && <div className="field wide"><span className="quiet">{own === 1 ? '1 parede tem' : `${own} paredes têm`} material próprio, escolhido nos ajustes dela{own === 1 ? '' : 's'}.</span><button className="btn" onClick={() => editProject((d) => { for (const f of d.floors) for (const w of f.walls) { w.made = undefined; w.fbk = undefined; } })}>Usar o da casa em todas</button></div>}
    {todo.length > 0 && <div className="field wide"><span className="quiet">{todo.length === 1 ? 'Uma parede é' : `${todo.length} paredes são`} de vedação e não {todo.length === 1 ? 'sustenta' : 'sustentam'} a laje sem colunas.</span><button className="btn" onClick={() => editProject((d) => { for (const k of todo) setColumns(d, k.floorId, k.id, k.count); })}><Columns3 size={17} />Pôr colunas nessas paredes</button></div>}
  </>;
}
/** Paredes de alvenaria de vedação que virariam apoio com colunas. */
function soft(raw: Project, opts: StructOpts) {
  const p = withMade(raw, opts), want = (w: Wall, f: Floor) => { const m = madeOf(w); return plain(w) && w.bearing !== false && (w.bearing || opts.bearing === 'todas') && !!m && !m.holds && !!m.masonry && w.thickness >= 9 && (w.height ?? f.height) >= f.height - 10; };
  // `count` só vem quando a parede ainda não tem colunas bastantes.
  return p.floors.flatMap((f) => f.walls.filter((w) => want(w, f)).flatMap((w) => { const count = columnsToHold(p, f.id, w, opts); return count ? [{ floorId: f.id, id: w.id, count }] : []; }));
}
