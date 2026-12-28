import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Floor, Item, Opening, Pt, Wall } from '../model/types';
import {
  addWall, clampOpening, dist, inside, lerp, movePoints, nearestWall, onBody, project as onto, roomFaces, same, snapItemToWall, snapPoint, unit, wallLen, wallShape, type Snap,
} from '../model/geometry';
import { dragSide, moveRoom, roomSides, snapMove, type Side } from '../model/edit';
import { itemDef } from '../model/catalog';
import { newOpening } from '../model/templates';
import { floorUrl, TILE_CM } from '../model/textures';
import { beginGesture, currentFloor, editFloor, editFrom, endGesture, select, setTool, useEditor, useFloor } from '../store';
import { meters, sqm } from '../ui/format';
import { ItemSymbol } from './ItemSymbol';

const INK = '#1b2733', BLUE = '#1f4fbf', RED = '#b3372f', PAPER = '#f1f4f6';
const THICK = 15;
interface View { x: number; y: number; k: number }
const pts = (p: Pt[]) => p.map((q) => `${q.x},${q.y}`).join(' ');
const pathOf = (loops: Pt[][]) => loops.map((l) => `M${l.map((p) => `${p.x} ${p.y}`).join('L')}Z`).join('');

type Drag =
  | { kind: 'pan'; view: View; tap: () => void }
  | { kind: 'item'; id: string; off: Pt }
  | { kind: 'turn'; id: string }
  | { kind: 'corner'; at: Pt }
  | { kind: 'side'; base: Floor; side: Side; from: Pt; tap: () => void; done?: () => void }
  | { kind: 'room'; base: Floor; id: string; from: Pt; fits: boolean; tap: () => void }
  | { kind: 'opening'; id: string }
  | { kind: 'draw' };

export function floorBounds(floor: Floor) {
  const p = [...floor.walls.flatMap((w) => [w.a, w.b]), ...floor.items.flatMap((i) => [{ x: i.x - i.w / 2, y: i.y - i.d / 2 }, { x: i.x + i.w / 2, y: i.y + i.d / 2 }])];
  if (!p.length) return { x0: -100, y0: -100, x1: 700, y1: 600 };
  return { x0: Math.min(...p.map((q) => q.x)), y0: Math.min(...p.map((q) => q.y)), x1: Math.max(...p.map((q) => q.x)), y1: Math.max(...p.map((q) => q.y)) };
}

function OpeningSymbol({ o, wall, on }: { o: Opening; wall: Wall; on: boolean }) {
  const c = lerp(wall.a, wall.b, o.t), d = unit(wall.a, wall.b);
  const deg = (Math.atan2(d.y, d.x) * 180) / Math.PI;
  const w = o.width, h = wall.thickness / 2, col = on ? BLUE : INK;
  const leaf = (len: number) => <><path d={`M0 0V${-len}`} strokeWidth={4} /><path d={`M0 ${-len}A${len} ${len} 0 0 1 ${len} 0`} strokeWidth={1.2} /></>;
  return (
    <g transform={`translate(${c.x} ${c.y}) rotate(${deg})`} fill="none" stroke={col}>
      <rect x={-w / 2} y={-h - 0.6} width={w} height={2 * h + 1.2} fill={on ? '#dbe5fa' : '#fff'} stroke="none" />
      <path d={`M${-w / 2} ${-h}V${h}M${w / 2} ${-h}V${h}`} strokeWidth={2} />
      <g transform={`scale(${o.flipHinge ? -1 : 1} ${o.flipSide ? -1 : 1})`}>
        {o.kind === 'porta' && <g transform={`translate(${-w / 2} ${-h})`}>{leaf(w)}</g>}
        {o.kind === 'portaDupla' && <><g transform={`translate(${-w / 2} ${-h})`}>{leaf(w / 2)}</g><g transform={`translate(${w / 2} ${-h}) scale(-1 1)`}>{leaf(w / 2)}</g></>}
        {o.kind === 'correr' && <path d={`M${-w / 2} ${-h * 0.35}H${w * 0.05}M${-w * 0.05} ${h * 0.35}H${w / 2}`} strokeWidth={3} />}
        {o.kind === 'garagem' && <path d={`M${-w / 2} 0H${w / 2}`} strokeWidth={3} strokeDasharray="14 7" />}
        {o.kind === 'vao' && <path d={`M${-w / 2} ${-h}H${w / 2}M${-w / 2} ${h}H${w / 2}`} strokeWidth={1} strokeDasharray="6 5" />}
        {(o.kind === 'janela' || o.kind === 'basculante') && <path d={`M${-w / 2} ${-h}H${w / 2}M${-w / 2} 0H${w / 2}M${-w / 2} ${h}H${w / 2}`} strokeWidth={1.6} />}
      </g>
    </g>
  );
}

function inItem(p: Pt, i: Item, pad: number) {
  const r = (-i.rot * Math.PI) / 180, dx = p.x - i.x, dy = p.y - i.y;
  const x = dx * Math.cos(r) - dy * Math.sin(r), y = dx * Math.sin(r) + dy * Math.cos(r);
  return Math.abs(x) <= Math.max(i.w / 2, pad) && Math.abs(y) <= Math.max(i.d / 2, pad);
}

export function Plan2D() {
  const floor = useFloor();
  const below = useEditor((s) => { const i = s.project!.floors.findIndex((f) => f.id === currentFloor(s).id); return i > 0 ? s.project!.floors[i - 1] : null; });
  const { tool, selection, openingKind } = useEditor();
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View | null>(null);
  const [draft, setDraft] = useState<{ from: Pt | null; at: Snap | null }>({ from: null, at: null });
  const [guides, setGuides] = useState<[Pt, Pt][]>([]);
  const [blocked, setBlocked] = useState(false);
  const [hover, setHover] = useState<Pt | null>(null);
  const touches = useRef(new Map<number, Pt>());
  const drag = useRef<Drag | null>(null);
  const moved = useRef(false);
  const start = useRef<Pt>({ x: 0, y: 0 });
  const pinch = useRef<{ d: number; mid: Pt; view: View } | null>(null);

  useLayoutEffect(() => {
    const el = svg.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = () => {
    if (!size.w) return;
    const b = floorBounds(below && !floor.walls.length ? below : currentFloor(useEditor.getState()));
    const m = Math.min(90, size.w * 0.13);
    const k = Math.min(2, (size.w - 2 * m) / (b.x1 - b.x0 || 1), (size.h - 2 * m) / (b.y1 - b.y0 || 1));
    setView({ k, x: (b.x0 + b.x1) / 2 - size.w / 2 / k, y: (b.y0 + b.y1) / 2 - size.h / 2 / k });
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useEffect(() => { fitRef.current(); }, [size.w > 0, floor.id]);
  useEffect(() => {
    const again = () => fitRef.current();
    addEventListener('homedream:enquadrar', again);
    return () => removeEventListener('homedream:enquadrar', again);
  }, []);
  useEffect(() => { setDraft({ from: null, at: null }); setHover(null); }, [tool, floor.id]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (draft.from) setDraft({ from: null, at: null }); else { setTool('mover'); }
    };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [draft.from]);

  const faces = useMemo(() => roomFaces(floor), [floor.walls, floor.rooms]);
  // Ao abrir um painel a área muda de tamanho: mantém no meio o que estava no meio.
  const oldSize = useRef(size);
  useLayoutEffect(() => {
    const o = oldSize.current;
    oldSize.current = size;
    // No meio de um arraste não mexe, para a planta não fugir do cursor.
    if (!o.w || !size.w || drag.current) return;
    const face = selection?.type === 'room' ? faces.find((f) => f.room.id === selection.id)?.face : undefined;
    const wall = selection?.type === 'wall' ? floor.walls.find((w) => w.id === selection.id) : undefined;
    const seen = face?.poly ?? (wall ? [wall.a, wall.b] : []);
    setView((q) => {
      if (!q) return q;
      const next = { ...q, x: q.x + (o.w - size.w) / 2 / q.k, y: q.y + (o.h - size.h) / 2 / q.k };
      // O painel não pode cobrir as alças do que acabou de ser escolhido.
      for (const [c, room] of [['x', size.w], ['y', size.h]] as const) if (seen.length) {
        const m = 40 / q.k, lo = Math.min(...seen.map((p) => p[c])) - m, hi = Math.max(...seen.map((p) => p[c])) + m, span = room / q.k;
        if (hi - lo <= span) next[c] = Math.min(lo, Math.max(hi - span, next[c]));
      }
      return next;
    });
  }, [size]);

  const v = view ?? { x: 0, y: 0, k: 1 };
  useEffect(() => { if (view) useEditor.setState({ center: { x: v.x + size.w / 2 / v.k, y: v.y + size.h / 2 / v.k } }); }, [view, size]);

  // Zoom da roda do mouse: precisa de um ouvinte não passivo.
  useEffect(() => {
    const el = svg.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
      setView((o) => {
        if (!o) return o;
        const k = Math.max(0.08, Math.min(6, o.k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))));
        return { k, x: o.x + sx / o.k - sx / k, y: o.y + sy / o.k - sy / k };
      });
    };
    // Sem isto, o navegador pode ignorar o primeiro toque num botão logo depois de um arraste rápido.
    const hold = (e: TouchEvent) => e.preventDefault();
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('touchstart', hold, { passive: false });
    return () => { el.removeEventListener('wheel', wheel); el.removeEventListener('touchstart', hold); };
  }, []);

  const shapes = useMemo(() => floor.walls.map((w) => ({ w, s: wallShape(w, floor.walls) })), [floor.walls]);
  const items = useMemo(() => [...floor.items].sort((a, b) => Number(!!itemDef(b.type).under) - Number(!!itemDef(a.type).under) || (a.elev + a.h) - (b.elev + b.h)), [floor.items]);

  const local = (e: { clientX: number; clientY: number }): Pt => { const r = svg.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const world = (s: Pt): Pt => ({ x: v.x + s.x / v.k, y: v.y + s.y / v.k });
  const px = (n: number) => n / v.k;

  const selItem = selection?.type === 'item' ? floor.items.find((i) => i.id === selection.id) : undefined;
  const selWall = selection?.type === 'wall' ? floor.walls.find((w) => w.id === selection.id) : undefined;
  const selFace = selection?.type === 'room' ? faces.find((f) => f.room.id === selection.id)?.face : undefined;
  /** Lados que podem ser arrastados, com a alça no meio de cada um. */
  const sides: Side[] = selFace ? roomSides(selFace).filter((s) => dist(s.a, s.b) * v.k > 34) : selWall ? [selWall] : [];
  /** Medidas do cômodo escolhido, por fora e sem repetir lados iguais. */
  const measured = selFace ? sides.map((q) => {
    const d = unit(q.a, q.b), m = lerp(q.a, q.b, 0.5), k = px(Math.abs(d.x) > 0.7 ? 28 : 44);
    const at = { x: m.x + d.y * k, y: m.y - d.x * k };
    const sx = (at.x - v.x) * v.k, sy = (at.y - v.y) * v.k;
    const seen = sx > 28 && sx < size.w - 28 && sy > 12 && sy < size.h - 12;
    return { at, d, l: dist(q.a, q.b), rank: (seen ? 2 : 0) + (faces.some(({ face }) => inside(at, face.poly)) ? 0 : 1) };
  }).sort((p, q) => q.rank - p.rank)
    .filter((q, i, all) => !all.slice(0, i).some((o) => Math.abs(o.l - q.l) < 0.5 && Math.abs(o.d.x * q.d.y - o.d.y * q.d.x) < 0.05)) : [];
  const handleAt = (i: Item): Pt => {
    const r = (i.rot * Math.PI) / 180, l = i.d / 2 + px(30);
    return { x: i.x - Math.sin(r) * l, y: i.y + Math.cos(r) * l };
  };

  function pick(p: Pt, touch: boolean) {
    const pad = px(touch ? 14 : 7);
    // Um toque em cima da parede vale para ela, mesmo com um móvel encostado.
    const onWall = nearestWall(p, floor.walls, px(4));
    const it = [...items].reverse().find((i) => inItem(p, i, onWall ? 0 : pad));
    if (it && !itemDef(it.type).under) return { type: 'item' as const, id: it.id };
    const op = floor.openings.find((o) => {
      const w = floor.walls.find((k) => k.id === o.wallId);
      return w && dist(p, lerp(w.a, w.b, o.t)) < Math.max(o.width / 2, pad) && onto(p, w.a, w.b).d < w.thickness / 2 + pad;
    });
    if (op) return { type: 'opening' as const, id: op.id };
    const wl = nearestWall(p, floor.walls, pad * 0.8);
    if (wl) return { type: 'wall' as const, id: wl.wall.id };
    if (it) return { type: 'item' as const, id: it.id };
    const path = svg.current!.querySelectorAll<SVGPathElement>('[data-room]');
    for (const el of path) if (el.isPointInFill(new DOMPoint(p.x, p.y))) return { type: 'room' as const, id: el.dataset.room! };
    return null;
  }

  const snapDraw = (p: Pt, from: Pt | null, touch: boolean) => {
    const axisFrom = tool === 'parede' ? from : null;
    return snapPoint(p, floor.walls, px(touch ? 18 : 11), axisFrom);
  };

  function down(e: React.PointerEvent) {
    if (e.button === 1) e.preventDefault();
    svg.current!.setPointerCapture(e.pointerId);
    const s = local(e), p = world(s), touch = e.pointerType !== 'mouse';
    touches.current.set(e.pointerId, s);
    if (touches.current.size === 2) {
      // Segundo dedo: abandona o que estava fazendo e passa a dar zoom.
      endGesture(true);
      setBlocked(false);
      drag.current = null;
      setDraft((d) => ({ from: d.from && moved.current ? null : d.from, at: null }));
      setGuides([]);
      const [a, b] = [...touches.current.values()];
      pinch.current = { d: dist(a, b), mid: lerp(a, b, 0.5), view: v };
      return;
    }
    if (touches.current.size > 2) return;
    moved.current = false;
    start.current = s;
    const pan = (tap: () => void) => { drag.current = { kind: 'pan', view: v, tap }; };
    if (e.button === 1 || e.button === 2) return pan(() => {});

    if (tool === 'comodo' || tool === 'parede') {
      const at = snapDraw(p, draft.from, touch);
      drag.current = { kind: 'draw' };
      setDraft((d) => ({ from: d.from ?? at.p, at }));
      return;
    }
    if (tool === 'abertura') return pan(() => placeOpening(p));

    if (selItem && dist(p, handleAt(selItem)) < px(touch ? 24 : 13)) { drag.current = { kind: 'turn', id: selItem.id }; beginGesture(); return; }
    if (selWall) for (const c of [selWall.a, selWall.b]) if (dist(p, c) < px(touch ? 22 : 11)) { drag.current = { kind: 'corner', at: { ...c } }; beginGesture(); return; }
    const hit = pick(p, touch);
    const tap = () => select(hit);
    const grip = sides.find((q) => dist(p, lerp(q.a, q.b, 0.5)) < px(touch ? 24 : 14))
      ?? (selFace && hit?.type !== 'opening' ? sides.find((q) => onto(p, q.a, q.b).d < THICK / 2 + px(touch ? 11 : 5)) : undefined);
    if (grip) { drag.current = { kind: 'side', base: floor, side: grip, from: p, tap }; beginGesture(); return; }
    const chosen = hit && selection?.id === hit.id;
    if (selItem && inItem(p, selItem, px(touch ? 22 : 8)) || (hit?.type === 'item' && !touch)) {
      const it = selItem && inItem(p, selItem, px(touch ? 22 : 8)) ? selItem : floor.items.find((i) => i.id === hit!.id)!;
      drag.current = { kind: 'item', id: it.id, off: { x: it.x - p.x, y: it.y - p.y } };
      select({ type: 'item', id: it.id });
      beginGesture();
      return;
    }
    if (hit?.type === 'opening' && (chosen || !touch)) { select(hit); drag.current = { kind: 'opening', id: hit.id }; beginGesture(); return; }
    if (hit?.type === 'wall' && (chosen || !touch)) {
      // Só escolhe ao soltar: o painel que se abre não pode cobrir a parede durante o arraste.
      drag.current = { kind: 'side', base: floor, side: floor.walls.find((k) => k.id === hit.id)!, from: p, tap, done: tap };
      beginGesture();
      return;
    }
    if (selFace && selection && hit?.type !== 'wall' && hit?.type !== 'opening' && inside(p, selFace.poly)) {
      drag.current = { kind: 'room', base: floor, id: selection.id, from: p, fits: true, tap };
      beginGesture();
      return;
    }
    pan(() => select(hit));
  }

  function move(e: React.PointerEvent) {
    const s = local(e), p = world(s), touch = e.pointerType !== 'mouse';
    if (!touches.current.has(e.pointerId)) {
      if (!touch && (tool === 'parede' || tool === 'comodo')) setDraft((d) => ({ ...d, at: snapDraw(p, d.from, false) }));
      if (!touch && tool === 'abertura') setHover(p);
      return;
    }
    touches.current.set(e.pointerId, s);
    if (pinch.current && touches.current.size >= 2) {
      const [a, b] = [...touches.current.values()], o = pinch.current;
      const k = Math.max(0.08, Math.min(6, (o.view.k * dist(a, b)) / (o.d || 1))), mid = lerp(a, b, 0.5);
      setView({ k, x: o.view.x + o.mid.x / o.view.k - mid.x / k, y: o.view.y + o.mid.y / o.view.k - mid.y / k });
      return;
    }
    if (!moved.current && dist(s, start.current) < (touch ? 9 : 4)) return;
    moved.current = true;
    const g = drag.current;
    if (!g) return;
    const tol = px(touch ? 14 : 9);
    if (g.kind === 'pan') setView({ ...g.view, x: g.view.x - (s.x - start.current.x) / v.k, y: g.view.y - (s.y - start.current.y) / v.k });
    if (g.kind === 'draw') setDraft((d) => ({ ...d, at: snapDraw(p, d.from, touch) }));
    if (g.kind === 'item') editFloor((f) => {
      const it = f.items.find((i) => i.id === g.id);
      if (!it) return;
      const to = { x: p.x + g.off.x, y: p.y + g.off.y };
      const wall = itemDef(it.type).wall && !e.altKey ? snapItemToWall(to, it.d, f.walls) : null;
      if (wall) { it.x = wall.x; it.y = wall.y; it.rot = wall.rot; } else { it.x = Math.round(to.x); it.y = Math.round(to.y); }
    });
    if (g.kind === 'turn') editFloor((f) => {
      const it = f.items.find((i) => i.id === g.id);
      if (!it) return;
      const raw = (Math.atan2(-(p.x - it.x), p.y - it.y) * 180) / Math.PI;
      const near = Math.round(raw / 45) * 45;
      it.rot = (Math.round(Math.abs(raw - near) < 7 ? near : raw) + 360) % 360;
    });
    if (g.kind === 'corner') {
      const f0 = currentFloor(useEditor.getState());
      const wall = f0.walls.find((w) => same(w.a, g.at) || same(w.b, g.at));
      const other = selWall && (same(selWall.a, g.at) ? selWall.b : selWall.a);
      const skip = [g.at];
      const sn = snapPoint(p, f0.walls.filter((w) => !same(w.a, g.at) && !same(w.b, g.at)).concat(other ? [{ id: '', a: other, b: other, thickness: 0 }] : []), tol, null, skip);
      if (!wall || same(sn.p, g.at) || (other && dist(sn.p, other) < 20)) return;
      setGuides(sn.guides);
      editFloor((f) => movePoints(f, [{ from: g.at, to: sn.p }]), true);
      g.at = { ...sn.p };
    }
    if (g.kind === 'side') {
      const { a, b } = g.side, d = unit(a, b), n = { x: -d.y, y: d.x };
      const along = (c: Pt) => (c.x - a.x) * n.x + (c.y - a.y) * n.y;
      const raw = (p.x - g.from.x) * n.x + (p.y - g.from.y) * n.y;
      let off = Math.round(raw / 5) * 5, best = tol * 0.7;
      const nx: [Pt, Pt][] = [];
      for (const w of g.base.walls) for (const c of [w.a, w.b]) {
        const k = along(c);
        if (Math.abs(k) > 1 && Math.abs(k - raw) < best) { best = Math.abs(k - raw); off = k; nx[0] = [c, { x: a.x + n.x * k, y: a.y + n.y * k }]; }
      }
      let went = 0;
      editFrom(g.base, (f) => { went = off ? dragSide(f, a, b, off) : 0; });
      setGuides(Math.abs(went - off) < 0.1 ? nx : []);
    }
    if (g.kind === 'room') {
      const face = roomFaces(g.base).find((k) => k.room.id === g.id)?.face;
      if (!face) return;
      const to = snapMove(g.base, face, { x: p.x - g.from.x, y: p.y - g.from.y }, tol * 0.7);
      editFrom(g.base, (f) => { g.fits = moveRoom(f, g.id, to.by); });
      setGuides(g.fits ? to.guides : []);
      setBlocked(!g.fits);
    }
    if (g.kind === 'opening') {
      const near = nearestWall(p, floor.walls, px(60));
      if (near) editFloor((f) => {
        const o = f.openings.find((k) => k.id === g.id);
        if (!o) return;
        o.wallId = near.wall.id; o.t = near.t;
        const l = wallLen(near.wall);
        o.t = Math.round((o.t * l) / 5) * 5 / l;
        clampOpening(o, near.wall);
      });
    }
  }

  function up(e: React.PointerEvent) {
    const had = touches.current.delete(e.pointerId);
    if (pinch.current) { if (touches.current.size === 0) pinch.current = null; drag.current = null; return; }
    if (!had) return;
    const g = drag.current;
    drag.current = null;
    setGuides([]);
    if (e.type === 'pointercancel') { endGesture(true); setBlocked(false); setDraft({ from: null, at: null }); return; }
    if (g?.kind === 'pan' && !moved.current) g.tap();
    if ((g?.kind === 'side' || g?.kind === 'room') && !moved.current) g.tap();
    if (g?.kind === 'side' && moved.current) g.done?.();
    setBlocked(false);
    if (g?.kind === 'room' && !g.fits) { endGesture(true); return; }
    if (g?.kind === 'draw') finishDraw(e.pointerType !== 'mouse');
    endGesture();
  }

  function finishDraw(touch: boolean) {
    const { from, at } = draft;
    if (!from || !at || dist(from, at.p) < 10) { setDraft({ from: from ?? null, at: touch ? null : at }); return; }
    if (tool === 'comodo') {
      const a = from, c = at.p;
      if (Math.abs(a.x - c.x) < 40 || Math.abs(a.y - c.y) < 40) { if (moved.current) setDraft({ from: null, at: null }); return; }
      const q = [a, { x: c.x, y: a.y }, c, { x: a.x, y: c.y }];
      editFloor((f) => q.forEach((p, i) => addWall(f, p, q[(i + 1) % 4], THICK)), true);
      setDraft({ from: null, at: null });
      setTool('mover');
      return;
    }
    const closes = floor.walls.some((w) => same(w.a, at.p) || same(w.b, at.p) || onBody(at.p, w));
    editFloor((f) => { addWall(f, from, at.p, THICK); }, true);
    setDraft({ from: closes ? null : at.p, at: null });
  }

  function placeOpening(p: Pt) {
    const near = nearestWall(p, floor.walls, px(34));
    if (!near) return;
    const o = newOpening(openingKind, near.wall.id, near.t);
    o.width = Math.min(o.width, Math.max(40, wallLen(near.wall) - 20));
    clampOpening(o, near.wall);
    editFloor((f) => { f.openings.push(o); });
    setTool('mover');
    select({ type: 'opening', id: o.id });
  }

  const step = v.k > 0.55 ? 50 : 100;
  const fs = px(12);
  const ghost = tool === 'abertura' && hover ? nearestWall(hover, floor.walls, px(34)) : null;
  const label = (at: Pt, text: string, on = false) => {
    const w = px(text.length * 6.6 + 12);
    return <g transform={`translate(${at.x} ${at.y})`}><rect x={-w / 2} y={-px(10)} width={w} height={px(20)} rx={px(5)} fill={on ? BLUE : '#fff'} opacity={on ? 1 : 0.92} /><text textAnchor="middle" y={px(4.3)} fontSize={fs} fontWeight={600} fill={on ? '#fff' : INK}>{text}</text></g>;
  };

  return (
    <svg ref={svg} className={`plan tool-${tool}`} role="application" aria-label="Planta do andar" data-plan
      viewBox={size.w ? `${v.x} ${v.y} ${size.w / v.k} ${size.h / v.k}` : undefined}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}
      fontFamily="'Archivo Variable', Arial, sans-serif">
      <defs>
        <pattern id="g1" width={step} height={step} patternUnits="userSpaceOnUse"><path d={`M${step} 0H0V${step}`} fill="none" stroke="#dce3e8" strokeWidth={px(1)} /></pattern>
        <pattern id="g5" width={step * 5} height={step * 5} patternUnits="userSpaceOnUse"><path d={`M${step * 5} 0H0V${step * 5}`} fill="none" stroke="#c5d0d8" strokeWidth={px(1)} /></pattern>
        {[...new Set(faces.map((f) => f.room.floor))].map((m) => (
          <pattern key={m} id={`piso-${m}`} width={TILE_CM} height={TILE_CM} patternUnits="userSpaceOnUse"><image href={floorUrl(m)} width={TILE_CM} height={TILE_CM} opacity={0.62} /></pattern>
        ))}
      </defs>
      {size.w > 0 && view && <>
        <g data-aux>
          <rect x={v.x} y={v.y} width={size.w / v.k} height={size.h / v.k} fill={PAPER} />
          <rect x={v.x} y={v.y} width={size.w / v.k} height={size.h / v.k} fill="url(#g1)" />
          <rect x={v.x} y={v.y} width={size.w / v.k} height={size.h / v.k} fill="url(#g5)" />
          {below?.walls.map((w) => <polygon key={w.id} points={pts(wallShape(w, below.walls).poly)} fill="#c9d3da" />)}
        </g>
        {faces.map(({ room, face }) => (
          <g key={room.id}>
            <path d={pathOf([face.poly, ...face.holes])} fillRule="evenodd" fill="#fff" data-room={room.id} />
            <path d={pathOf([face.poly, ...face.holes])} fillRule="evenodd" fill={`url(#piso-${room.floor})`} />
            {selection?.id === room.id && <path data-aux d={pathOf([face.poly, ...face.holes])} fillRule="evenodd" fill={blocked ? RED : BLUE} opacity={blocked ? 0.35 : 0.16} />}
          </g>
        ))}
        {items.map((i) => <ItemSymbol key={i.id} item={i} />)}
        <g fill={INK} stroke={INK} strokeWidth={0.6} strokeLinejoin="round">
          {shapes.map(({ w, s }) => <polygon key={w.id} points={pts(s.poly)} {...(selWall?.id === w.id ? { fill: BLUE, stroke: BLUE } : {})} />)}
        </g>
        {floor.openings.map((o) => { const w = floor.walls.find((k) => k.id === o.wallId); return w && <OpeningSymbol key={o.id} o={o} wall={w} on={selection?.id === o.id} />; })}
        {ghost && <g opacity={0.6} data-aux><OpeningSymbol on o={{ ...newOpening(openingKind, ghost.wall.id, ghost.t), id: 'g' }} wall={ghost.wall} /></g>}
        {faces.map(({ room, face }) => {
          const xs = face.poly.map((p) => p.x);
          const room4 = (Math.max(...xs) - Math.min(...xs)) * v.k;
          const f = Math.min(fs * 1.08, px(room4 / Math.max(6, room.name.length * 0.62)));
          return room4 > 46 && (
            <g key={room.id} textAnchor="middle" pointerEvents="none" stroke="#fff" strokeWidth={f * 0.28} strokeLinejoin="round" paintOrder="stroke">
              <text x={room.x} y={room.y} fontSize={f} fontWeight={650} fill={INK}>{room.name}</text>
              <text x={room.x} y={room.y + f * 1.25} fontSize={f * 0.92} fill="#465564">{sqm(face.area)}</text>
            </g>
          );
        })}
        <g data-dims>
          {!selFace && shapes.map(({ w }) => {
            const l = wallLen(w);
            if (l * v.k < 54) return null;
            // A medida fica do lado de fora do cômodo, quando há um lado de fora.
            const d = unit(w.a, w.b), m = lerp(w.a, w.b, 0.5), o = w.thickness / 2 + px(selWall?.id === w.id ? 26 : 13);
            const sides = [1, -1].map((k) => ({ x: m.x - d.y * o * k, y: m.y + d.x * o * k }));
            const free = sides.find((q) => !faces.some(({ face }) => inside(q, face.poly)));
            if (!free && selWall?.id !== w.id) return null;
            const at = free ?? sides[0];
            let deg = (Math.atan2(d.y, d.x) * 180) / Math.PI;
            if (deg > 90.1 || deg <= -89.9) deg += 180;
            return <text key={w.id} transform={`translate(${at.x} ${at.y}) rotate(${deg})`} textAnchor="middle" y={px(4)} fontSize={fs * 0.95} fontWeight={selWall?.id === w.id ? 700 : 500} fill={selWall?.id === w.id ? BLUE : '#465564'} stroke={PAPER} strokeWidth={px(3.5)} paintOrder="stroke">{meters(l)}</text>;
          })}
        </g>
        <g data-aux>
          {sides.map((q, i) => {
            const d = unit(q.a, q.b), m = lerp(q.a, q.b, 0.5);
            const deg = (Math.atan2(d.y, d.x) * 180) / Math.PI;
            return (
              <g key={i} transform={`translate(${m.x} ${m.y}) rotate(${deg}) scale(${px(1)})`} fill="#fff" stroke={BLUE} strokeLinecap="round" strokeLinejoin="round">
                <circle r={13} strokeWidth={2.5} /><path d="M0 -7V7M-3 -4L0 -7L3 -4M-3 4L0 7L3 4" fill="none" strokeWidth={2} />
              </g>
            );
          })}
          {!blocked && measured.map((q, i) => <g key={i}>{label(q.at, meters(q.l), true)}</g>)}
          {blocked && selFace && label({ x: selFace.poly.reduce((s, p) => s + p.x, 0) / selFace.poly.length, y: selFace.poly.reduce((s, p) => s + p.y, 0) / selFace.poly.length }, 'Não cabe aqui', true)}
          {selWall && [selWall.a, selWall.b].map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={px(9)} fill="#fff" stroke={BLUE} strokeWidth={px(3)} />)}
          {selItem && (() => {
            const h = handleAt(selItem);
            return <>
              <line x1={selItem.x} y1={selItem.y} x2={h.x} y2={h.y} stroke={BLUE} strokeWidth={px(2)} />
              <g transform={`translate(${selItem.x} ${selItem.y}) rotate(${selItem.rot})`}><rect x={-selItem.w / 2} y={-selItem.d / 2} width={selItem.w} height={selItem.d} fill={BLUE} fillOpacity={0.12} stroke={BLUE} strokeWidth={px(2)} /></g>
              <circle cx={h.x} cy={h.y} r={px(10)} fill={BLUE} stroke="#fff" strokeWidth={px(2.5)} />
              <path transform={`translate(${h.x} ${h.y}) scale(${px(1)})`} d="M4 -1A4.2 4.2 0 1 0 3 3M4.6 -4V-.6H1.2" fill="none" stroke="#fff" strokeWidth={1.6} />
            </>;
          })()}
          {guides.concat(draft.at?.guides ?? []).map(([a, b], i) => <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d98a00" strokeWidth={px(1.5)} strokeDasharray={`${px(5)} ${px(4)}`} />)}
          {draft.from && draft.at && tool === 'parede' && <>
            <line x1={draft.from.x} y1={draft.from.y} x2={draft.at.p.x} y2={draft.at.p.y} stroke={BLUE} strokeWidth={THICK} opacity={0.55} />
            {dist(draft.from, draft.at.p) > 10 && label({ x: draft.at.p.x, y: draft.at.p.y - px(46) }, meters(dist(draft.from, draft.at.p)), true)}
          </>}
          {draft.from && draft.at && tool === 'comodo' && (() => {
            const a = draft.from, c = draft.at.p, x = Math.min(a.x, c.x), y = Math.min(a.y, c.y), w = Math.abs(a.x - c.x), h = Math.abs(a.y - c.y);
            return w + h > 20 && <>
              <rect x={x} y={y} width={w} height={h} fill={BLUE} fillOpacity={0.12} stroke={BLUE} strokeWidth={THICK} strokeOpacity={0.6} />
              {label({ x: x + w / 2, y: y - px(22) }, meters(w), true)}{label({ x: x - px(34), y: y + h / 2 }, meters(h), true)}
              {w * v.k > 60 && h * v.k > 40 && label({ x: x + w / 2, y: y + h / 2 }, sqm(Math.max(0, w - THICK) * Math.max(0, h - THICK)))}
            </>;
          })()}
          {draft.from && <circle cx={draft.from.x} cy={draft.from.y} r={px(6)} fill={BLUE} />}
          {draft.at && <circle cx={draft.at.p.x} cy={draft.at.p.y} r={px(draft.at.kind === 'quina' ? 9 : 5)} fill={draft.at.kind === 'grade' ? '#fff' : '#f2b632'} stroke={BLUE} strokeWidth={px(2)} />}
        </g>
      </>}
    </svg>
  );
}
