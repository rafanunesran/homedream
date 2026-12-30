import { useMemo, useRef, useState } from 'react';
import { BRIEF, generateHouse, type Brief } from '../model/generate';
import { Cloud, CloudOff, Copy, FileUp, Folder, Pencil, Plus, RefreshCw, Search, Smartphone, Trash2, UserRound } from 'lucide-react';
import type { Project } from '../model/types';
import { uid } from '../model/types';
import { roomFaces, wallShape } from '../model/geometry';
import { FLOORS } from '../model/catalog';
import { blankProject, sampleHouse } from '../model/templates';
import { floorBounds } from '../editor/Plan2D';
import { ItemSymbol } from '../editor/ItemSymbol';
import { deleteProject, saveProject, useAccount } from '../storage/sync';
import type { Stored } from '../storage/local';
import { openProject } from '../store';
import { AccountDialog } from './Account';
import { InstallCard, InstallDialog } from './Install';
import { useInstall } from './installer';
import { PrivacyDialog } from './Privacy';
import { Check, Dialog, NumField, Segment } from './fields';
import { parseProjects } from './files';
import { sqm } from './format';

export function Thumb({ project, full }: { project: Project; full?: boolean }) {
  const f = project.floors[0];
  const faces = useMemo(() => roomFaces(f), [f]);
  const b = floorBounds(f), m = 40;
  return (
    <svg className="thumb" viewBox={`${b.x0 - m} ${b.y0 - m} ${b.x1 - b.x0 + 2 * m} ${b.y1 - b.y0 + 2 * m}`} aria-hidden="true">
      {faces.map(({ room, face }) => <polygon key={room.id} points={face.poly.map((p) => `${p.x},${p.y}`).join(' ')} fill={FLOORS[room.floor].color} opacity={0.6} />)}
      {full && f.items.map((i) => <ItemSymbol key={i.id} item={i} />)}
      {f.walls.map((w) => <polygon key={w.id} points={wallShape(w, f.walls).poly.map((p) => `${p.x},${p.y}`).join(' ')} fill="#1d3a30" stroke="#1d3a30" strokeWidth={6} />)}
    </svg>
  );
}

const area = (p: Project) => p.floors.reduce((s, f) => s + roomFaces(f).reduce((a, r) => a + r.face.area, 0), 0);

function NewProject({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('Minha casa');
  const [kind, setKind] = useState<'branco' | 'exemplo' | 'gerar'>('branco');
  const [brief, setBrief] = useState<Brief>(BRIEF);
  const made = useMemo(() => generateHouse('Minha casa', brief), [brief]);
  const set = (v: Partial<Brief>) => setBrief({ ...brief, ...v });
  const sample = useMemo(() => sampleHouse('x'), []);
  const create = () => {
    const n = name.trim() || 'Minha casa', p = kind === 'gerar' ? { ...made, name: n } : (kind === 'branco' ? blankProject : sampleHouse)(n);
    saveProject(p);
    openProject(p);
  };
  return (
    <Dialog title="Novo projeto" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); create(); }}>
        <label>Nome do projeto<input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} /></label>
        <div className="starts" role="radiogroup" aria-label="Começar com">
          <button type="button" role="radio" aria-checked={kind === 'branco'} onClick={() => setKind('branco')}><span className="thumb blank" /><b>Planta em branco</b><small>Desenhar do zero</small></button>
          <button type="button" role="radio" aria-checked={kind === 'exemplo'} onClick={() => setKind('exemplo')}><Thumb project={sample} full /><b>Casa de 2 quartos</b><small>Exemplo já mobiliado</small></button>
          <button type="button" role="radio" aria-checked={kind === 'gerar'} onClick={() => setKind('gerar')}><Thumb project={made} full /><b>Gerar planta</b><small>Diga o que a casa precisa</small></button>
        </div>
        {kind === 'gerar' && <div className="fields brief">
          <Segment label="Quartos" value={String(brief.quartos)} options={{ 1: '1', 2: '2', 3: '3', 4: '4', 5: '5' }} onChange={(v) => set({ quartos: Number(v), suites: Math.min(brief.suites, Number(v)) })} />
          <Segment label="Suítes" value={String(brief.suites)} options={Object.fromEntries(Array.from({ length: Math.min(3, brief.quartos) + 1 }, (_, i) => [i, String(i)])) as Record<string, string>} onChange={(v) => set({ suites: Number(v) })} />
          <Segment label="Banheiros comuns" value={String(brief.banheiros)} options={{ 1: '1', 2: '2', 3: '3' }} onChange={(v) => set({ banheiros: Number(v) })} />
          <Segment label="Andares" value={String(brief.andares)} options={{ 1: 'Térrea', 2: 'Sobrado' }} onChange={(v) => set({ andares: Number(v) as 1 | 2 })} />
          <NumField label="Área aproximada" unit="m²" min={35} max={400} value={brief.area} onChange={(area) => set({ area })} />
          <button type="button" className="btn end" onClick={() => set({ seed: brief.seed + 1 })}><RefreshCw size={17} />Outra opção</button>
          <Check label="Garagem" value={brief.garagem} onChange={(garagem) => set({ garagem })} />
          <Check label="Varanda" value={brief.varanda} onChange={(varanda) => set({ varanda })} />
          <Check label="Escritório" value={brief.escritorio} onChange={(escritorio) => set({ escritorio })} />
          <Check label="Já mobiliada" value={brief.mobiliar} onChange={(mobiliar) => set({ mobiliar })} />
          <div className="made wide">{made.floors.map((f) => <Thumb key={f.id} project={{ ...made, floors: [f] }} full />)}</div>
          <p className="quiet wide">{sqm(area(made))} de área interna. É um ponto de partida para você ajustar, não um projeto de arquiteto.</p>
        </div>}
        <div className="row"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn main">Criar projeto</button></div>
      </form>
    </Dialog>
  );
}

function Card({ s }: { s: Stored }) {
  const [ask, setAsk] = useState<'excluir' | 'renomear' | null>(null);
  const [name, setName] = useState(s.project.name);
  const [folder, setFolder] = useState(s.project.folder ?? '');
  const [note, setNote] = useState('');
  const logged = useAccount((a) => !!a.account);
  const m2 = useMemo(() => area(s.project), [s.project]);
  const Icon = s.synced ? (s.dirty ? CloudOff : Cloud) : Smartphone;
  return (
    <li className="card">
      <button className="open" onClick={() => openProject(s.project)}>
        <Thumb project={s.project} full />
        <b>{s.project.name}</b>
        <small>{m2 > 0 ? sqm(m2) : 'Sem cômodos ainda'}<span><Icon size={14} />{s.synced ? (s.dirty ? 'envio pendente' : 'na nuvem') : 'no aparelho'}</span></small>
      </button>
      <div className="acts">
        <button aria-label={`Renomear ${s.project.name}`} onClick={() => { setName(s.project.name); setFolder(s.project.folder ?? ''); setAsk('renomear'); }}><Pencil size={17} /></button>
        <button aria-label={`Duplicar ${s.project.name}`} onClick={() => saveProject({ ...s.project, id: uid() + uid(), name: `${s.project.name} (cópia)`, createdAt: Date.now(), updatedAt: Date.now() })}><Copy size={17} /></button>
        <button aria-label={`Excluir ${s.project.name}`} onClick={() => { setNote(''); setAsk('excluir'); }}><Trash2 size={17} /></button>
      </div>
      {ask === 'excluir' && <Dialog title={`Excluir “${s.project.name}”?`} onClose={() => setAsk(null)}>
        <p>O projeto sai deste aparelho{s.synced && logged ? ' e da nuvem' : ''}. Não dá para desfazer.</p>
        {note && <p className="note" role="alert">{note}</p>}
        <div className="row"><button className="btn" onClick={() => setAsk(null)}>Cancelar</button>
          <button className="btn danger" onClick={() => deleteProject(s.project.id).catch(() => setNote('Não foi possível excluir da nuvem agora. Nada foi apagado.'))}>Excluir projeto</button></div>
      </Dialog>}
      {ask === 'renomear' && <Dialog title="Nome e pasta" onClose={() => setAsk(null)}>
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) saveProject({ ...s.project, name: name.trim(), folder: folder.trim() || undefined, updatedAt: Date.now() }); setAsk(null); }}>
          <label>Nome<input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
          <label>Pasta (opcional)<input value={folder} maxLength={40} list="pastas" placeholder="Ex.: Reforma" onChange={(e) => setFolder(e.target.value)} /></label>
          <div className="row"><button type="button" className="btn" onClick={() => setAsk(null)}>Cancelar</button><button className="btn main">Salvar</button></div>
        </form>
      </Dialog>}
    </li>
  );
}

export function Projects() {
  const { projects, account, problem } = useAccount();
  const [open, setOpen] = useState<'novo' | 'conta' | 'privacidade' | 'instalar' | null>(null);
  const app = useInstall((s) => s.app);
  const [note, setNote] = useState('');
  const [q, setQ] = useState('');
  const [folder, setFolder] = useState('');
  const folders = [...new Set(projects.map((s) => s.project.folder).filter((f): f is string => !!f))].sort();
  const inside = folders.includes(folder) ? folder : '';
  const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const shown = projects.filter((s) => (!inside || s.project.folder === inside) && plain(s.project.name).includes(plain(q.trim())));
  const file = useRef<HTMLInputElement>(null);
  return (
    <main className="home">
      <header>
        <h1>Meus projetos</h1>
        <button className="btn" onClick={() => setOpen('conta')}><UserRound size={18} /><span>{account ? account.name.split(/[ @]/)[0] : 'Entrar'}</span></button>
      </header>
      {(problem || note) && <p className="note" role="status">{note || problem}</p>}
      <InstallCard onOpen={() => setOpen('instalar')} />
      <datalist id="pastas">{folders.map((f) => <option key={f} value={f} />)}</datalist>
      {projects.length > 3 && <div className="search"><Search size={17} /><input type="search" placeholder="Buscar projeto" aria-label="Buscar projeto" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      {folders.length > 0 && <div className="tags"><button className="btn" aria-pressed={!inside} onClick={() => setFolder('')}>Todos</button>{folders.map((f) => <button key={f} className="btn" aria-pressed={f === inside} onClick={() => setFolder(f)}><Folder size={16} />{f}</button>)}</div>}
      {projects.length > 0 && !shown.length && <p className="quiet">Nenhum projeto com esse nome.</p>}
      {projects.length ? <ul className="cards">{shown.map((s) => <Card key={s.project.id} s={s} />)}</ul>
        : <div className="empty"><p><b>Nenhum projeto ainda.</b><br />Comece com uma planta em branco ou com a casa de exemplo.</p></div>}
      <div className="ends"><button className="link start" onClick={() => setOpen('privacidade')}>Privacidade e dados</button>{!app && <button className="link start" onClick={() => setOpen('instalar')}>Instalar o app</button>}</div>
      <footer>
        <button className="btn" onClick={() => file.current!.click()}><FileUp size={18} />Abrir cópia</button>
        <button className="btn main" onClick={() => setOpen('novo')}><Plus size={18} />Novo projeto</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try { parseProjects(await f.text()).forEach(saveProject); setNote(''); } catch { setNote('Este arquivo não é uma cópia de projeto deste app.'); }
        }} />
      </footer>
      {open === 'novo' && <NewProject onClose={() => setOpen(null)} />}
      {open === 'instalar' && <InstallDialog onClose={() => setOpen(null)} />}
      {open === 'privacidade' && <PrivacyDialog onClose={() => setOpen(null)} />}
      {open === 'conta' && <AccountDialog onClose={() => setOpen(null)} />}
    </main>
  );
}
