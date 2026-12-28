import { useMemo, useRef, useState } from 'react';
import { Cloud, CloudOff, Copy, FileUp, Pencil, Plus, Smartphone, Trash2, UserRound } from 'lucide-react';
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
import { Dialog } from './fields';
import { parseProject } from './files';
import { sqm } from './format';

export function Thumb({ project, full }: { project: Project; full?: boolean }) {
  const f = project.floors[0];
  const faces = useMemo(() => roomFaces(f), [f]);
  const b = floorBounds(f), m = 40;
  return (
    <svg className="thumb" viewBox={`${b.x0 - m} ${b.y0 - m} ${b.x1 - b.x0 + 2 * m} ${b.y1 - b.y0 + 2 * m}`} aria-hidden="true">
      {faces.map(({ room, face }) => <polygon key={room.id} points={face.poly.map((p) => `${p.x},${p.y}`).join(' ')} fill={FLOORS[room.floor].color} opacity={0.6} />)}
      {full && f.items.map((i) => <ItemSymbol key={i.id} item={i} />)}
      {f.walls.map((w) => <polygon key={w.id} points={wallShape(w, f.walls).poly.map((p) => `${p.x},${p.y}`).join(' ')} fill="#1b2733" stroke="#1b2733" strokeWidth={6} />)}
    </svg>
  );
}

const area = (p: Project) => p.floors.reduce((s, f) => s + roomFaces(f).reduce((a, r) => a + r.face.area, 0), 0);

function NewProject({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('Minha casa');
  const [kind, setKind] = useState<'branco' | 'exemplo'>('branco');
  const sample = useMemo(() => sampleHouse('x'), []);
  const create = () => {
    const p = (kind === 'branco' ? blankProject : sampleHouse)(name.trim() || 'Minha casa');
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
        </div>
        <div className="row"><button type="button" className="btn" onClick={onClose}>Cancelar</button><button className="btn main">Criar projeto</button></div>
      </form>
    </Dialog>
  );
}

function Card({ s }: { s: Stored }) {
  const [ask, setAsk] = useState<'excluir' | 'renomear' | null>(null);
  const [name, setName] = useState(s.project.name);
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
        <button aria-label={`Renomear ${s.project.name}`} onClick={() => { setName(s.project.name); setAsk('renomear'); }}><Pencil size={17} /></button>
        <button aria-label={`Duplicar ${s.project.name}`} onClick={() => saveProject({ ...s.project, id: uid() + uid(), name: `${s.project.name} (cópia)`, createdAt: Date.now(), updatedAt: Date.now() })}><Copy size={17} /></button>
        <button aria-label={`Excluir ${s.project.name}`} onClick={() => { setNote(''); setAsk('excluir'); }}><Trash2 size={17} /></button>
      </div>
      {ask === 'excluir' && <Dialog title={`Excluir “${s.project.name}”?`} onClose={() => setAsk(null)}>
        <p>O projeto sai deste aparelho{s.synced && logged ? ' e da nuvem' : ''}. Não dá para desfazer.</p>
        {note && <p className="note" role="alert">{note}</p>}
        <div className="row"><button className="btn" onClick={() => setAsk(null)}>Cancelar</button>
          <button className="btn danger" onClick={() => deleteProject(s.project.id).catch(() => setNote('Não foi possível excluir da nuvem agora. Nada foi apagado.'))}>Excluir projeto</button></div>
      </Dialog>}
      {ask === 'renomear' && <Dialog title="Renomear projeto" onClose={() => setAsk(null)}>
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) saveProject({ ...s.project, name: name.trim(), updatedAt: Date.now() }); setAsk(null); }}>
          <label>Nome<input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
          <div className="row"><button type="button" className="btn" onClick={() => setAsk(null)}>Cancelar</button><button className="btn main">Renomear</button></div>
        </form>
      </Dialog>}
    </li>
  );
}

export function Projects() {
  const { projects, account, problem } = useAccount();
  const [open, setOpen] = useState<'novo' | 'conta' | null>(null);
  const [note, setNote] = useState('');
  const file = useRef<HTMLInputElement>(null);
  return (
    <main className="home">
      <header>
        <h1>Meus projetos</h1>
        <button className="btn" onClick={() => setOpen('conta')}><UserRound size={18} />{account ? account.name.split(/[ @]/)[0] : 'Entrar'}</button>
      </header>
      {(problem || note) && <p className="note" role="status">{note || problem}</p>}
      {projects.length ? <ul className="cards">{projects.map((s) => <Card key={s.project.id} s={s} />)}</ul>
        : <div className="empty"><p><b>Nenhum projeto ainda.</b><br />Comece com uma planta em branco ou com a casa de exemplo.</p></div>}
      <footer>
        <button className="btn" onClick={() => file.current!.click()}><FileUp size={18} />Abrir cópia</button>
        <button className="btn main" onClick={() => setOpen('novo')}><Plus size={18} />Novo projeto</button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try { saveProject(parseProject(await f.text())); setNote(''); } catch { setNote('Este arquivo não é uma cópia de projeto deste app.'); }
        }} />
      </footer>
      {open === 'novo' && <NewProject onClose={() => setOpen(null)} />}
      {open === 'conta' && <AccountDialog onClose={() => setOpen(null)} />}
    </main>
  );
}
