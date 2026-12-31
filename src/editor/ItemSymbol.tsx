import { memo } from 'react';
import type { Item } from '../model/types';
import { itemDef, partsOf } from '../model/catalog';
import { bendOf, bentPath } from '../model/bend';
import { isOpenStair } from '../model/stairs';

/** Clareia a cor para o móvel não brigar com as paredes na planta. */
export function soften(hex: string, k = 0.45) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(v + (255 - v) * k);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
export const partColor = (item: Pick<Item, 'color' | 'tint'>, c: string) => (c === 'c' ? item.color : item.tint?.[c] ?? c);

/** Seta que mostra por onde a escada sobe, antes de espelhar. */
function rise({ type, w, d }: Item) {
  const tip = 'm-9 12l9 -12l9 12';
  if (type === 'escadaCurva') return `M${w * 0.35} ${-w * 0.24}A${w * 0.35} ${w * 0.35} 0 0 1 ${-w * 0.35} ${-w * 0.24}${tip}`;
  const [x, end] = type === 'escadaL' || type === 'escadaLFlutuante' || type === 'escadaU' ? [-w / 2 + 45, 45] : type === 'escadaConcretoU' ? [-w * 0.265, w * 0.235] : [0, 14];
  return `M${x} ${d / 2 - 12}V${-d / 2 + end}${tip}`;
}

/** O símbolo da planta é a vista de cima das mesmas peças usadas no 3D. */
export const ItemSymbol = memo(function ItemSymbol({ item, bare, mono }: { item: Item; bare?: boolean; mono?: { stroke: string; fill: string } }) {
  const def = itemDef(item.type), at = bare ? undefined : `translate(${item.x} ${item.y}) rotate(${item.rot})`;
  const stroke = mono?.stroke ?? '#4a5a52';
  if (def.tech) {
    const r = bare ? 6 : 11;
    return (
      <g transform={at} stroke={mono?.stroke ?? '#8a4636'} fill={mono?.fill ?? '#fff'} strokeWidth={bare ? 0.7 : 1.3}>
        <path d={`M0 ${-item.d / 2}V${item.d / 2}`} /><circle cx={0} cy={item.d / 2 + (bare ? 0 : r)} r={r} />
        <text transform={`translate(0 ${item.d / 2 + (bare ? 0 : r)}) rotate(${bare ? 0 : -item.rot})`} textAnchor="middle" y={r * 0.32} fontSize={r * 0.95} fontWeight={700} stroke="none" fill={mono?.stroke ?? '#8a4636'}>{def.tech}</text>
      </g>
    );
  }
  const parts = partsOf(item).sort((a, b) => a.z + a.h - (b.z + b.h));
  const high = item.elev > 100, bent = bendOf(item);
  return (
    <g transform={at} stroke={stroke} strokeWidth={1.1} opacity={high ? 0.55 : 1} strokeDasharray={high ? '6 4' : undefined} fillOpacity={isOpenStair(item.type) && !bare ? 0.4 : undefined}>
      {parts.map((p, i) => {
        const fill = high ? 'none' : mono?.fill ?? soften(partColor(item, p.c));
        const spin = p.r ? `rotate(${p.r} ${p.x} ${p.y})` : undefined;
        // Peça inclinada: o que se vê de cima é a sombra dela no piso.
        const t = ((p.tilt ?? 0) * Math.PI) / 180, d = t ? p.d * Math.abs(Math.cos(t)) + p.h * Math.abs(Math.sin(t)) : p.d;
        if (bent) {
          const box = ['caixa', 'rampa', 'tuboX', 'tuboY'].includes(p.s), a = ((p.r ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), w = p.w / 2, e = d / 2;
          const l = (box ? [[-w, -e], [w, -e], [w, e], [-w, e]] : Array.from({ length: 20 }, (_, k) => [w * Math.cos(k * 0.314159), e * Math.sin(k * 0.314159)])).map(([x, y]) => ({ x: p.x + x * c - y * s, y: p.y + x * s + y * c }));
          return <path key={i} d={`M${bentPath(bent, l).map((q) => `${+q.x.toFixed(1)} ${+q.y.toFixed(1)}`).join('L')}Z`} strokeLinejoin="round" fill={fill} />;
        }
        return ['caixa', 'rampa', 'tuboX', 'tuboY'].includes(p.s)
          ? <rect key={i} transform={spin} x={p.x - p.w / 2} y={p.y - d / 2} width={p.w} height={d} rx={Math.min(3, p.w / 4, d / 4)} fill={fill} />
          : <ellipse key={i} transform={spin} cx={p.x} cy={p.y} rx={p.w / 2} ry={d / 2} fill={fill} />;
      })}
      {(def.stairs || item.type === 'rampa') && !bare && !['escadaCaracol', 'escadaCaracolQuadrada', 'escadaLeque', 'elevador'].includes(item.type) && <path transform={item.flip ? 'scale(-1 1)' : undefined} d={rise(item)} fill="none" strokeWidth={2} />}
      {item.type === 'modelo' && <path d={`M${-item.w / 2} ${-item.d / 2}L${item.w / 2} ${item.d / 2}M${item.w / 2} ${-item.d / 2}L${-item.w / 2} ${item.d / 2}`} opacity={0.4} />}
    </g>
  );
});
