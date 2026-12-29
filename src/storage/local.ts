import type { Project } from '../model/types';

/** Um projeto guardado no aparelho. `dirty` = tem mudança que ainda não foi para a nuvem. */
export interface Stored { project: Project; owner: string | null; dirty: boolean; synced: boolean }

const PREFIX = 'homedream:p:';
const memory = new Map<string, string>();

// Em janelas privadas ou incorporadas o armazenamento pode estar bloqueado: usa a memória da página.
function read(k: string) { try { return localStorage.getItem(k) ?? memory.get(k) ?? null; } catch { return memory.get(k) ?? null; } }
function write(k: string, v: string) {
  try { localStorage.setItem(k, v); memory.delete(k); return true; } catch { memory.set(k, v); return false; }
}
function keys() {
  const out = new Set(memory.keys());
  try { for (let i = 0; i < localStorage.length; i++) out.add(localStorage.key(i)!); } catch { /* bloqueado */ }
  return [...out].filter((k) => k.startsWith(PREFIX));
}

export function loadLocal(id: string): Stored | null {
  const raw = read(PREFIX + id);
  if (!raw) return null;
  try { return JSON.parse(raw) as Stored; } catch { return null; }
}
/** Devolve false quando o aparelho não conseguiu gravar de forma permanente. */
export const saveLocal = (s: Stored) => write(PREFIX + s.project.id, JSON.stringify(s));
/** O projeto está gravado de verdade, e não só na memória da página? */
export const isKept = (id: string) => !memory.has(PREFIX + id);
export function removeLocal(id: string) {
  memory.delete(PREFIX + id);
  try { localStorage.removeItem(PREFIX + id); } catch { /* bloqueado */ }
}
/** Projetos visíveis para a conta atual: os dela e os que ainda não têm dono. */
export function listLocal(user: string | null): Stored[] {
  return keys().map((k) => loadLocal(k.slice(PREFIX.length)))
    .filter((s): s is Stored => !!s?.project?.floors && (s.owner === null || s.owner === user))
    .sort((a, b) => b.project.updatedAt - a.project.updatedAt);
}

export const flag = (name: string) => read('homedream:' + name) === '1';
export const setFlag = (name: string) => { write('homedream:' + name, '1'); };
export const dropFlag = (name: string) => { const k = 'homedream:' + name; memory.delete(k); try { localStorage.removeItem(k); } catch { /* bloqueado */ } };
/** Todos os projetos do aparelho que são desta conta. */
export const ownedBy = (user: string) => listLocal(user).filter((s) => s.owner === user);
/** Apaga projetos, de qualquer conta, e preferências. */
export function wipeLocal() {
  memory.clear();
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('homedream:')) localStorage.removeItem(k); } catch { /* bloqueado */ }
}
/** Listas curtas de preferência deste aparelho, como favoritos do catálogo. */
export function loadList(name: string): string[] {
  try { const l = JSON.parse(read('homedream:' + name) ?? '[]') as unknown; return Array.isArray(l) ? l.filter((v): v is string => typeof v === 'string') : []; } catch { return []; }
}
export const saveList = (name: string, l: string[]) => { write('homedream:' + name, JSON.stringify(l)); };
