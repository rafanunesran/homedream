/** Ligação entre a parede e a do andar vizinho: o que muda em uma muda na outra. */
import { ArrowDownToLine, ArrowUpToLine, Link2, Unlink } from 'lucide-react';
import type { Chosen } from '../model/edit';
import { linkedFloors } from '../model/links';
import type { Floor } from '../model/types';
import { linkAll, linkChosen, unlinkChosen, useEditor } from '../store';

export function WallLink({ chosen, floor }: { chosen: Chosen; floor: Floor }) {
  const p = useEditor((s) => s.project!), n = p.floors.findIndex((f) => f.id === floor.id), below = p.floors[n - 1], above = p.floors[n + 1];
  if (!below && !above) return null;
  const tied = linkedFloors(p, floor.id, chosen.walls), has = (f?: Floor) => !!f && tied.includes(f);
  return <div className="field wide"><span>Andar de cima e de baixo</span>
    {tied.length > 0 && <p className="quiet">Ligada com {tied.map((f) => f.name).join(' e ')}. Mover, mudar o comprimento, a espessura ou o material vale nos {tied.length + 1} andares.</p>}
    {below && !has(below) && <button className="btn" onClick={() => linkChosen('baixo')}><ArrowDownToLine size={17} />Seguir a parede de baixo</button>}
    {above && !has(above) && <button className="btn" onClick={() => linkChosen('cima')}><ArrowUpToLine size={17} />Ligar com a parede de cima</button>}
    {tied.length > 0 ? <button className="btn" onClick={unlinkChosen}><Unlink size={17} />Soltar as paredes</button>
      : <button className="btn" onClick={linkAll}><Link2 size={17} />Ligar todas as que já estão alinhadas</button>}
  </div>;
}
