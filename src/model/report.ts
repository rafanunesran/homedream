/** Quantidades, custos e arquivos de troca (CSV e DXF). */
import type { Floor, Project } from './types';
import { AREAS, colorName, FLOORS, itemDef, LINES, WALL_TEX } from './catalog';
import { cobogoGrid, COBOGOS } from './cobogo';
import { earthTube, tubeHeights } from './earthTube';
import { openingName, styleOf } from './openings';
import { MODS } from './kitchen';
import { lerp, roomFaces, signedArea, unit, wallLen, wallShape } from './geometry';
import { outline } from './bend';
import { SOFFITS } from './soffit';
import { ROOF_TYPES } from './roofTypes';
import { fitsKind, panelGrid, roofFaces, ROOF_EXTRAS, type Face3 } from './roof';
import { areaOf, roofArea } from './roofArea';
import { AREA_PRICE, FLOOR_PRICE, itemPrice, LINE_PRICE, MOD_PRICE, OPENING_PRICE, ROOF_DECOR, ROOF_PRICE, SOFFIT_PRICE, STYLE_FACTOR, WALL_PRICE, type Side } from './prices';
import { budget } from './budget';
import { coreOf, madeName, madeOf, withMade } from './walls';
import { slabOf, STRUCT } from './structure';

/**
 * Uma linha da lista. `guess` é o preço unitário de partida (padrão médio, São Paulo) e `cut` diz como o padrão de acabamento o muda.
 * Obra tem o preço ajustado pelo estado; decoração, não.
 */
export interface Row { key: string; name: string; group: string; qty: number; unit: string; note?: string; side: Side; guess: number; cut: 'bruto' | 'fino' | 'item' }
type Draft = Omit<Row, 'side' | 'cut'> & Partial<Pick<Row, 'side' | 'cut'>>;
const add = (m: Map<string, Row>, r: Draft) => {
  if (!(r.qty > 0)) return;
  const o = m.get(r.key);
  // Itens iguais de tamanhos diferentes: o preço unitário vira a média.
  if (o) { o.guess = (o.guess * o.qty + r.guess * r.qty) / (o.qty + r.qty); o.qty += r.qty; } else m.set(r.key, { side: 'obra', cut: 'fino', ...r });
};
/** Peça maior ou menor que a do catálogo custa mais ou menos, mas não na mesma proporção. */
const scale = (i: { w: number; d: number; h: number }, d: { w: number; d: number; h: number }) => Math.min(8, Math.max(0.3, ((i.w * i.d * i.h) / (d.w * d.d * d.h) || 1) ** 0.8));
const faceArea = (f: Face3) => {
  const one = (l: number[][]) => { let x = 0, y = 0, z = 0; l.forEach((a, i) => { const b = l[(i + 1) % l.length]; x += a[1] * b[2] - a[2] * b[1]; y += a[2] * b[0] - a[0] * b[2]; z += a[0] * b[1] - a[1] * b[0]; }); return Math.hypot(x, y, z) / 2; };
  return one(f) - (f.holes ?? []).reduce((s, h) => s + one(h), 0);
};

/** Área construída de cada andar, em m²: cômodos cobertos mais as paredes deles. */
export function builtArea(p: Project) {
  return p.floors.map((f, n) => {
    const bare = new Set(roofArea(f, p.floors.slice(n + 1)).bare.filter((r) => r.open > 0.6).map((r) => r.room.id));
    const rooms = roomFaces(f), sum = (l: typeof rooms) => l.reduce((s, r) => s + r.face.area, 0), all = sum(rooms), inside = sum(rooms.filter((r) => !bare.has(r.room.id)));
    const walls = f.walls.reduce((s, w) => s + (w.hidden || w.state === 'demolir' ? 0 : wallLen(w) * w.thickness), 0);
    return (inside + (all ? (walls * inside) / all : 0)) / 1e4;
  });
}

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

export function quantities(raw: Project) {
  const p = withMade(raw);
  const items = new Map<string, Row>(), works = new Map<string, Row>();
  const rooms: { floor: string; name: string; area: number; perimeter: number; walls: number }[] = [];
  const reform = p.budget?.work === 'reforma', built = builtArea(p), total = built.reduce((s, v) => s + v, 0);
  if (!reform && total > 0) {
    const all = (key: string, name: string, group: string, qty: number, guess: number, note?: string, cut: Row['cut'] = 'bruto') => add(works, { key, name, group, qty, unit: 'm²', guess, note, cut });
    all('etapa:canteiro', 'Preparo do terreno, canteiro e limpeza', 'Fundação e estrutura', total, 90, 'por m² construído');
    all('etapa:fundacao', 'Fundação', 'Fundação e estrutura', Math.max(...built), 260, 'área do maior andar');
    all('etapa:estrutura', 'Pilares e vigas', 'Fundação e estrutura', total, 230, 'por m² construído');
    // Preço de 12 cm: metade é concreto e aço, que crescem com a espessura; fôrma e mão de obra quase não mudam.
    const deep = p.floors.reduce((s, f, n) => s + slabOf(f, { ...STRUCT, ...p.struct }) * built[n], 0) / total;
    all('etapa:laje', 'Laje', 'Fundação e estrutura', total, Math.round(240 * (0.5 + deep / 24)), `uma laje sobre cada andar, com ${deep.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} cm${p.floors.length > 1 ? ' em média' : ''}`);
    all('etapa:subsolo', 'Escavação e contenção do subsolo', 'Fundação e estrutura', built.reduce((s, v, n) => s + (p.floors[n].sub ? v : 0), 0), 450);
    all('etapa:eletrica', 'Instalação elétrica', 'Instalações', total, 170, 'com fios, quadro, tomadas e interruptores', 'fino');
    all('etapa:hidraulica', 'Água e esgoto', 'Instalações', total, 150, 'com canos, registros e pontos de água', 'fino');
    const cover = p.floors.at(-1)!.roof;
    p.floors.forEach((f, n) => {
      const over = p.floors.slice(n + 1), flat = areaOf(roofArea(f, over).area) / 1e4;
      if (!cover) all('cobertura:suposta', 'Telhado de telha cerâmica', 'Cobertura', flat * 1.2, 230, 'suposto, porque a planta ainda não tem telhado');
      else if (cover.kind === 'plana') all('cobertura:laje', 'Impermeabilização da laje de cobertura', 'Cobertura', flat, 130);
      else all(`cobertura:${cover.kind}`, ROOF_TYPES[cover.kind].what, 'Cobertura', roofFaces(f, cover, over).top.reduce((s, k) => s + faceArea(k), 0) / 1e4, ROOF_TYPES[cover.kind].price, cover.kind === 'embutido' ? 'com estrutura, calhas e platibanda' : 'com estrutura, calhas e beiral');
    });
  }
  for (const f of p.floors) {
    let inner = 0;
    for (const i of f.items) { const d = itemDef(i.type), own = i.type === 'modelo', m = i.mod && MOD_PRICE[i.mod.kind], k = own ? null : itemPrice(d), free = !!k?.point && !reform; add(items, { side: m || own ? 'decor' : k!.side, cut: 'item', guess: m ? (m[0] * i.w * i.h) / 1e4 + m[1] : own || free ? 0 : k!.price * (k!.point ? 1 : scale(i, d)), key: i.type === 'modelo' ? `modelo:${i.label ?? ''}` : i.mod ? `mod:${i.mod.kind}:${Math.round(i.w)}` : i.type, name: i.type === 'modelo' ? i.label || d.name : i.mod ? `${MODS[i.mod.kind].name} planejado` : d.name, group: d.also === 'Pet' ? 'Pet' : d.group, qty: 1, unit: 'un', note: free ? 'já entra em Instalações' : own ? 'modelo seu: digite o preço' : `${Math.round(i.w)} × ${Math.round(i.d)} × ${Math.round(i.h)} cm` }); }
    for (const o of f.openings) if (o.kind !== 'vao' && o.kind !== 'arco') add(works, { key: `ab:${o.style ?? o.kind}:${Math.round(o.width)}x${Math.round(o.height)}`, name: `${openingName(o)} ${Math.round(o.width)} × ${Math.round(o.height)} cm`, group: 'Portas e janelas', qty: 1, unit: 'un', guess: styleOf(o)?.cobogo ? 0 : (OPENING_PRICE[o.kind] ?? 0) * (STYLE_FACTOR[o.style ?? ''] ?? 1) * Math.max(0.5, (o.width * o.height) / 1e4), note: styleOf(o)?.cobogo ? 'as peças estão em Paredes' : 'instalada' });
    for (const { room, face } of roomFaces(f)) {
      const w = wallArea(f, face);
      rooms.push({ floor: f.name, name: room.name, area: face.area / 1e4, perimeter: w.perimeter / 100, walls: w.area / 1e4 });
      inner += w.perimeter * f.height;
      // 10% a mais para recortes e perdas.
      add(works, { key: `piso:${room.floor}`, name: `Piso: ${FLOORS[room.floor].name}`, group: 'Revestimentos', qty: (face.area / 1e4) * 1.1, unit: 'm²', note: 'colocado, com 10% de sobra', guess: FLOOR_PRICE[room.floor] });
      if (!reform && !['grama', 'areia', 'deck'].includes(room.floor)) add(works, { key: 'contrapiso', name: 'Contrapiso', group: 'Revestimentos', qty: face.area / 1e4, unit: 'm²', guess: 62, cut: 'bruto' });
      if (room.soffit) add(works, { key: `forro:${room.soffit.kind}`, name: `Forro: ${SOFFITS[room.soffit.kind].toLowerCase()}`, group: 'Revestimentos', qty: face.area / 1e4, unit: 'm²', guess: SOFFIT_PRICE[room.soffit.kind] });
      if (room.baseboard) add(works, { key: 'rodape', name: 'Rodapé', group: 'Revestimentos', qty: w.perimeter / 100, unit: 'm', guess: 38 });
      const m2 = w.area / 1e4;
      if (room.wallImg) add(works, { key: 'papel', name: 'Papel de parede', group: 'Pintura e papel', qty: m2, unit: 'm²', guess: 110, side: 'decor' });
      else if (room.wallTex) add(works, { key: `parede-rev:${room.wallTex}`, name: `Parede: ${WALL_TEX[room.wallTex].toLowerCase()}`, group: room.wallTex === 'listras' ? 'Pintura e papel' : 'Revestimentos', qty: m2, unit: 'm²', guess: WALL_PRICE[room.wallTex], side: room.wallTex === 'listras' ? 'decor' : 'obra' });
      else add(works, { key: `pintura:${room.wallColor}`, name: `Pintura de parede ${colorName(room.wallColor)}`, group: 'Pintura', qty: m2, unit: 'm²', guess: 55, note: 'com massa e duas demãos' });
      if (!room.noCeiling) add(works, { key: 'pintura:teto', name: 'Pintura de teto', group: 'Pintura', qty: face.area / 1e4, unit: 'm²', guess: 48, note: 'com massa e duas demãos' });
    }
    for (const w of f.walls) if (!w.hidden && (!reform || w.state)) add(works, { guess: w.state === 'demolir' ? 67 : w.cobogo ? 90 : w.glass ? 800 : madeOf(w)?.price(coreOf(w)) ?? 202 + 3 * w.thickness, cut: w.glass ? 'fino' : 'bruto', key: w.state === 'demolir' ? 'demolir' : w.cobogo ? 'cobogo' : w.glass ? 'vidro' : w.made ? `parede:${w.made}:${w.fbk ?? ''}:${w.thickness}` : `parede:${w.thickness}`, name: w.state === 'demolir' ? 'Demolir parede' : w.cobogo ? 'Parede de cobogó' : w.glass ? 'Parede de vidro' : w.made ? `${madeName(w)}, parede de ${w.thickness} cm` : `Parede de ${w.thickness} cm`, group: 'Paredes', qty: (wallLen(w) * (((w.height ?? f.height) + (w.heightB ?? w.height ?? f.height)) / 2)) / 1e4, unit: 'm²', note: w.state === 'demolir' || w.glass ? 'sem descontar vãos' : w.cobogo ? 'só a colocação; as peças estão abaixo' : w.made && !madeOf(w)!.skin ? 'sem descontar vãos' : madeOf(w)?.grades ? 'com reboco dos dois lados, sem graute, armação nem desconto de vãos' : 'com reboco dos dois lados, sem descontar vãos' });
    if (!reform) {
      const faces = f.walls.reduce((s, w) => s + (w.hidden || w.glass || w.cobogo || w.state === 'demolir' ? 0 : 2 * wallLen(w) * (w.height ?? f.height)), 0);
      if (!f.sub) add(works, { key: 'pintura:fora', name: 'Pintura de fora', group: 'Pintura', qty: (faces - inner) / 1e4, unit: 'm²', guess: 60, note: 'com textura ou selador' });
    }
    const vazado = (model: string, w: number, h: number, size?: number) => { const c = { model, size }, g = cobogoGrid(w, h, c), s = size ?? COBOGOS[model].size; if (w > 5 && h > 5) add(works, { key: `cobogo:${model}:${s}`, name: `Cobogó ${COBOGOS[model].name.toLowerCase()} ${s} × ${s} cm`, group: 'Paredes', qty: g.nx * g.nz, unit: 'un', guess: 28, note: 'sem sobra para quebras' }); };
    for (const w of f.walls) if (w.cobogo && !w.hidden && w.state !== 'demolir') {
      const L = wallLen(w), h = w.height ?? f.height, ops = f.openings.filter((o) => o.wallId === w.id), s = w.cobogo.size ?? COBOGOS[w.cobogo.model].size, g = cobogoGrid(L, h, w.cobogo);
      // Desconta as peças que cairiam dentro das portas e janelas.
      const out = ops.reduce((n, o) => n + (o.width * Math.min(o.height, h - o.sill)) / (g.w * g.h), 0);
      add(works, { key: `cobogo:${w.cobogo.model}:${s}`, name: `Cobogó ${COBOGOS[w.cobogo.model].name.toLowerCase()} ${s} × ${s} cm`, group: 'Paredes', qty: Math.max(0, Math.ceil(g.nx * g.nz - out)), unit: 'un', guess: 28, note: 'sem sobra para quebras' });
    }
    for (const e of f.roof?.extras ?? []) if (fitsKind(f.roof!, e.kind)) {
      const g = panelGrid(e), size = `${Math.round(e.w)} × ${Math.round(e.d)}`;
      if (e.kind === 'solar') add(works, { key: 'telhado:solar', name: 'Placa solar', group: 'Telhado', qty: g.cols * g.rows, unit: 'un', guess: ROOF_PRICE.solar, note: 'com inversor e instalação' });
      else add(works, { key: `telhado:${e.kind}:${size}`, name: `${ROOF_EXTRAS[e.kind].name} ${size} cm`, group: 'Telhado', qty: 1, unit: 'un', side: ROOF_DECOR.has(e.kind) ? 'decor' : 'obra', guess: (ROOF_PRICE[e.kind] ?? 800) * scale(e, ROOF_EXTRAS[e.kind]) });
    }
    for (const o of f.openings) { const c = styleOf(o)?.cobogo; if (c) vazado(c, o.width, o.height); }
    for (const l of f.lines ?? []) if (l.kind === 'canadense') {
      add(works, { key: `tubo:${l.w}`, name: `Tubo enterrado Ø ${Math.round(l.w)} cm`, group: 'Poço canadense', qty: earthTube(l).total, unit: 'm', guess: 140, note: 'com escavação e as duas subidas' });
      add(works, { key: 'poco:kit', name: 'Entrada de ar com filtro, caixa de condensado, ventilador e saída', group: 'Poço canadense', qty: 1, unit: 'un', guess: 2800 });
      const t = tubeHeights(p, f, l);
      if (t.vent) add(works, { key: 'poco:saida', name: 'Duto de saída de ar quente, com chapéu', group: 'Poço canadense', qty: (t.vent.to - t.vent.from) / 100, unit: 'm', guess: 160 });
      if (t.intake) add(works, { key: 'poco:alto', name: 'Duto isolado de captação até o telhado', group: 'Poço canadense', qty: t.intake / 100, unit: 'm', guess: 220 });
    }
    for (const a of f.areas ?? []) if (AREA_PRICE[a.kind]) add(works, { key: `area:${a.kind}`, name: AREAS[a.kind].name, group: 'Área externa', qty: Math.abs(signedArea(a.pts)) / 1e4, unit: 'm²', guess: AREA_PRICE[a.kind]! });
    for (const l of f.lines ?? []) if (LINE_PRICE[l.kind]) add(works, { key: `linha:${l.kind}`, name: LINES[l.kind].name, group: 'Área externa', qty: l.pts.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - l.pts[i].x, q.y - l.pts[i].y), 0) / 100, unit: 'm', guess: LINE_PRICE[l.kind]! * (l.kind === 'muro' ? (l.h || 200) / 200 : 1) });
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
  const b = budget(p), name = { obra: 'Obra', decor: 'Decoração', fora: 'Fora da conta' };
  const rows = [['Parte', 'Grupo', 'Item', 'Quantidade', 'Unidade', 'Preço unitário', 'Total', 'Preço', 'Observação'].map(cell),
    ...b.rows.map((r) => [name[r.side], r.group, r.name, r.qty, r.unit, r.price, r.sum, r.typed ? 'digitado' : 'estimado', r.note ?? ''].map(cell)),
    ...([['Total da obra', b.obra], ['Total da decoração', b.decor], ['Total', b.total]] as const).map(([t, v]) => ['', '', t, '', '', '', v, '', ''].map(cell))];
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
  for (const i of f.items) { loop('MOVEIS', outline(i)); }
  for (const l of f.lines ?? []) l.pts.slice(1).forEach((p, i) => line('LINHAS', l.pts[i], p));
  for (const a of f.areas ?? []) loop('AREAS', a.pts);
  for (const { room, face } of roomFaces(f)) { text('TEXTOS', room, 14, room.name); text('TEXTOS', { x: room.x, y: room.y + 20 }, 11, `${(face.area / 1e4).toFixed(1)} m2`); }
  for (const l of f.labels ?? []) text('TEXTOS', l, l.size, l.text);
  for (const d of f.dims ?? []) { line('COTAS', d.a, d.b); text('COTAS', lerp(d.a, d.b, 0.5), 10, (Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y) / 100).toFixed(2)); }
  out.push(0, 'ENDSEC', 0, 'EOF');
  return out.join('\r\n');
}
