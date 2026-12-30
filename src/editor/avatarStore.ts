/** Boneco escolhido pela pessoa. Fica só neste aparelho, fora do projeto. */
import { create } from 'zustand';
import { readAvatar, type Avatar } from '../model/avatar';

const KEY = 'homedream:boneco';
const load = () => { try { return readAvatar(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return readAvatar(null); } };
export const useAvatar = create<Avatar>(load);
export function setAvatar(v: Partial<Avatar>) {
  useAvatar.setState(v);
  try { localStorage.setItem(KEY, JSON.stringify(useAvatar.getState())); } catch { /* bloqueado: vale até fechar a página */ }
}
