/** Quantas colunas a parede estrutural tem dentro dela. */
import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { Floor, Wall } from '../model/types';
import { embedded, mostColumns, setColumns } from '../model/columns';
import { editProject } from '../store';

export function Columns({ wall, floor }: { wall: Wall; floor: Floor }) {
  const n = embedded(wall, floor).length, most = mostColumns(wall), [stop, setStop] = useState('');
  if (wall.arc || wall.glass || wall.cobogo || !most) return null;
  const put = (k: number) => {
    let got = k;
    editProject((d) => { got = setColumns(d, floor.id, wall.id, k); });
    setStop(got < k ? 'Não cabe mais uma coluna sem tapar porta ou janela.' : got > k ? 'As que sobraram seguram viga, pilar de cima ou outra parede. Para tirar, toque nela na planta.' : '');
  };
  return <div className="field wide"><span>Colunas dentro da parede</span>
    <div className="stepper"><button className="btn icon" aria-label="Tirar uma coluna" disabled={!n} onClick={() => put(n - 1)}><Minus size={18} /></button><output aria-live="polite">{n}</output><button className="btn icon" aria-label="Pôr uma coluna" disabled={n >= most} onClick={() => put(n + 1)}><Plus size={18} /></button></div>
    <span className="quiet">{stop || (n ? 'Ficam espalhadas por igual. Na planta, toque em uma para mover ou mudar o tamanho.' : 'De concreto, 20 × 30 cm. Elas entram na conta do peso que a parede aguenta.')}</span></div>;
}
