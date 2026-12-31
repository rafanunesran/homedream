import { PILLARS } from '../model/beams';
import { snapToWallLine } from '../model/columns';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Floor, Item, Line, Opening, Pt, Selection, Wall } from '../model/types';
import { ventAt } from '../model/earthTube';
import { SUN, uid } from '../model/types';
import {
  addWall, clampOpening, dist, inside, lerp, movePoints, nearestWall, onBody, project as onto, roomFaces, same, snapPoint, unit, wallLen, wallShape, type Snap,
} from '../model/geometry';
import { chosenWalls, dragSide, moveRoom, roomSides, snapMove, type Side } from '../model/edit';
import { AREAS, itemDef, LINES } from '../model/catalog';
import { cobogoGrid, COBOGO_COLORS } from '../model/cobogo';
import { styleOf } from '../model/openings';
import { newOpening } from '../model/templates';
import { floorUrl, TILE_CM } from '../model/textures';
import { clearance, corners } from '../model/arrange';
import { outline, shapeOf } from '../model/bend';
import { hugTo } from '../model/hug';
import { wholeId } from '../model/onlyRoom';
import { piecesOf, roofLevels } from '../model/roof';
import { beneath, onTread, stairHoles } from '../model/stairwell';
import { addExtra, beginGesture, currentFloor, editFloor, editFrom, endGesture, followWall, isolatedRoom, pickItems, pickRun, placed, select, selectedItems, setTool, shownFloor, staysIn, toggleItem, useEditor, useFloor, usePrefs } from '../store';
import { meters, sqm } from '../ui/format';
import { ItemSymbol, soften } from './ItemSymbol';
import { DrawBar } from './DrawBar';
import { AreaPatterns, WallHatch, wallLook, AreaShape, BackdropLayer, Compass, DimShape, dimEnds, DuctMark, HOT, hitArea, hitExtra, LabelShape, LineShape, newLine, NotePins, RoofMarks, SoffitMarks } from './layers2D';
import { settle } from '../ui/settle';
import { flash } from '../ui/dialog';
import { RED, THEMES, type Theme } from './theme';

interface View { x: number; y: number; k: number }
const pts = (p: Pt[]) => p.map((q) => `${q.x},${q.y}`).join(' ');
const pathOf = (loops: Pt[][]) => loops.map((l) => `M${l.map((p) => `${p.x} ${p.y}`).join('L')}Z`).join('');

type Drag =
  | { kind: 'pan'; view: View; tap: () => void }
  | { kind: 'item'; id: string; off: Pt }
  | { kind: 'turn'; id: string }
  | { kind: 'corner'; at: Pt }
  | { kind: 'side'; base: Floor; side: Side; from: Pt; tap: () => void; done?: () => void; at?: Pt }
  | { kind: 'room'; base: Floor; id: string; from: Pt; fits: boolean; tap: () => void }
  | { kind: 'opening'; id: string }
  | { kind: 'items'; from: Pt; orig: Map<string, Pt> }
  | { kind: 'size'; id: string; fixed: Pt; gap: Pt }
  | { kind: 'extra'; type: 'label' | 'note' | 'dim' | 'line' | 'area'; id: string; from: Pt; base: Floor; tap: () => void }
  | { kind: 'vertex'; type: 'line' | 'area'; id: string; i: number }
  | { kind: 'dimEnd'; id: string; e: 'a' | 'b' }
  | { kind: 'box'; from: Pt; add: boolean }
  | { kind: 'fundo'; from: Pt; x: number; y: number }
  | { kind: 'draw' };

/** Escadas que abrem a laje do andar de cima. */
export const holes = stairHoles;
/** Ferramentas que desenham arrastando ou tocando em dois pontos. */
const DRAWS: string[] = ['comodo', 'parede', 'cota', 'trena', 'escala', 'linha', 'area'];

export function floorBounds(floor: Floor) {
  const p = [...floor.walls.flatMap((w) => [w.a, w.b]), ...(floor.areas ?? []).flatMap((a) => a.pts), ...(floor.lines ?? []).flatMap((a) => a.pts), ...(floor.dims ?? []).flatMap((d) => { const e = dimEnds(d); return [e.p, e.q]; }), ...floor.items.flatMap((i) => [{ x: i.x - i.w / 2, y: i.y - i.d / 2 }, { x: i.x + i.w / 2, y: i.y + i.d / 2 }])];
  if (!p.length) return { x0: -100, y0: -100, x1: 700, y1: 600 };
  return { x0: Math.min(...p.map((q) => q.x)), y0: Math.min(...p.map((q) => q.y)), x1: Math.max(...p.map((q) => q.x)), y1: Math.max(...p.map((q) => q.y)) };
}

/** Parede vazada vista de cima: um traço por peça. */
export function CobogoMarks({ w, color }: { w: Wall; color: string }) {
  const L = wallLen(w), g = cobogoGrid(L, 250, w.cobogo!), d = unit(w.a, w.b), h = w.thickness / 2 - 1;
  return <path fill="none" stroke={color} strokeWidth={1.4} d={Array.from({ length: g.nx - 1 }, (_, k) => { const x = w.a.x + d.x * g.w * (k + 1), y = w.a.y + d.y * g.w * (k + 1); return `M${x + d.y * h} ${y - d.x * h}L${x - d.y * h} ${y + d.x * h}`; }).join('')} />;
}

export function OpeningSymbol({ o, wall, on, theme }: { o: Opening; wall: Wall; on: boolean; theme: Theme }) {
  const c = lerp(wall.a, wall.b, o.t), d = unit(wall.a, wall.b);
  const deg = (Math.atan2(d.y, d.x) * 180) / Math.PI;
  const style = styleOf(o), w = o.width, h = wall.thickness / 2, col = on ? theme.mark : theme.ink;
  const leaf = (len: number) => <><path d={`M0 0V${-len}`} strokeWidth={4} /><path d={`M0 ${-len}A${len} ${len} 0 0 1 ${len} 0`} strokeWidth={1.2} /></>;
  return (
    <g transform={`translate(${c.x} ${c.y}) rotate(${deg})`} fill="none" stroke={col}>
      <rect x={-w / 2} y={-h - 0.6} width={w} height={2 * h + 1.2} fill={on && !theme.mono ? '#f6ddd0' : theme.room} stroke="none" />
      <path d={`M${-w / 2} ${-h}V${h}M${w / 2} ${-h}V${h}`} strokeWidth={2} />
      {style ? <g transform={`scale(${o.flipHinge ? -1 : 1} ${o.flipSide ? -1 : 1})`}>{style.plan(w, h).map((p, i) => <path key={i} d={p.d} strokeWidth={p.wide ?? 1.2} strokeDasharray={p.dash ? '6 5' : undefined} />)}</g>
      : <g transform={`scale(${o.flipHinge ? -1 : 1} ${o.flipSide ? -1 : 1})`}>
        {o.kind === 'porta' && <g transform={`translate(${-w / 2} ${-h})`}>{leaf(w)}</g>}
        {o.kind === 'portaDupla' && <><g transform={`translate(${-w / 2} ${-h})`}>{leaf(w / 2)}</g><g transform={`translate(${w / 2} ${-h}) scale(-1 1)`}>{leaf(w / 2)}</g></>}
        {o.kind === 'celeiro' && <path d={`M${-w / 2} ${-h - 5}H${w / 2}M${-w * 1.4} ${-h - 5}H${-w / 2}`} strokeWidth={3} />}
        {o.kind === 'sanfonada' && <path d={`M${-w / 2} 0${Array.from({ length: 8 }, (_, i) => `L${-w / 2 + (w / 8) * (i + 1)} ${i % 2 ? 0 : -h - 4}`).join('')}`} strokeWidth={2} />}
        {o.kind === 'correr' && <path d={`M${-w / 2} ${-h * 0.35}H${w * 0.05}M${-w * 0.05} ${h * 0.35}H${w / 2}`} strokeWidth={3} />}
        {o.kind === 'garagem' && <path d={`M${-w / 2} 0H${w / 2}`} strokeWidth={3} strokeDasharray="14 7" />}
        {(o.kind === 'vao' || o.kind === 'arco') && <path d={`M${-w / 2} ${-h}H${w / 2}M${-w / 2} ${h}H${w / 2}`} strokeWidth={1} strokeDasharray="6 5" />}
        {['janela', 'basculante', 'fixa', 'redonda', 'veneziana'].includes(o.kind) && <path d={`M${-w / 2} ${-h}H${w / 2}M${-w / 2} 0H${w / 2}M${-w / 2} ${h}H${w / 2}`} strokeWidth={1.6} />}
      </g>}
    </g>
  );
}

function inItem(p: Pt, i: Item, pad: number) {
  if (i.bend) { const l = outline(i); return inside(p, l) || l.some((a, k) => onto(p, a, l[(k + 1) % l.length]).d < pad); }
  const r = (-i.rot * Math.PI) / 180, dx = p.x - i.x, dy = p.y - i.y;
  const x = dx * Math.cos(r) - dy * Math.sin(r), y = dx * Math.sin(r) + dy * Math.cos(r);
  return Math.abs(x) <= Math.max(i.w / 2, pad) && Math.abs(y) <= Math.max(i.d / 2, pad);
}

/** Contorno do móvel escolhido, nos eixos dele. */
const ring = (i: Item) => shapeOf(i).map((p) => `${p.x},${p.y}`).join(' ');

export function Plan2D() {
  /** `real` é o andar inteiro, de onde partem as edições; `floor` é o que aparece, só um cômodo quando ele está isolado. */
  const real = useFloor(), iso = useEditor(isolatedRoom), floor = useEditor(shownFloor);
  const below = useEditor((s) => { const i = s.project!.floors.findIndex((f) => f.id === currentFloor(s).id); return i > 0 && !isolatedRoom(s) ? s.project!.floors[i - 1] : null; });
  // Dutos do poço canadense que vêm dos andares de baixo e atravessam este.
  const floors = useEditor((s) => s.project!.floors);
  const ducts = useMemo(() => iso ? [] : floors.slice(0, floors.findIndex((f) => f.id === floor.id)).flatMap((f) => (f.lines ?? []).filter((l) => l.kind === 'canadense').flatMap((l) => {
    const v = ventAt(l, roomFaces(f));
    return [...(v ? [{ id: `${l.id}s`, p: v, from: f.name, down: false }] : []), ...(l.high ? [{ id: `${l.id}e`, p: l.pts[0], from: f.name, down: true }] : [])];
  })), [floors, floor.id, iso]);
  const { tool, selection, openingKind, openingStyle, cobogo, lineKind, areaKind, ghostWall } = useEditor();
  const prefs = usePrefs(), theme = THEMES[prefs.style], THICK = ghostWall ? 5 : prefs.wall;
  const { ink: INK, mark: MARK, paper: PAPER } = theme;
  const off = (l: string) => (prefs.off as string[]).includes(l);
  const onRoof = useMemo(() => iso ? [] : piecesOf(roofLevels(floors), floors.at(-1)!.roof?.extras).get(floor.id) ?? [], [floors, floor.id, iso]);
  const north = useEditor((s) => s.project!.sun?.north ?? SUN.north);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View | null>(null);
  const [draft, setDraft] = useState<{ from: Pt | null; at: Snap | null }>({ from: null, at: null });
  const [guides, setGuides] = useState<[Pt, Pt][]>([]);
  const [blocked, setBlocked] = useState(false);
  const [hover, setHover] = useState<Pt | null>(null);
  /** Pontos já marcados da linha ou área em andamento. */
  const [trail, setTrail] = useState<Pt[]>([]);
  const [box, setBox] = useState<[Pt, Pt] | null>(null);
  const [tape, setTape] = useState<[Pt, Pt] | null>(null);
  const touches = useRef(new Map<number, Pt>());
  const drag = useRef<Drag | null>(null);
  const moved = useRef(false);
  const start = useRef<Pt>({ x: 0, y: 0 });
  const pinch = useRef<{ d: number; mid: Pt; view: View } | null>(null);
  /** Último toque em uma parede. O segundo toque é reconhecido pelo lugar na tela, porque o painel que se abre pode mexer na planta. */
  const last = useRef<{ t: number; x: number; y: number } | null>(null);
  const second = useRef(false);
  const again = (e: { clientX: number; clientY: number }) => !!last.current && performance.now() - last.current.t < 400 && Math.hypot(e.clientX - last.current.x, e.clientY - last.current.y) < 26;
  const swap = () => { last.current = null; if (!pickRun()) flash('Nenhuma parede cruza com esta: a parede inteira e o trecho são iguais.'); };
  useEffect(() => {
    // O painel pode abrir bem embaixo do dedo: o segundo toque ainda é da parede, e não do botão que apareceu ali.
    const down = (e: PointerEvent) => {
      if (!again(e) || svg.current!.contains(e.target as Node)) return;
      const stop = (k: Event) => { k.preventDefault(); k.stopPropagation(); };
      stop(e);
      addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', stop, { capture: true }), 500);
      swap();
    };
    addEventListener('pointerdown', down, { capture: true });
    return () => removeEventListener('pointerdown', down, { capture: true });
  }, []);

  useLayoutEffect(() => {
    const el = svg.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const frame = (): View | undefined => {
    if (!size.w) return;
    const b = floorBounds(below && !floor.walls.length ? below : shownFloor(useEditor.getState()));
    // Em cima fica a troca de andar e embaixo o norte: a planta cabe entre os dois.
    const m = Math.min(90, size.w * 0.13), top = Math.min(120, size.h * 0.34), foot = Math.min(80, size.h * 0.12);
    const k = Math.min(2, (size.w - 2 * m) / (b.x1 - b.x0 || 1), (size.h - top - foot) / (b.y1 - b.y0 || 1));
    return { k, x: (b.x0 + b.x1) / 2 - size.w / 2 / k, y: (b.y0 + b.y1) / 2 - (top + (size.h - top - foot) / 2) / k };
  };
  /** Vista que o próprio app enquadrou. Enquanto a pessoa não mexe nela, abrir um painel enquadra de novo. */
  const framed = useRef<View | null>(null);
  const fit = () => { const f = frame(); if (f) { framed.current = f; setView(f); } };
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useEffect(() => { fitRef.current(); }, [size.w > 0, floor.id, iso]);
  useEffect(() => {
    const again = () => fitRef.current();
    // Leva a vista até um ponto; com `span`, ajusta o zoom para caber esse tamanho.
    const go = (e: Event) => { const { x, y, span } = (e as CustomEvent<Pt & { span?: number }>).detail, el = svg.current; if (el) setView((o) => { const k = span ? Math.min(el.clientWidth, el.clientHeight) / (span * 1.15) : Math.max(o?.k ?? 1, 0.6); return { k, x: x - el.clientWidth / 2 / k, y: y - el.clientHeight / 2 / k }; }); };
    addEventListener('homedream:enquadrar', again);
    addEventListener('homedream:ir', go);
    return () => { removeEventListener('homedream:enquadrar', again); removeEventListener('homedream:ir', go); };
  }, []);
  const pending = useRef<{ pts: Pt[]; floor: string }>({ pts: [], floor: '' });
  pending.current = { pts: trail, floor: floor.id };
  /** Transforma os pontos marcados em linha ou área. */
  const commit = (pts: Pt[], as: string) => {
    if (as === 'linha' && pts.length > 1) addExtra('lines', { id: uid(), ...newLine(pts, useEditor.getState().lineKind) });
    if (as === 'area' && pts.length > 2) { const k = useEditor.getState().areaKind; addExtra('areas', { id: uid(), kind: k, pts, name: k === 'vao' ? '' : AREAS[k].name, h: AREAS[k].h }); }
  };
  const commitRef = useRef(commit);
  commitRef.current = commit;
  useEffect(() => {
    setDraft({ from: null, at: null }); setHover(null); setTrail([]); setBox(null); setTape(null);
    // Trocar de ferramenta no meio guarda o que já foi desenhado.
    return () => { const p = pending.current; if (useEditor.getState().project && p.floor === currentFloor(useEditor.getState()).id) { pending.current = { pts: [], floor: '' }; commitRef.current(p.pts, tool); } };
  }, [tool, floor.id]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (draft.from || trail.length) { setDraft({ from: null, at: null }); setTrail([]); pending.current.pts = []; } else setTape(null);
    };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [draft.from, trail]);

  const faces = useMemo(() => roomFaces(floor), [floor.walls, floor.rooms]);
  const selWalls = useMemo(() => (selection?.type === 'wall' ? chosenWalls(real, selection.id, selection.pick) : null), [real.walls, selection]);
  // Ao abrir um painel a área muda de tamanho: mantém no meio o que estava no meio.
  const oldSize = useRef(size);
  useLayoutEffect(() => {
    const o = oldSize.current;
    oldSize.current = size;
    // No meio de um arraste não mexe, para a planta não fugir do cursor.
    if (!o.w || !size.w || drag.current) return;
    const face = selection?.type === 'room' ? faces.find((f) => f.room.id === selection.id)?.face : undefined;
    const wall = selWalls;
    const seen = face?.poly ?? (wall ? [wall.a, wall.b] : []);
    if (!view) return;
    const own = framed.current === view, whole = own ? frame() : undefined;
    const next = whole && whole.k > view.k * 0.55 ? whole : { ...view, x: view.x + (o.w - size.w) / 2 / view.k, y: view.y + (o.h - size.h) / 2 / view.k };
    // O painel não pode cobrir as alças do que acabou de ser escolhido.
    for (const [c, room] of [['x', size.w], ['y', size.h]] as const) if (seen.length) {
      const m = 40 / next.k, lo = Math.min(...seen.map((p) => p[c])) - m, hi = Math.max(...seen.map((p) => p[c])) + m, span = room / next.k;
      if (hi - lo <= span) next[c] = Math.min(lo, Math.max(hi - span, next[c]));
    }
    if (own) framed.current = next;
    setView(next);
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
    el.addEventListener('pointerdown', settle, { capture: true });
    return () => { el.removeEventListener('pointerdown', settle, { capture: true }); el.removeEventListener('wheel', wheel); el.removeEventListener('touchstart', hold); };
  }, []);

  const shapes = useMemo(() => floor.walls.map((w) => ({ w, s: wallShape(w, floor.walls) })), [floor.walls]);
  const items = useMemo(() => floor.items.filter((i) => !i.hidden && !off(itemDef(i.type).tech ? 'eletrica' : 'moveis')).sort((a, b) => Number(!!itemDef(b.type).under) - Number(!!itemDef(a.type).under) || (a.elev + a.h) - (b.elev + b.h)), [floor.items, prefs.off]);

  const local = (e: { clientX: number; clientY: number }): Pt => { const r = svg.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const world = (s: Pt): Pt => ({ x: v.x + s.x / v.k, y: v.y + s.y / v.k });
  const px = (n: number) => n / v.k;

  const selItem = selection?.type === 'item' ? floor.items.find((i) => i.id === selection.id) : undefined;
  const many = selection?.type === 'many' ? floor.items.filter((i) => selection.ids.includes(i.id)) : [];
  const selLine = selection?.type === 'line' ? floor.lines?.find((i) => i.id === selection.id) : undefined;
  const selArea = selection?.type === 'area' ? floor.areas?.find((i) => i.id === selection.id) : undefined;
  const selPts = selLine?.pts ?? selArea?.pts;
  const selDim = selection?.type === 'dim' ? floor.dims?.find((i) => i.id === selection.id) : undefined;
  const allFloors = useEditor((s) => s.project!.floors), tied = useMemo(() => new Set(allFloors.flatMap((f) => (f.id === floor.id ? [] : f.walls.flatMap((w) => (w.link ? [w.link] : []))))), [allFloors, floor.id]);
  const selWall = selWalls?.exact ? selWalls.wall : undefined;
  /** Várias paredes, ou só um pedaço: não é uma peça do desenho, então não tem pontas para esticar. */
  const selRun = selWalls && !selWalls.exact ? selWalls : null;
  /** Parede que dá para arrastar pela planta. A curva muda só pelos campos. */
  const grip = selWall?.arc ? undefined : selWall;
  const selFace = selection?.type === 'room' ? faces.find((f) => f.room.id === selection.id)?.face : undefined;
  /** Lados que podem ser arrastados, com a alça no meio de cada um. */
  const sides: Side[] = prefs.lockWalls ? [] : selFace ? roomSides(selFace).filter((s) => dist(s.a, s.b) * v.k > 34) : grip ? [grip] : selRun ? [selRun] : [];
  /** Medidas do cômodo escolhido, por fora e sem repetir lados iguais. */
  const measured = selFace ? sides.map((q) => {
    const d = unit(q.a, q.b), m = lerp(q.a, q.b, 0.5), k = px(Math.abs(d.x) > 0.7 ? 28 : 44);
    // Em cima da própria parede, ao lado da alça, para não cobrir o nome do vizinho. Sem espaço, vai para fora.
    const flat = Math.abs(d.x) > 0.7, slide = flat ? 46 : 30, fits = (dist(q.a, q.b) * v.k) / 2 > slide + (flat ? 30 : 14);
    const at = fits ? { x: m.x + d.x * px(slide) * (d.x < 0 ? -1 : 1), y: m.y + d.y * px(slide) * (d.y < 0 ? -1 : 1) } : { x: m.x + d.y * k, y: m.y - d.x * k };
    const sx = (at.x - v.x) * v.k, sy = (at.y - v.y) * v.k;
    const seen = sx > 28 && sx < size.w - 28 && sy > 12 && sy < size.h - 12;
    return { at, d, l: dist(q.a, q.b), rank: (seen ? 2 : 0) + (faces.some(({ face }) => inside(at, face.poly)) ? 0 : 1) };
  }).sort((p, q) => q.rank - p.rank)
    .filter((q, i, all) => !all.slice(0, i).some((o) => Math.abs(o.l - q.l) < 0.5 && Math.abs(o.d.x * q.d.y - o.d.y * q.d.x) < 0.05)) : [];
  const handleAt = (i: Item): Pt => {
    const r = (i.rot * Math.PI) / 180, l = i.d / 2 + px(30);
    return { x: i.x - Math.sin(r) * l, y: i.y + Math.cos(r) * l };
  };

  /** Canto da frente do móvel, usado para mudar o tamanho. */
  const sizeAt = (i: Item): Pt => {
    const c = corners(i)[2], l = dist(c, i), away = Math.max(0, px(34) - l);
    return l ? { x: c.x + ((c.x - i.x) / l) * away, y: c.y + ((c.y - i.y) / l) * away } : c;
  };

  /** A alça só vale se o toque está mais perto dela do que do meio do móvel, senão um móvel pequeno nunca seria arrastado. */
  const grab = (p: Pt, i: Item, at: Pt, reach: number) => dist(p, at) < px(reach) && dist(p, at) < dist(p, i);

  function pick(p: Pt, touch: boolean): Selection {
    const pad = px(touch ? 14 : 7);
    const extra = hitExtra(floor, p, pad, off);
    if (extra) return extra;
    // Um toque em cima da parede vale para ela, mesmo com um móvel encostado.
    const onWall = nearestWall(p, floor.walls, px(4));
    const near = [...items].reverse().filter((i) => inItem(p, i, onWall ? 0 : pad) && onTread(p, i, onWall ? 0 : pad)), first = near[0];
    // Embaixo de uma escada vazada, o toque vale para o móvel, e não para a escada que passa por cima.
    const it = (first && near.find((i) => inItem(p, i, 0) && !itemDef(i.type).under && beneath(i, first)?.fits)) ?? first;
    if (it && !itemDef(it.type).under) return { type: 'item' as const, id: it.id };
    const op = floor.openings.find((o) => {
      const w = floor.walls.find((k) => k.id === o.wallId);
      return w && dist(p, lerp(w.a, w.b, o.t)) < Math.max(o.width / 2, pad) && onto(p, w.a, w.b).d < w.thickness / 2 + pad;
    });
    if (op) return { type: 'opening' as const, id: op.id };
    const wl = nearestWall(p, floor.walls, pad * 0.8);
    if (wl) return { type: 'wall' as const, id: wholeId(wl.wall.id) };
    if (it) return { type: 'item' as const, id: it.id };
    const rim = off('externo') ? null : hitArea(floor, p, pad, true);
    if (rim) return rim;
    const path = svg.current!.querySelectorAll<SVGPathElement>('[data-room]');
    for (const el of path) if (el.isPointInFill(new DOMPoint(p.x, p.y))) return { type: 'room' as const, id: el.dataset.room! };
    return off('externo') ? null : hitArea(floor, p, pad, false);
  }

  const snapDraw = (p: Pt, from: Pt | null, touch: boolean, walls = tool === 'linha' && lineKind === 'canadense' ? [] : floor.walls) => {
    const axisFrom = tool === 'comodo' ? null : from, tol = prefs.snap ? px(touch ? 18 : 11) : 0.01;
    // Os pontos já marcados e as outras áreas também servem de encaixe.
    const more = [...trail, ...(floor.areas ?? []).flatMap((a) => a.pts), ...(floor.lines ?? []).flatMap((a) => a.pts)].filter((q) => !from || !same(q, from));
    const hit = more.find((q) => dist(q, p) < tol);
    if (hit && tool !== 'comodo' && tool !== 'parede') return { p: { ...hit }, kind: 'quina', guides: [] } as Snap;
    return snapPoint(p, walls, tol, axisFrom);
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
    second.current = again(e);
    start.current = s;
    const pan = (tap: () => void) => { drag.current = { kind: 'pan', view: v, tap }; };
    if (e.button === 1 || e.button === 2) return pan(() => {});

    if (DRAWS.includes(tool)) {
      const at = snapDraw(p, draft.from, touch);
      drag.current = { kind: 'draw' };
      setDraft((d) => ({ from: d.from ?? at.p, at }));
      return;
    }
    if (tool === 'abertura') return pan(() => placeOpening(p));
    if (tool === 'texto') return pan(() => addExtra('labels', { id: uid(), x: p.x, y: p.y, text: 'Texto', size: 36, color: '#1d3a30', rot: 0 }));
    if (tool === 'nota') return pan(() => addExtra('notes', { id: uid(), x: p.x, y: p.y, text: '', done: false }));
    if (tool === 'fundo') { if (floor.backdrop) { drag.current = { kind: 'fundo', from: p, x: floor.backdrop.x, y: floor.backdrop.y }; beginGesture(); } return; }
    if (tool === 'varios' || (e.shiftKey && !touch)) { drag.current = { kind: 'box', from: p, add: e.shiftKey || touch }; return; }

    if (selPts && selection) {
      const near = px(touch ? 20 : 10), i = selPts.findIndex((q) => dist(q, p) < near), type = selection.type as 'line' | 'area';
      const out = selLine?.kind === 'canadense' ? ventAt(selLine, faces) : null;
      if (out && dist(out, p) < Math.max(near, 18)) { drag.current = { kind: 'vertex', type, id: selection.id, i: -1 }; beginGesture(); return; }
      if (i >= 0) { drag.current = { kind: 'vertex', type, id: selection.id, i }; beginGesture(); return; }
      const k = selPts.findIndex((q, n) => (selArea || n < selPts.length - 1) && dist(p, lerp(q, selPts[(n + 1) % selPts.length], 0.5)) < near);
      if (k >= 0) {
        beginGesture();
        editFloor((f) => { (type === 'line' ? f.lines! : f.areas!).find((q) => q.id === selection.id)!.pts.splice(k + 1, 0, p); });
        drag.current = { kind: 'vertex', type, id: selection.id, i: k + 1 };
        return;
      }
    }
    if (selDim) for (const k of ['a', 'b'] as const) if (dist(selDim[k], p) < px(touch ? 20 : 10)) { drag.current = { kind: 'dimEnd', id: selDim.id, e: k }; beginGesture(); return; }
    if (many.length && many.some((i) => inItem(p, i, px(touch ? 14 : 5)))) {
      const free = many.filter((i) => !i.locked && !prefs.lockItems);
      drag.current = { kind: 'items', from: p, orig: new Map(free.map((i) => [i.id, { x: i.x, y: i.y }])) };
      beginGesture();
      return;
    }
    const still = (i?: Item) => !!i?.locked || prefs.lockItems;
    if (selItem && !selItem.bend && !still(selItem) && grab(p, selItem, sizeAt(selItem), touch ? 20 : 10)) { drag.current = { kind: 'size', id: selItem.id, fixed: corners(selItem)[0], gap: { x: sizeAt(selItem).x - corners(selItem)[2].x, y: sizeAt(selItem).y - corners(selItem)[2].y } }; beginGesture(); return; }

    if (selItem && !still(selItem) && grab(p, selItem, handleAt(selItem), touch ? 24 : 13)) { drag.current = { kind: 'turn', id: selItem.id }; beginGesture(); return; }
    if (grip && !prefs.lockWalls) for (const c of [grip.a, grip.b]) if (dist(p, c) < px(touch ? 22 : 11)) { drag.current = { kind: 'corner', at: { ...c } }; beginGesture(); return; }
    const hit = pick(p, touch);
    /** O toque caiu na reta ou no trecho que já está escolhido. */
    const onRun = hit?.type === 'wall' && !!selRun && onto(p, selRun.a, selRun.b).d < THICK / 2 + px(touch ? 14 : 7);
    const wallHit = hit?.type === 'wall' ? (iso ? nearestWall(p, floor.walls, px(40))?.wall : floor.walls.find((k) => k.id === hit.id)) : undefined;
    const tap = () => {
      if (hit?.type === 'item') return pickItems([hit.id]);
      if (!wallHit) return select(hit);
      last.current = { t: performance.now(), x: e.clientX, y: e.clientY };
      const mode = onRun || selWall?.id === hit!.id ? selection?.pick?.mode : iso ? 'trecho' : undefined;
      select({ type: 'wall', id: hit!.id, pick: { key: uid(), at: onto(p, wallHit.a, wallHit.b).q, ...(mode && { mode }) } });
    };
    const edge = sides.find((q) => dist(p, lerp(q.a, q.b, 0.5)) < px(touch ? 24 : 14))
      ?? (selFace && hit?.type !== 'opening' ? sides.find((q) => onto(p, q.a, q.b).d < THICK / 2 + px(touch ? 11 : 5)) : undefined);
    if (edge) { drag.current = { kind: 'side', base: real, side: edge, from: p, tap }; beginGesture(); return; }
    const chosen = hit && (hit.type === 'wall' ? onRun || selWall?.id === hit.id : selection?.id === hit.id);
    if (hit && (hit.type === 'label' || hit.type === 'note' || hit.type === 'dim' || hit.type === 'line' || hit.type === 'area') && (chosen || !touch)) {
      drag.current = { kind: 'extra', type: hit.type, id: hit.id, from: p, base: real, tap };
      beginGesture();
      return;
    }
    if (selItem && inItem(p, selItem, px(touch ? 22 : 8)) || (hit?.type === 'item' && !touch)) {
      const it = selItem && inItem(p, selItem, px(touch ? 22 : 8)) ? selItem : floor.items.find((i) => i.id === hit!.id)!;
      if (still(it)) return pan(() => pickItems([it.id]));
      if (it.group) {
        pickItems([it.id]);
        const ids = selectedItems();
        drag.current = { kind: 'items', from: p, orig: new Map(floor.items.filter((i) => ids.includes(i.id) && !i.locked).map((i) => [i.id, { x: i.x, y: i.y }])) };
        beginGesture();
        return;
      }
      drag.current = { kind: 'item', id: it.id, off: { x: it.x - p.x, y: it.y - p.y } };
      select({ type: 'item', id: it.id });
      beginGesture();
      return;
    }
    if (hit?.type === 'opening' && (chosen || !touch) && !prefs.lockWalls) { select(hit); drag.current = { kind: 'opening', id: hit.id }; beginGesture(); return; }
    if (hit?.type === 'wall' && (chosen || !touch) && !prefs.lockWalls) {
      // Só escolhe ao soltar: o painel que se abre não pode cobrir a parede durante o arraste.
      drag.current = { kind: 'side', base: real, side: onRun ? selRun! : wallHit!, from: p, tap, done: () => { if (!chosen) { tap(); last.current = null; } } };
      beginGesture();
      return;
    }
    // Isolado, o cômodo não muda de lugar: os vizinhos que ele empurraria não estão à vista.
    if (selFace && !iso && !prefs.lockWalls && selection && hit?.type !== 'wall' && hit?.type !== 'opening' && inside(p, selFace.poly)) {
      drag.current = { kind: 'room', base: real, id: selection.id, from: p, fits: true, tap };
      beginGesture();
      return;
    }
    pan(tap);
  }

  function move(e: React.PointerEvent) {
    const s = local(e), p = world(s), touch = e.pointerType !== 'mouse';
    if (!touches.current.has(e.pointerId)) {
      if (!touch && DRAWS.includes(tool)) setDraft((d) => ({ ...d, at: snapDraw(p, d.from, false) }));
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
      if (!staysIn(to)) return;
      const lines: [Pt, Pt][] = [], line = prefs.snap && !e.altKey ? snapToWallLine(it, to, f) : null;
      if (line) Object.assign(it, line); else if (!prefs.snap || e.altKey || !hugTo(it, to, floor.walls)) {
        delete it.bend;
        it.x = Math.round(to.x); it.y = Math.round(to.y);
        // Alinha o centro ou as bordas com os outros móveis.
        if (prefs.snap && !e.altKey) for (const c of ['x', 'y'] as const) {
          const mine = corners(it).map((q) => q[c]), own = [it[c], Math.min(...mine), Math.max(...mine)];
          let best = tol * 0.5, by = 0, o2: Pt | null = null, at = 0;
          for (const o of f.items) if (o.id !== it.id && !o.hidden && Math.hypot(o.x - it.x, o.y - it.y) < 700) {
            const l = corners(o).map((q) => q[c]);
            for (const w of [o[c], Math.min(...l), Math.max(...l)]) for (const m of own) if (Math.abs(w - m) < best) { best = Math.abs(w - m); by = w - m; o2 = { x: o.x, y: o.y }; at = w; }
          }
          if (o2) { it[c] += by; lines.push(c === 'x' ? [{ x: at, y: o2.y }, { x: at, y: it.y }] : [{ x: o2.x, y: at }, { x: it.x, y: at }]); }
        }
      }
      setGuides(lines);
    });
    if (g.kind === 'items') {
      const by = { x: Math.round(p.x - g.from.x), y: Math.round(p.y - g.from.y) };
      editFloor((f) => { for (const i of f.items) { const o = g.orig.get(i.id); if (o) { i.x = o.x + by.x; i.y = o.y + by.y; } } });
    }
    if (g.kind === 'size') editFloor((f) => {
      const it = f.items.find((i) => i.id === g.id);
      if (!it) return;
      const r = (it.rot * Math.PI) / 180, c = Math.cos(r), n = Math.sin(r), dx = p.x - g.gap.x - g.fixed.x, dy = p.y - g.gap.y - g.fixed.y;
      it.w = Math.max(5, Math.round(dx * c + dy * n));
      it.d = itemDef(it.type).round ? it.w : Math.max(3, Math.round(dy * c - dx * n));
      it.x = g.fixed.x + (it.w / 2) * c - (it.d / 2) * n;
      it.y = g.fixed.y + (it.w / 2) * n + (it.d / 2) * c;
    });
    if (g.kind === 'vertex' || g.kind === 'dimEnd') {
      const tube = floor.lines?.some((k) => k.id === g.id && k.kind === 'canadense');
      const at = snapDraw(p, null, touch, tube ? [] : floor.walls).p;
      editFloor((f) => {
        if (g.kind === 'dimEnd') { const d = f.dims?.find((k) => k.id === g.id); if (d && dist(at, d[g.e === 'a' ? 'b' : 'a']) > 5) d[g.e] = at; return; }
        const l = (g.type === 'line' ? f.lines : f.areas)?.find((k) => k.id === g.id);
        if (l && g.i < 0) (l as Line).vent = at; else if (l) l.pts[g.i] = at;
      });
    }
    if (g.kind === 'extra') {
      const by = { x: Math.round(p.x - g.from.x), y: Math.round(p.y - g.from.y) }, go = (q: Pt) => ({ x: q.x + by.x, y: q.y + by.y });
      editFloor((f) => {
        if (g.type === 'label' || g.type === 'note') { const l = g.type === 'label' ? 'labels' : 'notes'; Object.assign(f[l]!.find((k) => k.id === g.id)!, go(g.base[l]!.find((k) => k.id === g.id)!)); }
        else if (g.type === 'dim') { const d = f.dims!.find((k) => k.id === g.id)!, o = g.base.dims!.find((k) => k.id === g.id)!, u = unit(o.a, o.b); d.off = Math.round(o.off + (p.x - g.from.x) * -u.y + (p.y - g.from.y) * u.x); }
        else { const l = g.type === 'line' ? 'lines' : 'areas'; const k = f[l]!.find((q) => q.id === g.id)!, o = g.base[l]!.find((q) => q.id === g.id)!; k.pts = o.pts.map(go); if ('vent' in o && o.vent) (k as Line).vent = go(o.vent); }
      });
    }
    if (g.kind === 'box') setBox([g.from, p]);
    if (g.kind === 'fundo') editFloor((f) => { if (f.backdrop) { f.backdrop.x = g.x + p.x - g.from.x; f.backdrop.y = g.y + p.y - g.from.y; } });
    if (g.kind === 'turn') editFloor((f) => {
      const it = f.items.find((i) => i.id === g.id);
      if (!it) return;
      delete it.bend;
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
      if (!editFloor((f) => movePoints(f, [{ from: g.at, to: sn.p }]), true, 'quina')) return;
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
      if (!editFrom(g.base, (f) => { went = off ? dragSide(f, a, b, off) : 0; })) return;
      setGuides(Math.abs(went - off) < 0.1 ? nx : []);
      // O ponto do toque anda junto, para a mesma reta ou trecho continuar escolhido.
      const now = useEditor.getState().selection;
      if (now?.type === 'wall' && now.pick) { g.at ??= now.pick.at; followWall({ x: g.at.x + n.x * went - now.pick.at.x, y: g.at.y + n.y * went - now.pick.at.y }); }
    }
    if (g.kind === 'room') {
      const face = roomFaces(g.base).find((k) => k.room.id === g.id)?.face;
      if (!face) return;
      const to = snapMove(g.base, face, { x: p.x - g.from.x, y: p.y - g.from.y }, tol * 0.7);
      if (!editFrom(g.base, (f) => { g.fits = moveRoom(f, g.id, to.by); })) return;
      setGuides(g.fits ? to.guides : []);
      setBlocked(!g.fits);
    }
    if (g.kind === 'opening') {
      const seen = nearestWall(p, floor.walls, px(60)), near = seen && (iso ? nearestWall(lerp(seen.wall.a, seen.wall.b, seen.t), real.walls, 1) : seen);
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
    if (second.current && !moved.current && e.type === 'pointerup') { second.current = false; endGesture(); swap(); return; }
    if (g?.kind === 'pan' && !moved.current) g.tap();
    if ((g?.kind === 'side' || g?.kind === 'room' || g?.kind === 'extra') && !moved.current) g.tap();
    if (g?.kind === 'extra' && moved.current) select({ type: g.type, id: g.id });
    // Tocar num móvel já escolhido fica só com o grupo dele.
    if (g?.kind === 'items' && !moved.current && many.length) { const it = many.find((i) => inItem(g.from, i, 0)); if (it) pickItems([it.id]); }
    if (g?.kind === 'box') {
      if (!moved.current) { const hit = pick(g.from, e.pointerType !== 'mouse'); if (hit?.type === 'item') toggleItem(hit.id); }
      else {
        const q = world(local(e)), x0 = Math.min(g.from.x, q.x), x1 = Math.max(g.from.x, q.x), y0 = Math.min(g.from.y, q.y), y1 = Math.max(g.from.y, q.y);
        const ids = items.filter((i) => i.x > x0 && i.x < x1 && i.y > y0 && i.y < y1).map((i) => i.id);
        pickItems(g.add ? [...selectedItems(), ...ids] : ids);
      }
      setBox(null);
    }
    if (g?.kind === 'side' && moved.current) g.done?.();
    setBlocked(false);
    if (g?.kind === 'room' && !g.fits) { endGesture(true); return; }
    if (g?.kind === 'draw') finishDraw(e.pointerType !== 'mouse');
    endGesture();
  }

  function finishDraw(touch: boolean) {
    const { from, at } = draft;
    if ((tool === 'linha' || tool === 'area') && at) {
      if (tool === 'area' && !trail.length && from && moved.current && Math.abs(from.x - at.p.x) > 20 && Math.abs(from.y - at.p.y) > 20) {
        // Arrastar na diagonal faz logo um retângulo.
        commit([from, { x: at.p.x, y: from.y }, at.p, { x: from.x, y: at.p.y }], 'area');
        return;
      }
      const done = (l: Pt[]) => { setTrail([]); pending.current.pts = []; commit(l, tool); };
      const first = trail[0], last = trail.at(-1);
      if (trail.length > 2 && same(at.p, first)) { done(tool === 'linha' ? [...trail, first] : trail); return; }
      if (last && dist(last, at.p) < 5) { if (tool === 'linha' && trail.length > 1) done(trail); return; }
      setTrail([...(trail.length || !from || dist(from, at.p) < 5 ? trail : [from]), at.p]);
      setDraft({ from: at.p, at: touch ? null : at });
      return;
    }
    if (!from || !at || dist(from, at.p) < 10) { setDraft({ from: from ?? null, at: touch ? null : at }); return; }
    if (tool === 'cota') { addExtra('dims', { id: uid(), a: from, b: at.p, off: Math.round(px(26)) }); return; }
    if (tool === 'trena' || tool === 'escala') { setTape([from, at.p]); setDraft({ from: null, at: null }); return; }
    if (tool === 'comodo') {
      const a = from, c = at.p;
      if (Math.abs(a.x - c.x) < 40 || Math.abs(a.y - c.y) < 40) { if (moved.current) setDraft({ from: null, at: null }); return; }
      const q = [a, { x: c.x, y: a.y }, c, { x: a.x, y: c.y }];
      editFloor((f) => q.forEach((p, i) => addWall(f, p, q[(i + 1) % 4], prefs.wall)), true);
      setDraft({ from: null, at: null });
      setTool('mover');
      return;
    }
    const closes = floor.walls.some((w) => same(w.a, at.p) || same(w.b, at.p) || onBody(at.p, w));
    editFloor((f) => { addWall(f, from, at.p, THICK, ghostWall ? { hidden: true } : {}); }, true);
    setDraft({ from: closes ? null : at.p, at: null });
  }

  function placeOpening(p: Pt) {
    const seen = nearestWall(p, floor.walls, px(34)), near = seen && (iso ? nearestWall(lerp(seen.wall.a, seen.wall.b, seen.t), real.walls, 1) : seen);
    if (!near) return;
    if (cobogo) {
      editFloor((f) => { for (const w of f.walls) if (w.id === near.wall.id || (near.wall.arc && w.arc === near.wall.arc)) { w.cobogo = { model: cobogo, color: w.cobogo?.color }; w.glass = undefined; } });
      placed({ type: 'wall', id: near.wall.id });
      return;
    }
    const o = newOpening(openingKind, near.wall.id, near.t, openingStyle);
    o.width = Math.min(o.width, Math.max(40, wallLen(near.wall) - 20));
    clampOpening(o, near.wall);
    editFloor((f) => { f.openings.push(o); });
    placed({ type: 'opening', id: o.id });
  }

  const step = v.k > 0.55 ? 50 : 100;
  const fs = px(12);
  const ghost = tool === 'abertura' && !cobogo && hover ? nearestWall(hover, floor.walls, px(34)) : null;
  const label = (at: Pt, text: string, on = false) => {
    const w = px(text.length * 6.6 + 12);
    return <g transform={`translate(${at.x} ${at.y})`}><rect x={-w / 2} y={-px(10)} width={w} height={px(20)} rx={px(2)} fill={on ? MARK : '#fff'} opacity={on ? 1 : 0.92} /><text textAnchor="middle" y={px(4.3)} fontSize={fs} fontWeight={600} fill={on ? '#fff' : INK}>{text}</text></g>;
  };

  const tie = selItem && !selItem.bend ? Object.values(clearance(floor, selItem)).filter((c) => c.d > 3 && c.d < 900 && c.d * v.k > 26) : [];
  const areaList = off('externo') ? [] : floor.areas ?? [];
  const inHouse = (k: string) => k === 'laje' || k === 'vao' || k === 'marca';
  const outer = !off('cotas') && floor.walls.length > 2 ? floorBounds({ ...floor, items: [], areas: [], lines: [], dims: [] }) : null;

  return (<>
    <svg ref={svg} className={`plan tool-${tool}`} role="application" aria-label="Planta do andar" data-plan
      viewBox={size.w ? `${v.x} ${v.y} ${size.w / v.k} ${size.h / v.k}` : undefined}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}
      fontFamily="'Instrument Sans Variable', Arial, sans-serif">
      <defs>
        <pattern id="g1" width={step} height={step} patternUnits="userSpaceOnUse"><path d={`M${step} 0H0V${step}`} fill="none" stroke={theme.grid} strokeWidth={px(1)} /></pattern>
        <pattern id="g5" width={step * 5} height={step * 5} patternUnits="userSpaceOnUse"><path d={`M${step * 5} 0H0V${step * 5}`} fill="none" stroke={theme.grid5} strokeWidth={px(1)} /></pattern>
        {[...new Set(faces.map((f) => f.room.floor))].map((m) => (
          <pattern key={m} id={`piso-${m}`} width={TILE_CM} height={TILE_CM} patternUnits="userSpaceOnUse"><image href={floorUrl(m)} width={TILE_CM} height={TILE_CM} opacity={0.62} /></pattern>
        ))}
        {faces.filter(({ room: r }) => r.floorAngle || r.floorScale || r.floorImg).map(({ room: r }) => { const t = TILE_CM * (r.floorScale ?? 1); return (
          <pattern key={r.id} id={`piso-${r.id}`} width={t} height={t} patternUnits="userSpaceOnUse" patternTransform={`rotate(${r.floorAngle ?? 0})`}><image href={r.floorImg ?? floorUrl(r.floor)} width={t} height={t} opacity={0.62} preserveAspectRatio="none" /></pattern>
        ); })}
        <AreaPatterns areas={areaList} />
        <WallHatch />
      </defs>
      {size.w > 0 && view && <>
        <g data-aux>
          <rect x={v.x} y={v.y} width={size.w / v.k} height={size.h / v.k} fill={PAPER} />
          {!off('grade') && <><rect x={v.x} y={v.y} width={size.w / v.k} height={size.h / v.k} fill="url(#g1)" />
          <rect x={v.x} y={v.y} width={size.w / v.k} height={size.h / v.k} fill="url(#g5)" /></>}
          {below?.walls.map((w) => <polygon key={w.id} points={pts(wallShape(w, below.walls).poly)} fill={theme.below} />)}
        </g>
        {areaList.filter((a) => !inHouse(a.kind)).map((a) => <AreaShape key={a.id} a={a} theme={theme} on={selArea === a} px={px(1)} names={!off('nomes')} />)}
        {faces.map(({ room, face }) => (
          <g key={room.id}>
            <path d={pathOf([face.poly, ...face.holes])} fillRule="evenodd" fill={theme.room} data-room={room.id} />
            <path d={pathOf([face.poly, ...face.holes])} fillRule="evenodd" fill={theme.mono ? 'none' : room.floorAngle || room.floorScale || room.floorImg ? `url(#piso-${room.id})` : `url(#piso-${room.floor})`} />
            {selection?.id === room.id && <path data-aux d={pathOf([face.poly, ...face.holes])} fillRule="evenodd" fill={blocked ? RED : MARK} opacity={blocked ? 0.35 : 0.16} />}
          </g>
        ))}
        {floor.backdrop && <g data-aux><BackdropLayer b={floor.backdrop} /></g>}
        {areaList.filter((a) => inHouse(a.kind)).map((a) => <AreaShape key={a.id} a={a} theme={theme} on={selArea === a} px={px(1)} names={!off('nomes')} />)}
        {below && holes(below).map((l, k) => <path key={k} data-aux d={pathOf([l])} fill={theme.paper} fillOpacity={0.8} stroke={theme.quiet} strokeWidth={1.5} strokeDasharray="8 6" />)}
        <SoffitMarks faces={faces} theme={theme} />
        {items.map((i) => <ItemSymbol key={i.id} item={i} mono={theme.mono} />)}
        {items.filter((i) => i.label && !off('nomes')).map((i) => <text key={i.id} x={i.x} y={i.y + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={INK} stroke={theme.room} strokeWidth={3} paintOrder="stroke">{i.label}</text>)}
        {!off('externo') && floor.lines?.map((l) => <LineShape key={l.id} l={l} theme={theme} on={selLine === l} px={px(1)} vent={l.kind === 'canadense' ? ventAt(l, faces) : null} />)}
        {!off('externo') && ducts.map((d) => <g key={d.id} data-aux><DuctMark p={d.p} text={`${d.down ? 'Entrada' : 'Saída'} de ar do ${d.from}`} color={d.down ? LINES.canadense.color : HOT} theme={theme} px={px(1)} down={d.down} /></g>)}
        <g fill={INK} stroke={INK} strokeWidth={0.6} strokeLinejoin="round">
          {shapes.map(({ w, s }) => {
            const on = selWall && (selWall.id === w.id || (w.arc && selWall.arc === w.arc)) ? { fill: MARK, stroke: MARK } : {};
            if (w.hidden) return <path key={w.id} data-aux d={`M${w.a.x} ${w.a.y}L${w.b.x} ${w.b.y}`} fill="none" stroke={theme.quiet} strokeWidth={3} strokeDasharray="10 8" {...on} />;
            const look = w.state ? wallLook(w.state, theme) : w.cobogo ? { fill: theme.mono ? theme.room : soften(w.cobogo.color ?? COBOGO_COLORS[0], 0.5), strokeWidth: 1.6 } : w.glass ? { fill: theme.mono ? theme.room : '#cfe6ee', strokeWidth: 2 } : (w.height ?? 999) < floor.height - 60 ? { fill: theme.below, strokeWidth: 1.5 } : {};
            return <g key={w.id}><polygon points={pts(s.poly)} {...look} {...on} />{w.cobogo && <CobogoMarks w={w} color={selWall?.id === w.id ? '#fff' : INK} />}{w.bearing && <path d={`M${w.a.x} ${w.a.y}L${w.b.x} ${w.b.y}`} stroke={theme.mono ? theme.paper : '#f2b632'} strokeWidth={3} strokeDasharray="14 10" fill="none" />}</g>;
          })}
        </g>
        {!theme.mono && <g data-aux pointerEvents="none" fill={theme.room} stroke={INK} strokeWidth={2}>{floor.walls.filter((w) => w.link && !w.hidden && wallLen(w) > 40 && tied.has(w.link)).map((w) => { const c = lerp(w.a, w.b, 0.25), r = (Math.atan2(w.b.y - w.a.y, w.b.x - w.a.x) * 180) / Math.PI, t = Math.max(4, Math.min(8, w.thickness * 0.4)); return <g key={w.id} transform={`translate(${c.x} ${c.y}) rotate(${r})`}><rect x={-t * 1.7} y={-t * 0.75} width={t * 1.9} height={t * 1.5} rx={t * 0.75} /><rect x={-t * 0.2} y={-t * 0.75} width={t * 1.9} height={t * 1.5} rx={t * 0.75} /></g>; })}</g>}
        {selRun && <g data-aux stroke={MARK} fill="none">{selRun.walls.map((w) => { const [p, q] = [onto(w.a, selRun.a, selRun.b).q, onto(w.b, selRun.a, selRun.b).q]; return <path key={w.id} d={`M${p.x} ${p.y}L${q.x} ${q.y}`} strokeWidth={w.hidden ? 5 : w.thickness} />; })}</g>}
        {floor.openings.map((o) => { const w = floor.walls.find((k) => k.id === o.wallId); return w && <OpeningSymbol key={o.id} o={o} wall={w} on={selection?.id === o.id} theme={theme} />; })}
        {items.filter((i) => PILLARS.includes(i.type) && floor.walls.some((w) => !w.hidden && onto(i, w.a, w.b).d < w.thickness / 2)).map((i) => <g key={i.id} transform={`translate(${i.x} ${i.y}) rotate(${i.rot})`} pointerEvents="none"><rect x={-i.w / 2} y={-i.d / 2} width={i.w} height={i.d} fill={theme.room} stroke={INK} strokeWidth={2} /><path d={`M${-i.w / 2} ${-i.d / 2}L${i.w / 2} ${i.d / 2}M${i.w / 2} ${-i.d / 2}L${-i.w / 2} ${i.d / 2}`} stroke={INK} strokeWidth={1.4} /></g>)}
        {ghost && <g opacity={0.6} data-aux><OpeningSymbol on theme={theme} o={{ ...newOpening(openingKind, ghost.wall.id, ghost.t, openingStyle), id: 'g' }} wall={ghost.wall} /></g>}
        {faces.map(({ room, face }) => {
          const xs = face.poly.map((p) => p.x);
          const room4 = (Math.max(...xs) - Math.min(...xs)) * v.k;
          const f = Math.min(fs * 1.08, px(room4 / Math.max(6, room.name.length * 0.62)));
          return room4 > 46 && !(off('nomes') && off('areas')) && (
            <g key={room.id} textAnchor="middle" pointerEvents="none" stroke={theme.room} strokeWidth={f * 0.28} strokeLinejoin="round" paintOrder="stroke">
              <text x={room.x} y={room.y} fontSize={f} fontWeight={650} fill={INK}>{off('nomes') ? '' : room.name}</text>
              <text x={room.x} y={room.y + f * 1.25} fontSize={f * 0.92} fill={theme.quiet}>{off('areas') ? '' : sqm(face.area)}</text>
            </g>
          );
        })}
        <g data-dims>
          {!selFace && !off('cotas') && shapes.map(({ w }) => {
            const l = wallLen(w);
            if (w.hidden || (w.arc && l < 60)) return null;
            if (l * v.k < 54) return null;
            // A medida total já aparece na cota de fora.
            if (outer && selWall?.id !== w.id && [outer.x1 - outer.x0, outer.y1 - outer.y0].some((t) => Math.abs(t - l) < 1)) return null;
            // A medida fica do lado de fora do cômodo, quando há um lado de fora.
            const d = unit(w.a, w.b), m = lerp(w.a, w.b, 0.5), o = w.thickness / 2 + px(selWall?.id === w.id ? 26 : 13);
            const sides = [1, -1].map((k) => ({ x: m.x - d.y * o * k, y: m.y + d.x * o * k }));
            const free = sides.find((q) => !faces.some(({ face }) => inside(q, face.poly)));
            if (!free && selWall?.id !== w.id) return null;
            const at = free ?? sides[0];
            let deg = (Math.atan2(d.y, d.x) * 180) / Math.PI;
            if (deg > 90.1 || deg <= -89.9) deg += 180;
            return <text key={w.id} transform={`translate(${at.x} ${at.y}) rotate(${deg})`} textAnchor="middle" y={px(4)} fontSize={fs * 0.95} fontWeight={selWall?.id === w.id ? 700 : 500} fill={selWall?.id === w.id ? MARK : theme.quiet} stroke={PAPER} strokeWidth={px(3.5)} paintOrder="stroke">{meters(l)}</text>;
          })}
        </g>
        {outer && !selFace && <g data-dims>
          <DimShape theme={theme} px={px(1)} d={{ id: '', a: { x: outer.x0, y: outer.y0 }, b: { x: outer.x1, y: outer.y0 }, off: -px(46) }} />
          <DimShape theme={theme} px={px(1)} d={{ id: '', a: { x: outer.x0, y: outer.y0 }, b: { x: outer.x0, y: outer.y1 }, off: px(46) }} />
        </g>}
        {!off('externo') && <RoofMarks pieces={onRoof} theme={theme} />}
        {!off('cotas') && floor.dims?.map((d) => <DimShape key={d.id} d={d} theme={theme} on={selDim === d} px={px(1)} />)}
        {!off('textos') && floor.labels?.map((l) => <LabelShape key={l.id} l={l} theme={theme} on={selection?.id === l.id} px={px(1)} />)}
        {!off('norte') && <g data-aux><Compass x={v.x + px(32)} y={v.y + size.h / v.k - px(34)} north={north} px={px(1)} theme={theme} /></g>}
        {!off('notas') && <NotePins floor={floor} sel={selection} px={px(1)} />}
        <g data-aux>
          {tie.map((c, i) => <DimShape key={i} theme={theme} color="#2c684c" px={px(1)} d={{ id: '', a: c.from, b: c.to, off: 0 }} />)}
          {many.map((i) => <g key={i.id} transform={`translate(${i.x} ${i.y}) rotate(${i.rot})`}><polygon points={ring(i)} fill={MARK} fillOpacity={0.14} stroke={MARK} strokeWidth={px(2)} /></g>)}
          {selItem && !selItem.bend && !selItem.locked && !prefs.lockItems && (() => { const c = sizeAt(selItem); return <rect x={c.x - px(7)} y={c.y - px(7)} width={px(14)} height={px(14)} rx={px(3)} fill="#fff" stroke={MARK} strokeWidth={px(2.5)} />; })()}
          {selPts?.map((q, i) => { const n = selPts[(i + 1) % selPts.length], m = lerp(q, n, 0.5); return <g key={i}><circle cx={q.x} cy={q.y} r={px(8)} fill="#fff" stroke={MARK} strokeWidth={px(2.5)} />{(selArea || i < selPts.length - 1) && dist(q, n) * v.k > 44 && <circle cx={m.x} cy={m.y} r={px(5)} fill={MARK} stroke="#fff" strokeWidth={px(1.5)} />}</g>; })}
          {selDim && [selDim.a, selDim.b].map((q, i) => <circle key={i} cx={q.x} cy={q.y} r={px(7)} fill="#fff" stroke={MARK} strokeWidth={px(2.5)} />)}
          {box && <rect x={Math.min(box[0].x, box[1].x)} y={Math.min(box[0].y, box[1].y)} width={Math.abs(box[0].x - box[1].x)} height={Math.abs(box[0].y - box[1].y)} fill={MARK} fillOpacity={0.1} stroke={MARK} strokeWidth={px(1.5)} strokeDasharray={`${px(6)} ${px(4)}`} />}
          {tape && <DimShape theme={theme} on px={px(1.25)} d={{ id: '', a: tape[0], b: tape[1], off: 0 }} />}
          {(tool === 'cota' || tool === 'trena' || tool === 'escala') && draft.from && draft.at && dist(draft.from, draft.at.p) > 5 && <DimShape theme={theme} on px={px(1.25)} d={{ id: '', a: draft.from, b: draft.at.p, off: 0 }} />}
          {(tool === 'linha' || tool === 'area') && (trail.length > 0 || draft.from) && (() => {
            const first = trail.length ? trail : [draft.from!], live = draft.at ? [...first, draft.at.p] : first;
            const rect = tool === 'area' && !trail.length && draft.at && Math.abs(draft.from!.x - draft.at.p.x) > 20 && Math.abs(draft.from!.y - draft.at.p.y) > 20;
            const l = rect ? [live[0], { x: live[1].x, y: live[0].y }, live[1], { x: live[0].x, y: live[1].y }] : live;
            return <>{l.length > 1 && (tool === 'area' && l.length > 2 ? <AreaShape a={{ id: '', kind: areaKind, pts: l, name: AREAS[areaKind].name, h: 0 }} theme={theme} on px={px(1)} /> : <LineShape l={{ id: '', ...newLine(l, tool === 'area' ? 'tracejada' : lineKind) }} theme={theme} on px={px(1)} />)}
              {draft.from && draft.at && !rect && dist(draft.from, draft.at.p) > 10 && label({ x: draft.at.p.x, y: draft.at.p.y - px(46) }, meters(dist(draft.from, draft.at.p)), true)}
              {trail.map((q, i) => <circle key={i} cx={q.x} cy={q.y} r={px(i ? 5 : 8)} fill={i ? MARK : '#f2b632'} stroke={MARK} strokeWidth={px(2)} />)}</>;
          })()}
          {sides.map((q, i) => {
            const d = unit(q.a, q.b), m = lerp(q.a, q.b, 0.5);
            const deg = (Math.atan2(d.y, d.x) * 180) / Math.PI;
            return (
              <g key={i} transform={`translate(${m.x} ${m.y}) rotate(${deg}) scale(${px(1)})`} fill="#fff" stroke={MARK} strokeLinecap="round" strokeLinejoin="round">
                <circle r={13} strokeWidth={2.5} /><path d="M0 -7V7M-3 -4L0 -7L3 -4M-3 4L0 7L3 4" fill="none" strokeWidth={2} />
              </g>
            );
          })}
          {selRun && (() => {
            const d = unit(selRun.a, selRun.b), m = lerp(selRun.a, selRun.b, 0.5), k = px(Math.abs(d.x) > 0.7 ? 28 : 46);
            const at = [1, -1].map((s) => ({ x: m.x + d.y * k * s, y: m.y - d.x * k * s })), free = at.find((q) => !faces.some(({ face }) => inside(q, face.poly)) && q.x > v.x + px(34) && q.x < v.x + (size.w / v.k) - px(34));
            return label(free ?? at[0], meters(dist(selRun.a, selRun.b)), true);
          })()}
          {!blocked && measured.map((q, i) => <g key={i}>{label(q.at, meters(q.l), true)}</g>)}
          {blocked && selFace && label({ x: selFace.poly.reduce((s, p) => s + p.x, 0) / selFace.poly.length, y: selFace.poly.reduce((s, p) => s + p.y, 0) / selFace.poly.length }, 'Não cabe aqui', true)}
          {grip && !prefs.lockWalls && [grip.a, grip.b].map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={px(9)} fill="#fff" stroke={MARK} strokeWidth={px(3)} />)}
          {selItem && (() => {
            const h = handleAt(selItem);
            return <>
              <line x1={selItem.x} y1={selItem.y} x2={h.x} y2={h.y} stroke={MARK} strokeWidth={px(2)} />
              <g transform={`translate(${selItem.x} ${selItem.y}) rotate(${selItem.rot})`}><polygon points={ring(selItem)} fill={MARK} fillOpacity={0.12} stroke={MARK} strokeWidth={px(2)} /></g>
              <circle cx={h.x} cy={h.y} r={px(10)} fill={MARK} stroke="#fff" strokeWidth={px(2.5)} />
              <path transform={`translate(${h.x} ${h.y}) scale(${px(1)})`} d="M4 -1A4.2 4.2 0 1 0 3 3M4.6 -4V-.6H1.2" fill="none" stroke="#fff" strokeWidth={1.6} />
            </>;
          })()}
          {guides.concat(draft.at?.guides ?? []).map(([a, b], i) => <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2c684c" strokeWidth={px(1.5)} strokeDasharray={`${px(5)} ${px(4)}`} />)}
          {draft.from && draft.at && tool === 'parede' && <>
            <line x1={draft.from.x} y1={draft.from.y} x2={draft.at.p.x} y2={draft.at.p.y} stroke={MARK} strokeWidth={THICK} opacity={0.55} />
            {dist(draft.from, draft.at.p) > 10 && label({ x: draft.at.p.x, y: draft.at.p.y - px(46) }, meters(dist(draft.from, draft.at.p)), true)}
          </>}
          {draft.from && draft.at && tool === 'comodo' && (() => {
            const a = draft.from, c = draft.at.p, x = Math.min(a.x, c.x), y = Math.min(a.y, c.y), w = Math.abs(a.x - c.x), h = Math.abs(a.y - c.y);
            return w + h > 20 && <>
              <rect x={x} y={y} width={w} height={h} fill={MARK} fillOpacity={0.12} stroke={MARK} strokeWidth={THICK} strokeOpacity={0.6} />
              {label({ x: x + w / 2, y: y - px(22) }, meters(w), true)}{label({ x: x - px(34), y: y + h / 2 }, meters(h), true)}
              {w * v.k > 60 && h * v.k > 40 && label({ x: x + w / 2, y: y + h / 2 }, sqm(Math.max(0, w - THICK) * Math.max(0, h - THICK)))}
            </>;
          })()}
          {draft.from && <circle cx={draft.from.x} cy={draft.from.y} r={px(6)} fill={MARK} />}
          {draft.at && <circle cx={draft.at.p.x} cy={draft.at.p.y} r={px(draft.at.kind === 'quina' ? 9 : 5)} fill={draft.at.kind === 'grade' ? '#fff' : '#f2b632'} stroke={MARK} strokeWidth={px(2)} />}
        </g>
      </>}
    </svg>
    <DrawBar key={tool} draft={draft.from} trail={trail} tape={tape}
      onWall={(to) => { editFloor((f) => { addWall(f, draft.from!, to, THICK, ghostWall ? { hidden: true } : {}); }, true); setDraft({ from: to, at: null }); }}
      onPoint={(to) => { setTrail([...trail, to]); setDraft({ from: to, at: null }); }}
      onFinish={() => { const l = trail; setTrail([]); pending.current.pts = []; commit(l, tool); }}
      onScale={(cm) => { if (!tape) return; const k = cm / dist(...tape), c = tape[0]; editFloor((f) => { const b = f.backdrop; if (b) { b.x = c.x + (b.x - c.x) * k; b.y = c.y + (b.y - c.y) * k; b.scale *= k; } }); setTool('mover'); }} />
  </>);
}
