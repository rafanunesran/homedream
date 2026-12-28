import type { Item } from '../model/types';
import { uid } from '../model/types';
import { nameOf } from '../model/catalog';
import { loadList, saveList } from '../storage/local';
import { editFloor, pickItems, useEditor } from '../store';
import { flash } from './dialog';

/** Conjunto de móveis guardado neste aparelho, com as posições a partir do centro. */
export interface Saved { id: string; name: string; items: Item[] }
export function loadSets(): Saved[] {
  return loadList('conjuntos').flatMap((t) => { try { const s = JSON.parse(t) as Saved; return s.id && Array.isArray(s.items) ? [s] : []; } catch { return []; } });
}
const store = (l: Saved[]) => saveList('conjuntos', l.map((s) => JSON.stringify(s)));

export function saveSet(items: Item[]) {
  if (!items.length) return;
  const c = { x: items.reduce((s, i) => s + i.x, 0) / items.length, y: items.reduce((s, i) => s + i.y, 0) / items.length };
  const name = items.length === 1 ? nameOf(items[0]) : `${nameOf(items[0])} e mais ${items.length - 1}`;
  store([{ id: uid(), name: name.slice(0, 40), items: items.map(({ img: _i, ...i }) => ({ ...i, x: i.x - c.x, y: i.y - c.y })) }, ...loadSets()].slice(0, 60));
  flash('Guardado. Para usar de novo, abra Mais e “Meus conjuntos”.');
}
export const dropSet = (id: string) => store(loadSets().filter((s) => s.id !== id));
export const renameSet = (id: string, name: string) => store(loadSets().map((s) => (s.id === id ? { ...s, name } : s)));

export function placeSet(s: Saved) {
  const { center } = useEditor.getState(), groups = new Map<string, string>(), whole = s.items.length > 1 ? uid() : undefined;
  const made = s.items.map((i) => ({ ...structuredClone(i), id: uid(), x: Math.round(center.x + i.x), y: Math.round(center.y + i.y), locked: undefined, hidden: undefined, group: i.group ? groups.get(i.group) ?? groups.set(i.group, uid()).get(i.group)! : whole }));
  editFloor((f) => { f.items.push(...made); });
  useEditor.setState({ panel: null, tool: 'mover' });
  pickItems(made.map((i) => i.id));
}
