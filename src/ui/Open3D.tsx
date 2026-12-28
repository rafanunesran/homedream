import { Component, lazy, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { isKept, loadLocal } from '../storage/local';
import { flushAutosave } from '../storage/sync';
import { openProject, showFloor, useEditor } from '../store';

const KEY = 'homedream:voltar';
interface Back { at: number; project: string; floorId: string; split: boolean }

const read = (): Back | null => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Back | null; } catch { return null; } };

/**
 * O 3D fica num arquivo à parte. Quando sai uma versão nova com o app aberto, o arquivo da versão
 * antiga some do servidor: grava o projeto, recarrega e volta direto para o 3D.
 */
function restart(): boolean {
  const s = useEditor.getState(), p = s.project, last = read();
  if (!p || !navigator.onLine || (last && Date.now() - last.at < 60_000)) return false;
  flushAutosave();
  // Sem o projeto gravado, recarregar apagaria o que a pessoa fez.
  if (!isKept(p.id) || loadLocal(p.id)?.project.updatedAt !== p.updatedAt) return false;
  try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), project: p.id, floorId: s.floorId, split: s.split } satisfies Back)); } catch { return false; }
  location.reload();
  return true;
}

/** Reabre o projeto no ponto em que `restart` parou. */
export function resume3D() {
  const b = read(), s = b && Date.now() - b.at < 60_000 ? loadLocal(b.project) : null;
  if (!b || !s) return;
  openProject(s.project);
  if (s.project.floors.some((f) => f.id === b.floorId)) showFloor(b.floorId);
  useEditor.setState(b.split ? { split: true } : { view: '3d' });
}

export const View3D = lazy(() => import('../editor/View3D').catch((e: unknown) => {
  if (restart()) return new Promise<never>(() => { /* a página está recarregando */ });
  throw e;
}));

/** Um erro no 3D não pode derrubar o editor inteiro. */
export class Guard3D extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="empty"><div>
        <p>O 3D não abriu. A sua planta continua aqui: volte para o 2D para seguir editando.</p>
        <p>{navigator.onLine ? 'Recarregar o app costuma resolver.' : 'Você está sem internet. Conecte e recarregue o app.'}</p>
        <button className="btn main" style={{ marginTop: 14 }} onClick={() => { flushAutosave(); location.reload(); }}><RotateCcw size={18} />Recarregar</button>
      </div></div>
    );
  }
}
