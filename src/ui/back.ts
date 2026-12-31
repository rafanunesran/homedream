/**
 * Botão Voltar do celular: fecha o que está aberto por cima, uma camada por vez, em vez de sair do app.
 * Cada camada aberta vale uma entrada no histórico do navegador.
 */
import { setLook, useLook } from '../editor/look';
import { closeProject, closeRoof, closeSelected, isolatedRoom, showAll, useEditor } from '../store';
import { useLayers } from './dialog';

const editing = () => { const s = useEditor.getState(); return !!s.panel || s.tool !== 'mover'; };
function depth() {
  const s = useEditor.getState();
  return (s.project ? 1 + Number(s.view === '3d') + Number(s.roofing) + Number(!!s.roofKind) + Number(!!isolatedRoom(s)) + Number(useLook.getState().walking) + Number(editing()) : 0) + useLayers.getState().n;
}
/** Fecha a camada de cima. */
function closeTop() {
  const s = useEditor.getState();
  if (useLayers.getState().n) dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  else if (useLook.getState().job) return;
  else if (s.tool !== 'mover') closeSelected();
  else if (s.panel) useEditor.setState({ panel: null, replacing: null });
  else if (s.selection || s.roofKind) closeSelected();
  else if (s.roofing) closeRoof();
  else if (useLook.getState().walking) setLook({ walking: false });
  else if (isolatedRoom(s)) showAll();
  else if (s.view === '3d') useEditor.setState({ view: '2d' });
  else if (s.project) closeProject();
}

const have = () => (history.state as { camada?: number } | null)?.camada ?? 0;
let leaving = false, timer = 0;
function sync() {
  if (leaving) return;
  const want = depth();
  for (let k = have() + 1; k <= want; k++) history.pushState({ camada: k }, '');
  if (want < have()) { leaving = true; history.go(want - have()); }
}
/** Várias mudanças do mesmo toque viram um acerto só. */
const later = () => { clearTimeout(timer); timer = window.setTimeout(sync, 60); };

export function startBack() {
  addEventListener('popstate', () => {
    if (leaving) leaving = false;
    else if (have() < depth()) closeTop();
    later();
  });
  useEditor.subscribe(later);
  useLook.subscribe((a, b) => { if (a.walking !== b.walking) later(); });
  useLayers.subscribe(later);
  later();
}
