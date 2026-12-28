import { useMemo } from 'react';
import type { Floor, Pt } from '../model/types';
import { roomFaces, wallShape } from '../model/geometry';
import { AREAS, FLOORS, itemDef } from '../model/catalog';
import { ventAt } from '../model/earthTube';
import { meters, sqm } from '../ui/format';
import { ItemSymbol, soften } from './ItemSymbol';
import { AreaShape, DimShape, LabelShape, LineShape, WallHatch, wallLook } from './layers2D';
import { floorBounds, CobogoMarks, OpeningSymbol } from './Plan2D';
import { THEMES } from './theme';

const pts = (l: Pt[]) => l.map((p) => `${p.x},${p.y}`).join(' ');

/** Planta parada de um andar, para o relatório. Com `scale` (50 = 1:50) sai no tamanho certo no papel; sem ela, ocupa a página. */
export function PlanSheet({ floor, scale }: { floor: Floor; scale: number | null }) {
  const faces = useMemo(() => roomFaces(floor), [floor]);
  const theme = { ...THEMES.cores, paper: '#ffffff' }, b = floorBounds(floor), m = 70;
  const w = b.x1 - b.x0 + 2 * m, h = b.y1 - b.y0 + 2 * m, px = scale ? scale / 50 : Math.max(w, h) / 700;
  const walls = floor.walls.flatMap((k) => [k.a, k.b]);
  const x0 = Math.min(...walls.map((p) => p.x)), x1 = Math.max(...walls.map((p) => p.x)), y1 = Math.max(...walls.map((p) => p.y));
  return (
    <svg className="sheet" viewBox={`${b.x0 - m} ${b.y0 - m} ${w} ${h}`} style={scale ? { width: `${(w * 10) / scale}mm`, height: `${(h * 10) / scale}mm` } : { width: '100%', maxHeight: '185mm' }} fontFamily="Arial, sans-serif">
      <defs><WallHatch /></defs>
      {floor.areas?.map((a) => <AreaShape key={a.id} a={{ ...a, color: a.color ?? AREAS[a.kind].color }} theme={theme} px={px} />)}
      {faces.map(({ room, face }) => <path key={room.id} fillRule="evenodd" d={[face.poly, ...face.holes].map((l) => `M${l.map((p) => `${p.x} ${p.y}`).join('L')}Z`).join('')} fill={soften(FLOORS[room.floor].color, 0.7)} />)}
      {[...floor.items].filter((i) => !i.hidden).sort((p, q) => Number(!!itemDef(q.type).under) - Number(!!itemDef(p.type).under) || p.elev - q.elev).map((i) => <ItemSymbol key={i.id} item={i} />)}
      {floor.walls.map((k) => <polygon key={k.id} points={pts(wallShape(k, floor.walls).poly)} fill={k.hidden ? 'none' : k.glass || k.cobogo ? '#bcdbe6' : theme.ink} stroke={k.hidden ? theme.quiet : 'none'} strokeDasharray="8 6" {...(k.state ? wallLook(k.state, theme) : {})} />)}
      {floor.walls.map((k) => k.cobogo && !k.hidden && <CobogoMarks key={k.id} w={k} color={theme.ink} />)}
      {floor.openings.map((o) => { const k = floor.walls.find((q) => q.id === o.wallId); return k && <OpeningSymbol key={o.id} o={o} wall={k} on={false} theme={theme} />; })}
      {floor.lines?.map((l) => <LineShape key={l.id} l={l} theme={theme} px={px} vent={l.kind === 'canadense' ? ventAt(l, faces) : null} />)}
      {faces.map(({ room, face }) => <g key={room.id} textAnchor="middle" fill={theme.ink} stroke="#fff" strokeWidth={3 * px} paintOrder="stroke"><text x={room.x} y={room.y} fontSize={12 * px} fontWeight={700}>{room.name}</text><text x={room.x} y={room.y + 14 * px} fontSize={11 * px}>{sqm(face.area)}</text></g>)}
      {floor.dims?.map((d) => <DimShape key={d.id} d={d} theme={theme} px={px} />)}
      {floor.labels?.map((l) => <LabelShape key={l.id} l={l} theme={theme} px={px} />)}
      {walls.length > 0 && <text x={(x0 + x1) / 2} y={y1 + 45} textAnchor="middle" fontSize={11 * px} fill={theme.quiet}>{meters(x1 - x0)} de largura total</text>}
    </svg>
  );
}
