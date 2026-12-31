import { Suspense, useEffect, useState } from 'react';
import { ArrowLeft, Columns2, Columns3, Eye, Fullscreen, Menu, MousePointer2, Plus, Redo2, Scan, Shapes, Sofa, Square, Undo2 } from 'lucide-react';
import { Plan2D } from '../editor/Plan2D';
import { setLook, useLook } from '../editor/look';
import { AREAS, LINES } from '../model/catalog';
import { ROOF_EXTRAS } from '../model/roof';
import { COBOGOS } from '../model/cobogo';
import { openingName } from '../model/openings';
import { uid } from '../model/types';
import {
  closeProject, closeRoof, closeSelected, copySelected, currentFloor, duplicateSelected, editItems, isolatedRoom, isolateRoom, paste, pickItems, redo, removeSelected, rotateSelected, selectedItems, setTool, showAll, shownFloor, undo, useEditor, useFloor, type Panel, type Tool,
} from '../store';
import { Catalog } from './Catalog';
import { dailyVersion, Dialogs } from './Dialogs';
import { show as showDialog, useDialog } from './dialog';
import { FloorSwitch, NewFloorDialog, RoomBar } from './Floors';
import { Guard3D, View3D } from './Open3D';
import { Inspector } from './Inspector';
import { RoofInspector, RoofPanel } from './Roof';
import { MenuPanel, MorePanel, ScenePanel, ViewPanel } from './Panels';

const HINT: Partial<Record<Tool, string>> = {
  comodo: 'Arraste na planta para criar o cômodo',
  parede: 'Arraste para desenhar, ou toque em cada ponta',
  cota: 'Marque as duas pontas da medida',
  trena: 'Arraste para medir',
  texto: 'Toque onde vai o texto',
  nota: 'Toque onde vai a nota',
  varios: 'Arraste em volta dos móveis, ou toque em cada um',
  escala: 'Marque na foto uma medida que você conhece',
  fundo: 'Arraste para mover a foto',
};

const KEYS: Record<string, [('2d' | '3d') | null, Tool, Panel?]> = {
  v: [null, 'mover'], c: ['2d', 'comodo'], p: ['2d', 'parede'], i: [null, 'mover', 'catalogo'], t: ['2d', 'trena'], m: ['2d', 'texto'], 1: ['2d', 'mover'], 2: ['3d', 'mover'], 3: ['3d', 'mover'],
};

/** Planta e 3D juntos só cabem em telas largas. */
function useWide() {
  const [wide, setWide] = useState(() => innerWidth >= 1100);
  useEffect(() => { const m = matchMedia('(min-width: 1100px)'), on = () => setWide(m.matches); on(); m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, []);
  return wide;
}

export function Editor() {
  const building = useDialog((d) => d.open === 'estrutura');
  const { view, tool, panel, selection, past, future, openingKind, openingStyle, cobogo, lineKind, areaKind, roofing, roofKind } = useEditor();
  const floor = useFloor(), iso = useEditor(isolatedRoom);
  const name = useEditor((s) => s.project!.name);
  const [newFloor, setNewFloor] = useState(false);
  const busy = useLook((s) => !!s.job), walking = useLook((s) => s.walking);
  const roofed = useEditor((s) => !!s.project!.floors.at(-1)!.roof);
  const split = useEditor((s) => s.split), wide = useWide(), both = split && wide && view === '2d';

  useEffect(() => { void dailyVersion(useEditor.getState().project!); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input,select,textarea,.dialog') || document.querySelector('.dialog') || useLook.getState().job) return;
      const k = e.key.toLowerCase(), s = useEditor.getState();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); duplicateSelected(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'c') { if (!getSelection()?.toString() && copySelected()) e.preventDefault(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'v') { e.preventDefault(); paste(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'a') { e.preventDefault(); pickItems(shownFloor(s).items.filter((i) => !i.locked && !i.hidden).map((i) => i.id)); }
      else if (e.ctrlKey || e.metaKey || e.altKey) return;
      // No passeio as letras e setas movem a pessoa.
      else if (useLook.getState().walking) { if (k === 'escape') setLook({ walking: false }); }
      else if (k === 'delete' || k === 'backspace') removeSelected();
      else if (k === 'r') rotateSelected(e.shiftKey ? -45 : 45);
      else if (k === 'escape') { if (s.tool === 'mover' && s.panel) useEditor.setState({ panel: null, replacing: null }); else if (s.roofing && !s.roofKind && !s.selection) closeRoof(); else if (s.tool === 'mover' && !s.selection && isolatedRoom(s)) showAll(); else closeSelected(); }
      else if (k === 'g' && s.selection?.type === 'many') { const l = currentFloor(s).items.filter((i) => selectedItems().includes(i.id)), g = l.every((i) => i.group && i.group === l[0].group) ? undefined : uid(); editItems((i) => { i.group = g; }); }
      else if (KEYS[k]) { const [view, tool, panel] = KEYS[k]; useEditor.setState({ view: view ?? s.view, tool, panel: panel ?? null, selection: null, replacing: null, ...(view ? { roofing: false, roofKind: null } : {}) }); setLook({ walking: k === '3' }); }
      else if (k.startsWith('arrow') && selectedItems().length) {
        e.preventDefault();
        const n = e.shiftKey ? 10 : 1;
        editItems((i) => {
          i.x += k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0;
          i.y += k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0;
        });
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const show = (v: '2d' | '3d') => useEditor.setState({ view: v, tool: 'mover', panel: null, replacing: null, roofing: false, roofKind: null, selection: v === '3d' && selection?.type !== 'item' && selection?.type !== 'room' && selection?.type !== 'many' ? null : selection });
  const hint = roofKind && roofed ? `Toque no telhado onde vai ${ROOF_EXTRAS[roofKind].the}`.replace(/vai (?=[ao]s )/, 'vão ') : tool === 'abertura' ? cobogo ? `Toque na parede que vai virar cobogó ${COBOGOS[cobogo].name.toLowerCase()}` : `Toque na parede onde vai ${openingName({ kind: openingKind, style: openingStyle }).toLowerCase()}` : tool === 'linha' ? lineKind === 'canadense' ? 'Poço canadense: comece na entrada de ar, lá fora, e termine no cômodo' : `${LINES[lineKind].name}: arraste, ou toque em cada ponto` : tool === 'area' ? `${AREAS[areaKind].name}: arraste, ou toque em cada ponto` : HINT[tool] ?? '';
  const empty = view === '2d' && tool === 'mover' && !floor.walls.length && !floor.items.length && !floor.areas?.length && !floor.backdrop && !panel;
  const toggle = (p: Panel) => useEditor.setState({ panel: panel === p ? null : p, selection: null, replacing: null, tool: 'mover' });

  return (
    <div className={`editor ${busy ? 'busy' : ''}`}>
      <header className="bar">
        <button className="btn icon" aria-label="Voltar aos projetos" onClick={closeProject}><ArrowLeft size={20} /></button>
        <b className="name">{name}</b>
        <button className="btn icon" aria-label="Desfazer" disabled={!past.length} onClick={undo}><Undo2 size={19} /></button>
        <button className="btn icon" aria-label="Refazer" disabled={!future.length} onClick={redo}><Redo2 size={19} /></button>
        <div className="switch" role="group" aria-label="Vista"><button aria-pressed={view === '2d' && !both} onClick={() => { show('2d'); useEditor.setState({ split: false }); }}>2D</button><button aria-pressed={view === '3d'} onClick={() => { show('3d'); useEditor.setState({ split: false }); }}>3D</button>{wide && <button aria-pressed={both} aria-label="Planta e 3D lado a lado" onClick={() => { show('2d'); useEditor.setState({ split: true }); }}><Columns2 size={18} /></button>}</div>
        <button className="btn icon" aria-label="Menu" aria-pressed={panel === 'menu'} onClick={() => toggle('menu')}><Menu size={20} /></button>
      </header>
      <div className={`stage ${both ? 'both' : ''}`}>
        {view === '2d' && <Plan2D key="p" />}
        {(view === '3d' || both) && <Guard3D key="3d"><Suspense fallback={<div className="empty"><p>Abrindo o 3D</p></div>}><View3D /></Suspense></Guard3D>}
        {!hint && !busy && (iso && !walking ? <RoomBar /> : <FloorSwitch onNew={() => setNewFloor(true)} />)}
        {hint && <p className="tip">{hint}<button onClick={closeSelected}>{roofKind ? 'Cancelar' : 'Concluir'}</button></p>}
        {empty && <div className="starter"><p>A planta está vazia.</p><button className="btn main" onClick={() => setTool('comodo')}><Square size={18} />Desenhar um cômodo</button><button className="btn" onClick={() => toggle('mais')}><Plus size={18} />Usar uma forma pronta ou uma foto</button></div>}
        {view === '2d' && !panel && <div className="fit strip"><button aria-label="Exibir: camadas e estilo" onClick={() => toggle('exibir')}><Eye size={19} />Exibir</button>
          {!iso && floor.rooms.length > 0 && <button aria-label="Isolar um cômodo" onClick={() => isolateRoom()}><Scan size={19} />Isolar</button>}
          <button aria-label={iso ? 'Enquadrar o cômodo' : 'Enquadrar a planta'} onClick={() => dispatchEvent(new Event('homedream:enquadrar'))}><Fullscreen size={19} />Enquadrar</button></div>}
      </div>
      {panel === 'catalogo' && <Catalog />}
      {panel === 'menu' && <MenuPanel onNewFloor={() => setNewFloor(true)} />}
      {panel === 'mais' && <MorePanel />}
      {panel === 'exibir' && <ViewPanel />}
      {panel === 'cena' && (view === '3d' || both) && <ScenePanel />}
      {!panel && !roofing && selection && <Inspector />}
      {!panel && roofing && !busy && !walking && (selection?.type === 'roof' ? <RoofInspector key={selection.id} id={selection.id} /> : <RoofPanel />)}
      <nav className="tools" aria-label="Ferramentas">
        <button aria-pressed={tool === 'mover' && !panel} onClick={() => { if (roofing) setTool('mover'); else show(view); }}><MousePointer2 size={21} />Mover</button>
        <button aria-pressed={tool === 'comodo'} onClick={() => { show('2d'); setTool('comodo'); }}><Square size={21} />Cômodo</button>
        <button aria-pressed={tool === 'parede'} onClick={() => { show('2d'); setTool('parede'); }}><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 20V6h16" strokeWidth="4" /></svg>Parede</button>
        <button aria-pressed={panel === 'catalogo' || tool === 'abertura'} onClick={() => toggle('catalogo')}><Sofa size={21} />Itens</button>
        <button aria-pressed={building} onClick={() => { useEditor.setState({ panel: null }); showDialog('estrutura', selection?.type === 'wall' ? `peca:${selection.id}` : 'partes'); }}><Columns3 size={21} />Estrutura</button>
        <button aria-pressed={panel === 'mais' || !['mover', 'comodo', 'parede', 'abertura'].includes(tool)} onClick={() => toggle('mais')}><Shapes size={21} />Mais</button>
      </nav>
      {newFloor && <NewFloorDialog onClose={() => setNewFloor(false)} />}
      <Dialogs />
    </div>
  );
}
