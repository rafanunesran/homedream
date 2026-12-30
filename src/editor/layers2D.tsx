/** Camadas da planta que não são parede nem móvel: áreas livres, linhas, cotas, textos, notas e fundo. */
import type { Area, Backdrop, Room, Wall, Dim, Floor, Label, Line, LineKind, Pt, RoofExtra, Selection } from '../model/types';
import { AREAS, LINES } from '../model/catalog';
import { dist, inside, lerp, project as onto, signedArea, unit, type Face } from '../model/geometry';
import { shrink, spans } from '../model/soffit';
import { floorUrl } from '../model/textures';
import { meters, sqm } from '../ui/format';
import { soften } from './ItemSymbol';
import { RED, type Theme } from './theme';

const pathD = (l: Pt[], close = false) => `M${l.map((p) => `${p.x} ${p.y}`).join('L')}${close ? 'Z' : ''}`;
/** Ponto a `u` (0 a 1) do caminho. */
export function along(l: Pt[], u: number): Pt {
  const legs = l.slice(1).map((p, i) => dist(p, l[i]));
  let left = legs.reduce((a, b) => a + b, 0) * u;
  for (let i = 0; i < legs.length; i++) { if (left <= legs[i] || i === legs.length - 1) return lerp(l[i], l[i + 1], legs[i] ? left / legs[i] : 0); left -= legs[i]; }
  return l[0];
}
export const centerOf = (l: Pt[]): Pt => ({ x: l.reduce((a, p) => a + p.x, 0) / l.length, y: l.reduce((a, p) => a + p.y, 0) / l.length });

export function BackdropLayer({ b }: { b: Backdrop }) {
  if (b.hidden || !b.src.startsWith('data:image/')) return null;
  return <image href={b.src} width={b.pw} height={b.ph} opacity={b.opacity} transform={`translate(${b.x} ${b.y}) rotate(${b.rot}) scale(${b.flip ? -b.scale : b.scale} ${b.scale}) translate(${-b.pw / 2} ${-b.ph / 2})`} />;
}

/** Trama das paredes novas em uma reforma. */
export const WallHatch = () => <pattern id="parede-nova" width={12} height={12} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width={12} height={12} fill="#fff" /><path d="M0 0V12" stroke="#2c684c" strokeWidth={8} /></pattern>;
export const wallLook = (s: NonNullable<Wall['state']>, theme: Theme) => (s === 'nova' ? { fill: 'url(#parede-nova)', stroke: theme.mono ? theme.ink : '#2c684c', strokeWidth: 2 } : { fill: theme.room, stroke: theme.mono ? theme.ink : RED, strokeWidth: 2, strokeDasharray: '9 6' });

/** Desenho do forro na planta, tracejado como em um projeto. */
export function SoffitMarks({ faces, theme }: { faces: { room: Room; face: Face }[]; theme: Theme }) {
  return <g data-aux fill="none" stroke={theme.quiet} strokeWidth={1.6} strokeDasharray="7 6" opacity={0.75} pointerEvents="none">{faces.map(({ room, face }) => {
    const s = room.soffit;
    if (!s || room.noCeiling) return null;
    if (s.kind === 'sanca' || s.kind === 'invertida') { const r = shrink(face.inner, s.band); return r && <path key={room.id} d={pathD(r, true)} />; }
    if (s.kind !== 'vigas') return null;
    const axis = (s.turn ?? 0) % 2 ? 'x' : 'y', v = face.inner.map((p) => p[axis]), lo = Math.min(...v), span = Math.max(...v) - lo, n = Math.max(1, Math.round(span / Math.max(30, s.band)) - 1);
    return <path key={room.id} d={Array.from({ length: n }, (_, i) => lo + (span * (i + 1)) / (n + 1)).flatMap((c) => spans(face, axis, c).map(([a, b]) => (axis === 'x' ? `M${c} ${a}V${b}` : `M${a} ${c}H${b}`))).join('')} />;
  })}</g>;
}
/** Janelas, chaminés e outras peças do telhado, vistas por baixo. */
export function RoofMarks({ pieces, theme }: { pieces: RoofExtra[]; theme: Theme }) {
  return <g data-aux fill="none" stroke={theme.mono ? theme.ink : '#a9573f'} strokeWidth={2} strokeDasharray="10 6" pointerEvents="none">{pieces.map((e) => <g key={e.id} transform={`translate(${e.x} ${e.y})`}><rect x={-e.w / 2} y={-e.d / 2} width={e.w} height={e.d} />{e.kind !== 'solar' && <path d={`M${-e.w / 2} ${-e.d / 2}L${e.w / 2} ${e.d / 2}M${e.w / 2} ${-e.d / 2}L${-e.w / 2} ${e.d / 2}`} strokeWidth={1} />}</g>)}</g>;
}

export function AreaShape({ a, theme, on, px, names = true }: { a: Area; theme: Theme; on?: boolean; px: number; names?: boolean }) {
  const def = AREAS[a.kind] ?? AREAS.marca, color = a.color ?? def.color, d = pathD(a.pts, true), c = centerOf(a.pts);
  const line = a.kind === 'lote' || a.kind === 'vao' || a.kind === 'marca';
  const fill = theme.mono ? 'none' : a.kind === 'lote' ? 'none' : a.kind === 'vao' ? '#fff' : a.kind === 'marca' ? color : def.floor && !a.color ? `url(#area-${def.floor})` : soften(color, 0.25);
  return (
    <g>
      <path d={d} fill={fill} fillOpacity={a.kind === 'marca' ? 0.35 : 1} stroke={theme.mono?.stroke ?? (line ? color === '#ffffff' ? theme.ink : color : '#6d7b70')} strokeWidth={a.kind === 'lote' ? 5 : 2} strokeDasharray={line ? '22 12' : undefined} />
      {a.kind === 'vao' && a.pts.length > 3 && <path d={`M${a.pts[0].x} ${a.pts[0].y}L${a.pts[2].x} ${a.pts[2].y}M${a.pts[1].x} ${a.pts[1].y}L${a.pts[3].x} ${a.pts[3].y}`} stroke={theme.quiet} strokeWidth={1} strokeDasharray="8 6" />}
      {a.kind === 'lote' && !!a.setback && (() => { const r = shrink(a.pts, a.setback); return r && <path d={pathD(r, true)} fill="none" stroke={theme.mono?.stroke ?? color} strokeWidth={2.5} strokeDasharray="8 8" opacity={0.8} />; })()}
      {a.dome && [0.12, 0.24].map((k) => { const b = shrink(a.pts, k * Math.min(Math.max(...a.pts.map((p) => p.x)) - Math.min(...a.pts.map((p) => p.x)), Math.max(...a.pts.map((p) => p.y)) - Math.min(...a.pts.map((p) => p.y)))); return b && <path key={k} d={pathD(b, true)} fill="none" stroke={theme.mono?.stroke ?? '#6d7b70'} strokeWidth={1.2} strokeLinejoin="round" />; })}
      {on && <path data-aux d={d} fill={theme.mark} fillOpacity={0.14} stroke={theme.mark} strokeWidth={2 * px} />}
      {names && a.name && <text x={c.x} y={a.kind === 'lote' ? Math.min(...a.pts.map((p) => p.y)) + 16 * px : c.y} textAnchor="middle" fontSize={11.5 * px} fontWeight={600} fill={theme.ink} stroke={theme.room} strokeWidth={3 * px} paintOrder="stroke">{a.name} · {sqm(Math.abs(signedArea(a.pts)))}</text>}
    </g>
  );
}

/** Cor da saída de ar quente. */
export const HOT = '#c8552b';
/** Duto que sobe pelos andares: círculo com a seta do ar. */
export function DuctMark({ p, text, color, theme, px, down }: { p: Pt; text: string; color: string; theme: Theme; px: number; down?: boolean }) {
  const c = theme.mono?.stroke ?? color;
  return <g fill="none" stroke={c}><circle cx={p.x} cy={p.y} r={18} fill={theme.room} strokeWidth={2.4} /><circle cx={p.x} cy={p.y} r={12} strokeWidth={1.2} />
    <path d={down ? `M${p.x} ${p.y - 9}V${p.y + 8}m-6 -6l6 6l6 -6` : `M${p.x} ${p.y + 9}V${p.y - 8}m-6 6l6 -6l6 6`} strokeWidth={2.2} strokeLinejoin="round" />
    <text x={p.x} y={p.y + Math.max(34, 24 * px)} textAnchor="middle" fontSize={11 * px} fontWeight={600} fill={c} stroke={theme.room} strokeWidth={3 * px} paintOrder="stroke">{text}</text></g>;
}

/** Poço canadense na planta: entrada de ar lá fora, tubo enterrado, caixa de condensado e ponto no cômodo. */
function EarthTube({ l, theme, on, px, vent }: { l: Line; theme: Theme; on?: boolean; px: number; vent?: Pt | null }) {
  const color = theme.mono?.stroke ?? (on ? theme.mark : l.color), d = pathD(l.pts), a = l.pts[0], z = l.pts.at(-1)!, box = along(l.pts, 0.8), wide = Math.max(l.w * (l.tubes ?? 1), 10);
  const u = l.pts.length > 1 ? unit(l.pts.at(-2)!, z) : { x: 1, y: 0 }, turn = (Math.atan2(u.y, u.x) * 180) / Math.PI;
  const tag = (p: Pt, dy: number, s: string) => <text x={p.x} y={p.y + dy} textAnchor="middle" fontSize={11 * px} fontWeight={600} fill={color} stroke={theme.room} strokeWidth={3 * px} paintOrder="stroke">{s}</text>;
  return (
    <g fill="none" stroke={color} strokeLinejoin="round">
      <path d={d} strokeWidth={wide + 8} opacity={on ? 0.35 : 0.18} />
      <path d={d} strokeWidth={2.4} strokeDasharray="16 9" />
      {[0.3, 0.55].map((k) => { const p = along(l.pts, k), q = along(l.pts, k + 0.02), v = unit(p, q); return <path key={k} strokeWidth={2.6} d={`M${p.x - v.x * 12 - v.y * 9} ${p.y - v.y * 12 + v.x * 9}L${p.x} ${p.y}L${p.x - v.x * 12 + v.y * 9} ${p.y - v.y * 12 - v.x * 9}`} />; })}
      <circle cx={a.x} cy={a.y} r={22} fill={theme.room} strokeWidth={2.4} /><path d={`M${a.x} ${a.y - 13}V${a.y + 11}m-8 -8l8 8l8 -8`} strokeWidth={2.4} />
      <rect x={box.x - 15} y={box.y - 15} width={30} height={30} fill={theme.room} strokeWidth={2} /><path d={`M${box.x - 15} ${box.y - 15}l30 30m0 -30l-30 30`} strokeWidth={1.2} />
      <g transform={`translate(${z.x} ${z.y}) rotate(${turn - 90})`}><rect x={-25} y={-13} width={50} height={26} fill={theme.room} strokeWidth={2.4} /><path d="M-17 -5H17M-17 0H17M-17 5H17M-12 18v14m-4 -5l4 5l4 -5M12 18v14m-4 -5l4 5l4 -5" strokeWidth={1.6} /></g>
      <g stroke="none">{tag(a, -Math.max(28, 17 * px), l.high ? 'Entrada de ar, acima do telhado' : 'Entrada de ar')}{tag(z, Math.max(46, 25 * px), 'Ponto canadense')}{tag(along(l.pts, 0.45), -14 * px - wide / 2, `Ø ${Math.round(l.w)} cm, a ${meters(l.h)}`)}</g>
      {vent && <DuctMark p={vent} text="Saída de ar" color={on ? theme.mark : HOT} theme={theme} px={px} />}
    </g>
  );
}

export function LineShape({ l, theme, on, px, vent }: { l: Line; theme: Theme; on?: boolean; px: number; vent?: Pt | null }) {
  if (l.kind === 'canadense') return <EarthTube l={l} theme={theme} on={on} px={px} vent={vent} />;
  const color = theme.mono?.stroke ?? l.color, d = pathD(l.pts), solid = l.kind === 'muro' || l.kind === 'cercaViva';
  return (
    <g fill="none" strokeLinejoin={l.kind === 'cercaViva' ? 'round' : 'miter'} strokeLinecap={l.kind === 'cercaViva' ? 'round' : 'butt'}>
      {on && <path data-aux d={d} stroke={theme.mark} strokeWidth={l.w + 8 * px} opacity={0.35} />}
      <path d={d} stroke={color} strokeWidth={solid ? l.w : l.kind === 'linha' || l.kind === 'tracejada' || l.kind === 'seta' ? l.w : 2.5} strokeDasharray={l.kind === 'tracejada' ? '14 9' : undefined} />
      {l.kind === 'seta' && l.pts.length > 1 && (() => { const p = l.pts.at(-1)!, u = unit(l.pts.at(-2)!, p), s = 10 + l.w * 3; return <path d={`M${p.x + u.x * s * 0.4} ${p.y + u.y * s * 0.4}L${p.x - u.x * s - u.y * s * 0.5} ${p.y - u.y * s + u.x * s * 0.5}L${p.x - u.x * s + u.y * s * 0.5} ${p.y - u.y * s - u.x * s * 0.5}Z`} fill={color} />; })()}
      {(l.kind === 'cerca' || l.kind === 'guardaCorpo') && <path d={d} stroke={color} strokeWidth={9} strokeDasharray={l.kind === 'cerca' ? '3 27' : '4 86'} />}
    </g>
  );
}

export const dimEnds = (d: Dim) => {
  const u = unit(d.a, d.b), n = { x: -u.y, y: u.x };
  return { u, n, p: { x: d.a.x + n.x * d.off, y: d.a.y + n.y * d.off }, q: { x: d.b.x + n.x * d.off, y: d.b.y + n.y * d.off } };
};
export function DimShape({ d, theme, on, px, color }: { d: Dim; theme: Theme; on?: boolean; px: number; color?: string }) {
  const { u, p, q } = dimEnds(d), col = on ? theme.mark : color ?? theme.quiet, m = lerp(p, q, 0.5);
  let deg = (Math.atan2(u.y, u.x) * 180) / Math.PI;
  if (deg > 90.1 || deg <= -89.9) deg += 180;
  const tick = 5 * px;
  return (
    <g stroke={col} strokeWidth={1.3 * px} fill="none">
      <path d={`M${d.a.x} ${d.a.y}L${p.x} ${p.y}M${d.b.x} ${d.b.y}L${q.x} ${q.y}`} opacity={0.5} />
      <path d={`M${p.x} ${p.y}L${q.x} ${q.y}M${p.x - (u.x - u.y) * tick} ${p.y - (u.y + u.x) * tick}L${p.x + (u.x - u.y) * tick} ${p.y + (u.y + u.x) * tick}M${q.x - (u.x - u.y) * tick} ${q.y - (u.y + u.x) * tick}L${q.x + (u.x - u.y) * tick} ${q.y + (u.y + u.x) * tick}`} />
      <text transform={`translate(${m.x} ${m.y}) rotate(${deg})`} y={-4 * px} textAnchor="middle" fontSize={12 * px} fontWeight={600} fill={col} stroke={theme.paper} strokeWidth={3.5 * px} paintOrder="stroke">{meters(dist(d.a, d.b))}</text>
    </g>
  );
}

export function LabelShape({ l, theme, on, px }: { l: Label; theme: Theme; on?: boolean; px: number }) {
  const rows = (l.text || 'Texto').split('\n'), w = Math.max(...rows.map((r) => r.length)) * l.size * 0.56 + 12;
  return (
    <g transform={`translate(${l.x} ${l.y}) rotate(${l.rot})`}>
      {on && <rect data-aux x={-w / 2} y={-l.size} width={w} height={rows.length * l.size * 1.2 + l.size * 0.4} fill={theme.mark} fillOpacity={0.12} stroke={theme.mark} strokeWidth={1.5 * px} />}
      {rows.map((r, i) => <text key={i} textAnchor="middle" y={i * l.size * 1.2} fontSize={l.size} fontWeight={600} fill={theme.mono ? theme.ink : l.color}>{r}</text>)}
    </g>
  );
}

/** Notas são lembretes: não saem nas imagens nem na impressão. */
export function NotePins({ floor, sel, px }: { floor: Floor; sel: Selection; px: number }) {
  return <g data-aux>{floor.notes?.map((n, i) => (
    <g key={n.id} transform={`translate(${n.x} ${n.y}) scale(${px})`} opacity={n.done ? 0.55 : 1}>
      <path d="M0 0L-7 -10A13 13 0 1 1 7 -10Z" fill={n.done ? '#4f7f4a' : '#f2b632'} stroke={sel?.id === n.id ? RED : '#1d3a30'} strokeWidth={sel?.id === n.id ? 3 : 1.4} />
      <text y={-16} textAnchor="middle" fontSize={13} fontWeight={700} fill={n.done ? '#fff' : '#1d3a30'}>{n.done ? '✓' : i + 1}</text>{n.img && <circle cx={11} cy={-31} r={5} fill="#2c684c" stroke="#fff" strokeWidth={1.4} />}
    </g>))}</g>;
}

export function Compass({ x, y, north, px, theme }: { x: number; y: number; north: number; px: number; theme: Theme }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${px}) rotate(${north})`}>
      <circle r={17} fill={theme.paper} stroke={theme.ink} strokeWidth={1.4} />
      <path d="M0 -13L5 6L0 2L-5 6Z" fill={theme.ink} /><text y={-20} textAnchor="middle" fontSize={11} fontWeight={700} fill={theme.ink}>N</text>
    </g>
  );
}

export function AreaPatterns({ areas }: { areas: Area[] }) {
  return <>{[...new Set(areas.map((a) => AREAS[a.kind]?.floor).filter((f) => !!f))].map((f) => (
    <pattern key={f} id={`area-${f}`} width={240} height={240} patternUnits="userSpaceOnUse"><image href={floorUrl(f!)} width={240} height={240} opacity={0.75} /></pattern>
  ))}</>;
}

export const newLine = (pts: Pt[], kind: LineKind): Omit<Line, 'id'> => ({ pts, kind, color: LINES[kind].color, w: LINES[kind].w, h: LINES[kind].h });

/** O que está sob o toque, entre as camadas extras. Áreas só pela borda quando `edge`. */
export function hitExtra(f: Floor, p: Pt, pad: number, off: (l: string) => boolean): Selection {
  const n = !off('notas') && f.notes?.find((k) => Math.hypot(k.x - p.x, k.y - pad * 1.3 - p.y) < pad * 1.6);
  if (n) return { type: 'note', id: n.id };
  const l = !off('textos') && f.labels?.find((k) => Math.abs(k.x - p.x) < Math.max(pad, (k.text.length * k.size) / 3.6) && Math.abs(k.y - k.size * 0.3 - p.y) < Math.max(pad, k.size));
  if (l) return { type: 'label', id: l.id };
  const d = !off('cotas') && f.dims?.find((k) => { const e = dimEnds(k); return onto(p, e.p, e.q).d < pad; });
  if (d) return { type: 'dim', id: d.id };
  if (off('externo')) return null;
  const s = f.lines?.find((k) => k.pts.slice(1).some((b, i) => onto(p, k.pts[i], b).d < pad + k.w / 2));
  return s ? { type: 'line', id: s.id } : null;
}
export function hitArea(f: Floor, p: Pt, pad: number, edge: boolean): Selection {
  const a = [...(f.areas ?? [])].reverse().find((k) => k.pts.some((q, i) => onto(p, q, k.pts[(i + 1) % k.pts.length]).d < pad) || (!edge && k.kind !== 'lote' && inside(p, k.pts)));
  return a ? { type: 'area', id: a.id } : null;
}
