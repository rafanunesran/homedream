import { create } from 'zustand';
import { produce } from 'immer';
import type { Floor, OpeningKind, Project, Selection } from './model/types';
import { uid } from './model/types';
import { syncRooms } from './model/geometry';
import { editCopy, removeRoom } from './model/edit';
import { newItem } from './model/templates';

export type Tool = 'mover' | 'comodo' | 'parede' | 'abertura';
export type Panel = 'catalogo' | 'menu' | null;

interface EditorState {
  project: Project | null;
  floorId: string;
  view: '2d' | '3d';
  tool: Tool;
  openingKind: OpeningKind;
  selection: Selection;
  panel: Panel;
  past: Project[];
  future: Project[];
  gesture: Project | null;
  /** Centro da vista atual, onde entram os móveis novos. */
  center: { x: number; y: number };
}

export const useEditor = create<EditorState>(() => ({
  project: null, floorId: '', view: '2d', tool: 'mover', openingKind: 'porta', selection: null, panel: null,
  past: [], future: [], gesture: null, center: { x: 0, y: 0 },
}));

const get = useEditor.getState;
const set = useEditor.setState;
const LIMIT = 80;

export const currentFloor = (s: EditorState): Floor => s.project!.floors.find((f) => f.id === s.floorId) ?? s.project!.floors[0];
export const useFloor = () => useEditor(currentFloor);

export function openProject(project: Project) {
  set({ project, floorId: project.floors[0].id, view: '2d', tool: 'mover', selection: null, panel: null, past: [], future: [], gesture: null });
}
export const closeProject = () => set({ project: null, selection: null, panel: null, past: [], future: [], gesture: null });

/** Altera o projeto. Dentro de um gesto (arrastar), tudo vira um único passo de desfazer. */
export function editProject(fn: (p: Project) => void) {
  const { project, gesture, past } = get();
  if (!project) return;
  const next = produce(project, (d) => { fn(d); });
  if (next === project) return;
  const stamped = { ...next, updatedAt: Date.now() };
  set(gesture ? { project: stamped } : { project: stamped, past: [...past, project].slice(-LIMIT), future: [] });
}

export function editFloor(fn: (f: Floor) => void, walls = false) {
  const id = currentFloor(get()).id;
  editProject((p) => {
    const f = p.floors.find((k) => k.id === id)!;
    fn(f);
    if (walls) syncRooms(f);
  });
}

/** Refaz a edição a partir de `base`, o andar no começo do arraste. */
export function editFrom(base: Floor, fn: (f: Floor) => void) {
  const { walls, openings, items, rooms } = editCopy(base, fn);
  editFloor((f) => { Object.assign(f, { walls, openings, items, rooms }); });
}

export const beginGesture = () => { if (!get().gesture) set({ gesture: get().project }); };
export function endGesture(cancel = false) {
  const { gesture, project, past } = get();
  if (!gesture) return;
  if (cancel) set({ project: gesture, gesture: null });
  else if (project !== gesture) set({ gesture: null, past: [...past, gesture].slice(-LIMIT), future: [] });
  else set({ gesture: null });
}

function travel(from: 'past' | 'future', to: 'past' | 'future') {
  const s = get();
  const target = s[from].at(-1);
  if (!target || !s.project || s.gesture) return;
  const project = { ...target, updatedAt: Date.now() };
  set({
    [from]: s[from].slice(0, -1), [to]: [...s[to], s.project], project, selection: null,
    floorId: project.floors.some((f) => f.id === s.floorId) ? s.floorId : project.floors[0].id,
  } as Partial<EditorState>);
}
export const undo = () => travel('past', 'future');
export const redo = () => travel('future', 'past');

export const select = (selection: Selection) => set({ selection });
export const setTool = (tool: Tool) => set({ tool, selection: null, panel: null });

export function addItem(type: string) {
  const { center } = get();
  const it = newItem(type, Math.round(center.x), Math.round(center.y));
  editFloor((f) => { f.items.push(it); });
  set({ selection: { type: 'item', id: it.id }, tool: 'mover', panel: null });
}

export function removeSelected() {
  const s = get().selection;
  if (!s) return;
  if (s.type === 'room') return removeRoomNow(s.id, false);
  editFloor((f) => {
    if (s.type === 'item') f.items = f.items.filter((i) => i.id !== s.id);
    if (s.type === 'opening') f.openings = f.openings.filter((o) => o.id !== s.id);
    if (s.type === 'wall') {
      f.walls = f.walls.filter((w) => w.id !== s.id);
      f.openings = f.openings.filter((o) => o.wallId !== s.id);
    }
  }, s.type === 'wall');
  select(null);
}

export function removeRoomNow(id: string, withItems: boolean) {
  editFloor((f) => removeRoom(f, id, withItems), true);
  select(null);
}

export function duplicateSelected() {
  const s = get().selection;
  if (s?.type !== 'item') return;
  const src = currentFloor(get()).items.find((i) => i.id === s.id);
  if (!src) return;
  const copy = { ...src, id: uid(), x: src.x + 30, y: src.y + 30 };
  editFloor((f) => { f.items.push(copy); });
  select({ type: 'item', id: copy.id });
}

export function rotateSelected(deg: number) {
  const s = get().selection;
  if (s?.type !== 'item') return;
  editFloor((f) => { const i = f.items.find((k) => k.id === s.id); if (i) i.rot = (i.rot + deg + 360) % 360; });
}

export const showFloor = (floorId: string) => set({ floorId, selection: null });

/** Põe o andar no topo da casa e abre a planta dele. */
export function addFloor(f: Floor) {
  editProject((d) => { d.floors.push(f); });
  set({ floorId: f.id, view: '2d', tool: 'mover', selection: null, panel: null });
}

export function removeFloor(id: string) {
  if (get().project!.floors.length < 2) return;
  editProject((d) => { d.floors = d.floors.filter((f) => f.id !== id); });
  set({ floorId: get().project!.floors[0].id, selection: null });
}
