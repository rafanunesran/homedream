/**
 * O que abre e fecha nos móveis e eletros: portas, gavetas, tampas e folhas de correr.
 * As frentes são achadas nas próprias peças do catálogo; REGRAS diz quais itens abrem e o que há dentro.
 */
import type { Item, Mod } from './types';
import { partsOf } from './catalog';
import { ball, box, cup, cyl, rep, tubeX, tubeY, BLACK, DARK, GLASS, METAL, WHITE, type Part } from './catalog/parts';
import { diagonal } from './catalog/corner';

export type Kind = 'porta' | 'gaveta' | 'baixo' | 'cima' | 'tampa' | 'corre' | 'sobe';
type Fill = 'louca' | 'comida' | 'gelo' | 'forno' | 'lava' | 'tambor' | 'roupa' | 'caixas' | 'pao' | 'nada';
/** Folha que se move. `at` é o eixo (x, y, z); giros em graus e avanços em cm, na abertura total. */
export interface Moving { parts: Part[]; kind: Kind; at: [number, number, number]; turn: number; tip: number; dx: number; dy: number; dz?: number; /** Aparece só com a folha aberta, preso a ela. */ inside: Part[] }
export interface Opened { /** Peças paradas, com o móvel fechado. */ fixed: Part[]; /** As mesmas, com o móvel vazado por trás das folhas e o que há dentro. */ hollow: Part[]; leaves: Moving[] }
interface Rule {
  fill: Fill;
  /** Tipo de folha, quando a forma da frente não basta para saber. */
  kind?: Kind | ((p: Part, h: number) => Kind | undefined);
  fillOf?: (p: Part) => Fill;
  /** Frentes que não são folhas. */
  skip?: (p: Part) => boolean;
  /** Escolhe as folhas à mão, sem procurar. */
  pick?: (p: Part, i: { w: number; d: number; h: number }) => boolean;
  /** O conteúdo já está desenhado na frente do corpo, atrás do vidro. */
  solid?: boolean;
  /** Direção para onde as folhas olham, em graus a partir da frente (45 é a diagonal de um canto, 90 é a lateral). */
  face?: number | ((i: Size) => number);
  /** Outras folhas, na lateral de um móvel em L. */
  side?: Rule;
  /** Peças que vão junto com a folha, quando ela é uma só. */
  own?: (p: Part, i: Size) => boolean;
  /** Item desenhado aberto: dá as peças com tudo fechado. Ele continua aparecendo aberto até alguém fechar. */
  shut?: (l: Part[], i: Size) => Part[];
  /** Peças presas à folha que somem quando ela fecha. */
  tuck?: (p: Part) => boolean;
  /** Avanço da gaveta, sem desenhar a caixa padrão; `inside` desenha outra. */
  run?: (i: Size) => number;
  inside?: (f: Part, i: Size) => Part[];
  lift?: (i: Size) => number;
  turn?: number;
  /** Dobradiça sempre do lado de fora. */
  outer?: boolean;
  /** Móvel vazado desenhado à mão, no lugar das peças paradas. */
  hollow?: (fixed: Part[], i: Size) => Part[];
  /** Porta que cobre mais de uma peça do corpo. */
  many?: boolean;
}
interface Size { w: number; d: number; h: number }

const RULES: Record<string, Rule> = {};
const rule = (types: string, r: Rule) => { for (const t of types.split(' ')) RULES[t] = r; };
const dark = (p: Part) => p.c === BLACK, panel = (p: Part) => p.c !== 'c' && p.c !== GLASS;
rule('bancada pia aereo cooktop piaDupla gabineteGavetas ilhaCooktop ilhaPia paneleiro armarioLouca aereoVidro lavaLoucasCuba cantinhoCafe piaFazenda calhaUmida ilhaMesa carrinhoCozinha buffet cristaleira cristaleiraClassica cristaleiraTresPortas cristaleiraVidro cristaleiraBaixa cristaleiraBar cristaleiraEspelhada cristaleiraIndustrial cristaleiraRustica cristaleiraSuspensa', { fill: 'louca' });
rule('cristaleiraProvencal gabineteClassico', { fill: 'louca', skip: (p) => p.h < 15 });
rule('aereoBasculante', { fill: 'louca', kind: 'cima' });
rule('geladeira geladeiraRetro frigobar geladeiraSide geladeiraFrench geladeiraInverse', { fill: 'comida', fillOf: (p) => (p.z > 100 && p.h < 75 && p.w > 60 ? 'gelo' : 'comida') });
rule('freezerVertical', { fill: 'gelo' });
rule('freezerHorizontal', { fill: 'gelo', kind: 'tampa', pick: (p, i) => p.z > i.h - 10 });
rule('adegaClimatizada cervejeira geladeiraExpositora', { fill: 'nada', solid: true, skip: (p) => p.c !== GLASS });
rule('fogao fogao6 fogaoRetro fogaoRange fornoEmbutir fornoEletrico', { fill: 'forno', kind: 'baixo' });
rule('microondas', { fill: 'forno', kind: 'porta' });
rule('torre', { fill: 'forno', kind: 'baixo' });
rule('lavaLoucas lavaLoucasMesa lavaLoucasInox lavaLoucasEmbutida lavaLoucasSlim lavaLoucasVisor lavaLoucasRodizios lavaLoucasRetro lavaCopos', { fill: 'lava', kind: 'baixo' });
rule('lavaLoucasGaveta lavaLoucasDuasGavetas', { fill: 'lava', kind: 'gaveta' });
rule('lavaLoucasTorre', { fill: 'louca', fillOf: (p) => (p.c === METAL ? 'lava' : 'louca'), kind: (p) => (p.c === METAL ? 'baixo' : undefined) });
rule('lavadora secadora torreLavanderia lavadoraRetro lavadoraPreta lavadorasDuplas secadoraParede lavanderiaEmbutida', { fill: 'tambor' });
rule('lavadoraTopo', { fill: 'tambor', kind: 'tampa', pick: (p) => p.c === '#8fa3b5' });
rule('lavanderiaCompleta gabineteLavanderia', { fill: 'caixas', fillOf: (p) => (p.s === 'tuboY' ? 'tambor' : 'caixas') });
rule('lavatorio lavatorioDuplo gabineteFlutuante torreBanheiro armarioEspelheira espelhoTriplo gabineteDuploGrande tanqueArmario armarioServico lavaPet rack painelTv homeTheater aquario rackRetro painelRipadoTv estanteBiblioteca secretaria churrasqueiraGas deposito casinhaFerramentas criado comoda trocador escrivaninha escrivaninhaL criadoSuspenso comodaAlta comodaEspelho gaveteiro arquivo camaBau camaEstante bercoMultifuncional closetSapatos closetL criadoRetro comodaRetro estacaoDupla carrinhoFerramentas', { fill: 'caixas' });
rule('escMesaDiretor escMesaL escMesaDivisoria escArquivoLateral escGaveteiro escArmario escArmarioPastas artMesaAtelie ofiBancadaAco ofiArmario', { fill: 'caixas' });
rule('escGuardaVolumes', { fill: 'caixas', kind: 'porta' });
rule('escCofre', { fill: 'caixas', kind: 'porta', outer: true, pick: (p, i) => p.w === i.w - 8 && p.d === 3 });
rule('escServidor', { fill: 'nada', kind: 'porta', solid: true, pick: (p) => p.c === GLASS });
rule('escCabine', { fill: 'nada', kind: 'porta', solid: true, pick: (p) => p.c === GLASS });
rule('escMultifuncional', { fill: 'nada', kind: 'gaveta', pick: (p, i) => p.w === i.w - 3 && p.d === 2 });
rule('artMapoteca', { fill: 'nada', kind: 'gaveta', pick: (p, i) => p.w === i.w - 4 && p.d === 2 });
rule('artAviamentos ofiParafusos', { fill: 'nada', kind: 'gaveta', pick: (p, i) => p.s === 'caixa' && p.y === i.d / 2 - 1 });
rule('artOurives', { fill: 'nada', kind: 'gaveta', pick: (p) => p.w === 22 && p.d === 2 && p.h === 15 });
rule('ofiCabineteAco', { fill: 'nada', kind: 'porta', solid: true, outer: true, pick: (p) => p.c === GLASS });
const glassFront = (p: Part, i: Size) => p.c === GLASS && p.y > i.d * 0.4 && p.w > i.w * 0.6 && p.h > i.h * 0.3;
rule('imp3Fechada imp3Cores', { fill: 'nada', kind: 'porta', solid: true, outer: true, pick: glassFront, own: (p, i) => p.c === METAL && p.y > i.d / 2 });
rule('imp3Cabine', { fill: 'nada', kind: 'porta', solid: true, outer: true, pick: glassFront });
rule('imp3Movel', { fill: 'caixas', skip: (p) => p.z > 60 });
rule('ofiLaser', { fill: 'nada', kind: 'tampa', solid: true, pick: (p, i) => p.z === 88 && p.w === i.w * 0.78, own: (p) => p.c === GLASS || p.z === 84 });
rule('lareiraEstante', { fill: 'caixas', skip: panel });
rule('bancadaGourmet', { fill: 'louca', skip: dark });
rule('estanteLivrosVidro', { fill: 'nada' });
rule('closetIlha', { fill: 'caixas', kind: 'gaveta' });
rule('sapateira', { fill: 'nada', kind: 'baixo' });
rule('guardaRoupa guardaRoupaInfantil guardaRoupaSolteiro guardaRoupaColonial', { fill: 'roupa' });
rule('guardaRoupaCorrer guardaRoupaEspelho', { fill: 'roupa', kind: 'corre' });
rule('guardaRoupaPortaVidro', { fill: 'nada', skip: (p) => p.c !== GLASS });
rule('bau', { fill: 'caixas', kind: 'tampa', pick: (p, i) => p.z > i.h * 0.7 && p.w > i.w });
rule('box', { fill: 'nada', kind: 'porta', pick: (p, i) => p.c === GLASS && p.w > i.w * 0.9 });
rule('boxRetangular', { fill: 'nada', kind: 'corre', pick: (p, i) => p.c === 'c' && p.w > i.w * 0.4 });
rule('sauna', { fill: 'nada', kind: 'porta', pick: (p, i) => p.d === 5 && p.w < i.w * 0.3 });
rule('elevador', { fill: 'nada', kind: 'corre', pick: (p) => p.h === 210 });

/* Cantos: porta na diagonal, ou uma porta em cada braço do L. */
rule('balcaoCanto', { fill: 'louca', side: { fill: 'louca', pick: (p, i) => p.d === 2 && p.w === 32 && p.h === i.h - 16 } });
rule('guardaRoupaCanto', { fill: 'roupa', side: { fill: 'roupa', pick: (p, i) => p.d === 2 && p.h === i.h - 10 } });
const flat = (p: Part) => Math.abs(p.r ?? 0) < 0.1;
rule('aereoCanto', { fill: 'nada', face: (i) => diagonal(i.w, i.d, 32).face, pick: (p) => flat(p) && p.d === 2 && p.h > 12, hollow: (_f, i) => ell(i, 32, 0, i.h, 2) });
rule('armarioCanto', { fill: 'nada', face: (i) => diagonal(i.w, i.d, 30).face, pick: (p) => flat(p) && p.d === 2 && p.w > 10, hollow: (_f, i) => ell(i, 30, 0, i.h, 6) });
rule('cristaleiraCanto', { fill: 'nada', face: 45, shut: (l) => l.flatMap((p) => (p.r === -45 ? [-1, 1].map((k) => ({ ...p, x: p.x + (k * p.w * Math.SQRT1_2) / 4, y: p.y - (k * p.w * Math.SQRT1_2) / 4, w: p.w / 2 - 0.4 })) : [p])), pick: (p) => flat(p) && p.c === GLASS });
rule('boxPivotante', { fill: 'nada', face: 45, pick: (p) => flat(p) && p.r !== undefined && p.c === GLASS });
rule('escadaArmario', { fill: 'caixas', face: 90, many: true, pick: (p) => p.c === '#dcd3c4' && p.d === 1.6 });

/* Lava-louças de outros formatos. */
rule('lavaLoucasMini', { fill: 'nada', kind: 'tampa', pick: (p) => p.s === 'cupula' });
rule('lavaLoucasCapo', { fill: 'nada', kind: 'sobe', solid: true, lift: hood, shut: (l, i) => l.map((p) => (p.z >= i.h * 0.58 - 0.01 ? { ...p, z: p.z - hood(i) } : p)), pick: (p, i) => p.s === 'caixa' && p.h === i.h * 0.26, own: (p, i) => p.z >= i.h * 0.58 - hood(i) - 0.01 && p.h < 40 && p.d > 5 && p.c !== WHITE && p.s !== 'tuboX' || p.c === DARK && p.s === 'tuboX' });
rule('lavaLoucasAberta', { fill: 'nada', kind: 'baixo', solid: true, pick: (p, i) => p.d === 4 && p.w === i.w - 1 && p.z === 9,
  shut: (l, i) => { const f = -i.d / 2 + 60; return l.filter((p) => p.d !== 56).map((p) => (p.d === 66 ? box(0, f + 2.2, 9, i.w - 1, 4, i.h - 13, p.c) : p.z >= 16 && p.z < 30 ? { ...p, y: p.y - 44 } : p)); }, inside: (f) => [box(0, f.y - 2.4, f.z + 3, f.w - 8, 0.6, f.h - 6, '#8d9499')] });

/* Eletros de bancada e lixeiras. */
const top = (u: number) => (p: Part, i: Size) => p.z >= i.h * u - 0.01;
rule('airFryer', { fill: 'nada', kind: 'gaveta', solid: true, pick: (p, i) => p.s === 'caixa' && p.w === i.w * 0.72, run: (i) => i.d * 0.62, inside: (f, i) => {
  const D = i.d * 0.56, w = f.w - 2, y = back(f) - D / 2, h = f.h * 0.7, z = f.z + 0.6, c = '#565c60';
  return [box(0, y, z, w, D, 0.8, c), ...[-1, 1].map((k) => box(k * (w / 2 - 0.4), y, z, 0.8, D, h, c)), box(0, y - D / 2 + 0.4, z, w, 0.8, h, c), ...rep(14, (k) => ({ ...box(((k * 7) % 5 - 2) * w * 0.16, y + ((k * 3) % 7 - 3) * D * 0.11, z + 1 + (k % 4) * 1.5, 1.4, D * 0.3, 1.4, k % 3 ? '#e8c04a' : '#d9a045'), r: (k * 53) % 180 }))];
} });
rule('panificadora', { fill: 'pao', kind: 'tampa', pick: (p) => p.s === 'cupula', own: top(0.72) });
rule('sanduicheira', { fill: 'nada', kind: 'tampa', solid: true, pick: (p) => p.s === 'cupula', own: top(0.5), hollow: (l, i) => [...l, ...[-1, 1].map((k) => box(k * i.w * 0.21, -2, i.h * 0.48, i.w * 0.36, i.d * 0.42, 2.2, '#d9a045'))] });
rule('waffleira', { fill: 'nada', kind: 'tampa', solid: true, pick: (p, i) => p.z === i.h * 0.5, own: top(0.5) });
const soup = (u: number, k: number, c: string, x = 0) => (l: Part[], i: Size) => [...l, cyl(x * i.w, 0, i.h * u, i.w * k, 0.8, DARK), cyl(x * i.w, 0, i.h * u + 0.4, i.w * k * 0.92, 0.8, c)];
rule('panelaEletrica', { fill: 'nada', kind: 'tampa', solid: true, pick: (p) => p.c === GLASS, own: top(0.7), hollow: (l, i) => [...l, cyl(0, 0, i.h * 0.64 + 1.2, i.d * 0.88, 1.2, '#fbf7ea')] });
rule('panelaPressaoEletrica', { fill: 'nada', kind: 'tampa', solid: true, pick: (p) => p.s === 'cupula', own: top(0.64), hollow: soup(0.62, 0.86, '#c98b3c') });
rule('roboCozinha', { fill: 'nada', kind: 'tampa', solid: true, pick: (p, i) => p.z === i.h * 0.84, own: top(0.84), hollow: soup(0.82, 0.5, '#c98b3c', 0.12) });
rule('maquinaGelo', { fill: 'nada', kind: 'tampa', pick: (p) => p.c === GLASS });
rule('freezerSorvete', { fill: 'nada', kind: 'tampa', solid: true, pick: (p) => p.c === GLASS });
rule('tanquinho', { fill: 'tambor', kind: 'tampa', pick: (p) => p.s === 'cilindro' });
rule('lixeiraCozinha', { fill: 'nada', kind: 'tampa', solid: true, pick: (p) => p.s === 'cupula', hollow: (l, i) => [...l, cyl(0, 0, i.h - 9.2, i.w * 0.9, 0.8, DARK)] });
rule('lixeiraAutomatica', { fill: 'nada', kind: 'tampa', pick: (p, i) => p.z === i.h * 0.86, own: top(0.86) });
rule('lixeiraEmbutida', { fill: 'nada', kind: 'gaveta', solid: true, run: (i) => i.d - 60, pick: (p, i) => p.h === i.h - 18, own: (p, i) => p.z >= 10 && p.z < i.h - 5,
  shut: (l, i) => l.map((p) => (p.z >= 10 && p.z < i.h - 5 ? { ...p, y: p.d === i.d - 34 ? -i.d / 2 + 30 : p.y - (i.d - 60), d: Math.min(p.d, 52) } : p)) });

/* Sofás-camas: a cama de baixo sai como gaveta; no outro, o assento vem para a frente e o colchão aparece atrás dele. */
rule('sofaCamaAuxiliar', { fill: 'nada', kind: 'gaveta', solid: true, pick: (p, i) => p.w === i.w - 26 && p.d === 4, own: (p) => p.z === 22, run: (i) => i.d - 14, inside: (f, i) => { const D = i.d - 18, y = back(f) - D / 2, w = f.w - 4; return [box(0, y, 7, w, D, 6, '#a9794f'), box(0, y, 13, w - 2, D - 2, 13, WHITE), box(-w / 2 + 28, y, 25, 38, 58, 10, '#ffffff'), box(w * 0.14, y, 25, w * 0.66, D - 1, 5)]; } });
rule('sofaCamaEstica', { fill: 'nada', kind: 'gaveta', solid: true, pick: (p, i) => p.w === i.w - 33 && p.d === 6, own: (p, i) => p.z === 26 && p.w === i.w - 33, run: () => 104, inside: (f, i) => [box(0, i.d / 2 - 85 - 47, 27, f.w - 1, 114, 17, WHITE), box(0, i.d / 2 - 85 - 40, 8, f.w - 4, 90, 18), box(0, i.d / 2 - 85 - 20, 43, f.w, 60, 4), box(0, i.d / 2 - 46, 8, f.w - 2, 82, 18), ...[-1, 1].map((k) => cyl(k * (f.w / 2 - 8), i.d / 2 - 10, 0, 4, 8, '#a9794f'))] });

/* Outros móveis com porta ou gaveta. */
rule('criadoLivros', { fill: 'caixas', kind: 'gaveta', pick: (p) => p.s === 'caixa' && p.d === 1.6 });
rule('penteadeiraRetro', { fill: 'caixas', kind: 'gaveta', pick: (p) => p.h === 10 && p.d === 1.4 });
rule('lareiraEletrica', { fill: 'caixas', kind: 'porta', skip: panel });
rule('gabineteRipado', { fill: 'caixas', kind: 'porta', outer: true, pick: (p) => p.d === 0.2, shut: (l, i) => [...l, ...[-1, 1].map((k) => box((k * i.w) / 4, i.d / 2 - 2.8, 25, i.w / 2 - 0.4, 0.2, i.h - 30, '#7a5a41'))] });
rule('aereoEscorredor', { fill: 'nada', kind: 'cima', solid: true, pick: (p, i) => p.d === 2 && p.h === i.h - 1, shut: (l, i) => l.map((p) => (p.tilt ? box(0, i.d / 2 + 1.1, 0.5, i.w - 0.6, 2, i.h - 1) : p)) });
rule('despensaPorta', { fill: 'nada', kind: 'porta', solid: true, outer: true, turn: 135, pick: (p, i) => p.d === 3 && p.h === i.h - 4 && p.w < 60, tuck: (p) => p.w === 36,
  shut: (l, i) => l.map((p) => (p.r ? { ...p, r: undefined, x: Math.sign(p.x) * 22.6, y: -i.d / 2 + (p.w === 36 ? 46 : 51.6) } : p)) });
/** Quanto o capô da lava-louças industrial sobe. */
function hood(i: Size) { return i.h * 0.3 - 17; }
/** Interior de um armário em L: fundo, laterais e prateleiras com louça e mantimentos. */
function ell({ w, d }: Size, most: number, z: number, h: number, n: number, core = true): Part[] {
  const c = diagonal(w, d, most), a = core ? c.a : most, each = (h - 2) / n;
  return [box(0, -d / 2 + 1, z, w, 2, h), box(-w / 2 + 1, 0, z, 2, d, h), box(w / 2 - 1, -d / 2 + a / 2, z, 2, a, h), box(-w / 2 + a / 2, d / 2 - 1, z, a, 2, h),
    ...rep(n + 1, (k) => [box(0, -d / 2 + a / 2, z + k * each, w - 1, a - 1, 2), box(-w / 2 + a / 2, a / 2, z + k * each, a - 1, d - a - 1, 2), ...(core ? [{ ...c.core, z: z + k * each + 0.1, h: 1.8 }] : [])]),
    ...rep(n, (k) => { const y = z + k * each + 2, t = each - 5, q = Math.min(a * 0.5, 16); return [cyl(w / 2 - q - 4, -d / 2 + a / 2, y, q, Math.min(t, 6), CHINA[k % 4]), cyl(-w / 2 + a / 2, d / 2 - q - 4, y, q, Math.min(t, 14), METAL), box(-w / 2 + a / 2, -d / 2 + a / 2, y, q, q, Math.min(t, 20), FOOD[(k + 1) % 6]), cup(-w / 2 + a + 2, -d / 2 + a / 2, y, 9, Math.min(t, 9), CHINA[(k + 1) % 4]), cyl(-w / 2 + a / 2, -d / 2 + a + 2, y, 9, Math.min(t, 18), FOOD[(k + 3) % 6])]; })];
}

const louca: Rule = { fill: 'louca' };
const MOD_RULES: Partial<Record<Mod['kind'], Rule>> = {
  porta: louca, gavetas: louca, pia: louca, cooktop: louca, aereo: louca, aereoVidro: louca,
  forno: { fill: 'forno', kind: 'baixo' }, lavaLoucas: { fill: 'lava', kind: 'baixo' }, geladeira: { fill: 'comida' },
  torre: { fill: 'louca', fillOf: (p) => (dark(p) ? 'forno' : 'louca'), kind: (p) => (dark(p) ? 'baixo' : undefined) },
  canto: { fill: 'nada', solid: true, pick: (p) => p.d === 2 && p.h > 30 && p.w < 60, side: { fill: 'nada', solid: true, pick: (p) => p.d === 2 && p.h > 30 && p.w < 60 }, hollow: (l, i) => [...l.filter((p) => p.c !== 'c' || p.h < 30), ...ell(i, 57, 10, i.h - 13, 2, false)] },
  micro: { fill: 'louca', fillOf: (p) => (dark(p) ? 'forno' : 'louca'), kind: (p) => (dark(p) ? 'porta' : undefined) },
};
const ruleOf = (i: Pick<Item, 'type' | 'mod' | 'asset'>) => (i.asset ? undefined : i.mod ? MOD_RULES[i.mod.kind] : RULES[i.type]);
export const RULED = Object.keys(RULES);
/** Itens desenhados abertos, como a lava-louças com a louça à mostra. */
const born = (i: Pick<Item, 'type' | 'asset' | 'mod'>) => !i.asset && !i.mod && ['lavaLoucasCapo', 'lavaLoucasAberta', 'lixeiraEmbutida', 'aereoEscorredor', 'despensaPorta'].includes(i.type);

/* ---------- Procura das frentes ---------- */

const x0 = (p: Part) => p.x - p.w / 2, x1 = (p: Part) => p.x + p.w / 2, z1 = (p: Part) => p.z + p.h, front = (p: Part) => p.y + p.d / 2, back = (p: Part) => p.y - p.d / 2;
const shared = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0);
/** Corpo cheio logo atrás de uma frente. */
const behind = (b: Part, p: Part) => b !== p && b.s === 'caixa' && b.d >= 10 && !b.r && !b.tilt && Math.abs(back(p) - front(b)) < 4.1 && shared(x0(b), x1(b), x0(p), x1(p)) > p.w * 0.8 && shared(b.z, z1(b), p.z, z1(p)) > p.h * 0.8;
const looks = (p: Part) => !p.r && Math.abs(p.tilt ?? 0) < 6 && ((p.s === 'caixa' && p.w >= 10 && p.h >= 12 && p.d <= 6) || (p.s === 'tuboY' && p.w >= 25 && p.d < 4));
const within = (p: Part, f: Part) => x0(p) > x0(f) - 1 && x1(p) < x1(f) + 1 && p.z > f.z - 1 && z1(p) < z1(f) + 1;
/** Distância do centro de uma peça até o retângulo da frente. */
const off = (p: Part, f: Part) => Math.max(x0(f) - p.x, p.x - x1(f), f.z - (p.z + p.h / 2), p.z + p.h / 2 - z1(f), 0);

function kindOf(f: Part, held: Part[], r: Rule, h: number): Kind {
  const k = typeof r.kind === 'function' ? r.kind(f, h) : r.kind;
  if (k) return k;
  if (f.s === 'tuboY') return 'porta';
  if (held.some((p) => p.h > p.w * 2 && Math.abs(p.x - f.x) > f.w * 0.2)) return 'porta';
  if (f.h <= 75 && held.some((p) => p.w > p.h * 2.5 && p.w < f.w && Math.abs(p.x - f.x) < f.w * 0.1)) return 'gaveta';
  return f.h < 45 && f.w > f.h * 1.05 ? 'gaveta' : 'porta';
}

/* ---------- O que há dentro ---------- */

interface Hole { x: number; y: number; z: number; w: number; d: number; h: number }
const LINING: Partial<Record<Fill, string>> = { comida: '#eef1f2', gelo: '#e6eef2', forno: '#2f3336', lava: '#c3c9cc', tambor: '#3a4044' };
const FOOD = ['#c33a32', '#e8c04a', '#7f9a4a', '#e08a3c', '#6f8ea6', '#f1ece0'], CHINA = ['#ffffff', '#6f8ea6', '#ffffff', '#c98b6b'], FOLD = ['#6f8ea6', '#d8cdbb', '#c98b6b', '#7f9a86', '#e4e0d6'];
/** Fileira de `f` peças ao longo da largura, com espaço de `step` entre elas. */
const line = (o: Hole, step: number, f: (x: number, k: number) => Part[]) => { const n = Math.floor(o.w / step); return Array.from({ length: n }, (_, k) => f(o.x - o.w / 2 + (o.w / n) * (k + 0.5), k)).flat(); };
/** Prateleiras no vão, com o que fica em cima de cada uma. */
const levels = (o: Hole, gap: number, c: string | null, on: (z: number, h: number, r: number) => Part[]) => {
  const n = Math.max(1, Math.round(o.h / gap)), each = o.h / n;
  return Array.from({ length: n }, (_, r) => [...(r && c ? [box(o.x, o.y - 1, o.z + r * each - 1, o.w, o.d - 3, 1.4, c)] : []), ...on(o.z + r * each + 0.4, each - 2, r)]).flat();
};
function contents(o: Hole, fill: Fill, body: string): Part[] {
  const l = LINING[fill], y0 = o.y - o.d / 2, out: Part[] = l ? [box(o.x, y0 + 0.4, o.z, o.w, 0.8, o.h, l), box(o.x, o.y, o.z, o.w, o.d, 0.6, l), box(o.x, o.y, o.z + o.h - 0.6, o.w, o.d, 0.6, l), ...[-1, 1].map((k) => box(o.x + k * (o.w / 2 - 0.3), o.y, o.z, 0.6, o.d, o.h, l))] : [];
  if (o.w < 12 || o.h < 10 || o.d < 8) return out;
  if (fill === 'louca') out.push(...levels(o, 34, body, (z, h, r) => line(o, 17, (x, k) => (r % 2 ? [cup(x, o.y, z, 9, Math.min(9, h), CHINA[k % 4])] : k % 3 === 2 ? [cyl(x, o.y, z, 14, Math.min(12, h), METAL)] : Array.from({ length: 4 }, (_, j) => cyl(x, o.y, z + j * 1.6, 15 - (k % 2) * 3, 1.2, CHINA[k % 4]))))));
  if (fill === 'comida') out.push(...levels(o, 33, '#cfe3ea', (z, h, r) => line(o, 13, (x, k) => { const c = FOOD[(k + r * 2) % 6]; return (k + r) % 3 === 0 ? [cyl(x, o.y + 2, z, 7, Math.min(22, h), c), cyl(x, o.y + 2, z + Math.min(22, h), 3, Math.min(3, h * 0.1), WHITE)] : (k + r) % 3 === 1 ? [box(x, o.y, z, 10, Math.min(16, o.d - 6), Math.min(11, h), c)] : [ball(x, o.y + 5, z, 8, 8, c), ball(x, o.y - 4, z, 8, 8, c)]; })));
  if (fill === 'gelo') out.push(...levels(o, 24, '#cfe3ea', (z, h, r) => line(o, 18, (x, k) => [box(x, o.y, z, 14, Math.min(22, o.d - 6), Math.min(6 + ((k + r) % 3) * 4, h), FOOD[(k + r * 2) % 6])])));
  if (fill === 'forno') out.push(...[0.3, 0.62].flatMap((u) => [...Array.from({ length: 5 }, (_, k) => box(o.x, y0 + 3 + ((o.d - 6) / 4) * k, o.z + o.h * u, o.w - 1.4, 0.8, 0.8, METAL)), ...[-1, 1].map((k) => box(o.x + k * (o.w / 2 - 1.6), o.y, o.z + o.h * u, 0.8, o.d - 4, 0.8, METAL))]), ...(o.h > 26 ? [box(o.x, o.y, o.z + o.h * 0.3 + 0.8, o.w * 0.6, o.d * 0.6, 4, '#c9b29a'), box(o.x, o.y, o.z + o.h * 0.3 + 4.8, o.w * 0.56, o.d * 0.56, 2, '#d9a045')] : []));
  if (fill === 'lava') out.push(...levels(o, 30, null, (z, h, r) => [...[-1, 1].flatMap((k) => [box(o.x + k * (o.w / 2 - 2), o.y, z + 3, 0.8, o.d - 4, 5, '#8d9499'), box(o.x, o.y + k * (o.d / 2 - 2.4), z + 3, o.w - 4, 0.8, 5, '#8d9499')]), box(o.x, o.y, z + 2.4, o.w - 4, o.d - 4, 0.6, '#8d9499'), ...line({ ...o, w: o.w - 8 }, r % 2 ? 11 : 6, (x, k) => (r % 2 ? [cyl(x, o.y + 6, z + 3, 7, Math.min(10, h - 4), GLASS), cup(x, o.y - 8, z + 3, 9, Math.min(7, h - 4), CHINA[k % 4])] : [tubeX(x, o.y + 4, z + 3, 1.2, Math.min(21, h - 4, o.d - 8), CHINA[(k + 1) % 4])]))]));
  if (fill === 'tambor') out.push(...line({ ...o, w: o.w - 6 }, 11, (x, k) => [ball(x, o.y + 4, o.z + 0.6, 15, Math.min(o.h * 0.5, 13 + (k % 2) * 4), FOLD[k % 5], Math.min(26, o.d - 6))]));
  if (fill === 'pao') out.push(box(o.x, o.y, o.z, o.w * 0.8, o.d * 0.7, o.h * 0.75, '#d9a045'), box(o.x, o.y, o.z + o.h * 0.75, o.w * 0.72, o.d * 0.62, 1.5, '#b9783a'));
  if (fill === 'roupa') {
    if (o.h < 60) return [...out, ...contents(o, 'caixas', body)];
    const top = o.z + o.h * 0.84, long = Math.min(105, o.h * 0.6), deep = Math.min(42, o.d - 6);
    out.push(box(o.x, o.y, top + 6, o.w, o.d - 2, 1.6, body), box(o.x, o.y, top + 7.6, o.w * 0.7, deep * 0.8, Math.min(14, o.h * 0.1), '#c9a77f'), tubeX(o.x, o.y, top, o.w, 2.4, METAL),
      ...line({ ...o, w: o.w - 2 }, 7, (x, k) => { const t = long * (0.72 + ((k * 5) % 4) * 0.09); return [box(x, o.y, top - 3 - t, 3.6, deep, t, FOLD[(k * 3 + 1) % 5])]; }), box(o.x, o.y, o.z + 0.2, o.w * 0.74, deep * 0.7, Math.min(16, o.h * 0.12), '#b98a5e'));
  }
  if (fill === 'caixas') out.push(...levels(o, 36, body, (z, h, r) => line(o, 24, (x, k) => ((k + r) % 2 ? [box(x, o.y, z, 17, Math.min(26, o.d - 5), Math.min(15, h), '#c9a77f')] : Array.from({ length: Math.max(1, Math.min(4, Math.floor(h / 5))) }, (_, j) => box(x, o.y, z + j * 4.4, 18, Math.min(24, o.d - 5), 4, FOLD[(j + k + r) % 5]))))));
  return out;
}

/** Corpo com os vãos escavados: faixas cheias em volta e só o fundo atrás de cada vão. `up` abre por cima. */
function carve(b: Part, holes: Hole[], up: boolean): Part[] {
  if (up) { const t = 3, q = (x: number, y: number, w: number, d: number, h = b.h) => ({ ...b, x, y, w, d, h }); return [q(b.x, b.y, b.w, b.d, t), ...[-1, 1].flatMap((k) => [q(b.x + k * (b.w - t) / 2, b.y, t, b.d), q(b.x, b.y + k * (b.d - t) / 2, b.w - 2 * t, t)])]; }
  const cuts = (a: number, z: number, l: number[]) => [...new Set([a, ...l.filter((v) => v > a + 0.01 && v < z - 0.01), z])].sort((p, q) => p - q);
  const xs = cuts(x0(b), x1(b), holes.flatMap((o) => [o.x - o.w / 2, o.x + o.w / 2])), out: Part[] = [];
  const inside = (o: Hole, x: number, z: number) => Math.abs(x - o.x) < o.w / 2 && z > o.z && z < o.z + o.h;
  for (let i = 1; i < xs.length; i++) {
    const x = (xs[i] + xs[i - 1]) / 2, w = xs[i] - xs[i - 1], zs = cuts(b.z, z1(b), holes.filter((o) => Math.abs(x - o.x) < o.w / 2).flatMap((o) => [o.z, o.z + o.h]));
    for (let j = 1; j < zs.length; j++) {
      const z = (zs[j] + zs[j - 1]) / 2, h = zs[j] - zs[j - 1], o = holes.find((k) => inside(k, x, z)), d = o ? o.y - o.d / 2 - back(b) : b.d;
      out.push({ ...b, x, w, z: zs[j - 1], h, d, y: back(b) + d / 2 });
    }
  }
  return out;
}

/** Gira as peças `g` graus no piso. De 90 em 90 as caixas trocam largura por fundo, para continuarem retas. */
function rotate(l: Part[], g: number): Part[] {
  if (!g) return l;
  const a = (g * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a);
  return l.map((p) => ({ ...p, x: p.x * c - p.y * n, y: p.x * n + p.y * c, ...(Math.abs(g) === 90 ? { w: p.d, d: p.w, s: p.s === 'tuboX' ? 'tuboY' as const : p.s === 'tuboY' ? 'tuboX' as const : p.s } : { r: (p.r ?? 0) + g }) }));
}
const mirror = (l: Part[]) => l.map((p) => ({ ...p, x: -p.x, r: p.r && -p.r }));

function find(i: Pick<Item, 'type' | 'w' | 'd' | 'h' | 'flip' | 'mod' | 'asset'>): Opened | null {
  const r = ruleOf(i);
  if (!r) return null;
  // Tudo é feito sem espelhar; no fim, um móvel espelhado troca de lado.
  const drawn = partsOf({ ...i, flip: undefined, mod: i.mod && { ...i.mod, open: undefined } }), all = r.shut ? r.shut(drawn, i) : drawn;
  let o: Opened = { fixed: all, hollow: all, leaves: [] };
  for (const k of [r, r.side]) {
    if (!k) continue;
    const g = k === r.side ? 90 : typeof k.face === 'function' ? k.face(i) : k.face ?? 0, got = seek(rotate(o.fixed, g), k, i);
    if (!got) continue;
    const hollow = o.leaves.length ? seek(rotate(o.hollow, g), k, i)?.hollow ?? got.hollow : got.hollow, a = (-g * Math.PI) / 180;
    o = { fixed: rotate(got.fixed, -g), hollow: rotate(hollow, -g), leaves: [...o.leaves, ...got.leaves.map((m) => ({ ...m, parts: rotate(m.parts, -g), inside: rotate(m.inside, -g), at: [m.at[0] * Math.cos(a) - m.at[1] * Math.sin(a), m.at[0] * Math.sin(a) + m.at[1] * Math.cos(a), m.at[2]] as Moving['at'] }))] };
  }
  if (!o.leaves.length) return null;
  const real = (p: Part) => p.w > 0 && p.d > 0 && p.h > 0;
  if (r.hollow) o.hollow = r.hollow(o.fixed, i).filter(real);
  for (const m of o.leaves) m.inside = m.inside.filter(real);
  return i.flip ? { fixed: mirror(o.fixed), hollow: mirror(o.hollow), leaves: o.leaves.map((m) => ({ ...m, parts: mirror(m.parts), inside: mirror(m.inside), at: [-m.at[0], m.at[1], m.at[2]], turn: -m.turn, dx: -m.dx })) } : o;
}

/** Acha as folhas viradas para a frente (+y) e escava o corpo atrás delas. */
function seek(all: Part[], r: Rule, i: Pick<Item, 'type' | 'w' | 'd' | 'h'>): Opened | null {
  let fronts = all.filter((p) => (r.pick ? r.pick(p, i) : looks(p) && !r.skip?.(p) && ((p.c === GLASS && p.d <= 1.2 && p.h >= 20) || all.some((b) => behind(b, p)))));
  // Visor, moldura e painel desenhados em cima de uma folha vão junto com ela.
  if (!r.pick) fronts = fronts.filter((p) => !fronts.some((f) => f !== p && within(p, f) && f.w * f.h > p.w * p.h && p.y >= f.y));
  if (!fronts.length) return null;
  const held = new Map<Part, Part[]>(fronts.map((f) => [f, []])), taken = new Set<Part>(fronts);
  for (const p of all) {
    if (taken.has(p)) continue;
    if (r.own) { if (r.own(p, i)) { held.get(fronts[0])!.push(p); taken.add(p); } continue; }
    const near = fronts.filter((f) => p.y >= f.y - 1.2 && back(p) < front(f) + 9 && p.w <= f.w + 6 && p.h <= f.h + 6 && p.d < 14 && off(p, f) < 4.5).sort((a, b) => off(p, a) - off(p, b))[0];
    if (near && !(r.kind === 'tampa')) { held.get(near)!.push(p); taken.add(p); }
  }
  const holes = new Map<Part, Hole[]>(), extra: Part[] = [], lids = new Set<Part>();
  const leaves = fronts.map((f, n): Moving => {
    const own = held.get(f)!.filter((p) => !r.tuck?.(p)), kind = kindOf(f, own, r, i.h), fill = r.fillOf?.(f) ?? r.fill, inside: Part[] = [...held.get(f)!.filter((p) => r.tuck?.(p)), ...(r.inside?.(f, i) ?? [])];
    const m: Moving = { parts: [f, ...own], kind, at: [f.x, back(f), f.z], turn: 0, tip: 0, dx: 0, dy: 0, inside };
    const bodies = r.solid ? [] : kind === 'tampa' ? all.filter((b) => b.s === 'caixa' && b.h > 20 && Math.abs(z1(b) - f.z) < 3 && b.d > f.d * 0.8) : all.filter((b) => (r.many ? b.s === 'caixa' && b.d >= 10 && !b.r && Math.abs(back(f) - front(b)) < 4.1 && shared(x0(b), x1(b), x0(f), x1(f)) > 1 && b.h > 30 : behind(b, f)));
    const b = bodies[0], deep = (b?.d ?? 30) - 3;
    if (b && kind === 'tampa') { if (!lids.has(b)) { lids.add(b); const o = { x: b.x, y: b.y, z: b.z + 3, w: b.w - 6, d: b.d - 6, h: b.h * 0.55 }; extra.push(...contents(o, fill === 'tambor' ? 'tambor' : fill === 'gelo' || fill === 'pao' || fill === 'nada' ? fill : 'caixas', b.c).filter((p) => z1(p) < z1(b) - 1)); } }
    else if (b && f.s === 'tuboY') {
      // Porta redonda: a boca do tambor é um disco escuro com roupa.
      const y = front(b), s = f.w, z = f.z;
      extra.push(tubeY(f.x, y + 0.3, z + s * 0.04, 1, s * 0.92, METAL), tubeY(f.x, y + 0.7, z + s * 0.1, 1, s * 0.8, '#24282b'), ...[-1, 0, 1].map((k) => ball(f.x + k * s * 0.17, y + 0.8, z + s * 0.17 + Math.abs(k) * s * 0.05, s * 0.26, s * 0.22, FOLD[k + 1], 3)));
    } else for (const k of bodies) {
      const a = Math.max(x0(f) + 1.2, x0(k) + (r.many ? 0 : 1.2)), c = Math.min(x1(f) - 1.2, x1(k) - (r.many ? 0 : 1.2)), z = Math.max(f.z, k.z) + 1.2, t = Math.min(z1(f), z1(k)) - 1.2, y = back(k) + 2;
      if (c - a < 4 || t - z < 4) continue;
      const o: Hole = { x: (a + c) / 2, y: (y + front(k)) / 2, z, w: c - a, d: front(k) - y, h: t - z };
      holes.set(k, [...(holes.get(k) ?? []), o]);
      if (kind !== 'gaveta' && k === b) extra.push(...contents(r.many ? { ...o, x: f.x, w: f.w - 2.4, h: Math.min(...bodies.map(z1), z1(f)) - 1.2 - z } : o, fill, k.c));
    }
    if (kind === 'porta') {
      const pull = r.outer ? undefined : own.filter((p) => p.h > p.w * 1.5 && p.h < f.h * 0.9 && Math.abs(p.x - f.x) > f.w * 0.2)[0] ?? own.find((p) => Math.abs(p.x - f.x) > f.w * 0.3 && p.w < 8);
      // Sem puxador de lado, a dobradiça fica para fora do móvel.
      const left = pull ? pull.x > f.x : f.x < -1 || Math.abs(f.x) <= 1;
      m.at = [left ? x0(f) : x1(f), back(f), f.z];
      m.turn = (left ? -1 : 1) * (r.turn ?? 105);
      if (fill === 'comida' && f.w > 28 && f.h > 50) for (const u of [0.12, 0.45, 0.74]) { const z = f.z + f.h * u, y = back(f) - 5; inside.push(box(f.x, y, z, f.w - 10, 9, 1.4, '#dfe8ec'), box(f.x, y - 4.2, z, f.w - 10, 0.8, 6, '#dfe8ec'), ...line({ x: f.x, y, z, w: f.w - 14, d: 9, h: 20 }, 10, (x, k) => [cyl(x, y, z + 1.4, 6.4, 13 + (k % 3) * 3, FOOD[(k + Math.round(u * 10)) % 6])])); }
    }
    if (kind === 'baixo') m.tip = i.type === 'sapateira' ? 38 : 86;
    if (kind === 'cima') { m.at = [f.x, back(f), z1(f)]; m.tip = -95; }
    if (kind === 'tampa') m.tip = -72;
    if (kind === 'sobe') m.dz = r.lift?.(i) ?? f.h;
    if (kind === 'corre') { const side = fronts.length > 1 ? (n < fronts.length - 1 ? 1 : -1) : 1; m.dx = i.type === 'elevador' ? (f.x < 0 ? -1 : 1) * f.w * 0.9 : side * (Math.abs(fronts[n + side]?.x - f.x) || f.w) * 0.94; }
    if (kind === 'gaveta' && r.run) m.dy = r.run(i);
    else if (kind === 'gaveta') {
      // De cima para baixo cada gaveta sai mais, para dar para ver todas juntas.
      const col = fronts.filter((p) => Math.abs(p.x - f.x) < f.w * 0.4).sort((p, q) => q.z - p.z), row = col.indexOf(f), run = Math.min(deep * 0.85, 48);
      m.dy = run * (col.length > 1 ? 0.45 + (0.55 * row) / (col.length - 1) : 0.8);
      const w = f.w - 5, h = Math.max(3, f.h * 0.6), y = back(f) - run / 2, z = f.z + 1.5, wood = '#e9dfcc';
      inside.push(box(f.x, y, z, w, run, 1, wood), ...[-1, 1].map((k) => box(f.x + k * (w / 2 - 0.5), y, z, 1, run, h, wood)), box(f.x, y - run / 2 + 0.5, z, w, 1, h, wood));
      if (fill === 'lava') inside.push(...line({ x: f.x, y, z, w: w - 8, d: run, h }, 6, (x, k) => [tubeX(x, y, z + 1, 1.2, Math.min(20, f.h - 8), CHINA[k % 4])]));
      else if (fill === 'comida' || fill === 'gelo') inside.push(...line({ x: f.x, y, z, w: w - 4, d: run, h }, 13, (x, k) => [ball(x, y + run * 0.2, z + 1, 10, 9, FOOD[k % 6]), ball(x, y - run * 0.15, z + 1, 10, 9, FOOD[(k + 2) % 6])]));
      else if (fill === 'louca') inside.push(...line({ x: f.x, y, z, w: w - 4, d: run, h }, 6, (x, k) => [box(x, y, z + 1, 1.6, run * 0.6, 1, k % 2 ? METAL : '#8d9499')]));
      else inside.push(...line({ x: f.x, y, z, w: w - 3, d: run, h }, 19, (x, k) => [box(x, y, z + 1, 15, run * 0.75, h * 0.7, FOLD[k % 5])]));
    }
    return m;
  });
  const fixed = all.filter((p) => !taken.has(p));
  return { fixed, hollow: [...fixed.flatMap((p) => (lids.has(p) ? carve(p, [], true) : holes.has(p) ? carve(p, holes.get(p)!, false) : [p])), ...extra].filter((p) => p.w > 0 && p.d > 0 && p.h > 0), leaves };
}

const seen = new WeakMap<object, Opened | null>();
/** Folhas de um móvel, ou nada quando ele não abre. */
export function opened(i: Item): Opened | null {
  if (!seen.has(i)) seen.set(i, find(i));
  return seen.get(i)!;
}
/** Quanto a folha `n` está aberta, de 0 a 1. */
export const ajar = (i: Item, n: number) => (i.open ? (i.open.includes(n) ? 1 : 0) : i.mod?.open ?? (born(i) ? 1 : 0));
export const isOpen = (i: Item) => (i.open ? i.open.length > 0 : !!i.mod?.open || born(i));
/** Abre ou fecha a folha `n`; sem ela, o móvel inteiro. */
export function toggled(i: Item, n?: number, to?: boolean): Pick<Item, 'open' | 'mod'> {
  const all = opened(i)?.leaves.map((_, k) => k) ?? [];
  const now = all.filter((k) => ajar(i, k) > 0.05);
  const open = n === undefined ? (to ?? !now.length ? all : []) : now.includes(n) ? now.filter((k) => k !== n) : [...now, n].sort((a, b) => a - b);
  return { open: open.length ? open : born(i) ? [] : undefined, mod: i.mod?.open ? { ...i.mod, open: undefined } : i.mod };
}
