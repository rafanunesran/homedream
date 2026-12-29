/** Quantas colunas a parede estrutural tem dentro dela. */
import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { Floor, Wall } from '../model/types';
import { embedded, mostColumns, setColumns } from '../model/columns';
import { wallLen } from '../model/geometry';
import { editProject, useEditor } from '../store';

/** Com várias paredes na mesma reta, cada coluna nova entra no pedaço com o maior vão. */
export function Columns({ walls, floor }: { walls: Wall[]; floor: Floor }) {
  const fit = walls.filter((w) => !w.arc && !w.glass && !w.cobogo && mostColumns(w) > 0), inside = (w: Wall) => embedded(w, floor).length;
  const n = new Set(fit.flatMap((w) => embedded(w, floor).map((c) => c.item.id))).size, most = fit.reduce((s, w) => s + mostColumns(w), 0), [stop, setStop] = useState('');
  if (!fit.length) return null;
  const put = (by: 1 | -1) => {
    const gap = (w: Wall) => wallLen(w) / (inside(w) + 1);
    const order = [...fit].filter((w) => (by > 0 ? inside(w) < mostColumns(w) : inside(w) > 0)).sort((a, b) => (gap(b) - gap(a)) * by);
    let done = false;
    for (const w of order) {
      const k = inside(w) + by;
      // Só grava quando deu certo, para uma tentativa sem lugar não mexer nas colunas que já estão lá.
      const trial = structuredClone(useEditor.getState().project!);
      if (setColumns(trial, floor.id, w.id, k) !== k) continue;
      editProject((d) => { setColumns(d, floor.id, w.id, k); });
      done = true;
      break;
    }
    setStop(done ? '' : by > 0 ? 'Não cabe mais uma coluna sem tapar porta ou janela.' : 'As que sobraram seguram viga, pilar de cima ou outra parede. Para tirar, toque nela na planta.');
  };
  return <div className="field wide"><span>Colunas dentro da parede</span>
    <div className="stepper"><button className="btn icon" aria-label="Tirar uma coluna" disabled={!n} onClick={() => put(-1)}><Minus size={18} /></button><output aria-live="polite">{n}</output><button className="btn icon" aria-label="Pôr uma coluna" disabled={n >= most} onClick={() => put(1)}><Plus size={18} /></button></div>
    <span className="quiet">{stop || (n ? 'Ficam espalhadas por igual. Na planta, toque em uma para mover ou mudar o tamanho.' : 'De concreto, 20 × 30 cm. Elas entram na conta do peso que a parede aguenta.')}</span></div>;
}
