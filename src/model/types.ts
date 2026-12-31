/** Todas as medidas do modelo são em centímetros; ângulos em graus. */
import type { RoofPartKind } from './roofParts';
export interface Pt { x: number; y: number }

/** Campos opcionais: projetos antigos não os têm e continuam valendo. */
/** Do que a parede é feita. Valores em walls.ts. */
export type WallMade = 'concreto' | 'ceramico' | 'macico' | 'soloCimento' | 'moldada' | 'steelFrame' | 'woodFrame' | 'taipa' | 'adobe' | 'baiano' | 'concretoVedacao' | 'celular' | 'drywall';
export interface Wall {
  id: string; a: Pt; b: Pt; thickness: number;
  /** Altura própria na ponta a e na ponta b (topo inclinado). Sem valor, vale o pé-direito. */
  height?: number; heightB?: number;
  /** Divisória invisível: separa ambientes sem existir de fato. */
  hidden?: boolean;
  glass?: boolean;
  /** Material, e resistência do bloco em MPa. Sem valor, vale o material da casa. */
  made?: WallMade; fbk?: number;
  /** Paredes de andares diferentes com o mesmo valor mudam juntas. */
  link?: string;
  /** Parede vazada, montada com peças de cobogó. */
  cobogo?: Cobogo;
  /** Cor de cada face, por cima da cor do cômodo. A face A fica à direita de quem olha de a para b na tela. */
  colorA?: string; colorB?: string;
  /** Trechos da mesma parede curva têm o mesmo valor. */
  arc?: string;
  /** Reforma: a demolir some do 3D; a nova aparece hachurada na planta. */
  state?: 'demolir' | 'nova';
  /** Sustenta a casa: a planta marca e o app avisa antes de tirar. `false` é só vedação; sem valor, vale a escolha da simulação. */
  bearing?: boolean;
}

export type OpeningKind =
  | 'porta' | 'portaDupla' | 'correr' | 'garagem' | 'vao' | 'janela' | 'basculante'
  | 'celeiro' | 'sanfonada' | 'arco' | 'fixa' | 'redonda' | 'veneziana';

export interface Opening {
  id: string;
  wallId: string;
  kind: OpeningKind;
  /** Posição do centro ao longo da parede, de 0 (ponta a) a 1 (ponta b). */
  t: number;
  width: number;
  height: number;
  sill: number;
  flipSide: boolean;
  flipHinge: boolean;
  /** Cor da folha e quanto ela está aberta (0 a 1). */
  color?: string;
  open?: number;
  /** Modelo do catálogo (src/model/openings.ts). `kind` continua sendo o tipo básico mais parecido. */
  style?: string;
}
/** `size` = lado da peça em cm; sem valor, vale o do modelo. */
export interface Cobogo { model: string; color?: string; size?: number }

/** Módulo de cozinha planejada (ver model/kitchen). */
export type ModKind = 'porta' | 'gavetas' | 'pia' | 'cooktop' | 'forno' | 'torre' | 'geladeira' | 'lavaLoucas' | 'aberto' | 'canto' | 'aereo' | 'aereoVidro' | 'aereoAberto' | 'micro' | 'coifa' | 'vao';
export interface Mod {
  kind: ModKind;
  /** Puxador: barra, cava (perfil) ou sem. */
  pull?: 'barra' | 'cava' | 'nenhum';
  /** Altura do frontão acima do tampo. */
  splash?: number;
  /** Quanto as portas e gavetas estão abertas (0 a 1). */
  open?: number;
}

/** Acessórios de carro (ver model/gear). Nos suportes, o número é o de bicicletas: 0 é o suporte vazio. */
export interface Gear { rack?: 'aberto' | 'malas' | 'bau'; roof?: number; rear?: number }

export interface Item {
  id: string;
  type: string;
  x: number;
  y: number;
  rot: number;
  w: number;
  d: number;
  h: number;
  elev: number;
  color: string;
  /** Troca de cor das outras partes: cor original da peça → cor nova. */
  tint?: Record<string, string>;
  flip?: boolean;
  tilt?: number;
  label?: string;
  hidden?: boolean;
  locked?: boolean;
  /** Viga ou pilar: `false` é só enfeite e não sustenta. */
  bearing?: boolean;
  group?: string;
  /** Luminária apagada. */
  off?: boolean;
  /** Imagem de quadros. */
  img?: string;
  /** Modelo 3D guardado no aparelho (ver storage/blobs). */
  asset?: string;
  mod?: Mod;
  gear?: Gear;
  /** Quinas da parede que o item acompanha (ver model/bend). `hug` é a escolha da pessoa entre dobrar e ficar reto. */
  bend?: { at: number; turn: number }[];
  hug?: boolean;
  /** Portas, gavetas e tampas abertas, pela ordem de model/moves. */
  open?: number[];
  /** Luz própria: cor e força (1 = normal). */
  glow?: { color?: string; power?: number };
}

export type FloorMaterial =
  | 'madeira' | 'madeiraEscura' | 'porcelanato' | 'ladrilho' | 'cimento' | 'marmore' | 'carpete' | 'grama'
  | 'espinha' | 'hexagonal' | 'granito' | 'pedra' | 'deck' | 'areia' | 'tijolo' | 'xadrez';
export type WallMaterial = 'tijolo' | 'azulejo' | 'ripado' | 'listras' | 'pedra' | 'cimento';

export type SoffitKind = 'rebaixado' | 'sanca' | 'invertida' | 'vigas' | 'inclinado';
/** Forro: `drop` é quanto desce, `band` a largura da faixa e `turn` o giro em quartos de volta. */
export interface Soffit { kind: SoffitKind; drop: number; band: number; led?: string; spots?: number; turn?: number; color?: string }

/** Dados de um cômodo. O contorno é calculado das paredes; o ponto diz a qual contorno pertence. */
export interface Room {
  id: string; x: number; y: number; name: string; floor: FloorMaterial; wallColor: string;
  floorAngle?: number; floorScale?: number; floorImg?: string;
  wallTex?: WallMaterial;
  /** Papel de parede a partir de uma foto; `wallSize` é a largura real da imagem em cm. */
  wallImg?: string; wallSize?: number;
  /** Faixa inferior da parede com outra cor. */
  wainscot?: { h: number; color: string };
  baseboard?: { h: number; color: string };
  crown?: { h: number; color: string };
  ceiling?: string; noCeiling?: boolean;
  /** Escolha da pessoa sobre ter telhado em cima. Vazio quando o app decide. */
  roof?: boolean;
  soffit?: Soffit;
  /** Piso mais alto (ou mais baixo) que o do andar. */
  level?: number;
}

export interface Label { id: string; x: number; y: number; text: string; size: number; color: string; rot: number }
export interface Note { id: string; x: number; y: number; text: string; done: boolean; img?: string }
/** Cota: mede de a até b, desenhada a `off` cm da linha. */
export interface Dim { id: string; a: Pt; b: Pt; off: number }
export type LineKind = 'linha' | 'tracejada' | 'cerca' | 'guardaCorpo' | 'muro' | 'cercaViva' | 'canadense' | 'seta';
export interface Line {
  id: string; pts: Pt[]; kind: LineKind; color: string; w: number; h: number;
  /** Só no poço canadense, em que `w` é o diâmetro do tubo e `h` a profundidade: número de tubos, ar de fora e média do ano em °C. */
  tubes?: number; air?: number; ground?: number;
  /** Captação levada por um duto até acima do telhado. Sem isto, fica perto do chão. */
  high?: boolean;
  /** Saída de ar quente pelo telhado: ponto escolhido, `null` sem saída, vazio quando o app escolhe o lugar. */
  vent?: Pt | null;
  /** Não mostrar o tubo enterrado no 3D. */
  buried?: boolean;
}
export type AreaKind = 'grama' | 'deck' | 'pedra' | 'cimento' | 'areia' | 'agua' | 'terra' | 'lote' | 'laje' | 'vao' | 'marca';
/** Superfície livre: jardim, deck, piscina, lote, tablado ou abertura na laje. */
export interface Area { id: string; pts: Pt[]; kind: AreaKind; name: string; h: number; slope?: number; color?: string;
  /** Terreno arredondado, como um morro. */
  dome?: boolean;
  /** Recuo obrigatório do lote, desenhado por dentro. */
  setback?: number }

export type RoofKind = 'plana' | 'uma' | 'duas' | 'quatro' | 'mansarda' | 'tres' | 'desiguais' | 'desencontrado' | 'cruzado' | 'holandesa' | 'francesa' | 'borboleta' | 'serra' | 'arco' | 'embutido';
export type RoofExtraKind = 'claraboia' | 'cupula' | 'janela' | 'solar' | 'aquecedor' | 'exaustor' | 'chamine' | 'caixa' | 'antena' | 'lucarna' | RoofPartKind;
/** Peça sobre o telhado. x/y é o ponto na planta; `d` corre pela inclinação, `h` é a altura e `rot` gira sobre a água, em graus. */
export interface RoofExtra { id: string; kind: RoofExtraKind; x: number; y: number; w: number; d: number; h: number; rot?: number;
  /** Andar do telhado em que a peça foi posta, quando a casa tem telhados em mais de um nível. */ floor?: string; /** Alçapão ou porta da saída da escada aberta. */ open?: boolean }
export interface Roof { kind: RoofKind; pitch: number; over: number; color: string; turn: boolean; /** Troca o lado baixo pelo alto, ou uma ponta pela outra. */ flip?: boolean; extras?: RoofExtra[]; /** Platibanda: mureta em volta do telhado. */ parapet?: number }
/** Imagem de fundo para desenhar por cima. `scale` = cm por pixel. */
export interface Backdrop { src: string; pw: number; ph: number; x: number; y: number; scale: number; rot: number; opacity: number; hidden?: boolean; /** Espelhada junto com a planta. */ flip?: boolean }

export interface Floor {
  id: string;
  name: string;
  height: number;
  exteriorColor: string;
  walls: Wall[];
  openings: Opening[];
  items: Item[];
  rooms: Room[];
  /** Fica abaixo do nível do chão. */
  sub?: boolean;
  /** Espessura da laje em cima deste andar, em cm. Sem ela, vale a da casa. */
  slab?: number;
  labels?: Label[];
  notes?: Note[];
  dims?: Dim[];
  lines?: Line[];
  areas?: Area[];
  roof?: Roof;
  backdrop?: Backdrop;
}

export interface Cam { id: string; name: string; floorId: string; p: [number, number, number]; t: [number, number, number]; fov: number; walk?: boolean }
export type SkyKind = 'auto' | 'claro' | 'estudio' | 'foto';
export interface Sun { hour: number; month: number; north: number; lamps: boolean; sky: SkyKind; skyImg?: string; ground: 'grama' | 'areia' | 'cimento' | 'branco';
  /** Céu encoberto, de 0 a 1. */
  clouds?: number }

export type Layer = 'moveis' | 'cotas' | 'nomes' | 'areas' | 'grade' | 'eletrica' | 'textos' | 'externo' | 'notas' | 'norte';
export interface Prefs {
  style: 'cores' | 'pb' | 'tecnico';
  off: Layer[];
  units: 'm' | 'ft';
  wall: number;
  snap: boolean;
  lockWalls: boolean;
  lockItems: boolean;
}
export const PREFS: Prefs = { style: 'cores', off: [], units: 'm', wall: 15, snap: true, lockWalls: false, lockItems: false };
export const SUN: Sun = { hour: 10, month: 12, north: 0, lamps: false, sky: 'auto', ground: 'grama' };
export const ROOF: Roof = { kind: 'duas', pitch: 30, over: 50, color: '#a9573f', turn: false };

export interface Task { id: string; text: string; done: boolean; due?: string; cost?: number }
export interface Pin { id: string; img?: string; color?: string; text?: string }

/** Escolhas da simulação estrutural. `slab` é a espessura da laje em cm. */
export interface StructOpts { slab: number; bearing: 'todas' | 'marcadas'; cover: 'laje' | 'leve'; /** Material das paredes da casa. */ made?: WallMade; fbk?: number }

/** Escolhas da estimativa de custo. `side` guarda as linhas que a pessoa mudou de lado. */
export interface Budget { uf?: string; level?: 'simples' | 'medio' | 'alto'; work?: 'nova' | 'reforma'; side?: Record<string, 'obra' | 'decor' | 'fora'> }

export interface Project {
  id: string; name: string; createdAt: number; updatedAt: number; floors: Floor[];
  prefs?: Partial<Prefs>;
  sun?: Partial<Sun>;
  cams?: Cam[];
  budget?: Budget;
  /** Preço unitário digitado, por móvel (tipo) ou material. O que não está aqui usa a estimativa. */
  prices?: Record<string, number>;
  folder?: string;
  client?: string;
  tasks?: Task[];
  /** Quadro de ideias: fotos, cores e textos. */
  board?: Pin[];
  /** Altura do piso do térreo acima do terreno. */
  base?: number;
  struct?: Partial<StructOpts>;
}

export type ExtraKind = 'label' | 'note' | 'dim' | 'line' | 'area';
/** Quanto da parede está escolhido: a reta inteira ou só o trecho entre as paredes que a cruzam. Sem `mode`, a peça como foi desenhada. */
export interface WallPick { key: string; at: Pt; mode?: 'reta' | 'trecho' }
export type Selection =
  | { type: 'wall' | 'opening' | 'item' | 'room' | 'roof' | ExtraKind; id: string; ids?: undefined; pick?: WallPick }
  | { type: 'many'; id: string; ids: string[]; pick?: undefined }
  | null;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
