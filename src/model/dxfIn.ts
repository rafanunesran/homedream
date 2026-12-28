/** Leitura de DXF: vira uma lista de traços em cm, para servir de fundo na planta. */
import type { Pt } from './types';

type Pair = [number, string];
interface Entity { type: string; v: Map<number, string[]>; }
export interface Drawing { lines: Pt[][]; x0: number; y0: number; x1: number; y1: number }

const LIMIT = 120_000;
/** cm por unidade, conforme $INSUNITS. */
const UNITS: Record<number, number> = { 1: 2.54, 2: 30.48, 4: 0.1, 5: 1, 6: 100, 14: 10 };

const num = (e: Entity, c: number, or = 0) => Number(e.v.get(c)?.[0] ?? or) || 0;
function arc(c: Pt, rx: number, ry: number, a0: number, a1: number, rot = 0): Pt[] {
  const span = a1 <= a0 + 1e-9 ? a1 + Math.PI * 2 - a0 : a1 - a0, n = Math.max(6, Math.ceil(span / 0.18));
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (span * i) / n, x = rx * Math.cos(a), y = ry * Math.sin(a); return { x: c.x + x * Math.cos(rot) - y * Math.sin(rot), y: c.y + x * Math.sin(rot) + y * Math.cos(rot) }; });
}
/** Trecho de polilinha com curvatura (bulge = tangente de 1/4 do ângulo). */
function bulge(a: Pt, b: Pt, k: number): Pt[] {
  if (Math.abs(k) < 1e-6) return [b];
  const th = 4 * Math.atan(k), dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
  if (L < 1e-9) return [b];
  const r = L / 2 / Math.sin(th / 2), h = r * Math.cos(th / 2), c = { x: (a.x + b.x) / 2 - (dy / L) * h, y: (a.y + b.y) / 2 + (dx / L) * h }, a0 = Math.atan2(a.y - c.y, a.x - c.x), n = Math.max(2, Math.ceil(Math.abs(th) / 0.18));
  return Array.from({ length: n }, (_, i) => { const t = a0 + (th * (i + 1)) / n, R = Math.abs(r); return { x: c.x + R * Math.cos(t), y: c.y + R * Math.sin(t) }; });
}

export function readDxf(text: string): Drawing {
  if (text.startsWith('AutoCAD Binary')) throw new Error('Este DXF é binário. Salve como DXF de texto (ASCII).');
  const raw = text.split(/\r\n|\r|\n/), pairs: Pair[] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) pairs.push([Number(raw[i]), raw[i + 1].trim()]);
  let units = 0;
  const at = pairs.findIndex((p) => p[0] === 9 && p[1] === '$INSUNITS');
  if (at >= 0) units = Number(pairs[at + 1]?.[1]) || 0;

  const blocks = new Map<string, { base: Pt; list: Entity[] }>(), main: Entity[] = [];
  let section = '', block: { base: Pt; list: Entity[] } | null = null, e: Entity | null = null, poly: Entity | null = null;
  const close = () => {
    if (!e) return;
    if (e.type === 'BLOCK') { block = { base: { x: num(e, 10), y: num(e, 20) }, list: [] }; blocks.set(e.v.get(2)?.[0] ?? '', block); }
    else if (e.type === 'ENDBLK') block = null;
    else if (e.type === 'POLYLINE') { poly = e; e.v.set(10, []); e.v.set(20, []); e.v.set(42, []); (block?.list ?? (section === 'ENTITIES' ? main : [])).push(e); }
    else if (e.type === 'VERTEX' && poly) { poly.v.get(10)!.push(String(num(e, 10))); poly.v.get(20)!.push(String(num(e, 20))); poly.v.get(42)!.push(String(num(e, 42))); }
    else if (e.type === 'SEQEND') poly = null;
    else if (block) block.list.push(e);
    else if (section === 'ENTITIES') main.push(e);
    e = null;
  };
  for (let i = 0; i < pairs.length; i++) {
    const [c, v] = pairs[i];
    if (c === 0) { close(); if (v === 'SECTION') { section = pairs[i + 1]?.[1] ?? ''; continue; } if (v === 'ENDSEC') { section = ''; continue; } e = { type: v, v: new Map() }; continue; }
    if (!e) continue;
    // Nas polilinhas leves, cada vértice sem curvatura não traz o código 42: guarda na posição certa.
    if (e.type === 'LWPOLYLINE' && c === 42) { const n = (e.v.get(10)?.length ?? 1) - 1, l = e.v.get(42) ?? []; l[n] = v; e.v.set(42, l); continue; }
    const l = e.v.get(c);
    if (l) l.push(v); else e.v.set(c, [v]);
  }
  close();

  const lines: Pt[][] = [];
  const walk = (list: Entity[], go: (p: Pt) => Pt, depth: number) => {
    for (const k of list) {
      if (lines.length > LIMIT) return;
      if (num(k, 67) === 1 || num(k, 60) === 1) continue;
      const p = { x: num(k, 10), y: num(k, 20) }, push = (l: Pt[]) => l.length > 1 && lines.push(l.map(go));
      if (k.type === 'LINE') push([p, { x: num(k, 11), y: num(k, 21) }]);
      else if (k.type === 'CIRCLE') push(arc(p, num(k, 40), num(k, 40), 0, Math.PI * 2));
      else if (k.type === 'ARC') push(arc(p, num(k, 40), num(k, 40), (num(k, 50) * Math.PI) / 180, (num(k, 51) * Math.PI) / 180));
      else if (k.type === 'ELLIPSE') { const mx = num(k, 11), my = num(k, 21), R = Math.hypot(mx, my); push(arc(p, R, R * num(k, 40, 1), num(k, 41), num(k, 42, Math.PI * 2), Math.atan2(my, mx))); }
      else if (k.type === 'SOLID' || k.type === '3DFACE') push([p, { x: num(k, 11), y: num(k, 21) }, { x: num(k, 13), y: num(k, 23) }, { x: num(k, 12), y: num(k, 22) }, p]);
      else if (k.type === 'SPLINE') { const xs = k.v.get(11) ?? k.v.get(10) ?? [], ys = k.v.get(21) ?? k.v.get(20) ?? []; push(xs.map((x, i) => ({ x: Number(x), y: Number(ys[i]) }))); }
      else if (k.type === 'LWPOLYLINE' || k.type === 'POLYLINE') {
        const xs = k.v.get(10) ?? [], ys = k.v.get(20) ?? [], b = k.v.get(42) ?? [], v = xs.map((x, i) => ({ x: Number(x), y: Number(ys[i]) }));
        if (v.length < 2) continue;
        const l = [v[0]];
        for (let i = 1; i < v.length; i++) l.push(...bulge(v[i - 1], v[i], Number(b[i - 1] ?? 0)));
        if (num(k, 70) & 1) l.push(...bulge(v.at(-1)!, v[0], Number(b[v.length - 1] ?? 0)));
        push(l);
      } else if (k.type === 'INSERT' && depth < 5) {
        const b = blocks.get(k.v.get(2)?.[0] ?? '');
        if (!b) continue;
        const sx = num(k, 41, 1) || 1, sy = num(k, 42, 1) || 1, r = (num(k, 50) * Math.PI) / 180;
        walk(b.list, (q) => { const x = (q.x - b.base.x) * sx, y = (q.y - b.base.y) * sy; return go({ x: p.x + x * Math.cos(r) - y * Math.sin(r), y: p.y + x * Math.sin(r) + y * Math.cos(r) }); }, depth + 1);
      }
    }
  };
  walk(main, (p) => p, 0);
  const all = lines.flat().filter((p) => Number.isFinite(p.x + p.y));
  if (!all.length) throw new Error('Não achei linhas neste DXF.');
  // Laços, porque uma planta grande tem pontos demais para Math.min(...).
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of all) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const span = Math.max(x1 - x0, y1 - y0) || 1;
  // Sem unidade no arquivo, deduz pelo tamanho: uma casa tem de 3 a 100 m.
  const k = UNITS[units] ?? (span < 120 ? 100 : span < 10_000 ? 1 : 0.1);
  return { lines: lines.map((l) => l.map((p) => ({ x: p.x * k, y: -p.y * k }))), x0: x0 * k, x1: x1 * k, y0: -y1 * k, y1: -y0 * k };
}
