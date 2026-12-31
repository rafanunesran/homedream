/**
 * Encostar na parede: ao tocar numa parede reta, inclinada ou curva, o item gira e fica rente a ela.
 * Os que fazem sentido dobrados (sofá, bancada, estante, cortina) seguem também as quinas abertas, como as de uma janela avançada.
 */
import type { Floor, Item, Pt, Wall } from './types';
import { itemDef } from './catalog';
import type { Turn } from './bend';
import { dist, unit, wallGraph, type WallGraph } from './geometry';

/** Itens que dobram sozinhos. Os outros de parede só giram, e a pessoa pode ligar a dobra nos ajustes. */
const WRAPS = new Set((
  'sofa2 sofa3 sofa4 sofaChesterfield sofaFuton rack rackRetro aparador buffet painelTv homeTheater soundbar painelRipadoTv estante estanteLivros estanteLivrosLarga estanteBiblioteca estanteBaixa estanteLivrosVidro estanteIndustrial estanteNichos estanteParede estanteOndulada estanteLivrosSuspensa estanteLivrosPorta cristaleiraBaixa banco '
  + 'comoda guardaRoupa guardaRoupaCorrer guardaRoupaInfantil guardaRoupaSolteiro guardaRoupaColonial guardaRoupaPortaVidro closet closetSapatos escrivaninha escrivaninhaSuspensa estacaoDupla mesaGamer cabeceira bau sapateira sapateiraBanco organizador araraParede comodaRetro daybed recamier '
  + 'bancada pia piaDupla piaFazenda calhaUmida aereo aereoVidro aereoBasculante aereoEscorredor gabineteGavetas despensa armarioLouca prateleirasCozinha prateleiraXicaras barraUtensilios cantinhoCafe rechaud '
  + 'bancadaCubaApoio lavatorioDuplo gabineteDuploGrande gabineteFlutuante gabineteRipado gabineteLavanderia cubaPedra cubaEsculpida prateleiraVidro barraApoio nichoBox '
  + 'lavanderiaCompleta aereoLavanderia armarioServico estanteAco estanteGaragem prateleiraLimpeza bancadaFerramentas '
  + 'cortina cortinaLonga cortinaBlackout cortinaRolo cortinaRomana cortinaPraia cortinaTrilho cortinaBambu persiana persianaVertical prateleira ripado boiserie jardimVertical papelParede painel3d painelMadeiraGeo cestosParede tapecaria cortinaBox '
  + 'corrimaoParede nichoParede nichoIluminado guardaCorpoVidro guardaCorpoFerro guardaCorpoMadeira guardaCorpoCabo guardaCorpoXis guardaCorpoRede fitaLed perfilLed luzCordao luzHexagonos '
  + 'jardineira floreiraAlta bancadaGourmet lenheiro canteiro hortaElevada cercaVivaItem bancoJardim lavanda '
  + 'escArquivoLateral escArmario escArmarioPastas escEstantePastas escGuardaVolumes escQuadroCortica artEstanteTelas artPrateleiraTintas artSpray artEstanteCeramica artTecidos artLinhas artAviamentos artLas '
  + 'ofiBancadaAco ofiPainel ofiArmario ofiCabineteAco ofiParafusos ofiCaixinhas ofiGrampos ofiLatas').split(' '));

/** Vira até aqui e o item ainda acompanha; mais fechado que isso é um canto comum, e ele para antes. */
const OPEN = 75, BEND = 20;
const RAD = Math.PI / 180, DEG = 180 / Math.PI, half = (a: number) => Math.tan((Math.abs(a) * RAD) / 2);
const norm = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180, round = (v: number, k = 100) => Math.round(v * k) / k;

/** O item pode acompanhar as quinas da parede? */
export const canWrap = (i: Pick<Item, 'type' | 'asset' | 'w'>) => { const d = itemDef(i.type); return !i.asset && !d.round && !d.stairs && !d.tech && i.w >= 30 && (!!d.wall || WRAPS.has(i.type)); };
export const wraps = (i: Pick<Item, 'type' | 'asset' | 'w' | 'hug' | 'tilt'>) => canWrap(i) && !i.tilt && (i.hug ?? WRAPS.has(i.type));
/** Itens sem costas que também encostam. Ficam de fora os que fazem parte da obra e os que pendem do teto. */
export const leans = (i: Pick<Item, 'type' | 'elev'>) => { const d = itemDef(i.type); return !!d.wall || (d.group !== 'Estrutura' && !d.stairs && !d.tech && i.elev < 150 && !(d.round && d.group === 'Externo')); };

/** Face da parede do lado do item, em sequência, com as quinas. */
interface Run { pts: Pt[]; s: number[]; ang: number[]; /** Trecho em que o item está. */ k: number }
/** Segue a face da parede para os dois lados a partir do trecho u → v, com o item à direita de quem anda (na tela). */
function runOf(g: WallGraph, u: number, v: number, reach: number): Run {
  const { nodes, adj } = g, heading = (a: number, b: number) => Math.atan2(nodes[b].y - nodes[a].y, nodes[b].x - nodes[a].x) * DEG, wide = (a: number, b: number) => g.half(a, b);
  // A próxima parede é a primeira que se encontra girando pelo lado do item.
  const pick = (at: number, from: number, sign: 1 | -1) => { let best = -1, turn = 361; const base = heading(at, from); for (const n of adj[at] ?? []) if (n !== from) { const t = ((((heading(at, n) - base) * sign) % 360) + 360) % 360 || 360; if (t < turn) { turn = t; best = n; } } return best; };
  const path = [u, v];
  for (let l = 0; l < reach && path.length < 200;) { const a = path.at(-2)!, b = path.at(-1)!, n = pick(b, a, -1); if (n < 0 || (b === u && n === v)) break; if (norm(heading(b, n) - heading(a, b)) < -OPEN) break; path.push(n); l += dist(nodes[b], nodes[n]); }
  let k = 0;
  for (let l = 0; l < reach && path.length < 400;) { const a = path[0], b = path[1], n = pick(a, b, 1); if (n < 0 || path.some((q, e) => q === n && path[e + 1] === a)) break; if (norm(heading(a, b) - heading(n, a)) < -OPEN) break; path.unshift(n); k++; l += dist(nodes[a], nodes[n]); }
  // Trechos em linha reta viram um só.
  const segs: { a: Pt; b: Pt; h: number; ang: number; here: boolean }[] = [];
  for (let e = 0; e + 1 < path.length; e++) {
    const a = path[e], b = path[e + 1], ang = heading(a, b), h = wide(a, b), last = segs.at(-1);
    if (last && Math.abs(norm(ang - last.ang)) < 0.3) { last.b = nodes[b]; last.h = e === k ? h : last.here ? last.h : Math.max(last.h, h); last.here ||= e === k; } else segs.push({ a: nodes[a], b: nodes[b], h, ang, here: e === k });
  }
  const off = (p: Pt, s: { h: number; ang: number }): Pt => ({ x: p.x - Math.sin(s.ang * RAD) * s.h, y: p.y + Math.cos(s.ang * RAD) * s.h });
  const pts = [off(segs[0].a, segs[0])];
  for (let e = 1; e < segs.length; e++) {
    const p = segs[e - 1], q = segs[e], A = off(p.b, p), B = off(q.a, q), d = { x: Math.cos(p.ang * RAD), y: Math.sin(p.ang * RAD) }, f = { x: Math.cos(q.ang * RAD), y: Math.sin(q.ang * RAD) }, c = d.x * f.y - d.y * f.x;
    const t = Math.abs(c) < 0.004 ? 0 : ((B.x - A.x) * f.y - (B.y - A.y) * f.x) / c;
    pts.push({ x: A.x + d.x * t, y: A.y + d.y * t });
  }
  pts.push(off(segs.at(-1)!.b, segs.at(-1)!));
  const s = [0];
  for (let e = 1; e < pts.length; e++) s.push(s[e - 1] + Math.max(0.01, dist(pts[e - 1], pts[e])));
  return { pts, s, ang: segs.map((q) => q.ang), k: segs.findIndex((q) => q.here) };
}

interface Pose { q: Pt; ang: number; bend?: Turn[] }
function settle(r: Run, s: number, W: number, D: number, wrap: boolean): Pose {
  const { s: S, pts, ang } = r, end = S.length - 1, turns = ang.map((a, e) => (e ? norm(a - ang[e - 1]) : 0));
  const segAt = (v: number) => { let e = 0; while (e < ang.length - 1 && v > S[e + 1]) e++; return e; };
  const at = (v: number): Pt => { const e = segAt(v), l = v - S[e]; return { x: pts[e].x + Math.cos(ang[e] * RAD) * l, y: pts[e].y + Math.sin(ang[e] * RAD) * l }; };
  // Cantos fechados de cada lado: o item para antes deles, mais ainda se a outra parede vem para cima da frente dele.
  const home = segAt(s), wall = (e: number, min: number) => turns[e] > min, pad = (e: number) => (turns[e] > 90 ? D * Math.tan((turns[e] - 90) * RAD) : 0);
  const room = (min: number) => { let lo = -Infinity, hi = Infinity; for (let e = home; e > 0; e--) if (wall(e, min)) { lo = S[e] + pad(e); break; } for (let e = home + 1; e < end; e++) if (wall(e, min)) { hi = S[e] - pad(e); break; } return { lo, hi }; };
  const clamp = (v: number, { lo, hi }: { lo: number; hi: number }) => (hi - lo < W ? (lo + hi) / 2 : Math.min(hi - W / 2, Math.max(lo + W / 2, v)));
  const wide = room(OPEN);
  if (wrap && wide.hi - wide.lo >= W) {
    const c = clamp(s, wide);
    const tryAt = (v: number): Pose | null => {
      const a = v - W / 2, b = v + W / 2;
      if (a < wide.lo - 0.1 || b > wide.hi + 0.1) return null;
      let l: number[] = [];
      for (let e = 1; e < end; e++) if (S[e] > a + 0.5 && S[e] < b - 0.5) l.push(e);
      // A frente encolhe nas quinas que fecham. Se um trecho sumiria, este lugar não serve.
      const tight = (from: number, to: number, ta: number, tb: number) => { const L = to - from, k = (t: number) => (t > 0 ? half(t) * D : 0); return L - k(ta) - k(tb) < L * 0.4; };
      const ends = () => { const f = l[0], z = l.at(-1)!; return [f !== undefined && tight(a, S[f], 0, turns[f]), z !== undefined && tight(S[z], b, turns[z], 0)]; };
      // Pontinha que passa de uma quina suave: fica reta, com menos de 1 cm de diferença.
      const slip = (e: number, L: number) => L * Math.sin(Math.abs(turns[e]) * RAD) < 1;
      let [x, y] = ends();
      if (x && slip(l[0], S[l[0]] - a)) { l = l.slice(1); [x, y] = ends(); }
      if (y && slip(l.at(-1)!, b - S[l.at(-1)!])) { l = l.slice(0, -1); [x, y] = ends(); }
      if (x || y || l.some((e, n) => n > 0 && tight(S[l[n - 1]], S[e], turns[l[n - 1]], turns[e]))) return null;
      const e = segAt(v);
      return { q: at(v), ang: ang[e], ...(l.length && { bend: l.map((n) => ({ at: n <= e ? Math.min(-0.1, round(S[n] - v, 10)) : Math.max(0, round(S[n] - v, 10)), turn: round(turns[n], 10) })) }) };
    };
    for (let by = 0; by <= W / 2; by += 3) for (const k of by ? [1, -1] : [1]) { const p = tryAt(c + by * k); if (p) return p; }
  }
  // Peça rígida: cabe reta neste trecho?
  const flat = room(BEND), v = clamp(s, flat.hi - flat.lo >= W ? flat : wide), e = segAt(v);
  const near = (n: number) => S[n] > v - W / 2 + 0.5 && S[n] < v + W / 2 - 0.5 && turns[n] > -BEND, some = turns.some((_, n) => n > 0 && near(n));
  if (!some) return { q: at(v), ang: ang[e] };
  // Trecho curto entre duas quinas, como o fundo de uma janela avançada: fica paralelo a ele, com as pontas nas paredes dos lados.
  const L = S[home + 1] - S[home], over = W - L, ta = home > 0 ? turns[home] : 0, tb = home + 1 < end ? turns[home + 1] : 0;
  if (over > 0 && ta >= BEND && ta <= OPEN && tb >= BEND && tb <= OPEN) {
    const p = Math.tan(ta * RAD), q = Math.tan(tb * RAD), a = (over * q) / (p + q), up = a * p;
    if (Math.hypot(a, up) <= S[home] - S[home - 1] && Math.hypot(over - a, up) <= S[home + 2] - S[home + 1]) { const m = at((S[home] + S[home + 1] + over - 2 * a) / 2), g = ang[home] * RAD; return { q: { x: m.x - Math.sin(g) * up, y: m.y + Math.cos(g) * up }, ang: ang[home] }; }
  }
  // Não cabe: as duas pontas do fundo encostam na parede, ou o meio dela, se a parede vem para a frente.
  let lo = W / 2, hi = W;
  const reach = (h: number) => dist(at(v - h), at(v + h));
  if (reach(hi) < W) hi = lo; else for (let n = 0; n < 24; n++) { const m = (lo + hi) / 2; if (reach(m) < W) lo = m; else hi = m; }
  const A = at(v - hi), B = at(v + hi), d = unit(A, B), n = { x: -d.y, y: d.x };
  const push = Math.max(0, ...pts.filter((_, k) => S[k] > v - hi && S[k] < v + hi).map((p) => (p.x - A.x) * n.x + (p.y - A.y) * n.y));
  return { q: { x: (A.x + B.x) / 2 + n.x * push, y: (A.y + B.y) / 2 + n.y * push }, ang: Math.atan2(d.y, d.x) * DEG };
}

const graphs = new WeakMap<Wall[], WallGraph>();
const graphOf = (walls: Wall[]) => { let g = graphs.get(walls); if (!g) graphs.set(walls, (g = wallGraph(walls.filter((w) => !w.hidden && w.state !== 'demolir')))); return g; };

export type Hugged = Pick<Item, 'x' | 'y' | 'rot' | 'bend'>;
/**
 * Lugar do item encostado, quando ele está em `to`. Nada quando nenhuma parede está ao alcance.
 * `walls` deve ser a lista guardada no projeto, e não uma cópia, para o traçado não ser refeito a cada movimento.
 */
export function hug(i: Item, to: Pt, walls: Wall[], firm = false): Hugged | null {
  if (!leans(i)) return null;
  const def = itemDef(i.type), g = graphOf(walls), { nodes } = g;
  const all: { u: number; v: number; q: number; cost: number; ang: number; same: boolean }[] = [];
  // A ponta do item já entrou numa parede inclinada, mesmo com o meio dele na frente de outra: conta como encostar.
  const c0 = Math.cos(i.rot * RAD), s0 = Math.sin(i.rot * RAD), tips = def.round ? [] : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const x = a * (i.w / 2 + 10), y = b * (i.d / 2 + 10); return { x: x * c0 - y * s0, y: x * s0 + y * c0 }; });
  const poked = tips.some((e) => nodes.some((a, u) => [...(g.adj[u] ?? [])].some((v) => {
    if (v < u) return false;
    const b = nodes[v], d = { x: b.x - a.x, y: b.y - a.y }, k = e.x * d.y - e.y * d.x, lean = norm(Math.atan2(d.y, d.x) * DEG - i.rot);
    if (Math.abs(k) < 1e-6 || Math.abs(lean - Math.round(lean / 90) * 90) < 8) return false;
    const p = { x: a.x - to.x, y: a.y - to.y }, t = (p.x * d.y - p.y * d.x) / k, w = (p.x * e.y - p.y * e.x) / k;
    return t > 0 && t < 1 && w > 0 && w < 1;
  })));
  for (let u = 0; u < nodes.length; u++) for (const v of g.adj[u] ?? []) {
    const a = nodes[u], b = nodes[v], L = dist(a, b), d = unit(a, b), t = (to.x - a.x) * d.x + (to.y - a.y) * d.y, away = (to.x - a.x) * -d.y + (to.y - a.y) * d.x;
    if (away < 1) continue;
    // Na quina que se abre para o item, há uma cunha que não fica na frente de nenhum dos dois trechos.
    if (t < 0 || t > L) { const e = t < 0 ? u : v, o = t < 0 ? v : u, past = t < 0 ? -t : t - L; if (past > away * 0.4 || [...g.adj[e]].some((n) => n !== o && (nodes[n].x - nodes[e].x) * -d.y + (nodes[n].y - nodes[e].y) * d.x > -0.5)) continue; }
    const ang = Math.atan2(d.y, d.x) * DEG, by = norm(i.rot - ang), skew = Math.abs(by - Math.round(by / 90) * 90) > 8;
    // De costas para a parede, ou, sem costas, com o lado que já está mais perto dela.
    const q = def.wall ? 0 : Math.round(by / 90), D = q % 2 ? i.w : i.d, same = Math.abs(by - (def.wall ? 0 : q * 90)) < 1.5;
    const gap = away - g.half(u, v) - D / 2, touch = def.round ? 0 : (i.w * Math.abs(Math.sin(by * RAD)) + i.d * Math.abs(Math.cos(by * RAD)) - D) / 2;
    const out = firm ? 200 : poked ? 60 : def.wall ? (skew ? Math.max(22, touch + 3) : 22) : (skew ? touch : 0) + 5;
    if (gap > out || (gap < -22 && !same && !skew && !firm)) continue;
    all.push({ u, v, q, cost: Math.abs(gap), ang, same });
  }
  all.sort((a, b) => a.cost - b.cost);
  let best = all[0];
  const kept = all.find((c) => c.same);
  if (!best) return null;
  // Num canto reto, fica na parede em que já está.
  if (kept && Math.abs(Math.abs(norm(best.ang - kept.ang)) - 90) < 15) best = kept;
  const W = best.q % 2 ? i.d : i.w, D = best.q % 2 ? i.w : i.d, r = runOf(g, best.u, best.v, W + D + 60), a = r.pts[r.k], c = Math.cos(r.ang[r.k] * RAD), n = Math.sin(r.ang[r.k] * RAD);
  const s = Math.min(r.s[r.k + 1], Math.max(r.s[r.k], r.s[r.k] + (to.x - a.x) * c + (to.y - a.y) * n));
  const p = settle(r, s, W, D, best.q === 0 && wraps(i)), rot = def.round ? i.rot : round((((p.ang + best.q * 90) % 360) + 360) % 360, 10) % 360;
  return { x: round(p.q.x - Math.sin(p.ang * RAD) * (D / 2)), y: round(p.q.y + Math.cos(p.ang * RAD) * (D / 2)), rot, bend: p.bend };
}
/** Põe o item no lugar encostado; longe de paredes, ele volta a ser reto. Devolve se encostou. */
export function hugTo(i: Item, to: Pt, walls: Wall[], firm = false) {
  const h = hug(i, to, walls, firm);
  if (h) Object.assign(i, h);
  if (!h?.bend) delete i.bend;
  return !!h;
}
/** Refaz a dobra depois de mudar a medida ou o modelo de um item que estava dobrado. */
export function rehug(i: Item, f: Pick<Floor, 'walls'>) { if (i.bend) hugTo(i, { x: i.x, y: i.y }, f.walls, true); }
/** Há por perto uma quina que o item poderia acompanhar? */
export const nearTurn = (i: Item, walls: Wall[]) => canWrap(i) && !i.tilt && (!!i.bend || !!hug({ ...i, hug: true }, i, walls)?.bend);
