/** Quantidades, custos e arquivos de troca (CSV e DXF). */
import type { Floor, Project } from './types';
import { AREAS, colorName, FLOORS, itemDef } from './catalog';
import { cobogoGrid, COBOGOS } from './cobogo';
import { earthTube, tubeHeights } from './earthTube';
import { openingName, styleOf } from './openings';
import { MODS } from './kitchen';
import { lerp, roomFaces, signedArea, unit, wallLen, wallShape } from './geometry';
import { corners } from './arrange';
import { SOFFITS } from './soffit';
import { fitsKind, panelGrid, ROOF_EXTRAS } from './roof';

export interface Row { key: string; name: string; group: string; qty: number; unit: string; note?: string }
const add = (m: Map<string, Row>, r: Row) => { const o = m.get(r.key); if (o) o.qty += r.qty; else m.set(r.key, { ...r }); };

/** Área das paredes de um cômodo, já sem portas e janelas. */
export function wallArea(floor: Floor, face: { inner: { x: number; y: number }[]; poly: { x: number; y: number }[] }) {
  const per = face.inner.reduce((s, p, i) => { const q = face.inner[(i + 1) % face.inner.length]; return s + Math.hypot(q.x - p.x, q.y - p.y); }, 0);
  const holes = floor.openings.reduce((s, o) => {
    const w = floor.walls.find((k) => k.id === o.wallId);
    if (!w) return s;
    const c = lerp(w.a, w.b, o.t);
    const on = face.poly.some((a, i) => { const b = face.poly[(i + 1) % face.poly.length], u = unit(a, b); const t = (c.x - a.x) * u.x + (c.y - a.y) * u.y; return t > 0 && t < Math.hypot(b.x - a.x, b.y - a.y) && Math.abs((c.x - a.x) * u.y - (c.y - a.y) * u.x) < 2; });
    return on ? s + o.width * Math.min(o.height, floor.height) : s;
  }, 0);
  return { perimeter: per, area: Math.max(0, per * floor.height - holes) };
}

export function quantities(p: Project) {
  const items = new Map<string, Row>(), works = new Map<string, Row>();
  const rooms: { floor: string; name: string; area: number; perimeter: number; walls: number }[] = [];
  for (const f of p.floors) {
    for (const i of f.items) { const d = itemDef(i.type); add(items, { key: i.type === 'modelo' ? `modelo:${i.label ?? ''}` : i.mod ? `mod:${i.mod.kind}:${Math.round(i.w)}` : i.type, name: i.type === 'modelo' ? i.label || d.name : i.mod ? `${MODS[i.mod.kind].name} planejado` : d.name, group: d.group, qty: 1, unit: 'un', note: `${Math.round(i.w)} × ${Math.round(i.d)} × ${Math.round(i.h)} cm` }); }
    for (const o of f.openings) if (o.kind !== 'vao' && o.kind !== 'arco') add(works, { key: `ab:${o.style ?? o.kind}:${Math.round(o.width)}x${Math.round(o.height)}`, name: `${openingName(o)} ${Math.round(o.width)} × ${Math.round(o.height)} cm`, group: 'Portas e janelas', qty: 1, unit: 'un' });
    for (const { room, face } of roomFaces(f)) {
      const w = wallArea(f, face);
      rooms.push({ floor: f.name, name: room.name, area: face.area / 1e4, perimeter: w.perimeter / 100, walls: w.area / 1e4 });
      // 10% a mais para recortes e perdas.
      add(works, { key: `piso:${room.floor}`, name: `Piso: ${FLOORS[room.floor].name}`, group: 'Revestimentos', qty: (face.area / 1e4) * 1.1, unit: 'm²', note: 'com 10% de sobra' });
      if (room.soffit) add(works, { key: `forro:${room.soffit.kind}`, name: `Forro: ${SOFFITS[room.soffit.kind].toLowerCase()}`, group: 'Revestimentos', qty: face.area / 1e4, unit: 'm²' });
      if (room.baseboard) add(works, { key: 'rodape', name: 'Rodapé', group: 'Revestimentos', qty: w.perimeter / 100, unit: 'm' });
      add(works, { key: `tinta:${room.wallColor}`, name: `Tinta de parede ${colorName(room.wallColor)}`, group: 'Pintura', qty: ((w.area / 1e4) * 2) / 11, unit: 'L', note: 'duas demãos, 11 m² por litro' });
      if (!room.noCeiling) add(works, { key: 'forro', name: 'Pintura de teto', group: 'Pintura', qty: ((face.area / 1e4) * 2) / 11, unit: 'L', note: 'duas demãos' });
    }
    for (const w of f.walls) if (!w.hidden) add(works, { key: w.state === 'demolir' ? 'demolir' : w.cobogo ? 'cobogo' : w.glass ? 'vidro' : `parede:${w.thickness}`, name: w.state === 'demolir' ? 'Demolir parede' : w.cobogo ? 'Parede de cobogó' : w.glass ? 'Parede de vidro' : `Parede de ${w.thickness} cm`, group: 'Paredes', qty: (wallLen(w) * (((w.height ?? f.height) + (w.heightB ?? w.height ?? f.height)) / 2)) / 1e4, unit: 'm²', note: 'sem descontar vãos' });
    const vazado = (model: string, w: number, h: number, size?: number) => { const c = { model, size }, g = cobogoGrid(w, h, c), s = size ?? COBOGOS[model].size; if (w > 5 && h > 5) add(works, { key: `cobogo:${model}:${s}`, name: `Cobogó ${COBOGOS[model].name.toLowerCase()} ${s} × ${s} cm`, group: 'Paredes', qty: g.nx * g.nz, unit: 'un', note: 'sem sobra para quebras' }); };
    for (const w of f.walls) if (w.cobogo && !w.hidden && w.state !== 'demolir') {
      const L = wallLen(w), h = w.height ?? f.height, ops = f.openings.filter((o) => o.wallId === w.id), s = w.cobogo.size ?? COBOGOS[w.cobogo.model].size, g = cobogoGrid(L, h, w.cobogo);
      // Desconta as peças que cairiam dentro das portas e janelas.
      const out = ops.reduce((n, o) => n + (o.width * Math.min(o.height, h - o.sill)) / (g.w * g.h), 0);
      add(works, { key: `cobogo:${w.cobogo.model}:${s}`, name: `Cobogó ${COBOGOS[w.cobogo.model].name.toLowerCase()} ${s} × ${s} cm`, group: 'Paredes', qty: Math.max(0, Math.ceil(g.nx * g.nz - out)), unit: 'un', note: 'sem sobra para quebras' });
    }
    for (const e of f.roof?.extras ?? []) if (fitsKind(f.roof!, e.kind)) {
      const g = panelGrid(e), size = `${Math.round(e.w)} × ${Math.round(e.d)}`;
      if (e.kind === 'solar') add(works, { key: 'telhado:solar', name: 'Placa solar', group: 'Telhado', qty: g.cols * g.rows, unit: 'un' });
      else add(works, { key: `telhado:${e.kind}:${size}`, name: `${ROOF_EXTRAS[e.kind].name} ${size} cm`, group: 'Telhado', qty: 1, unit: 'un' });
    }
    for (const o of f.openings) { const c = styleOf(o)?.cobogo; if (c) vazado(c, o.width, o.height); }
    for (const l of f.lines ?? []) if (l.kind === 'canadense') {
      add(works, { key: `tubo:${l.w}`, name: `Tubo enterrado Ø ${Math.round(l.w)} cm`, group: 'Poço canadense', qty: earthTube(l).total, unit: 'm', note: 'com as duas subidas' });
      add(works, { key: 'poco:kit', name: 'Entrada de ar com filtro, caixa de condensado, ventilador e saída', group: 'Poço canadense', qty: 1, unit: 'un' });
      const t = tubeHeights(p, f, l);
      if (t.vent) add(works, { key: 'poco:saida', name: 'Duto de saída de ar quente, com chapéu', group: 'Poço canadense', qty: (t.vent.to - t.vent.from) / 100, unit: 'm' });
      if (t.intake) add(works, { key: 'poco:alto', name: 'Duto isolado de captação até o telhado', group: 'Poço canadense', qty: t.intake / 100, unit: 'm' });
    }
    for (const a of f.areas ?? []) if (AREAS[a.kind].floor || a.kind === 'agua') add(works, { key: `area:${a.kind}`, name: AREAS[a.kind].name, group: 'Área externa', qty: Math.abs(signedArea(a.pts)) / 1e4, unit: 'm²' });
  }
  const sort = (m: Map<string, Row>) => [...m.values()].sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
  return { items: sort(items), works: sort(works), rooms };
}

/** Texto que começa com =, +, - ou @ ganha aspas simples para a planilha não tratar como fórmula. */
const cell = (v: string | number) => {
  if (typeof v === 'number') return v.toFixed(2).replace('.', ',');
  const s = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return `"${s.replace(/"/g, '""')}"`;
};
export function csv(p: Project) {
  const { items, works } = quantities(p), price = (k: string) => p.prices?.[k] ?? 0;
  const rows = [['Grupo', 'Item', 'Quantidade', 'Unidade', 'Preço unitário', 'Total', 'Observação'].map(cell),
    ...[...items, ...works].map((r) => [r.group, r.name, r.qty, r.unit, price(r.key), r.qty * price(r.key), r.note ?? ''].map(cell))];
  return `\ufeff${rows.map((r) => r.join(';')).join('\r\n')}`;
}

/** Planta em DXF (R12), em centímetros, com uma camada por assunto. */
export function dxf(f: Floor) {
  const out: (string | number)[] = [0, 'SECTION', 2, 'ENTITIES'];
  const n = (v: number) => v.toFixed(2);
  const line = (layer: string, a: { x: number; y: number }, b: { x: number; y: number }) => out.push(0, 'LINE', 8, layer, 10, n(a.x), 20, n(-a.y), 30, 0, 11, n(b.x), 21, n(-b.y), 31, 0);
  const loop = (layer: string, l: { x: number; y: number }[]) => l.forEach((p, i) => line(layer, p, l[(i + 1) % l.length]));
  // O R12 só aceita ASCII: letras acentuadas viram \U+XXXX.
  const text = (layer: string, p: { x: number; y: number }, h: number, s: string) => out.push(0, 'TEXT', 8, layer, 10, n(p.x), 20, n(-p.y), 30, 0, 40, h, 1, s.replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7e]/g, (c) => `\\U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`));
  for (const w of f.walls) loop(w.hidden ? 'DIVISORIAS' : 'PAREDES', wallShape(w, f.walls).poly);
  for (const o of f.openings) {
    const w = f.walls.find((k) => k.id === o.wallId);
    if (!w) continue;
    const u = unit(w.a, w.b), c = lerp(w.a, w.b, o.t), h = w.thickness / 2, at = (s: number, t: number) => ({ x: c.x + u.x * s - u.y * t, y: c.y + u.y * s + u.x * t });
    loop(o.sill > 0 ? 'JANELAS' : 'PORTAS', [at(-o.width / 2, -h), at(o.width / 2, -h), at(o.width / 2, h), at(-o.width / 2, h)]);
  }
  for (const i of f.items) { loop('MOVEIS', corners(i)); }
  for (const l of f.lines ?? []) l.pts.slice(1).forEach((p, i) => line('LINHAS', l.pts[i], p));
  for (const a of f.areas ?? []) loop('AREAS', a.pts);
  for (const { room, face } of roomFaces(f)) { text('TEXTOS', room, 14, room.name); text('TEXTOS', { x: room.x, y: room.y + 20 }, 11, `${(face.area / 1e4).toFixed(1)} m2`); }
  for (const l of f.labels ?? []) text('TEXTOS', l, l.size, l.text);
  for (const d of f.dims ?? []) { line('COTAS', d.a, d.b); text('COTAS', lerp(d.a, d.b, 0.5), 10, (Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y) / 100).toFixed(2)); }
  out.push(0, 'ENDSEC', 0, 'EOF');
  return out.join('\r\n');
}
