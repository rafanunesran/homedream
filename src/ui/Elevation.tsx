import { useState } from 'react';
import { inFace, lerp, roomFaces, unit, wallLen } from '../model/geometry';
import { nameOf, OPENINGS, partsOf } from '../model/catalog';
import { turn } from '../model/arrange';
import { partColor } from '../editor/ItemSymbol';
import { useFloor } from '../store';
import { Dialog, Segment } from './fields';
import { meters } from './format';

/** Vista de frente de uma parede, com aberturas e o que está encostado nela. */
export function Elevation({ wall: id, onClose }: { wall: string; onClose: () => void }) {
  const floor = useFloor(), w = floor.walls.find((k) => k.id === id);
  const faces = roomFaces(floor);
  const d = w ? unit(w.a, w.b) : { x: 1, y: 0 }, mid = w ? lerp(w.a, w.b, 0.5) : { x: 0, y: 0 };
  const roomAt = (s: 1 | -1) => faces.find((f) => inFace({ x: mid.x - d.y * s * 12, y: mid.y + d.x * s * 12 }, f.face))?.room;
  const [side, setSide] = useState<'1' | '-1'>(roomAt(1) ? '1' : '-1');
  if (!w) return null;
  const s = Number(side) as 1 | -1, L = wallLen(w), h0 = w.height ?? floor.height, h1 = w.heightB ?? h0, H = Math.max(h0, h1), room = roomAt(s);
  // Olhando de dentro do lado escolhido, a ponta "a" fica à direita ou à esquerda.
  const X = (u: number) => (s === 1 ? L - u : u);
  const near = floor.items.filter((i) => !i.hidden).map((i) => {
    const r = { x: i.x - w.a.x, y: i.y - w.a.y }, u = r.x * d.x + r.y * d.y, v = (-r.x * d.y + r.y * d.x) * s;
    return { i, u, v };
  }).filter(({ i, u, v }) => u > -i.w / 2 && u < L + i.w / 2 && v > 0 && v - Math.min(i.w, i.d) / 2 < w.thickness / 2 + 40).sort((a, b) => a.v - b.v);
  const f = Math.max(12, L / 32), m = 30 + f * 1.6, base = s === 1 ? w.colorA : w.colorB, t = (x: number, y: number, v: string, a: 'middle' | 'end' = 'middle') => <text x={x} y={y} textAnchor={a} fontSize={f} fontWeight={600} fill="#1b2733" stroke="#fff" strokeWidth={f / 4} paintOrder="stroke">{v}</text>;
  return (
    <Dialog title="Parede de frente" big onClose={onClose}>
      <Segment label="Lado" value={side} options={{ '1': roomAt(1)?.name ?? 'Fora', '-1': roomAt(-1)?.name ?? 'Fora' }} onChange={setSide} />
      <svg className="elevation" viewBox={`${-m} ${-H - m} ${L + 2 * m} ${H + 2 * m}`} role="img" aria-label="Desenho da parede de frente">
        <path d={`M${X(0)} 0V${-h0}L${X(L)} ${-h1}V0Z`} fill={w.glass ? '#dcecf2' : base ?? room?.wallColor ?? floor.exteriorColor} stroke="#1b2733" strokeWidth={2} />
        {room?.wainscot && !base && <rect x={0} y={-room.wainscot.h} width={L} height={room.wainscot.h} fill={room.wainscot.color} />}
        {room?.baseboard && <rect x={0} y={-room.baseboard.h} width={L} height={room.baseboard.h} fill={room.baseboard.color} stroke="#8b98a3" strokeWidth={0.6} />}
        {floor.openings.filter((o) => o.wallId === w.id).map((o) => { const c = X(o.t * L), glass = o.sill > 0 || o.kind === 'correr'; return <g key={o.id}>
          <rect x={c - o.width / 2} y={-o.sill - o.height} width={o.width} height={o.height} fill={o.kind === 'vao' || o.kind === 'arco' ? '#fff' : glass ? '#cfe5ee' : o.color ?? '#b58a63'} stroke="#1b2733" strokeWidth={2.5} rx={o.kind === 'redonda' ? o.width / 2 : 0} />
          {o.width > f * 3.2 && t(c, -o.sill - o.height / 2, meters(o.width))}{o.sill > 25 && t(c, -o.sill / 2 + 5, meters(o.sill))}<title>{OPENINGS[o.kind].name}</title></g>; })}
        {near.map(({ i, u }) => <g key={i.id} transform={`translate(${X(u)} ${-i.elev})`}>
          {partsOf(i).map((p) => {
            // Cada peça vista na direção da parede, já com o giro do móvel.
            const c = turn({ x: p.x, y: p.y }, i.rot), a = ((i.rot + (p.r ?? 0)) * Math.PI) / 180, ux = d.x * Math.cos(a) + d.y * Math.sin(a), uy = -d.x * Math.sin(a) + d.y * Math.cos(a);
            return { p, x: (c.x * d.x + c.y * d.y) * (s === 1 ? -1 : 1), z: (-c.x * d.y + c.y * d.x) * s, w: p.s === 'cilindro' ? p.w : Math.abs(p.w * ux) + Math.abs(p.d * uy) };
          }).sort((a, b) => a.z - b.z).map((k, n) => k.p.s === 'esfera' ? <ellipse key={n} cx={k.x} cy={-k.p.z - k.p.h / 2} rx={k.w / 2} ry={k.p.h / 2} fill={partColor(i, k.p.c)} stroke="#40505e" strokeWidth={0.7} />
            : <rect key={n} x={k.x - k.w / 2} y={-k.p.z - k.p.h} width={k.w} height={k.p.h} fill={partColor(i, k.p.c)} stroke="#40505e" strokeWidth={0.7} />)}
          <title>{nameOf(i)}</title></g>)}
        <path d={`M${-m} 0H${L + m}`} stroke="#1b2733" strokeWidth={3} />
        {t(L / 2, f * 1.5, meters(L))}<g transform={`translate(-12 ${-(s === 1 ? h1 : h0) / 2}) rotate(-90)`}>{t(0, 0, meters(s === 1 ? h1 : h0))}</g>
        {h0 !== h1 && <g transform={`translate(${L + 22} ${-(s === 1 ? h0 : h1) / 2}) rotate(-90)`}>{t(0, 0, meters(s === 1 ? h0 : h1))}</g>}
      </svg>
      <div className="row"><button className="btn main" onClick={onClose}>Fechar</button></div>
    </Dialog>
  );
}
