import { useMemo } from 'react';
import { inFace, lerp, project, roomFaces, wallShape } from '../model/geometry';
import { useFloor } from '../store';
import { stage, useLook } from './look';

/** Planta pequena no passeio: mostra onde a pessoa está e leva ao ponto tocado. */
export function MiniMap() {
  const floor = useFloor(), me = useLook((s) => s.me);
  const faces = useMemo(() => roomFaces(floor), [floor.walls, floor.rooms]);
  const p = floor.walls.flatMap((w) => [w.a, w.b]);
  if (!p.length) return null;
  const x0 = Math.min(...p.map((q) => q.x)), y0 = Math.min(...p.map((q) => q.y)), w = Math.max(...p.map((q) => q.x)) - x0, h = Math.max(...p.map((q) => q.y)) - y0, u = Math.max(w, h) / 100, m = 6 * u;
  /** Toque em cima de uma parede leva para dentro do cômodo mais perto. */
  const free = (q: { x: number; y: number }) => {
    const near = faces.find((f) => inFace(q, f.face)) ?? faces.map((f) => ({ f, d: Math.min(...f.face.poly.map((a, i, l) => project(q, a, l[(i + 1) % l.length]).d)) })).filter((k) => k.d < 40).sort((a, b) => a.d - b.d)[0]?.f;
    if (!near) return q;
    const ok = (t: { x: number; y: number }) => inFace(t, near.face) && near.face.inner.every((a, i, l) => project(t, a, l[(i + 1) % l.length]).d > 30);
    for (let k = 0; k <= 1; k += 0.05) { const t = lerp(q, near.room, k); if (ok(t)) return t; }
    return { x: near.room.x, y: near.room.y };
  };
  return (
    <svg className="minimap" viewBox={`${x0 - m} ${y0 - m} ${w + 2 * m} ${h + 2 * m}`} role="img" aria-label="Mapa do andar. Toque para ir a um ponto."
      onClick={(e) => { const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse()); stage.scene?.jump(free({ x: q.x, y: q.y })); }}>
      {faces.map(({ room, face }) => <polygon key={room.id} points={face.poly.map((q) => `${q.x},${q.y}`).join(' ')} fill="#fff" />)}
      {floor.walls.filter((k) => !k.hidden && k.state !== 'demolir').map((k) => <polygon key={k.id} points={wallShape(k, floor.walls).poly.map((q) => `${q.x},${q.y}`).join(' ')} fill="#1d3a30" stroke="#1d3a30" strokeWidth={u} />)}
      {me && <g transform={`translate(${me.x} ${me.y}) rotate(${(-me.yaw * 180) / Math.PI}) scale(${u})`}><path d="M0 0L-11 -20A23 23 0 0 1 11 -20Z" fill="#c8481a" opacity={0.28} /><circle r={5} fill="#c8481a" stroke="#fff" strokeWidth={1.6} /></g>}
    </svg>
  );
}
