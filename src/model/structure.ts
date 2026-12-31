/**
 * Simulação estrutural aproximada: põe o peso da casa sobre as lajes, de cima para baixo, e procura onde ela fica fraca.
 * É um aviso para conversar com o engenheiro. Não dimensiona nada e nunca diz que a casa é segura.
 */
import type { Area, Floor, Item, Opening, Project, Pt, Selection, StructOpts, Wall } from './types';
import { corners } from './arrange';
import { nameOf } from './catalog';
import { stairHoles } from './stairwell';
import { beamUse, BEAMS, beamWeight, FCD, hopeful, pillarCap, reaches, slenderness, touches } from './beams';
import { embedded, SPACING, widest } from './columns';
export { hopeful, reaches };
import { detectFaces, dist, inFace, inside, lerp, project as onto, roomFaces, unit, wallLen } from './geometry';
import { coreOf, madeOf, madeName, madeWeight, stress, withMade } from './walls';
import { NU, solvePlate, spotAt, valueAt, type Plate, type Spot } from './plate';

export const STRUCT: StructOpts = { slab: 12, bearing: 'todas', cover: 'laje' };
/** Espessura da laje em cima do andar, em cm. */
export const slabOf = (f: Pick<Floor, 'slab'>, o: Pick<StructOpts, 'slab'>) => f.slab ?? o.slab;
/** Em cima do último andar pode ir só telhado e forro. */
export const hasSlab = (p: Project, n: number, o: StructOpts) => n < p.floors.length - 1 || o.cover !== 'leve' || p.floors[n].roof?.kind === 'plana';

/** Pesos em kN/m² (ou kN/m³), concreto em kN/m². Valores usuais das normas brasileiras de cargas e de concreto. */
const LOAD = { concrete: 25, finish: 1.2, live: 1.5, terrace: 2.5, coverLive: 0.5, tiles: 1.2, flat: 1.5, light: 0.8, water: 10, soil: 18 };
const EC = 24.1e6, FCTM = 2565;
/** Quanto a flecha cresce com os anos (deformação lenta). */
const CREEP = 2.32;
/** Fração do peso de uso que fica sempre lá. */
const ALWAYS = 0.3;
/** Objetos pesados: quanto da caixa deles é água, e a profundidade quando o desenho só mostra a borda. */
const WET: Record<string, { fill: number; deep?: number }> = {
  piscina: { fill: 0.9, deep: 120 }, piscinaRedonda: { fill: 0.75, deep: 120 }, piscinaRaia: { fill: 0.9, deep: 120 }, piscinaPrainha: { fill: 0.85, deep: 120 }, piscinaOrganica: { fill: 0.7, deep: 120 }, piscinaInflavel: { fill: 0.7 },
  jacuzzi: { fill: 0.6 }, hidromassagem: { fill: 0.5 }, ofuro: { fill: 0.7 }, caixaDagua: { fill: 0.7 }, cisterna: { fill: 0.9 }, lagoCarpas: { fill: 0.7, deep: 50 }, aquario: { fill: 0.4 }, boiler: { fill: 0.6 },
};

export type StructKind = 'laje' | 'balanco' | 'apoio' | 'paredeSolta' | 'abertura' | 'parede' | 'pilar' | 'viga' | 'telhado';
export interface StructIssue { key: string; n: number; level: 'erro' | 'aviso' | 'dica'; kind: StructKind; floorId: string; title: string; text: string; fix: string; sel: Selection; at: Pt;
  /** Andar em que `sel` está, quando não é o do problema. */
  selFloor?: string;
  /** Trechos sem apoio, ou paredes envolvidas, para a correção automática. */
  runs?: [Pt, Pt][]; walls?: string[] }
/** Trecho que segura a laje. `use` é o esforço dividido pelo que se costuma aceitar. */
export interface Hold { id: string; type: 'wall' | 'pillar' | 'beam'; a: Pt; b: Pt; thick: number; load: number; use: number; /** Peso que a coluna recebe da parede em que está. */ share?: number; /** Maior momento da viga, em kNm. */ moment?: number; /** Maior distância entre dois apoios da viga, em cm. */ span?: number }
/** Laje sobre um andar, com a descida final de cada nó da malha em cm. */
export interface Level {
  floorId: string; name: string; top: boolean; solid: boolean;
  x0: number; y0: number; plate: Plate | null; sink: Float64Array; most: number;
  holds: Hold[];
}
export interface StructResult { levels: Level[]; issues: StructIssue[]; /** Peso total que chega ao chão, em toneladas. */ tons: number }

const cm = (v: number) => `${(v / 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;
const sinkText = (v: number) => (v > 10 ? 'mais de 10 cm' : `cerca de ${v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} cm`);
export const tonText = (kn: number) => { const t = Math.round(kn) / 10; return t < 1 ? `${Math.round(t * 20) * 50} kg` : `${t.toLocaleString('pt-BR', { maximumFractionDigits: t < 10 ? 1 : 0 })} tonelada${t < 2 ? '' : 's'}`; };
export const wallName = (f: Floor, w: Wall, rooms: Rooms) => {
  const c = lerp(w.a, w.b, 0.5), d = unit(w.a, w.b), k = w.thickness / 2 + 8;
  const near = [1, -1].map((s) => rooms.find((r) => inFace({ x: c.x - d.y * k * s, y: c.y + d.x * k * s }, r.face))?.room.name);
  const names = [...new Set(near.filter(Boolean))];
  return names.length === 2 ? `entre ${names[0]} e ${names[1]}` : names.length ? `de ${names[0]}` : `de ${f.name}`;
};

type Rooms = ReturnType<typeof roomFaces>;
interface Force { x: number; y: number; /** Peso fixo e peso total, em kN. */ g: number; q: number }

const alive = (w: Wall) => !w.hidden && w.state !== 'demolir' && wallLen(w) > 5;
const tall = (w: Wall, f: Floor) => Math.min(w.height ?? f.height, w.heightB ?? w.height ?? f.height) >= f.height - 10;
/** O material sustenta, ou é alvenaria de vedação com colunas próximas o bastante para sustentar por ela. */
function carries(w: Wall, f: Floor, o: StructOpts) {
  const m = madeOf(w.made ? w : { ...w, made: o.made });
  return !m || m.holds || (!!m.masonry && w.thickness >= 9 && (() => { const c = embedded(w, f); return c.length > 0 && widest(w, c) <= SPACING; })());
}
/** Parede que segura a laje: inteira, de material que sustenta, da altura do andar e não marcada como só vedação. */
export const strong = (w: Wall, f: Floor, o: StructOpts) => alive(w) && !w.glass && !w.cobogo && tall(w, f) && (w.bearing ?? (o.bearing === 'todas' && w.thickness >= 9)) && carries(w, f, o);

/** Peso da parede em kN por metro, já descontando portas e janelas. */
function wallWeight(w: Wall, f: Floor) {
  const h = ((w.height ?? f.height) + (w.heightB ?? w.height ?? f.height)) / 200, L = wallLen(w) / 100;
  const holes = f.openings.filter((o) => o.wallId === w.id).reduce((s, o) => s + (o.width * o.height) / 1e4, 0);
  const each = w.glass ? 0.5 : w.cobogo ? 1.4 : madeWeight(w);
  return each * h * Math.max(0.15, 1 - holes / (h * L));
}

/** Espessura mínima da parede que sustenta, com e sem andar em cima, e quantas vezes ela a altura pode ter. */
export const MIN_WALL = { floor: 14, roof: 11.5, slim: 24 };
/** Tensão (kN/m²) que a coluna recebe quando a parede em volta chega ao limite. O concreto é umas 8 vezes mais rígido que o bloco comum. */
const SHARE = { concrete: 4000, wood: 1500 };
/** Quanto as colunas "engrossam" a parede contra a flambagem, pela distância entre elas e pela largura de cada uma. */
function stiffen(t: number, columns: ReturnType<typeof embedded>, gap: number) {
  if (!columns.length) return t;
  const wide = columns.reduce((s, c) => s + c.along, 0) / columns.length, deep = columns.reduce((s, c) => s + c.across, 0) / columns.length;
  const table: [number, number, number][] = [[6, 1.4, 2], [8, 1.3, 1.7], [10, 1.2, 1.4], [15, 1.1, 1.2], [20, 1, 1]], r = Math.min(20, Math.max(6, gap / wide)), k = Math.max(1, table.findIndex(([x]) => x >= r));
  const [x0, a0, b0] = table[k - 1], [x1, a1, b1] = table[k], u = (r - x0) / (x1 - x0), two = a0 + (a1 - a0) * u, three = b0 + (b1 - b0) * u, d = Math.min(3, Math.max(1, deep / t));
  return t * (d <= 2 ? 1 + (two - 1) * (d - 1) : two + (three - two) * (d - 2));
}
/**
 * Esforço da parede: peso que chega ao pé dela, dividido pelo que ela costuma aguentar com as colunas que tem dentro.
 * Supõe uma cinta de concreto no alto, que leva o peso às colunas. `loads` é o que cada coluna já recebe direto da laje.
 */
export function wallUse(w: Wall, f: Floor, load: number, loads: (id: string) => number = () => 0) {
  const L = wallLen(w), holes = f.openings.filter((o) => o.wallId === w.id).reduce((s, o) => s + o.width, 0), N = Math.max(0, load) + wallWeight(w, f) * (L / 100);
  const m = madeOf(w), core = coreOf(w), infill = !!m && !m.holds, columns = embedded(w, f), gap = widest(w, columns), net = Math.max(20, L - holes - columns.reduce((s, c) => s + c.along / c.walls, 0)) / 100, thick = stiffen(core, columns, gap);
  const cap = stress(w, f.height, thick), spare = columns.map((c) => Math.max(0, (0.95 * pillarCap(c.item, f.height) - loads(c.item.id)) / c.walls)), help = columns.map((c, k) => Math.min(spare[k], ((c.item.type === 'pilarMadeira' ? SHARE.wood : SHARE.concrete) * c.item.w * c.item.d) / 1e4 / c.walls));
  const sum = (l: number[]) => l.reduce((a, b) => a + b, 0), joint = infill ? Infinity : N / (net * (core / 100) * cap + sum(help));
  // Colunas próximas e fortes o bastante para levar tudo: a parede só fecha o vão.
  const alone = gap <= SPACING && w.thickness >= 9 ? N / Math.max(0.01, sum(spare)) : Infinity, framed = columns.length > 0 && alone <= 1, use = infill ? alone : framed ? Math.min(alone, joint) : joint;
  return { net, N, use, thick, framed, columns: columns.length, shares: columns.map((c, k) => ({ id: c.item.id, load: Math.min(1, use) * ((framed || infill) && alone < joint ? spare[k] : help[k]) })) };
}
/** Parede fina demais para sustentar. Com colunas que levam todo o peso, ela não precisa da espessura mínima. */
export function tooThin(w: Wall, f: Floor, floorAbove: boolean, u: Pick<ReturnType<typeof wallUse>, 'thick' | 'framed'>) {
  const m = madeOf(w), min = m ? { floor: m.min[0], roof: m.min[1], slim: m.slim } : MIN_WALL;
  // Terra não existe em parede fina, mesmo com colunas.
  return (!u.framed || min.roof >= 25) && (!m || m.holds) && (u.thick < (floorAbove ? min.floor : min.roof) || f.height / u.thick > min.slim);
}

const sortRank = { erro: 0, aviso: 1, dica: 2 };

export async function simulate(source: Project, opts: StructOpts, step: (name: string, done: number) => Promise<void> | void = () => undefined, mesh = 2600): Promise<StructResult> {
  const p = withMade(source, opts), { floors } = p, issues: Omit<StructIssue, 'n'>[] = [], levels: Level[] = [];
  let down: Force[] = [], tons = 0;

  for (let n = floors.length - 1; n >= 0; n--) {
    const f = floors[n], above = floors[n + 1], top = !above;
    await step(top ? `Peso da cobertura sobre ${f.name}` : `Peso de ${above.name} sobre ${f.name}`, (floors.length - 1 - n) / floors.length);
    const rooms = roomFaces(f), upRooms = above ? roomFaces(above) : [], faces = rooms.filter((r) => above || !r.room.noCeiling).map((r) => r.face), upFaces = above ? detectFaces(above.walls) : [];
    const solid = hasSlab(p, n, opts), deep = slabOf(f, opts), t = deep / 100, D0 = (EC * t ** 3) / 12 / (1 - NU * NU), crackM = (1.5 * FCTM * t * t) / 6, maxM = 0.251 * Math.max(0.04, t - 0.03) ** 2 * FCD;
    // Lajes sobre este andar: teto dos cômodos daqui e piso dos cômodos de cima. No subsolo, o que passa dele já é terreno.
    const decks: Pt[][] = f.sub || !above ? [] : (above.areas ?? []).filter((a) => a.kind === 'laje' || a.kind === 'deck' || a.kind === 'agua').map((a) => a.pts);
    const holes = above ? [...(above.areas ?? []).filter((a) => a.kind === 'vao').map((a) => a.pts), ...stairHoles(f)] : [];
    const covers = (q: Pt) => (faces.some((k) => inFace(q, k)) || (!f.sub && (upFaces.some((k) => inFace(q, k)) || decks.some((d) => inside(q, d))))) && !holes.some((h) => inside(q, h));

    /* ---------- Malha ---------- */
    const pts = [...faces, ...(f.sub ? [] : upFaces)].flatMap((k) => k.poly).concat(decks.flat());
    const level: Level = { floorId: f.id, name: f.name, top, solid, x0: 0, y0: 0, plate: null, sink: new Float64Array(0), most: 0, holds: [] };
    levels.unshift(level);
    const held = f.walls.filter((w) => strong(w, f, opts));
    const own = (w: Wall) => wallWeight(w, f);
    if (!pts.length) { down = f.walls.filter(alive).flatMap((w) => spread(w.a, w.b, own(w), own(w))); continue; }
    const x0 = Math.min(...pts.map((q) => q.x)), y0 = Math.min(...pts.map((q) => q.y)), W = Math.max(50, Math.max(...pts.map((q) => q.x)) - x0), H = Math.max(50, Math.max(...pts.map((q) => q.y)) - y0);
    const cell = Math.max(22, Math.sqrt((W * H) / mesh)), nx = Math.max(2, Math.round(W / cell)), ny = Math.max(2, Math.round(H / cell));
    const plate: Plate = { nx, ny, hx: W / nx / 100, hy: H / ny / 100, on: new Uint8Array(nx * ny) };
    const centre = (e: number): Pt => ({ x: x0 + ((e % nx) + 0.5) * plate.hx * 100, y: y0 + (Math.floor(e / nx) + 0.5) * plate.hy * 100 });
    for (let e = 0; e < nx * ny; e++) plate.on[e] = Number(covers(centre(e)));
    const spot = (q: Pt, reach = 0.25) => spotAt(plate, (q.x - x0) / 100, (q.y - y0) / 100, reach);

    /* ---------- Apoios ---------- */
    interface Rest { s: Spot; at: Pt; hold: Hold }
    const rests: Rest[] = [];
    const rest = (hold: Hold, l: Pt[]) => { for (const at of l) { const s = spot(at); if (s) rests.push({ s, at, hold }); } };
    for (const w of held) {
      const L = wallLen(w), k = Math.max(2, Math.ceil(L / cell)), hold: Hold = { id: w.id, type: 'wall', a: w.a, b: w.b, thick: w.thickness, load: 0, use: 0 };
      // Abertura que vai até o teto não deixa lugar para viga.
      const gaps = f.openings.filter((o) => o.wallId === w.id && f.height - o.sill - o.height < 10).map((o) => [o.t - o.width / 2 / L, o.t + o.width / 2 / L]);
      level.holds.push(hold);
      rest(hold, Array.from({ length: k + 1 }, (_, i) => i / k).filter((u) => !gaps.some(([a, b]) => u > a + 0.001 && u < b - 0.001)).map((u) => lerp(w.a, w.b, u)));
    }
    const pillars = f.items.filter(hopeful);
    const wanted = f.items.filter((i) => !i.hidden && i.bearing !== false && BEAMS.includes(i.type));
    for (const i of wanted.filter((k) => !touches(k, f))) {
      const over = i.elev >= f.height;
      issues.push({ key: `vigaBaixa:${i.id}`, level: 'dica', kind: 'viga', floorId: f.id, title: `${nameOf(i)} não encosta na laje`, text: over ? `Ela começa a ${cm(i.elev)} do chão, acima da laje, que fica a ${cm(f.height)}. Por isso não entra na conta.` : `O alto dela fica a ${cm(i.elev + i.h)} do chão e a laje fica a ${cm(f.height)}. Por isso não entra na conta.`, fix: `Se ela sustenta a laje, ${over ? 'desça' : 'suba'} a viga até encostar. Se é só enfeite, marque assim nos ajustes dela.`, sel: { type: 'item', id: i.id }, at: { x: i.x, y: i.y } });
    }
    const beams = wanted.filter((i) => touches(i, f)).map((i) => { const c = corners({ ...i, d: 0 }); return { i, a: c[0], b: c[1] }; });
    for (const i of pillars) {
      if (!reaches(i, f)) { issues.push({ key: `pilarBaixo:${i.id}`, level: 'dica', kind: 'pilar', floorId: f.id, title: `${nameOf(i)} não chega ao teto`, text: `Tem ${cm(i.elev + i.h)} de altura e o teto fica a ${cm(f.height)}. Por isso a simulação não conta com ele.`, fix: 'Se ele sustenta a laje, aumente a altura até o teto.', sel: { type: 'item', id: i.id }, at: i }); continue; }
      const hold: Hold = { id: i.id, type: 'pillar', a: i, b: i, thick: Math.min(i.w, i.d), load: 0, use: 0 };
      level.holds.push(hold);
      rest(hold, [{ x: i.x, y: i.y }]);
    }
    // Viga entre dois pilares por cima de uma parede: quem segura é a viga, e a parede só fecha o vão.
    const posts = rests.filter((r) => r.hold.type === 'pillar'), framed = beams.filter((k) => [k.a, k.b].every((q) => posts.some((r) => dist(r.at, q) < 30)));
    const relieved = (r: Rest) => r.hold.type === 'wall' && framed.some((k) => { const d = unit(k.a, k.b), e = unit(r.hold.a, r.hold.b); return Math.abs(d.x * e.y - d.y * e.x) < 0.05 && onto(r.at, k.a, k.b).d < 12; });
    const firm = rests.filter((r) => !relieved(r));
    rests.splice(0, rests.length, ...firm);
    /** Apoio da viga, a `s` cm do começo dela. */
    interface Prop { s: number; r: Rest }
    const ends = new Map<Hold, Prop[]>();
    const tipOf = (q: Pt) => firm.filter((r) => dist(r.at, q) < cell + 25).sort((r, s) => dist(r.at, q) - (r.hold.type === 'pillar' ? 30 : 0) - dist(s.at, q) + (s.hold.type === 'pillar' ? 30 : 0))[0] as Rest | undefined;
    /** Onde a linha de `a` a `b` cruza a de `c` a `d`, em cm a partir de `a`. */
    const cross = (a: Pt, b: Pt, c: Pt, d: Pt): number | null => {
      const u = unit(a, b), v = { x: d.x - c.x, y: d.y - c.y }, k = u.x * v.y - u.y * v.x;
      if (Math.abs(k) < 0.1 * dist(c, d)) return null;
      const s = ((c.x - a.x) * v.y - (c.y - a.y) * v.x) / k, t = ((c.x - a.x) * u.y - (c.y - a.y) * u.x) / k;
      return s >= 0 && s <= dist(a, b) && t >= -0.01 && t <= 1.01 ? s : null;
    };
    const overHole = (r: Rest) => { const w = held.find((k) => k.id === r.hold.id)!, L = wallLen(w), at = onto(r.at, w.a, w.b).t * L; return f.openings.some((o) => o.wallId === w.id && Math.abs(o.t * L - at) < o.width / 2); };
    /** Tudo em que a viga se apoia: o que está nas pontas e o que ela cruza no caminho. */
    const propsOf = (a: Pt, b: Pt, others: Hold[]): Prop[] => {
      const L = dist(a, b), tips = [tipOf(a), tipOf(b)], out: Prop[] = tips.flatMap((r, k) => (r ? [{ s: k * L, r }] : []));
      for (const r of firm) if (r.hold.type === 'pillar' && !tips.includes(r)) { const o = onto(r.at, a, b); if (o.d < 20) out.push({ s: o.t * L, r }); }
      // De pilar a pilar, a viga forma um quadro que tira o peso das paredes: elas não contam como apoio dela.
      const frame = tips.every((r) => r?.hold.type === 'pillar');
      if (!frame) for (const h of level.holds) if (h.type === 'wall') {
        const mine = firm.filter((r) => r.hold === h), d = unit(a, b), e = unit(h.a, h.b);
        if (Math.abs(d.x * e.y - d.y * e.x) < 0.1) { for (const r of mine) { const o = onto(r.at, a, b); if (o.d < 12 && !overHole(r)) out.push({ s: o.t * L, r }); } continue; }
        const s = cross(a, b, h.a, h.b), q = s === null ? null : lerp(a, b, s / L), r = q && mine.sort((x, y) => dist(x.at, q) - dist(y.at, q))[0];
        if (r && dist(r.at, q) < cell + 5) out.push({ s: s!, r });
      }
      for (const h of others) {
        const on = (q: Pt, s: number) => { const at = onto(q, h.a, h.b).q, k = spot(at); if (k) out.push({ s, r: { s: k, at, hold: h } }); };
        const loose = [a, b].map((q, k) => !tips[k] && onto(q, h.a, h.b).d < 25 + h.thick / 2);
        loose.forEach((yes, k) => { if (yes) on(k ? b : a, k * L); });
        const s = loose.some(Boolean) ? null : cross(a, b, h.a, h.b);
        if (s !== null) on(lerp(a, b, s / L), s);
      }
      return out.sort((x, y) => x.s - y.s).filter((k, j, l) => !j || k.s - l[j - 1].s > 1);
    };
    /** Dois apoios, com sobra pequena para fora deles. */
    const stands = (l: Prop[], L: number) => l.length > 1 && Math.max(l[0].s, L - l.at(-1)!.s) <= Math.min(200, (l.at(-1)!.s - l[0].s) / 2);
    let waiting = beams;
    // Primeiro as que chegam a paredes e pilares; depois as que se apoiam nessas vigas.
    for (let again = true, first = true; again; first = false) {
      again = first;
      const ready = [...ends.keys()];
      for (const k of [...waiting]) {
        const { i, a, b } = k, by = propsOf(a, b, ready);
        if (!stands(by, i.w)) continue;
        const hold: Hold = { id: i.id, type: 'beam', a, b, thick: i.d, load: 0, use: 0 }, m = Math.max(2, Math.ceil(i.w / cell));
        level.holds.push(hold);
        ends.set(hold, by);
        // Onde já há apoio, outro quase no mesmo ponto faria a conta dividir o peso entre os dois ao acaso.
        rest(hold, Array.from({ length: m + 1 }, (_, j) => lerp(a, b, j / m)).filter((q) => !rests.some((r) => r.hold !== hold && dist(r.at, q) < cell / 2)));
        waiting = waiting.filter((o) => o !== k);
        again = true;
      }
    }
    for (const { i, a, b } of waiting) {
      const by = propsOf(a, b, [...ends.keys()]), free = [a, b].filter((_, k) => !by.some((o) => Math.abs(o.s - k * i.w) < 1)), why = [...new Set(free.map(missing))];
      issues.push({ key: `vigaSolta:${i.id}`, level: 'aviso', kind: 'apoio', floorId: f.id, title: `${nameOf(i)} sem apoio ${free.length === 1 ? 'em uma ponta' : 'nas pontas'}`, text: `Uma viga só entra na conta se cada ponta chegar a uma parede que sustenta, a um pilar ou a outra viga apoiada. ${why.join(' ')}`, fix: 'Estique a viga até o apoio ou ponha um pilar em cada ponta solta.', sel: { type: 'item', id: i.id }, at: { x: i.x, y: i.y }, runs: [[a, b]] });
    }
    /** O que falta na ponta solta de uma viga. */
    function missing(q: Pt): string {
      const w = f.walls.filter((k) => alive(k) && !held.includes(k)).find((k) => onto(q, k.a, k.b).d < 25 + k.thickness / 2);
      if (w) return `Uma ponta chega à parede ${wallName(f, w, rooms)}, que não sustenta: ${w.bearing === false ? 'ela está marcada como só vedação.' : w.glass || w.cobogo ? 'é de vidro ou cobogó.' : !tall(w, f) ? 'ela não vai até o teto.' : madeOf(w)?.holds === false ? 'o material dela é só de vedação.' : w.bearing === undefined && opts.bearing === 'marcadas' ? 'ela não está marcada como estrutural.' : 'ela é fina demais.'}`;
      const c = f.items.find((k) => !k.hidden && /^(coluna|pilar)/.test(k.type) && dist(k, q) < 40 + Math.max(k.w, k.d) / 2);
      if (c) return `Uma ponta chega a ${nameOf(c).toLowerCase()}, que ${c.bearing === false ? 'está marcada como só enfeite' : hopeful(c) || c.elev >= 30 ? 'não vai do chão ao teto' : 'é só decoração'}.`;
      const near = Math.min(...firm.map((r) => dist(r.at, q)));
      return near < 1e4 ? `Da ponta solta até o apoio mais perto faltam ${near < 100 ? `${Math.round(near)} cm` : cm(near)}.` : 'Não há parede que sustenta nem pilar neste andar.';
    }

    /* ---------- Pesos ---------- */
    const nodes = (nx + 1) * (ny + 1), load = [new Float64Array(nodes), new Float64Array(nodes)], area = plate.hx * plate.hy;
    const put = (s: Spot, g: number, q: number) => s.n.forEach((k, i) => { load[0][k] += s.f[i] * g; load[1][k] += s.f[i] * q; });
    const roof = top ? f.roof : undefined;
    for (let e = 0; e < nx * ny; e++) if (plate.on[e]) {
      const c = centre(e), open = !!above && !upFaces.some((k) => inFace(c, k));
      let g = solid ? LOAD.concrete * t : LOAD.light, live = LOAD.live;
      if (top) { live = LOAD.coverLive; g += !roof ? 0 : roof.kind === 'plana' ? LOAD.flat : LOAD.tiles; } else { g += LOAD.finish; if (open) live = LOAD.terrace; }
      put(spot(c)!, (g + ALWAYS * live) * area, (g + live) * area);
    }
    const drop = (q: Pt, g: number, l = g) => { const s = spot(q, 0.4); if (s) put(s, g, l); return !!s; };
    for (const k of down) if (!drop(k, k.g, k.q)) tons += k.q / 10;
    for (const { i, a, b } of beams) for (const k of spread(a, b, beamWeight(i), beamWeight(i))) drop(k, k.g);
    // Água e terra: pesam muito mais que os móveis, que já entram no peso de uso.
    const wet = [...(above?.items.filter((i) => i.elev < above.height - 60) ?? []), ...f.items.filter((i) => i.elev >= f.height - 60)].filter((i) => !i.hidden && WET[i.type]);
    for (const i of wet) { const k = WET[i.type]; inBox(i).forEach((q, _, l) => drop(q, (((i.w * i.d) / 1e4) * ((k.deep ?? i.h) / 100) * k.fill * LOAD.water) / l.length)); }
    for (const a of (above?.areas ?? []).filter((k) => k.kind === 'agua' || k.kind === 'terra')) for (let e = 0; e < nx * ny; e++) if (plate.on[e] && inside(centre(e), a.pts)) drop(centre(e), area * areaWeight(a));

    /* ---------- Conta ---------- */
    let D = Float64Array.from(plate.on, (v) => v * D0), out = solvePlate(plate, D, rests.map((r) => r.s), load);
    // Onde o concreto fissura, a laje fica mais mole: repete a conta com a rigidez nova.
    if (solid) for (let k = 0; k < 2; k++) {
      await step(top ? `Calculando a cobertura de ${f.name}` : `Calculando a laje sobre ${f.name}`, (floors.length - 1 - n + (k + 1) / 3) / floors.length);
      D = Float64Array.from(out.m[1], (m, e) => { const r = m > crackM ? (crackM / m) ** 3 : 1; return plate.on[e] ? D0 * (r + (1 - r) * 0.3) : 0; });
      out = solvePlate(plate, D, rests.map((r) => r.s), load);
    }
    Object.assign(level, { x0, y0, plate, sink: out.w[0].map((w) => Math.max(0, w * CREEP * 100)) });

    /* ---------- Quem segura o quê ---------- */
    const force = rests.map((r, k) => ({ ...r, g: out.r[0][k], q: out.r[1][k] }));
    // De trás para a frente: a viga apoiada em outra passa o peso antes de a outra ser conferida.
    for (const [hold, by] of [...ends].reverse()) {
      const i = f.items.find((k) => k.id === hold.id)!, L = dist(hold.a, hold.b) / 100, P = by.map((k) => k.s / 100), last = P.length - 1, G = P.map(() => 0), Q = P.map(() => 0);
      const at = force.filter((k) => k.hold === hold).map((k) => ({ s: onto(k.at, hold.a, hold.b).t * L, g: k.g, q: k.q }));
      let moment = 0, tipA = 0, tipB = 0;
      // Cada trecho entre dois apoios trabalha sozinho; o que passa do último apoio fica em balanço.
      for (const c of at) if (c.s < P[0]) { G[0] += c.g; Q[0] += c.q; tipA += c.q * (P[0] - c.s); } else if (c.s > P[last]) { G[last] += c.g; Q[last] += c.q; tipB += c.q * (c.s - P[last]); }
      const inner = at.filter((c) => c.s >= P[0] && c.s <= P[last]).map((c) => ({ ...c, j: Math.min(last - 1, P.findLastIndex((v) => v <= c.s)) }));
      for (let j = 0; j < last; j++) {
        const mine = inner.filter((c) => c.j === j), W = P[j + 1] - P[j], far = (c: { s: number }) => (c.s - P[j]) / W;
        let left = 0;
        for (const c of mine) { const u = far(c); G[j] += c.g * (1 - u); G[j + 1] += c.g * u; Q[j] += c.q * (1 - u); Q[j + 1] += c.q * u; left += c.q * (1 - u); }
        moment = Math.max(moment, ...mine.map((c) => left * (c.s - P[j]) - mine.reduce((s, k) => s + (k.s < c.s ? k.q * (c.s - k.s) : 0), 0)));
      }
      hold.load = at.reduce((s, k) => s + k.q, 0);
      hold.moment = Math.max(moment, tipA, tipB);
      hold.span = 100 * Math.max(2 * P[0], 2 * (L - P[last]), ...P.slice(1).map((v, k) => v - P[k]));
      hold.use = beamUse({ ...i, w: hold.span }, hold.moment);
      by.forEach((k, j) => force.push({ ...k.r, g: G[j], q: Q[j] }));
      if (hold.use > 1) issues.push({ key: `vigaFina:${i.id}`, level: hold.use > 1.6 ? 'erro' : 'aviso', kind: 'viga', floorId: f.id, title: `${nameOf(i)} fraca para o vão`, text: `Ela vence ${cm(hold.span)} com ${Math.round(i.d)} × ${Math.round(i.h)} cm e segura ${tonText(Math.max(0, hold.load))}. Só pelo tamanho do vão, pediria uns ${Math.ceil(hold.span / slenderness(i.type))} cm de altura.`, fix: 'Aumente a viga ou ponha um pilar no meio.', sel: { type: 'item', id: i.id }, at: { x: i.x, y: i.y } });
    }
    const onWalls = force.filter((k) => k.hold.type !== 'beam');
    for (const k of onWalls) k.hold.load += k.q;

    checkSlab();
    // Sem nenhum apoio, o aviso é um só: falta quem segure a laje.
    if (rests.length) checkHanging();
    checkWalls();
    checkPillars();

    /* ---------- Desce para o próximo andar ---------- */
    down = [...onWalls.map((k) => ({ x: k.at.x, y: k.at.y, g: k.g, q: k.q })), ...f.walls.filter(alive).flatMap((w) => spread(w.a, w.b, own(w), own(w))), ...pillars.map((i) => { const v = (i.w * i.d * i.h * 25) / 1e6; return { x: i.x, y: i.y, g: v, q: v }; })];
    if (n === 0) tons += down.reduce((s, k) => s + k.q, 0) / 10;

    /** Procura os pontos em que a laje mais desce e compara com o limite do vão. */
    function checkSlab() {
      // Ilhas de laje que não encostam em nenhum apoio.
      const soft = f.walls.some((w) => alive(w) && w.bearing !== false && madeOf(w)?.holds === false && !strong(w, f, opts));
      const seen = new Uint8Array(nx * ny), firmCell = new Set<number>(), dead = new Set<number>();
      for (const r of rests) { const q = r.s.n[0], i = q % (nx + 1), j = Math.floor(q / (nx + 1)); firmCell.add(j * nx + i); }
      for (let e0 = 0; e0 < nx * ny; e0++) {
        if (!plate.on[e0] || seen[e0]) continue;
        const group = [e0]; seen[e0] = 1;
        for (let k = 0; k < group.length; k++) { const e = group[k], i = e % nx; for (const [o, ok] of [[e - 1, i > 0], [e + 1, i < nx - 1], [e - nx, e >= nx], [e + nx, e < nx * (ny - 1)]] as const) if (ok && plate.on[o] && !seen[o]) { seen[o] = 1; group.push(o); } }
        if (group.some((e) => firmCell.has(e))) continue;
        group.forEach((e) => dead.add(e));
        if (group.length * area < 0.6) continue;
        const at = centre(group[Math.floor(group.length / 2)]);
        issues.push({ key: `semApoio:${f.id}:${e0}`, level: 'erro', kind: 'apoio', floorId: f.id, title: `Nada segura a laje ${where(at)}`, text: soft ? 'As paredes embaixo dela são só de vedação, e esse material não sustenta laje.' : `${opts.bearing === 'marcadas' ? 'Nenhuma parede marcada como estrutural' : f.walls.some((w) => w.bearing === false) ? 'Nenhuma parede estrutural nem pilar' : 'Nenhuma parede inteira nem pilar'} fica embaixo dela.`, fix: soft ? 'Ponha colunas dentro das paredes, a cada 4 m no máximo, ou troque o material por um bloco estrutural.' : opts.bearing === 'marcadas' ? 'Marque as paredes que sustentam a casa ou escolha “Todas” no alto da simulação.' : f.walls.some((w) => w.bearing === false) ? 'Marque como estruturais as paredes que sustentam a casa, ou ponha pilares embaixo.' : 'Ponha paredes ou pilares embaixo.', sel: null, at });
      }
      const live = (k: number) => { const i = k % (nx + 1), j = Math.floor(k / (nx + 1)); return [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]].filter(([a, b]) => a >= 0 && b >= 0 && a < nx && b < ny && plate.on[b * nx + a]).map(([a, b]) => b * nx + a); };
      const spots: { at: Pt; v: number; d: number; near: Pt; hang: boolean; m: number }[] = [];
      const sink = level.sink, R = Math.max(1, Math.round(90 / cell));
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const k = j * (nx + 1) + i, on = live(k), v = sink[k];
        if (!on.length) { sink[k] = 0; continue; }
        if (on.some((e) => dead.has(e))) { sink[k] = 12; continue; }
        if (v < 0.05) continue;
        let peak = true;
        for (let b = Math.max(0, j - R); b <= Math.min(ny, j + R) && peak; b++) for (let a = Math.max(0, i - R); a <= Math.min(nx, i + R); a++) { const o = b * (nx + 1) + a; if (o !== k && live(o).length && (sink[o] > v || (sink[o] === v && o < k))) { peak = false; break; } }
        if (!peak) continue;
        const at = { x: x0 + i * plate.hx * 100, y: y0 + j * plate.hy * 100 }, near = rests.reduce((a, b) => (dist(a.at, at) < dist(b.at, at) ? a : b)).at, d = dist(near, at);
        if (d < 45) continue;
        // Em balanço, seguindo para longe do apoio a laje acaba antes de achar outro.
        const u = unit(near, at);
        let hang = false;
        for (let s = cell / 2; s < 3 * d + 100; s += cell / 2) { const q = { x: at.x + u.x * s, y: at.y + u.y * s }; if (rests.some((r) => dist(r.at, q) < cell * 0.75)) break; if (!spot(q, 0.02)) { hang = true; break; } }
        let m = 0;
        const pins = rests.filter((r) => r.hold.type === 'pillar');
        for (let e = 0; e < nx * ny; e++) if (plate.on[e]) { const c = centre(e); if (dist(c, at) < d * 1.15 + cell / 2 && !pins.some((r) => dist(r.at, c) < 60)) m = Math.max(m, out.m[1][e]); }
        spots.push({ at, v, d, near, hang, m });
      }
      level.most = Math.max(0, ...sink);
      const told = new Set<string>();
      for (const s of spots.sort((a, b) => b.v / b.d - a.v / a.d)) {
        const span = s.d * 2, limit = span / 250, use = Math.max(s.v / limit, (1.4 * s.m) / maxM), place = where(s.at), key = `${s.hang ? 'balanco' : 'laje'}:${place}`;
        const { sel, selFloor } = pick(s.at);
        if (!solid) {
          if (span < 750 || told.has(key)) continue;
          told.add(key);
          issues.push({ key: `telhado:${f.id}:${place}`, level: 'dica', kind: 'telhado', floorId: f.id, title: `Telhado com vão grande ${place}`, text: `São uns ${cm(span)} entre um apoio e outro.`, fix: 'O madeiramento precisa de tesouras calculadas ou de um apoio no meio.', sel, selFloor, at: s.at });
          continue;
        }
        const thin = s.hang && s.d >= 60 && deep < 10;
        if ((use < 0.8 && !thin) || told.has(key)) continue;
        told.add(key);
        const lv = use > 1.6 ? 'erro' : use > 1 || thin ? 'aviso' : 'dica', how = `Com ${deep} cm, ela pode descer ${sinkText(s.v)} com o tempo. O limite usual para esse tamanho é ${limit.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} cm.`;
        const bend = (1.4 * s.m) / maxM > 1 ? ' O esforço também passa do que esta espessura costuma aguentar.' : '';
        issues.push(s.hang
          ? { key: `balanco:${f.id}:${place}`, level: lv, kind: 'balanco', floorId: f.id, title: `Laje em balanço ${place}`, text: `Ela avança uns ${cm(s.d)} sem nada embaixo na ponta. ${thin && use < 0.8 ? 'Para balanço, a norma de concreto pede pelo menos 10 cm.' : how}${bend}`, fix: 'Costuma resolver: um pilar ou uma parede na ponta, uma viga de borda, ou avançar menos.', sel, selFloor, at: s.at }
          : { key: `laje:${f.id}:${place}`, level: lv, kind: 'laje', floorId: f.id, title: lv === 'dica' ? `Laje perto do limite ${place}` : `Vão grande na laje ${place}`, text: `São uns ${cm(span)} entre um apoio e outro. ${how}${bend}`, fix: 'Costuma resolver: uma viga ou um pilar no meio do vão, uma parede que sustente, ou uma laje mais grossa.', sel, selFloor, at: s.at });
      }
    }

    /** Paredes de cima sem parede embaixo. */
    function checkHanging() {
      if (!above) return;
      const under = rests.map((r) => r.at);
      for (const w of above.walls) {
        if (!alive(w) || w.glass || w.thickness < 9) continue;
        const L = wallLen(w), k = Math.max(2, Math.ceil(L / 20)), pts = Array.from({ length: k + 1 }, (_, i) => lerp(w.a, w.b, i / k));
        const seat = (q: Pt) => level.holds.some((h) => onto(q, h.a, h.b).d < 22 + (h.type === 'pillar' ? h.thick / 2 : 0)) && under.some((r) => dist(r, q) < cell + 25);
        const earth = (q: Pt) => !!f.sub && !faces.some((c) => inFace(q, c));
        let run = 0, best = 0, mid = 0, from = 0;
        const all: number[][] = [];
        pts.forEach((q, i) => { if (seat(q) || earth(q)) { run = 0; return; } if (!run) all.push([from = i, i]); run++; all.at(-1)![1] = i; if (run > best) { best = run; mid = (from + i) / 2; } });
        const free = Math.min(L, best * (L / k));
        if (free < 90) continue;
        const at = lerp(w.a, w.b, mid / k), carried = down.filter((q) => onto(q, w.a, w.b).d < 3).reduce((s, q) => s + q.q, 0) / (L / 100), s = spot(at, 0.4), v = s ? valueAt(level.sink, s) : 99;
        const lost = !s, lv = lost || (free > 250 && carried > 12) || v > 2 ? 'erro' : 'aviso';
        issues.push({ key: `solta:${w.id}`, level: lv, kind: 'paredeSolta', floorId: above.id, title: `Parede ${wallName(above, w, upRooms)} sem parede embaixo`, text: lost ? `Ela fica no ar: não há laje nem parede embaixo em ${cm(free)}.` : `São ${cm(free)} apoiados só na laje, com ${tonText(carried)} por metro.`, fix: `Costuma resolver: uma viga embaixo dela, em ${f.name}, ou alinhar com uma parede de baixo.`, sel: { type: 'wall', id: w.id }, at, runs: all.filter(([a, b]) => ((b - a + 1) * L) / k >= 90).map(([a, b]) => [lerp(w.a, w.b, Math.max(0, a - 1) / k), lerp(w.a, w.b, Math.min(k, b + 1) / k)] as [Pt, Pt]) });
      }
      for (const i of above.items.filter((k) => hopeful(k) && reaches(k, above))) if (!level.holds.some((h) => onto(i, h.a, h.b).d < h.thick / 2 + 25) && !(f.sub && !faces.some((c) => inFace(i, c)))) {
        const load = levels[1]?.holds.find((h) => h.id === i.id)?.load ?? 0;
        issues.push({ key: `pilarSolto:${i.id}`, level: load > 30 ? 'erro' : 'aviso', kind: 'pilar', floorId: above.id, title: `${nameOf(i)} sem apoio embaixo`, text: `Ela descarrega ${tonText(Math.max(0, load))} no meio da laje.`.replace('Ela', /^(Coluna)/.test(nameOf(i)) ? 'Ela' : 'Ele'), fix: `Continue o pilar em ${f.name} ou ponha uma viga embaixo.`, sel: { type: 'item', id: i.id }, at: i });
      }
    }

    function checkWalls() {
      const thin: Wall[] = [];
      for (const w of held) {
        const hold = level.holds.find((h) => h.id === w.id)!, L = wallLen(w), ops = f.openings.filter((o) => o.wallId === w.id).map((o) => ({ o, a: o.t * L - o.width / 2, b: o.t * L + o.width / 2 })).sort((a, b) => a.a - b.a);
        const direct = (id: string) => Math.max(0, level.holds.find((h) => h.id === id)?.load ?? 0), u = wallUse(w, f, hold.load, direct), { net, N, use } = u;
        hold.use = use;
        if (hold.load < 1) continue;
        for (const c of u.shares) { const h = level.holds.find((k) => k.id === c.id); if (h) h.share = (h.share ?? 0) + c.load; }
        if (hold.use > 1) issues.push({ key: `carga:${w.id}`, level: hold.use > 1.6 ? 'erro' : 'aviso', kind: 'parede', floorId: f.id, title: `Parede ${wallName(f, w, rooms)} com muito peso`, text: `Ela recebe ${tonText(N)}${ops.length ? ` e, tirando portas e janelas, sobram só ${cm(net * 100)} de parede para segurar` : ''}. É ${hold.use.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} vez${hold.use >= 2 ? 'es' : ''} o que ela costuma aguentar${u.columns ? ` com ${u.columns} coluna${u.columns > 1 ? 's' : ''}` : ''}.`, fix: madeOf(w)?.holds === false ? 'Costuma resolver: mais colunas dentro dela, ou trocar por bloco estrutural.' : 'Costuma resolver: parede mais grossa, colunas dentro dela, bloco estrutural mais resistente, ou aberturas menores.', walls: [w.id], sel: { type: 'wall', id: w.id }, at: lerp(w.a, w.b, 0.5) });
        if (tooThin(w, f, !!above, u)) thin.push(w);
        for (const { o, a, b } of ops) checkOpening(w, o, a, b, L);
        for (let k = 1; k < ops.length; k++) { const gap = ops[k].a - ops[k - 1].b, c = lerp(w.a, w.b, (ops[k].a + ops[k - 1].b) / 2 / L); if (pillars.some((i) => dist(i, c) < 25)) continue; if (gap < 40 && gap > -1 && ops[k].o.width + ops[k - 1].o.width > 200) issues.push({ key: `pilarete:${ops[k].o.id}`, level: 'aviso', kind: 'abertura', floorId: f.id, title: `Pouca parede entre duas aberturas ${wallName(f, w, rooms)}`, text: `Sobram ${Math.max(0, Math.round(gap))} cm para receber o peso dos dois lados.`, fix: 'Afaste as aberturas ou preveja um pilar entre elas.', sel: { type: 'opening', id: ops[k].o.id }, at: lerp(w.a, w.b, (ops[k].a + ops[k - 1].b) / 2 / L) }); }
      }
      if (thin.length) {
        const w = thin.reduce((a, b) => (a.thickness <= b.thickness ? a : b));
        issues.push({ key: `fina:${f.id}`, level: above ? 'aviso' : 'dica', kind: 'parede', floorId: f.id, title: thin.length === 1 ? `Parede fina segurando peso em ${f.name}` : `${thin.length} paredes finas segurando peso em ${f.name}`, text: `A mais fina tem ${Math.round(w.thickness)} cm para ${cm(f.height)} de altura. ${w.made ? `Para ${madeName(w).toLowerCase().replace('mpa', 'MPa')}, a conta pede ${madeOf(w)!.min[above ? 0 : 1].toLocaleString('pt-BR')} cm ou mais sem o reboco, e altura de até ${madeOf(w)!.slim} vezes a espessura.` : 'Parede que sustenta costuma ter 14 cm ou mais, e altura de até 24 vezes a espessura.'}`, fix: 'Engrosse essas paredes, ponha colunas nelas ou sustente a laje com pilares e vigas.', walls: thin.map((k) => k.id), sel: { type: 'wall', id: w.id }, at: lerp(w.a, w.b, 0.5) });
      }
    }

    /** Altura de viga que a abertura pede, comparada com a que cabe acima dela. */
    function checkOpening(w: Wall, o: Opening, a: number, b: number, L: number) {
      if (o.width < 90 || framed.some((k) => onto(lerp(w.a, w.b, a / L), k.a, k.b).d < 15 && onto(lerp(w.a, w.b, b / L), k.a, k.b).d < 15)) return;
      const room = f.height - o.sill - o.height, span = o.width / 100, at = lerp(w.a, w.b, o.t);
      const over = room < 10 ? 0 : onWalls.filter((k) => k.hold.id === w.id && (() => { const s = onto(k.at, w.a, w.b).t * L; return s >= a - 5 && s <= b + 5; })()).reduce((s, k) => s + Math.max(0, k.q), 0) / span + 2;
      const M = (1.4 * over * span * span) / 8, need = Math.max(o.width / 12, Math.sqrt(M / (0.251 * (Math.min(w.thickness, 20) / 100) * FCD)) * 100 + 4), fit = Math.max(0, room) + (solid ? deep : 0);
      const kind = { type: 'opening', id: o.id } as const, base = { kind: 'abertura', floorId: f.id, sel: kind, at } as const;
      if (room < 10) { if (o.width >= 120) issues.push({ ...base, key: `semViga:${o.id}`, level: o.width > 240 ? 'erro' : 'aviso', title: `Abertura até o teto ${wallName(f, w, rooms)}`, text: `São ${cm(o.width)} de largura e sobram ${Math.max(0, Math.round(room))} cm em cima, sem lugar para uma viga.`, fix: 'Baixe a abertura para caber a viga ou peça uma viga embutida na laje.' }); }
      else if (need > fit) issues.push({ ...base, key: `viga:${o.id}`, level: 'erro', title: `Falta altura para a viga ${wallName(f, w, rooms)}`, text: `A abertura tem ${cm(o.width)} e pediria uma viga de uns ${Math.ceil(need / 5) * 5} cm. Contando a laje, cabem ${Math.round(fit)} cm.`, fix: 'Costuma resolver: abertura mais baixa ou mais estreita, um pilar no meio, ou viga metálica.' });
      else if (o.width > 240) issues.push({ ...base, key: `verga:${o.id}`, level: 'dica', title: `Abertura larga ${wallName(f, w, rooms)}`, text: `Com ${cm(o.width)}, a verga comum não basta. O vão pede uma viga calculada, de uns ${Math.ceil(need / 5) * 5} cm de altura.`, fix: `Cabem ${Math.round(fit)} cm. Avise o engenheiro deste vão.` });
    }

    function checkPillars() {
      for (const hold of level.holds.filter((h) => h.type === 'pillar')) {
        const i = f.items.find((k) => k.id === hold.id)!, soft = i.type === 'pilarMetalico' || i.type === 'pilarMadeira';
        const total = Math.max(0, hold.load) + (hold.share ?? 0);
        hold.use = total / pillarCap(i, f.height);
        const base = { kind: 'pilar', floorId: f.id, sel: { type: 'item', id: i.id }, at: { x: i.x, y: i.y } } as const;
        if (hold.use > 1) issues.push({ ...base, key: `pilar:${i.id}`, level: hold.use > 1.6 ? 'erro' : 'aviso', title: `${nameOf(i)} com muito peso`, text: `Recebe ${tonText(total)} com ${Math.round(i.w)} × ${Math.round(i.d)} cm.`, fix: 'Aumente o pilar ou divida o peso com outro.' });
        else if (!soft && hold.thick < 19) issues.push({ ...base, key: `pilarFino:${i.id}`, level: hold.thick < 14 ? 'aviso' : 'dica', title: `${nameOf(i)} fino`, text: `O lado menor tem ${Math.round(hold.thick)} cm. Pilar de concreto parte de 19 cm. Entre 14 e 19 cm, só com conta reforçada.`, fix: 'Use 19 cm ou mais no lado menor.' });
      }
    }

    function where(q: Pt) {
      const here = rooms.find((r) => inFace(q, r.face));
      if (here) return `sobre ${here.room.name}`;
      const up = upRooms.find((r) => inFace(q, r.face));
      return up ? `no piso de ${up.room.name}` : `na borda de ${(above ?? f).name}`;
    }
    /** Cômodo embaixo do ponto ou, se a laje passa da casa, o de cima. */
    function pick(q: Pt): { sel: Selection; selFloor?: string } {
      const r = rooms.find((k) => inFace(q, k.face)), up = r ? undefined : upRooms.find((k) => inFace(q, k.face)) ?? upRooms.find((k) => k.face.poly.some((a, i) => onto(q, a, k.face.poly[(i + 1) % k.face.poly.length]).d < cell));
      return r ? { sel: { type: 'room', id: r.room.id } } : up ? { sel: { type: 'room', id: up.room.id }, selFloor: above!.id } : { sel: null };
    }
  }
  await step('Pronto', 1);
  issues.sort((a, b) => sortRank[a.level] - sortRank[b.level]);
  return { levels, issues: issues.map((i, n) => ({ ...i, n: n + 1 })), tons };
}

const areaWeight = (a: Area) => (a.kind === 'agua' ? LOAD.water * 1.2 : LOAD.soil * Math.max(0.1, a.h / 100));
/** Divide uma carga por metro em pontos ao longo da linha. */
function spread(a: Pt, b: Pt, g: number, q: number): Force[] {
  const L = dist(a, b), k = Math.max(1, Math.ceil(L / 20));
  return Array.from({ length: k }, (_, i) => ({ ...lerp(a, b, (i + 0.5) / k), g: (g * L) / 100 / k, q: (q * L) / 100 / k }));
}
/** Pontos espalhados pela base de um objeto. */
function inBox(i: Item): Pt[] {
  const c = corners(i), k = 6;
  return Array.from({ length: k * k }, (_, n) => { const u = ((n % k) + 0.5) / k, v = (Math.floor(n / k) + 0.5) / k; return lerp(lerp(c[0], c[1], u), lerp(c[3], c[2], u), v); });
}
