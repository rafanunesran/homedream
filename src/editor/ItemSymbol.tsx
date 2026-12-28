import { memo } from 'react';
import type { Item } from '../model/types';
import { partsOf } from '../model/catalog';

/** Clareia a cor para o móvel não brigar com as paredes na planta. */
export function soften(hex: string, k = 0.45) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(v + (255 - v) * k);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** O símbolo da planta é a vista de cima das mesmas peças usadas no 3D. */
export const ItemSymbol = memo(function ItemSymbol({ item, bare }: { item: Item; bare?: boolean }) {
  const parts = partsOf(item).sort((a, b) => a.z + a.h - (b.z + b.h));
  const high = item.elev > 100;
  return (
    <g transform={bare ? undefined : `translate(${item.x} ${item.y}) rotate(${item.rot})`} stroke="#40505e" strokeWidth={1.1} opacity={high ? 0.55 : 1} strokeDasharray={high ? '6 4' : undefined}>
      {parts.map((p, i) => {
        const fill = high ? 'none' : soften(p.c === 'c' ? item.color : p.c);
        return p.s === 'caixa'
          ? <rect key={i} x={p.x - p.w / 2} y={p.y - p.d / 2} width={p.w} height={p.d} rx={Math.min(3, p.w / 4, p.d / 4)} fill={fill} />
          : <ellipse key={i} cx={p.x} cy={p.y} rx={p.w / 2} ry={p.d / 2} fill={fill} />;
      })}
    </g>
  );
});
