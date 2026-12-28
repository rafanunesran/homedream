import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowLeft, Download, FileJson, Fullscreen, Menu, MousePointer2, Plus, Redo2, Sofa, Square, Trash2, Undo2, UserRound, X } from 'lucide-react';
import { Plan2D, floorBounds } from '../editor/Plan2D';
import { OPENINGS, WALL_COLORS } from '../model/catalog';
import { useAccount } from '../storage/sync';
import {
  closeProject, duplicateSelected, editFloor, editProject, redo, removeFloor, removeSelected, rotateSelected, select, setTool, showFloor, undo, useEditor, useFloor,
} from '../store';
import { AccountDialog, STATUS } from './Account';
import { Catalog } from './Catalog';
import { Dialog, NumField, Swatches } from './fields';
import { download, exportProject, fileName, planImage } from './files';
import { FloorSwitch, NewFloorDialog } from './Floors';
import { Inspector } from './Inspector';

const View3D = lazy(() => import('../editor/View3D'));
const HINT = {
  comodo: 'Arraste na planta para criar o cômodo',
  parede: 'Arraste para desenhar, ou toque em cada ponta',
};

function MenuPanel({ onAccount, onNewFloor }: { onAccount: () => void; onNewFloor: () => void }) {
  const project = useEditor((s) => s.project!);
  const view = useEditor((s) => s.view);
  const floor = useFloor();
  const { status, problem } = useAccount();
  const [ask, setAsk] = useState(false);
  const close = () => useEditor.setState({ panel: null });
  return (
    <section className="panel menu" aria-label="Menu do projeto">
      <div className="head"><b className="title">Projeto</b><button className="btn icon" aria-label="Fechar menu" onClick={close}><X size={18} /></button></div>
      <div className="fields">
        <label className="field wide"><span>Nome</span><input value={project.name} maxLength={60} onChange={(e) => editProject((p) => { p.name = e.target.value; })} /></label>
        <p className="quiet wide">{STATUS[status]}{problem ? `. ${problem}` : ''}</p>
        <h3>Andares</h3>
        <div className="floors wide">
          {[...project.floors].reverse().map((f) => <button key={f.id} className="btn" aria-pressed={f.id === floor.id} onClick={() => showFloor(f.id)}>{f.name}</button>)}
          <button className="btn" onClick={onNewFloor}><Plus size={17} />Novo andar</button>
        </div>
        <label className="field"><span>Nome do andar</span><input value={floor.name} maxLength={30} onChange={(e) => editFloor((f) => { f.name = e.target.value; })} /></label>
        <NumField label="Pé-direito" unit="m" min={200} max={800} value={floor.height} onChange={(v) => editFloor((f) => { f.height = v; })} />
        <Swatches label="Cor por fora" colors={WALL_COLORS} value={floor.exteriorColor} onChange={(c) => editFloor((f) => { f.exteriorColor = c; })} />
        {project.floors.length > 1 && <button className="btn wide" onClick={() => setAsk(true)}><Trash2 size={17} />Excluir {floor.name}</button>}
        <h3>Levar para fora</h3>
        <button className="btn wide" disabled={view !== '2d'} onClick={async () => { const b = await planImage(floorBounds(floor)); if (b) download(b, `${fileName(project.name)}-planta.png`); }}><Download size={17} />{view === '2d' ? 'Baixar imagem da planta' : 'Imagem da planta: abra o 2D'}</button>
        <button className="btn wide" onClick={() => exportProject(project)}><FileJson size={17} />Baixar cópia do projeto</button>
        <h3>Conta</h3>
        <button className="btn wide" onClick={onAccount}><UserRound size={17} />Conta e nuvem</button>
      </div>
      {ask && <Dialog title={`Excluir ${floor.name}?`} onClose={() => setAsk(false)}>
        <p>As paredes e os móveis deste andar saem do projeto. Dá para voltar com Desfazer.</p>
        <div className="row"><button className="btn" onClick={() => setAsk(false)}>Cancelar</button><button className="btn danger" onClick={() => { removeFloor(floor.id); setAsk(false); }}>Excluir andar</button></div>
      </Dialog>}
    </section>
  );
}

export function Editor() {
  const { view, tool, panel, selection, past, future, openingKind } = useEditor();
  const floor = useFloor();
  const name = useEditor((s) => s.project!.name);
  const [account, setAccount] = useState(false);
  const [newFloor, setNewFloor] = useState(false);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input,select,textarea,.dialog')) return;
      const k = e.key.toLowerCase(), s = useEditor.getState();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); duplicateSelected(); }
      else if (e.ctrlKey || e.metaKey || e.altKey) return;
      else if (k === 'delete' || k === 'backspace') removeSelected();
      else if (k === 'r') rotateSelected(e.shiftKey ? -45 : 45);
      else if (k === 'escape') select(null);
      else if (k.startsWith('arrow') && s.selection?.type === 'item') {
        e.preventDefault();
        const id = s.selection.id, n = e.shiftKey ? 10 : 1;
        editFloor((f) => {
          const i = f.items.find((q) => q.id === id);
          if (!i) return;
          i.x += k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0;
          i.y += k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0;
        });
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const show = (v: '2d' | '3d') => useEditor.setState({ view: v, tool: 'mover', panel: null, selection: v === '3d' && selection?.type !== 'item' ? null : selection });
  const hint = tool === 'abertura' ? `Toque na parede onde vai ${OPENINGS[openingKind].name.toLowerCase()}` : tool === 'comodo' || tool === 'parede' ? HINT[tool] : '';
  const empty = view === '2d' && tool === 'mover' && !floor.walls.length && !floor.items.length && !panel;

  return (
    <div className="editor">
      <header className="bar">
        <button className="btn icon" aria-label="Voltar aos projetos" onClick={closeProject}><ArrowLeft size={20} /></button>
        <b className="name">{name}</b>
        <button className="btn icon" aria-label="Desfazer" disabled={!past.length} onClick={undo}><Undo2 size={19} /></button>
        <button className="btn icon" aria-label="Refazer" disabled={!future.length} onClick={redo}><Redo2 size={19} /></button>
        <div className="switch" role="group" aria-label="Vista"><button aria-pressed={view === '2d'} onClick={() => show('2d')}>2D</button><button aria-pressed={view === '3d'} onClick={() => show('3d')}>3D</button></div>
        <button className="btn icon" aria-label="Menu" aria-pressed={panel === 'menu'} onClick={() => useEditor.setState({ panel: panel === 'menu' ? null : 'menu', selection: null })}><Menu size={20} /></button>
      </header>
      <div className="stage">
        {view === '2d' ? <Plan2D key="p" /> : <Suspense fallback={<div className="empty"><p>Abrindo o 3D</p></div>}><View3D /></Suspense>}
        {!hint && <FloorSwitch onNew={() => setNewFloor(true)} />}
        {hint && <p className="tip">{hint}<button onClick={() => setTool('mover')}>Concluir</button></p>}
        {empty && <div className="starter"><p>A planta está vazia.</p><button className="btn main" onClick={() => setTool('comodo')}><Square size={18} />Desenhar um cômodo</button></div>}
        {view === '2d' && !panel && <button className="btn icon fit" aria-label="Enquadrar a planta" onClick={() => dispatchEvent(new Event('homedream:enquadrar'))}><Fullscreen size={19} /></button>}
      </div>
      {panel === 'catalogo' && <Catalog />}
      {panel === 'menu' && <MenuPanel onAccount={() => setAccount(true)} onNewFloor={() => setNewFloor(true)} />}
      {!panel && selection && <Inspector />}
      <nav className="tools" aria-label="Ferramentas">
        <button aria-pressed={view === '2d' && tool === 'mover' && panel !== 'catalogo'} onClick={() => { show(view); }}><MousePointer2 size={21} />Mover</button>
        <button aria-pressed={tool === 'comodo'} onClick={() => { show('2d'); setTool('comodo'); }}><Square size={21} />Cômodo</button>
        <button aria-pressed={tool === 'parede'} onClick={() => { show('2d'); setTool('parede'); }}><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 20V6h16" strokeWidth="4" /></svg>Parede</button>
        <button aria-pressed={panel === 'catalogo' || tool === 'abertura'} onClick={() => useEditor.setState({ panel: panel === 'catalogo' ? null : 'catalogo', selection: null, tool: 'mover' })}><Sofa size={21} />Itens</button>
      </nav>
      {newFloor && <NewFloorDialog onClose={() => setNewFloor(false)} />}
      {account && <AccountDialog onClose={() => setAccount(false)} />}
    </div>
  );
}
