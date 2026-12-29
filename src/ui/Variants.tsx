/** Fila de miniaturas com os outros modelos do que está escolhido na planta. Um toque troca na hora. */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { clampOpening } from '../model/geometry';
import { openingAs, openingVariants, variantsOf } from '../model/variants';
import type { Item, Opening } from '../model/types';
import { editFloor, swapItem } from '../store';
import { ItemThumb, OpeningThumb } from './Catalog';

function Row({ name, list }: { name: string; list: { key: string; name: string; on: boolean; pic: ReactNode; pick: () => void }[] }) {
  const row = useRef<HTMLDivElement>(null);
  // Abre já mostrando o modelo atual; depois, a fila só anda com o dedo da pessoa.
  useLayoutEffect(() => {
    const r = row.current!, k = r.querySelector<HTMLElement>('[aria-pressed=true]');
    if (k) { r.scrollLeft = k.offsetLeft - r.offsetLeft - (r.clientWidth - k.clientWidth) / 2; r.scrollTop = k.offsetTop - r.offsetTop - (r.clientHeight - k.clientHeight) / 2; }
  }, []);
  return <div className="variants">
    <p>{name}<span>{list.findIndex((k) => k.on) + 1} de {list.length}</span></p>
    <div className="rooftiles" ref={row} role="group" aria-label={`Trocar por outro modelo: ${name}`}>
      {list.map((k) => <button key={k.key} aria-pressed={k.on} onClick={k.pick}>{k.pic}{k.name}</button>)}
    </div>
  </div>;
}

export function ItemVariants({ item }: { item: Item }) {
  const v = variantsOf(item);
  return v && <Row name={v.name} list={v.list.map((c) => ({ key: c.type, name: c.name, on: c.type === item.type, pic: <ItemThumb c={c} />, pick: () => swapItem(item.id, c.type) }))} />;
}

export function OpeningVariants({ op }: { op: Opening }) {
  const v = openingVariants(op);
  const pick = (kind: Opening['kind'], style?: string) => editFloor((f) => { const o = f.openings.find((k) => k.id === op.id)!; Object.assign(o, openingAs(o, kind, style)); clampOpening(o, f.walls.find((w) => w.id === o.wallId)!); });
  return v && <Row name={v.name} list={v.list.map((o) => { const on = o.style === op.style && (!!o.style || o.kind === op.kind); return { key: o.style ?? o.kind, name: o.name, on, pic: <OpeningThumb kind={o.kind} style={o.style} />, pick: () => { if (!on) pick(o.kind, o.style); } }; })} />;
}
