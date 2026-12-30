import { create } from 'zustand';

/** Janelas que qualquer painel pode abrir. */
export type Open = 'conta' | 'custos' | 'relatorio' | 'versoes' | 'link' | 'galeria' | 'atalhos' | 'elevacao' | 'cozinha' | 'repetir' | 'conferir' | 'estrutura' | 'objetos' | 'tarefas' | 'quadro' | 'privacidade' | 'instalar' | 'boneco' | null;
export const useDialog = create<{ open: Open; wall: string; note: string }>(() => ({ open: null, wall: '', note: '' }));
export const show = (open: Open, wall = '') => useDialog.setState({ open, wall });

let timer = 0;
/** Aviso curto no pé da tela. */
export function flash(note: string) {
  useDialog.setState({ note });
  clearTimeout(timer);
  timer = window.setTimeout(() => useDialog.setState({ note: '' }), 4500);
}

/** Quantas janelas estão abertas, para o botão Voltar do celular saber o que fechar. */
export const useLayers = create<{ n: number }>(() => ({ n: 0 }));
